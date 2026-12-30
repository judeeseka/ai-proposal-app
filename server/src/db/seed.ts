import { z } from "zod";
import { loadEnvFile, readBaseConfig } from "../config.js";
import { connect } from "./client.js";
import { seedApprover } from "./seedApprover.js";

loadEnvFile();
const config = readBaseConfig();
const approver = z
  .object({ SEED_APPROVER_NAME: z.string().trim().min(1), SEED_APPROVER_EMAIL: z.email() })
  .safeParse(process.env);

if (!approver.success) {
  console.error("Set SEED_APPROVER_NAME and a valid SEED_APPROVER_EMAIL in server/.env.");
  process.exit(1);
}

const { db, close } = connect(config.DATABASE_URL);
try {
  const url = await seedApprover(db, {
    name: approver.data.SEED_APPROVER_NAME,
    email: approver.data.SEED_APPROVER_EMAIL,
    appUrl: config.APP_URL,
    reset: process.argv.includes("--reset"),
  });
  console.log(
    url
      ? `Open this one-time link to set the password:\n${url}`
      : "That account already exists. Add -- --reset to create a new password link.",
  );
} finally {
  await close();
}
