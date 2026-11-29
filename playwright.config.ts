import { defineConfig, devices } from "@playwright/test";

// Mobile end-to-end tests against the production build (`vite preview`).
// Two phone profiles, both on Chromium so the suite runs anywhere:
// a mid/low-end Android (Pixel 5, CPU slowed 4x) and an iPhone-sized viewport.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: { command: "npm run build && npx vite preview --port 4173 --strictPort", url: "http://localhost:4173", reuseExistingServer: true, timeout: 180_000 },
  projects: [
    { name: "android", use: { ...devices["Pixel 5"] } },
    { name: "iphone", use: { ...devices["iPhone 13"], browserName: "chromium" } },
  ],
});
