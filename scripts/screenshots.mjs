import { chromium, devices } from "playwright";
import { preview } from "vite";
import { mkdir } from "node:fs/promises";

const server = await preview({
  preview: { host: "127.0.0.1", port: 4190, strictPort: true },
});
const browser = await chromium.launch();
const output = "docs/screenshots";
await mkdir(output, { recursive: true });
try {
  const desktop = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  desktop.on("pageerror", (error) => {
    console.error(error);
    process.exitCode = 1;
  });
  await desktop.goto("http://127.0.0.1:4190/");
  await desktop.waitForFunction(
    () => document.querySelector("#title").value === "Quiet Orbit",
  );
  await desktop.locator("#paper").waitFor();
  await desktop.mouse.move(1350, 877);
  await desktop.screenshot({
    path: `${output}/desktop.png`,
    animations: "disabled",
  });
  await desktop.getByRole("button", { name: "Light theme" }).click();
  await desktop.mouse.move(1350, 877);
  await desktop.screenshot({
    path: `${output}/light.png`,
    animations: "disabled",
  });
  const mobile = await browser.newPage({
    ...devices["iPhone 14"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  });
  await mobile.goto("http://127.0.0.1:4190/");
  await mobile.waitForFunction(
    () => document.querySelector("#title").value === "Quiet Orbit",
  );
  await mobile.screenshot({
    path: `${output}/mobile.png`,
    animations: "disabled",
  });
  await mobile.getByRole("button", { name: "Properties", exact: true }).click();
  await mobile.mouse.move(4, 500);
  await mobile.screenshot({
    path: `${output}/mobile-properties.png`,
    animations: "disabled",
  });
  const social = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await social.goto("http://127.0.0.1:4190/");
  await social.waitForFunction(
    () => document.querySelector("#title").value === "Quiet Orbit",
  );
  await social.locator("#paper").waitFor();
  await social.mouse.move(1160, 611);
  await social.screenshot({
    path: "public/brand/social-preview.jpg",
    type: "jpeg",
    quality: 86,
    animations: "disabled",
  });
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
