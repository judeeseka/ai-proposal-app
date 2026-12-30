import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: "test/globalSetup.ts",
    // Each file runs its own in-process PostgreSQL, so cap how many run at once.
    maxWorkers: 3,
    hookTimeout: 30_000,
    testTimeout: 15_000,
  },
});
