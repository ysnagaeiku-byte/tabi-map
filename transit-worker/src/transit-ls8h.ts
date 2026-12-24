// バス：Transit API（個人の方が無償で公開している、非公式の乗換案内API。キー不要）
//   仕様：https://api.transit.ls8h.com/api/openapi.json　規約：https://transit.ls8h.com/terms
//   ・非公式であること・公式の情報を確かめることを画面に出す（official: false）。公式に見せない
//   ・結果の使い回し（キャッシュ）は、利用する側で用意するよう規約が求めている
//   ・列車もさがせる（wrangler.jsonc の TRAIN_PROVIDER を "transit-ls8h" にすると切り替わる）。
//     列車の時刻には、鉄道会社のサイトから集めたものが含まれるため、いまは使っていない
import { arr, color, getJson, num, str, thin, UpstreamError, type BusType, type Credit, type Item, type Leg, type Mode, type Place, type Provider, type RouteQuery, type RouteResult, type Stop, type Suggest } from "./types";

const BASE = "https://api.transit.ls8h.com/api/v1/";
const UA = { "User-Agent": "tabimap-transit-relay/1.0" };
const point = (p: Place) => `geo:${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** サービス日の0時からの秒 → 日本時間（24時を超えたら翌日）。端数は、出発なら切り捨て・到着なら切り上げ（遅れる向きにずらさない） */
export function clock(day: string, secs: number, arrive = false): string {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)) + (arrive ? Math.ceil(secs / 60) : Math.floor(secs / 60)) * 60_000;
  return new Date(t).toISOString().slice(0, 16);
}

export function buildUrl(q: RouteQuery, n = 6): string {
  const u = new URLSearchParams({ from: point(q.from), to: point(q.to), fromLabel: q.from.name.slice(0, 60), toLabel: q.to.name.slice(0, 60), date: q.at.slice(0, 10).replace(/-/g, ""), time: q.at.slice(11, 16), type: q.by === "arr" ? "arrival" : "departure" });
  if (q.kind === "bus") u.set("allowModes", "bus");
  else u.set("avoidModes", ["bus", "ferry", ...(q.avoid.includes("air") ? ["air"] : [])].join(","));
  u.set("maxTransfers", q.kind === "bus" ? "2" : "4"); // 0 を渡しても効かないので、乗り換えなしは受け取ってからしぼる
  u.set("numItineraries", String(n));
  u.set("strategy", "balanced");
  return BASE + "guidance/plan?" + u;
}

/** 全角の英数字を半角に、「新宿 Shinjuku」のような後ろの英語の名前を外す */
const tidyName = (v: unknown, max = 60): string | null => {
  const t = str(v, 200);
  if (!t) return null;
  const h = t.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/§.*$/, "").trim();
  return (h.replace(/^(.*[^\x00-\x7f])\s+[A-Za-z][A-Za-z .'-]*$/, "$1") || h).slice(0, max) || null;
};
const modeOf = (l: any): Mode => {
  const m = String(l?.mode ?? ""),
    t = `${l?.routeName ?? ""} ${l?.trainType ?? ""} ${l?.headsign ?? ""}`;
  if (m === "bus" || m === "trolleybus") return "bus";
  if (m === "ferry") return "ferry";
  if (m === "air") return "air";
  if (/新幹線|のぞみ|ひかり|こだま|みずほ|さくら|はやぶさ|はやて|やまびこ|つばさ|なすの|かがやき|はくたか|つるぎ|とき|たにがわ/.test(t) && arr(l?.feedIds).some((f) => /shinkansen/i.test(String(f)))) return "shinkansen";
  if (/特急/.test(t)) return "ltd";
  if (/急行/.test(t)) return "express";
  if (/快速/.test(t)) return "rapid";
  return "local";
};

/** バスの種類を、路線名・行き先・距離・走る時間帯から見分ける（元のデータに種類が無いため）
    夜行：午前2時をまたいで4時間以上　空港：空港行き・空港発で、番号の付いた路線バスではないもの　高速：名前に高速などとあるか、長い距離を速く走るもの */
export function busType(name: string, head: string, l: Pick<Leg, "f" | "t" | "d" | "a" | "m">): BusType {
  const t = `${name} ${head}`,
    km = meters(l.f, l.t) / 1000,
    far = km < 5000 ? km : 0,
    h2 = Date.parse(l.d.slice(0, 10) + "T02:00Z") + (l.d.slice(11, 13) >= "02" ? 86_400_000 : 0), // 出発のあと、最初に来る午前2時
    over2 = Date.parse(l.a + "Z") > h2;
  if ((over2 && l.m >= 240) || /夜行|ナイトライナー|ドリーム号/.test(t)) return "night";
  if (/空港|エアポート|リムジン/.test(name) || (/空港|エアポート|エアターミナル/.test(`${head} ${l.f.n} ${l.t.n}`) && !/\d/.test(name) && far >= 8)) return "airport";
  if (/高速|ハイウェイ|都市間/.test(t) || (/特急|急行|エクスプレス|ライナー/.test(t) && far >= 20) || (far >= 35 && far / (l.m / 60) >= 22)) return "highway";
  return "route";
}

function item(o: any, q: RouteQuery, day: string, no: number): Item | null {
  const j = o?.journey ?? o,
    ls = arr(j?.legs),
    d0 = num(j?.departureSecs),
    a0 = num(j?.arrivalSecs);
  if (d0 == null || a0 == null || !ls.some((l) => l?.kind === "transit")) return null;
  // 地図の点（座標）と線は、乗る・歩くの順に並ぶ
  const pts = new Map<string, any>(arr(o?.map?.points).map((p) => [String(p?.id), p])),
    seg = arr(o?.map?.segments);
  const legs = ls.map((l, i): Leg => {
    const s = seg.length === ls.length ? seg[i] : seg.find((x) => x?.fromPointId === l?.from?.id && x?.toPointId === l?.to?.id),
      walk = l?.kind !== "transit",
      line = arr(s?.polyline)
        .filter((p) => num(p?.lat) != null && num(p?.lon) != null)
        .map((p) => [p.lat, p.lon] as [number, number]);
    const st = (e: any, pid: unknown, z: [number, number] | undefined, dep: boolean): Stop => {
      const p = pts.get(String(pid)) ?? pts.get(String(e?.id));
      const end = walk ? (i === 0 && dep ? q.from.name : i === ls.length - 1 && !dep ? q.to.name : null) : null; // 歩く区間の端は、選んだ地点の名前
      return { n: end ?? tidyName(e?.name) ?? (dep ? q.from.name : q.to.name), lat: num(p?.lat) ?? z?.[0] ?? null, lng: num(p?.lon) ?? z?.[1] ?? null, no: null, pf: /^0?$/.test(String(e?.platformCode ?? "")) ? null : tidyName(e?.platformCode, 20) };
    };
    const d = num(l?.departureSecs) ?? d0,
      a = num(l?.arrivalSecs) ?? d;
    const k = walk ? ("walk" as const) : modeOf(l),
      ends = { f: st(l?.from, s?.fromPointId, line[0], true), t: st(l?.to, s?.toPointId, line[line.length - 1], false), d: clock(day, d), a: clock(day, a, true), m: Math.max(0, Math.round((a - d) / 60)) };
    return {
      k,
      ...(k === "bus" ? { bt: busType(tidyName(l?.routeName, 80) ?? "", tidyName(l?.headsign) ?? "", ends) } : {}),
      n: walk ? "徒歩" : (tidyName(l?.routeName, 80) ?? "バス"),
      ty: walk ? null : str(l?.trainType, 20),
      co: null,
      c: walk ? null : color(l?.color),
      to: walk ? null : tidyName(l?.headsign),
      ...ends,
      km: null,
      fare: null,
      ex: null,
      st: [],
      line: thin(line),
    };
  });
  const f = j?.fare && (j.fare.currency ?? "JPY") === "JPY" ? j.fare : null,
    fare = num(f?.ticket),
    ic = num(f?.ic);
  return {
    id: String(no),
    d: clock(day, d0),
    a: clock(day, a0, true),
    m: Math.ceil(a0 / 60) - Math.floor(d0 / 60),
    x: Math.max(0, legs.filter((l) => l.k !== "walk").length - 1),
    w: legs.filter((l) => l.k === "walk").reduce((x, l) => x + l.m, 0),
    fare,
    ic: ic !== fare ? ic : null,
    ex: null,
    sum: fare,
    legs,
  };
}

const later = (t: string, min: number) => new Date(Date.parse(t + "Z") + min * 60_000).toISOString().slice(0, 16);
const meters = (a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }) =>
  a.lat == null || a.lng == null || b.lat == null || b.lng == null ? 1e9 : Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180));
const NEAR = 900; // これより近い乗り場・降り場へは歩く（m）
/** 遠回りを直す：近くの乗り場へ行くためだけに別のバスに乗ったり、一度離れてから同じ乗り場に戻ったりする候補を、そこまで歩く形に直す。
    歩く時間は、直線の1.3倍の道のりを1分75mで見た目安。区間を外したら運賃は分からなくなるので出さない */
export function shorten(i: Item, q: RouteQuery): Item {
  const ride = i.legs.map((l, n) => ({ l, n })).filter((x) => x.l.k !== "walk");
  const s = ride.filter((x) => meters(q.from, x.l.f) <= NEAR).pop(),
    g = ride.find((x) => (!s || x.n >= s.n) && meters(q.to, x.l.t) <= NEAR);
  const cutS = !!s && s.n > ride[0].n,
    cutG = !!g && g.n < ride[ride.length - 1].n;
  if (!cutS && !cutG) return i;
  let legs = i.legs.slice(cutS ? s!.n : 0, cutG ? g!.n + 1 : undefined);
  const walk = (f: Stop, t: Stop, at: string, end: boolean): Leg => {
    const m = Math.max(1, Math.ceil((meters(f, t) * 1.3) / 75));
    return { k: "walk", n: "徒歩", ty: null, co: null, c: null, to: null, f, t, d: end ? later(at, -m) : at, a: end ? at : later(at, m), m, km: null, fare: null, ex: null, st: [], line: [f, t].map((p) => [+p.lat!.toFixed(5), +p.lng!.toFixed(5)]) };
  };
  const spot = (p: Place): Stop => ({ n: p.name, lat: p.lat, lng: p.lng, no: null, pf: null });
  if (cutS) legs = [walk(spot(q.from), legs[0].f, legs[0].d, true), ...legs];
  if (cutG) legs = [...legs, walk(legs[legs.length - 1].t, spot(q.to), legs[legs.length - 1].a, false)];
  const d = legs[0].d,
    a = legs[legs.length - 1].a;
  return { ...i, d, a, m: Math.round((Date.parse(a + "Z") - Date.parse(d + "Z")) / 60_000), x: legs.filter((l) => l.k !== "walk").length - 1, w: legs.filter((l) => l.k === "walk").reduce((x, l) => x + l.m, 0), fare: null, ic: null, sum: null, legs };
}

/** 同じ長距離バスに乗るのに、手前の乗り継ぎだけが違うものを1つにまとめる（乗り換えが少なく、家を出るのが遅いもの） */
export function tidy(items: Item[]): Item[] {
  const long = (i: Item) => i.legs.filter((l) => l.k !== "walk").sort((a, b) => b.m - a.m)[0],
    key = (i: Item) => {
      const l = long(i);
      return [l.n, l.d, l.f.n, l.t.n, i.a].join("|");
    },
    best = new Map<string, Item>();
  for (const i of items) {
    const k = key(i),
      b = best.get(k);
    if (!b || i.x < b.x || (i.x === b.x && (i.d > b.d || (i.d === b.d && i.w < b.w)))) best.set(k, i);
  }
  const all = [...best.values()],
    fast = Math.min(...all.map((i) => i.m));
  return all.filter((i) => i.m <= fast * 2 + 180).sort((a, b) => (a.a < b.a ? -1 : a.a > b.a ? 1 : a.m - b.m)); // 夜を明かして翌日に着くような、極端に長い候補は外す
}

type Feed = { t: string };
let feeds: { at: number; m: Map<string, Feed> } | null = null; // 出典（ほとんど変わらない）は、この Worker の中で使い回す
async function feedMap(): Promise<Map<string, Feed>> {
  if (feeds && Date.now() - feeds.at < 12 * 3600_000) return feeds.m;
  try {
    const r = await getJson(BASE + "feeds", UA, 10_000);
    const m = new Map<string, Feed>();
    for (const f of arr(r.body?.feeds)) {
      const id = str(f?.feedId, 120);
      if (!id) continue;
      const lic = str(f?.license, 60)?.replace(/\s*\(?https?:\/\/\S+\)?/, "") ?? null;
      m.set(id, { t: [str(f?.attribution, 80) ?? str(f?.name, 80), lic].filter(Boolean).join("・") });
    }
    if (m.size) feeds = { at: Date.now(), m };
    return m;
  } catch {
    return feeds?.m ?? new Map();
  }
}
export const _resetFeeds = () => {
  feeds = null;
};

export async function credits(ids: string[], names: Map<string, string>, osm: string | null): Promise<Credit[]> {
  const out: Credit[] = [{ t: "Transit API（非公式）", u: "https://transit.ls8h.com/terms" }],
    m = ids.length ? await feedMap() : new Map<string, Feed>(),
    seen = new Set<string>();
  for (const id of ids) {
    const t = m.get(id)?.t || names.get(id);
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push({ t, u: null });
    }
  }
  if (osm) out.push({ t: osm.replace(/<[^>]*>/g, "").slice(0, 80), u: "https://www.openstreetmap.org/copyright" });
  return out;
}

export const transitLs8h: Provider = {
  name: "transit-ls8h",
  kinds: ["bus", "train"],
  secret: null,
  cache: 15 * 60,
  async search(q): Promise<RouteResult> {
    const get = async (at: string) => {
      const r = await getJson(buildUrl({ ...q, at }), UA, 25_000);
      if (r.status === 429) throw new UpstreamError("busy", 429);
      if (r.status === 400) throw new UpstreamError("bad", 400);
      const j = r.status === 422 || r.status === 404 ? { options: [] } : r.body;
      if (!j || r.status >= 500) throw new UpstreamError("busy", r.status);
      const day = /^\d{8}$/.test(j.date) ? j.date : at.slice(0, 10).replace(/-/g, "");
      return {
        j,
        items: arr(j.options)
          .map((o, i) => item(o, q, day, i))
          .filter((x): x is Item => !!x),
      };
    };
    const { j, items: got } = await get(q.at);
    let items = got;
    if (q.kind === "bus") {
      const use = (l: Item[]) => tidy(l.map((i) => shorten(i, q))).filter((i) => !i.legs.some((x) => x.bt && q.avoid.includes(x.bt)) && !(q.direct && i.x));
      let all = got,
        last = got;
      items = use(all);
      // 種類を選んでいるとき：1回に返るのは6件までなので、合う便が少なければ、続きの時刻を2回までさがす
      for (let n = 0; n < 2 && q.avoid.length && items.length < 3 && last.length; n++) {
        const at = q.by === "arr" ? later(last.map((i) => i.a).sort()[0], -1) : later(last.map((i) => i.d).sort()[last.length - 1], 1);
        if (Math.abs(Date.parse(at + "Z") - Date.parse(q.at + "Z")) > 18 * 3600_000) break;
        const more = await get(at).catch(() => null);
        if (!more?.items.length) break;
        last = more.items;
        j.options = [...arr(j.options), ...arr(more.j.options)];
        items = use((all = [...all, ...last]));
      }
    }
    if (q.direct) items = items.filter((i) => i.x === 0);
    if (q.kind === "train" && q.avoid.length) items = items.filter((i) => !i.legs.some((l) => (q.avoid.includes("shinkansen") && l.k === "shinkansen") || (q.avoid.includes("ltd") && l.k === "ltd") || (q.avoid.includes("air") && l.k === "air")));
    const ids = [...new Set(arr(j.options).flatMap((o) => arr(o?.journey?.legs).flatMap((l) => arr(l?.feedIds).map(String))))].slice(0, 20),
      names = new Map<string, string>(arr(j.coverage?.feeds).map((f) => [String(f?.feedId), str(f?.name) ?? ""]));
    return { src: "Transit API", real: true, official: false, credit: await credits(ids, names, items.length ? str(j.osm?.attribution, 200) : null), items };
  },
  async suggest(text): Promise<Suggest[]> {
    const r = await getJson(BASE + "places/suggest?" + new URLSearchParams({ q: text, limit: "12" }), UA, 8_000);
    if (r.status !== 200 || !r.body) throw new UpstreamError(r.status === 429 ? "busy" : "unreachable", r.status);
    return arr(r.body.places)
      .map((p): Suggest | null => {
        const n = tidyName(p?.name),
          lat = num(p?.lat),
          lng = num(p?.lon);
        return n && lat != null && lng != null ? { n, lat: +lat.toFixed(6), lng: +lng.toFixed(6), k: p.kind === "station" ? "station" : p.kind === "stop" ? "stop" : "place", s: str(p?.description, 60) ?? str(p?.feedName, 40) } : null;
      })
      .filter((x): x is Suggest => !!x);
  },
};
