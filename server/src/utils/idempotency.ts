import { createHash } from "node:crypto";

/** Identifies what a request asked for. Pass the fields in a fixed order. */
export const hashRequest = (parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
