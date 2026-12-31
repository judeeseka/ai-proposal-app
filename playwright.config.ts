import { defineConfig, devices } from "@playwright/test";
import { API_KEY, APP_PORT, APP_URL, CONTROL_PORT, SENTRY_DSN, SERVER_PORT } from "./e2e/settings.mts";

const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  // One server and one database are shared, and a test can put the server to sleep.
  workers: 1,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: isCi ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: APP_URL, trace: "retain-on-failure", ...devices["Desktop Chrome"] },
  projects: [
    { name: "desktop" },
    { name: "mobile", grep: /@mobile/, use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
  ],
  webServer: [
    { command: "npx tsx --tsconfig server/tsconfig.json e2e/server.mts", url: `http://localhost:${CONTROL_PORT}/emails`, stdout: "pipe" },
    {
      command: `npm run build -w client && npm run start -w client -- -p ${APP_PORT}`,
      url: `${APP_URL}/login`,
      timeout: 240_000,
      env: {
        API_URL: `http://localhost:${SERVER_PORT}`,
        API_KEY,
        CLIENT_IP_HEADER: "",
        NEXT_PUBLIC_SENTRY_DSN: SENTRY_DSN,
      },
    },
  ],
});
