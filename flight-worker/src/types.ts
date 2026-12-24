// 端末に返す形。運賃APIを替えても、この形さえ守れば画面側（flight-search.js）は直さなくてよい

export interface SearchQuery {
  from: string;
  to: string;
  date: string;
  ret: string | null;
  adults: number;
  children: number;
  cabin: Cabin;
  stops: 0 | null; // 0＝直行便だけ
}
export interface CalendarQuery extends Omit<SearchQuery, "date" | "ret"> {
  start: string;
  end: string;
  stay: number | null; // 往復のときの泊数
}
export type Cabin = "economy" | "premium_economy" | "business" | "first";

export interface Segment {
  c: string | null; // 便名の会社コード
  cn: string | null; // 会社名（英語）
  n: string | null; // 便の番号
  oc: string | null; // 運航会社
  on: string | null;
  f: string; // 出発空港
  t: string; // 到着空港
  d: string; // 出発（現地時刻 YYYY-MM-DDTHH:MM）
  a: string; // 到着（現地時刻）
  du: string | null; // 出発（UTC）
  au: string | null; // 到着（UTC）
  m: number; // 所要（分）
  ac: string | null; // 機材
}
export interface Leg {
  m: number | null;
  s: Segment[];
}
export interface Item {
  id: string;
  p: number; // 全員分の合計（円）
  ok: boolean; // 表示されていた運賃を確かめたもの
  cabin: string;
  out: Leg;
  in: Leg | null;
  bag: number | null; // 無料で預けられる荷物（大人1人あたり）
}
export interface SearchResult {
  src: string;
  at: string | null;
  items: Item[];
}
export interface CalendarResult {
  src: string;
  at: string | null;
  days: [string, number | null][];
}
export interface BookLink {
  name: string;
  air: boolean; // 航空会社の公式サイト
  fare: string | null;
  p: number | null;
  exact: boolean; // その便を選んだ状態で開く
  legs: string[];
  url: string;
}
export interface LinksResult {
  src: string;
  p: number | null;
  items: BookLink[];
}

/** 運賃APIの差し替え口。別のAPIにするときは、これを満たすものをもう1つ作って app.ts の PROVIDER を替える */
export interface Provider {
  name: string;
  search(q: SearchQuery, key: string): Promise<SearchResult>;
  calendar(q: CalendarQuery, key: string): Promise<CalendarResult>;
  links(id: string, key: string): Promise<LinksResult>;
}

export type UpstreamCode = "auth" | "busy" | "unsupported" | "bad" | "gone" | "quota" | "unreachable";
export class UpstreamError extends Error {
  constructor(
    public code: UpstreamCode,
    public status = 0,
  ) {
    super(code);
  }
}
