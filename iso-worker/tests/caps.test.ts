import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { handle, type Env } from "../src/app";

const NOW = Date.UTC(2026, 11, 26, 3, 0),
  PROD = "https://ysnagaeiku-byte.github.io",
  PW = "ためしの合言葉-1234567890";
const E = (o: Partial<Env> = {}): Env => ({ ...(env as unknown as Env), ADMIN_KEY: PW, ...o });
const C = { route: 30, place: 50, geo: 40, map: 20 };
const call = (method: string, body?: unknown, pw: string | null = PW, o: { ip?: string; origin?: string; e?: Partial<Env>; now?: number } = {}) => {
  const h: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "203.0.113.5", Origin: o.origin ?? PROD };
  if (pw !== null) h.Authorization = "Bearer " + encodeURIComponent(pw);
  return handle(new Request("https://iso.test/api/v1/caps", { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), E(o.e), o.now ?? NOW);
};
beforeEach(async () => {
  await env.DB.batch(["usage", "salt", "conf"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});

describe("全員の上限", () => {
  it("初めは空。合言葉があれば変えられ、だれでも読める", async () => {
    expect(await (await call("GET", undefined, null)).json()).toEqual({ caps: null, free: null, ready: true });
    expect((await call("PUT", { caps: C })).status).toBe(200);
    expect(await (await call("GET", undefined, null, { ip: "198.51.100.9" })).json()).toEqual({ caps: C, free: null, ready: true });
    expect((await call("PUT", { caps: { ...C, route: 0 } })).status).toBe(200);
    expect(((await (await call("GET")).json()) as { caps: typeof C }).caps.route).toBe(0);
  });
  it("合言葉が無い・違う・未登録・短すぎるときは変えられない", async () => {
    expect((await call("PUT", { caps: C }, null)).status).toBe(401);
    expect((await call("PUT", { caps: C }, "ちがう")).status).toBe(401);
    expect((await call("PUT", { caps: C }, "", { e: { ADMIN_KEY: undefined } })).status).toBe(503);
    expect((await call("PUT", { caps: C }, "short", { e: { ADMIN_KEY: "short" } })).status).toBe(503);
    expect(await (await call("GET", undefined, null, { e: { ADMIN_KEY: undefined } })).json()).toEqual({ caps: null, free: null, ready: false });
  });
  it("間違いは接続元ごとに10回まで。その後は、正しい合言葉でも翌日まで断る", async () => {
    for (let i = 0; i < 10; i++) expect((await call("PUT", { caps: C }, "x" + i)).status).toBe(401);
    expect((await call("PUT", { caps: C })).status).toBe(429);
    expect((await call("PUT", { caps: C }, PW, { ip: "198.51.100.9" })).status).toBe(200);
    expect((await call("PUT", { caps: C }, PW, { now: NOW + 864e5 })).status).toBe(200);
  });
  it("間違いは全体で100回まで", async () => {
    for (let i = 0; i < 100; i++) await call("PUT", { caps: C }, "x", { ip: "198.51.100." + (i % 50) });
    expect((await call("PUT", { caps: C }, PW, { ip: "192.0.2.7" })).status).toBe(429);
  });
  it("数字の範囲・種類が違うものは受け付けない", async () => {
    for (const b of [{}, { caps: null }, { caps: [] }, { caps: { ...C, route: -1 } }, { caps: { ...C, route: 1000 } }, { caps: { ...C, route: 1.5 } }, { caps: { ...C, route: "30" } }, { caps: { route: 1 } }, { caps: { ...C, x: 1 } }])
      expect((await call("PUT", b)).status).toBe(400);
    expect(((await (await call("GET")).json()) as { caps: unknown }).caps).toBeNull();
  });
  it("無料版の上限は、通常版の上限と別に持つ", async () => {
    const F = { route: 3, place: 0, geo: 0, map: 6 };
    expect((await call("PUT", { free: F })).status).toBe(200);
    expect(await (await call("GET", undefined, null)).json()).toEqual({ caps: null, free: F, ready: true });
    expect((await call("PUT", { caps: C })).status).toBe(200);
    expect(await (await call("GET", undefined, null)).json()).toEqual({ caps: C, free: F, ready: true });
    expect((await call("PUT", { caps: C, free: F })).status).toBe(400);
    expect((await call("PUT", { free: F }, "ちがう")).status).toBe(401);
  });
  it("ほかのサイトからは読めず、変えられない。ほかの方法も断る", async () => {
    expect((await call("PUT", { caps: C }, PW, { origin: "https://evil.example" })).status).toBe(403);
    expect((await call("GET", undefined, null, { origin: "https://evil.example" })).status).toBe(403);
    expect((await call("DELETE")).status).toBe(405);
  });
});
