import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const backendDir = path.join(__dirname, "..", "backend");
/** Dedicated e2e port so a local :8000 backend does not block Playwright. */
const E2E_BACKEND_URL = "http://localhost:8010";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: {
    // Use localhost (not 127.0.0.1): Next.js 16 blocks cross-origin
    // dev resources from 127.0.0.1 unless allowedDevOrigins is set.
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "npm run dev",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
    },
    {
      command:
        ".venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8010",
      cwd: backendDir,
      url: `${E2E_BACKEND_URL}/health`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
