import {
  bounds,
  clamp,
  constrainedEnd,
  distance,
  segmentRange,
  union,
} from "./geometry.ts";
import type { Point, Rect, Size } from "./geometry.ts";

export type Tool =
  | "pencil"
  | "brush"
  | "eraser"
  | "fill"
  | "eyedropper"
  | "line"
  | "rectangle"
  | "ellipse"
  | "text"
  | "pan"
  | "zoom";
export type Preset = "solid" | "soft" | "marker" | "calligraphy" | "roller";
export type ShapeMode = "stroke" | "fill" | "both";
export type Sample = Point & { pressure: number };

export type ToolOptions = {
  size: number;
  opacity: number;
  color: string;
  fillColor: string;
  hardness: number;
  pressure: boolean;
  smoothing: number;
  glow: number;
  tolerance: number;
  preset: Preset;
  shapeMode: ShapeMode;
};

export type TextOptions = {
  value: string;
  family: string;
  size: number;
  weight: string;
  align: CanvasTextAlign;
  color: string;
  opacity: number;
};

export const BRUSHES: Record<
  Preset,
  { label: string; size: number; opacity: number; hardness: number }
> = {
  solid: { label: "Solid brush", size: 24, opacity: 1, hardness: 1 },
  soft: { label: "Soft brush", size: 48, opacity: 0.8, hardness: 0.15 },
  marker: { label: "Marker", size: 30, opacity: 0.4, hardness: 1 },
  calligraphy: { label: "Calligraphy", size: 32, opacity: 1, hardness: 1 },
  roller: { label: "Paint roller", size: 54, opacity: 1, hardness: 1 },
};

const subdivide = (length: number, spacing: number) =>
  Math.max(1, Math.ceil(length / spacing));

export function interpolate(
  a: Sample,
  b: Sample,
  spacing: number,
  size: Size,
  pad: number,
  visit: (p: Sample) => void,
) {
  const range = segmentRange(a, b, size, pad);
  const length = distance(a, b);
  if (!range || (!length && a.pressure === b.pressure)) return;
  const [first, last] = range,
    steps = subdivide(length * (last - first), spacing);
  for (let step = first === 0 ? 1 : 0; step <= steps; step++) {
    const t = first + ((last - first) * step) / steps;
    visit({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      pressure: a.pressure + (b.pressure - a.pressure) * t,
    });
  }
}

export function stamp(
  context: CanvasRenderingContext2D,
  point: Sample,
  options: ToolOptions,
  tool: Tool,
) {
  const force = options.pressure ? clamp(point.pressure, 0, 1) : 1;
  const radius = (options.size * (0.22 + 0.78 * force)) / 2;
  const ink = tool === "eraser" ? "#000000" : options.color;
  const round =
    tool === "eraser" ||
    tool === "pencil" ||
    options.preset === "solid" ||
    options.preset === "soft";
  const hardness = round && tool === "brush" ? options.hardness : 1;
  context.save();
  context.globalAlpha = 0.35 + 0.65 * force;
  context.fillStyle = ink;
  if (tool === "brush" && options.glow) {
    context.shadowColor = ink;
    context.shadowBlur = options.glow;
  }
  if (round) {
    if (hardness < 0.98) {
      const gradient = context.createRadialGradient(
        point.x,
        point.y,
        radius * hardness,
        point.x,
        point.y,
        radius,
      );
      gradient.addColorStop(0, ink);
      gradient.addColorStop(1, ink + "00");
      context.fillStyle = gradient;
    }
    context.beginPath();
    context.arc(point.x, point.y, radius, 0, Math.PI * 2);
    context.fill();
  } else {
    context.translate(point.x, point.y);
    if (options.preset !== "roller") context.rotate(-Math.PI / 5);
    const depth =
      options.preset === "calligraphy" ? radius * 0.35 : radius * 0.9;
    context.fillRect(-radius, -depth / 2, radius * 2, depth);
  }
  context.restore();
}

export type Gesture = {
  update(point: Sample, shift: boolean): void;
  finish(point: Sample, shift: boolean): void;
  cancel(): void;
  preview(): Rect | undefined;
};

export function brushGesture(
  context: CanvasRenderingContext2D,
  size: Size,
  start: Sample,
  options: ToolOptions,
  tool: Tool,
): Gesture {
  let previous = start;
  let dirty: Rect | undefined;
  const pad = options.size / 2 + 2 + (tool === "brush" ? options.glow * 3 : 0);
  const dab = (point: Sample) => {
    stamp(context, point, options, tool);
    dirty = union(dirty, bounds(point, point, pad));
  };
  dab(start);
  const move = (point: Sample) => {
    interpolate(
      previous,
      point,
      Math.max(0.65, options.size * 0.16),
      size,
      pad,
      dab,
    );
    previous = point;
  };
  return {
    update(point) {
      const keep = options.smoothing * 0.65;
      move({
        ...point,
        x: point.x + (previous.x - point.x) * keep,
        y: point.y + (previous.y - point.y) * keep,
      });
    },
    finish: move,
    cancel() {
      dirty = undefined;
    },
    preview: () => dirty,
  };
}

export function shapeGesture(
  context: CanvasRenderingContext2D,
  start: Sample,
  options: ToolOptions,
  tool: Tool,
): Gesture {
  let dirty: Rect | undefined;
  const update = (point: Sample, shift: boolean) => {
    if (dirty) context.clearRect(dirty.x, dirty.y, dirty.width, dirty.height);
    dirty = undefined;
    const end = constrainedEnd(start, point, tool === "line", shift);
    const width = Math.abs(end.x - start.x),
      height = Math.abs(end.y - start.y);
    if (
      tool === "line" ? distance(start, end) < 0.5 : width < 0.5 || height < 0.5
    )
      return;
    const x = Math.min(start.x, end.x),
      y = Math.min(start.y, end.y);
    const stroke = tool === "line" || options.shapeMode !== "fill";
    const fill = tool !== "line" && options.shapeMode !== "stroke";
    context.save();
    context.lineWidth = options.size;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.strokeStyle = options.color;
    context.fillStyle = options.fillColor;
    context.shadowBlur = options.glow;
    context.shadowColor = options.color;
    context.beginPath();
    if (tool === "line") {
      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
    } else if (tool === "rectangle") {
      context.rect(x, y, width, height);
    } else {
      context.ellipse(
        x + width / 2,
        y + height / 2,
        width / 2,
        height / 2,
        0,
        0,
        Math.PI * 2,
      );
    }
    if (fill) context.fill();
    if (stroke) context.stroke();
    context.restore();
    dirty = bounds(
      start,
      end,
      (stroke ? options.size / 2 : 0) + 3 + options.glow * 3,
    );
  };
  return {
    update,
    finish: update,
    cancel() {
      dirty = undefined;
    },
    preview: () => dirty,
  };
}

export function paintText(
  context: CanvasRenderingContext2D,
  point: Point,
  text: TextOptions,
): Rect | undefined {
  if (!text.value.trim()) return;
  context.save();
  context.font = `${text.weight} ${text.size}px ${text.family}`;
  context.textAlign = text.align;
  context.textBaseline = "alphabetic";
  context.fillStyle = text.color;
  let dirty: Rect | undefined;
  for (const [index, line] of text.value.split("\n").entries()) {
    const y = point.y + text.size + index * text.size * 1.24;
    const metrics = context.measureText(line);
    context.fillText(line, point.x, y);
    dirty = union(
      dirty,
      bounds(
        {
          x: point.x - metrics.actualBoundingBoxLeft,
          y: y - metrics.actualBoundingBoxAscent,
        },
        {
          x: point.x + metrics.actualBoundingBoxRight,
          y: y + metrics.actualBoundingBoxDescent,
        },
        2,
      ),
    );
  }
  context.restore();
  return dirty;
}
