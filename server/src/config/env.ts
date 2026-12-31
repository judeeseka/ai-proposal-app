import { z } from "zod";

// Hosted environments set variables directly, so a missing file is fine. Existing values are never replaced.
try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

const claudeModels = ["claude-sonnet-5-5", "claude-haiku-5-5"] as const;
export type ClaudeModel = (typeof claudeModels)[number];

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1),
    /** Used by migrations only. */
    DATABASE_URL_DIRECT: z.string().optional(),
    APP_URL: z.url({ protocol: /^https?$/ }).transform((value) => new URL(value).origin),
    /** Shared with the Next.js server, the only caller Express accepts. */
    API_KEY: z.string().min(32, "must be at least 32 characters"),
    ANTHROPIC_API_KEY: z.string().min(1),
    CLAUDE_MODEL: z.enum(claudeModels).default("claude-sonnet-5-5"),
    ENSEND_SECRET: z.string().min(1),
    ENSEND_SENDER_ADDRESS: z.email(),
    ENSEND_SENDER_NAME: z.string().min(1).default("Koya Talent"),
    /** Unexpected errors are only logged when this is empty. */
    SENTRY_DSN: z.preprocess((value) => value || undefined, z.url().optional()),
    /** Checked by the seed command, the only code that needs them. */
    SEED_APPROVER_NAME: z.string().optional(),
    SEED_APPROVER_EMAIL: z.string().optional(),
  })
  .refine((e) => e.NODE_ENV !== "production" || e.APP_URL.startsWith("https://"), {
    path: ["APP_URL"],
    message: "must use https in production",
  });

const result = envSchema.safeParse(process.env);

if (!result.success) {
  // List names and reasons only, so secret values never reach the logs.
  const problems = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
  console.error(`Invalid environment variables:\n${problems.join("\n")}`);
  process.exit(1);
}

export const env = result.data;
