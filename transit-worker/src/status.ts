// 運行情報（遅れ・見合わせ）：公共交通オープンデータセンター（ODPT）
//   都営　　　 … だれでも使える公開用の窓口。キー不要。CC BY 4.0
//   東京メトロ … 開発者登録で受け取るキー（Worker Secret の ODPT_KEY）が要る。登録するまでは「準備中」
//   決まり：https://developer.odpt.org/terms/data_basic_use_guideline.html
//   ・データの時刻（dc:date）を画面に出す　・有効期限（dct:valid）を過ぎたものは使わない　・文の意味を変えない
//   ・元のデータの形のままでは配らない（たずねられた路線の、いまの状態だけを返す）
import { getJson, UpstreamError } from "./types";

export type Op = "Toei" | "TokyoMetro";
/** アプリで使う路線の名前（会社.路線） */
export const LINES: Record<Op, string[]> = {
  Toei: ["Asakusa", "Mita", "Shinjuku", "Oedo", "Arakawa", "NipporiToneri"],
  TokyoMetro: ["Ginza", "Marunouchi", "Hibiya", "Tozai", "Chiyoda", "Yurakucho", "Hanzomon", "Namboku", "Fukutoshin"],
};
/** 支線は本線にまとめる */
const PARENT: Record<string, string> = { MarunouchiBranch: "Marunouchi" };
export const STATUS_TTL = 60; // 同じ会社への問い合わせは、1分に1回まで（何人が使っても増えない）
const UA = { "User-Agent": "tabimap-transit-relay/1.0" };

/** st: ok＝平常　ng＝遅れなど　na＝いまの情報がない */
export interface LineStatus {
  id: string;
  st: "ok" | "ng" | "na";
  label?: string;
  text?: string;
  /** 情報の時刻（提供元の dc:date） */
  at?: string;
  /** ここまで使ってよい（提供元の dct:valid）。過ぎたら画面からも消す */
  until?: string;
}
/** 1つの会社の、いまの全路線（D1 に1分だけ置く） */
export interface OpStatus {
  ok: boolean;
  lines: LineStatus[];
}

const clean = (v: unknown, max: number): string => {
  const s = typeof v === "string" ? v : ((v as { ja?: unknown } | null)?.ja ?? "");
  return typeof s === "string"
    ? s
        .replace(/<[^>]*>/g, "")
        .replace(/[\u0000-\u001f\u007f<>]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";
};
/** 平常かどうか。状態の欄があればそれで、なければ文で見分ける。どちらも空なら「わからない」 */
export function judge(status: string, text: string): "ok" | "ng" | "na" {
  if (status) return /^(平常|通常)/.test(status) ? "ok" : "ng";
  if (!text) return "na";
  return /遅延はありません|遅れはありません|平常(どおり|通り|運転)|通常(どおり|通り|運転)/.test(text) && !/遅れが出て|遅延が発生|見合わせて/.test(text) ? "ok" : "ng";
}

export function parseStatus(op: Op, body: unknown): OpStatus["lines"] {
  if (!Array.isArray(body)) throw new UpstreamError("busy");
  const out = new Map<string, LineStatus>();
  for (const r of body as Record<string, unknown>[]) {
    const m = /^odpt\.Railway:(\w+)\.(\w+)$/.exec(String(r?.["odpt:railway"] ?? ""));
    if (!m || m[1] !== op) continue;
    const name = PARENT[m[2]] ?? m[2];
    if (!LINES[op].includes(name)) continue;
    const at = Date.parse(String(r["dc:date"] ?? "")),
      until = Date.parse(String(r["dct:valid"] ?? ""));
    if (!Number.isFinite(at)) continue;
    const status = clean(r["odpt:trainInformationStatus"], 40),
      text = clean(r["odpt:trainInformationText"], 400),
      st = judge(status, text);
    const x: LineStatus = { id: op + "." + name, st, at: new Date(at).toISOString(), until: new Date(Number.isFinite(until) ? until : at + 5 * 60_000).toISOString(), ...(st === "ng" ? { label: status || "お知らせ", text } : {}) };
    const old = out.get(name);
    if (!old || (x.st === "ng" && old.st !== "ng")) out.set(name, x); // 本線と支線・上りと下りで分かれているときは、遅れている方を出す
  }
  return [...out.values()];
}

export async function fetchStatus(op: Op, key: string): Promise<OpStatus["lines"]> {
  const url =
    op === "Toei"
      ? "https://api-public.odpt.org/api/v4/odpt:TrainInformation?odpt:operator=odpt.Operator:Toei"
      : "https://api.odpt.org/api/v4/odpt:TrainInformation?odpt:operator=odpt.Operator:TokyoMetro&acl:consumerKey=" + encodeURIComponent(key);
  const { status, body } = await getJson(url, UA, 8000);
  if (status === 401 || status === 403) throw new UpstreamError("auth", status);
  if (status !== 200) throw new UpstreamError("busy", status);
  return parseStatus(op, body);
}

/** たずねられた路線だけを取り出す。期限を過ぎた情報は「わからない」にする */
export function pick(ids: string[], all: Partial<Record<Op, OpStatus>>, now: number): LineStatus[] {
  return ids.map((id) => {
    const x = all[id.split(".")[0] as Op]?.lines.find((l) => l.id === id);
    return x && Date.parse(x.until ?? "") > now ? x : { id, st: "na" };
  });
}
