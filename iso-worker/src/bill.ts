// 今月の費用（概算）：Google が請求する品目（SKU）ごとの、全員の1か月の回数をまとめる。管理者だけが見る
//
//   GET /api/v1/bill   Authorization: Bearer <管理用の合言葉か、端末の印>
//     → {from, start0, now, months:[今月, 先月], flightAll, bq}   bq＝Google の請求データ（gcp.ts）
//
// 月の区切りは Google の請求と同じ、太平洋時間の1日0時（日本時間の17時。夏は16時）。無料枠もこの時刻に戻る。
// 端末で数えた分（地図・ルート・検索など）は people.ts が受け取る。ここで数えるのは、中継サーバーが直接 Google に聞く分（到達圏・天気）。
// AI・航空券・列車・バスは、それぞれの中継サーバーの記録（D1）を読むだけで、書き込まない。
import { json, type Env } from "./app";
import { gate } from "./caps";
import { bqOf } from "./gcp";

/** 端末から受け取る品目：地図・実写3D・ルート・所要時間・経路（ふつう／渋滞つき）・場所の検索・周辺の検索・詳細（基本だけ／電話や評価つき）・写真・住所。tp・te・np・de・pn は、場所の検索の新しい方式（言葉・言葉（評価つき）・周辺・詳細・写真） */
export const SKUS = ["map", "im", "rt", "mx", "dir", "dirA", "ts", "ns", "pd", "pdA", "ph", "geo", "tp", "te", "np", "de", "pn"] as const;
/** 数え始める月。月の途中から数えると無料枠の残りが合わないので、これより前は記録しない */
export const FROM = "2027-01";
const SRV = "srv"; // 中継サーバーが数えた分の置き場所（端末の番号は32文字なので、重ならない）
const FX_API = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=JPY"; // 欧州中央銀行の参考レート

const PT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
const part = (t: number) => Object.fromEntries(PT.formatToParts(t).map((x) => [x.type, x.value]));
/** Google の請求の月 YYYY-MM */
export const ptMonth = (t: number) => {
  const p = part(t);
  return p.year + "-" + p.month;
};
export const shift = (mon: string, n: number) => new Date(Date.UTC(+mon.slice(0, 4), +mon.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);
/** その月が始まる時刻（ミリ秒）。冬は UTC の8時、夏は7時 */
export function startOf(mon: string): number {
  const at = (h: number) => Date.UTC(+mon.slice(0, 4), +mon.slice(5) - 1, 1, h);
  return part(at(7)).day === "01" ? at(7) : at(8);
}

const put = (env: Env, mon: string, id: string, k: string, n: number, sum: boolean) =>
  env.DB.prepare(`INSERT INTO gmlog (mon, id, k, n) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(mon, id, k) DO UPDATE SET n = ${sum ? "n + ?4" : "MAX(n, ?4)"}`).bind(mon, id, k, n);
/** 端末の1か月の合計を残す（足し算ではなく、大きいほうを残す＝二重に送っても増えない） */
export const keepDevice = (env: Env, id: string, gm: [string, [string, number][]][]) => gm.flatMap(([mon, u]) => u.map(([k, n]) => put(env, mon, id, k, n, false)));
/** 中継サーバーが Google に聞いた回数を足す。数え損ねても、本来の返事は止めない */
export async function addServer(env: Env, now: number, k: "iso" | "wx", n: number) {
  const mon = ptMonth(now);
  if (n > 0 && mon >= FROM)
    await put(env, mon, SRV, k, n, true)
      .run()
      .catch(() => {});
}
/** 今月と先月だけ残す */
export const purgeBill = (env: Env, now: number) => [env.DB.prepare("DELETE FROM gmlog WHERE mon < ?1").bind(shift(ptMonth(now), -1))];

const conf = async <T>(env: Env, k: string) => {
  const r = await env.DB.prepare("SELECT v FROM conf WHERE k = ?1").bind(k).first<{ v: string }>();
  return r ? (JSON.parse(r.v) as T) : null;
};
const setConf = (env: Env, k: string, v: unknown, now: number) => env.DB.prepare("INSERT INTO conf (k, v, at) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = ?2, at = ?3").bind(k, JSON.stringify(v), now).run();

interface Ai {
  n: number;
  usd: number;
}
/** ほかの中継サーバーの記録は日本時間の日ごと。読めないときは null（0回と区別する） */
const one = async <T>(db: D1Database | undefined, sql: string, ...a: unknown[]) => {
  try {
    return db ? await db.prepare(sql).bind(...a).first<T>() : null;
  } catch {
    return null;
  }
};
const aiOf = async (env: Env, mon: string): Promise<Ai | null> => {
  const live = await one<Ai>(env.AI_DB, "SELECT COALESCE(SUM(requests), 0) AS n, COALESCE(SUM(cost_micro_usd), 0) / 1e6 AS usd FROM usage WHERE day >= ?1 AND day <= ?2", mon + "-01", mon + "-31"),
    kept = await conf<Ai>(env, "ai:" + mon); // AIの記録は40日で消えるので、控えと比べて大きいほう
  return live && kept ? { n: Math.max(live.n, kept.n), usd: Math.max(live.usd, kept.usd) } : (live ?? kept);
};
const sumOf = async (db: D1Database | undefined, subject: string, mon: string) =>
  (await one<{ n: number }>(db, "SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE subject = ?1 AND day >= ?2 AND day <= ?3", subject, mon + "-01", mon + "-31"))?.n ?? null;

/** 定期の処理：月の初めの為替と、AIの月の合計を控える（Google の請求は、毎月の初めに為替を決める） */
export async function billCron(env: Env, now: number, get: typeof fetch = fetch) {
  const mon = ptMonth(now);
  if (!(await conf(env, "fx:" + mon))) {
    try {
      const j = (await (await get(FX_API, { signal: AbortSignal.timeout(10_000) })).json()) as { date?: string; rates?: { JPY?: number } },
        jpy = j.rates?.JPY;
      if (typeof jpy === "number" && jpy > 50 && jpy < 500) await setConf(env, "fx:" + mon, { jpy, day: String(j.date ?? "").slice(0, 10) }, now);
    } catch {
      /* 取れないときは、次の定期の処理でもう一度 */
    }
  }
  const ai = await aiOf(env, mon);
  if (ai?.n && ai.usd !== (await conf<Ai>(env, "ai:" + mon))?.usd) await setConf(env, "ai:" + mon, ai, now);
}

export async function bill(req: Request, env: Env, now: number, day: string, subject: () => Promise<string>, ch: Record<string, string>): Promise<Response> {
  if (req.method !== "GET") return json(405, { error: "method" }, ch);
  const no = await gate(req, env, day, subject, ch);
  if (no) return no;
  const cur = ptMonth(now),
    months = await Promise.all(
      [cur, shift(cur, -1)].map(async (mon) => {
        const r = await env.DB.prepare("SELECT k, SUM(n) AS n, COUNT(*) AS c FROM gmlog WHERE mon = ?1 GROUP BY k").bind(mon).all<{ k: string; n: number }>(),
          [dev, ai, flight, train, bus, fx] = await Promise.all([
            env.DB.prepare("SELECT COUNT(DISTINCT id) AS n FROM gmlog WHERE mon = ?1 AND id <> ?2").bind(mon, SRV).first<{ n: number }>(),
            aiOf(env, mon),
            sumOf(env.FLY_DB, "all", mon),
            sumOf(env.TRA_DB, "train:all", mon),
            sumOf(env.TRA_DB, "bus:all", mon),
            conf<{ jpy: number; day: string }>(env, "fx:" + mon),
          ]);
        return { mon, start: startOf(mon), end: startOf(shift(mon, 1)), g: Object.fromEntries(r.results.map((x) => [x.k, x.n])), dev: dev?.n ?? 0, ai, flight, train, bus, fx };
      }),
    );
  const fa = await one<{ n: number }>(env.FLY_DB, "SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE subject = 'all'");
  return json(200, { from: FROM, start0: startOf(FROM), now, months, flightAll: fa?.n ?? null, bq: await bqOf(env) }, ch);
}
