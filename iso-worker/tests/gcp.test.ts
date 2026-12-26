import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handle, type Env } from "../src/app";
import { bqCron, bqOf, type Bq } from "../src/gcp";

const NOW = Date.UTC(2026, 11, 28, 3),
  PW = "ためしの合言葉-1234567890",
  TABLE = "gcp_billing_export_v1_0A1B2C_3D4E5F_678901";
let KEY = "",
  pub: CryptoKey;
beforeAll(async () => {
  const k = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair,
    der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", k.privateKey)) as ArrayBuffer);
  pub = k.publicKey;
  KEY = JSON.stringify({ type: "service_account", project_id: "tabi-map-123", client_email: "x@tabi-map-123.iam.gserviceaccount.com", token_uri: "https://evil.example/token", private_key: "-----BEGIN PRIVATE KEY-----\n" + btoa(String.fromCharCode(...der)).replace(/(.{64})/g, "$1\n") + "\n-----END PRIVATE KEY-----\n" });
});
const E = (x: Partial<Env> = {}): Env => ({ ...(env as unknown as Env), ADMIN_KEY: PW, GOOGLE_BILLING_KEY: KEY, ...x });
const row = (...v: (string | null)[]) => ({ f: v.map((x) => ({ v: x })) });
interface O {
  token?: Response;
  ds?: unknown;
  tb?: unknown;
  q?: Response | unknown;
}
/** Google の模擬。呼んだ順に残す */
function google(o: O = {}) {
  const log: { url: string; init: RequestInit }[] = [];
  const get = (async (u: string, init: RequestInit = {}) => {
    log.push({ url: String(u), init });
    const p = new URL(String(u)),
      as = (x: unknown) => (x instanceof Response ? x.clone() : Response.json(x));
    if (p.host === "oauth2.googleapis.com") return o.token?.clone() ?? Response.json({ access_token: "T", expires_in: 3599 });
    if (p.pathname.endsWith("/datasets")) return as(o.ds ?? { datasets: [{ datasetReference: { datasetId: "other" }, location: "US" }, { datasetReference: { datasetId: "billing" }, location: "US" }] });
    if (p.pathname.endsWith("/tables")) return as(o.tb ?? (p.pathname.includes("/billing/") ? { tables: [{ tableReference: { tableId: "gcp_billing_export_resource_v1_0A1B2C_3D4E5F_678901" } }, { tableReference: { tableId: TABLE } }] } : {}));
    return as(o.q ?? { jobComplete: true, rows: [row("202612", "6EBD-08E5-319A", "Routes: Compute Routes Enterprise", "Routes API", "false", "1240.0", "583.02", "1798340400"), row("202612", "D63D-5CC5-302A", "Atmosphere Data", "Places API", "false", "900", "0", "1798336800"), row("202611", "", "Tax", "Invoice", "true", "0", "58.3", null)] });
  }) as unknown as typeof fetch;
  return { get, log };
}
const conf = async () => (await env.DB.prepare("SELECT v FROM conf WHERE k = 'bq'").first<{ v: string }>())?.v ?? "";
beforeEach(async () => {
  await env.DB.batch(["conf", "usage", "salt"].map((t) => env.DB.prepare("DELETE FROM " + t)));
});

describe("Google の請求データ", () => {
  it("鍵で署名し、書き出しの表をさがして、品目ごとの回数と円を控える", async () => {
    const g = google();
    await bqCron(E(), NOW, g.get);
    const b = await bqOf(E());
    expect(b).toMatchObject({ st: "ok", at: NOW, upto: 1798340400_000 });
    expect(b.rows).toEqual([
      { m: "2026-12", id: "6EBD-08E5-319A", sku: "Routes: Compute Routes Enterprise", svc: "Routes API", t: 0, n: 1240, yen: 583.02 },
      { m: "2026-12", id: "D63D-5CC5-302A", sku: "Atmosphere Data", svc: "Places API", t: 0, n: 900, yen: 0 },
      { m: "2026-11", id: "", sku: "Tax", svc: "Invoice", t: 1, n: 0, yen: 58.3 },
    ]);
    // 鍵の中の行き先は使わず、決まった所にだけ送る。読むだけの権限で、1時間だけ
    expect(g.log[0].url).toBe("https://oauth2.googleapis.com/token");
    const [h, p, s] = String((g.log[0].init.body as URLSearchParams).get("assertion")).split("."),
      un = (x: string) => Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
      claim = JSON.parse(new TextDecoder().decode(un(p)));
    expect(claim).toEqual({ iss: "x@tabi-map-123.iam.gserviceaccount.com", scope: "https://www.googleapis.com/auth/bigquery.readonly", aud: "https://oauth2.googleapis.com/token", iat: NOW / 1000, exp: NOW / 1000 + 3600 });
    expect(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pub, un(s), new TextEncoder().encode(h + "." + p))).toBe(true);
    // 読む量に上限を付け、月は値として渡す
    const q = JSON.parse(String(g.log.at(-1)!.init.body));
    expect(q).toMatchObject({ useLegacySql: false, maximumBytesBilled: "104857600", location: "US" });
    expect(q.query).toContain("`tabi-map-123.billing." + TABLE + "`");
    expect(q.queryParameters.map((x: { parameterValue: { value: string } }) => x.parameterValue.value)).toEqual(["202612", "202611", "162"]);
  });
  it("6時間は読み直さない。鍵が無ければ何もしない", async () => {
    const g = google();
    await bqCron(E(), NOW, g.get);
    const n = g.log.length;
    await bqCron(E(), NOW + 5.9 * 3600_000, g.get);
    expect(g.log.length).toBe(n);
    await bqCron(E(), NOW + 6.1 * 3600_000, g.get);
    expect(g.log.length).toBe(n * 2);
    const z = google();
    await bqCron(E({ GOOGLE_BILLING_KEY: undefined }), NOW + 9e7, z.get);
    expect(z.log.length).toBe(0);
    expect((await bqOf(E({ GOOGLE_BILLING_KEY: undefined }))).st).toBe("none");
  });
  it("うまくいかないわけを区別し、前の中身は残す。次の定期の処理でもう一度", async () => {
    await bqCron(E(), NOW, google().get);
    const later = NOW + 7 * 3600_000,
      st = async (o: O, x: Partial<Env> = {}) => {
        await bqCron(E(x), later, google(o).get);
        const b = await bqOf(E(x));
        expect(b.rows.length).toBe(3);
        expect(b.at).toBe(NOW);
        return b.st;
      },
      err = (code: number, reason: string) => Response.json({ error: { code, message: "project tabi-map-123 secret", errors: [{ reason }] } }, { status: code });
    expect(await st({}, { GOOGLE_BILLING_KEY: "{こわれた" })).toBe("key");
    expect(await st({}, { GOOGLE_BILLING_KEY: JSON.stringify({ project_id: "tabi-map-123", client_email: "a", private_key: "AAAA" }) })).toBe("key");
    expect(await st({ token: Response.json({ error: "invalid_grant" }, { status: 400 }) })).toBe("key");
    expect(await st({ ds: err(403, "accessNotConfigured") })).toBe("api");
    expect(await st({ q: err(403, "accessDenied") })).toBe("role");
    expect(await st({ ds: {} })).toBe("table");
    expect(await st({ tb: { tables: [] } })).toBe("table");
    expect(await st({ q: err(500, "backendError") })).toBe("net");
    expect(await st({ q: { jobComplete: false } })).toBe("net");
    const g = google();
    await bqCron(E(), later, g.get);
    expect(await bqOf(E())).toMatchObject({ st: "ok", at: later });
  });
  it("請求先の番号・鍵・プロジェクトの名前は、控えにも返事にも出ない。見られるのは管理者だけ", async () => {
    await bqCron(E(), NOW, google().get);
    const h = (pw?: string) => handle(new Request("https://iso.test/api/v1/bill", { headers: { Origin: "https://ysnagaeiku-byte.github.io", "CF-Connecting-IP": "203.0.113.9", ...(pw ? { Authorization: "Bearer " + encodeURIComponent(pw) } : {}) } }), E(), NOW);
    expect((await h()).status).toBe(401);
    const t = await (await h(PW)).text();
    expect((JSON.parse(t) as { bq: Bq }).bq.rows.length).toBe(3);
    for (const x of [t, await conf()]) for (const w of ["0A1B2C", "tabi-map-123", "PRIVATE", "gserviceaccount"]) expect(x).not.toContain(w);
  });
});
