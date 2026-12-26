// たびマップ アイソクロンマップ：Google Isochrones API への中継の処理本体（入口は index.ts）
//
//   POST    /api/v1/isochrones         {lat,lng,mode,minutes:[30,60]}  ○分で行ける範囲（時間ごとの多角形）
//   GET     /api/v1/isochrones/limits  キーが登録済みか・上限・呼び出し元の今日の回数（Google は呼ばない）
//   POST    /api/v1/weather            その先の天気（Google Weather API。処理は weather.ts）
//   GET     /api/v1/weather/limits     同上の上限
//   GET・PUT /api/v1/caps              アプリの「Google の1日の上限」の全員の値（処理は caps.ts）
//   GET     /api/v1/bill               今月の費用のもとになる、品目ごとの回数（処理は bill.ts）
//   POST    /api/v1/pass               版の鍵：管理者の合言葉・通常版の招待リンク（処理は pass.ts）
//   OPTIONS /api/v1/*                  許可した Origin のプリフライトだけ 204
//   GET     /health                    稼働の真偽と、キーが登録済みかだけ
//
// Google のキー（GOOGLE_ISO_KEY）は Worker Secret にだけ置く。キー・地点・接続元はログに出さない。
// アイソクロンの結果は Google の規約に合わせて、ここには残さない（使い回さない）。天気は規約で許された時間より短く残し、同じ地点の問い合わせを減らす。
// 上限：接続元ごとの1日・全体の1日・全体の1か月。1つの時間につき1回と数える（Google への問い合わせの数と同じ）。

import { addServer, bill } from "./bill";
import { caps } from "./caps";
import { pass } from "./pass";
import { people } from "./people";
import { weather } from "./weather";

export interface Env {
  DB: D1Database;
  AI_DB?: D1Database; // ほかの中継サーバーの記録（読むだけ。bill.ts）
  FLY_DB?: D1Database;
  TRA_DB?: D1Database;
  GOOGLE_ISO_KEY?: string;
  GOOGLE_BILLING_KEY?: string; // 請求データを読むだけのサービスアカウントの鍵（JSON の中身。gcp.ts）
  ADMIN_KEY?: string; // 管理用の合言葉（12文字以上）：管理者の表示・全員の上限・利用回数の一覧・招待リンク
  ALLOWED_ORIGINS?: string;
  DAILY_PER_IP?: string;
  DAILY_TOTAL?: string;
  MONTHLY_TOTAL?: string;
  WX_PER_IP?: string;
  WX_TOTAL?: string;
  WX_MONTH?: string;
}

const ENDPOINT = "https://isochrones.googleapis.com/v1/isochrones:generate";
const DEFAULTS = { perIp: 100, total: 500, month: 9000 };
const MAX_BODY = 2 * 1024;
const MAX_TIMES = 6;
/** アプリの移動手段 → Google の移動手段と、出せる時間（分）の上限 */
export const MODES: Record<string, { g: string; max: number }> = {
  driving: { g: "DRIVE", max: 60 },
  walking: { g: "WALK", max: 120 },
  cycling: { g: "BICYCLE", max: 120 },
};

const BASE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};
export function json(status: number, body: unknown, extra?: Record<string, string>): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...(extra ?? {}) } });
}
export function logResult(route: string, result: string, extra?: Record<string, string | number>) {
  console.log(JSON.stringify({ route, result, ...(extra ?? {}) }));
}

// ---------- 入力の確かめ ----------

export class BadInput extends Error {}
const DAY = 86400_000;
/** 日本時間の日付 YYYY-MM-DD */
export const jstDay = (now: number) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10);

export interface Query {
  lat: number;
  lng: number;
  mode: string;
  minutes: number[];
}
function deg(v: unknown, name: string, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > max) throw new BadInput(name);
  return Math.round(v * 1e5) / 1e5; // 約1m。それより細かい位置は送らない
}
export function parse(b: Record<string, unknown>): Query {
  const lat = deg(b.lat, "lat", 90),
    lng = deg(b.lng, "lng", 180);
  if (lat === 0 && lng === 0) throw new BadInput("lat");
  if (typeof b.mode !== "string" || !Object.hasOwn(MODES, b.mode)) throw new BadInput("mode");
  const max = MODES[b.mode].max,
    m = b.minutes;
  if (!Array.isArray(m) || !m.length || m.length > MAX_TIMES || !m.every((x) => Number.isInteger(x) && x >= 1 && x <= max) || new Set(m).size !== m.length) throw new BadInput("minutes");
  return { lat, lng, mode: b.mode, minutes: (m as number[]).slice().sort((x, y) => x - y) };
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (Number(req.headers.get("Content-Length") ?? "0") > MAX_BODY) throw new BadInput("too_large");
  const t = await req.text();
  if (t.length > MAX_BODY) throw new BadInput("too_large");
  let v: unknown;
  try {
    v = JSON.parse(t);
  } catch {
    throw new BadInput("json");
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new BadInput("json");
  return v as Record<string, unknown>;
}

// ---------- 接続元・CORS ----------

function allowedOrigin(req: Request, env: Env): string | null {
  const o = req.headers.get("Origin");
  return o && (env.ALLOWED_ORIGINS ?? "").split(",").some((s) => s.trim() === o && /^https?:\/\/[^/]+$/.test(o)) ? o : null;
}
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
});

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha = async (t: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
/** IPv6 は同じ家・同じ端末の中で下半分が変わるので、上半分（/64）でまとめる */
export function netOf(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [h, t] = ip.split("::"),
    a = h ? h.split(":") : [],
    z = t ? t.split(":") : [];
  const full = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - z.length)).fill("0"), ...z] : a;
  return full
    .slice(0, 4)
    .map((x) => (parseInt(x, 16) || 0).toString(16))
    .join(":");
}
async function subjectOf(req: Request, env: Env, day: string): Promise<string> {
  await env.DB.prepare("INSERT OR IGNORE INTO salt (day, v) VALUES (?1, ?2)").bind(day, hex(crypto.getRandomValues(new Uint8Array(16)))).run();
  const s = (await env.DB.prepare("SELECT v FROM salt WHERE day = ?1").bind(day).first<{ v: string }>())?.v ?? "";
  return "ip:" + (await sha(s + "|" + netOf(req.headers.get("CF-Connecting-IP") ?? "unknown"))).slice(0, 24);
}

// ---------- 回数（D1） ----------

export const lim = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : d;
};
export const add = (env: Env, day: string, subject: string, n: number) =>
  env.DB.prepare("INSERT INTO usage (day, subject, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, subject) DO UPDATE SET n = MAX(0, n + ?3)").bind(day, subject, n);
/** 回数の種類。pre は数える先の頭に付ける文字（アイソクロンは無し、天気は w:） */
export interface Cap {
  pre: string;
  perIp: number;
  total: number;
  month: number;
}
/** 先に k 回分を数えてから上限と比べる（同時に押されても超えない）。超えていたら戻して理由を返す */
export async function take(env: Env, cap: Cap, day: string, sub: string, k: number): Promise<string | null> {
  const subject = cap.pre + sub,
    all = cap.pre + "all";
  const r = await env.DB.batch([
    add(env, day, subject, k),
    add(env, day, all, k),
    env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, subject),
    env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, all),
    env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE subject = ?3 AND day >= ?1 AND day <= ?2").bind(day.slice(0, 8) + "01", day, all),
  ]);
  const n = (i: number) => ((r[i].results?.[0] as { n?: number } | undefined)?.n ?? 0) as number;
  const over =
    n(2) > cap.perIp ? "daily_limit" : n(3) > cap.total ? "daily_total" : n(4) > cap.month ? "monthly_total" : null;
  if (over) await giveBack(env, cap, day, sub, k);
  return over;
}
export const giveBack = (env: Env, cap: Cap, day: string, sub: string, k: number) => env.DB.batch([add(env, day, cap.pre + sub, -k), add(env, day, cap.pre + "all", -k)]);
export const usedOf = async (env: Env, cap: Cap, day: string, sub: string) => (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, cap.pre + sub).first<{ n: number }>())?.n ?? 0;
/** 古い日の分を消す（全体の回数だけは、月の合計のために残す） */
export async function tidy(env: Env, day: string, now: number) {
  if (Math.random() < 0.05)
    await env.DB.batch([
      env.DB.prepare("DELETE FROM salt WHERE day < ?1").bind(day),
      env.DB.prepare("DELETE FROM usage WHERE (subject NOT IN ('all', 'w:all') AND day < ?1) OR day < ?2").bind(day, jstDay(now - 400 * DAY)),
    ]);
}
const isoCap = (env: Env): Cap => ({ pre: "", perIp: lim(env.DAILY_PER_IP, DEFAULTS.perIp), total: lim(env.DAILY_TOTAL, DEFAULTS.total), month: lim(env.MONTHLY_TOTAL, DEFAULTS.month) });

// ---------- Google Isochrones API ----------

type Ring = [number, number][];
export type Multi = Ring[][];
type Code = "auth" | "busy" | "no_road" | "bad" | "unreachable";
class UpstreamError extends Error {
  constructor(
    public code: Code,
    public status = 0,
  ) {
    super(code);
  }
}
const pt = (p: unknown): [number, number] => {
  if (!Array.isArray(p) || typeof p[0] !== "number" || typeof p[1] !== "number") throw new UpstreamError("bad");
  return [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];
};
/** 応答の GeoJSON（MultiPolygon。念のため Polygon も）を、[経度,緯度] の並びにそろえる */
export function shapeOf(v: unknown): Multi {
  const g = (v as { isochrone?: { geoJson?: { type?: string; coordinates?: unknown } } } | null)?.isochrone?.geoJson,
    c = g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : null;
  if (!Array.isArray(c)) throw new UpstreamError("bad");
  return c.map((poly) => {
    if (!Array.isArray(poly)) throw new UpstreamError("bad");
    return poly.map((ring) => {
      if (!Array.isArray(ring)) throw new UpstreamError("bad");
      return ring.map(pt);
    });
  });
}
async function generate(q: Query, minutes: number, key: string): Promise<Multi> {
  let r: Response;
  try {
    r = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "isochrone.geoJson" },
      body: JSON.stringify({
        location: { latitude: q.lat, longitude: q.lng },
        travelDuration: minutes * 60 + "s",
        travelMode: MODES[q.mode].g,
        travelDirection: "FROM",
        routingPreference: "TRAFFIC_UNAWARE",
        enableSmoothing: true,
        ...(q.mode === "walking" && minutes > 30 ? { polygonFidelity: "MEDIUM" } : {}), // 長い徒歩は、任せると細かすぎて小さな穴だらけになる（2時間で450個）
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new UpstreamError("unreachable");
  }
  if (!r.ok) {
    await r.body?.cancel();
    throw new UpstreamError(r.status === 404 ? "no_road" : r.status === 401 || r.status === 403 ? "auth" : r.status === 429 ? "busy" : r.status >= 500 ? "unreachable" : "bad", r.status);
  }
  return shapeOf(await r.json().catch(() => null));
}

// ---------- 入口 ----------

const ERR: Record<Code, [number, string]> = {
  auth: [503, "upstream_auth"],
  busy: [503, "upstream_busy"],
  unreachable: [503, "upstream_unreachable"],
  bad: [502, "upstream_bad"],
  no_road: [422, "no_road"], // 近くに道路が無い（海の上・山の中など）
};

export async function handle(req: Request, env: Env, now: number): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/health" && req.method === "GET") return json(200, { ok: true, ready: !!env.GOOGLE_ISO_KEY });
  const cp = url.pathname === "/api/v1/caps",
    up = url.pathname === "/api/v1/usage",
    ps = url.pathname === "/api/v1/pass",
    bl = url.pathname === "/api/v1/bill",
    m = /^\/api\/v1\/(?:isochrones|weather)(\/limits)?$/.exec(url.pathname);
  if (!cp && !up && !ps && !bl && !m) return json(404, { error: "not_found" });
  const origin = allowedOrigin(req, env);
  if (!origin) return json(403, { error: "origin" });
  const ch = cors(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: ch });
  const day = jstDay(now),
    cap = isoCap(env);
  if (cp) return caps(req, env, now, day, () => subjectOf(req, env, day), ch);
  if (ps) return pass(req, env, now, day, () => subjectOf(req, env, day), ch);
  if (bl) return bill(req, env, now, day, () => subjectOf(req, env, day), ch);
  if (up) return people(req, env, now, day, () => subjectOf(req, env, day), ch);
  if (!m) return json(404, { error: "not_found" });
  if (url.pathname.startsWith("/api/v1/weather")) {
    if (req.method !== (m[1] ? "GET" : "POST")) return json(405, { error: "method" }, ch);
    return weather(req, env, now, !!m[1], await subjectOf(req, env, day), ch);
  }
  if (m[1]) {
    if (req.method !== "GET") return json(405, { error: "method" }, ch);
    return json(200, { ready: !!env.GOOGLE_ISO_KEY, perIp: cap.perIp, total: cap.total, month: cap.month, used: await usedOf(env, cap, day, await subjectOf(req, env, day)) }, ch);
  }
  if (req.method !== "POST") return json(405, { error: "method" }, ch);
  const key = env.GOOGLE_ISO_KEY;
  if (!key) return json(503, { error: "not_configured" }, ch);

  let q: Query;
  try {
    q = parse(await readBody(req));
  } catch (e) {
    if (e instanceof BadInput) return json(400, { error: "bad_request", field: e.message }, ch);
    throw e;
  }

  const sub = await subjectOf(req, env, day),
    n = q.minutes.length,
    over = await take(env, cap, day, sub, n);
  if (over) {
    logResult("isochrone", over);
    return json(429, { error: over }, ch);
  }
  const rs = await Promise.allSettled(q.minutes.map((t) => generate(q, t, key))),
    items: { m: number; c: Multi }[] = [],
    miss: number[] = [];
  let err: unknown = null;
  rs.forEach((r, i) => {
    if (r.status === "fulfilled") items.push({ m: q.minutes[i], c: r.value });
    else {
      miss.push(q.minutes[i]);
      err ??= r.reason;
    }
  });
  if (miss.length) await giveBack(env, cap, day, sub, miss.length); // 失敗した問い合わせは回数に入れない
  await addServer(env, now, "iso", items.length);
  await tidy(env, day, now);
  if (!items.length) {
    if (!(err instanceof UpstreamError)) throw err;
    logResult("isochrone", "upstream_" + err.code, { status: err.status });
    const [st, er] = ERR[err.code];
    return json(st, { error: er }, ch);
  }
  logResult("isochrone", "ok", { n: items.length, miss: miss.length });
  return json(200, { items, miss }, ch);
}
