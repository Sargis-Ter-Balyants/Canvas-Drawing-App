import { expect, test } from "@playwright/test";
import {
  alpha,
  dragTo,
  imageDownload,
  loaded,
  newDocument,
  project,
  tapAt,
  tool,
} from "./helpers.ts";

test("responsive shell fits all requested widths and resizing preserves artwork", async ({
  page,
}) => {
  await loaded(page);
  await newDocument(page, "Responsive");
  await dragTo(page, 25, 38, 150, 80);
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 960 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    await expect(
      page.getByRole("navigation", { name: "Drawing tools" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Export", exact: true }),
    ).toBeInViewport();
    if (width <= 860) {
      await page
        .getByRole("button", { name: "Properties", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Properties" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Close properties" }).click();
    } else
      await expect(
        page.getByRole("heading", { name: "Properties" }),
      ).toBeVisible();
    await alpha(page, 80, 57).toBe(255);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await alpha(page, 80, 57).toBe(255);
  await page.getByRole("button", { name: "Light theme" }).click();
  await alpha(page, 80, 57).toBe(255);
});

test("fullscreen opens and exits with the editor controls and artwork intact", async ({
  page,
}) => {
  await loaded(page);
  await newDocument(page, "Fullscreen sketch");
  await tapAt(page, 65, 60);
  await alpha(page, 65, 60).toBe(255);
  const enter = page.getByRole("button", { name: "Fullscreen", exact: true });
  const exit = page.getByRole("button", { name: "Exit fullscreen" });

  await enter.click();
  await expect(exit).toBeVisible();
  expect(
    await page.evaluate(
      () => document.fullscreenElement === document.documentElement,
    ),
  ).toBe(true);
  await expect(tool(page, "Brush")).toBeVisible();
  await alpha(page, 65, 60).toBe(255);
  await tapAt(page, 115, 100);
  await alpha(page, 115, 100).toBe(255);

  await exit.click();
  await expect(enter).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  await alpha(page, 115, 100).toBe(255);

  await enter.press("Enter");
  await expect(exit).toBeVisible();
  await page.evaluate(() => document.exitFullscreen());
  await expect(enter).toBeVisible();
});

test("the fullscreen action is hidden when the browser cannot provide it", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "fullscreenEnabled", { value: false });
  });
  await loaded(page);
  await expect(page.locator("#fullscreen")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Fit to screen" }),
  ).toBeVisible();
});

test("pointer cancellation and capture outside the artwork preserve committed data", async ({
  page,
}) => {
  await loaded(page);
  await newDocument(page, "Capture");
  const point = await project(page, 45, 45);
  const stage = page.locator("#stage");
  await stage.evaluate((node, point) => {
    node.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        pointerId: 37,
        pointerType: "pen",
        button: 0,
        pressure: 0.8,
        clientX: point.x,
        clientY: point.y,
      }),
    );
  }, point);
  await alpha(page, 45, 45).toBeGreaterThan(0);
  await stage.evaluate((node) =>
    node.dispatchEvent(
      new PointerEvent("pointercancel", {
        bubbles: true,
        pointerId: 37,
        pointerType: "pen",
      }),
    ),
  );
  await alpha(page, 45, 45).toBe(0);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
  await dragTo(page, 28, 75, -90, 75);
  await alpha(page, 1, 75).toBe(255);
  const start = await project(page, 20, 95);
  const outside = await project(page, -140, 100);
  const finish = await project(page, 64, 100);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(outside.x, outside.y);
  await page.mouse.move(finish.x, finish.y);
  await page.mouse.up();
  await alpha(page, 64, 100).toBe(255);
});

for (const name of ["Pencil", "Brush"]) {
  test(`a fast ${name} stroke survives unexpected pointer capture loss`, async ({
    page,
  }) => {
    await loaded(page);
    await newDocument(page, "Interrupted stroke");
    await tool(page, name).click();
    const stage = page.locator("#stage");
    await stage.evaluate((node) => {
      node.addEventListener(
        "gotpointercapture",
        (event) => {
          node.dataset.testPointerId = String(
            (event as PointerEvent).pointerId,
          );
        },
        { once: true },
      );
    });
    const start = await project(page, 24, 55);
    const end = await project(page, 148, 55);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y);
    await alpha(page, 85, 55).toBeGreaterThan(200);

    await stage.evaluate((node) => {
      const id = Number(node.dataset.testPointerId);
      if (!node.hasPointerCapture(id))
        throw new Error("The drawing stage did not capture the mouse");
      node.releasePointerCapture(id);
    });
    await page.mouse.move(12, 40);
    await page.mouse.up();
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    await expect(undo).toBeEnabled();
    await alpha(page, 85, 55).toBeGreaterThan(200);
    await undo.click();
    await alpha(page, 85, 55).toBe(0);
    await expect(undo).toBeDisabled();
  });
}

test("a mouse move with no button held recovers a missed release without adding a tail", async ({
  page,
}) => {
  await loaded(page);
  await newDocument(page, "Missed release");
  const stage = page.locator("#stage");
  const start = await project(page, 24, 55);
  const end = await project(page, 100, 55);
  const hover = await project(page, 150, 105);
  await stage.evaluate(
    (node, { start, end, hover }) => {
      function send(
        type: string,
        point: { x: number; y: number },
        buttons: number,
      ) {
        node.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 37,
            pointerType: "mouse",
            clientX: point.x,
            clientY: point.y,
            buttons,
          }),
        );
      }
      send("pointerdown", start, 1);
      send("pointermove", end, 1);
      send("pointermove", hover, 0);
    },
    { start, end, hover },
  );

  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeEnabled();
  await alpha(page, 60, 55).toBe(255);
  await alpha(page, 130, 85).toBe(0);
  await undo.click();
  await alpha(page, 60, 55).toBe(0);

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y);
  await alpha(page, 60, 55).toBe(255);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await alpha(page, 60, 55).toBe(0);
  await expect(undo).toBeDisabled();
});

test("touch input, pinch cancellation and high-DPI output work in a mobile browser profile", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  await loaded(page);
  await newDocument(page, "Touch");
  const tap = await project(page, 30, 30);
  await page.touchscreen.tap(tap.x, tap.y);
  await alpha(page, 30, 30).toBe(255);
  await page.getByRole("button", { name: "Undo", exact: true }).tap();
  await alpha(page, 30, 30).toBe(0);
  const client = await context.newCDPSession(page);
  const a = await project(page, 45, 65),
    b = await project(page, 130, 65);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ ...a, id: 1 }],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { ...a, id: 1 },
      { ...b, id: 2 },
    ],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: a.x - 31, y: a.y, id: 1 },
      { x: b.x + 31, y: b.y, id: 2 },
    ],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(async () =>
      Number(
        (await page.locator("#zoom-value").textContent())?.replace("%", ""),
      ),
    )
    .toBeGreaterThan(100);
  await alpha(page, 45, 65).toBe(0);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
  const point = await project(page, 48, 42);
  await page.touchscreen.tap(point.x, point.y);
  await alpha(page, 48, 42).toBe(255);
  const ratio = await page
    .locator("#surface")
    .evaluate((node) => (node as HTMLCanvasElement).width / node.clientWidth);
  expect(ratio).toBe(2);
  const output = await imageDownload(page, "image/png", { x: 48, y: 42 });
  expect(output).toMatchObject({
    width: 180,
    height: 140,
    pixel: [34, 39, 35, 255],
  });
  await context.close();
});

test("pen pressure changes the raster footprint and preview-free export", async ({
  page,
}) => {
  await loaded(page);
  await newDocument(page, "Pen");
  await tool(page, "Brush").click();
  for (const [x, pressure] of [
    [50, 0.2],
    [130, 1],
  ]) {
    const point = await project(page, x, 60);
    await page.locator("#stage").evaluate(
      (stage, { point, pressure }) => {
        const common = {
          bubbles: true,
          clientX: point.x,
          clientY: point.y,
          pointerId: 123,
          pointerType: "pen",
          button: 0,
        };
        stage.dispatchEvent(
          new PointerEvent("pointerdown", { ...common, pressure }),
        );
        stage.dispatchEvent(
          new PointerEvent("pointerup", { ...common, pressure: 0 }),
        );
      },
      { point, pressure },
    );
  }
  await alpha(page, 50, 60).toBeGreaterThan(0);
  await alpha(page, 50, 68).toBe(0);
  await alpha(page, 130, 68).toBe(255);
  await tapAt(page, 120, 10);
  await alpha(page, 120, 10).toBe(255);
});

test("large fills update history only on commit and Escape cancels an in-flight worker", async ({
  page,
}) => {
  await loaded(page);
  await newDocument(page, "Large fill", 2160, 1080);
  await tool(page, "Paint bucket").click();
  const point = await project(page, 500, 450);
  await page.locator("#stage").evaluate((stage, point) => {
    const common = {
      bubbles: true,
      clientX: point.x,
      clientY: point.y,
      pointerId: 100,
      pointerType: "mouse",
      button: 0,
    };
    stage.dispatchEvent(new PointerEvent("pointerdown", common));
    stage.dispatchEvent(new PointerEvent("pointerup", common));
    if (stage.getAttribute("aria-busy") !== "true")
      throw new Error("Expected an in-flight fill");
    stage.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }),
    );
  }, point);
  await expect(page.locator("#working")).toBeHidden();
  await alpha(page, 500, 450).toBe(0);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
  await tapAt(page, 500, 450);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeEnabled();
  await alpha(page, 500, 450).toBe(255);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await alpha(page, 500, 450).toBe(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await alpha(page, 500, 450).toBe(255);
});

test("panning, anchored zoom, and actual size change only the view", async ({
  page,
}) => {
  await loaded(page);
  await newDocument(page, "Viewport");
  await dragTo(page, 25, 38, 150, 80);
  const previous = await project(page, 80, 57);
  await tool(page, "Pan").click();
  await dragTo(page, 70, 60, 110, 93);
  const panned = await project(page, 80, 57);
  expect(panned.x - previous.x).toBeCloseTo(40, 0);
  expect(panned.y - previous.y).toBeCloseTo(33, 0);
  await page.mouse.move(panned.x, panned.y);
  await page.mouse.wheel(0, -120);
  await expect(page.locator("#zoom-value")).not.toHaveText("100%");
  const anchor = await project(page, 80, 57);
  expect(Math.abs(anchor.x - panned.x)).toBeLessThan(2);
  expect(Math.abs(anchor.y - panned.y)).toBeLessThan(2);
  await alpha(page, 80, 57).toBe(255);
  await page.getByRole("button", { name: "Actual size (100%)" }).click();
  await expect(page.locator("#zoom-value")).toHaveText("100%");
  await page.getByRole("button", { name: "Fit to screen" }).click();
  await alpha(page, 80, 57).toBe(255);
});
