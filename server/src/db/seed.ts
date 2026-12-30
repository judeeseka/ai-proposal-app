import { z } from "zod";
import { env } from "../config/env.js";
import { seedApprover } from "../services/seed-service.js";
import { closeDb } from "./index.js";

const approver = z
  .object({ name: z.string().trim().min(1), email: z.email() })
  .safeParse({ name: env.SEED_APPROVER_NAME, email: env.SEED_APPROVER_EMAIL });

if (!approver.success) {
  console.error("Set SEED_APPROVER_NAME and a valid SEED_APPROVER_EMAIL in server/.env.");
  process.exit(1);
}

try {
  const url = await seedApprover({ ...approver.data, reset: process.argv.includes("--reset") });
  // Printed rather than logged: the link is a secret meant for this terminal only.
  console.log(
    url
      ? `Open this one-time link to set the password:\n${url}`
      : "That account already exists. Add -- --reset to create a new password link.",
  );
} finally {
  await closeDb();
}
