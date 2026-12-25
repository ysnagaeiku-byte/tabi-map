import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle, jstDay, netOf, type Env } from "../src/app";
import { buildUrl as nvUrl, navitime, parse } from "../src/navitime";
import { pickProvider, PROVIDERS } from "../src/providers";
import { judge } from "../src/status";
import { _resetFeeds, buildUrl as tlUrl, busType, clock, shorten, tidy, transitLs8h } from "../src/transit-ls8h";
import { thin, UpstreamError, type Item, type Provider, type RouteQuery } from "../src/types";

const NOW = Date.UTC(2026, 11, 25, 3, 0); // 2026-12-25 12:00 JST
const PROD = "https://ysnagaeiku-byte.github.io";
const E = (o: Partial<Env> = {}): Env => ({ ...(env as unknown as Env), ...o });
const H = (ip = "203.0.113.5", origin: string | null = PROD) => ({ "Content-Type": "application/json", "CF-Connecting-IP": ip, ...(origin ? { Origin: origin } : {}) });
const post = (body: unknown, ip?: string, origin?: string | null) => new Request("https://t.test/api/v1/transit/search", { method: "POST", headers: H(ip, origin), body: typeof body === "string" ? body : JSON.stringify(body) });
const get = (path: string, ip?: string, origin?: string | null) => new Request("https://t.test/api/v1/transit/" + path, { headers: H(ip, origin) });
const TOKYO = { lat: 35.6812, lng: 139.7671, name: "東京" },
  OSAKA = { lat: 34.7335, lng: 135.5002, name: "新大阪" };
const Q = { kind: "train", from: TOKYO, to: OSAKA, at: "2027-01-16T09:00" };
const RQ: RouteQuery = { kind: "train", from: TOKYO, to: OSAKA, at: "2027-01-16T09:00", by: "dep", avoid: [], direct: false };

function fake(name: string, kinds: ("train" | "bus")[], over: Partial<Provider> = {}) {
  const calls: unknown[] = [];
  const p: Provider = { name, kinds, secret: null, cache: 0, search: async (q) => (calls.push(q), { src: name, real: true, official: true, credit: [], items: [] }), ...over };
  return { calls, p };
}
const used = async (pool: string) => (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = ?2").bind(jstDay(NOW), pool + ":all").first<{ n: number }>())?.n ?? 0;
const cached = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM cache").first<{ n: number }>())!.n;

beforeEach(async () => {
  _resetFeeds();
  await env.DB.batch(["usage", "cache", "salt"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});
afterEach(() => vi.unstubAllGlobals());

describe("呼び出せる相手と入口", () => {
  it("Origin が無い・違うときは 403、プリフライトは 204", async () => {
    const f = fake("a", ["train", "bus"]);
    expect((await handle(post(Q, undefined, null), E(), NOW, [f.p])).status).toBe(403);
    expect((await handle(post(Q, undefined, "https://evil.example"), E(), NOW, [f.p])).status).toBe(403);
    expect(f.calls.length).toBe(0);
    const r = await handle(new Request("https://t.test/api/v1/transit/search", { method: "OPTIONS", headers: { Origin: PROD } }), E(), NOW);
    expect(r.status).toBe(204);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(PROD);
  });
  it("知らない道は 404、違うメソッドは 405", async () => {
    expect((await handle(get("other"), E(), NOW)).status).toBe(404);
    expect((await handle(get("search"), E(), NOW)).status).toBe(405);
  });
  it("health は、キーの有無で列車だけ準備中になる", async () => {
    const h = new Request("https://t.test/health");
    expect(await (await handle(h, E(), NOW)).json()).toEqual({ ok: true, train: true, bus: true, metro: false });
    expect(await (await handle(h, E({ RAPIDAPI_KEY: undefined }), NOW)).json()).toEqual({ ok: true, train: false, bus: true, metro: false });
  });
  it("キーが無い列車の検索は 503（回数には数えない）", async () => {
    const r = await handle(post(Q), E({ RAPIDAPI_KEY: undefined }), NOW);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "not_configured" });
    expect(await used("train")).toBe(0);
  });
});

describe("入力の確かめ", () => {
  const bad: [string, unknown, string][] = [
    ["種類", { ...Q, kind: "ship" }, "kind"],
    ["国外", { ...Q, to: { lat: 48.85, lng: 2.35, name: "パリ" } }, "to"],
    ["数字でない", { ...Q, from: { lat: "35", lng: 139, name: "x" } }, "from"],
    ["同じ所", { ...Q, to: TOKYO }, "same"],
    ["日時の形", { ...Q, at: "2027-02-30T09:00" }, "at"],
    ["先すぎる", { ...Q, at: "2027-12-01T09:00" }, "at_range"],
    ["過ぎた日", { ...Q, at: "2026-12-20T09:00" }, "at_range"],
    ["向き", { ...Q, by: "x" }, "by"],
    ["使わない列車", { ...Q, avoid: ["ghost"] }, "avoid"],
    ["列車に、バスの種類", { ...Q, kind: "train", avoid: ["highway"] }, "avoid"],
    ["バスを全部外す", { ...Q, kind: "bus", avoid: ["route", "highway", "night", "airport"] }, "avoid"],
    ["JSONでない", "{", "json"],
  ];
  it.each(bad)("%s は 400", async (_n, b, field) => {
    const f = fake("a", ["train", "bus"]);
    const r = await handle(post(b), E(), NOW, [f.p]);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "bad_request", field });
    expect(f.calls.length).toBe(0);
  });
  it("名前の改行・記号は落とす", async () => {
    const f = fake("a", ["train", "bus"]);
    await handle(post({ ...Q, from: { ...TOKYO, name: "東\n京<b>" } }), E(), NOW, [f.p]);
    expect((f.calls[0] as RouteQuery).from.name).toBe("東 京 b");
  });
});

describe("提供元の差し替え", () => {
  it("設定の名前で選ぶ。対応していない名前なら、既定に戻る", () => {
    expect(pickProvider("train", "navitime").name).toBe("navitime");
    expect(pickProvider("train", "transit-ls8h").name).toBe("transit-ls8h");
    expect(pickProvider("bus", "navitime").name).toBe("transit-ls8h"); // NAVITIME の市場版はバスに対応していない
    expect(pickProvider("bus", undefined).name).toBe("transit-ls8h");
    expect(new Set(PROVIDERS.map((p) => p.name)).size).toBe(PROVIDERS.length);
  });
  it("wrangler.jsonc の値を替えるだけで切り替わる", async () => {
    const a = fake("a", ["train"]),
      b = fake("b", ["train", "bus"]);
    await handle(post(Q), E({ TRAIN_PROVIDER: "a", BUS_PROVIDER: "b" }), NOW, [a.p, b.p]);
    await handle(post({ ...Q, kind: "bus" }), E({ TRAIN_PROVIDER: "a", BUS_PROVIDER: "b" }), NOW, [a.p, b.p]);
    await handle(post(Q), E({ TRAIN_PROVIDER: "b", BUS_PROVIDER: "b" }), NOW, [a.p, b.p]);
    expect([a.calls.length, b.calls.length]).toEqual([1, 2]);
  });
});

describe("使い回しと回数", () => {
  it("保存しない提供元（cache: 0）は、毎回問い合わせて何も残さない", async () => {
    const f = fake("a", ["train"]);
    for (let i = 0; i < 2; i++) expect((await handle(post(Q), E(), NOW, [f.p])).status).toBe(200);
    expect(f.calls.length).toBe(2);
    expect(await cached()).toBe(0);
    expect(await used("train")).toBe(2);
  });
  it("使い回せる提供元は、同じ条件なら1回だけ（期限が過ぎたら取り直す）", async () => {
    const f = fake("b", ["bus"], { cache: 900 }),
      b = { ...Q, kind: "bus" };
    await handle(post(b), E(), NOW, [f.p]);
    await handle(post(b, "198.51.100.7"), E(), NOW, [f.p]);
    expect(f.calls.length).toBe(1);
    expect(await used("bus")).toBe(1);
    await handle(post(b), E(), NOW + 901_000, [f.p]);
    expect(f.calls.length).toBe(2);
  });
  it("NAVITIME は使い回さない設定になっている（規約）", () => expect(navitime.cache).toBe(0));
  it("上限：接続元ごと・1日・1か月。列車とバスは別々", async () => {
    const f = fake("a", ["train", "bus"]),
      go = async (o: Partial<Env>, ip: string, kind = "train") => (await handle(post({ ...Q, kind }, ip), E(o), NOW, [f.p])).json() as Promise<{ error?: string }>;
    await go({ TRAIN_PER_IP: "1" }, "203.0.113.1");
    expect((await go({ TRAIN_PER_IP: "1" }, "203.0.113.1")).error).toBe("daily_limit");
    expect((await go({ TRAIN_PER_IP: "1", BUS_PER_IP: "1" }, "203.0.113.1", "bus")).error).toBeUndefined();
    expect((await go({ TRAIN_TOTAL: "1" }, "203.0.113.2")).error).toBe("daily_total");
    expect((await go({ TRAIN_MONTH: "1" }, "203.0.113.3")).error).toBe("monthly_total");
    expect(await used("train")).toBe(1); // 断った分は戻す
  });
  it("失敗：届かない・断られたときは回数を戻し、混雑は残す", async () => {
    const err = (c: "unreachable" | "busy" | "auth" | "quota") => fake("a", ["train"], { search: async () => { throw new UpstreamError(c, 1); } }).p; // prettier-ignore
    const r = await handle(post(Q), E(), NOW, [err("unreachable")]);
    expect([r.status, await r.json(), await used("train")]).toEqual([503, { error: "upstream_unreachable" }, 0]);
    await handle(post(Q), E(), NOW, [err("busy")]);
    expect(await used("train")).toBe(1);
    expect(await (await handle(post(Q), E(), NOW, [err("quota")])).json()).toEqual({ error: "upstream_quota" });
  });
  it("limits は列車・バスの上限と今日の回数を返す", async () => {
    const f = fake("a", ["train", "bus"]);
    await handle(post(Q), E(), NOW, [f.p]);
    const j = (await (await handle(get("limits"), E(), NOW)).json()) as any;
    expect(j.train).toEqual({ src: "navitime", ready: true, perIp: 30, total: 100, month: 480, used: 1 });
    expect(j.bus).toEqual({ src: "transit-ls8h", ready: true, perIp: 100, total: 1000, month: 15000, used: 0 });
  });
  it("IPv6 は上半分でまとめる", () => {
    expect(netOf("2001:db8:1:2:aaaa::1")).toBe(netOf("2001:db8:1:2::9"));
    expect(netOf("203.0.113.5")).toBe("203.0.113.5");
  });
});

// ---------- NAVITIME ----------
const pt = (name: string, lat: number, lon: number, extra = {}) => ({ type: "point", name, node_id: "0", node_types: ["station"], coord: { lat, lon }, ...extra });
const NV = {
  items: [
    {
      summary: { no: "1", move: { type: "move", transit_count: 1, walk_distance: 300, fare: { unit_0: 8910, unit_48: 8910 }, reference_fare: { lowest_total_ticket: 13870, lowest_total_ic: 13870 }, from_time: "2027-01-16T09:02:00+09:00", to_time: "2027-01-16T11:50:00+09:00", time: 168, distance: 556400, move_type: ["superexpress_train", "walk"] } },
      sections: [
        { type: "point", name: "start", coord: { lat: 35.6812, lon: 139.7671 } },
        { type: "move", move: "walk", line_name: "徒歩", from_time: "2027-01-16T09:02:00+09:00", to_time: "2027-01-16T09:06:00+09:00", time: 4, distance: 300 },
        pt("東京", 35.681, 139.767, { gateway: "八重洲中央口", numbering: { departure: [{ symbol: "JT", number: "01" }] } }),
        {
          type: "move",
          move: "superexpress_train",
          line_name: "新幹線のぞみ",
          from_time: "2027-01-16T09:15:00+09:00",
          to_time: "2027-01-16T11:42:00+09:00",
          time: 147,
          distance: 552600,
          transport: { name: "東海道新幹線", self_name: "新幹線のぞみ", color: "#0072BC", type: "のぞみ", company: { name: "JR東海" }, destination: { name: "新大阪" }, fare: { unit_0: 8910 }, fare_break: { unit_0: false }, fare_detail: [{ id: "0", fare: 8910 }, { id: "1", fare: 4960, default_extra_fare: true }, { id: "2", fare: 5810 }], calling_at: [{ name: "品川" }, { name: "新横浜" }, { name: "名古屋" }, { name: "京都" }] },
        },
        pt("新大阪", 34.7335, 135.5002),
        { type: "move", move: "local_train", line_name: "JR京都線", from_time: "2027-01-16T11:46:00+09:00", to_time: "2027-01-16T11:50:00+09:00", time: 4, distance: 3800, next_transit: false, transport: { name: "JR京都線", color: "#0072BA", type: "普通", company: { name: "JR西日本" }, links: [{ destination: { name: "姫路" } }], fare: { unit_0: 8910 }, fare_break: { unit_0: true }, fare_detail: [] } },
        { type: "point", name: "goal", coord: { lat: 34.7025, lon: 135.4959 } },
      ],
      shapes: {
        type: "FeatureCollection",
        features: [
          { type: "Feature", geometry: { type: "LineString", coordinates: [[139.7671, 35.6812], [139.767, 35.681]] }, properties: { ways: "walk" } },
          { type: "Feature", geometry: { type: "LineString", coordinates: [[139.767, 35.681], [137.0, 35.1]] }, properties: { ways: "transport" } },
          { type: "Feature", geometry: { type: "LineString", coordinates: [[137.0, 35.1], [135.5002, 34.7335]] }, properties: { ways: "transport" } },
          { type: "Feature", geometry: { type: "LineString", coordinates: [[135.5002, 34.7335], [135.4959, 34.7025]] }, properties: { ways: "transport" } },
        ],
      },
    },
  ],
  unit: {},
}; // prettier-ignore

describe("列車（NAVITIME）", () => {
  it("問い合わせの形：出発・到着、使わない列車、乗り換えなし", () => {
    const u = new URL(nvUrl({ ...RQ, by: "arr", avoid: ["air", "ltd", "shinkansen"], direct: true })),
      p = u.searchParams;
    expect(u.pathname).toBe("/route_transit");
    expect(p.get("start")).toBe("35.681200,139.767100");
    expect(p.get("goal_time")).toBe("2027-01-16T09:00:00");
    expect(p.has("start_time")).toBe(false);
    expect(p.get("unuse")!.split(".")).toEqual(["domestic_flight", "ultraexpress_train", "sleeper_ultraexpress", "semiexpress_train", "superexpress_train"]);
    expect(p.get("order")).toBe("transit");
    expect(new URL(nvUrl(RQ)).searchParams.has("unuse")).toBe(false);
  });
  it("経路・運賃・特急料金・停車駅・線を、共通の形に直す", () => {
    const r = parse(NV, RQ),
      i = r.items[0];
    expect([r.real, r.official]).toEqual([false, true]);
    expect([i.d, i.a, i.m, i.x, i.w]).toEqual(["2027-01-16T09:02", "2027-01-16T11:50", 168, 1, 4]);
    expect([i.fare, i.ic, i.ex, i.sum]).toEqual([8910, null, 4960, 13870]);
    expect(i.legs.map((l) => l.k)).toEqual(["walk", "shinkansen", "local"]);
    expect([i.legs[0].f.n, i.legs[2].t.n]).toEqual(["東京", "新大阪"]); // start・goal は、選んだ名前に置き換える
    expect(i.legs[1]).toMatchObject({ n: "新幹線のぞみ", co: "JR東海", c: "#0072bc", to: "新大阪", fare: null, ex: 4960, km: 552.6, st: ["品川", "新横浜", "名古屋", "京都"], f: { n: "東京", no: "JT01", pf: "八重洲中央口" } });
    expect(i.legs[2]).toMatchObject({ ty: "普通", to: "姫路", fare: 8910, ex: null });
    expect(i.legs.map((l) => l.line.length)).toEqual([2, 3, 2]); // 歩かない乗り換えでも、駅で線が分かれる（つなぎ目の重なった点は間引く）
    expect(i.legs[2].line[0]).toEqual([34.7335, 135.5002]);
  });
  it("足りない項目があっても落ちない", () => {
    expect(parse({}, RQ).items).toEqual([]);
    expect(parse({ items: [{}, { summary: {} }, null] }, RQ).items).toEqual([]);
    const s = structuredClone(NV) as any;
    delete s.items[0].shapes;
    delete s.items[0].summary.move.fare;
    delete s.items[0].summary.move.reference_fare;
    s.items[0].sections[3].transport = {};
    const i = parse(s, RQ).items[0];
    expect([i.fare, i.sum, i.legs[1].n, i.legs[1].line.length]).toEqual([null, null, "新幹線のぞみ", 0]);
  });
  it("キーはヘッダーだけに入れ、返ってきた断りの理由を分ける", async () => {
    const seen: any[] = [];
    const reply = (status: number, body: unknown) => vi.stubGlobal("fetch", async (u: string, o: any) => (seen.push([u, o.headers]), new Response(JSON.stringify(body), { status }))); // prettier-ignore
    reply(200, NV);
    expect((await navitime.search(RQ, "k-test")).items.length).toBe(1);
    expect(seen[0][0]).not.toContain("k-test");
    expect(seen[0][1]["X-RapidAPI-Key"]).toBe("k-test");
    reply(500, { message: "The specified route is not found." });
    expect((await navitime.search(RQ, "k")).items).toEqual([]);
    for (const [st, msg, code] of [[429, "You have exceeded the MONTHLY quota", "quota"], [429, "Too many requests", "busy"], [401, "Invalid API key", "auth"], [403, "You are not subscribed to this API.", "auth"], [400, "parameter error", "bad"], [503, "", "busy"]] as const) {
      reply(st, { message: msg });
      await expect(navitime.search(RQ, "k")).rejects.toMatchObject({ code });
    } // prettier-ignore
  });
});

// ---------- Transit API ----------
const TL = {
  date: "20270116",
  coverage: { feeds: [{ feedId: "odpt-tokyu", name: "東急バス" }], notices: [] },
  osm: { status: "network", attribution: "© OpenStreetMap contributors" },
  options: [
    {
      journey: {
        departureSecs: 84600, arrivalSecs: 90000, durationSecs: 5400, transferCount: 0,
        legs: [
          { kind: "walk", from: { id: "o", name: "地点" }, to: { id: "s1", name: "渋谷駅" }, departureSecs: 84600, arrivalSecs: 84900 },
          { kind: "transit", routeName: "高速", mode: "bus", color: "f15a22", headsign: "河口湖駅行", tripId: "t1", feedIds: ["odpt-tokyu"], from: { id: "s1", name: "渋谷駅", platformCode: "3" }, to: { id: "s2", name: "河口湖駅" }, departureSecs: 85200, arrivalSecs: 90000, headwayBased: false },
        ],
      },
      map: { points: [{ id: "s1", name: "渋谷駅", lat: 35.658, lon: 139.701 }, { id: "s2", name: "河口湖駅", lat: 35.498, lon: 138.769 }], segments: [{ kind: "walk", fromPointId: "o", toPointId: "s1", polyline: [{ lat: 35.657, lon: 139.7 }, { lat: 35.658, lon: 139.701 }] }, { kind: "transit", fromPointId: "s1", toPointId: "s2", polyline: [{ lat: 35.658, lon: 139.701 }, { lat: 35.498, lon: 138.769 }] }] },
    },
    { journey: { departureSecs: 1, arrivalSecs: 9, legs: [{ kind: "walk", from: {}, to: {}, departureSecs: 1, arrivalSecs: 9 }] } },
  ],
}; // prettier-ignore
const BQ: RouteQuery = { ...RQ, kind: "bus", to: { lat: 35.4983, lng: 138.7689, name: "河口湖" }, at: "2027-01-16T23:30" };

describe("バス（Transit API）", () => {
  const stub = () => vi.stubGlobal("fetch", async (u: string) => new Response(JSON.stringify(u.includes("/feeds") ? { feeds: [{ feedId: "odpt-tokyu", name: "x", license: "CC BY 4.0", attribution: "東急バス株式会社" }] } : u.includes("suggest") ? { places: [{ name: "河口湖駅", kind: "stop", lat: 35.498, lon: 138.769, feedName: "富士急バス" }, { name: "壊れた行" }] } : TL))); // prettier-ignore
  it("バスだけでさがす。列車に使うときはバスを外す", () => {
    const p = new URL(tlUrl(BQ)).searchParams;
    expect([p.get("allowModes"), p.get("avoidModes"), p.get("date"), p.get("time"), p.get("type"), p.get("maxTransfers")]).toEqual(["bus", null, "20270116", "23:30", "departure", "2"]);
    expect(new URL(tlUrl({ ...BQ, by: "arr" })).searchParams.get("type")).toBe("arrival");
    expect(new URL(tlUrl({ ...RQ, avoid: ["air"] })).searchParams.get("avoidModes")).toBe("bus,ferry,air");
  });
  it("24時を過ぎる便は翌日。歩くだけの経路は出さない。出典と非公式の印を付ける", async () => {
    stub();
    const r = await transitLs8h.search(BQ, "");
    expect([r.real, r.official, r.items.length]).toEqual([true, false, 1]);
    const i = r.items[0];
    expect([i.d, i.a, i.m, i.x, i.w, i.sum]).toEqual(["2027-01-16T23:30", "2027-01-17T01:00", 90, 0, 5, null]);
    expect(i.legs[0].f.n).toBe("東京");
    expect(i.legs[1]).toMatchObject({ k: "bus", n: "高速", c: "#f15a22", to: "河口湖駅行", f: { n: "渋谷駅", pf: "3", lat: 35.658 }, t: { n: "河口湖駅" } });
    expect(i.legs[1].line.length).toBe(2);
    expect(r.credit.map((c) => c.t)).toEqual(["Transit API（非公式）", "東急バス株式会社・CC BY 4.0", "© OpenStreetMap contributors"]);
  });
  it("同じ長距離バスに乗る候補は、乗り換えが少なく遅く出るものだけ残す", () => {
    const leg = (n: string, d: string, m: number) => ({ k: "bus", n, d, m, f: { n: "A" }, t: { n: "B" } }) as any;
    const it = (id: string, d: string, x: number, legs: any[]) => ({ id, d, a: "2027-01-16T13:10", m: 1, x, w: 0, legs }) as Item;
    const L = leg("高速", "2027-01-16T10:30", 160);
    expect(tidy([it("1", "08:49", 2, [leg("渋66", "x", 48), L]), it("2", "09:10", 1, [leg("渋66", "y", 48), L]), it("3", "09:20", 1, [leg("宿91", "z", 20), L]), it("4", "09:00", 0, [leg("高速", "2027-01-16T10:00", 160)])]).map((i) => i.id).sort()).toEqual(["3", "4"]);
  });
  it("遠回りを直す：近くの乗り場へは歩く。一度離れて同じ乗り場に戻る候補も直す", () => {
    const S = (n: string, lat: number, lng: number) => ({ n, lat, lng, no: null, pf: null });
    const leg = (k: string, f: any, t: any, d: string, a: string, m: number) => ({ k, n: k, f, t, d: "2027-01-16T" + d, a: "2027-01-16T" + a, m }) as any;
    const kita = S("札幌駅北口", 43.0703, 141.351),
      eki = S("札幌駅", 43.0667, 141.3527),
      far = S("北大病院前", 43.0745, 141.3425),
      joz = S("定山渓神社前", 42.9652, 141.1667),
      end = S("定山渓", 42.9631, 141.165);
    const q = { ...BQ, from: { lat: 43.0686, lng: 141.3509, name: "札幌" }, to: { lat: 42.9631, lng: 141.165, name: "定山渓温泉" } };
    const i = { id: "1", d: "2027-01-16T10:13", a: "2027-01-16T11:52", m: 99, x: 2, w: 2, fare: 2180, ic: null, ex: null, sum: 2180, legs: [leg("bus", kita, far, "10:13", "10:17", 4), leg("bus", far, eki, "10:26", "10:34", 8), leg("bus", eki, joz, "10:45", "11:40", 55), leg("bus", joz, end, "11:50", "11:52", 2)] } as Item;
    const r = shorten(i, q);
    expect([r.legs.map((l) => l.k + ":" + l.f.n + ">" + l.t.n), r.x, r.sum]).toEqual([["walk:札幌>札幌駅", "bus:札幌駅>定山渓神社前", "walk:定山渓神社前>定山渓温泉"], 0, null]);
    expect([r.d, r.a, r.m]).toEqual(["2027-01-16T10:40", "2027-01-16T11:45", 65]);
    const ok = { ...i, legs: [i.legs[2]] };
    expect(shorten(ok, q)).toBe(ok); // 直すところが無ければそのまま
  });
  it("極端に長い候補（翌日に着くなど）は外す", () => {
    const it = (id: string, m: number) => ({ id, d: "a" + id, a: "b" + id, m, x: 0, w: 0, legs: [{ k: "bus", n: id, d: "x", m, f: { n: "A" }, t: { n: "B" } }] }) as unknown as Item;
    expect(tidy([it("1", 390), it("2", 1316), it("3", 700)]).map((x) => x.id)).toEqual(["1", "3"]);
  });
  it("候補：短い時間なら使い回す。壊れた行は捨てる", async () => {
    stub();
    const r = (await (await handle(get("suggest?q=" + encodeURIComponent("河口湖")), E(), NOW)).json()) as any;
    expect(r.items).toEqual([{ n: "河口湖駅", lat: 35.498, lng: 138.769, k: "stop", s: "富士急バス" }]);
    await handle(get("suggest?q=" + encodeURIComponent("河口湖")), E(), NOW);
    expect(await used("suggest")).toBe(1);
    expect((await handle(get("suggest?q="), E(), NOW)).status).toBe(400);
  });
  it("バスの種類を見分ける", () => {
    const at = (lat: number, lng: number, n: string) => ({ n, lat, lng, no: null, pf: null }),
      l = (f: ReturnType<typeof at>, t: ReturnType<typeof at>, d: string, a: string) => ({ f, t, d, a, m: (Date.parse(a + "Z") - Date.parse(d + "Z")) / 60000 });
    const sby = at(35.658, 139.701, "渋谷駅"),
      hnd = at(35.549, 139.78, "羽田空港（第1ターミナル）"),
      kwg = at(35.498, 138.769, "河口湖駅"),
      osk = at(34.702, 135.496, "大阪駅");
    expect(busType("渋66", "渋谷駅前", l(at(35.69, 139.65, "高円寺陸橋"), sby, "2027-01-16T09:00", "2027-01-16T09:48"))).toBe("route");
    expect(busType("空港", "羽田空港行", l(sby, hnd, "2027-01-16T09:00", "2027-01-16T10:00"))).toBe("airport");
    expect(busType("蒲95", "羽田空港", l(at(35.562, 139.716, "蒲田駅"), hnd, "2027-01-16T09:00", "2027-01-16T09:30"))).toBe("route");
    expect(busType("高速", "河口湖駅行", l(sby, kwg, "2027-01-16T10:30", "2027-01-16T13:10"))).toBe("highway");
    expect(busType("山梨線", "河口湖駅行", l(sby, kwg, "2027-01-16T22:30", "2027-01-17T00:30"))).toBe("highway");
    expect(busType("大阪線", "大阪", l(sby, osk, "2027-01-16T22:30", "2027-01-17T06:40"))).toBe("night");
    expect(busType("大阪線", "大阪", l(sby, osk, "2027-01-17T00:10", "2027-01-17T07:40"))).toBe("night");
    expect(busType("大阪線", "大阪", l(sby, osk, "2027-01-16T08:30", "2027-01-16T16:40"))).toBe("highway");
    const spr = at(43.068, 141.351, "札幌駅前");
    expect(busType("札幌～函館", "函館", l(spr, at(41.774, 140.727, "函館駅前"), "2027-01-16T06:45", "2027-01-16T12:05"))).toBe("highway"); // 遠回りなので、直線では遅く見える
    expect(busType("八木新宮線", "新宮駅", l(at(34.513, 135.793, "大和八木駅"), at(33.724, 135.993, "新宮駅"), "2027-01-16T09:15", "2027-01-16T15:51"))).toBe("route");
  });
  it("使わない種類のバスに乗る候補は出さない。少なければ、続きの時刻もさがす（2回まで）", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async (u: string) => {
      if (String(u).includes("/guidance/plan")) n++;
      return new Response(JSON.stringify(String(u).includes("/feeds") ? { feeds: [] } : TL));
    });
    expect((await transitLs8h.search({ ...BQ, avoid: ["highway"] }, "")).items).toEqual([]);
    expect(n).toBe(3);
    n = 0;
    expect((await transitLs8h.search({ ...BQ, avoid: ["route", "night", "airport"] }, "")).items.map((i) => i.legs[1].bt)).toEqual(["highway"]);
  });
  it("時刻の計算", () => {
    expect(clock("20261231", 86400 + 60)).toBe("2027-01-01T00:01");
  });
});

describe("線の間引き", () => {
  it("まっすぐな所は減らし、角は残す", () => {
    const p: [number, number][] = [];
    for (let i = 0; i <= 100; i++) p.push([35 + i * 0.001, 139]);
    for (let i = 1; i <= 100; i++) p.push([35.1, 139 + i * 0.001]);
    expect(thin(p)).toEqual([[35, 139], [35.1, 139], [35.1, 139.1]]); // prettier-ignore
  });
});

describe("運行情報（都営・東京メトロ）", () => {
  const rec = (rw: string, o: Record<string, unknown> = {}) => ({ "dc:date": "2026-12-25T11:58:00+09:00", "dct:valid": "2026-12-25T12:03:00+09:00", "odpt:railway": "odpt.Railway:" + rw, "odpt:trainInformationText": { ja: "現在、１５分以上の遅延はありません。" }, ...o });
  const NG = { "odpt:trainInformationStatus": { ja: "一部見合わせ" }, "odpt:trainInformationText": { ja: "浅草線は、<b>脱線</b>のため、\n運転を見合わせています。" } };
  const TOEI = [rec("Toei.Asakusa", NG), rec("Toei.Mita"), rec("Toei.Unknown"), rec("JR-East.Yamanote", NG), null];
  const up = (body: unknown, status = 200) => vi.fn(async (_u: string | URL | Request, _i?: RequestInit) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
  const ask = async (lines: string, o: Partial<Env> = {}, now = NOW) => (await handle(get("status?lines=" + lines), E({ ODPT_KEY: undefined, ...o }), now)).json<any>();
  beforeEach(async () => void (await E().DB.prepare("DELETE FROM cache").run()));
  afterEach(() => vi.unstubAllGlobals());

  it("平常かどうかの見分け", () => {
    expect(judge("", "現在、１５分以上の遅延はありません。")).toBe("ok");
    expect(judge("", "現在、平常どおり運転しています。")).toBe("ok");
    expect(judge("平常運転", "遅れが出ていましたが、平常運転に戻りました。")).toBe("ok");
    expect(judge("運行情報あり", "平常どおり運転しています。")).toBe("ng");
    expect(judge("", "東西線は、遅れが出ています。千代田線は平常どおり運転しています。")).toBe("ng");
    expect(judge("", "")).toBe("na");
  });
  it("たずねた路線だけを返し、平常のときは文を付けない", async () => {
    vi.stubGlobal("fetch", up(TOEI));
    const r = await ask("Toei.Asakusa,Toei.Mita,Toei.Oedo");
    expect(r.ready).toEqual({ Toei: true, TokyoMetro: false });
    expect(r.failed).toEqual([]);
    expect(r.lines).toEqual([
      { id: "Toei.Asakusa", st: "ng", label: "一部見合わせ", text: "浅草線は、脱線のため、 運転を見合わせています。", at: "2026-12-25T02:58:00.000Z", until: "2026-12-25T03:03:00.000Z" },
      { id: "Toei.Mita", st: "ok", at: "2026-12-25T02:58:00.000Z", until: "2026-12-25T03:03:00.000Z" },
      { id: "Toei.Oedo", st: "na" },
    ]);
  });
  it("1分は聞き直さない。期限を過ぎた情報は出さない", async () => {
    const f = up(TOEI);
    vi.stubGlobal("fetch", f);
    await ask("Toei.Asakusa");
    await ask("Toei.Mita", {}, NOW + 59_000);
    expect(f).toHaveBeenCalledTimes(1);
    expect((await ask("Toei.Asakusa", {}, NOW + 200_000)).lines).toEqual([{ id: "Toei.Asakusa", st: "na" }]);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("取り寄せられないときは failed に入れ、1分は聞き直さない", async () => {
    const f = up("busy", 503);
    vi.stubGlobal("fetch", f);
    const r = await ask("Toei.Asakusa");
    expect(r.failed).toEqual(["Toei"]);
    expect(r.lines).toEqual([{ id: "Toei.Asakusa", st: "na" }]);
    await ask("Toei.Asakusa", {}, NOW + 30_000);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("東京メトロ：キーが無ければ聞かない。あれば支線を本線にまとめ、キーは返さない", async () => {
    const f = up([rec("TokyoMetro.Marunouchi"), rec("TokyoMetro.MarunouchiBranch", { "odpt:trainInformationStatus": { ja: "遅延" }, "odpt:trainInformationText": { ja: "遅れが出ています。" } })]);
    vi.stubGlobal("fetch", f);
    expect((await ask("TokyoMetro.Marunouchi")).lines).toEqual([{ id: "TokyoMetro.Marunouchi", st: "na" }]);
    expect(f).not.toHaveBeenCalled();
    const r = await ask("TokyoMetro.Marunouchi", { ODPT_KEY: "test-odpt" });
    expect(r.ready.TokyoMetro).toBe(true);
    expect(r.lines[0]).toMatchObject({ id: "TokyoMetro.Marunouchi", st: "ng", label: "遅延" });
    expect(String(f.mock.calls[0][0])).toContain("consumerKey=test-odpt");
    expect(JSON.stringify(r)).not.toContain("test-odpt");
  });
  it("知らない路線・多すぎる路線は 400。路線なしは、使えるかどうかだけ", async () => {
    vi.stubGlobal("fetch", up(TOEI));
    for (const q of ["JR.Yamanote", "Toei.Ginza", "__proto__.x", "Toei", Array(16).fill(0).map((_, i) => "Toei.x" + i).join(",")]) expect((await handle(get("status?lines=" + q), E(), NOW)).status).toBe(400);
    expect(await ask("")).toEqual({ ready: { Toei: true, TokyoMetro: false }, failed: [], lines: [] });
  });
});
