/**
 * Our conversations are kept in the OpenAI shape: an assistant turn lists its
 * calls in `tool_calls`, and each result is its own `role: "tool"` message.
 * Anthropic's Messages API has neither. A call is a `tool_use` block inside the
 * assistant turn, a result is a `tool_result` block inside a user turn, and the
 * only roles are user and assistant.
 *
 * The native provider used to pass the OpenAI shape straight through, so any
 * request that carried a tool result was refused (400, `role: "tool"`). On a
 * creator's own Anthropic key the Studio assistant made its first tool call
 * and then stopped with "the AI model service returned an error" every time.
 *
 * Kept apart from the provider so the request shape is testable without a
 * live API call.
 */
import type { ChatMessage, MessageContent } from "./types.js";

type Block = Record<string, unknown>;

export interface AnthropicMessage {
  role: "user" | "assistant";
  content: string | Block[];
}

/** Convert OpenAI-format content to Anthropic content blocks */
export function toAnthropicContent(content: MessageContent): string | Block[] {
  if (typeof content === "string") return content;

  return content.map((part) => {
    if (part.type === "text") return { type: "text", text: part.text };
    if (part.type === "image_url") {
      const url = part.image_url.url;
      // data:image/png;base64,... → extract media_type and data
      const match = url.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        return {
          type: "image",
          source: { type: "base64", media_type: match[1], data: match[2] },
        };
      }
      // URL-based image
      return {
        type: "image",
        source: { type: "url", url },
      };
    }
    return { type: "text", text: "" };
  });
}

/** Anthropic accepts only [a-zA-Z0-9_-] in a tool-use id. Calls made earlier in
 *  the same chat by another provider can carry dots or colons; the call and its
 *  result are rewritten the same way so they still pair up. */
function toolUseId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_");
}

/** `tool_use.input` must be an object. Arguments that never parsed (a call cut
 *  off mid-JSON) go back empty; the tool result that follows says what failed. */
function toolInput(args: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(args || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A text block with nothing in it is refused, and an assistant turn that only
 *  calls tools has exactly that. */
function nonEmptyText(content: MessageContent | null | undefined): Block[] {
  const converted = toAnthropicContent(content ?? "");
  if (typeof converted === "string") return converted.trim() ? [{ type: "text", text: converted }] : [];
  return converted.filter((block) => block.type !== "text" || String(block.text ?? "").trim());
}

/**
 * The `messages` array of an Anthropic request. System messages are left out
 * (they travel in the top-level `system` field).
 *
 * `cache.breakpoints` are indexes into `messages` as given, system messages
 * included; each marks the block that message became.
 */
export function toAnthropicMessages(
  messages: ChatMessage[],
  cache?: { breakpoints?: number[]; ttl: string },
): AnthropicMessage[] {
  const out: AnthropicMessage[] = [];
  /** Where each input message landed: its output message, and its block there
   *  when several inputs share one output message. */
  const landed = new Map<number, { message: number; block: number | null }>();
  // True while the last output message is a run of tool results still being collected.
  let collectingResults = false;

  messages.forEach((m, index) => {
    if (m.role === "system") return;

    if (m.role === "tool") {
      const content: unknown = m.content;
      const block: Block = {
        type: "tool_result",
        tool_use_id: toolUseId(m.tool_call_id),
        ...(typeof content === "string"
          ? content ? { content } : {}
          : Array.isArray(content) ? { content: toAnthropicContent(content as MessageContent) } : {}),
      };
      // Every result of one assistant turn belongs in a single user message.
      const last = out[out.length - 1];
      if (collectingResults && last && Array.isArray(last.content)) {
        last.content.push(block);
      } else {
        out.push({ role: "user", content: [block] });
        collectingResults = true;
      }
      const holder = out[out.length - 1]!.content as Block[];
      landed.set(index, { message: out.length - 1, block: holder.length - 1 });
      return;
    }

    collectingResults = false;
    if (m.role === "assistant" && m.tool_calls?.length) {
      const blocks = nonEmptyText(m.content);
      for (const call of m.tool_calls) {
        blocks.push({
          type: "tool_use",
          id: toolUseId(call.id),
          name: call.function.name,
          input: toolInput(call.function.arguments),
        });
      }
      out.push({ role: "assistant", content: blocks });
    } else {
      out.push({ role: m.role, content: toAnthropicContent(m.content) });
    }
    landed.set(index, { message: out.length - 1, block: null });
  });

  for (const breakpoint of cache?.breakpoints ?? []) {
    const spot = landed.get(breakpoint);
    if (!spot) continue;
    const message = out[spot.message]!;
    const cacheControl = { type: "ephemeral", ttl: cache!.ttl };
    if (typeof message.content === "string") {
      message.content = [{ type: "text", text: message.content, cache_control: cacheControl }];
    } else if (message.content.length > 0) {
      const block = message.content[spot.block ?? message.content.length - 1]!;
      block.cache_control = cacheControl;
    }
  }

  return out;
}
