import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

export async function loaded(page: Page) {
  await page.goto("/");
  await expect
    .poll(() =>
      page.locator("#studio").evaluate((node) => !(node as HTMLElement).inert),
    )
    .toBe(true);
  await expect(page.locator("#paper")).toBeVisible();
}

export async function newDocument(
  page: Page,
  title = "Test sketch",
  width = 180,
  height = 140,
  background = "transparent",
) {
  await page.getByRole("button", { name: "New", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "New document" });
  await modal.getByLabel("Title", { exact: true }).fill(title);
  await modal.getByLabel("Width (px)").fill(String(width));
  await modal.getByLabel("Height (px)").fill(String(height));
  await modal
    .getByRole("combobox", { name: "Background", exact: true })
    .selectOption(background);
  await modal.getByRole("button", { name: "Create document" }).click();
  await expect(
    page.getByRole("textbox", { name: "Document title" }),
  ).toHaveValue(title);
  await expect(page.locator("#dimensions")).toHaveText(
    `${width} × ${height} px`,
  );
  await expect(page.locator("#paper")).toBeVisible();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
export async function project(page: Page, x: number, y: number) {
  return await page.evaluate(
    ({ x, y }) => {
      const paper = document.querySelector("#paper")!.getBoundingClientRect();
      const width = Number(
        document.querySelector("#dimensions")!.textContent!.split(" ")[0],
      );
      const zoom = paper.width / width;
      return { x: paper.left + x * zoom, y: paper.top + y * zoom };
    },
    { x, y },
  );
}
export async function tapAt(
  page: Page,
  x: number,
  y: number,
  button: "left" | "right" = "left",
) {
  const position = await project(page, x, y);
  await page.mouse.click(position.x, position.y, { button });
}
export async function dragTo(
  page: Page,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  hold?: string,
) {
  const a = await project(page, x1, y1),
    b = await project(page, x2, y2);
  await page.mouse.move(a.x, a.y);
  if (hold) await page.keyboard.down(hold);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
  if (hold) await page.keyboard.up(hold);
}
export async function pixel(page: Page, x: number, y: number) {
  return await page.evaluate(
    ({ x, y }) => {
      const surface = document.querySelector<HTMLCanvasElement>("#surface")!;
      const stage = surface.getBoundingClientRect(),
        paper = document.querySelector("#paper")!.getBoundingClientRect();
      const width = Number(
        document.querySelector("#dimensions")!.textContent!.split(" ")[0],
      );
      const zoom = paper.width / width;
      const backingX = Math.floor(
        ((paper.left - stage.left + (x + 0.5) * zoom) * surface.width) /
          stage.width,
      );
      const backingY = Math.floor(
        ((paper.top - stage.top + (y + 0.5) * zoom) * surface.height) /
          stage.height,
      );
      return [
        ...surface.getContext("2d")!.getImageData(backingX, backingY, 1, 1)
          .data,
      ];
    },
    { x, y },
  );
}
export const alpha = (page: Page, x: number, y: number) =>
  expect.poll(async () => (await pixel(page, x, y))[3]);
export const artColor = [34, 39, 35, 255];
export const tool = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Drawing tools" })
    .getByRole("button", { name, exact: true });
export async function imageDownload(
  page: Page,
  type: string = "image/png",
  point = { x: 0, y: 0 },
  background?: string,
) {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Export artwork" });
  await modal
    .getByRole("combobox", { name: "Format", exact: true })
    .selectOption(type);
  if (background) await modal.getByLabel("JPEG background").fill(background);
  const event = page.waitForEvent("download");
  await modal.getByRole("button", { name: "Download" }).click();
  const download = await event;
  const bytes = [...(await readFile((await download.path())!))];
  return await page.evaluate(
    async ({ bytes, point, type, name }) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type }),
      );
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      return {
        width: canvas.width,
        height: canvas.height,
        pixel: [...ctx.getImageData(point.x, point.y, 1, 1).data],
        name,
        signature: bytes.slice(0, 12),
      };
    },
    { bytes, point, type, name: download.suggestedFilename() },
  );
}
