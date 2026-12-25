import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;
process.env.TEST_RUN ??= randomBytes(4).toString("hex");

/** Runs against the production build: `npm run build` first. */
export default defineConfig({
  testDir: "tests",
  globalTeardown: "./tests/after.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "unit", testMatch: "unit/*.spec.ts" },
    { name: "desktop", testMatch: "browser/*.spec.ts", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", testMatch: "browser/*.spec.ts", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `node --import ./tests/fake-services.mjs node_modules/next/dist/bin/next start -p ${PORT}`,
    url: `http://localhost:${PORT}/about`,
    reuseExistingServer: false,
    stderr: "pipe",
    env: { NEXT_TELEMETRY_DISABLED: "1", MUSICBRAINZ_GAP: "20" },
  },
});
