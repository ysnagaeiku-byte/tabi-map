// 課金データを読む鍵（サービス アカウントの JSON）を登録する：npm run billing-key
// ダウンロードのフォルダから鍵のファイルを探し、Cloudflare に GOOGLE_BILLING_KEY として登録したあと、ファイルをゴミ箱へ移す。鍵の中身は画面に出さない
import { readdirSync, readFileSync, statSync, renameSync, existsSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const home = process.env.HOME, dir = join(home, "Downloads"), trash = join(home, ".Trash"), root = dirname(dirname(fileURLToPath(import.meta.url)));
const stop = (m) => { console.log("\n" + m + "\n"); process.exit(1); };
let names; try { names = readdirSync(dir); } catch { stop("「ダウンロード」のフォルダを開けませんでした。ターミナルに、フォルダを見る許可が出ていれば「許可」を押して、もう一度実行してください。"); }
const keys = names.filter((n) => /\.json$/i.test(n)).map((n) => { try { const p = join(dir, n), s = readFileSync(p, "utf8"), k = JSON.parse(s); return k.type === "service_account" && k.private_key && k.client_email ? { p, s, t: statSync(p).mtimeMs } : null; } catch { return null; } }).filter(Boolean).sort((a, b) => b.t - a.t);
if (!keys.length) stop("鍵のファイルが「ダウンロード」に見つかりません。手順4の「JSON」の鍵を作ると、自動で保存されます。");
const k = keys[0];
console.log(`\n見つけた鍵のファイル： ${basename(k.p)}\n保存した日時： ${new Date(k.t).toLocaleString("ja-JP")}${keys.length > 1 ? `\n（ほかに ${keys.length - 1} 個ありますが、いちばん新しいものを使います）` : ""}\n`);
const rl = createInterface({ input: process.stdin, output: process.stdout }), a = (await rl.question("この鍵を登録しますか？ 登録するなら y を入れて Enter： ")).trim().toLowerCase(); rl.close();
if (a !== "y" && a !== "ｙ") stop("登録しませんでした。");
const w = process.env.WRANGLER_BIN ? [process.env.WRANGLER_BIN, []] : ["npx", ["wrangler"]];
const r = spawnSync(w[0], [...w[1], "secret", "put", "GOOGLE_BILLING_KEY"], { cwd: root, input: k.s, stdio: ["pipe", "inherit", "inherit"] });
if (r.status !== 0) stop("登録できませんでした。上の表示を、そのまま Claude に見せてください（鍵の中身は出ていません）。ファイルは残してあります。");
let to = join(trash, basename(k.p)); if (existsSync(to)) to = join(trash, Date.now() + "-" + basename(k.p));
try { renameSync(k.p, to); console.log("\n登録できました。鍵のファイルはゴミ箱へ移しました。ゴミ箱を空にすると、完全に消えます。"); } catch { console.log("\n登録できました。ダウンロードにある鍵のファイルを、ゴミ箱に入れて消してください。"); }
console.log("アプリの 設定 →「今月の費用」を開くと、数時間から1日ほどで「Google の請求データ」に金額が出ます。\n");
