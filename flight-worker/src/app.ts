// たびマップ 航空券検索：運賃APIへの中継の処理本体（入口は index.ts）
//
//   POST    /api/v1/flights/search    {from,to,date,ret?,adults?,children?,cabin?,direct?}  便と運賃
//   POST    /api/v1/flights/calendar  {from,to,start,end,stay?,adults?,…}                   日ごとのいちばん安い運賃（31日まで）
//   POST    /api/v1/flights/links     {id}                                                  選んだ便の予約先
//   OPTIONS /api/v1/*                 許可した Origin のプリフライトだけ 204
//   GET     /api/v1/flights/limits   上限と、呼び出し元の今日の回数（設定画面に出す。運賃APIは呼ばない）
//   GET     /health                   稼働の真偽と、キーが登録済みかだけ
//
// 運賃APIのキー（IGNAV_API_KEY）は Worker Secret にだけ置く。キー・調べた区間・接続元はログに出さない。
// 上限：接続元ごとの1日・全体の1日・全体の1か月。同じ条件は D1 に置いた結果を使い回し、その分は数えない。
import { ignav } from "./ignav";
import { UpstreamError, type Cabin, type CalendarQuery, type Provider, type SearchQuery } from "./types";

export interface Env {
  DB: D1Database;
  IGNAV_API_KEY?: string;
  ALLOWED_ORIGINS?: string;
  DAILY_PER_IP?: string;
  DAILY_TOTAL?: string;
  MONTHLY_TOTAL?: string;
}

const PROVIDER: Provider = ignav;
const DEFAULTS = { perIp: 100, total: 500, month: 1000 };
const TTL = { search: 10 * 60, calendar: 3 * 3600, links: 5 * 60 }; // 秒
const MAX_BODY = 8 * 1024;
const CABINS = new Set<string>(["economy", "premium_economy", "business", "first"]);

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
const dayNo = (s: string) => Date.parse(s + "T00:00:00Z") / DAY;

function code(v: unknown, name: string): string {
  if (typeof v !== "string" || !/^[A-Z]{3}$/.test(v)) throw new BadInput(name);
  return v;
}
function date(v: unknown, name: string, now: number, maxAhead: number): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new BadInput(name);
  const n = dayNo(v);
  if (!Number.isFinite(n) || new Date(n * DAY).toISOString().slice(0, 10) !== v) throw new BadInput(name);
  const t = dayNo(jstDay(now));
  if (n < t - 1 || n > t + maxAhead) throw new BadInput(name + "_range"); // 時差のある出発地のために1日だけ余裕を持たせる
  return v;
}
function int(v: unknown, name: string, min: number, max: number, d: number): number {
  if (v === undefined || v === null) return d;
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new BadInput(name);
  return v;
}
function common(b: Record<string, unknown>) {
  const from = code(b.from, "from"),
    to = code(b.to, "to");
  if (from === to) throw new BadInput("same");
  const adults = int(b.adults, "adults", 1, 9, 1),
    children = int(b.children, "children", 0, 8, 0);
  if (adults + children > 9) throw new BadInput("people");
  const cabin = b.cabin === undefined ? "economy" : b.cabin;
  if (typeof cabin !== "string" || !CABINS.has(cabin)) throw new BadInput("cabin");
  return { from, to, adults, children, cabin: cabin as Cabin, stops: b.direct === true ? (0 as const) : null };
}
export function parseSearch(b: Record<string, unknown>, now: number): SearchQuery {
  const c = common(b),
    d = date(b.date, "date", now, 364),
    ret = b.ret === undefined || b.ret === null ? null : date(b.ret, "ret", now, 364);
  if (ret && ret < d) throw new BadInput("ret");
  return { ...c, date: d, ret };
}
export function parseCalendar(b: Record<string, unknown>, now: number): CalendarQuery {
  const c = common(b),
    start = date(b.start, "start", now, 328),
    end = date(b.end, "end", now, 328),
    n = dayNo(end) - dayNo(start);
  if (n < 0 || n > 30) throw new BadInput("range");
  return { ...c, start, end, stay: b.stay === undefined || b.stay === null ? null : int(b.stay, "stay", 0, 60, 0) };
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

// ---------- 回数（D1） ----------

const lim = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : d;
};
const add = (env: Env, day: string, subject: string, n: number) =>
  env.DB.prepare("INSERT INTO usage (day, subject, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, subject) DO UPDATE SET n = MAX(0, n + ?3)").bind(day, subject, n);
/** 先に1回分を数えてから上限と比べる（同時に押されても超えない）。超えていたら戻して理由を返す */
async function take(env: Env, day: string, subject: string): Promise<string | null> {
  const r = await env.DB.batch([
    add(env, day, subject, 1),
    add(env, day, "all", 1),
    env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, subject),
    env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = 'all'").bind(day),
    env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE subject = 'all' AND day >= ?1 AND day <= ?2").bind(day.slice(0, 8) + "01", day),
  ]);
  const n = (i: number) => ((r[i].results?.[0] as { n?: number } | undefined)?.n ?? 0) as number;
  const over =
    n(2) > lim(env.DAILY_PER_IP, DEFAULTS.perIp)
      ? "daily_limit"
      : n(3) > lim(env.DAILY_TOTAL, DEFAULTS.total)
        ? "daily_total"
        : n(4) > lim(env.MONTHLY_TOTAL, DEFAULTS.month)
          ? "monthly_total"
          : null;
  if (over) await giveBack(env, day, subject);
  return over;
}
const giveBack = (env: Env, day: string, subject: string) => env.DB.batch([add(env, day, subject, -1), add(env, day, "all", -1)]);

// ---------- 入口 ----------

const ERR: Record<string, [number, string]> = {
  auth: [503, "upstream_auth"],
  quota: [503, "upstream_quota"],
  busy: [503, "upstream_busy"],
  unreachable: [503, "upstream_unreachable"],
  unsupported: [422, "unsupported"],
  bad: [422, "unsupported"],
  gone: [410, "gone"],
};

export async function handle(req: Request, env: Env, now: number, provider: Provider = PROVIDER): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/health" && req.method === "GET") return json(200, { ok: true, ready: !!env.IGNAV_API_KEY });
  const m = /^\/api\/v1\/flights\/(search|calendar|links|limits)$/.exec(url.pathname);
  if (!m) return json(404, { error: "not_found" });
  const origin = allowedOrigin(req, env);
  if (!origin) return json(403, { error: "origin" });
  const ch = cors(origin),
    route = m[1] as "search" | "calendar" | "links" | "limits";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: ch });
  if (route === "limits") {
    if (req.method !== "GET") return json(405, { error: "method" }, ch);
    const d = jstDay(now),
      u = await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(d, await subjectOf(req, env, d)).first<{ n: number }>();
    return json(200, { perIp: lim(env.DAILY_PER_IP, DEFAULTS.perIp), total: lim(env.DAILY_TOTAL, DEFAULTS.total), month: lim(env.MONTHLY_TOTAL, DEFAULTS.month), used: u?.n ?? 0 }, ch);
  }
  if (req.method !== "POST") return json(405, { error: "method" }, ch);
  const key = env.IGNAV_API_KEY;
  if (!key) return json(503, { error: "not_configured" }, ch);

  let run: () => Promise<unknown>, q: unknown;
  try {
    const b = await readBody(req);
    if (route === "search") {
      const s = parseSearch(b, now);
      q = s;
      run = () => provider.search(s, key);
    } else if (route === "calendar") {
      const c = parseCalendar(b, now);
      q = c;
      run = () => provider.calendar(c, key);
    } else {
      if (typeof b.id !== "string" || !/^[\x21-\x7e]{8,4000}$/.test(b.id)) throw new BadInput("id");
      const id = b.id;
      q = { id };
      run = () => provider.links(id, key);
    }
  } catch (e) {
    if (e instanceof BadInput) return json(400, { error: "bad_request", field: e.message }, ch);
    throw e;
  }

  const sec = Math.floor(now / 1000),
    ck = await sha(provider.name + "|" + route + "|" + JSON.stringify(q));
  const hit = await env.DB.prepare("SELECT body FROM cache WHERE k = ?1 AND exp > ?2").bind(ck, sec).first<{ body: string }>();
  if (hit) {
    logResult(route, "cached");
    return json(200, hit.body, ch);
  }

  const day = jstDay(now),
    sub = await subjectOf(req, env, day),
    over = await take(env, day, sub);
  if (over) {
    logResult(route, over);
    return json(429, { error: over }, ch);
  }
  let out: string;
  try {
    out = JSON.stringify(await run());
  } catch (e) {
    await giveBack(env, day, sub); // 失敗した問い合わせは料金がかからないので、回数にも入れない
    if (e instanceof UpstreamError) {
      logResult(route, "upstream_" + e.code, { status: e.status });
      const [st, er] = ERR[e.code];
      return json(st, { error: er }, ch);
    }
    throw e;
  }
  const jobs = [env.DB.prepare("INSERT OR REPLACE INTO cache (k, exp, body) VALUES (?1, ?2, ?3)").bind(ck, sec + TTL[route], out)];
  if (Math.random() < 0.05)
    jobs.push(
      env.DB.prepare("DELETE FROM cache WHERE exp <= ?1").bind(sec),
      env.DB.prepare("DELETE FROM salt WHERE day < ?1").bind(day),
      env.DB.prepare("DELETE FROM usage WHERE (subject <> 'all' AND day < ?1) OR day < ?2").bind(day, jstDay(now - 400 * DAY)),
    );
  if (out.length < 900_000) await env.DB.batch(jobs);
  logResult(route, "ok", { bytes: out.length });
  return json(200, out, ch);
}
