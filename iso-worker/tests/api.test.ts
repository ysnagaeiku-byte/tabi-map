import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle, jstDay, netOf, parse, shapeOf, type Env } from "../src/app";

const NOW = Date.UTC(2026, 11, 25, 3, 0); // 2026-12-25 12:00 JST
const PROD = "https://ysnagaeiku-byte.github.io";
const E = (o: Partial<Env> = {}): Env => ({ ...(env as unknown as Env), ...o });
const post = (body: unknown, o: { origin?: string | null; ip?: string } = {}) => {
  const h: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "203.0.113.5" };
  if (o.origin !== null) h.Origin = o.origin ?? PROD;
  return new Request("https://iso.test/api/v1/isochrones", { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) });
};
const Q = { lat: 35.681236, lng: 139.767125, mode: "driving", minutes: [60, 30] };
const GEO = { isochrone: { geoJson: { type: "MultiPolygon", coordinates: [[[[139.7612345, 35.6], [139.8, 35.6], [139.8, 35.7], [139.7612345, 35.6]]]] } } };
/** Google の代わり。呼ばれた内容を残す */
function google(reply: (b: Record<string, unknown>) => Response = () => Response.json(GEO)) {
  const calls: { url: string; h: Headers; b: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (u: string, o: RequestInit) => {
    const b = JSON.parse(String(o.body));
    calls.push({ url: u, h: new Headers(o.headers), b });
    return reply(b);
  });
  return calls;
}
const used = async () => (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = 'all'").bind(jstDay(NOW)).first<{ n: number }>())?.n ?? 0;

beforeEach(async () => {
  await env.DB.batch(["usage", "salt"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("呼び出せる相手", () => {
  it("Origin が無い・違うときは 403（Google は呼ばない）", async () => {
    const c = google();
    expect((await handle(post(Q, { origin: null }), E(), NOW)).status).toBe(403);
    expect((await handle(post(Q, { origin: "https://evil.example" }), E(), NOW)).status).toBe(403);
    expect(c.length).toBe(0);
  });
  it("プリフライトは許可した Origin だけ", async () => {
    const r = (o: string) => handle(new Request("https://iso.test/api/v1/isochrones", { method: "OPTIONS", headers: { Origin: o } }), E(), NOW);
    expect((await r(PROD)).status).toBe(204);
    expect((await r("https://evil.example")).status).toBe(403);
  });
  it("キーが無いときは 503、/health は登録済みかだけを返す", async () => {
    const c = google();
    const r = await handle(post(Q), E({ GOOGLE_ISO_KEY: undefined }), NOW);
    expect([r.status, await r.json()]).toEqual([503, { error: "not_configured" }]);
    expect(await (await handle(new Request("https://iso.test/health"), E({ GOOGLE_ISO_KEY: undefined }), NOW)).json()).toEqual({ ok: true, ready: false });
    expect(c.length).toBe(0);
  });
});

describe("Google への問い合わせ", () => {
  it("時間ごとに1回ずつ、説明書どおりの形で送る", async () => {
    const c = google();
    const r = await handle(post(Q), E(), NOW);
    expect(r.status).toBe(200);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(PROD);
    expect(c.map((x) => x.b.travelDuration)).toEqual(["1800s", "3600s"]);
    expect(c[0].url).toBe("https://isochrones.googleapis.com/v1/isochrones:generate");
    expect(c[0].h.get("X-Goog-Api-Key")).toBe("test-not-a-real-key");
    expect(c[0].b).toMatchObject({ location: { latitude: 35.68124, longitude: 139.76713 }, travelMode: "DRIVE", travelDirection: "FROM", routingPreference: "TRAFFIC_UNAWARE" });
    const d = (await r.json()) as { items: { m: number; c: number[][][][] }[]; miss: number[] };
    expect(d.items.map((x) => x.m)).toEqual([30, 60]);
    expect(d.items[0].c[0][0][0]).toEqual([139.76123, 35.6]);
    expect(await used()).toBe(2);
  });
  it("30分を超える徒歩だけ、形を粗くする", async () => {
    const c = google();
    await handle(post({ ...Q, mode: "walking", minutes: [30, 60] }), E(), NOW);
    await handle(post(Q), E(), NOW);
    expect(c.map((x) => x.b.polygonFidelity)).toEqual([undefined, "MEDIUM", undefined, undefined]);
  });
  it("一部だけ失敗したら、できた分を返し、失敗した分は数えない", async () => {
    google((b) => (b.travelDuration === "3600s" ? new Response("x", { status: 500 }) : Response.json(GEO)));
    const d = (await (await handle(post(Q), E(), NOW)).json()) as { items: { m: number }[]; miss: number[] };
    expect([d.items.map((x) => x.m), d.miss]).toEqual([[30], [60]]);
    expect(await used()).toBe(1);
  });
  it("失敗の理由を分けて返し、回数に入れない", async () => {
    for (const [st, code, er] of [[404, 422, "no_road"], [403, 503, "upstream_auth"], [429, 503, "upstream_busy"], [500, 503, "upstream_unreachable"], [400, 502, "upstream_bad"]] as const) {
      google(() => new Response('{"error":{"message":"secret detail"}}', { status: st }));
      const r = await handle(post(Q), E(), NOW);
      expect([r.status, await r.json()]).toEqual([code, { error: er }]);
    }
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("x");
    });
    expect((await handle(post(Q), E(), NOW)).status).toBe(503);
    google(() => Response.json({ isochrone: {} }));
    expect((await handle(post(Q), E(), NOW)).status).toBe(502);
    expect(await used()).toBe(0);
  });
  it("Polygon でも受け取れる", () => {
    expect(shapeOf({ isochrone: { geoJson: { type: "Polygon", coordinates: [[[1, 2], [3, 4], [1, 2]]] } } })).toEqual([[[[1, 2], [3, 4], [1, 2]]]]);
  });
  it("地点・キー・接続元をログに出さない", async () => {
    google();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await handle(post(Q), E(), NOW);
    expect(log.mock.calls.flat().join(" ")).not.toMatch(/35\.68|139\.7|test-not|203\.0/);
  });
});

describe("入力", () => {
  it("移動手段ごとの時間の上限と、形の間違い", () => {
    expect(parse({ ...Q, mode: "walking", minutes: [120] }).minutes).toEqual([120]);
    for (const b of [{ ...Q, minutes: [61] }, { ...Q, minutes: [] }, { ...Q, minutes: [30, 30] }, { ...Q, minutes: [1.5] }, { ...Q, minutes: [1, 2, 3, 4, 5, 6, 7] }, { ...Q, mode: "toString" }, { ...Q, lat: "35" }, { ...Q, lat: 91 }, { ...Q, lat: 0, lng: 0 }, { ...Q, mode: "cycling", minutes: [121] }])
      expect(() => parse(b as Record<string, unknown>)).toThrow();
  });
  it("壊れた本文・大きすぎる本文は 400", async () => {
    const c = google();
    for (const b of ["{", "[]", JSON.stringify({ ...Q, x: "a".repeat(3000) })]) expect((await handle(post(b), E(), NOW)).status).toBe(400);
    expect(c.length).toBe(0);
  });
});

describe("上限", () => {
  it("1人・全体・1か月。超えた分は戻す", async () => {
    const c = google();
    const st = async (e: Partial<Env>, ip?: string) => {
      const r = await handle(post(Q, { ip }), E(e), NOW);
      return r.status === 200 ? 200 : ((await r.json()) as { error: string }).error;
    };
    expect(await st({ DAILY_PER_IP: "3" })).toBe(200);
    expect(await st({ DAILY_PER_IP: "3" })).toBe("daily_limit");
    expect(await st({ DAILY_PER_IP: "3" }, "198.51.100.9")).toBe(200);
    expect(await used()).toBe(4);
    expect(await st({ DAILY_TOTAL: "5" }, "198.51.100.10")).toBe("daily_total");
    expect(await st({ MONTHLY_TOTAL: "5" }, "198.51.100.10")).toBe("monthly_total");
    expect(await used()).toBe(4);
    expect(c.length).toBe(4);
  });
  it("limits は回数を増やさない。IPv6 は上半分でまとめる", async () => {
    google();
    await handle(post(Q), E(), NOW);
    const r = await handle(new Request("https://iso.test/api/v1/isochrones/limits", { headers: { Origin: PROD, "CF-Connecting-IP": "203.0.113.5" } }), E(), NOW);
    expect(await r.json()).toEqual({ ready: true, perIp: 100, total: 500, month: 9000, used: 2 });
    expect(await used()).toBe(2);
    expect(netOf("2001:db8:1:2:3:4:5:6")).toBe(netOf("2001:db8:1:2::9"));
  });
});
