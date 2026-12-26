import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { handle, type Env } from "../src/app";

const NOW = Date.UTC(2026, 11, 26, 3, 0),
  DAY = 864e5,
  PROD = "https://ysnagaeiku-byte.github.io",
  PW = "ためしの合言葉-1234567890",
  ID = (n: number) => n.toString(16).padStart(32, "a");
type O = { pw?: string; raw?: string; ip?: string; origin?: string; now?: number; key?: string; path?: string };
const call = (method: string, body?: unknown, o: O = {}) => {
  const h: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "203.0.113.5", Origin: o.origin ?? PROD };
  if (o.pw !== undefined) h.Authorization = "Bearer " + encodeURIComponent(o.pw);
  if (o.raw !== undefined) h.Authorization = "Bearer " + o.raw;
  return handle(new Request("https://iso.test/api/v1/" + (o.path ?? "pass"), { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), { ...(env as unknown as Env), ADMIN_KEY: "key" in o ? o.key : PW }, o.now ?? NOW);
};
type Inv = { code: string; name: string; max: number; off: number; n: number; seen: number | null };
const make = async (name = "はなこ", max = 6) => ((await (await call("PUT", { make: { name, max } }, { pw: PW })).json()) as { code: string }).code;
const list = async (now = NOW) => ((await (await call("GET", undefined, { pw: PW, now })).json()) as { invites: Inv[] }).invites;
const token = async (n = 1) => ((await (await call("POST", { owner: true, id: ID(n) }, { pw: PW })).json()) as { token: string }).token;
beforeEach(async () => {
  await env.DB.batch(["usage", "salt", "conf", "people", "uselog", "invites", "invdev"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});

describe("管理者の合言葉", () => {
  it("合言葉で端末の印をもらい、その印で確かめ・一覧・上限の変更ができる", async () => {
    const t = await token();
    expect(t).toMatch(/^t\.[0-9a-f]{32}\.[0-9a-f]{64}$/);
    expect(await token(2)).not.toBe(t);
    expect((await call("POST", { check: true }, { raw: t })).status).toBe(200);
    expect((await call("GET", undefined, { raw: t })).status).toBe(200);
    expect((await call("GET", undefined, { raw: t, path: "usage" })).status).toBe(200);
    expect((await call("PUT", { caps: { route: 1, place: 1, geo: 1, map: 1 } }, { raw: t, path: "caps" })).status).toBe(200);
  });
  it("合言葉が違う・無い・未登録なら断る。間違いは10回まで", async () => {
    expect((await call("POST", { owner: true, id: ID(1) })).status).toBe(401);
    expect((await call("POST", { owner: true, id: ID(1) }, { pw: PW, key: undefined })).status).toBe(503);
    for (let i = 0; i < 9; i++) expect((await call("POST", { owner: true, id: ID(1) }, { pw: "x" + i })).status).toBe(401);
    expect((await call("POST", { owner: true, id: ID(1) }, { pw: PW })).status).toBe(429);
    expect((await call("POST", { owner: true, id: ID(1) }, { pw: PW, ip: "198.51.100.9" })).status).toBe(200);
  });
  it("合言葉を変えると、前の印は使えない。印の間違いは回数に入れず、印から新しい印は作れない", async () => {
    const t = await token(),
      N = "あたらしい合言葉-0987654321";
    for (let i = 0; i < 15; i++) expect((await call("POST", { check: true }, { raw: t, key: N })).status).toBe(401);
    for (let i = 0; i < 15; i++) expect((await call("GET", undefined, { raw: t, key: N, path: "usage" })).status).toBe(401);
    expect((await call("POST", { owner: true, id: ID(1) }, { pw: N, key: N })).status).toBe(200);
    expect((await call("POST", { owner: true, id: ID(2) }, { raw: t })).status).toBe(401);
    expect((await call("POST", { check: true }, { raw: t.slice(0, -1) + (t.endsWith("0") ? "1" : "0") })).status).toBe(401);
    expect((await call("POST", { check: true }, { raw: t, key: undefined })).status).toBe(401);
    expect((await call("POST", { check: true }, { pw: PW })).status).toBe(401);
  });
});

describe("招待リンク", () => {
  it("管理者だけが作れて、受け取った人の端末が使える。端末の番号は返さない", async () => {
    expect((await call("PUT", { make: { name: "はなこ" } })).status).toBe(401);
    expect((await call("GET")).status).toBe(401);
    const c = await make();
    expect(c).toMatch(/^[2-9A-HJ-NP-Z]{12}$/);
    const r = await call("POST", { invite: c.slice(0, 4) + "-" + c.slice(4, 8).toLowerCase() + "-" + c.slice(8), id: ID(1) });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    const l = await list();
    expect(l.map((x) => [x.code, x.name, x.max, x.off, x.n, x.seen])).toEqual([[c, "はなこ", 6, 0, 1, NOW]]);
    expect(JSON.stringify(l)).not.toContain(ID(1));
  });
  it("メモは空でもよく、使う人には渡さない", async () => {
    const c = await make(""),
      t = await (await call("POST", { invite: c, id: "b".repeat(32) })).text();
    expect(JSON.parse(t)).toEqual({ ok: true });
    const l = (await (await call("GET", undefined, { pw: PW })).json()) as { invites: Inv[] };
    expect(l.invites.map((x) => [x.code, x.name])).toEqual([[c, ""]]);
  });
  it("台数を超えると断る。同じ端末は何度でもよい。30日使わない端末の分は空く", async () => {
    const c = await make("たろう", 2);
    for (const n of [1, 2, 1, 2, 1]) expect((await call("POST", { invite: c, id: ID(n) })).status).toBe(200);
    const f = await call("POST", { invite: c, id: ID(3) });
    expect(f.status).toBe(409);
    expect(await f.json()).toEqual({ error: "full", max: 2 });
    expect((await call("POST", { invite: c, id: ID(1) }, { now: NOW + 20 * DAY })).status).toBe(200);
    expect((await call("POST", { invite: c, id: ID(3) }, { now: NOW + 31 * DAY })).status).toBe(200);
    expect((await call("POST", { invite: c, id: ID(2) }, { now: NOW + 31 * DAY })).status).toBe(409);
    expect((await list(NOW + 31 * DAY))[0].n).toBe(2);
  });
  it("同時に開かれても、台数を超えない", async () => {
    const c = await make("じろう", 3),
      r = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => call("POST", { invite: c, id: ID(n) })));
    expect(r.filter((x) => x.status === 200)).toHaveLength(3);
    expect((await list())[0].n).toBe(3);
  });
  it("止める・戻す・消す", async () => {
    const c = await make();
    await call("POST", { invite: c, id: ID(1) });
    expect((await call("PUT", { code: c, off: true }, { pw: PW })).status).toBe(200);
    expect((await call("POST", { invite: c, id: ID(1) })).status).toBe(410);
    expect((await call("PUT", { code: c, off: false }, { pw: PW })).status).toBe(200);
    expect((await call("POST", { invite: c, id: ID(1) })).status).toBe(200);
    expect((await call("PUT", { code: c, del: true })).status).toBe(401);
    expect((await call("PUT", { code: c, del: true }, { pw: PW })).status).toBe(200);
    expect((await call("POST", { invite: c, id: ID(1) })).status).toBe(404);
    expect((await call("PUT", { code: c, del: true }, { pw: PW })).status).toBe(404);
    expect(await list()).toEqual([]);
  });
  it("でたらめな番号は30回まで。形の違うものは受け付けない", async () => {
    const c = await make();
    for (const b of [{}, { invite: c }, { invite: "ABC", id: ID(1) }, { invite: c, id: "x" }, { owner: true }]) expect((await call("POST", b, { pw: PW })).status).toBe(400);
    for (const m of [{ name: "あ".repeat(21) }, { name: "a", max: 0 }, { name: "a", max: 21 }, { name: "a", max: 1.5 }]) expect((await call("PUT", { make: m }, { pw: PW })).status).toBe(400);
    expect((await call("PUT", { code: c }, { pw: PW })).status).toBe(400);
    for (let i = 0; i < 30; i++) expect((await call("POST", { invite: "ZZZZZZZZZZZ" + "23456789AB"[i % 10], id: ID(1) })).status).toBe(404);
    expect((await call("POST", { invite: c, id: ID(1) })).status).toBe(429);
    expect((await call("POST", { invite: c, id: ID(1) }, { ip: "198.51.100.9" })).status).toBe(200);
  });
  it("作れるのは40本まで。ほかのサイト・ほかの方法は断る", async () => {
    for (let i = 0; i < 40; i++) await make("n" + i);
    expect((await call("PUT", { make: { name: "x" } }, { pw: PW })).status).toBe(409);
    expect((await call("GET", undefined, { pw: PW, origin: "https://evil.example" })).status).toBe(403);
    expect((await call("DELETE", undefined, { pw: PW })).status).toBe(405);
  });
});
