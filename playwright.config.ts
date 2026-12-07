import { defineConfig, devices } from "@playwright/test";

const port = process.env.CANVAS_TEST_PORT || "4187";
const url = `http://127.0.0.1:${port}`;
const firefoxRoot = process.env.CANVAS_FIREFOX_PROFILE_ROOT;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  use: { baseURL: url, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      testMatch: "compatibility.spec.ts",
      use: {
        ...devices["Desktop Firefox"],
        launchOptions: firefoxRoot
          ? { env: { ...process.env, CFFIXED_USER_HOME: firefoxRoot } }
          : {},
      },
    },
    {
      name: "webkit",
      testMatch: "compatibility.spec.ts",
      use: { ...devices["Desktop Safari"] },
    },
  ],
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url,
    reuseExistingServer: false,
  },
});
