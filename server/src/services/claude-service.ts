import type { ZodType } from "zod";
import { type Claude, ClaudeError, type ClaudeReply } from "../config/claude.js";

export type CallResult = {
  usage: ClaudeReply["usage"] | null;
  stopReason: string | null;
  durationMs: number;
  /** Null when the output is usable. Never contains proposal text. */
  problem: string | null;
};

type Question<T> = {
  system: string;
  prompt: string;
  schema: ZodType<T>;
  /** Returns a problem if the output matches the schema but still can't be used. */
  check?: (output: T) => string | undefined;
  signal: AbortSignal;
  onCall: (result: CallResult) => Promise<void>;
};

const MAX_ATTEMPTS = 2;

function read<T>({ schema, check }: Question<T>, reply: ClaudeReply): { output: T } | { problem: string } {
  if (reply.stopReason !== "end_turn") return { problem: `stopped: ${reply.stopReason}` };
  let json: unknown;
  try {
    json = JSON.parse(reply.text);
  } catch {
    return { problem: "invalid JSON" };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return { problem: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.code}`).join("; ") };
  }
  const problem = check?.(parsed.data);
  return problem ? { problem } : { output: parsed.data };
}

/** Asks Claude and validates the answer. Unusable output is retried once; failed calls are not (FR-10c). */
export async function askClaude<T>(claude: Claude, question: Question<T>): Promise<T> {
  const { system, prompt, schema, signal, onCall } = question;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const started = performance.now();
    const durationMs = () => Math.round(performance.now() - started);
    let reply: ClaudeReply;
    try {
      reply = await claude.ask({ system, prompt, schema, signal });
    } catch (error) {
      await onCall({ usage: null, stopReason: null, durationMs: durationMs(), problem: "call failed" });
      throw error;
    }
    const result = read(question, reply);
    const problem = "problem" in result ? result.problem : null;
    await onCall({ usage: reply.usage, stopReason: reply.stopReason, durationMs: durationMs(), problem });
    if ("output" in result) return result.output;
    if (reply.stopReason === "refusal") {
      throw new ClaudeError("Claude declined to write this. Check the intake and material for anything unusual.");
    }
  }
  throw new ClaudeError("Claude's answer wasn't usable, even after a second try. Please try again.");
}
