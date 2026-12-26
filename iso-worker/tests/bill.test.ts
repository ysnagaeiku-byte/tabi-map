import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle, type Env } from "../src/app";
import { billCron, ptMonth, purgeBill, shift, startOf } from "../src/bill";

const JAN = Date.UTC(2027, 0, 10, 3, 0),
  PROD = "https://ysnagaeiku-byte.github.io",
  PW = "ためしの合言葉-1234567890",
  ID = (n: number) => n.toString(16).padStart(32, "a");
const E = (x: Partial<Env> = {}): Env => ({ ...(env as unknown as Env), ADMIN_KEY: PW, ...x });
const send = (path: string, method: string, body?: unknown, o: { pw?: string; now?: number; origin?: string } = {}) => {
  const h: Record<string, string> = { "Content-Type": "text/plain", "CF-Connecting-IP": "203.0.113.5", Origin: o.origin ?? PROD };
  if (o.pw !== undefined) h.Authorization = "Bearer " + encodeURIComponent(o.pw);
  return handle(new Request("https://iso.test/api/v1/" + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), E(), o.now ?? JAN);
};
const rep = (id: string, gm: unknown) => ({ id, name: "はなこ", kind: "std", dev: "sp", days: {}, gm });
interface M {
  mon: string;
  start: number;
  end: number;
  g: Record<string, number>;
  dev: number;
  ai: { n: number; usd: number } | null;
  flight: number | null;
  train: number | null;
  bus: number | null;
  fx: { jpy: number; day: string } | null;
}
const bill = async (now?: number) => (await (await send("bill", "GET", undefined, { pw: PW, now })).json()) as { from: string; months: M[]; flightAll: number | null };
const iso = (t: number) => new Date(t).toISOString();

beforeEach(async () => {
  await env.DB.batch(["usage", "salt", "conf", "people", "uselog", "gmlog", "wx"].map((t) => env.DB.prepare("DELETE FROM " + t)));
  const e = E();
  await e.AI_DB!.prepare("CREATE TABLE IF NOT EXISTS usage (day TEXT, subject TEXT, requests INTEGER DEFAULT 0, input_tokens INTEGER DEFAULT 0, output_tokens INTEGER DEFAULT 0, cost_micro_usd INTEGER DEFAULT 0, PRIMARY KEY (day, subject))").run();
  for (const d of [e.FLY_DB!, e.TRA_DB!]) await d.prepare("CREATE TABLE IF NOT EXISTS usage (day TEXT, subject TEXT, n INTEGER DEFAULT 0, PRIMARY KEY (day, subject))").run();
  for (const d of [e.AI_DB!, e.FLY_DB!, e.TRA_DB!]) await d.prepare("DELETE FROM usage").run();
});
afterEach(() => vi.unstubAllGlobals());

describe("月の区切り（Google の請求と同じ、太平洋時間）", () => {
  it("冬は日本時間の17時、夏は16時に変わる", () => {
    expect(iso(startOf("2027-01"))).toBe("2027-01-01T08:00:00.000Z");
    expect(iso(startOf("2027-07"))).toBe("2027-07-01T07:00:00.000Z");
    expect(iso(startOf("2026-11"))).toBe("2026-11-01T07:00:00.000Z"); // この日の未明に夏時間が終わる
    expect(iso(startOf("2027-03"))).toBe("2027-03-01T08:00:00.000Z");
    for (const m of ["2027-01", "2027-04", "2027-11", "2028-02"]) {
      expect(ptMonth(startOf(m))).toBe(m);
      expect(ptMonth(startOf(m) - 1)).toBe(shift(m, -1));
    }
    expect(shift("2027-01", -1)).toBe("2026-12");
    expect(shift("2026-12", 1)).toBe("2027-01");
  });
});

describe("品目ごとの回数", () => {
  it("端末ごとの1か月の合計を受け取り、全員の分を足す。二重に送っても増えず、減りもしない", async () => {
    for (const n of [3, 5, 5, 2]) expect((await send("usage", "POST", rep(ID(1), { "2027-01": { rt: n, map: 1 } }))).status).toBe(200);
    await send("usage", "POST", rep(ID(2), { "2027-01": { rt: 7, ts: 4 } }));
    const b = await bill();
    expect(b).toMatchObject({ from: "2027-01", start0: Date.UTC(2027, 0, 1, 8) });
    expect(b.months.map((m) => m.mon)).toEqual(["2027-01", "2026-12"]);
    expect(b.months[0]).toMatchObject({ g: { rt: 12, map: 1, ts: 4 }, dev: 2, start: startOf("2027-01"), end: startOf("2027-02") });
    await send("usage", "POST", rep(ID(2), { "2027-01": { tp: 6, te: 5, np: 4, de: 3, pn: 2 } })); // 場所の検索の新しい方式
    expect((await bill()).months[0].g).toMatchObject({ ts: 4, tp: 6, te: 5, np: 4, de: 3, pn: 2 });
  });
  it("数え始める前の月は捨てる。月が変わると0から", async () => {
    const dec = Date.UTC(2027, 0, 1, 7, 59); // 日本時間の1月1日16時59分＝Google ではまだ12月
    expect((await send("usage", "POST", rep(ID(1), { "2026-12": { rt: 900 } }), { now: dec })).status).toBe(200);
    expect((await bill(dec)).months[0]).toMatchObject({ mon: "2026-12", g: {} });
    await send("usage", "POST", rep(ID(1), { "2026-12": { rt: 900 }, "2027-01": { rt: 1 } }), { now: startOf("2027-01") });
    const b = await bill(startOf("2027-01"));
    expect(b.months[0]).toMatchObject({ mon: "2027-01", g: { rt: 1 } });
    expect(b.months[1].g).toEqual({});
    const feb = await bill(startOf("2027-02") + 1);
    expect(feb.months.map((m) => [m.mon, m.g])).toEqual([["2027-02", {}], ["2027-01", { rt: 1 }]]);
  });
  it("今月と先月だけ残す。自分の記録を消すと、品目ごとの分も消える", async () => {
    await send("usage", "POST", rep(ID(1), { "2027-01": { rt: 1 } }));
    await send("usage", "POST", rep(ID(2), { "2027-01": { rt: 2 } }));
    await send("usage", "POST", { id: ID(1), forget: true });
    expect((await bill()).months[0].g).toEqual({ rt: 2 });
    await env.DB.batch(purgeBill(E(), startOf("2027-02") + 1));
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM gmlog").first<{ n: number }>())?.n).toBe(1);
    await env.DB.batch(purgeBill(E(), startOf("2027-03") + 1));
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM gmlog").first<{ n: number }>())?.n).toBe(0);
  });
  it("形の違うもの・先の月・知らない品目は受け付けない。付けなくても送れる（前の版の端末）", async () => {
    for (const g of [[], "x", { "2027-1": { rt: 1 } }, { "2027-02": { rt: 1 } }, { "2027-01": { place_name: 1 } }, { "2027-01": { wx: 1 } }, { "2027-01": { rt: -1 } }, { "2027-01": { rt: 1.5 } }, { "2027-01": { rt: 1e6 } }, { "2027-01": 3 }])
      expect((await send("usage", "POST", rep(ID(1), g))).status, JSON.stringify(g)).toBe(400);
    expect((await send("usage", "POST", { id: ID(1), name: "a", kind: "std", dev: "sp", days: {} })).status).toBe(200);
    expect((await bill()).months[0].g).toEqual({});
  });
  it("管理者だけが見られる", async () => {
    expect((await send("bill", "GET")).status).toBe(401);
    expect((await send("bill", "GET", undefined, { pw: "ちがう" })).status).toBe(401);
    expect((await send("bill", "GET", undefined, { pw: PW, origin: "https://evil.example" })).status).toBe(403);
    expect((await send("bill", "POST", {}, { pw: PW })).status).toBe(405);
  });
});

describe("中継サーバーの分", () => {
  it("到達圏と天気は、Google に聞けた分だけを足す", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async (u: string) => {
      if (String(u).includes("isochrones")) return ++n === 1 ? Response.json({ isochrone: { geoJson: { type: "MultiPolygon", coordinates: [[[[139, 35], [139.1, 35], [139, 35.1], [139, 35]]]] } } }) : new Response("{}", { status: 500 });
      return Response.json({ forecastDays: [{ displayDate: { year: 2027, month: 1, day: 10 } }] });
    });
    expect((await send("isochrones", "POST", { lat: 35, lng: 139, mode: "driving", minutes: [15, 30] })).status).toBe(200);
    expect((await send("weather", "POST", { points: [[35, 139], [36, 140]] })).status).toBe(200);
    expect((await send("weather", "POST", { points: [[35, 139]] })).status).toBe(200); // 使い回し
    expect((await bill()).months[0].g).toEqual({ iso: 1, wx: 2 });
    expect((await bill()).months[0].dev).toBe(0);
  });
  it("AI・航空券・列車・バスは、それぞれの記録から。読めないときは null", async () => {
    const e = E();
    await e.AI_DB!.batch([["2026-12-31", 9, 9e6], ["2027-01-01", 2, 1500], ["2027-01-09", 3, 2500]].map(([d, r, c]) => e.AI_DB!.prepare("INSERT INTO usage (day, subject, requests, cost_micro_usd) VALUES (?1, 'ip:x', ?2, ?3)").bind(d, r, c)));
    await e.FLY_DB!.batch([["2026-12-20", "all", 40], ["2027-01-02", "all", 5], ["2027-01-02", "ip:x", 5]].map(([d, s, n]) => e.FLY_DB!.prepare("INSERT INTO usage VALUES (?1, ?2, ?3)").bind(d, s, n)));
    await e.TRA_DB!.batch([["2027-01-02", "train:all", 6], ["2027-01-02", "bus:all", 7], ["2027-01-02", "suggest:all", 99]].map(([d, s, n]) => e.TRA_DB!.prepare("INSERT INTO usage VALUES (?1, ?2, ?3)").bind(d, s, n)));
    const b = await bill();
    expect(b.months[0]).toMatchObject({ ai: { n: 5, usd: 0.004 }, flight: 5, train: 6, bus: 7 });
    expect(b.flightAll).toBe(45);
    await e.FLY_DB!.prepare("DROP TABLE usage").run();
    const c = await bill();
    expect([c.months[0].flight, c.flightAll, c.months[0].train]).toEqual([null, null, 6]);
  });
  it("月の初めの為替を1回だけ取り、AIの合計は控えておく", async () => {
    let n = 0;
    const get = (async () => (n++, Response.json({ date: "2026-12-31", rates: { JPY: 160.5 } }))) as unknown as typeof fetch,
      e = E();
    await e.AI_DB!.prepare("INSERT INTO usage (day, subject, requests, cost_micro_usd) VALUES ('2027-01-02', 'ip:x', 4, 8000)").run();
    await billCron(e, JAN, get);
    await billCron(e, JAN + 9e5, get);
    expect(n).toBe(1);
    await e.AI_DB!.prepare("DELETE FROM usage").run(); // 40日で消えたあと
    const b = await bill(Date.UTC(2027, 1, 20));
    expect(b.months[1]).toMatchObject({ mon: "2027-01", ai: { n: 4, usd: 0.008 }, fx: { jpy: 160.5, day: "2026-12-31" } });
    expect(b.months[0].fx).toBeNull();
    await billCron(e, Date.UTC(2027, 1, 20), (async () => Response.json({ rates: { JPY: 1 } })) as unknown as typeof fetch); // おかしな値は使わない
    expect((await bill(Date.UTC(2027, 1, 20))).months[0].fx).toBeNull();
  });
});
