import { expect, test } from "@playwright/test";
import {
  alpha,
  artColor,
  dragTo,
  imageDownload,
  loaded,
  newDocument,
  pixel,
  project,
  tapAt,
  tool,
} from "./helpers.ts";

test.beforeEach(async ({ page }) => {
  await loaded(page);
  await newDocument(page);
});

test("brush presets, pencil, temporary eraser and no-op gestures create meaningful history", async ({
  page,
}) => {
  await page.keyboard.press("P");
  await expect(tool(page, "Pencil")).toHaveAttribute("aria-pressed", "true");
  await tapAt(page, 30, 40);
  await alpha(page, 30, 40).toBeGreaterThan(200);
  await page.keyboard.press("B");
  for (const [index, preset] of [
    "solid",
    "soft",
    "marker",
    "calligraphy",
    "roller",
  ].entries()) {
    await page
      .getByRole("combobox", { name: "Preset", exact: true })
      .selectOption(preset);
    await dragTo(page, 36, 60 + index * 15, 105, 60 + index * 15);
    await alpha(page, 72, 60 + index * 15).toBeGreaterThan(0);
  }
  await tapAt(page, 72, 75, "right");
  await alpha(page, 72, 75).toBe(0);
  await expect(tool(page, "Brush")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Control+z");
  await alpha(page, 72, 75).toBeGreaterThan(0);
  await tool(page, "Eraser").click();
  await tapAt(page, 170, 10);
  await expect(
    page.getByRole("button", { name: "Redo", exact: true }),
  ).toBeEnabled();
  await tapAt(page, 30, 40);
  await alpha(page, 30, 40).toBe(0);
  await expect(
    page.getByRole("button", { name: "Redo", exact: true }),
  ).toBeDisabled();
});
test("reverse rectangles, circles, bucket fill and eyedropper use artwork pixels", async ({
  page,
}) => {
  await tool(page, "Rectangle").click();
  await dragTo(page, 140, 120, 20, 20);
  await alpha(page, 20, 70).toBe(255);
  await alpha(page, 65, 70).toBe(0);
  await page.getByLabel("Hex color").fill("#A63852");
  await page.getByLabel("Hex color").press("Enter");
  await tool(page, "Paint bucket").click();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await tapAt(page, 65, 70);
  await expect.poll(() => pixel(page, 65, 70)).toEqual([166, 56, 82, 255]);
  await alpha(page, 10, 10).toBe(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await alpha(page, 65, 70).toBe(0);
  await tool(page, "Eyedropper").click();
  await tapAt(page, 20, 70);
  await expect(page.getByLabel("Hex color")).toHaveValue("#222723");
  await tapAt(page, 10, 10);
  await expect(page.locator("#toast")).toHaveText(
    "Sampled a transparent pixel",
  );
  await expect(
    page.getByRole("button", { name: "Redo", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect.poll(() => pixel(page, 65, 70)).toEqual([166, 56, 82, 255]);
  await tool(page, "Ellipse").click();
  await page
    .getByRole("combobox", { name: "Shape", exact: true })
    .selectOption("fill");
  await page.getByLabel("Fill color", { exact: true }).fill("#BED585");
  await page.locator("#opacity").fill("100");
  await dragTo(page, 130, 88, 92, 65, "Shift");
  await expect.poll(() => pixel(page, 111, 69)).toEqual([190, 213, 133, 255]);
  await expect.poll(() => pixel(page, 130, 88)).toEqual([166, 56, 82, 255]);
});
test("line preview cancels cleanly, editable text is excluded from exports, and clear is undoable", async ({
  page,
}) => {
  await tool(page, "Line").click();
  const start = await project(page, 20, 30),
    end = await project(page, 150, 70);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.keyboard.down("Shift");
  await page.mouse.move(end.x, end.y);
  await alpha(page, 65, 30).toBe(255);
  await page.keyboard.press("Escape");
  await page.keyboard.up("Shift");
  await page.mouse.up();
  await alpha(page, 65, 30).toBe(0);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
  await dragTo(page, 20, 30, 150, 70, "Shift");
  await expect.poll(() => pixel(page, 65, 30)).toEqual(artColor);
  await tool(page, "Text").click();
  await tapAt(page, 25, 53);
  await page.getByLabel("Content").fill("HH\nHH");
  await page.getByLabel("Size (px)").fill("28");
  await page
    .getByRole("combobox", { name: "Weight", exact: true })
    .selectOption("700");
  await alpha(page, 30, 70).toBeGreaterThan(0);
  const preview = await imageDownload(page, "image/png", { x: 30, y: 70 });
  expect(preview.pixel[3]).toBe(0);
  await page.getByLabel("Content").press("Control+z");
  await expect(tool(page, "Text")).toHaveAttribute("aria-pressed", "true");
  await alpha(page, 65, 30).toBe(255);
  await page.getByLabel("Content").fill("HH\nHH");
  await page.getByRole("button", { name: "Place text" }).click();
  await alpha(page, 30, 70).toBeGreaterThan(0);
  await page.locator(".document-section summary").click();
  await page.getByRole("button", { name: "Clear artwork" }).click();
  await alpha(page, 65, 30).toBe(0);
  await alpha(page, 30, 70).toBe(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await alpha(page, 65, 30).toBe(255);
  await alpha(page, 30, 70).toBeGreaterThan(0);
});
