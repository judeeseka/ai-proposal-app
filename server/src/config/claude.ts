import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ZodType } from "zod";
import { type ClaudeModel, env } from "./env.js";

export type ClaudeRequest = { system: string; prompt: string; schema: ZodType; signal: AbortSignal };

export type ClaudeReply = {
  /** The reply as Claude wrote it. Check stopReason, then validate it. */
  text: string;
  stopReason: string | null;
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheCreationTokens: number };
};

export type Claude = { model: ClaudeModel; ask(request: ClaudeRequest): Promise<ClaudeReply> };

/** The message is safe to show the user. */
export class ClaudeError extends Error {}

function explain(error: unknown) {
  if (error instanceof Anthropic.APIUserAbortError || error instanceof Anthropic.APIConnectionTimeoutError) {
    return "Claude took too long to respond. Please try again.";
  }
  if (error instanceof Anthropic.APIConnectionError) return "Claude could not be reached. Please try again.";
  if (error instanceof Anthropic.RateLimitError) return "Claude is receiving too many requests. Wait a minute and try again.";
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return "The app can't sign in to Claude. Ask an administrator to check its API key.";
  }
  if (error instanceof Anthropic.APIError && (error.status ?? 0) >= 500) {
    return "Claude is temporarily unavailable. Please try again.";
  }
  return "Claude refused the request. Please try again, and report it if it keeps happening.";
}

export function createClaude(model: ClaudeModel): Claude {
  // No hidden retries, so the generation log records every call.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0 });
  return {
    model,
    async ask({ system, prompt, schema, signal }) {
      try {
        const message = await client.messages.create(
          {
            model,
            max_tokens: 16_000,
            // Set explicitly, because the default differs between models.
            output_config: { effort: "medium", format: zodOutputFormat(schema) },
            system,
            messages: [{ role: "user", content: prompt }],
          },
          { signal },
        );
        return {
          text: message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join(""),
          stopReason: message.stop_reason,
          usage: {
            inputTokens: message.usage.input_tokens,
            outputTokens: message.usage.output_tokens,
            cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
            cacheCreationTokens: message.usage.cache_creation_input_tokens ?? 0,
          },
        };
      } catch (error) {
        throw new ClaudeError(explain(error), { cause: error });
      }
    },
  };
}

export const claude = createClaude(env.CLAUDE_MODEL);
export const noteClaude = createClaude(env.CLAUDE_NOTE_MODEL);
