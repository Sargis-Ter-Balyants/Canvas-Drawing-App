import { clamp } from "./geometry.ts";
import type { Point, Size } from "./geometry.ts";

export const MIN_ZOOM = 0.04;
export const MAX_ZOOM = 16;

export class Viewport {
  zoom = 1;
  offset: Point = { x: 0, y: 0 };
  size: Size = { width: 0, height: 0 };
  artwork: Size = { width: 1, height: 1 };
  fitted = true;

  center(): Point {
    return { x: this.size.width / 2, y: this.size.height / 2 };
  }

  toDocument(point: Point): Point {
    return {
      x: (point.x - this.offset.x) / this.zoom,
      y: (point.y - this.offset.y) / this.zoom,
    };
  }

  toView(point: Point): Point {
    return {
      x: point.x * this.zoom + this.offset.x,
      y: point.y * this.zoom + this.offset.y,
    };
  }

  resize(size: Size) {
    const focus = this.toDocument(this.center());
    this.size = size;
    if (this.fitted) this.fit();
    else this.place(focus, this.center(), this.zoom);
  }

  fit() {
    const inset = this.size.width < 640 ? 36 : 100;
    this.place(
      { x: this.artwork.width / 2, y: this.artwork.height / 2 },
      this.center(),
      Math.min(
        1,
        (this.size.width - inset) / this.artwork.width,
        (this.size.height - inset) / this.artwork.height,
      ),
    );
    this.fitted = true;
  }

  place(documentPoint: Point, viewPoint: Point, zoom: number) {
    this.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
    this.offset = {
      x: viewPoint.x - documentPoint.x * this.zoom,
      y: viewPoint.y - documentPoint.y * this.zoom,
    };
    this.fitted = false;
  }

  zoomAt(next: number, point = this.center()) {
    this.place(this.toDocument(point), point, next);
  }

  pan(dx: number, dy: number) {
    this.offset.x += dx;
    this.offset.y += dy;
    this.fitted = false;
  }
}

export function clientToView(
  client: Point,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  size: Size,
): Point {
  return {
    x: ((client.x - rect.left) * size.width) / (rect.width || 1),
    y: ((client.y - rect.top) * size.height) / (rect.height || 1),
  };
}

export function displayScale({ width, height }: Size, dpr: number) {
  return Math.min(
    dpr || 1,
    2,
    Math.sqrt(4_000_000 / Math.max(1, width * height)),
  );
}
