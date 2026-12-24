// たびマップ 旅行アドバイザー：Claude API への中継の処理本体（入口は index.ts）
//
//   POST    /api/v1/advise   会話（messages）を受け取り、Claude（Haiku）に1回問い合わせて応答をそのまま返す。
//                            ツールの実行と会話の続き（tool_result）は端末側が行う。
//                            新しい相談文は、先に旅行・おでかけと関係あるかを小さく判定し（topic.ts）、
//                            明らかに関係なければ本番のモデルを呼ばずに決まった返答（off_topic: true）を返す。
//   GET     /api/v1/me       このキー（または端末）の今日の利用回数と上限
//   OPTIONS /api/v1/*        許可した Origin のプリフライトだけ 204
//   GET     /health          稼働の真偽だけ
//
// 使える人：ACCESS_MODE=key（既定）はアクセスキー（Authorization: Bearer）を持つ端末だけ。
//          ACCESS_MODE=open は誰でも（接続元ごとの回数制限）。キーを持つ端末はどちらのモードでもキーの上限で使える。
// 上限：キー／接続元ごとの1日の回数と、全体の1日の金額（Haiku の単価で概算）。日付は日本時間で切り替わる。
// 秘密値（ANTHROPIC_API_KEY・ACCESS_KEYS_JSON・IP_HASH_SALT）は Worker Secret にだけ置く。キー・会話の中身・IPはログに出さない。

import Anthropic from "@anthropic-ai/sdk";
import { OFF_TOPIC_TEXT, SYSTEM_PROMPT } from "./prompt";
import { checkTopic } from "./topic";
import { TOOLS } from "./tools";
import { validateMessages, ValidationError } from "./validate";

export interface Env {
  DB: D1Database;
  ANTHROPIC_API_KEY?: string;
  ACCESS_KEYS_JSON?: string; // {"ラベル":"アクセスキーのSHA-256（16進64桁）", ...}
  ACCESS_MODE?: string; // "key" | "open"
  ALLOWED_ORIGINS?: string;
  DAILY_REQUESTS_PER_KEY?: string;
  DAILY_REQUESTS_PER_IP?: string;
  DAILY_BUDGET_USD?: string;
  EFFORT?: string;
  IP_HASH_SALT?: string;
}

export const MODEL = "claude-haiku-5-5";
export const MAX_TOKENS = 16000;
export const MAX_BODY_BYTES = 256 * 1024;

// Claude Haiku 5.5 の単価（プロンプト10万トークン以下。1Mトークンあたりのドル）。上限の判定に使う概算
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const DEFAULTS = { perKey: 300, perIp: 40, budgetUsd: 3 };
const HASH_RE = /^[0-9a-f]{64}$/;
const EFFORTS = new Set(["low", "medium", "high"]);

export type CallModel = (params: Anthropic.MessageCreateParamsNonStreaming, env: Env) => Promise<Anthropic.Message>;

let client: { key: string; c: Anthropic } | null = null;
export const callAnthropic: CallModel = (params, env) => {
  const key = env.ANTHROPIC_API_KEY ?? "";
  if (!client || client.key !== key) client = { key, c: new Anthropic({ apiKey: key, maxRetries: 1, timeout: 90_000 }) };
  return client.c.messages.create(params);
};

const BASE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

export function json(status: number, body: unknown, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...(extra ?? {}) } });
}

export function logResult(route: string, result: string, extra?: Record<string, string | number>) {
  console.log(JSON.stringify({ route, result, ...(extra ?? {}) }));
}

// ---------- 認証 ----------

const enc = new TextEncoder();
async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}
function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function toHex(b: Uint8Array): string {
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  const subtle = crypto.subtle as SubtleCrypto & { timingSafeEqual?: (x: ArrayBufferView, y: ArrayBufferView) => boolean };
  if (typeof subtle.timingSafeEqual === "function") return subtle.timingSafeEqual(a, b);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

let keysCache: { raw: string; list: { label: string; hash: Uint8Array }[] } | null = null;
export function parseAccessKeys(raw: string | undefined): { label: string; hash: Uint8Array }[] {
  if (!raw) return [];
  if (keysCache && keysCache.raw === raw) return keysCache.list;
  let list: { label: string; hash: Uint8Array }[] = [];
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    for (const [label, h] of Object.entries(o)) {
      const hex = typeof h === "string" ? h.trim().toLowerCase() : "";
      if (!label || label.length > 40 || !HASH_RE.test(hex)) throw new Error("bad entry");
      list.push({ label, hash: hexToBytes(hex) });
    }
  } catch {
    list = [];
  }
  keysCache = { raw, list };
  return list;
}

type Subject = { kind: "key"; id: string; limit: number } | { kind: "ip"; id: string; limit: number };

function intVar(v: string | undefined, d: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : d;
}

/** 誰からの依頼か（キー→ラベル、open で鍵なし→接続元のハッシュ）。使えなければ null */
async function resolveSubject(req: Request, env: Env): Promise<Subject | "bad_key" | null> {
  const auth = req.headers.get("Authorization") ?? "";
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(auth);
  if (m) {
    const h = await sha256(m[1]);
    let hit: string | null = null;
    for (const k of parseAccessKeys(env.ACCESS_KEYS_JSON)) if (sameBytes(h, k.hash)) hit = k.label;
    if (hit) return { kind: "key", id: "key:" + hit, limit: intVar(env.DAILY_REQUESTS_PER_KEY, DEFAULTS.perKey) };
    return "bad_key";
  }
  if ((env.ACCESS_MODE ?? "key").trim() === "open") {
    const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
    const h = toHex(await sha256((env.IP_HASH_SALT ?? "") + "|" + ip)).slice(0, 24);
    return { kind: "ip", id: "ip:" + h, limit: intVar(env.DAILY_REQUESTS_PER_IP, DEFAULTS.perIp) };
  }
  return null;
}

// ---------- CORS ----------

function allowedOrigin(req: Request, env: Env): string | null {
  const o = req.headers.get("Origin");
  if (!o) return null;
  const set = new Set(
    (env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && s !== "null" && /^https?:\/\/[^/]+$/.test(s)),
  );
  return set.has(o) ? o : null;
}
function cors(origin: string | null): Record<string, string> {
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

// ---------- 利用量（D1） ----------

/** 日本時間の日付 YYYY-MM-DD */
export function jstDay(now: number): string {
  return new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
}

export function costMicroUsd(u: Anthropic.Usage): number {
  const m =
    (u.input_tokens ?? 0) * PRICE.input +
    (u.output_tokens ?? 0) * PRICE.output +
    (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead +
    (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite;
  return Math.ceil(m); // 1Mトークンあたりドル × トークン数 ＝ マイクロドル
}

async function usageOf(env: Env, day: string, subject: string): Promise<{ requests: number; spentMicro: number }> {
  const [a, b] = await env.DB.batch([
    env.DB.prepare("SELECT requests FROM usage WHERE day = ?1 AND subject = ?2").bind(day, subject),
    env.DB.prepare("SELECT COALESCE(SUM(cost_micro_usd), 0) AS s FROM usage WHERE day = ?1").bind(day),
  ]);
  const requests = ((a.results?.[0] as { requests?: number } | undefined)?.requests ?? 0) as number;
  const spentMicro = ((b.results?.[0] as { s?: number } | undefined)?.s ?? 0) as number;
  return { requests, spentMicro };
}

async function countRequest(env: Env, day: string, subject: string) {
  await env.DB.prepare(
    "INSERT INTO usage (day, subject, requests) VALUES (?1, ?2, 1) ON CONFLICT(day, subject) DO UPDATE SET requests = requests + 1",
  )
    .bind(day, subject)
    .run();
}

async function addTokens(env: Env, day: string, subject: string, u: Anthropic.Usage) {
  await env.DB.prepare(
    "UPDATE usage SET input_tokens = input_tokens + ?3, output_tokens = output_tokens + ?4, cost_micro_usd = cost_micro_usd + ?5 WHERE day = ?1 AND subject = ?2",
  )
    .bind(day, subject, (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), u.output_tokens ?? 0, costMicroUsd(u))
    .run();
}

// ---------- 本文 ----------

class TooLarge extends Error {}
async function readBody(req: Request): Promise<string> {
  const len = Number(req.headers.get("Content-Length") ?? "0");
  if (len > MAX_BODY_BYTES) throw new TooLarge();
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new TooLarge();
    }
    chunks.push(value);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

// ---------- 入口 ----------

export async function handle(req: Request, env: Env, now: number, callModel: CallModel = callAnthropic): Promise<Response> {
  const url = new URL(req.url);
  const origin = allowedOrigin(req, env);
  const ch = cors(origin);

  if (url.pathname === "/health" && req.method === "GET") return json(200, { ok: true });
  if (!url.pathname.startsWith("/api/v1/")) return json(404, { error: "not_found" });

  if (req.method === "OPTIONS") {
    if (!origin) return json(403, { error: "origin" });
    return new Response(null, { status: 204, headers: ch });
  }
  // ブラウザからの呼び出しは許可した Origin だけ（Origin を付けない呼び出しはアクセスキーで守る）
  if (req.headers.get("Origin") && !origin) return json(403, { error: "origin" });

  const sub = await resolveSubject(req, env);
  if (sub === "bad_key") {
    logResult(url.pathname, "bad_key");
    return json(401, { error: "unauthorized" }, ch);
  }
  if (!sub) return json(401, { error: "key_required" }, ch);

  const day = jstDay(now);
  const budgetMicro = Math.round(Number(env.DAILY_BUDGET_USD ?? DEFAULTS.budgetUsd) * 1e6);

  if (url.pathname === "/api/v1/me" && req.method === "GET") {
    const u = await usageOf(env, day, sub.id);
    return json(
      200,
      {
        mode: (env.ACCESS_MODE ?? "key").trim() === "open" ? "open" : "key",
        auth: sub.kind,
        label: sub.kind === "key" ? sub.id.slice(4) : null,
        used: u.requests,
        limit: sub.limit,
        budgetLeft: u.spentMicro < budgetMicro,
        limits: { perIp: intVar(env.DAILY_REQUESTS_PER_IP, DEFAULTS.perIp), perKey: intVar(env.DAILY_REQUESTS_PER_KEY, DEFAULTS.perKey), budgetUsd: budgetMicro / 1e6 },
      },
      ch,
    );
  }

  if (url.pathname !== "/api/v1/advise") return json(404, { error: "not_found" }, ch);
  if (req.method !== "POST") return json(405, { error: "method" }, ch);
  if (!env.ANTHROPIC_API_KEY) return json(503, { error: "not_configured" }, ch);

  let messages: Anthropic.MessageParam[];
  try {
    const body = JSON.parse(await readBody(req)) as { messages?: unknown };
    messages = validateMessages(body?.messages);
  } catch (e) {
    if (e instanceof TooLarge) return json(413, { error: "too_large" }, ch);
    if (e instanceof ValidationError) return json(400, { error: "bad_request", detail: e.message }, ch);
    return json(400, { error: "bad_json" }, ch);
  }

  const u = await usageOf(env, day, sub.id);
  if (u.requests >= sub.limit) {
    logResult("advise", "limit", { auth: sub.kind });
    return json(429, { error: "daily_limit", limit: sub.limit }, ch);
  }
  if (u.spentMicro >= budgetMicro) {
    logResult("advise", "budget");
    return json(429, { error: "daily_budget" }, ch);
  }
  await countRequest(env, day, sub.id);
  if (Math.random() < 0.02) {
    // 40日より前の集計は消す（日付が主キーの先頭なので範囲削除で済む）
    await env.DB.prepare("DELETE FROM usage WHERE day < ?1").bind(jstDay(now - 40 * 86400_000)).run();
  }

  // 目的外利用の防止：旅行・おでかけと明らかに関係ない相談には答えない（判定に失敗したら通す）
  try {
    const t = await checkTopic(messages, MODEL, (p) => callModel(p, env));
    if (t.usage) await addTokens(env, day, sub.id, t.usage);
    if (!t.allowed) {
      logResult("advise", "off_topic", { auth: sub.kind });
      return json(
        200,
        {
          content: [{ type: "text", text: OFF_TOPIC_TEXT }],
          stop_reason: "end_turn",
          stop_details: null,
          off_topic: true,
          remaining: Math.max(0, sub.limit - u.requests - 1),
        },
        ch,
      );
    }
  } catch {
    logResult("advise", "topic_check_failed");
  }

  const effort = EFFORTS.has(env.EFFORT ?? "") ? (env.EFFORT as "low" | "medium" | "high") : "low";
  let res: Anthropic.Message;
  try {
    res = await callModel(
      {
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages,
        output_config: { effort },
        cache_control: { type: "ephemeral" }, // 会話の末尾まで自動でキャッシュ（ツール→システム→会話の順に前方一致）
      },
      env,
    );
  } catch (e) {
    if (e instanceof Anthropic.BadRequestError) {
      logResult("advise", "upstream_400");
      return json(400, { error: "upstream_bad_request", detail: String(e.message).slice(0, 300) }, ch);
    }
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      logResult("advise", "upstream_auth");
      return json(503, { error: "upstream_auth" }, ch);
    }
    if (e instanceof Anthropic.RateLimitError) {
      logResult("advise", "upstream_429");
      return json(503, { error: "upstream_busy" }, ch);
    }
    if (e instanceof Anthropic.APIConnectionError) {
      logResult("advise", "upstream_conn");
      return json(503, { error: "upstream_unreachable" }, ch);
    }
    if (e instanceof Anthropic.APIError) {
      logResult("advise", "upstream_error", { status: e.status ?? 0 });
      return json(503, { error: "upstream_error" }, ch);
    }
    throw e;
  }

  await addTokens(env, day, sub.id, res.usage);
  logResult("advise", "ok", { auth: sub.kind, stop: res.stop_reason ?? "", out: res.usage.output_tokens ?? 0 });
  return json(
    200,
    {
      content: res.content,
      stop_reason: res.stop_reason,
      stop_details: res.stop_reason === "refusal" ? (res.stop_details ?? null) : null,
      remaining: Math.max(0, sub.limit - u.requests - 1),
    },
    ch,
  );
}
