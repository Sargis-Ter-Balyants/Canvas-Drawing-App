import type { RGBA } from "./fill.ts";
import type { Rect } from "./geometry.ts";

export const WORKER_FILL_PIXELS = 2_000_000;

export type FillRequest = {
  buffer: ArrayBuffer;
  width: number;
  height: number;
  x: number;
  y: number;
  color: RGBA;
  tolerance: number;
};
export type FillResult = { buffer: ArrayBuffer; rect?: Rect };

export function fillInWorker(fill: FillRequest, signal: AbortSignal) {
  return new Promise<FillResult>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL("./fill-worker.ts", import.meta.url), {
      type: "module",
    });
    function clean() {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
    function abort() {
      clean();
      reject(signal.reason);
    }
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = (event: MessageEvent<FillResult>) => {
      clean();
      resolve(event.data);
    };
    worker.onerror = () => {
      clean();
      reject(new Error("The fill worker could not run."));
    };
    try {
      worker.postMessage(fill, [fill.buffer]);
    } catch (error) {
      clean();
      reject(error);
    }
  });
}
