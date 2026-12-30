import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { draftSchema } from "../src/services/generation-prompts.js";

const { createClaude, ClaudeError } = await vi.importActual<typeof import("../src/config/claude.js")>("../src/config/claude.js");

afterEach(() => vi.unstubAllGlobals());

const request = (signal = new AbortController().signal) => ({ system: "s", prompt: "p", schema: draftSchema as z.ZodType, signal });
const answer = (status: number, body: object) =>
  vi.fn<typeof fetch>(async () => Response.json(body, { status }));

it("sends one structured request and reads text and tokens", async () => {
  const send = answer(200, {
    type: "message",
    role: "assistant",
    content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: "{}" }],
    stop_reason: "end_turn",
    usage: { input_tokens: 3, output_tokens: 4, cache_read_input_tokens: null, cache_creation_input_tokens: 5 },
  });
  vi.stubGlobal("fetch", send);
  expect(await createClaude("claude-haiku-5-5").ask(request())).toEqual({
    text: "{}",
    stopReason: "end_turn",
    usage: { inputTokens: 3, outputTokens: 4, cacheReadTokens: 0, cacheCreationTokens: 5 },
  });
  const body = JSON.parse(String(send.mock.calls[0]![1]!.body));
  expect(body).toMatchObject({ model: "claude-haiku-5-5", output_config: { effort: "medium", format: { type: "json_schema" } } });
  expect(body).not.toHaveProperty("tools");
});

it.each([
  [429, "too many requests"],
  [401, "API key"],
  [529, "temporarily unavailable"],
  [400, "refused the request"],
])("explains a %i without retrying", async (status, message) => {
  const send = answer(status, { type: "error", error: { type: "x", message: "internal" } });
  vi.stubGlobal("fetch", send);
  const failure = createClaude("claude-sonnet-5-5").ask(request());
  await expect(failure).rejects.toThrow(ClaudeError);
  await expect(failure).rejects.toThrow(message);
  expect(send).toHaveBeenCalledTimes(1);
});

it("explains a timeout", async () => {
  vi.stubGlobal("fetch", (_url: unknown, init: RequestInit) =>
    new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))),
  );
  await expect(createClaude("claude-sonnet-5-5").ask(request(AbortSignal.timeout(20)))).rejects.toThrow("too long");
});
