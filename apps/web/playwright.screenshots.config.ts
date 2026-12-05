import { defineConfig } from "@playwright/test";

const PORT = 3000;

export default defineConfig({
  testDir: "./tests",
  testMatch: ["screenshots.spec.ts", "e2e.spec.ts"],
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: "chromium",
    reducedMotion: "reduce",
  },
  projects: [
    { name: "1440", use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
    { name: "390", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: `node node_modules/next/dist/bin/next build && node node_modules/next/dist/bin/next start --port ${PORT}`,
    url: `http://localhost:${PORT}/a/0.0.2`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
