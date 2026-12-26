import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { handle, type Env } from "../src/app";

const NOW = Date.UTC(2026, 11, 26, 3, 0),
  DAY = 864e5,
  PROD = "https://ysnagaeiku-byte.github.io",
  PW = "ためしの合言葉-1234567890",
  ID = (n: number) => n.toString(16).padStart(32, "a");
const E = (): Env => ({ ...(env as unknown as Env), ADMIN_KEY: PW });
const send = (method: string, body?: unknown, o: { pw?: string; ip?: string; origin?: string; now?: number; q?: string } = {}) => {
  const h: Record<string, string> = { "Content-Type": "text/plain", "CF-Connecting-IP": o.ip ?? "203.0.113.5", Origin: o.origin ?? PROD };
  if (o.pw !== undefined) h.Authorization = "Bearer " + encodeURIComponent(o.pw);
  return handle(new Request("https://iso.test/api/v1/usage" + (o.q ?? ""), { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), E(), o.now ?? NOW);
};
const rep = (id: string, name: string, days: Record<string, Record<string, number>>, x: Record<string, unknown> = {}) => ({ id, name, kind: "std", dev: "sp", days, ...x });
type List = { people: { k: string; name: string; kind: string; dev: string; inv: string | null; memo: string | null }[]; rows: [string, string, string, number][] };
const list = async (o: { now?: number; q?: string } = {}) => (await (await send("GET", undefined, { pw: PW, ...o })).json()) as List;
beforeEach(async () => {
  await env.DB.batch(["usage", "salt", "conf", "people", "uselog"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});

describe("利用者ごとの回数", () => {
  it("送った回数を、管理者だけが名前と日ごとに見られる。端末の番号は返さない", async () => {
    expect((await send("POST", rep(ID(1), "はなこ", { "2026-12-26": { route: 3, map: 2 }, "2026-12-25": { ai: 1 } }))).status).toBe(200);
    expect((await send("POST", rep(ID(2), "たろう", { "2026-12-26": { place: 4 } }, { kind: "owner", dev: "pc" }))).status).toBe(200);
    const t = await (await send("GET", undefined, { pw: PW })).text(),
      l = JSON.parse(t) as List;
    expect(l.people.map((p) => [p.name, p.kind, p.dev])).toEqual([["はなこ", "std", "sp"], ["たろう", "owner", "pc"]]);
    expect(l.rows.filter((r) => r[1] === l.people[0].k).map((r) => [r[0], r[2], r[3]]).sort()).toEqual([["2026-12-25", "ai", 1], ["2026-12-26", "map", 2], ["2026-12-26", "route", 3]]);
    expect(t).not.toContain(ID(1));
    expect((await send("GET")).status).toBe(401);
    expect((await send("GET", undefined, { pw: "ちがう" })).status).toBe(401);
  });
  it("同じ日の分は、大きいほうを残す（二重に送っても増えず、減りもしない）。名前は直せる", async () => {
    for (const n of [2, 5, 5, 1]) await send("POST", rep(ID(1), n === 1 ? "花子" : "はなこ", { "2026-12-26": { route: n } }));
    const l = await list();
    expect(l.rows).toHaveLength(1);
    expect(l.rows[0][3]).toBe(5);
    expect(l.people.map((p) => p.name)).toEqual(["花子"]);
  });
  it("どの招待リンクの端末かを、管理者のメモと一緒に出す。管理者の端末には付けない", async () => {
    const c = "ABCDEFGH2345", d = "ABCDEFGH6789", day = { "2026-12-26": { route: 1 } };
    await env.DB.batch([env.DB.prepare("DELETE FROM invites"), env.DB.prepare("INSERT INTO invites (code, name, max, made) VALUES (?1, ?2, 6, ?3)").bind(c, "大学の友人", NOW)]);
    await send("POST", rep(ID(1), "はなこ", day, { inv: c }));
    await send("POST", rep(ID(2), "たろう", day, { inv: d })); // もう消した招待リンク
    await send("POST", rep(ID(3), "じろう", day));
    await send("POST", rep(ID(4), "管理者", day, { kind: "owner", inv: c }));
    const l = await list(), g = (n: string) => l.people.filter((p) => p.name === n).map((p) => [p.inv, p.memo])[0];
    expect([g("はなこ"), g("たろう"), g("じろう"), g("管理者")]).toEqual([[c, "大学の友人"], [d, null], [null, null], [null, null]]);
    await send("POST", rep(ID(1), "はなこ", day)); // 番号を付けずに送っても、前の番号は残る
    expect((await list()).people.find((p) => p.name === "はなこ")?.inv).toBe(c);
    for (const inv of ["", "abc", "abcdefgh2345", 5]) expect((await send("POST", rep(ID(1), "はなこ", day, { inv }))).status).toBe(400);
  });
  it("記録を消す頼みは、もう受け付けない", async () => {
    await send("POST", rep(ID(1), "はなこ", { "2026-12-26": { route: 1 } }));
    expect((await send("POST", { id: ID(1), forget: true })).status).toBe(400);
    expect((await list()).people).toHaveLength(1);
  });
  it("90日で消える。期間を選べる", async () => {
    await send("POST", rep(ID(1), "はなこ", { "2026-12-26": { route: 1 }, "2026-12-10": { route: 9 } }));
    expect((await list({ q: "?days=7" })).rows).toHaveLength(1);
    expect((await list({ q: "?days=30" })).rows).toHaveLength(2);
    expect((await list({ now: NOW + 80 * DAY, q: "?days=90" })).rows).toHaveLength(1);
    const l = await list({ now: NOW + 91 * DAY, q: "?days=90" });
    expect([l.people.length, l.rows.length]).toEqual([0, 0]);
  });
  it("形の違うもの・余計な情報の入ったものは受け付けない", async () => {
    const ok = { "2026-12-26": { route: 1 } };
    for (const b of [
      {}, rep("x", "a", ok), rep(ID(1), "", ok), rep(ID(1), " \u200b ", ok), rep(ID(1), "あ".repeat(21), ok), rep(ID(1), "a", ok, { kind: "free" }), rep(ID(1), "a", ok, { dev: "x" }),
      rep(ID(1), "a", { "2026-12-26": { place_name: 1 } }), rep(ID(1), "a", { "2026-12-26": { route: -1 } }), rep(ID(1), "a", { "2026-12-26": { route: 1.5 } }), rep(ID(1), "a", { "2026-12-26": { route: 1e6 } }),
      rep(ID(1), "a", { "2026-11-01": { route: 1 } }), rep(ID(1), "a", { "2027-01-05": { route: 1 } }), rep(ID(1), "a", { きのう: { route: 1 } }), rep(ID(1), "a", Object.fromEntries(Array.from({ length: 9 }, (_, i) => ["2026-12-1" + i, { route: 1 }]))),
    ])
      expect((await send("POST", b)).status, JSON.stringify(b).slice(0, 90)).toBe(400);
    expect((await list()).people).toHaveLength(0);
  });
  it("端末は60台まで、1つの回線からは1日400回まで。ほかのサイトからは使えない", async () => {
    for (let i = 0; i < 60; i++) expect((await send("POST", rep(ID(i), "n" + i, {}))).status).toBe(200);
    expect((await send("POST", rep(ID(99), "n", {}))).status).toBe(429);
    expect((await send("POST", rep(ID(5), "n5", {}))).status).toBe(200);
    await env.DB.prepare("UPDATE usage SET n = 400 WHERE subject LIKE 'u:%'").run();
    expect((await send("POST", rep(ID(5), "n5", {}))).status).toBe(429);
    expect((await send("POST", rep(ID(5), "n5", {}), { ip: "198.51.100.1" })).status).toBe(200);
    expect((await send("POST", rep(ID(5), "n5", {}), { origin: "https://evil.example" })).status).toBe(403);
    expect((await send("PUT", {})).status).toBe(405);
  });
});
