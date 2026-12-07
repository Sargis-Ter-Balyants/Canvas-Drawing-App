import { expect, test } from "@playwright/test";
import {
  alpha,
  artColor,
  dragTo,
  imageDownload,
  loaded,
  newDocument,
  pixel,
} from "./helpers.ts";

test("draw, zoom, undo, reload and export through the browser’s Canvas implementation", async ({
  page,
  browserName,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await loaded(page);
  await newDocument(page, `Core ${browserName}`);
  await dragTo(page, 25, 38, 150, 80);
  await expect
    .poll(async () => {
      const actual = await pixel(page, 80, 57);
      return Math.max(
        ...artColor.map((channel, index) => Math.abs(channel - actual[index])),
      );
    })
    .toBeLessThanOrEqual(2);
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await alpha(page, 80, 57).toBe(255);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await alpha(page, 80, 57).toBe(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await alpha(page, 80, 57).toBe(255);
  await expect(page.locator("#save-state")).toHaveText("Saved locally");
  await loaded(page);
  await expect(
    page.getByRole("textbox", { name: "Document title" }),
  ).toHaveValue(`Core ${browserName}`);
  await alpha(page, 80, 57).toBe(255);
  const result = await imageDownload(page, "image/png", { x: 0, y: 0 });
  expect(result).toMatchObject({
    width: 180,
    height: 140,
    pixel: [0, 0, 0, 0],
    name: `Core ${browserName}.png`,
  });
  expect(result.signature.slice(0, 4)).toEqual([137, 80, 78, 71]);
  expect(errors).toEqual([]);
});
