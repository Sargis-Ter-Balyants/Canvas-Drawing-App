import type { Rect } from "./geometry.ts";

export type RGBA = [number, number, number, number];

export function hexRgba(hex: string, alpha = 1): RGBA {
  const value = Number.parseInt(hex.slice(1), 16);
  return [
    (value >> 16) & 255,
    (value >> 8) & 255,
    value & 255,
    Math.round(alpha * 255),
  ];
}

export function rgbaHex(pixel: ArrayLike<number>): string {
  return (
    "#" +
    [pixel[0], pixel[1], pixel[2]]
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function floodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  color: RGBA,
  tolerance: number,
): Rect | undefined {
  if (x < 0 || y < 0 || x >= width || y >= height || color[3] === 0) return;
  const seed = (y * width + x) * 4;
  const tr = data[seed],
    tg = data[seed + 1],
    tb = data[seed + 2],
    ta = data[seed + 3];
  if (
    !tolerance &&
    tr === color[0] &&
    tg === color[1] &&
    tb === color[2] &&
    (ta === 255 || color[3] === 255)
  )
    return;
  const taScale = ta / 255;
  const pr = tr * taScale,
    pg = tg * taScale,
    pb = tb * taScale;
  const visited = new Uint8Array(width * height);
  let pending = new Int32Array(1024);
  let count = 0,
    minX = width,
    minY = height,
    maxX = -1,
    maxY = -1;

  function match(index: number) {
    if (visited[index]) return false;
    const offset = index * 4,
      alpha = data[offset + 3] / 255;
    return (
      Math.abs(data[offset + 3] - ta) <= tolerance &&
      Math.abs(data[offset] * alpha - pr) <= tolerance &&
      Math.abs(data[offset + 1] * alpha - pg) <= tolerance &&
      Math.abs(data[offset + 2] * alpha - pb) <= tolerance
    );
  }
  function push(index: number) {
    if (count === pending.length) {
      const expanded = new Int32Array(pending.length * 2);
      expanded.set(pending);
      pending = expanded;
    }
    pending[count++] = index;
  }

  const ink = color[3] / 255;
  push(y * width + x);
  while (count) {
    const point = pending[--count];
    if (!match(point)) continue;
    const row = Math.floor(point / width),
      base = row * width;
    let left = point - base,
      right = left;
    while (left > 0 && match(base + left - 1)) left--;
    while (right + 1 < width && match(base + right + 1)) right++;
    let above = false,
      below = false;
    for (let col = left; col <= right; col++) {
      const i = base + col,
        offset = i * 4;
      visited[i] = 1;
      const previous = (data[offset + 3] / 255) * (1 - ink),
        alpha = ink + previous;
      data[offset] = (color[0] * ink + data[offset] * previous) / alpha;
      data[offset + 1] = (color[1] * ink + data[offset + 1] * previous) / alpha;
      data[offset + 2] = (color[2] * ink + data[offset + 2] * previous) / alpha;
      data[offset + 3] = alpha * 255;
      const matchesAbove = row > 0 && match(i - width);
      const matchesBelow = row + 1 < height && match(i + width);
      if (matchesAbove && !above) push(i - width);
      if (matchesBelow && !below) push(i + width);
      above = matchesAbove;
      below = matchesBelow;
    }
    minX = Math.min(minX, left);
    maxX = Math.max(maxX, right);
    minY = Math.min(minY, row);
    maxY = Math.max(maxY, row);
  }
  if (maxX >= 0)
    return {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    };
}
