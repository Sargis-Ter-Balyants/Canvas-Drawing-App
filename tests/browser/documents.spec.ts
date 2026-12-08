import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";
import {
  alpha,
  imageDownload,
  loaded,
  newDocument,
  pixel,
  tapAt,
  tool,
} from "./helpers.ts";

test("manual save, safe switch, recent documents, and deletion preserve the remaining local data", async ({
  page,
}) => {
  await loaded(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Autosave to this browser").uncheck();
  await page.getByRole("button", { name: "Close Settings" }).click();
  await newDocument(page, "First");
  await tapAt(page, 45, 50);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("button", { name: "Create document" }).click();
  const guard = page.getByRole("dialog", { name: "Save changes?" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Close New document" }).click();
  await alpha(page, 45, 50).toBe(255);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#save-state")).toHaveText("Saved locally");
  await newDocument(page, "Second");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#save-state")).toHaveText("Saved locally");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const gallery = page.getByRole("dialog", { name: "Open document" });
  await gallery.getByRole("button", { name: /^First/ }).click();
  await expect(
    page.getByRole("textbox", { name: "Document title" }),
  ).toHaveValue("First");
  await alpha(page, 45, 50).toBe(255);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await gallery
    .getByRole("button", { name: "Delete saved copy of First" })
    .click();
  const deletion = page.getByRole("dialog", { name: "Delete saved document?" });
  await deletion.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(gallery.getByRole("button", { name: /^First/ })).toBeVisible();
  await gallery
    .getByRole("button", { name: "Delete saved copy of First" })
    .click();
  await deletion
    .getByRole("button", { name: "Delete saved copy", exact: true })
    .click();
  await expect(gallery.getByRole("button", { name: /^First/ })).toHaveCount(0);
  await gallery.getByRole("button", { name: "Close Open document" }).click();
  await alpha(page, 45, 50).toBe(255);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Autosave to this browser").check();
  await page.getByRole("button", { name: "Close Settings" }).click();
  // Give a mistakenly rescheduled write time to complete before checking the gallery.
  await page.waitForTimeout(1000);
  await expect(page.locator("#save-state")).toHaveText("Saved copy removed");
  page.on("dialog", (prompt) => prompt.accept());
  await loaded(page);
  await expect(
    page.getByRole("textbox", { name: "Document title" }),
  ).toHaveValue("Second");
});

test("discarding changes on departure does not restart autosave during navigation", async ({
  page,
}) => {
  await loaded(page);
  const title = page.getByRole("textbox", { name: "Document title" });
  const savedTitle = await title.inputValue();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#save-state")).toHaveText("Saved locally");

  const destination = "https://www.allmighties.com/";
  await page.route(destination, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({ body: "AllMighties" });
  });
  await title.fill("Discarded draft");
  await page.getByRole("link", { name: "Back to AllMighties" }).click();
  const guard = page.getByRole("dialog", { name: "Save changes?" });
  await guard.getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(destination);

  await loaded(page);
  await expect(title).toHaveValue(savedTitle);
});

test("legacy migration restores actual alpha pixels, leaves the source data intact, and runs once", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("items")) return;
    const canvas = document.createElement("canvas");
    canvas.width = 28;
    canvas.height = 18;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#337799";
    context.fillRect(5, 5, 5, 5);
    localStorage.setItem("items", canvas.toDataURL("image/png"));
  });
  await loaded(page);
  await expect(
    page.getByRole("textbox", { name: "Document title" }),
  ).toHaveValue("Recovered sketch");
  await expect.poll(() => pixel(page, 6, 6)).toEqual([51, 119, 153, 255]);
  await alpha(page, 0, 0).toBe(0);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("items")?.startsWith("data:image/png;base64,"),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const gallery = page.getByRole("dialog", { name: "Open document" });
  await expect(
    gallery.getByRole("button", { name: /^Recovered sketch/ }),
  ).toHaveCount(1);
  await gallery
    .getByRole("button", { name: "Delete saved copy of Recovered sketch" })
    .click();
  await page
    .getByRole("button", { name: "Delete saved copy", exact: true })
    .click();
  await expect(
    gallery.getByRole("button", { name: /^Recovered sketch/ }),
  ).toHaveCount(0);
  page.on("dialog", (prompt) => prompt.accept());
  await loaded(page);
  await expect(
    page.getByRole("textbox", { name: "Document title" }),
  ).toHaveValue("Quiet Orbit");
});

test("write failures keep current artwork available, allow image export and recover on retry", async ({
  page,
}) => {
  await loaded(page);
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (storeNames, mode, options) {
      if (mode === "readwrite")
        throw new DOMException("Test quota error", "QuotaExceededError");
      return transaction.call(this, storeNames, mode, options);
    };
    window.addEventListener(
      "studio-test-storage-restored",
      () => {
        IDBDatabase.prototype.transaction = transaction;
      },
      { once: true },
    );
  });
  await newDocument(page, "Quota test");
  await tapAt(page, 45, 50);
  await expect(page.locator("#save-state")).toHaveText("Save failed");
  const output = await imageDownload(page, "image/png", { x: 45, y: 50 });
  expect(output.pixel[3]).toBe(255);
  await page.evaluate(() =>
    window.dispatchEvent(new Event("studio-test-storage-restored")),
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#save-state")).toHaveText("Saved locally");
  await loaded(page);
  await alpha(page, 45, 50).toBe(255);
});

test("PNG, JPEG and WebP import and export preserve original bounds and JPEG uses its selected background", async ({
  page,
}) => {
  await loaded(page);
  for (const [type, suffix] of [
    ["image/png", "png"],
    ["image/jpeg", "jpg"],
    ["image/webp", "webp"],
  ]) {
    const bytes = await page.evaluate(async (type) => {
      const canvas = document.createElement("canvas");
      canvas.width = 91;
      canvas.height = 53;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#226688";
      context.fillRect(4, 4, 50, 40);
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((blob) => resolve(blob!), type, 0.98),
      );
      return [...new Uint8Array(await blob.arrayBuffer())];
    }, type);
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await page.locator("#file").setInputFiles({
      name: `Sample.${suffix}`,
      mimeType: type,
      buffer: Buffer.from(bytes),
    });
    await expect(page.locator("#dimensions")).toHaveText("91 × 53 px");
    await expect(
      page.getByRole("textbox", { name: "Document title" }),
    ).toHaveValue("Sample");
    await expect(page.locator("#save-state")).toHaveText("Saved locally");
    await tool(page, "Eraser").click();
    await tapAt(page, 30, 23);
    await alpha(page, 30, 23).toBe(0);
    const exportResult = await imageDownload(
      page,
      type,
      { x: 30, y: 23 },
      type === "image/jpeg" ? "#a64d33" : undefined,
    );
    expect(exportResult).toMatchObject({
      width: 91,
      height: 53,
      name: `Sample.${suffix}`,
    });
    if (type === "image/jpeg") {
      expect(exportResult.signature.slice(0, 2)).toEqual([255, 216]);
      expect(exportResult.pixel[3]).toBe(255);
      expect(exportResult.pixel[0]).toBeGreaterThan(150);
      expect(exportResult.pixel[2]).toBeLessThan(70);
    } else expect(exportResult.pixel[3]).toBe(0);
    await expect(page.locator("#save-state")).toHaveText("Saved locally");
  }
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.locator("#file").setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid"),
  });
  await expect(page.locator("#open-error")).toHaveText(
    "Choose a valid PNG, JPEG, or still WebP image.",
  );
  await expect(
    page.getByRole("textbox", { name: "Document title" }),
  ).toHaveValue("Sample");
});
