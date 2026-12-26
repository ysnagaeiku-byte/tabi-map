// 版の鍵：管理者の表示は合言葉、試供・通常版は招待リンクを確かめてから開く
//
//   POST /api/v1/pass   Authorization: Bearer <管理用の合言葉>  {owner:true, id}   合っていれば、その端末だけの印を返す（合言葉そのものは端末に残さない）
//   POST /api/v1/pass   Authorization: Bearer <端末の印>        {check:true}       印がまだ有効か（合言葉を変えると、全部の端末の印が無効になる）
//   POST /api/v1/pass   {invite, id}                                               招待リンクを使う・確かめ直す
//   GET  /api/v1/pass   管理者だけ                                                  招待リンクの一覧
//   PUT  /api/v1/pass   管理者だけ  {make:{name,max}}（name＝管理者のメモ。空でもよい。使う人には渡さない） ／ {code,off:true|false} ／ {code,del:true}
//
// id は端末がでたらめに作る番号。使える台数を数えるためだけに持ち、30日使わないと数に入れず、90日で消す。
// 画面を開けるかどうかの確かめなので、アプリのファイルそのものは守れない。使いすぎを確実に止めるのは Google Cloud の「割り当て」。

import { add, BadInput, json, logResult, readBody, type Env } from "./app";
import { adminReady, gate, same } from "./caps";

const DAY = 86400_000,
  LIVE = 30, // 台数に数える日数
  KEEP = 90,
  MAX_INV = 40,
  MAX_DEV = 20,
  POST_IP = 300,
  MISS_IP = 30,
  ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", // 見まちがえやすい 0・1・I・O は使わない（32文字）
  LEN = 12;

const enc = new TextEncoder();
async function sign(env: Env, id: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.ADMIN_KEY ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode("tabimap-owner|1|" + id)))].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const TOKEN = /^Bearer t\.([0-9a-f]{32})\.([0-9a-f]{64})$/;
/** 端末の印を持っているか。null＝印ではない（合言葉として確かめる） */
export async function byToken(req: Request, env: Env): Promise<boolean | null> {
  const m = TOKEN.exec(req.headers.get("Authorization") ?? "");
  return m ? adminReady(env) && (await same(m[2], await sign(env, m[1]))) : null;
}

const idOf = (v: unknown) => {
  if (typeof v !== "string" || !/^[0-9a-f]{32}$/.test(v)) throw new BadInput("id");
  return v;
};
const codeOf = (v: unknown) => {
  const c = typeof v === "string" && v.length <= 30 ? v.toUpperCase().replace(/[^0-9A-Z]/g, "") : "";
  if (c.length !== LEN) throw new BadInput("code");
  return c;
};
/** 招待リンクのメモ（管理者だけが見る。空でもよい） */
const memoOf = (v: unknown) => {
  const n = typeof v === "string" ? v.normalize("NFKC").replace(/[\p{Cc}\p{Cf}<>]/gu, "").replace(/\s+/g, " ").trim() : "";
  if ([...n].length > 20) throw new BadInput("name");
  return n;
};
const newCode = () => [...crypto.getRandomValues(new Uint8Array(LEN))].map((x) => ABC[x & 31]).join("");

export const purgeInvites = (env: Env, now: number) => [env.DB.prepare("DELETE FROM invdev WHERE seen < ?1").bind(now - KEEP * DAY)];

async function list(env: Env, now: number) {
  const r = await env.DB.prepare(
    "SELECT i.code, i.name, i.max, i.off, i.made, COUNT(CASE WHEN d.seen >= ?1 THEN 1 END) AS n, MAX(d.seen) AS seen FROM invites i LEFT JOIN invdev d ON d.code = i.code GROUP BY i.code ORDER BY i.off, i.made DESC",
  )
    .bind(now - LIVE * DAY)
    .all();
  return { invites: r.results };
}

type Ctx = { req: Request; env: Env; now: number; day: string; subject: () => Promise<string>; ch: Record<string, string> };

async function admin({ req, env, now, ch }: Ctx): Promise<Response> {
  if (req.method === "GET") return json(200, await list(env, now), ch);
  const b = await readBody(req);
  if (b.make !== undefined) {
    const v = (b.make ?? {}) as Record<string, unknown>,
      name = memoOf(v.name),
      max = v.max ?? 6;
    if (typeof max !== "number" || !Number.isInteger(max) || max < 1 || max > MAX_DEV) throw new BadInput("max");
    if (((await env.DB.prepare("SELECT COUNT(*) AS n FROM invites").first<{ n: number }>())?.n ?? 0) >= MAX_INV) return json(409, { error: "too_many" }, ch);
    const code = newCode();
    await env.DB.prepare("INSERT INTO invites (code, name, max, made) VALUES (?1, ?2, ?3, ?4)").bind(code, name, max, now).run();
    logResult("pass", "made");
    return json(200, { code, ...(await list(env, now)) }, ch);
  }
  const code = codeOf(b.code);
  let r;
  if (b.del === true) [r] = await env.DB.batch([env.DB.prepare("DELETE FROM invites WHERE code = ?1").bind(code), env.DB.prepare("DELETE FROM invdev WHERE code = ?1").bind(code)]);
  else if (typeof b.off === "boolean") r = await env.DB.prepare("UPDATE invites SET off = ?2 WHERE code = ?1").bind(code, b.off ? 1 : 0).run();
  else throw new BadInput("what");
  if (!r.meta.changes) return json(404, { error: "no_invite" }, ch);
  logResult("pass", b.del === true ? "deleted" : b.off ? "stopped" : "resumed");
  return json(200, await list(env, now), ch);
}

/** 招待リンクを使う。前に使った端末はそのまま、新しい端末は台数に空きがあるときだけ（同時に開かれても超えない） */
async function enter({ env, now, day, subject, ch }: Ctx, b: Record<string, unknown>): Promise<Response> {
  const code = codeOf(b.invite),
    id = idOf(b.id),
    ip = await subject(),
    n = async (s: string) => (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, s).first<{ n: number }>())?.n ?? 0;
  if ((await n("i:" + ip)) >= MISS_IP || (await n("p:" + ip)) >= POST_IP) return json(429, { error: "too_many" }, ch);
  const v = await env.DB.prepare("SELECT max, off FROM invites WHERE code = ?1").bind(code).first<{ max: number; off: number }>();
  if (!v) {
    await add(env, day, "i:" + ip, 1).run();
    logResult("pass", "no_invite");
    return json(404, { error: "no_invite" }, ch);
  }
  if (v.off) return json(410, { error: "stopped" }, ch);
  const [, r] = await env.DB.batch([
    add(env, day, "p:" + ip, 1),
    env.DB.prepare(
      "INSERT INTO invdev (code, id, first, seen) SELECT ?1, ?2, ?3, ?3 WHERE (SELECT COUNT(*) FROM invdev WHERE code = ?1 AND seen >= ?4 AND id <> ?2) < ?5 ON CONFLICT(code, id) DO UPDATE SET seen = ?3",
    ).bind(code, id, now, now - LIVE * DAY, v.max),
  ]);
  if (!r.meta.changes) return json(409, { error: "full", max: v.max }, ch);
  return json(200, { ok: true }, ch);
}

export async function pass(req: Request, env: Env, now: number, day: string, subject: () => Promise<string>, ch: Record<string, string>): Promise<Response> {
  const c: Ctx = { req, env, now, day, subject, ch };
  try {
    if (req.method === "GET" || req.method === "PUT") return (await gate(req, env, day, subject, ch)) ?? (await admin(c));
    if (req.method !== "POST") return json(405, { error: "method" }, ch);
    const b = await readBody(req);
    if (b.check === true) return (await byToken(req, env)) ? json(200, { ok: true }, ch) : json(401, { error: "denied" }, ch);
    if (b.owner !== true) return await enter(c, b);
    const id = idOf(b.id);
    if ((await byToken(req, env)) !== null) return json(401, { error: "denied" }, ch); // 印から新しい印は作れない
    const no = await gate(req, env, day, subject, ch);
    if (no) return no;
    logResult("pass", "owner");
    return json(200, { ok: true, token: "t." + id + "." + (await sign(env, id)) }, ch);
  } catch (e) {
    if (e instanceof BadInput) return json(400, { error: "bad_request", field: e.message }, ch);
    throw e;
  }
}
