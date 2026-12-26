// その先の天気（ルートの「雪と気温」で、気象庁の時間ごとの予報より先の日に使う）：Google Weather API への中継
//
//   {points:[[lat,lng],…]}（8地点まで） → {items:[{days:[…10日分]} または null, …], asked:実際に問い合わせた回数}
//   {hourly:[lat,lng], hours:24|48|72} → {hours:[…1時間ごと], asked}
//
// 日本の予報は株式会社ウェザーニューズのもの（Google の説明書）。日本では1日ごとは10日先まで、1時間ごとは72時間先まで。
// 値は、そのまま（言葉・数字とも加工せずに）返す。
//
// 問い合わせを減らす仕組み：
//   ・地点を 0.05度（約5km）のます目にそろえる。近くを通る別の人・別の時刻の問い合わせは、残してある結果で足りる
//   ・1日ごとは1回で10日分をまとめて取り、6時間使い回す（規約では24時間まで）
//   ・1時間ごとは30分使い回す（規約では1時間まで）。期限の切れた分は、15分ごとの定期の処理（purge）で消す
//   ・使い回せた分は、回数に数えない
import { addServer } from "./bill";
import { BadInput, giveBack, jstDay, json, lim, logResult, readBody, take, tidy, usedOf, type Cap, type Env } from "./app";

const API = "https://weather.googleapis.com/v1/forecast/";
export const MAX_POINTS = 8;
const TTL = { d: 6 * 3600_000, h: 30 * 60_000 };
const OFF_MS = 10 * 60_000; // 認証で断られた後、次に試すまでの時間
const DEF = { perIp: 60, total: 400, month: 9000 };
const capOf = (env: Env): Cap => ({ pre: "w:", perIp: lim(env.WX_PER_IP, DEF.perIp), total: lim(env.WX_TOTAL, DEF.total), month: lim(env.WX_MONTH, DEF.month) });

export interface Day {
  d: string; // YYYY-MM-DD（日本時間）
  t: string; // 天気の言葉
  k: string; // 天気の種類
  s: number | null; // 降雪量 mm（溶かさない、そのままの深さ）
  p: number | null; // 降水確率 %
  lo: number | null;
  hi: number | null;
}
export interface Hour {
  at: number; // 始まりの時刻（ミリ秒）
  t: string;
  k: string;
  s: number | null;
  p: number | null;
  c: number | null; // 気温
}

// ---------- 入力 ----------

/** 0.05度のます目にそろえる。日本の外は受け付けない */
export function snap(v: unknown): string {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === "number" && Number.isFinite(x))) throw new BadInput("point");
  const [lat, lng] = (v as number[]).map((x) => Math.round(x * 20) / 20);
  if (lat < 20 || lat > 46.5 || lng < 122 || lng > 154.5) throw new BadInput("point");
  return lat.toFixed(2) + "," + lng.toFixed(2);
}

// ---------- Google ----------

type Code = "auth" | "busy" | "bad" | "unreachable";
class WxError extends Error {
  constructor(
    public code: Code,
    public status = 0,
  ) {
    super(code);
  }
}
async function call(kind: "days" | "hours", at: string, q: Record<string, string>, key: string): Promise<Record<string, unknown>> {
  const [lat, lng] = at.split(","),
    u = API + kind + ":lookup?" + new URLSearchParams({ "location.latitude": lat, "location.longitude": lng, languageCode: "ja", unitsSystem: "METRIC", ...q });
  let r: Response;
  try {
    r = await fetch(u, { headers: { "X-Goog-Api-Key": key }, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new WxError("unreachable");
  }
  if (!r.ok) {
    await r.body?.cancel();
    throw new WxError(r.status === 401 || r.status === 403 ? "auth" : r.status === 429 ? "busy" : r.status >= 500 ? "unreachable" : "bad", r.status);
  }
  const j = await r.json().catch(() => null);
  if (!j || typeof j !== "object") throw new WxError("bad");
  return j as Record<string, unknown>;
}
interface Amount {
  quantity?: number;
  unit?: string;
}
interface Part {
  weatherCondition?: { type?: string; description?: { text?: string } };
  precipitation?: { probability?: { percent?: number }; snowQpf?: Amount };
}
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** 量の項目が無いときは null（「降らない」とは区別する）。単位はミリにそろえる */
const mm = (a?: Amount) => (a ? (a.unit === "INCHES" ? (num(a.quantity) ?? 0) * 25.4 : (num(a.quantity) ?? 0)) : null);
const part = (p?: Part) => ({ t: p?.weatherCondition?.description?.text ?? "", k: p?.weatherCondition?.type ?? "", s: mm(p?.precipitation?.snowQpf), p: num(p?.precipitation?.probability?.percent) });
export function daysOf(j: Record<string, unknown>): Day[] {
  const a = j.forecastDays;
  if (!Array.isArray(a) || !a.length) throw new WxError("bad");
  return a.map((x: Record<string, never>) => {
    const { year, month, day } = (x.displayDate ?? {}) as { year?: number; month?: number; day?: number };
    if (!year || !month || !day) throw new WxError("bad");
    const t = (k: string) => num((x[k] as { degrees?: number } | undefined)?.degrees);
    return { d: [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-"), ...part(x.fullDayForecast ?? x.daytimeForecast), lo: t("minTemperature"), hi: t("maxTemperature") };
  });
}
export function hoursOf(j: Record<string, unknown>): Hour[] {
  const a = j.forecastHours;
  if (!Array.isArray(a) || !a.length) throw new WxError("bad");
  return a.map((x: Record<string, never>) => {
    const at = Date.parse((x.interval as { startTime?: string } | undefined)?.startTime ?? "");
    if (!Number.isFinite(at)) throw new WxError("bad");
    return { at, ...part(x as Part), c: num((x.temperature as { degrees?: number } | undefined)?.degrees) };
  });
}

// ---------- 短い間の使い回し（D1） ----------

async function cached(env: Env, keys: string[], now: number): Promise<Map<string, unknown>> {
  if (!keys.length) return new Map();
  const r = await env.DB.prepare(`SELECT k, v FROM wx WHERE exp > ?1 AND k IN (${keys.map((_, i) => "?" + (i + 2)).join(",")})`)
    .bind(now, ...keys)
    .all<{ k: string; v: string }>();
  return new Map(r.results.map((x) => [x.k, JSON.parse(x.v)]));
}
const keep = (env: Env, k: string, v: unknown, exp: number) => env.DB.prepare("INSERT INTO wx (k, exp, v) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET exp = ?2, v = ?3").bind(k, exp, JSON.stringify(v));
/** 期限の切れた予報を消す（定期の処理から呼ぶ） */
export const purge = (env: Env, now: number) => env.DB.prepare("DELETE FROM wx WHERE exp <= ?1").bind(now).run();

// ---------- 入口 ----------

const ERR: Record<Code, [number, string]> = { auth: [503, "upstream_auth"], busy: [503, "upstream_busy"], unreachable: [503, "upstream_unreachable"], bad: [502, "upstream_bad"] };

export async function weather(req: Request, env: Env, now: number, limits: boolean, sub: string, ch: Record<string, string>): Promise<Response> {
  const cap = capOf(env),
    day = jstDay(now),
    key = env.GOOGLE_ISO_KEY,
    off = await env.DB.prepare("SELECT exp FROM wx WHERE k = 'off' AND exp > ?1").bind(now).first<{ exp: number }>();
  if (limits) return json(200, { ready: !!key && !off, perIp: cap.perIp, total: cap.total, month: cap.month, used: await usedOf(env, cap, day, sub) }, ch);
  if (!key) return json(503, { error: "not_configured" }, ch);

  let pts: string[] = [],
    hourly = "",
    want = 0;
  try {
    const b = await readBody(req);
    if (b.hourly !== undefined) {
      hourly = snap(b.hourly);
      want = b.hours === undefined ? 72 : Number(b.hours);
      if (![24, 48, 72].includes(want)) throw new BadInput("hours");
    } else {
      if (!Array.isArray(b.points) || !b.points.length || b.points.length > MAX_POINTS) throw new BadInput("points");
      pts = b.points.map(snap);
    }
  } catch (e) {
    if (e instanceof BadInput) return json(400, { error: "bad_request", field: e.message }, ch);
    throw e;
  }

  // 使い回せる分を先に引く
  const keys = hourly ? ["h:" + hourly] : [...new Set(pts)].map((p) => "d:" + p),
    have = await cached(env, keys, now);
  if (hourly && ((have.get(keys[0]) as Hour[] | undefined)?.length ?? 0) < want) have.delete(keys[0]);
  const need = keys.filter((k) => !have.has(k)),
    k = hourly ? (need.length * want) / 24 : need.length;
  let asked = 0,
    err: unknown = null;
  if (need.length) {
    if (off) return json(503, { error: "upstream_auth" }, ch); // 断られたばかりのときは、しばらく Google に聞かない
    const over = await take(env, cap, day, sub, k);
    if (over) {
      logResult("weather", over);
      if (!have.size) return json(429, { error: over }, ch);
      err = null;
    } else {
      const one = async (x: string) => {
        const at = x.slice(2);
        let v: unknown;
        if (hourly) {
          const all: Hour[] = [];
          let token = "";
          for (let i = 0; i < want / 24; i++) {
            const j = await call("hours", at, { hours: String(want), pageSize: "24", ...(token ? { pageToken: token } : {}) }, key);
            asked++;
            all.push(...hoursOf(j));
            token = typeof j.nextPageToken === "string" ? j.nextPageToken : "";
            if (!token) break;
          }
          v = all;
        } else {
          const j = await call("days", at, { days: "10", pageSize: "10" }, key);
          asked++;
          v = daysOf(j);
        }
        have.set(x, v);
        await keep(env, x, v, now + (hourly ? TTL.h : TTL.d)).run();
      };
      (await Promise.allSettled(need.map(one))).forEach((r) => {
        if (r.status === "rejected") err ??= r.reason;
      });
      await addServer(env, now, "wx", asked);
      if (asked < k) await giveBack(env, cap, day, sub, k - asked); // 失敗した分・要らなかった分は数えない
      if (err instanceof WxError && err.code === "auth") await keep(env, "off", 1, now + OFF_MS).run();
    }
    await tidy(env, day, now);
  }
  if (!have.size) {
    if (!(err instanceof WxError)) throw err ?? new Error("empty");
    logResult("weather", "upstream_" + err.code, { status: err.status });
    const [st, er] = ERR[err.code];
    return json(st, { error: er }, ch);
  }
  logResult("weather", "ok", { asked, kept: keys.length - need.length });
  return json(200, hourly ? { hours: have.get(keys[0]), asked } : { items: pts.map((p) => (have.has("d:" + p) ? { days: have.get("d:" + p) } : null)), asked }, ch);
}
