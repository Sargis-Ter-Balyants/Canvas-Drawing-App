import assert from "node:assert/strict";
import test from "node:test";
import { validateSize } from "../../src/editor/document.ts";
import { floodFill, hexRgba, rgbaHex } from "../../src/editor/fill.ts";
import {
  constrainedEnd,
  clip,
  segmentRange,
} from "../../src/editor/geometry.ts";
import { History } from "../../src/editor/history.ts";
import { interpolate } from "../../src/editor/tools.ts";
import {
  clientToView,
  displayScale,
  Viewport,
} from "../../src/editor/viewport.ts";
import { filename, imageHeader } from "../../src/services/images.ts";

test("viewport conversion, anchoring and resize preserve the selected document point", () => {
  const viewport = new Viewport();
  viewport.artwork = { width: 1200, height: 900 };
  viewport.resize({ width: 900, height: 700 });
  const client = clientToView(
    { x: 250, y: 325 },
    { left: 50, top: 75, width: 900, height: 700 },
    viewport.size,
  );
  assert.deepEqual(client, { x: 200, y: 250 });
  const doc = viewport.toDocument(client);
  viewport.zoomAt(3, client);
  assert.deepEqual(viewport.toView(doc), client);
  viewport.pan(24, -31);
  const center = viewport.toDocument(viewport.center());
  viewport.resize({ width: 400, height: 640 });
  const result = viewport.toDocument(viewport.center());
  assert.ok(
    Math.abs(center.x - result.x) < 1e-9 &&
      Math.abs(center.y - result.y) < 1e-9,
  );
  assert.equal(viewport.zoom, 3);
  viewport.fit();
  assert.ok(viewport.zoom < 1);
  assert.equal(displayScale({ width: 800, height: 600 }, 3), 2);
  assert.ok(displayScale({ width: 4096, height: 4096 }, 2) < 1);
});
test("shape constraints support reverse drags and angle snapping", () => {
  assert.deepEqual(
    constrainedEnd({ x: 50, y: 50 }, { x: 25, y: 30 }, false, true),
    { x: 25, y: 25 },
  );
  assert.deepEqual(
    constrainedEnd({ x: 20, y: 20 }, { x: 25, y: 30 }, false, false),
    { x: 25, y: 30 },
  );
  assert.equal(
    constrainedEnd({ x: 10, y: 10 }, { x: 40, y: 14 }, true, true).y,
    10,
  );
  assert.deepEqual(
    clip({ x: -10, y: 5, width: 30, height: 500 }, { width: 100, height: 100 }),
    { x: 0, y: 5, width: 20, height: 95 },
  );
});
test("interpolation emits contiguous pressure samples and clips distant captured segments", () => {
  const size = { width: 100, height: 100 };
  assert.deepEqual(
    segmentRange({ x: -100, y: 40 }, { x: 300, y: 40 }, size, 0),
    [0.25, 0.5],
  );
  assert.equal(
    segmentRange({ x: -100, y: -5 }, { x: 300, y: -5 }, size, 0),
    undefined,
  );
  const points: { x: number; y: number; pressure: number }[] = [];
  interpolate(
    { x: -100, y: 40, pressure: 0.1 },
    { x: 300, y: 40, pressure: 0.9 },
    5,
    size,
    0,
    (p) => points.push(p),
  );
  assert.equal(points.length, 21);
  assert.equal(points.at(-1)?.x, 100);
  assert.ok(points[0].pressure < points.at(-1)!.pressure);
});
test("fill crosses only matching four-connected pixels and compares premultiplied color", () => {
  const make = (values: number[][]) => new Uint8ClampedArray(values.flat());
  const data = make([
    [50, 90, 100, 0],
    [25, 30, 40, 0],
    [0, 0, 0, 255],
    [0, 0, 0, 255],
    [10, 20, 30, 0],
    [0, 0, 0, 255],
    [90, 0, 0, 0],
    [0, 0, 0, 255],
    [30, 0, 0, 0],
  ]);
  assert.deepEqual(floodFill(data, 3, 3, 0, 0, [255, 0, 0, 128], 0), {
    x: 0,
    y: 0,
    width: 2,
    height: 2,
  });
  assert.deepEqual([...data.slice(0, 4)], [255, 0, 0, 128]);
  assert.equal(data[6 * 4 + 3], 0);
  assert.equal(data[8 * 4 + 3], 0);
  assert.equal(floodFill(data, 3, 3, -1, 0, [10, 10, 10, 255], 0), undefined);
  const similar = make([
    [90, 70, 50, 255],
    [96, 75, 55, 255],
    [119, 70, 50, 255],
  ]);
  assert.deepEqual(floodFill(similar, 3, 1, 0, 0, hexRgba("#224466"), 8), {
    x: 0,
    y: 0,
    width: 2,
    height: 1,
  });
  assert.equal(rgbaHex(similar), "#224466");
});
test("history skips no-ops, restores initial pixels, drops redo branches and evicts within budget", () => {
  const history = new History(16, 4);
  const cell = (value: number) =>
    ({
      data: new Uint8ClampedArray([value, 0, 0, 255]),
      width: 1,
      height: 1,
      colorSpace: "srgb",
    }) as ImageData;
  const rect = { x: 2, y: 4, width: 1, height: 1 };
  let latest = 0;
  const context = {
    putImageData(image: ImageData, x: number, y: number) {
      assert.deepEqual([x, y], [2, 4]);
      latest = image.data[0];
    },
  };
  assert.equal(history.canUndo, false);
  assert.equal(history.canRedo, false);
  assert.equal(history.record(rect, cell(0), cell(0)), false);
  history.record(rect, cell(0), cell(1));
  assert.equal(history.undo(context), true);
  assert.equal(latest, 0);
  assert.equal(history.redo(context), true);
  assert.equal(latest, 1);
  history.record(rect, cell(1), cell(2));
  history.undo(context);
  history.record(rect, cell(1), cell(3));
  assert.equal(history.canRedo, false);
  history.record(rect, cell(3), cell(4));
  assert.equal(history.bytes, 16);
  history.undo(context);
  history.undo(context);
  assert.equal(latest, 1);
  assert.equal(history.canUndo, false);
  history.reset();
  assert.equal(history.bytes, 0);
});
test("document dimensions and image headers reject invalid sizes before allocation", () => {
  assert.deepEqual(validateSize(4096, 2048), { width: 4096, height: 2048 });
  for (const [width, height] of [
    [0, 1],
    [1.1, 4],
    [4097, 2],
    [4096, 4096],
  ]) {
    assert.throws(() => validateSize(width, height), /4,096/);
  }
  const header = new DataView(new ArrayBuffer(24));
  header.setUint32(0, 0x89504e47);
  header.setUint32(4, 0x0d0a1a0a);
  header.setUint32(12, 0x49484452);
  header.setUint32(16, 35);
  header.setUint32(20, 24);
  assert.deepEqual(imageHeader(header.buffer), {
    width: 35,
    height: 24,
    type: "image/png",
  });
  header.setUint32(16, 9000);
  assert.throws(() => imageHeader(header.buffer), /4,096/);
  assert.throws(() => imageHeader(new ArrayBuffer(2)), /valid PNG/);
  assert.equal(filename("my / sketch?", "image/jpeg"), "my - sketch-.jpg");
});
