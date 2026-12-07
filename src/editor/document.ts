import type { Size } from "./geometry.ts";

export const MAX_SIDE = 4096;
export const MAX_PIXELS = 8_388_608;
export const SCHEMA_VERSION = 1 as const;

export type DocumentInfo = Size & {
  id: string;
  title: string;
  background: string | null;
};
export type SavedDocument = DocumentInfo & {
  version: typeof SCHEMA_VERSION;
  updated: number;
  artwork: Blob;
};
export type DocumentSummary = DocumentInfo & { updated: number };

export function validateSize(width: number, height: number): Size {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_SIDE ||
    height > MAX_SIDE ||
    width * height > MAX_PIXELS
  ) {
    throw new Error(
      "Choose dimensions up to 4,096 px per side and 8.39 megapixels total.",
    );
  }
  return { width, height };
}

export function docTitle(value: string) {
  return value.trim().slice(0, 80) || "Untitled sketch";
}

export function raster(width: number, height: number, readback = false) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: readback });
  if (!context) throw new Error("Canvas 2D could not be initialized.");
  return { canvas, context };
}

export function makeDocument(
  title: string,
  width: number,
  height: number,
  background: string | null,
): DocumentInfo {
  return {
    ...validateSize(width, height),
    id: crypto.randomUUID(),
    title: docTitle(title),
    background,
  };
}
