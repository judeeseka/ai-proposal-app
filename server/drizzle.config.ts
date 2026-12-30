import { defineConfig } from "drizzle-kit";
import { env } from "./src/config/env.js";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  // Migrations need Neon's direct connection, not the pooled one.
  dbCredentials: { url: env.DATABASE_URL_DIRECT || env.DATABASE_URL, ssl: "verify-full" },
});
