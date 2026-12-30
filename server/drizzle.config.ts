import { defineConfig } from "drizzle-kit";
import { loadEnvFile } from "./src/config.js";

loadEnvFile();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  // Migrations need Neon's direct connection, not the pooled one.
  dbCredentials: {
    url: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL ?? "",
    ssl: "verify-full",
  },
});
