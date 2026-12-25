// たびマップ 列車・バスの検索：提供元（API）への中継の処理本体（入口は index.ts）
//
//   POST    /api/v1/transit/search   {kind,from,to,at,by?,avoid?,direct?}  経路
//   GET     /api/v1/transit/suggest  ?q=                                   バス停・駅・場所の候補（提供元が対応しているときだけ）
//   GET     /api/v1/transit/limits   上限と、呼び出し元の今日の回数（設定画面に出す。提供元は呼ばない）
//   GET     /api/v1/transit/status   ?lines=Toei.Asakusa,…                 運行情報（遅れ・見合わせ）。都営と東京メトロ（status.ts）
//   GET     /health                  稼働の真偽と、列車・バス・東京メトロの運行情報それぞれが使えるか
//
// ・どの提供元を使うかは wrangler.jsonc の TRAIN_PROVIDER / BUS_PROVIDER（providers.ts に登録した名前）
// ・提供元のキーは Worker Secret にだけ置く。キー・調べた区間・接続元はログに出さない
// ・結果の使い回しは、提供元ごとの cache（秒）に従う。0 の提供元の結果は保存しない（NAVITIME は規約で禁止）
import { pickProvider, PROVIDERS } from "./providers";
import { fetchStatus, LINES, pick, STATUS_TTL, type Op, type OpStatus } from "./status";
import { UpstreamError, type Avoid, type Kind, type Place, type Provider, type RouteQuery } from "./types";

export interface Env {
  DB: D1Database;
  RAPIDAPI_KEY?: string;
  ODPT_KEY?: string;
  ALLOWED_ORIGINS?: string;
  TRAIN_PROVIDER?: string;
  BUS_PROVIDER?: string;
  TRAIN_PER_IP?: string;
  TRAIN_TOTAL?: string;
  TRAIN_MONTH?: string;
  BUS_PER_IP?: string;
  BUS_TOTAL?: string;
  BUS_MONTH?: string;
  SUGGEST_PER_IP?: string;
  SUGGEST_TOTAL?: string;
}

type Pool = "train" | "bus" | "suggest";
const LIMITS = {
  train: { ip: ["TRAIN_PER_IP", 30], all: ["TRAIN_TOTAL", 100], month: ["TRAIN_MONTH", 480] },
  bus: { ip: ["BUS_PER_IP", 100], all: ["BUS_TOTAL", 1000], month: ["BUS_MONTH", 15000] },
  suggest: { ip: ["SUGGEST_PER_IP", 600], all: ["SUGGEST_TOTAL", 5000], month: null },
} as const;
const SUGGEST_TTL = 7 * 86400;
const CACHE_V = "2|"; // 返す形や直し方を変えたら増やす（古い結果を使い回さない）
const MAX_BODY = 4 * 1024;
const AVOID = { train: new Set<string>(["shinkansen", "ltd", "air", "shuttle"]), bus: new Set<string>(["route", "highway", "night", "airport"]) };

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

class BadInput extends Error {}
const DAY = 86400_000;
/** 日本時間の日付 YYYY-MM-DD */
export const jstDay = (now: number) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10);

function place(v: unknown, name: string): Place {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object") throw new BadInput(name);
  const { lat, lng } = o;
  if (typeof lat !== "number" || typeof lng !== "number" || !(lat >= 20 && lat <= 46.5) || !(lng >= 122 && lng <= 154.5)) throw new BadInput(name); // 国内だけ
  // 名前は画面の表示用。改行などは落とす
  const n = typeof o.name === "string" ? o.name.replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, 60) : "";
  return { lat: +lat.toFixed(6), lng: +lng.toFixed(6), name: n || "地点" };
}
export function parseQuery(b: Record<string, unknown>, now: number): RouteQuery {
  if (b.kind !== "train" && b.kind !== "bus") throw new BadInput("kind");
  const from = place(b.from, "from"),
    to = place(b.to, "to");
  if (Math.hypot(from.lat - to.lat, (from.lng - to.lng) * 0.8) < 0.0015) throw new BadInput("same"); // 150mほどより近い
  const at = b.at;
  if (typeof at !== "string" || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw new BadInput("at");
  const t = Date.parse(at + ":00Z");
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 16) !== at) throw new BadInput("at");
  const n = Math.round((Date.parse(at.slice(0, 10) + "T00:00:00Z") - Date.parse(jstDay(now) + "T00:00:00Z")) / DAY);
  if (n < -1 || n > 180) throw new BadInput("at_range");
  if (b.by !== undefined && b.by !== "dep" && b.by !== "arr") throw new BadInput("by");
  const av = b.avoid === undefined ? [] : b.avoid;
  if (!Array.isArray(av) || av.length > 4 || av.some((x) => typeof x !== "string" || !AVOID[b.kind as Kind].has(x)) || (b.kind === "bus" && new Set(av).size === 4)) throw new BadInput("avoid"); // バスを全部外したら、さがすものがない
  return { kind: b.kind, from, to, at, by: b.by === "arr" ? "arr" : "dep", avoid: [...new Set(av as Avoid[])].sort(), direct: b.direct === true };
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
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
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
});

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (t: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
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

// ---------- 回数（D1）。列車・バス・候補で別々に数える ----------

const lim = (env: Env, x: readonly [string, number]) => {
  const v = (env as unknown as Record<string, unknown>)[x[0]],
    n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : x[1];
};
const add = (env: Env, day: string, subject: string, n: number) =>
  env.DB.prepare("INSERT INTO usage (day, subject, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, subject) DO UPDATE SET n = MAX(0, n + ?3)").bind(day, subject, n);
const sj = (p: Pool, s: string) => p + ":" + s;
/** 先に1回分を数えてから上限と比べる（同時に押されても超えない）。超えていたら戻して理由を返す */
async function take(env: Env, day: string, pool: Pool, who: string): Promise<string | null> {
  const L = LIMITS[pool],
    all = sj(pool, "all"),
    me = sj(pool, who);
  const r = await env.DB.batch([
    add(env, day, me, 1),
    add(env, day, all, 1),
    env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, me),
    env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, all),
    env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE subject = ?3 AND day >= ?1 AND day <= ?2").bind(day.slice(0, 8) + "01", day, all),
  ]);
  const n = (i: number) => ((r[i].results?.[0] as { n?: number } | undefined)?.n ?? 0) as number;
  const over = n(2) > lim(env, L.ip) ? "daily_limit" : n(3) > lim(env, L.all) ? "daily_total" : L.month && n(4) > lim(env, L.month) ? "monthly_total" : null;
  if (over) await giveBack(env, day, pool, who);
  return over;
}
const giveBack = (env: Env, day: string, pool: Pool, who: string) => env.DB.batch([add(env, day, sj(pool, who), -1), add(env, day, sj(pool, "all"), -1)]);

// ---------- 運行情報 ----------

/** 1つの会社のいまの運行情報。1分は D1 の控えを使い、失敗したときも1分は聞き直さない（提供元に負担をかけない） */
async function opStatus(env: Env, op: Op, key: string, now: number): Promise<OpStatus> {
  const k = "status|" + op,
    sec = Math.floor(now / 1000);
  const hit = await env.DB.prepare("SELECT body FROM cache WHERE k = ?1 AND exp > ?2").bind(k, sec).first<{ body: string }>();
  if (hit) return JSON.parse(hit.body) as OpStatus;
  let v: OpStatus;
  try {
    v = { ok: true, lines: await fetchStatus(op, key) };
    logResult("status", "ok", { op });
  } catch (e) {
    if (!(e instanceof UpstreamError)) throw e;
    v = { ok: false, lines: [] };
    logResult("status", "upstream_" + e.code, { op, status: e.status });
  }
  await env.DB.prepare("INSERT OR REPLACE INTO cache (k, exp, body) VALUES (?1, ?2, ?3)").bind(k, sec + STATUS_TTL, JSON.stringify(v)).run();
  return v;
}
/** だれがどの路線を見たかは、数えも残しもしない（提供元に聞く回数は、使う人の数で増えない） */
async function status(url: URL, env: Env, now: number): Promise<{ status: number; body: unknown }> {
  const ids = [...new Set((url.searchParams.get("lines") ?? "").split(",").filter(Boolean))];
  const opOf = (id: string) => id.split(".")[0] as Op;
  if (ids.length > 15 || ids.some((id) => !/^\w+\.\w+$/.test(id) || !Object.hasOwn(LINES, opOf(id)) || !LINES[opOf(id)].includes(id.split(".")[1]))) return { status: 400, body: { error: "bad_request", field: "lines" } };
  const keys: Record<Op, string | null> = { Toei: "", TokyoMetro: env.ODPT_KEY || null },
    ready = { Toei: true, TokyoMetro: keys.TokyoMetro !== null };
  const ops = [...new Set(ids.map(opOf))].filter((o) => keys[o] !== null);
  const all: Partial<Record<Op, OpStatus>> = {};
  await Promise.all(ops.map(async (o) => (all[o] = await opStatus(env, o, keys[o] as string, now))));
  return { status: 200, body: { ready, failed: ops.filter((o) => !all[o]!.ok), lines: pick(ids, all, now) } };
}

// ---------- 入口 ----------

const ERR: Record<string, [number, string]> = {
  auth: [503, "upstream_auth"],
  quota: [503, "upstream_quota"],
  busy: [503, "upstream_busy"],
  unreachable: [503, "upstream_unreachable"],
  none: [404, "none"],
  bad: [422, "unsupported"],
};
const keyOf = (p: Provider, env: Env): string | null => (p.secret === null ? "" : ((env as unknown as Record<string, string | undefined>)[p.secret] ?? null) || null);

export async function handle(req: Request, env: Env, now: number, list: Provider[] = PROVIDERS): Promise<Response> {
  const url = new URL(req.url),
    prov = (k: Kind) => pickProvider(k, k === "train" ? env.TRAIN_PROVIDER : env.BUS_PROVIDER, list),
    ready = (k: Kind) => keyOf(prov(k), env) !== null;
  if (url.pathname === "/health" && req.method === "GET") return json(200, { ok: true, train: ready("train"), bus: ready("bus"), metro: !!env.ODPT_KEY });
  const m = /^\/api\/v1\/transit\/(search|suggest|limits|status)$/.exec(url.pathname);
  if (!m) return json(404, { error: "not_found" });
  const origin = allowedOrigin(req, env);
  if (!origin) return json(403, { error: "origin" });
  const ch = cors(origin),
    route = m[1] as "search" | "suggest" | "limits" | "status";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: ch });
  if (req.method !== (route === "search" ? "POST" : "GET")) return json(405, { error: "method" }, ch);
  const day = jstDay(now),
    sec = Math.floor(now / 1000);

  if (route === "status") {
    const r = await status(url, env, now);
    return json(r.status, r.body, ch);
  }
  if (route === "limits") {
    const who = await subjectOf(req, env, day);
    const one = async (k: Kind) => {
      const u = await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, sj(k, who)).first<{ n: number }>();
      return { src: prov(k).name, ready: ready(k), perIp: lim(env, LIMITS[k].ip), total: lim(env, LIMITS[k].all), month: lim(env, LIMITS[k].month), used: u?.n ?? 0 };
    };
    return json(200, { train: await one("train"), bus: await one("bus") }, ch);
  }

  let p: Provider, pool: Pool, ttl: number, q: unknown, run: (key: string) => Promise<unknown>;
  try {
    if (route === "suggest") {
      const t = (url.searchParams.get("q") ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
      if (!t || t.length > 40) throw new BadInput("q");
      p = prov("bus");
      if (!p.suggest) return json(200, { items: [] }, ch);
      const f = p.suggest.bind(p);
      pool = "suggest";
      ttl = p.cache ? SUGGEST_TTL : 0;
      q = t;
      run = async (key) => ({ items: await f(t, key) });
    } else {
      const s = parseQuery(await readBody(req), now);
      p = prov(s.kind);
      pool = s.kind;
      ttl = p.cache;
      q = s;
      run = (key) => p.search(s, key);
    }
  } catch (e) {
    if (e instanceof BadInput) return json(400, { error: "bad_request", field: e.message }, ch);
    throw e;
  }
  const key = keyOf(p, env);
  if (key === null) return json(503, { error: "not_configured" }, ch);

  // 使い回してよい提供元だけ、前の結果を見る
  const ck = ttl ? await sha(CACHE_V + p.name + "|" + route + "|" + JSON.stringify(q)) : "";
  if (ttl) {
    const hit = await env.DB.prepare("SELECT body FROM cache WHERE k = ?1 AND exp > ?2").bind(ck, sec).first<{ body: string }>();
    if (hit) {
      logResult(pool, "cached");
      return json(200, hit.body, ch);
    }
  }
  const who = await subjectOf(req, env, day),
    over = await take(env, day, pool, who);
  if (over) {
    logResult(pool, over);
    return json(429, { error: over }, ch);
  }
  let out: string;
  try {
    out = JSON.stringify(await run(key));
  } catch (e) {
    // 提供元に届いていて数えられたかもしれない失敗（混雑など）は回数に残す。届く前・断られたものは戻す
    if (!(e instanceof UpstreamError) || e.code === "auth" || e.code === "unreachable" || e.code === "bad") await giveBack(env, day, pool, who);
    if (e instanceof UpstreamError) {
      logResult(pool, "upstream_" + e.code, { status: e.status });
      const [st, er] = ERR[e.code];
      return json(st, { error: er }, ch);
    }
    throw e;
  }
  const jobs: D1PreparedStatement[] = [];
  if (ttl && out.length < 900_000) jobs.push(env.DB.prepare("INSERT OR REPLACE INTO cache (k, exp, body) VALUES (?1, ?2, ?3)").bind(ck, sec + ttl, out));
  if (Math.random() < 0.05)
    jobs.push(
      env.DB.prepare("DELETE FROM cache WHERE exp <= ?1").bind(sec),
      env.DB.prepare("DELETE FROM salt WHERE day < ?1").bind(day),
      env.DB.prepare("DELETE FROM usage WHERE (subject NOT LIKE '%:all' AND day < ?1) OR day < ?2").bind(day, jstDay(now - 400 * DAY)),
    );
  if (jobs.length) await env.DB.batch(jobs);
  logResult(pool, "ok", { bytes: out.length });
  return json(200, out, ch);
}
