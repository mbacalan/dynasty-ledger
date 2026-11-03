import { chat, fromSpecTokenUsage, type TokenUsage } from "@tanstack/ai";
import { type AnthropicSystemPromptMetadata, createAnthropicChat } from "@tanstack/ai-anthropic";
import { modelById, type ModelId, type Usage } from "./models.ts";
import { RULES } from "./prompts.ts";

// The only module that talks to a provider. It's imported on first use, so the SDK stays out of
// the main bundle.

export interface WriteRequest {
  apiKey: string;
  model: ModelId;
  /** The character sheet, the story so far and the journal part: cached for the next request. */
  context: string;
  instruction: string;
  effort: "low" | "medium";
  maxTokens: number;
  abort: AbortController;
}

export interface Written {
  text: string;
  usage: Usage;
  /** "length" when it hit maxTokens; "refused" when the model declined. */
  finish: "stop" | "length" | "refused";
}

export class WriteError extends Error {}

function toUsage(raw: unknown): Usage {
  const usage = Array.isArray(raw) ? fromSpecTokenUsage(raw) : (raw as TokenUsage | undefined);
  return {
    input: usage?.promptTokens ?? 0,
    output: usage?.completionTokens ?? 0,
    cacheRead: usage?.promptTokensDetails?.cachedTokens ?? 0,
    cacheWrite: usage?.promptTokensDetails?.cacheWriteTokens ?? 0,
  };
}

/** Streams one piece, calling `onText` with everything written so far. */
export async function write(
  request: WriteRequest,
  onText: (text: string) => void,
): Promise<Written> {
  const { apiKey, model, context, instruction, effort, maxTokens, abort } = request;
  // The key is the player's own; it goes from their browser to Anthropic and nowhere else.
  const adapter = createAnthropicChat(model, apiKey, { dangerouslyAllowBrowser: true });
  const stream = chat({
    adapter,
    threadId: crypto.randomUUID(),
    systemPrompts: [
      RULES,
      {
        content: context,
        metadata: { cache_control: { type: "ephemeral" } } satisfies AnthropicSystemPromptMetadata,
      },
    ],
    messages: [{ role: "user", content: instruction }],
    reasoning: effort,
    modelOptions: {
      max_tokens: maxTokens,
      ...(modelById(model).fallback && { fallbacks: "default" as const }),
    },
    abortController: abort,
  });

  let text = "";
  let usage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let finish: Written["finish"] = "stop";
  for await (const chunk of stream) {
    if (chunk.type === "TEXT_MESSAGE_CONTENT" && chunk.delta) {
      text += chunk.delta;
      onText(text);
    } else if (chunk.type === "RUN_FINISHED") {
      usage = toUsage(chunk.usage);
      if (chunk.finishReason === "length") finish = "length";
      if (chunk.finishReason === "content_filter") finish = "refused";
    } else if (chunk.type === "RUN_ERROR") {
      throw new WriteError(chunk.error?.message ?? chunk.message ?? "The request failed.");
    }
  }
  return { text, usage, finish };
}
