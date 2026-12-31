import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: "test/globalSetup.ts",
    setupFiles: "test/setup.ts",
    // Set here so values in server/.env are never used: tests must not reach Neon, Claude or Ensend.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgres://unused.invalid/test",
      DATABASE_URL_DIRECT: "",
      APP_URL: "http://localhost:3000",
      API_KEY: "test-api-key-that-is-long-enough-to-pass",
      ANTHROPIC_API_KEY: "unused",
      CLAUDE_MODEL: "claude-sonnet-5-5",
      SENTRY_DSN: "",
      ENSEND_SECRET: "unused",
      ENSEND_SENDER_ADDRESS: "test@example.com",
      ENSEND_SENDER_NAME: "Koya Talent",
    },
    // Each file runs its own in-process PostgreSQL, so cap how many run at once.
    maxWorkers: 3,
    hookTimeout: 30_000,
    testTimeout: 15_000,
  },
});
