// 端末に返す形と、提供元（API）の差し替え口。
// 提供元を替えても、ここの形さえ守れば画面側（transit-search.js）は直さなくてよい

/** 何をさがすか。列車とバスで、別々の提供元を使える */
export type Kind = "train" | "bus";
/** バスの種類。路線バス・高速バス・夜行バス・空港連絡バス */
export type BusType = "route" | "highway" | "night" | "airport";
/** 使わないもの（画面の「使う」で外したもの）。前の4つは列車、後ろの4つはバスをさがすとき */
export type Avoid = "shinkansen" | "ltd" | "air" | "shuttle" | BusType;

export interface Place {
  lat: number;
  lng: number;
  name: string;
}
export interface RouteQuery {
  kind: Kind;
  from: Place;
  to: Place;
  at: string; // 日時（日本時間 YYYY-MM-DDTHH:MM）
  by: "dep" | "arr"; // at が出発の時刻か、到着の時刻か
  avoid: Avoid[];
  direct: boolean; // 乗り換えなしだけ
}

export interface Stop {
  n: string;
  lat: number | null;
  lng: number | null;
  no: string | null; // 駅の番号（JY17 など）
  pf: string | null; // のりば・出入口
}
/** 移動のしかた。画面の印と色分けに使う */
export type Mode = "walk" | "shinkansen" | "ltd" | "express" | "rapid" | "liner" | "local" | "bus" | "shuttle" | "ferry" | "air" | "other";
export interface Leg {
  k: Mode;
  bt?: BusType; // バスの種類（バスだけ）
  n: string; // 路線・列車の名前（徒歩は「徒歩」）
  ty: string | null; // 普通・快速・特急など
  co: string | null; // 会社
  c: string | null; // 路線の色 #rrggbb
  to: string | null; // 行き先
  f: Stop;
  t: Stop;
  d: string; // 出発（日本時間 YYYY-MM-DDTHH:MM）
  a: string; // 到着
  m: number; // 分
  km: number | null;
  fare: number | null; // この区間で計算した乗車券（次の区間と通しのときは null）
  ex: number | null; // 特急料金など
  st: string[]; // 途中の停車駅
  line: [number, number][]; // 地図に描く線（緯度・経度）。無ければ空
}
export interface Item {
  id: string;
  d: string;
  a: string;
  m: number;
  x: number; // 乗り換えの回数
  w: number; // 歩く分
  fare: number | null; // 乗車券
  ic: number | null; // ICカード（乗車券と同じ・不明は null）
  ex: number | null; // 特急料金などの合計
  sum: number | null; // 合計（乗車券＋特急料金など）
  legs: Leg[];
}
export interface Credit {
  t: string;
  u: string | null;
}
export interface RouteResult {
  src: string;
  real: boolean; // 時刻表の時刻か（false＝平均の待ち時間などから計算した目安）
  official: boolean; // 交通事業者・契約したデータによるものか（false＝非公式）
  credit: Credit[]; // 画面に出す出典
  items: Item[];
}
export interface Suggest {
  n: string;
  lat: number;
  lng: number;
  k: "station" | "stop" | "place";
  s: string | null; // 補足（会社・住所）
}

/** 提供元の差し替え口。別のAPIにするときは、これを満たすものを1つ足して providers.ts に登録し、wrangler.jsonc の TRAIN_PROVIDER / BUS_PROVIDER を替える */
export interface Provider {
  name: string;
  kinds: Kind[];
  secret: string | null; // 使うキー（Worker Secret の名前）。要らなければ null
  cache: number; // 結果を使い回してよい秒数。0＝保存しない（規約で保存を禁じている提供元）
  search(q: RouteQuery, key: string): Promise<RouteResult>;
  suggest?(q: string, key: string): Promise<Suggest[]>;
}

export type UpstreamCode = "auth" | "busy" | "none" | "bad" | "quota" | "unreachable";
export class UpstreamError extends Error {
  constructor(
    public code: UpstreamCode,
    public status = 0,
  ) {
    super(code);
  }
}

// ---------- 提供元に共通の小道具 ----------

export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const str = (v: unknown, max = 80): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
export const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const color = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.replace(/^#/, "") : "";
  return /^[0-9a-fA-F]{6}$/.test(s) ? "#" + s.toLowerCase() : null;
};
export const minutes = (a: string, b: string) => Math.round((Date.parse(b + "Z") - Date.parse(a + "Z")) / 60000);

/** 線の点を間引く（地図で見て違いが出ない細かさまで）。返す量を小さくする */
export function thin(p: [number, number][], tol = 0.00004): [number, number][] {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const st: [number, number][] = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop()!;
    const [y1, x1] = p[a],
      [y2, x2] = p[b],
      dx = x2 - x1,
      dy = y2 - y1,
      L = dx * dx + dy * dy;
    let m = 0,
      k = -1;
    for (let i = a + 1; i < b; i++) {
      const t = L ? Math.max(0, Math.min(1, ((p[i][1] - x1) * dx + (p[i][0] - y1) * dy) / L)) : 0,
        d = Math.hypot(p[i][1] - x1 - t * dx, p[i][0] - y1 - t * dy);
      if (d > m) {
        m = d;
        k = i;
      }
    }
    if (m > tol && k > 0) {
      keep[k] = 1;
      st.push([a, k], [k, b]);
    }
  }
  return p.filter((_, i) => keep[i]).map(([y, x]) => [+y.toFixed(5), +x.toFixed(5)]);
}

/** 提供元への GET。時間切れ・通信の失敗・断られた理由をそろえる */
export async function getJson(url: string, headers: Record<string, string>, ms: number): Promise<{ status: number; body: any }> {
  const ac = new AbortController(),
    t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: ac.signal });
    const text = await r.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      /* JSON でなければ null のまま */
    }
    return { status: r.status, body };
  } catch {
    throw new UpstreamError("unreachable");
  } finally {
    clearTimeout(t);
  }
}
