import type { Rect } from "./geometry.ts";

export const HISTORY_BYTES = 72 * 1024 * 1024;
export const HISTORY_ENTRIES = 48;

type Patch = { rect: Rect; before: ImageData; after: ImageData; bytes: number };

export class History {
  private entries: Patch[] = [];
  private position = 0;
  bytes = 0;

  private readonly maxBytes: number;
  private readonly maxEntries: number;

  constructor(maxBytes = HISTORY_BYTES, maxEntries = HISTORY_ENTRIES) {
    this.maxBytes = maxBytes;
    this.maxEntries = maxEntries;
  }

  get canUndo() {
    return this.position > 0;
  }
  get canRedo() {
    return this.position < this.entries.length;
  }

  record(rect: Rect, before: ImageData, after: ImageData) {
    const bytes = before.data.byteLength + after.data.byteLength;
    if (before.data.every((value, index) => value === after.data[index]))
      return false;
    for (const entry of this.entries.splice(this.position))
      this.bytes -= entry.bytes;
    if (bytes > this.maxBytes) {
      this.reset();
      return true;
    }
    this.entries.push({ rect, before, after, bytes });
    this.bytes += bytes;
    while (
      this.bytes > this.maxBytes ||
      this.entries.length > this.maxEntries
    ) {
      const oldest = this.entries.shift();
      if (oldest) this.bytes -= oldest.bytes;
    }
    this.position = this.entries.length;
    return true;
  }

  undo(context: Pick<CanvasRenderingContext2D, "putImageData">) {
    if (!this.canUndo) return false;
    const entry = this.entries[--this.position];
    context.putImageData(entry.before, entry.rect.x, entry.rect.y);
    return true;
  }

  redo(context: Pick<CanvasRenderingContext2D, "putImageData">) {
    if (!this.canRedo) return false;
    const entry = this.entries[this.position++];
    context.putImageData(entry.after, entry.rect.x, entry.rect.y);
    return true;
  }

  reset() {
    this.entries = [];
    this.position = 0;
    this.bytes = 0;
  }
}
