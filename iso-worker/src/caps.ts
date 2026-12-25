// アプリの「Google の1日の上限」のうち、全員の値：管理者が設定画面から変える
//
//   GET /api/v1/caps   {caps:{route,place,geo,map}|null, ready}   だれでも読める（数字だけ）
//   PUT /api/v1/caps   Authorization: Bearer <管理用の合言葉>  {caps:{…}}
//
// 合言葉（ADMIN_KEY・12文字以上）は Worker Secret にだけ置く。間違いは接続元ごとに1日10回まで（全体で100回まで）。
// この上限は、端末の中で数える目安。確実に止めるのは Google Cloud の「割り当て」。

import { add, BadInput, json, logResult, readBody, type Env } from "./app";

const KEYS = ["route", "place", "geo", "map"] as const;
const MAX = 999,
  MISS_IP = 10,
  MISS_ALL = 100;

const digest = async (t: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
/** 長さも時間も、合言葉の中身の手がかりにならないように、ハッシュどうしを最後まで比べる */
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
export const adminReady = (env: Env) => (env.ADMIN_KEY ?? "").length >= 12;

function parseCaps(b: Record<string, unknown>): Record<string, number> {
  const c = b.caps as Record<string, unknown> | undefined;
  if (!c || typeof c !== "object" || Array.isArray(c) || Object.keys(c).some((k) => !(KEYS as readonly string[]).includes(k))) throw new BadInput("caps");
  return Object.fromEntries(
    KEYS.map((k) => {
      const v = c[k];
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > MAX) throw new BadInput(k);
      return [k, v];
    }),
  );
}
async function read(env: Env): Promise<Record<string, number> | null> {
  const r = await env.DB.prepare("SELECT v FROM conf WHERE k = 'caps'").first<{ v: string }>();
  return r ? (JSON.parse(r.v) as Record<string, number>) : null;
}

export async function caps(req: Request, env: Env, now: number, day: string, subject: () => Promise<string>, ch: Record<string, string>): Promise<Response> {
  if (req.method === "GET") return json(200, { caps: await read(env), ready: adminReady(env) }, ch);
  if (req.method !== "PUT") return json(405, { error: "method" }, ch);
  if (!adminReady(env)) return json(503, { error: "not_configured" }, ch);
  const sub = "a:" + (await subject()),
    miss = async (s: string) => (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, s).first<{ n: number }>())?.n ?? 0;
  if ((await miss(sub)) >= MISS_IP || (await miss("a:all")) >= MISS_ALL) return json(429, { error: "too_many" }, ch);
  let given = "";
  try {
    given = decodeURIComponent(/^Bearer (\S{1,400})$/.exec(req.headers.get("Authorization") ?? "")?.[1] ?? "");
  } catch {
    /* 形が違うものは、合わない合言葉として扱う */
  }
  if (!(await same(given, env.ADMIN_KEY ?? ""))) {
    await env.DB.batch([add(env, day, sub, 1), add(env, day, "a:all", 1)]);
    logResult("caps", "denied");
    return json(401, { error: "denied" }, ch);
  }
  let c: Record<string, number>;
  try {
    c = parseCaps(await readBody(req));
  } catch (e) {
    if (e instanceof BadInput) return json(400, { error: "bad_request", field: e.message }, ch);
    throw e;
  }
  await env.DB.prepare("INSERT INTO conf (k, v, at) VALUES ('caps', ?1, ?2) ON CONFLICT(k) DO UPDATE SET v = ?1, at = ?2").bind(JSON.stringify(c), now).run();
  logResult("caps", "ok");
  return json(200, { caps: c, ready: true }, ch);
}
