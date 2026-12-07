import { raster, validateSize } from "./document.ts";
import type { DocumentInfo } from "./document.ts";
import { floodFill, hexRgba, rgbaHex } from "./fill.ts";
import { fillInWorker, WORKER_FILL_PIXELS } from "./fill-runner.ts";
import { clip, inside } from "./geometry.ts";
import type { Point, Rect, Size } from "./geometry.ts";
import { History } from "./history.ts";
import { brushGesture, paintText, shapeGesture } from "./tools.ts";
import type {
  Gesture,
  Sample,
  TextOptions,
  Tool,
  ToolOptions,
} from "./tools.ts";

type Preview = { rect: Rect; alpha: number; eraser: boolean };
type Active = {
  gesture: Gesture;
  alpha: number;
  eraser: boolean;
  shape: boolean;
};
type EditorEvents = { render: () => void; change: () => void };

export class Editor {
  private art = raster(1, 1, true);
  private overlay = raster(1, 1);
  private operation?: Active;
  private preview?: Preview;
  readonly history = new History();
  info!: DocumentInfo;
  constructor(private events: EditorEvents) {}

  get canvas() {
    return this.art.canvas;
  }
  get size(): Size {
    return this.info;
  }

  load(
    info: DocumentInfo,
    image?: CanvasImageSource,
    draw?: (ctx: CanvasRenderingContext2D) => void,
  ) {
    validateSize(info.width, info.height);
    this.info = info;
    this.operation = undefined;
    this.preview = undefined;
    this.history.reset();
    this.art.canvas.width = this.overlay.canvas.width = info.width;
    this.art.canvas.height = this.overlay.canvas.height = info.height;
    if (image) this.art.context.drawImage(image, 0, 0);
    else if (info.background) {
      this.art.context.fillStyle = info.background;
      this.art.context.fillRect(0, 0, info.width, info.height);
    }
    draw?.(this.art.context);
    this.events.render();
  }

  begin(tool: Tool, start: Sample, settings: ToolOptions) {
    this.cancel();
    const shape = tool === "line" || tool === "rectangle" || tool === "ellipse";
    const makeGesture = shape
      ? shapeGesture(this.overlay.context, start, settings, tool)
      : brushGesture(this.overlay.context, this.size, start, settings, tool);
    this.operation = {
      gesture: makeGesture,
      alpha: settings.opacity,
      eraser: tool === "eraser",
      shape,
    };
    this.updatePreview();
  }

  move(samples: Sample[], shift: boolean) {
    if (!this.operation) return;
    const points = this.operation.shape ? samples.slice(-1) : samples;
    for (const point of points) this.operation.gesture.update(point, shift);
    this.updatePreview();
  }

  finish(point: Sample, shift: boolean) {
    if (!this.operation) return;
    this.operation.gesture.finish(point, shift);
    this.updatePreview();
    this.commitPreview();
  }

  cancel() {
    this.clearPreview();
    this.operation?.gesture.cancel();
    this.operation = undefined;
    this.events.render();
  }

  text(point: Point, options: TextOptions) {
    this.cancel();
    const rect = paintText(this.overlay.context, point, options);
    if (rect)
      this.preview = {
        rect: clip(rect, this.size),
        alpha: options.opacity,
        eraser: false,
      };
    this.events.render();
  }

  commitPreview() {
    const preview = this.preview;
    if (preview?.rect.width && preview.rect.height && preview.alpha > 0) {
      this.edit(preview.rect, () => this.paintPreview(this.art.context));
    }
    this.cancel();
  }

  private updatePreview() {
    if (!this.operation) return;
    const rect = this.operation.gesture.preview();
    this.preview = rect
      ? {
          rect: clip(rect, this.size),
          alpha: this.operation.alpha,
          eraser: this.operation.eraser,
        }
      : undefined;
    this.events.render();
  }

  private clearPreview() {
    if (!this.preview) return;
    const { x, y, width, height } = this.preview.rect;
    this.overlay.context.clearRect(x, y, width, height);
    this.preview = undefined;
  }

  render(context: CanvasRenderingContext2D, visible: Rect) {
    const { x, y, width, height } = visible;
    if (!width || !height) return;
    context.drawImage(
      this.art.canvas,
      x,
      y,
      width,
      height,
      x,
      y,
      width,
      height,
    );
  }

  paintPreview(context: CanvasRenderingContext2D) {
    if (!this.preview) return;
    const {
      rect: { x, y, width, height },
      alpha,
      eraser,
    } = this.preview;
    if (!width || !height) return;
    context.save();
    context.globalAlpha = alpha;
    context.globalCompositeOperation = eraser
      ? "destination-out"
      : "source-over";
    context.drawImage(
      this.overlay.canvas,
      x,
      y,
      width,
      height,
      x,
      y,
      width,
      height,
    );
    context.restore();
  }

  private edit(rect: Rect, apply: () => void) {
    const { x, y, width, height } = rect;
    const before = this.art.context.getImageData(x, y, width, height);
    apply();
    const after = this.art.context.getImageData(x, y, width, height);
    if (this.history.record(rect, before, after)) this.events.change();
    this.events.render();
  }

  async fill(point: Point, options: ToolOptions, signal: AbortSignal) {
    if (!inside(point, this.size) || !options.opacity) return;
    const { width, height } = this.size;
    const x = Math.floor(point.x),
      y = Math.floor(point.y);
    const color = hexRgba(options.color, options.opacity),
      tolerance = options.tolerance;
    const read = () => this.art.context.getImageData(0, 0, width, height);
    let data = read();
    let rect: Rect | undefined;
    if (width * height > WORKER_FILL_PIXELS && typeof Worker !== "undefined") {
      try {
        const result = await fillInWorker(
          {
            buffer: data.data.buffer as ArrayBuffer,
            width,
            height,
            x,
            y,
            color,
            tolerance,
          },
          signal,
        );
        if (signal.aborted) return;
        rect = result.rect;
        if (rect)
          data = new ImageData(
            new Uint8ClampedArray(result.buffer),
            width,
            height,
          );
      } catch {
        if (signal.aborted) return;
        if (!data.data.byteLength) data = read();
        rect = floodFill(data.data, width, height, x, y, color, tolerance);
      }
    } else {
      rect = floodFill(data.data, width, height, x, y, color, tolerance);
    }
    if (rect)
      this.edit(rect, () =>
        this.art.context.putImageData(
          data,
          0,
          0,
          rect.x,
          rect.y,
          rect.width,
          rect.height,
        ),
      );
  }

  sample(point: Point) {
    if (!inside(point, this.size)) return;
    const { data } = this.art.context.getImageData(
      Math.floor(point.x),
      Math.floor(point.y),
      1,
      1,
    );
    return { color: rgbaHex(data), alpha: data[3] / 255 };
  }

  clear() {
    this.cancel();
    const rect = { x: 0, y: 0, ...this.size };
    this.edit(rect, () =>
      this.art.context.clearRect(0, 0, rect.width, rect.height),
    );
  }

  step(direction: "undo" | "redo") {
    this.cancel();
    if (this.history[direction](this.art.context)) this.events.change();
    this.events.render();
  }
}
