import { chromium } from "playwright";
import { preview } from "vite";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { extname } from "node:path";

const legacyRevision = "43e5616";
const oldOrigin = "http://127.0.0.1:4191";
const newOrigin = "http://127.0.0.1:4192";
const oldServer = createServer((request, response) => {
  const file =
    decodeURI(new URL(request.url, oldOrigin).pathname).slice(1) ||
    "index.html";
  const types = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
    ".png": "image/png",
    ".webp": "image/webp",
  };
  if (
    !["index.html", "css.css", "js.js"].includes(file) &&
    !/^Images\/(?:Cursors\/)?[a-z_]+\.(?:png|webp)$/.test(file)
  ) {
    response.writeHead(404).end();
    return;
  }
  try {
    response
      .writeHead(200, { "Content-Type": types[extname(file)] })
      .end(execFileSync("git", ["show", `${legacyRevision}:${file}`]));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => oldServer.listen(4191, "127.0.0.1", resolve));
const built = await preview({
  preview: { host: "127.0.0.1", port: 4192, strictPort: true },
});
const browser = await chromium.launch();

async function open(url) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  if (url === oldOrigin)
    await page.addInitScript(() =>
      localStorage.setItem("autoSaveEnabled", "notChecked"),
    );
  else
    await page.addInitScript(() =>
      localStorage.setItem("canvas-studio:autosave", "off"),
    );
  await page.goto(url);
  return page;
}

async function blank(page, width, height) {
  await page.locator("#studio:not([inert])").waitFor();
  await page.locator("#new").click();
  await page.locator("#new-width").fill(String(width));
  await page.locator("#new-height").fill(String(height));
  await page.locator("#new-background").selectOption("transparent");
  await page.getByRole("button", { name: "Create document" }).click();
  await page.locator("#new-dialog").waitFor({ state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#paper").getBoundingClientRect().width > 0,
  );
}

async function strokes(page, legacy) {
  return await page.evaluate((legacy) => {
    const target = document.querySelector(legacy ? "#canvas" : "#stage");
    const frame = target.getBoundingClientRect();
    function dispatch(event, x, y) {
      const options = {
        bubbles: true,
        button: 0,
        buttons: event === "up" ? 0 : 1,
        clientX: frame.left + x,
        clientY: frame.top + y,
      };
      const input = legacy
        ? new MouseEvent(`mouse${event}`, options)
        : new PointerEvent(`pointer${event}`, {
            ...options,
            pointerId: 1,
            pointerType: "mouse",
            pressure: 0.5,
          });
      target.dispatchEvent(input);
    }

    // One throwaway stroke warms both implementations before the timed batch.
    dispatch("down", 95, 150);
    dispatch("move", 110, 150);
    dispatch("up", 110, 150);
    const oldSerialize = HTMLCanvasElement.prototype.toDataURL;
    const oldBlob = HTMLCanvasElement.prototype.toBlob;
    const oldRead = CanvasRenderingContext2D.prototype.getImageData;
    let calls = 0,
      characters = 0,
      encodeMs = 0,
      readBytes = 0,
      blobCalls = 0;
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      const start = performance.now(),
        output = oldSerialize.apply(this, args);
      calls++;
      characters += output.length;
      encodeMs += performance.now() - start;
      return output;
    };
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      blobCalls++;
      return oldBlob.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      const patch = oldRead.apply(this, args);
      readBytes += patch.data.byteLength;
      return patch;
    };
    const duration = [];
    const total = performance.now();
    try {
      for (let i = 0; i < 20; i++) {
        const start = performance.now();
        const y = 260 + i * 10;
        dispatch("down", 190, y);
        for (let j = 1; j <= 30; j++) dispatch("move", 190 + j * 8, y + j);
        dispatch("up", 430, y + 30);
        duration.push(performance.now() - start);
      }
      const totalMs = performance.now() - total;
      const sorted = duration.toSorted((a, b) => a - b);
      return {
        totalMs,
        medianStrokeMs: (sorted[9] + sorted[10]) / 2,
        p95StrokeMs: sorted[18],
        calls,
        characters,
        encodeMs,
        readBytes,
        blobCalls,
      };
    } finally {
      HTMLCanvasElement.prototype.toDataURL = oldSerialize;
      HTMLCanvasElement.prototype.toBlob = oldBlob;
      CanvasRenderingContext2D.prototype.getImageData = oldRead;
    }
  }, legacy);
}

async function fill(page, width, height) {
  await blank(page, width, height);
  await page.locator("[data-tool=fill]").click();
  return await page.evaluate(async () => {
    const paper = document.querySelector("#paper").getBoundingClientRect(),
      stage = document.querySelector("#stage");
    const clientX = paper.x + paper.width / 2,
      clientY = paper.y + paper.height / 2;
    function trigger(type) {
      stage.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: "mouse",
          pointerId: 2,
          button: 0,
          clientX,
          clientY,
        }),
      );
    }
    const start = performance.now();
    trigger("pointerdown");
    trigger("pointerup");
    const eventMs = performance.now() - start;
    while (
      document.querySelector("#undo").disabled &&
      performance.now() - start < 3000
    ) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return { eventMs, committedMs: performance.now() - start };
  });
}

try {
  const original = await open(oldOrigin);
  if (!(await original.evaluate(() => typeof window.$ === "function")))
    throw new Error("Original CDN dependencies could not load.");
  const dimensions = await original
    .locator("#canvas")
    .evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
  const modern = await open(newOrigin);
  await blank(modern, dimensions.width, dimensions.height);
  await modern.locator("#actual").click();
  await modern.locator("[data-tool=pencil]").click();
  await modern.locator("#size").fill("5");
  await modern.locator("#smoothing").evaluate((el) => {
    el.value = "0";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const oldRuns = [],
    newRuns = [];
  for (let run = 0; run < 5; run++) {
    if (run) {
      await original.locator("#btn").click();
      await modern.locator(".document-section summary").click();
      await modern.locator("#clear").click();
      await modern.locator(".document-section summary").click();
    }
    oldRuns.push(await strokes(original, true));
    newRuns.push(await strokes(modern, false));
  }
  const zoom = await original.evaluate(() => {
    const canvas = document.querySelector("#canvas"),
      context = canvas.getContext("2d");
    const hasPixels = () =>
      context
        .getImageData(0, 0, canvas.width, canvas.height)
        .data.some(Boolean);
    const before = hasPixels();
    document.querySelector("#tool_zoom_in").click();
    canvas.click();
    return { before, after: hasPixels() };
  });
  const smallFill = await fill(await open(newOrigin), 1200, 900);
  const largeFill = await fill(await open(newOrigin), 4096, 2048);
  console.log(
    JSON.stringify(
      {
        chromium: browser.version(),
        dimensions,
        oldRuns,
        newRuns,
        zoom,
        smallFill,
        largeFill,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
  await Promise.all(
    [oldServer, built.httpServer].map(
      (server) => new Promise((resolve) => server.close(resolve)),
    ),
  );
}
