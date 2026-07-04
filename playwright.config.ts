import { defineConfig, devices } from "@playwright/test";

// Headless Chromium cannot render Phaser's WebGL context without these
// flags (verified empirically): without them Phaser throws "Framebuffer
// Unsupported" and the battle scene never renders.
const CHROMIUM_WEBGL_ARGS = [
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
];

const PORT = 5173;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // All in-test waits are condition-based (waitForFunction on real game
  // state), so this is headroom for slow CI runners (measured ~2.4x slower
  // than local), not a knob that masks failures.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        launchOptions: {
          args: CHROMIUM_WEBGL_ARGS,
        },
      },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 5173 --strictPort",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
