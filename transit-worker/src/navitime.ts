// 列車：NAVITIME API（RapidAPI の NAVITIME Route(totalnavi)・無料枠は月500回）
//   仕様：https://api-sdk.navitime.co.jp/api/specs/api_guide/route_transit.html
//   ・規約で、受け取ったデータ（経路の緯度・経度も）の保存は禁止 → cache: 0（使い回さない・ログにも出さない）
//   ・市場版の時刻は「平均の待ち時間・所要時間」から計算した目安（時刻表の時刻ではない）→ real: false
import { arr, color, getJson, minutes, num, str, thin, UpstreamError, type Avoid, type Item, type Leg, type Mode, type Place, type Provider, type RouteQuery, type RouteResult, type Stop } from "./types";

const HOST = "navitime-route-totalnavi.p.rapidapi.com";
const UNUSE: Partial<Record<Avoid, string[]>> = { shinkansen: ["superexpress_train"], ltd: ["ultraexpress_train", "sleeper_ultraexpress", "semiexpress_train"], air: ["domestic_flight"], shuttle: ["shuttle_bus"] };
const MODE: Record<string, Mode> = {
  walk: "walk",
  superexpress_train: "shinkansen",
  ultraexpress_train: "ltd",
  sleeper_ultraexpress: "ltd",
  express_train: "express",
  rapid_train: "rapid",
  semiexpress_train: "liner",
  local_train: "local",
  shuttle_bus: "shuttle",
  local_bus: "bus",
  highway_bus: "bus",
  ferry: "ferry",
  domestic_flight: "air",
};

const at = (v: unknown) => (typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) ? v.slice(0, 16) : "");
const point = (p: Place) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

export function buildUrl(q: RouteQuery): string {
  const u = new URLSearchParams({ start: point(q.from), goal: point(q.to), limit: "8", term: "1440", datum: "wgs84", coord_unit: "degree", shape: "true", options: "railway_calling_at" });
  u.set(q.by === "arr" ? "goal_time" : "start_time", q.at + ":00");
  const no = q.avoid.flatMap((a) => UNUSE[a] ?? []);
  if (no.length) u.set("unuse", no.join("."));
  if (q.direct) u.set("order", "transit");
  return `https://${HOST}/route_transit?${u}`;
}

function stop(p: any, dir: "departure" | "arrival", name: string | null): Stop {
  const nb = p?.numbering?.[dir],
    x = Array.isArray(nb) ? nb[0] : nb;
  const no = x && (x.symbol || x.number) ? `${x.symbol ?? ""}${x.number ?? ""}`.slice(0, 8) : null;
  const n = str(p?.name);
  return { n: n === "start" || n === "goal" || !n ? (name ?? n ?? "") : n, lat: num(p?.coord?.lat), lng: num(p?.coord?.lon), no, pf: str(p?.gateway, 30) };
}

/** その区間の乗車券・特急料金。fare_break が true の区分だけが、その区間で計算を終えたもの */
function fares(tr: any): { fare: number | null; ex: number | null } {
  const f = num(tr?.fare?.unit_0),
    done = tr?.fare_break ? tr.fare_break.unit_0 !== false : true;
  let ex = 0;
  for (const d of arr(tr?.fare_detail)) if (d?.default_extra_fare === true && num(d.fare)) ex += d.fare;
  return { fare: f && done ? Math.round(f) : null, ex: ex ? Math.round(ex) : null };
}

/** 路線の線（GeoJSON）を、乗る区間・歩く区間に割り当てる。順番に並んでいるので、区間の終わりの駅にいちばん近い線までをその区間とみなす */
export function splitShape(features: any[], legs: Leg[]): void {
  const F = features
    .filter((f) => f?.geometry?.type === "LineString" && Array.isArray(f.geometry.coordinates))
    .map((f) => ({ walk: f.properties?.ways === "walk", p: f.geometry.coordinates.filter((c: any) => num(c?.[0]) != null && num(c?.[1]) != null).map((c: any) => [c[1], c[0]] as [number, number]) }))
    .filter((f) => f.p.length > 1);
  const near = (a: [number, number], s: Stop) => (s.lat == null || s.lng == null ? 9 : Math.hypot(a[0] - s.lat, (a[1] - s.lng) * 0.8));
  let i = 0;
  legs.forEach((l, n) => {
    const walk = l.k === "walk";
    let end = i;
    while (end < F.length && F[end].walk === walk) end++; // 同じ種類が続くところまで
    if (end === i) return;
    const same = legs[n + 1] && (legs[n + 1].k === "walk") === walk; // 歩かずに乗り換えるときは、次の列車の線と続いている
    if (same) {
      let best = i,
        d = 1e9;
      for (let j = i; j < end; j++) {
        const e = near(F[j].p[F[j].p.length - 1], l.t);
        if (e < d) {
          d = e;
          best = j;
        }
      }
      end = best + 1;
    }
    l.line = thin(F.slice(i, end).flatMap((f) => f.p));
    i = end;
  });
}

function item(it: any, q: RouteQuery, no: number): Item | null {
  const mv = it?.summary?.move,
    sec = arr(it?.sections),
    d = at(mv?.from_time),
    a = at(mv?.to_time);
  if (!d || !a) return null;
  const legs: Leg[] = [];
  sec.forEach((s, i) => {
    if (s?.type !== "move") return;
    const tr = s.transport,
      k = MODE[s.move] ?? "other",
      p = sec[i - 1],
      n = sec[i + 1],
      ld = at(s.from_time),
      la = at(s.to_time);
    if (!ld || !la) return;
    const far = k === "walk" ? { fare: null, ex: null } : fares(tr);
    legs.push({
      k,
      n: k === "walk" ? "徒歩" : (str(tr?.self_name) ?? str(s.line_name) ?? str(tr?.name) ?? "列車"),
      ty: k === "walk" ? null : str(tr?.type, 20),
      co: str(tr?.company?.name, 40),
      c: color(tr?.color),
      to: str(tr?.destination?.name, 40) ?? str(arr(tr?.links)[0]?.destination?.name, 40),
      f: stop(p, "departure", i <= 1 ? q.from.name : null),
      t: stop(n, "arrival", i >= sec.length - 2 ? q.to.name : null),
      d: ld,
      a: la,
      m: num(s.time) ?? minutes(ld, la),
      km: num(s.distance) != null ? Math.round(s.distance / 100) / 10 : null,
      ...far,
      st: arr(tr?.calling_at)
        .map((c) => str(c?.name, 40))
        .filter((x): x is string => !!x)
        .slice(0, 80),
      line: [],
    });
  });
  if (!legs.length) return null;
  splitShape(arr(it?.shapes?.features), legs);
  const base = num(mv?.fare?.unit_0),
    ic = num(mv?.fare?.unit_48),
    sum = num(mv?.reference_fare?.lowest_total_ticket),
    exs = legs.reduce((x, l) => x + (l.ex ?? 0), 0),
    total = sum ?? (base != null ? base + exs : null);
  return {
    id: String(no),
    d,
    a,
    m: num(mv?.time) ?? minutes(d, a),
    x: num(mv?.transit_count) ?? Math.max(0, legs.filter((l) => l.k !== "walk").length - 1),
    w: legs.filter((l) => l.k === "walk").reduce((x, l) => x + l.m, 0),
    fare: base != null ? Math.round(base) : null,
    ic: ic != null && ic !== base ? Math.round(ic) : null,
    ex: total != null && base != null && total > base ? Math.round(total - base) : exs || null,
    sum: total != null ? Math.round(total) : null,
    legs,
  };
}

export function parse(j: any, q: RouteQuery): RouteResult {
  let items = arr(j?.items)
    .map((x, i) => item(x, q, i))
    .filter((x): x is Item => !!x && x.legs.some((l) => l.k !== "walk"));
  if (q.direct) items = items.filter((i) => i.x === 0);
  return { src: "NAVITIME", real: false, official: true, credit: [{ t: "経路・運賃：NAVITIME API", u: "https://api-sdk.navitime.co.jp/api/" }], items };
}

export const navitime: Provider = {
  name: "navitime",
  kinds: ["train"],
  secret: "RAPIDAPI_KEY",
  cache: 0,
  async search(q, key) {
    const r = await getJson(buildUrl(q), { "X-RapidAPI-Key": key, "X-RapidAPI-Host": HOST }, 25_000);
    if (r.status === 200 && r.body) return parse(r.body, q);
    const msg = String(r.body?.message ?? "");
    if (r.status === 429) throw new UpstreamError(/quota|month/i.test(msg) ? "quota" : "busy", 429);
    if (r.status === 401 || r.status === 403) throw new UpstreamError("auth", r.status);
    if (r.status === 500 && /not found|distance limit/i.test(msg)) return { ...parse({ items: [] }, q) }; // 経路が無いときは 500 で返ってくる
    if (r.status === 400) throw new UpstreamError("bad", 400);
    throw new UpstreamError("busy", r.status);
  },
};
