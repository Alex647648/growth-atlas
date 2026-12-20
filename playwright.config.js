import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.js",
  workers: 1,
  timeout: 20000,
  use: {
    channel: process.env.CHROME_CHANNEL || undefined,
    viewport: { width: 1440, height: 940 },
    actionTimeout: 4000,
  },
});
