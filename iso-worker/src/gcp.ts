// Google の請求データ：Google Cloud が BigQuery に書き出した、品目（SKU）ごとの実際の回数と金額を読む。
// 端末で数えた分に入らないもの（無料版の端末、ほかの使い道）も、ここには全部入る。Google の集計なので、およそ1日おくれる。
//
// 鍵は、請求データを読む権限だけのサービスアカウントの JSON。Worker Secret（GOOGLE_BILLING_KEY）にだけ置く。
// 読むのは6時間に1回。1回の量に上限（100MB）を付けるので、BigQuery の無料枠（月1TiB）の1%にも届かない。
// 表の名前には請求先の番号が入っているので、控えにも、返事にも、ログにも残さない。
import { ptMonth, shift } from "./bill";
import type { Env } from "./app";

const TOKEN = "https://oauth2.googleapis.com/token",
  BQ = "https://bigquery.googleapis.com/bigquery/v2/projects/",
  SCOPE = "https://www.googleapis.com/auth/bigquery.readonly",
  EVERY = 6 * 3600_000,
  MAX_BYTES = String(100 * 1024 * 1024);

/** key＝鍵が違う・使えない／role＝権限が足りない／api＝BigQuery が有効でない／table＝書き出しがまだ届いていない／net＝通信など */
export type Why = "key" | "role" | "api" | "table" | "net";
class Stop extends Error {
  constructor(readonly why: Why) {
    super(why);
  }
}
/** m＝請求の月、id＝品目の番号、sku・svc＝品目とサービスの名前、t＝税の行、n＝回数、yen＝割引のあとの円（税抜き。t のときは税額） */
export interface BqRow {
  m: string;
  id: string;
  sku: string;
  svc: string;
  t: 0 | 1;
  n: number;
  yen: number;
}
export interface Bq {
  st: "none" | "ok" | Why;
  at: number;
  upto: number;
  rows: BqRow[];
}

const b64 = (b: ArrayBuffer | Uint8Array | string) => {
  const u = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  return btoa(Array.from(u, (c) => String.fromCharCode(c)).join(""))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};
/** 鍵で署名して、1時間だけ使える印をもらう */
async function token(raw: string, now: number, get: typeof fetch): Promise<{ t: string; project: string }> {
  let k: { client_email?: string; private_key?: string; project_id?: string }, key: CryptoKey;
  try {
    k = JSON.parse(raw);
    if (!/^[a-z0-9][a-z0-9.:-]{3,60}$/.test(k.project_id ?? "") || !k.client_email) throw 0;
    const der = Uint8Array.from(atob((k.private_key ?? "").replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
    key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  } catch {
    throw new Stop("key");
  }
  const iat = Math.floor(now / 1000),
    body = b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64(JSON.stringify({ iss: k.client_email, scope: SCOPE, aud: TOKEN, iat, exp: iat + 3600 })),
    jwt = body + "." + b64(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(body))),
    r = await get(TOKEN, { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }), signal: AbortSignal.timeout(10_000) });
  if (r.status >= 500) throw new Stop("net");
  const t = ((await r.json()) as { access_token?: string }).access_token;
  if (!r.ok || !t) throw new Stop("key");
  return { t, project: k.project_id! };
}
async function call<T>(url: string, t: string, get: typeof fetch, body?: unknown): Promise<T> {
  const r = await get(url, { method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + t, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25_000) });
  if (r.ok) return (await r.json()) as T;
  const e = JSON.stringify(await r.json().catch(() => ""));
  throw new Stop(/accessNotConfigured|SERVICE_DISABLED/.test(e) ? "api" : r.status === 401 ? "key" : r.status === 403 ? "role" : r.status === 404 ? "table" : "net");
}

/** 書き出し先の表をさがす（標準の使用料金の表）。名前は控えない */
async function find(p: string, t: string, get: typeof fetch): Promise<{ table: string; location?: string }> {
  const ds = (await call<{ datasets?: { datasetReference: { datasetId: string }; location?: string }[] }>(BQ + p + "/datasets", t, get)).datasets ?? [];
  for (const d of ds.slice(0, 20)) {
    const id = d.datasetReference.datasetId;
    if (!/^\w{1,200}$/.test(id)) continue;
    const ts = (await call<{ tables?: { tableReference: { tableId: string } }[] }>(BQ + p + "/datasets/" + id + "/tables?maxResults=200", t, get)).tables ?? [],
      x = ts.find((y) => /^gcp_billing_export_v1_\w+$/.test(y.tableReference.tableId));
    if (x) return { table: p + "." + id + "." + x.tableReference.tableId, location: d.location };
  }
  throw new Stop("table");
}

const SQL = (table: string) => `SELECT invoice.month, sku.id, ANY_VALUE(sku.description), ANY_VALUE(service.description), cost_type = 'tax', SUM(usage.amount),
  SUM((cost + IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)) / IF(currency = 'JPY', 1, IFNULL(NULLIF(currency_conversion_rate, 0), 1) / @fx)), UNIX_SECONDS(MAX(IF(cost_type = 'regular', usage_end_time, NULL)))
FROM \`${table}\` WHERE invoice.month IN (@a, @b) GROUP BY 1, 2, 5`;

export async function readBilling(raw: string, now: number, fx: number, get: typeof fetch = fetch): Promise<{ upto: number; rows: BqRow[] }> {
  const { t, project } = await token(raw, now, get),
    { table, location } = await find(project, t, get),
    cur = ptMonth(now),
    str = (name: string, value: string, type = "STRING") => ({ name, parameterType: { type }, parameterValue: { value } }),
    j = await call<{ jobComplete?: boolean; rows?: { f: { v: string | null }[] }[] }>(BQ + project + "/queries", t, get, {
      query: SQL(table),
      useLegacySql: false,
      location,
      timeoutMs: 20_000,
      maxResults: 500,
      maximumBytesBilled: MAX_BYTES,
      parameterMode: "NAMED",
      queryParameters: [str("a", cur.replace("-", "")), str("b", shift(cur, -1).replace("-", "")), str("fx", String(fx), "FLOAT64")],
    });
  if (!j.jobComplete) throw new Stop("net");
  let upto = 0;
  const rows = (j.rows ?? []).map(({ f }): BqRow => {
    const v = f.map((x) => x.v ?? ""),
      num = (s: string) => (Number.isFinite(+s) ? +s : 0);
    upto = Math.max(upto, num(v[7]) * 1000);
    return { m: v[0].slice(0, 4) + "-" + v[0].slice(4, 6), id: v[1].slice(0, 40), sku: v[2].slice(0, 80), svc: v[3].slice(0, 60), t: v[4] === "true" ? 1 : 0, n: Math.round(num(v[5])), yen: Math.round(num(v[6]) * 1000) / 1000 };
  });
  return { upto, rows };
}

const NONE: Bq = { st: "none", at: 0, upto: 0, rows: [] };
export async function bqOf(env: Env): Promise<Bq> {
  if (!env.GOOGLE_BILLING_KEY) return NONE;
  const r = await env.DB.prepare("SELECT v FROM conf WHERE k = 'bq'").first<{ v: string }>();
  return r ? (JSON.parse(r.v) as Bq) : { ...NONE, st: "table" };
}
/** 定期の処理：6時間に1回読み直す。だめだったときは、前の中身を残したまま、次の定期の処理（15分後）でもう一度 */
export async function bqCron(env: Env, now: number, get: typeof fetch = fetch) {
  if (!env.GOOGLE_BILLING_KEY) return;
  const old = await bqOf(env);
  if (old.st === "ok" && now - old.at < EVERY) return;
  const fx = (await env.DB.prepare("SELECT v FROM conf WHERE k = ?1").bind("fx:" + ptMonth(now)).first<{ v: string }>())?.v;
  let next: Bq;
  try {
    next = { st: "ok", at: now, ...(await readBilling(env.GOOGLE_BILLING_KEY, now, fx ? (JSON.parse(fx) as { jpy: number }).jpy : 162, get)) };
  } catch (e) {
    next = { ...old, st: e instanceof Stop ? e.why : "net" };
  }
  await env.DB.prepare("INSERT INTO conf (k, v, at) VALUES ('bq', ?1, ?2) ON CONFLICT(k) DO UPDATE SET v = ?1, at = ?2").bind(JSON.stringify(next), now).run();
}
