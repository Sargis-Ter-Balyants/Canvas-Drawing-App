import { raster, validateSize } from "../editor/document.ts";

export const MAX_FILE = 40 * 1024 * 1024;
export type ImageMime = "image/png" | "image/jpeg" | "image/webp";

export function imageHeader(buffer: ArrayBuffer) {
  const data = new DataView(buffer);
  const text = (offset: number, length: number) =>
    Array.from(new Uint8Array(buffer, offset, length), (value) =>
      String.fromCharCode(value),
    ).join("");
  if (
    data.byteLength >= 24 &&
    data.getUint32(0) === 0x89504e47 &&
    data.getUint32(4) === 0x0d0a1a0a &&
    text(12, 4) === "IHDR"
  ) {
    return {
      ...validateSize(data.getUint32(16), data.getUint32(20)),
      type: "image/png" as const,
    };
  }
  if (data.byteLength >= 30 && text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    const tag = text(12, 4);
    const u24 = (offset: number) =>
      data.getUint8(offset) |
      (data.getUint8(offset + 1) << 8) |
      (data.getUint8(offset + 2) << 16);
    if (tag === "VP8X") {
      if (data.getUint8(20) & 2)
        throw new Error(
          "Animated WebP files are unsupported. Import a still image.",
        );
      return {
        ...validateSize(u24(24) + 1, u24(27) + 1),
        type: "image/webp" as const,
      };
    }
    if (tag === "VP8L" && data.getUint8(20) === 0x2f) {
      const bits = data.getUint32(21, true);
      return {
        ...validateSize((bits & 16383) + 1, ((bits >>> 14) & 16383) + 1),
        type: "image/webp" as const,
      };
    }
    if (tag === "VP8 " && u24(23) === 0x2a019d) {
      return {
        ...validateSize(
          data.getUint16(26, true) & 16383,
          data.getUint16(28, true) & 16383,
        ),
        type: "image/webp" as const,
      };
    }
  }
  if (data.byteLength >= 4 && data.getUint16(0) === 0xffd8) {
    let offset = 2;
    while (offset + 4 < data.byteLength && data.getUint8(offset++) === 255) {
      while (offset < data.byteLength && data.getUint8(offset) === 255)
        offset++;
      if (offset + 2 >= data.byteLength) break;
      const marker = data.getUint8(offset++);
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const length = data.getUint16(offset);
      if (length < 2 || offset + length > data.byteLength) break;
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker) &&
        length >= 8
      ) {
        return {
          ...validateSize(
            data.getUint16(offset + 5),
            data.getUint16(offset + 3),
          ),
          type: "image/jpeg" as const,
        };
      }
      offset += length;
    }
  }
  throw new Error("Choose a valid PNG, JPEG, or still WebP image.");
}

export async function decodeImage(blob: Blob) {
  if (!blob.size || blob.size > MAX_FILE)
    throw new Error("Choose an image under 40 MB.");
  const header = imageHeader(await blob.arrayBuffer());
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(
      blob.type === header.type ? blob : blob.slice(0, blob.size, header.type),
    );
  } catch {
    throw new Error(
      "The browser could not decode this image. The file may be damaged or use unsupported encoding.",
    );
  }
  const sameDimensions =
    header.width === bitmap.width && header.height === bitmap.height;
  const rotatedJpeg =
    header.type === "image/jpeg" &&
    header.width === bitmap.height &&
    header.height === bitmap.width;
  if (!sameDimensions && !rotatedJpeg) {
    bitmap.close();
    throw new Error("The image dimensions do not match its header.");
  }
  return bitmap;
}

export function canvasBlob(
  canvas: HTMLCanvasElement,
  type: ImageMime = "image/png",
  quality?: number,
) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.type !== type)
          reject(new Error("The browser could not encode this image format."));
        else resolve(blob);
      },
      type,
      quality,
    ),
  );
}

export function artworkBlob(
  canvas: HTMLCanvasElement,
  type: ImageMime,
  quality: number,
  background: string,
) {
  if (type !== "image/jpeg") return canvasBlob(canvas, type, quality);
  const flattened = raster(canvas.width, canvas.height);
  flattened.context.fillStyle = background;
  flattened.context.fillRect(0, 0, canvas.width, canvas.height);
  flattened.context.drawImage(canvas, 0, 0);
  return canvasBlob(flattened.canvas, type, quality).finally(() => {
    flattened.canvas.width = 1;
    flattened.canvas.height = 1;
  });
}

export function filename(title: string, type: ImageMime) {
  const base =
    title
      .replace(/[<>:"/\\|?*]/g, "-")
      .replace(/[\p{Cc}]/gu, "")
      .replace(/[. ]+$/g, "")
      .trim() || "untitled-sketch";
  return `${base}.${type === "image/jpeg" ? "jpg" : type.split("/")[1]}`;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
