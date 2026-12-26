// 利用者ごとの、1日の利用回数：試供・通常版（友人）と管理者の端末から受け取り、管理者だけが見る
//
//   POST /api/v1/usage   {id, name, kind:"std"|"owner", dev:"sp"|"pc", days:{"2026-12-26":{route:3,…}}}   その日の合計を送る（足し算ではなく、大きいほうを残す＝二重に送っても増えない）
//                        gm:{"2027-01":{rt:3,…}} を付けると、Google の品目ごとの1か月の合計も残す（bill.ts）
//   POST /api/v1/usage   {id, forget:true}                                                             その端末の記録をすべて消す
//   GET  /api/v1/usage?days=30   Authorization: Bearer <管理用の合言葉>                                 一覧（端末の番号そのものは返さない）
//
// 持つのは、名前・種類・端末の種類・日ごとの回数だけ。場所・検索した言葉・位置・IPアドレスは受け取らないし、残さない。90日で消す。

import { add, BadInput, jstDay, json, logResult, readBody, sha, type Env } from "./app";
import { FROM, keepDevice, ptMonth, shift, SKUS } from "./bill";
import { gate } from "./caps";

export const KINDS = ["route", "place", "geo", "map", "ai", "flight", "train", "bus", "iso", "wx"] as const;
const DAY = 86400_000,
  KEEP = 90,
  MAX_N = 99_999,
  MAX_PEOPLE = 60, // 端末の数。友人5人と管理者には十分で、いたずらで増やされても困らない数
  POST_IP = 400;

interface Report {
  id: string;
  name: string;
  kind: string;
  dev: string;
  days: [string, [string, number][]][];
  gm: [string, [string, number][]][];
}
/** 品目ごとの1か月の合計。今月と先月の分だけ。数え始める前の月は捨てる */
function parseGm(v: unknown, now: number): Report["gm"] {
  if (v === undefined) return [];
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new BadInput("gm");
  const es = Object.entries(v as Record<string, unknown>),
    cur = ptMonth(now + 3600_000), // 端末の時計が少し進んでいてもよいように
    old = shift(ptMonth(now), -1);
  if (es.length > 3) throw new BadInput("gm");
  return es
    .map(([mon, u]) => {
      if (!/^\d{4}-\d\d$/.test(mon) || mon > cur || !u || typeof u !== "object" || Array.isArray(u)) throw new BadInput("mon");
      return [
        mon,
        Object.entries(u as Record<string, unknown>).map(([k, n]) => {
          if (!(SKUS as readonly string[]).includes(k)) throw new BadInput("k");
          if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > MAX_N) throw new BadInput("n");
          return [k, n] as [string, number];
        }),
      ] as [string, [string, number][]];
    })
    .filter(([mon]) => mon >= old && mon >= FROM);
}
export function parseReport(b: Record<string, unknown>, now: number): Report {
  const id = idOf(b),
    name = typeof b.name === "string" ? b.name.normalize("NFKC").replace(/[\p{Cc}\p{Cf}<>]/gu, "").replace(/\s+/g, " ").trim() : "";
  if (!name || [...name].length > 20) throw new BadInput("name");
  if (b.kind !== "std" && b.kind !== "owner") throw new BadInput("kind");
  if (b.dev !== "sp" && b.dev !== "pc") throw new BadInput("dev");
  const d = b.days;
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new BadInput("days");
  const es = Object.entries(d as Record<string, unknown>),
    lo = jstDay(now - 31 * DAY),
    hi = jstDay(now + DAY);
  if (es.length > 8) throw new BadInput("days");
  return {
    id,
    name,
    kind: b.kind,
    dev: b.dev,
    gm: parseGm(b.gm, now),
    days: es.map(([day, u]) => {
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || day < lo || day > hi || !u || typeof u !== "object" || Array.isArray(u)) throw new BadInput("day");
      return [
        day,
        Object.entries(u as Record<string, unknown>).map(([k, n]) => {
          if (!(KINDS as readonly string[]).includes(k)) throw new BadInput("k");
          if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > MAX_N) throw new BadInput("n");
          return [k, n] as [string, number];
        }),
      ];
    }),
  };
}
const idOf = (b: Record<string, unknown>) => {
  if (typeof b.id !== "string" || !/^[0-9a-f]{32}$/.test(b.id)) throw new BadInput("id");
  return b.id;
};

export const purgePeople = (env: Env, now: number) => [
  env.DB.prepare("DELETE FROM uselog WHERE day < ?1").bind(jstDay(now - KEEP * DAY)),
  env.DB.prepare("DELETE FROM people WHERE seen < ?1").bind(now - KEEP * DAY),
];

export async function people(req: Request, env: Env, now: number, day: string, subject: () => Promise<string>, ch: Record<string, string>): Promise<Response> {
  if (req.method === "GET") {
    const no = await gate(req, env, day, subject, ch);
    if (no) return no;
    const n = Math.min(KEEP, Math.max(1, Math.floor(Number(new URL(req.url).searchParams.get("days") ?? "30")) || 30)),
      from = jstDay(now - (n - 1) * DAY);
    await env.DB.batch(purgePeople(env, now));
    const [p, r] = await env.DB.batch([
      env.DB.prepare("SELECT id, name, kind, dev, first, seen FROM people ORDER BY kind DESC, name, first"),
      env.DB.prepare("SELECT day, id, k, n FROM uselog WHERE day >= ?1 AND n > 0 ORDER BY day DESC").bind(from),
    ]);
    const ids = new Map<string, string>(); // 端末の番号は、消す権利にもなるので、短い別の番号に変えて返す
    const list = await Promise.all(
      (p.results as { id: string; name: string; kind: string; dev: string; first: number; seen: number }[]).map(async ({ id, ...x }) => {
        const k = (await sha("p|" + id)).slice(0, 10);
        ids.set(id, k);
        return { k, ...x };
      }),
    );
    const rows = (r.results as { day: string; id: string; k: string; n: number }[]).filter((x) => ids.has(x.id)).map((x) => [x.day, ids.get(x.id), x.k, x.n]);
    return json(200, { from, to: day, keep: KEEP, people: list, rows }, ch);
  }
  if (req.method !== "POST") return json(405, { error: "method" }, ch);
  try {
    const b = await readBody(req);
    const sub = "u:" + (await subject()),
      used = (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(day, sub).first<{ n: number }>())?.n ?? 0;
    if (used >= POST_IP) return json(429, { error: "daily_limit" }, ch);
    if (b.forget === true) {
      const id = idOf(b);
      await env.DB.batch([add(env, day, sub, 1), env.DB.prepare("DELETE FROM uselog WHERE id = ?1").bind(id), env.DB.prepare("DELETE FROM gmlog WHERE id = ?1").bind(id), env.DB.prepare("DELETE FROM people WHERE id = ?1").bind(id)]);
      logResult("usage", "forget");
      return json(200, { ok: true }, ch);
    }
    const r = parseReport(b, now);
    const have = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM people) AS c, (SELECT COUNT(*) FROM people WHERE id = ?1) AS me").bind(r.id).first<{ c: number; me: number }>();
    if (!have?.me && (have?.c ?? 0) >= MAX_PEOPLE) return json(429, { error: "people" }, ch);
    await env.DB.batch([
      add(env, day, sub, 1),
      env.DB.prepare("INSERT INTO people (id, name, kind, dev, first, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?5) ON CONFLICT(id) DO UPDATE SET name = ?2, kind = ?3, dev = ?4, seen = ?5").bind(r.id, r.name, r.kind, r.dev, now),
      ...r.days.flatMap(([d, u]) => u.map(([k, n]) => env.DB.prepare("INSERT INTO uselog (day, id, k, n) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(day, id, k) DO UPDATE SET n = MAX(n, ?4)").bind(d, r.id, k, n))),
      ...keepDevice(env, r.id, r.gm),
      ...(Math.random() < 0.05 ? purgePeople(env, now) : []),
    ]);
    return json(200, { ok: true }, ch);
  } catch (e) {
    if (e instanceof BadInput) return json(400, { error: "bad_request", field: e.message }, ch);
    throw e;
  }
}
