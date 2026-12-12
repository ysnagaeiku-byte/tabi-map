#!/usr/bin/env node
// 旅行アドバイザーのアクセスキー（端末に入れる合言葉）を作り、Worker にはハッシュだけを渡す。
// 実キーは advisor-worker/.secrets/（gitignore 済み・権限600）にだけ保存し、画面・ログには出さない。
//
//   node scripts/make-keys.mjs add 自分         「自分」のキーを作る（あれば作り直す）→ Secret を更新
//   node scripts/make-keys.mjs remove 家族      「家族」のキーを取り消す → Secret を更新
//   node scripts/make-keys.mjs list             ラベルの一覧（キーは出さない）
//   node scripts/make-keys.mjs upload           今のキー一覧と接続元ハッシュ用の塩を Secret に登録し直す
//   node scripts/make-keys.mjs local            ローカル開発用（.dev.vars の ACCESS_KEYS_JSON を書き換える）
//   --no-upload                                 Secret の登録をしない
//
// 端末への入れ方：.secrets/setup.html を開き、端末ごとのリンクをその端末で開く（#ai= でキーが保存され、URLからは消える）。
// Anthropic の API キーはこのスクリプトでは扱わない（npx wrangler secret put ANTHROPIC_API_KEY で各自登録）。

import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SECRETS = path.join(ROOT, ".secrets");
const MAP_URL = "https://ysnagaeiku-byte.github.io/tabi-map/index-google.html";
const LOCAL_MAP_URL = "http://127.0.0.1:8790/index-google.html";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const newKey = () => randomBytes(32).toString("base64url"); // 43文字

function fail(msg) {
  console.error("エラー: " + msg);
  process.exit(1);
}
function writePrivate(file, text) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, text, { mode: 0o600 });
  chmodSync(file, 0o600);
}
function load(file) {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { keys: {}, salt: "" };
}
function hashes(state) {
  return JSON.stringify(Object.fromEntries(Object.entries(state.keys).map(([l, k]) => [l, sha(k)])));
}
function putSecret(name, value) {
  const r = spawnSync("npx", ["wrangler", "secret", "put", name], { cwd: ROOT, input: value, stdio: ["pipe", "inherit", "inherit"] });
  if (r.status !== 0) fail(name + " の登録に失敗しました（npx wrangler login 済みか、Worker を一度 deploy したかを確認）");
}
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]);
function writeSetup(file, state, base) {
  const rows = Object.entries(state.keys)
    .map(([l, k]) => `<tr><th>${esc(l)}</th><td><a href="${esc(base)}#ai=${esc(k)}">この端末で開く</a></td><td><button type="button" onclick="navigator.clipboard.writeText('${esc(k)}').then(()=>this.textContent='コピーしました')">キーをコピー</button></td></tr>`)
    .join("\n");
  writePrivate(
    file,
    `<!doctype html><meta charset="utf-8"><title>AI旅行プランナー 端末の設定</title>
<style>body{font:15px/1.6 sans-serif;margin:24px;max-width:640px}th{text-align:left;padding:6px 14px 6px 0}td{padding:6px 14px 6px 0}button{font:inherit;padding:4px 10px}</style>
<h1>AI旅行プランナー 端末の設定</h1>
<p>使う端末で、その人のリンクを開いてください。アクセスキーが端末に保存され、アドレスからは消えます。このファイルは人に渡さないでください（リンクにキーが入っています）。</p>
<p>スマートフォン：リンクを AirDrop やメッセージで自分のスマートフォンに送り、Safari などで開いてください。ホーム画面に追加したアプリで使うときは、「キーをコピー」したキーを、アプリの設定（右上の調整ボタン）→「AI旅行プランナー」に貼り付けて保存してください（ホーム画面のアプリは、ブラウザと保存場所が別です）。</p>
<table>${rows || "<tr><td>キーがありません</td></tr>"}</table>
`,
  );
}

const args = process.argv.slice(2);
const upload = !args.includes("--no-upload");
const [cmd, label] = args.filter((a) => !a.startsWith("--"));

if (cmd === "local") {
  const file = path.join(SECRETS, "local.json");
  const st = load(file);
  if (!Object.keys(st.keys).length) st.keys["ローカル"] = newKey();
  writePrivate(file, JSON.stringify(st, null, 2));
  const dv = path.join(ROOT, ".dev.vars");
  let text = existsSync(dv) ? readFileSync(dv, "utf8") : readFileSync(path.join(ROOT, ".dev.vars.example"), "utf8");
  text = text.replace(/^ACCESS_KEYS_JSON=.*$/m, "ACCESS_KEYS_JSON=" + hashes(st));
  writePrivate(dv, text);
  writeSetup(path.join(SECRETS, "local-setup.html"), st, LOCAL_MAP_URL);
  console.log("ローカル用のキーを作りました: .secrets/local-setup.html（.dev.vars を更新）");
  process.exit(0);
}

const file = path.join(SECRETS, "production.json");
const st = load(file);
if (!st.salt) st.salt = randomBytes(24).toString("base64url");

if (cmd === "add") {
  if (!label || label.length > 40 || /["\\]/.test(label)) fail("ラベル（40字以内）を指定してください。例: add 自分");
  st.keys[label] = newKey();
} else if (cmd === "remove") {
  if (!label || !(label in st.keys)) fail("そのラベルのキーはありません");
  delete st.keys[label];
} else if (cmd === "list") {
  console.log(Object.keys(st.keys).join("\n") || "（なし）");
  process.exit(0);
} else if (cmd !== "upload") {
  fail("add <ラベル> / remove <ラベル> / list / upload / local のどれかを指定してください");
}

writePrivate(file, JSON.stringify(st, null, 2));
writeSetup(path.join(SECRETS, "setup.html"), st, MAP_URL);
if (upload) {
  putSecret("ACCESS_KEYS_JSON", hashes(st));
  putSecret("IP_HASH_SALT", st.salt);
}
console.log(`キー ${Object.keys(st.keys).length} 件。端末への入れ方: advisor-worker/.secrets/setup.html` + (upload ? "（Secret 登録済み）" : "（Secret は未登録）"));
