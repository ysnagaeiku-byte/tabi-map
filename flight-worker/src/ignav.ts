// 運賃API：Ignav（https://ignav.com/docs）。日本向け（円）で問い合わせ、返ってきたものを types.ts の形に直す
import {
  UpstreamError,
  type BookLink,
  type CalendarQuery,
  type Item,
  type Leg,
  type Provider,
  type SearchQuery,
  type Segment,
} from "./types";

const BASE = "https://ignav.com/api";
const MARKET = "JP";
const MAX_ITEMS = 250;

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === "object" && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 80): string | null => (typeof v === "string" && v ? v.slice(0, max) : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const yen = (v: unknown): number | null => {
  const p = obj(v),
    a = num(p.amount);
  return a !== null && a > 0 && p.currency === "JPY" ? Math.round(a) : null; // 0円の仮の値や、円でないものは運賃として出さない
};

async function call(path: string, body: unknown, key: string, retry = true): Promise<J> {
  let r: Response;
  try {
    r = await fetch(BASE + path, {
      method: "POST",
      headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(40_000),
    });
  } catch {
    throw new UpstreamError("unreachable");
  }
  if (r.ok) return obj(await r.json());
  const code = str(obj(obj(await r.json().catch(() => null)).error).code) ?? "";
  if (r.status === 424 && code !== "unsupported_search" && retry) {
    await new Promise((ok) => setTimeout(ok, 900));
    return call(path, body, key, false);
  }
  if (code === "unsupported_search") throw new UpstreamError("unsupported", r.status);
  if (r.status === 401 || r.status === 403) throw new UpstreamError("auth", r.status);
  if (r.status === 402) throw new UpstreamError("quota", r.status);
  if (r.status === 404) throw new UpstreamError("gone", r.status);
  if (r.status === 400 || r.status === 422) throw new UpstreamError("bad", r.status);
  throw new UpstreamError("busy", r.status);
}

function segment(v: unknown): Segment | null {
  const s = obj(v),
    f = str(s.departure_airport, 3),
    t = str(s.arrival_airport, 3),
    d = str(s.departure_time_local, 16),
    a = str(s.arrival_time_local, 16);
  if (!f || !t || !d || !a) return null;
  return {
    c: str(s.marketing_carrier_code, 3),
    cn: str(s.marketing_carrier_name),
    n: str(s.flight_number, 6),
    oc: str(s.operating_carrier_code, 3),
    on: str(s.operating_carrier_name),
    f,
    t,
    d,
    a,
    du: str(s.departure_time_utc, 25),
    au: str(s.arrival_time_utc, 25),
    m: num(s.duration_minutes) ?? 0,
    ac: str(s.aircraft, 40),
  };
}
function leg(v: unknown): Leg | null {
  const l = obj(v),
    s = arr(l.segments).map(segment);
  if (!s.length || s.some((x) => !x)) return null;
  return { m: num(l.duration_minutes), s: s as Segment[] };
}
function item(v: unknown): Item | null {
  const i = obj(v),
    id = str(i.ignav_id, 4000),
    p = yen(i.price),
    out = leg(i.outbound);
  if (!id || p === null || !out) return null;
  return {
    id,
    p,
    ok: obj(i.price).status === "verified",
    cabin: str(i.cabin_class, 20) ?? "economy",
    out,
    in: i.inbound ? leg(i.inbound) : null,
    bag: num(obj(i.bags).checked),
  };
}

const people = (q: { adults: number; children: number; cabin: string; stops: 0 | null }) => ({
  adults: q.adults,
  children: q.children,
  cabin_class: q.cabin,
  ...(q.stops === 0 ? { max_stops: 0 } : {}),
  market: MARKET,
});

export const ignav: Provider = {
  name: "ignav",
  async search(q: SearchQuery, key) {
    const b = { origin: q.from, destination: q.to, departure_date: q.date, ...people(q) };
    const r = q.ret ? await call("/fares/round-trip", { ...b, return_date: q.ret }, key) : await call("/fares/one-way", b, key);
    const items = arr(r.itineraries)
      .map(item)
      .filter((x): x is Item => !!x && (!q.ret || !!x.in))
      .sort((a, b) => a.p - b.p)
      .slice(0, MAX_ITEMS);
    return { src: "ignav", at: str(r.observed_at, 30), items };
  },
  async calendar(q: CalendarQuery, key) {
    const r = await call(
      "/fares/cheapest-dates",
      { origin: q.from, destination: q.to, departure_date_range: { start: q.start, end: q.end }, ...(q.stay !== null ? { stay_days: q.stay } : {}), ...people(q) },
      key,
    );
    const days: [string, number | null][] = [];
    for (const v of arr(r.dates)) {
      const d = str(obj(v).departure_date, 10);
      if (d) days.push([d, yen(obj(v).price)]);
    }
    return { src: "ignav", at: str(r.observed_at, 30), days };
  },
  async links(id, key) {
    const r = await call("/fares/booking-links", { ignav_id: id, allow_third_party: true }, key);
    const items: BookLink[] = [];
    for (const o of arr(r.booking_options)) {
      const legs = arr(obj(o).legs).filter((x): x is string => x === "outbound" || x === "inbound");
      for (const v of arr(obj(o).links)) {
        const l = obj(v),
          name = str(l.provider_name),
          url = str(l.url, 8000);
        if (!name || !url || !/^https:\/\/[^\s"'<>]+$/.test(url)) continue; // https 以外の飛び先は渡さない
        items.push({ name, air: l.provider_type === "airline", fare: str(l.fare_name), p: yen(l.price), exact: l.specificity === "exact_flight", legs, url });
      }
    }
    return { src: "ignav", p: yen(obj(r.itinerary).price), items: items.slice(0, 60) };
  },
};
