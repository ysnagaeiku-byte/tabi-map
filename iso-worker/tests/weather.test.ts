import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle, jstDay, type Env } from "../src/app";
import { purge, snap } from "../src/weather";

const NOW = Date.UTC(2026, 11, 25, 3, 0); // 2026-12-25 12:00 JST
const PROD = "https://ysnagaeiku-byte.github.io";
const E = (o: Partial<Env> = {}): Env => ({ ...(env as unknown as Env), ...o });
const post = (body: unknown, ip = "203.0.113.5") => new Request("https://iso.test/api/v1/weather", { method: "POST", headers: { Origin: PROD, "CF-Connecting-IP": ip }, body: JSON.stringify(body) });
const DAYS = {
  forecastDays: Array.from({ length: 10 }, (_, i) => ({
    interval: { startTime: "x", endTime: "y" },
    displayDate: { year: 2026, month: i < 7 ? 12 : 1, day: i < 7 ? 25 + i : i - 6 },
    fullDayForecast: { weatherCondition: { type: "SNOW", description: { text: "雪", languageCode: "ja" } }, precipitation: { probability: { percent: 80, type: "SNOW" }, snowQpf: { quantity: 123.4, unit: "MILLIMETERS" }, qpf: { quantity: 9, unit: "MILLIMETERS" } } },
    maxTemperature: { degrees: 1.5, unit: "CELSIUS" },
    minTemperature: { degrees: -4.2, unit: "CELSIUS" },
  })),
};
const HOURS = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ interval: { startTime: new Date(NOW + (from + i) * 3600_000).toISOString() }, weatherCondition: { type: "CLOUDY", description: { text: "曇り" } }, temperature: { degrees: -1, unit: "CELSIUS" }, precipitation: { probability: { percent: 10 } } }));
function google(st = 200) {
  const calls: URL[] = [];
  vi.stubGlobal("fetch", async (u: string, o: RequestInit) => {
    const x = new URL(u);
    calls.push(x);
    expect(new Headers(o.headers).get("X-Goog-Api-Key")).toBe("test-not-a-real-key");
    if (st !== 200) return new Response("{}", { status: st });
    if (x.pathname.endsWith("days:lookup")) return Response.json(DAYS);
    const i = Number(x.searchParams.get("pageToken") ?? 0),
      n = Number(x.searchParams.get("hours"));
    return Response.json({ forecastHours: HOURS(24, i * 24), ...((i + 1) * 24 < n ? { nextPageToken: String(i + 1) } : {}) });
  });
  return calls;
}
const used = async () => (await env.DB.prepare("SELECT n FROM usage WHERE day = ?1 AND subject = 'w:all'").bind(jstDay(NOW)).first<{ n: number }>())?.n ?? 0;
const P = [[36.94, 138.81], [37.447, 138.853]];

beforeEach(async () => {
  await env.DB.batch(["usage", "salt", "wx"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("1日ごと", () => {
  it("1地点1回で10日分。値はそのまま返す", async () => {
    const c = google();
    const j = (await (await handle(post({ points: P }), E(), NOW)).json()) as { items: { days: Record<string, unknown>[] }[]; asked: number };
    expect([c.length, j.asked, j.items.length, j.items[0].days.length]).toEqual([2, 2, 2, 10]);
    expect(j.items[0].days[7]).toEqual({ d: "2026-01-01", t: "雪", k: "SNOW", s: 123.4, p: 80, lo: -4.2, hi: 1.5 });
    expect(Object.fromEntries(c[0].searchParams)).toMatchObject({ "location.latitude": "36.95", "location.longitude": "138.80", days: "10", pageSize: "10", languageCode: "ja" });
  });
  it("近い地点・別の人の問い合わせは使い回し、回数に数えない。6時間で取り直す", async () => {
    const c = google();
    await handle(post({ points: P }), E(), NOW);
    const j = (await (await handle(post({ points: [[36.96, 138.79], P[1], P[1]] }, "198.51.100.7"), E(), NOW + 5 * 3600_000)).json()) as { items: unknown[]; asked: number };
    expect([c.length, j.asked, j.items.length, await used()]).toEqual([2, 0, 3, 2]);
    await handle(post({ points: P }), E(), NOW + 6 * 3600_000 + 1);
    expect(c.length).toBe(4);
  });
  it("降雪の項目が無いときは null（0 とは区別する）", async () => {
    google();
    const j = (await (await handle(post({ hourly: P[0], hours: 24 }), E(), NOW)).json()) as { hours: { s: number | null; c: number }[] };
    expect([j.hours[0].s, j.hours[0].c]).toEqual([null, -1]);
  });
});

describe("1時間ごと", () => {
  it("要る日数分だけ（24時間分で1回）。長く取ってあれば短い方は使い回す", async () => {
    const c = google();
    const get = async (hours: number) => (await (await handle(post({ hourly: P[0], hours }), E(), NOW)).json()) as { hours: { at: number }[]; asked: number };
    expect((await get(48)).asked).toBe(2);
    expect((await get(24)).asked).toBe(0);
    const j = await get(72);
    expect([j.asked, j.hours.length, j.hours[71].at - j.hours[0].at]).toEqual([3, 72, 71 * 3600_000]);
    expect([c.length, await used()]).toEqual([5, 5]);
  });
});

describe("上限・失敗", () => {
  it("上限を超えたら Google に聞かない。アイソクロンの回数とは別", async () => {
    const c = google();
    expect((await handle(post({ points: P }), E({ WX_PER_IP: "1" }), NOW)).status).toBe(429);
    expect((await handle(post({ points: P }), E({ WX_MONTH: "1" }), NOW)).status).toBe(429);
    expect([c.length, await used()]).toEqual([0, 0]);
    expect((await handle(post({ points: P }), E({ DAILY_PER_IP: "0" }), NOW)).status).toBe(200);
    // 残してある分だけでも返す
    const j = (await (await handle(post({ points: [P[0], [35, 137]] }), E({ WX_PER_IP: "2" }), NOW)).json()) as { items: unknown[] };
    expect(j.items.map(Boolean)).toEqual([true, false]);
  });
  it("認証で断られたら、10分は聞きに行かない。回数にも数えない", async () => {
    const c = google(403);
    const r = await handle(post({ points: P }), E(), NOW);
    expect([r.status, await r.json(), c.length]).toEqual([503, { error: "upstream_auth" }, 2]);
    await handle(post({ points: P }), E(), NOW + 60_000);
    expect([c.length, await used()]).toEqual([2, 0]);
    const l = () => handle(new Request("https://iso.test/api/v1/weather/limits", { headers: { Origin: PROD } }), E(), NOW + 60_000).then((x) => x.json());
    expect(await l()).toEqual({ ready: false, perIp: 60, total: 400, month: 9000, used: 0 });
    vi.unstubAllGlobals();
    const d = google();
    expect((await handle(post({ points: P }), E(), NOW + 11 * 60_000)).status).toBe(200);
    expect(d.length).toBe(2);
  });
  it("入力の間違い・日本の外は 400", async () => {
    const c = google();
    for (const b of [{}, { points: [] }, { points: Array(9).fill(P[0]) }, { points: [[48.8, 2.3]] }, { points: [["a", 1]] }, { hourly: P[0], hours: 240 }]) expect((await handle(post(b), E(), NOW)).status).toBe(400);
    expect(c.length).toBe(0);
    expect(snap([36.974, 138.826])).toBe("36.95,138.85");
  });
  it("期限の切れた予報を消す", async () => {
    google();
    await handle(post({ points: P }), E(), NOW);
    await purge(E(), NOW + 3600_000);
    const n = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM wx").first<{ n: number }>())?.n;
    expect(await n()).toBe(2);
    await purge(E(), NOW + 7 * 3600_000);
    expect(await n()).toBe(0);
  });
});
