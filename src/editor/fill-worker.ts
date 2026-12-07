import { floodFill } from "./fill.ts";
import type { FillRequest } from "./fill-runner.ts";

self.onmessage = ({ data: fill }: MessageEvent<FillRequest>) => {
  const { buffer, width, height, x, y, color, tolerance } = fill;
  const rect = floodFill(
    new Uint8ClampedArray(buffer),
    width,
    height,
    x,
    y,
    color,
    tolerance,
  );
  self.postMessage({ buffer, rect }, { transfer: [buffer] });
};
