import { z } from "zod";

/** Loads server/.env for local development. Hosted environments set variables directly. */
export function loadEnvFile() {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

const appUrl = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value).origin);

const baseSchema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_URL: appUrl,
});

const serverSchema = baseSchema
  .extend({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),
    ENSEND_SECRET: z.string().min(1),
    ENSEND_SENDER_ADDRESS: z.email(),
    ENSEND_SENDER_NAME: z.string().min(1).default("Koya Talent"),
  })
  .refine(
    (c) => c.NODE_ENV !== "production" || c.APP_URL.startsWith("https://"),
    {
      path: ["APP_URL"],
      message: "must use https in production",
    },
  );

export type Config = z.infer<typeof serverSchema>;

function parse<T extends z.ZodType>(
  schema: T,
  env: NodeJS.ProcessEnv,
): z.infer<T> {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  // List names and reasons only, so secret values never reach the logs.
  const problems = result.error.issues.map(
    (i) => `  ${i.path.join(".")}: ${i.message}`,
  );
  throw new Error(`Invalid environment variables:\n${problems.join("\n")}`);
}

export const readConfig = (env: NodeJS.ProcessEnv = process.env) =>
  parse(serverSchema, env);
export const readBaseConfig = (env: NodeJS.ProcessEnv = process.env) =>
  parse(baseSchema, env);
