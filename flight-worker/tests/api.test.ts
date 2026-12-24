import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle, jstDay, netOf, type Env } from "../src/app";
import { ignav } from "../src/ignav";
import { UpstreamError, type Provider } from "../src/types";

const NOW = Date.UTC(2026, 11, 25, 3, 0); // 2026-12-25 12:00 JST
const PROD = "https://ysnagaeiku-byte.github.io";
const E = (o: Partial<Env> = {}): Env => ({ ...(env as unknown as Env), ...o });
const post = (route: string, body: unknown, o: { origin?: string | null; ip?: string } = {}) => {
  const h: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "203.0.113.5" };
  if (o.origin !== null) h.Origin = o.origin ?? PROD;
  return new Request("https://flight.test/api/v1/flights/" + route, { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) });
};
const Q = { from: "HND", to: "CTS", date: "2027-01-23" };
function fake(over: Partial<Provider> = {}) {
  const calls: unknown[] = [];
  const p: Provider = {
    name: "fake",
    search: async (q) => (calls.push(q), { src: "fake", at: null, items: [] }),
    calendar: async (q) => (calls.push(q), { src: "fake", at: null, days: [] }),
    links: async (id) => (calls.push(id), { src: "fake", p: null, items: [] }),
    ...over,
  };
  return { calls, p };
}
const used = async () => (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = 'all'").bind(jstDay(NOW)).first<{ n: number }>())?.n ?? 0;

beforeEach(async () => {
  await env.DB.batch(["usage", "cache", "salt"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});
afterEach(() => vi.unstubAllGlobals());

describe("呼び出せる相手", () => {
  it("Origin が無い・違うときは 403（運賃APIは呼ばない）", async () => {
    const f = fake();
    expect((await handle(post("search", Q, { origin: null }), E(), NOW, f.p)).status).toBe(403);
    expect((await handle(post("search", Q, { origin: "https://evil.example" }), E(), NOW, f.p)).status).toBe(403);
    expect(f.calls.length).toBe(0);
  });
  it("プリフライトは 204", async () => {
    const r = await handle(new Request("https://flight.test/api/v1/flights/search", { method: "OPTIONS", headers: { Origin: PROD } }), E(), NOW);
    expect(r.status).toBe(204);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(PROD);
  });
  it("GET は 405、知らない道は 404、キー未登録は 503", async () => {
    expect((await handle(new Request("https://flight.test/api/v1/flights/search", { headers: { Origin: PROD } }), E(), NOW)).status).toBe(405);
    expect((await handle(post("other", Q), E(), NOW)).status).toBe(404);
    const r = await handle(post("search", Q), E({ IGNAV_API_KEY: undefined }), NOW);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "not_configured" });
  });
  it("limits は上限と自分の今日の回数を返す（運賃APIは呼ばない・許可した Origin だけ）", async () => {
    const get = (o: string | null) => new Request("https://flight.test/api/v1/flights/limits", { headers: o ? { Origin: o, "CF-Connecting-IP": "203.0.113.9" } : {} });
    const e = E({ DAILY_PER_IP: "100", DAILY_TOTAL: "500", MONTHLY_TOTAL: "1000" }), f = fake();
    const r = await handle(get(PROD), e, NOW, f.p);
    expect(r.status).toBe(200);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(PROD);
    expect(await r.json()).toEqual({ perIp: 100, total: 500, month: 1000, used: 0 });
    expect((await handle(get(null), e, NOW, f.p)).status).toBe(403);
    expect((await handle(post("limits", {}), e, NOW, f.p)).status).toBe(405);
    expect(f.calls.length).toBe(0);
    expect(await used()).toBe(0);
  });
  it("health はキーの有無だけを返す", async () => {
    const r = await handle(new Request("https://flight.test/health"), E(), NOW);
    expect(await r.json()).toEqual({ ok: true, ready: true });
  });
});

describe("入力の確かめ", () => {
  const bad: [string, string, unknown, string][] = [
    ["空港コードの形", "search", { ...Q, from: "hnd" }, "from"],
    ["同じ空港", "search", { ...Q, to: "HND" }, "same"],
    ["ない日付", "search", { ...Q, date: "2027-02-30" }, "date"],
    ["過去の日付", "search", { ...Q, date: "2026-12-20" }, "date_range"],
    ["先すぎる日付", "search", { ...Q, date: "2027-12-31" }, "date_range"],
    ["帰りが行きより前", "search", { ...Q, ret: "2027-01-22" }, "ret"],
    ["人数が多すぎる", "search", { ...Q, adults: 6, children: 4 }, "people"],
    ["人数が小数", "search", { ...Q, adults: 1.5 }, "adults"],
    ["座席の種類", "search", { ...Q, cabin: "sofa" }, "cabin"],
    ["JSON でない", "search", "{", "json"],
    ["31日を超える範囲", "calendar", { from: "HND", to: "CTS", start: "2027-01-01", end: "2027-02-01" }, "range"],
    ["予約先の番号なし", "links", {}, "id"],
    ["予約先の番号に空白", "links", { id: "aaaa bbbb cccc" }, "id"],
  ];
  for (const [name, route, body, field] of bad)
    it(name + " は 400", async () => {
      const f = fake(),
        r = await handle(post(route, body), E(), NOW, f.p);
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "bad_request", field });
      expect(f.calls.length).toBe(0);
      expect(await used()).toBe(0);
    });
});

describe("回数の上限と使い回し", () => {
  it("同じ条件は1回だけ問い合わせ、回数も1回", async () => {
    const f = fake();
    for (let i = 0; i < 3; i++) expect((await handle(post("search", Q), E(), NOW + i * 1000, f.p)).status).toBe(200);
    expect(f.calls.length).toBe(1);
    expect(await used()).toBe(1);
    await handle(post("search", Q), E(), NOW + 11 * 60_000, f.p);
    expect(f.calls.length).toBe(2); // 10分を過ぎたら取り直す
  });
  it("接続元ごとの上限。ほかの接続元は使える", async () => {
    const f = fake(),
      e = E({ DAILY_PER_IP: "2" });
    const days = ["2027-01-23", "2027-01-24", "2027-01-25"];
    const st = [];
    for (const date of days) st.push((await handle(post("search", { ...Q, date }), e, NOW, f.p)).status);
    expect(st).toEqual([200, 200, 429]);
    expect((await handle(post("search", { ...Q, date: days[2] }, { ip: "198.51.100.9" }), e, NOW, f.p)).status).toBe(200);
    expect(await used()).toBe(3);
  });
  it("全体の1日・1か月の上限", async () => {
    const f = fake();
    const r1 = await handle(post("search", Q), E({ DAILY_TOTAL: "0" }), NOW, f.p);
    expect(await r1.json()).toEqual({ error: "daily_total" });
    await env.DB.prepare("INSERT INTO usage (day, subject, n) VALUES ('2026-12-02', 'all', 10), ('2026-11-30', 'all', 500)").run();
    expect((await handle(post("search", Q), E({ MONTHLY_TOTAL: "11" }), NOW, f.p)).status).toBe(200);
    const r2 = await handle(post("search", { ...Q, date: "2027-01-24" }), E({ MONTHLY_TOTAL: "11" }), NOW, f.p);
    expect(await r2.json()).toEqual({ error: "monthly_total" });
    expect(f.calls.length).toBe(1);
  });
  it("失敗した問い合わせは数えず、使い回しもしない", async () => {
    const f = fake({
      search: async () => {
        throw new UpstreamError("busy", 424);
      },
    });
    const r = await handle(post("search", Q), E(), NOW, f.p);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "upstream_busy" });
    expect(await used()).toBe(0);
    expect(await env.DB.prepare("SELECT COUNT(*) AS c FROM cache").first("c")).toBe(0);
  });
  it("接続元そのものは残さない。IPv6 は /64 でまとめる", async () => {
    await handle(post("search", Q, { ip: "203.0.113.77" }), E(), NOW, fake().p);
    const rows = await env.DB.prepare("SELECT subject FROM usage").all<{ subject: string }>();
    expect(JSON.stringify(rows.results)).not.toContain("203.0.113");
    expect(netOf("2001:db8:1:2:aaaa::1")).toBe(netOf("2001:db8:1:2:bbbb:cccc:dddd:eeee"));
    expect(netOf("2001:db8:1:2::1")).not.toBe(netOf("2001:db8:1:3::1"));
    expect(netOf("2001:db8::1")).toBe("2001:db8:0:0");
  });
});

// ---------- Ignav の形から、画面に返す形への直し ----------

const seg = (o = {}) => ({
  marketing_carrier_code: "BC", marketing_carrier_name: "Skymark Airlines", flight_number: "703", operating_carrier_code: "BC", operating_carrier_name: "Skymark Airlines",
  departure_airport: "HND", departure_time_local: "2027-01-23T07:25:00", departure_timezone: "Asia/Tokyo", departure_time_utc: "2027-01-22T22:25:00Z",
  arrival_airport: "CTS", arrival_time_local: "2027-01-23T09:00:00", arrival_timezone: "Asia/Tokyo", arrival_time_utc: "2027-01-23T00:00:00Z", duration_minutes: 95, aircraft: "Boeing 737", ...o,
});
const itin = (amount: number, o = {}) => ({
  price: { amount, currency: "JPY", status: "verified" }, outbound: { carrier: "Skymark Airlines", duration_minutes: 95, segments: [seg()] },
  cabin_class: "economy", has_mixed_carriers: false, ignav_id: "id-" + amount + "-xxxx", bags: { checked: 1 }, ...o,
});
function stub(...res: [number, unknown][]) {
  const seen: { url: string; key: string | null; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    seen.push({ url, key: new Headers(init.headers).get("X-Api-Key"), body: JSON.parse(String(init.body)) });
    const [status, body] = res[Math.min(seen.length - 1, res.length - 1)];
    return new Response(JSON.stringify(body), { status });
  });
  return seen;
}

describe("Ignav", () => {
  it("片道：日本向けで問い合わせ、安い順。円でない・0円・欠けた便は出さない", async () => {
    const seen = stub([200, { observed_at: "2026-12-25T03:00:00Z", itineraries: [itin(14640), itin(9910), itin(0), itin(80, { price: { amount: 80, currency: "USD", status: "verified" } }), itin(5000, { outbound: { segments: [] } })] }]);
    const r = await handle(post("search", { ...Q, direct: true, adults: 2 }), E(), NOW);
    const j = (await r.json()) as { items: { p: number; out: { s: unknown[] }; bag: number }[]; at: string };
    expect(seen[0].url).toBe("https://ignav.com/api/fares/one-way");
    expect(seen[0].key).toBe("test-not-a-real-key");
    expect(seen[0].body).toMatchObject({ origin: "HND", destination: "CTS", departure_date: "2027-01-23", adults: 2, max_stops: 0, market: "JP" });
    expect(j.items.map((x) => x.p)).toEqual([9910, 14640]);
    expect(j.items[0].out.s[0]).toMatchObject({ c: "BC", n: "703", f: "HND", t: "CTS", d: "2027-01-23T07:25", a: "2027-01-23T09:00", m: 95 });
    expect(j.at).toBe("2026-12-25T03:00:00Z");
    expect(JSON.stringify(j)).not.toContain("test-not-a-real-key");
  });
  it("往復：帰りの便がそろったものだけ", async () => {
    const seen = stub([200, { observed_at: null, itineraries: [itin(20000), itin(21000, { inbound: { duration_minutes: 100, segments: [seg({ flight_number: "704" })] } })] }]);
    const j = (await (await handle(post("search", { ...Q, ret: "2027-01-25" }), E(), NOW)).json()) as { items: { p: number; in: { s: { n: string }[] } }[] };
    expect(seen[0].url).toContain("/fares/round-trip");
    expect(seen[0].body.return_date).toBe("2027-01-25");
    expect(j.items.length).toBe(1);
    expect(j.items[0].in.s[0].n).toBe("704");
  });
  it("カレンダー：運賃のない日は null", async () => {
    const seen = stub([200, { observed_at: null, dates: [{ departure_date: "2027-01-01", price: { amount: 12000, currency: "JPY", status: "unverified" }, status: "priced" }, { departure_date: "2027-01-02", price: null, status: "no_price" }] }]);
    const r = await handle(post("calendar", { from: "HND", to: "CTS", start: "2027-01-01", end: "2027-01-31", stay: 2 }), E(), NOW);
    expect(((await r.json()) as { days: unknown }).days).toEqual([["2027-01-01", 12000], ["2027-01-02", null]]);
    expect(seen[0].body).toMatchObject({ departure_date_range: { start: "2027-01-01", end: "2027-01-31" }, stay_days: 2 });
  });
  it("予約先：https だけを渡す", async () => {
    stub([200, { itinerary: { price: { amount: 9910, currency: "JPY", status: "verified" } }, booking_options: [{ legs: ["outbound"], links: [
      { provider_name: "Skymark", provider_type: "airline", specificity: "exact_flight", price: { amount: 9910, currency: "JPY", status: "verified" }, url: "https://www.skymark.example/a?b=1" },
      { provider_name: "わるいもの", provider_type: "third_party", url: "javascript:alert(1)" },
      { provider_name: "http", provider_type: "third_party", url: "http://x.example/" }] }] }]);
    const j = (await (await handle(post("links", { id: "id-9910-xxxx" }), E(), NOW)).json()) as { items: unknown[] };
    expect(j.items).toEqual([{ name: "Skymark", air: true, fare: null, p: 9910, exact: true, legs: ["outbound"], url: "https://www.skymark.example/a?b=1" }]);
  });
  it("一時的な失敗は1回だけやり直す。対応外の日付・キーの誤り・期限切れは分けて返す", async () => {
    const ok = { observed_at: null, itineraries: [] };
    let seen = stub([424, { error: { code: "unable_to_complete_request" } }], [200, ok]);
    expect((await handle(post("search", Q), E(), NOW)).status).toBe(200);
    expect(seen.length).toBe(2);
    seen = stub([424, { error: { code: "unsupported_search" } }]);
    expect(await (await handle(post("search", { ...Q, date: "2027-01-24" }), E(), NOW)).json()).toEqual({ error: "unsupported" });
    expect(seen.length).toBe(1);
    stub([401, { error: { code: "invalid_api_key" } }]);
    expect(await (await handle(post("search", { ...Q, date: "2027-01-24" }), E(), NOW)).json()).toEqual({ error: "upstream_auth" });
    stub([404, {}]);
    expect((await handle(post("links", { id: "old-old-old" }), E(), NOW)).status).toBe(410);
    expect(ignav.name).toBe("ignav");
  });
});
