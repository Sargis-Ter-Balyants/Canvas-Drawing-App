export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;

export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export function bounds(a: Point, b: Point, pad = 0): Rect {
  const x = Math.floor(Math.min(a.x, b.x) - pad);
  const y = Math.floor(Math.min(a.y, b.y) - pad);
  return {
    x,
    y,
    width: Math.ceil(Math.max(a.x, b.x) + pad) - x,
    height: Math.ceil(Math.max(a.y, b.y) + pad) - y,
  };
}

export function clip(rect: Rect, size: Size): Rect {
  const x = clamp(rect.x, 0, size.width);
  const y = clamp(rect.y, 0, size.height);
  return {
    x,
    y,
    width: Math.max(0, Math.min(rect.x + rect.width, size.width) - x),
    height: Math.max(0, Math.min(rect.y + rect.height, size.height) - y),
  };
}

export function union(a: Rect | undefined, b: Rect): Rect {
  if (!a?.width || !a.height) return b;
  if (!b.width || !b.height) return a;
  return bounds(
    { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
    {
      x: Math.max(a.x + a.width, b.x + b.width),
      y: Math.max(a.y + a.height, b.y + b.height),
    },
  );
}

export function inside(point: Point, size: Size) {
  return (
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < size.width &&
    point.y < size.height
  );
}

export const distance = (a: Point, b: Point) =>
  Math.hypot(b.x - a.x, b.y - a.y);

export function constrainedEnd(
  start: Point,
  end: Point,
  line: boolean,
  shift: boolean,
): Point {
  if (!shift) return end;
  const dx = end.x - start.x,
    dy = end.y - start.y;
  if (line) {
    const angle =
      (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4;
    const length = Math.hypot(dx, dy);
    return {
      x: start.x + Math.cos(angle) * length,
      y: start.y + Math.sin(angle) * length,
    };
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: start.x + (dx < 0 ? -side : side),
    y: start.y + (dy < 0 ? -side : side),
  };
}

// Liang–Barsky clipping keeps long captured segments bounded to the drawable surface.
export function segmentRange(
  a: Point,
  b: Point,
  size: Size,
  pad: number,
): [number, number] | undefined {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  let first = 0,
    last = 1;
  for (const [p, q] of [
    [-dx, a.x + pad],
    [dx, size.width + pad - a.x],
    [-dy, a.y + pad],
    [dy, size.height + pad - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) return;
    } else if (p < 0) {
      first = Math.max(first, q / p);
    } else {
      last = Math.min(last, q / p);
    }
  }
  if (first <= last) return [first, last];
}
