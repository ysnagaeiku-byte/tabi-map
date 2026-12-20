// 端末から届いた会話（messages）の検査。
// 会話は端末が持ち、毎回全体を送ってくる（APIは状態を持たない）。モデルの出力（thinking ブロックを含む）は
// 端末が受け取ったまま送り返す必要があるため、ここでは中身を書き換えず、種類・大きさ・形だけを確かめる。
import type Anthropic from "@anthropic-ai/sdk";
import { TOOL_NAMES } from "./tools";

export class ValidationError extends Error {}

export const MAX_MESSAGES = 120;
export const MAX_USER_TEXT = 10000; // <context> ブロック（保存ピン最大30件を含む）を含む1回の相談文
export const MAX_TOOL_RESULT = 20000; // ツール結果1件（行程表を含む）

const USER_BLOCKS = new Set(["text", "tool_result"]);
const ASSISTANT_BLOCKS = new Set(["text", "tool_use", "thinking", "redacted_thinking"]);

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function checkToolResultContent(c: unknown) {
  if (typeof c === "string") {
    if (c.length > MAX_TOOL_RESULT) throw new ValidationError("tool_result_too_long");
    return;
  }
  if (!Array.isArray(c)) throw new ValidationError("bad_tool_result");
  let n = 0;
  for (const b of c) {
    if (!isObj(b) || b.type !== "text" || typeof b.text !== "string") throw new ValidationError("bad_tool_result");
    n += b.text.length;
  }
  if (n > MAX_TOOL_RESULT) throw new ValidationError("tool_result_too_long");
}

/** 会話を検査し、Messages API に渡せる形（型）で返す。問題があれば ValidationError */
export function validateMessages(raw: unknown): Anthropic.MessageParam[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new ValidationError("no_messages");
  if (raw.length > MAX_MESSAGES) throw new ValidationError("too_many_messages");
  raw.forEach((m, i) => {
    if (!isObj(m)) throw new ValidationError("bad_message");
    const role = m.role;
    if (role !== "user" && role !== "assistant") throw new ValidationError("bad_role");
    if (i === 0 && role !== "user") throw new ValidationError("first_not_user");
    const content = m.content;
    if (typeof content === "string") {
      if (content.length === 0 || content.length > MAX_USER_TEXT) throw new ValidationError("bad_text");
      return;
    }
    if (!Array.isArray(content) || content.length === 0 || content.length > 40) throw new ValidationError("bad_content");
    const allowed = role === "user" ? USER_BLOCKS : ASSISTANT_BLOCKS;
    for (const b of content) {
      if (!isObj(b) || typeof b.type !== "string" || !allowed.has(b.type)) throw new ValidationError("bad_block");
      switch (b.type) {
        case "text":
          if (typeof b.text !== "string" || (role === "user" && b.text.length > MAX_USER_TEXT)) throw new ValidationError("bad_text");
          break;
        case "tool_result":
          if (typeof b.tool_use_id !== "string") throw new ValidationError("bad_tool_result");
          if (b.content !== undefined) checkToolResultContent(b.content);
          break;
        case "tool_use":
          if (typeof b.id !== "string" || typeof b.name !== "string" || !TOOL_NAMES.has(b.name) || !isObj(b.input))
            throw new ValidationError("bad_tool_use");
          break;
        case "thinking":
          if (typeof b.thinking !== "string" || typeof b.signature !== "string") throw new ValidationError("bad_thinking");
          break;
        case "redacted_thinking":
          if (typeof b.data !== "string") throw new ValidationError("bad_thinking");
          break;
      }
    }
  });
  const last = raw[raw.length - 1] as Record<string, unknown>;
  if (last.role !== "user") throw new ValidationError("last_not_user");
  return raw as Anthropic.MessageParam[];
}
