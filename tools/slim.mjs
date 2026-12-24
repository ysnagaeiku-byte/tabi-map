// 公開するファイルを軽くする：スクリプトと見た目の指定（CSS）から、コメントと余分な空白だけを取り除く。
// 変数や関数の名前・処理の中身は変えない（別々のファイルどうしで名前を呼び合っているため）。
// 使い方: node tools/slim.mjs 公開フォルダ esbuildを入れたフォルダ
// 1つでも問題があれば何も書き換えずに終わる（そのまま公開しても動く）。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { createRequire } from 'node:module';
const [dir, lib] = process.argv.slice(2);
const esbuild = createRequire(path.join(path.resolve(lib), 'x.js'))('esbuild');
const slim = (code, loader) => esbuild.transformSync(code, { loader, minifyWhitespace: true, charset: 'utf8', legalComments: 'none', logLevel: 'silent' }).code.trim();
const check = (code, name) => { new vm.Script(code, { filename: name }); return code; };   // 文法の確認だけ（実行はしない）
const out = {}; let before = 0, after = 0;
const put = (name, src, code) => { out[name] = code; before += Buffer.byteLength(src); after += Buffer.byteLength(code); };
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'sw.js')) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8'); put(f, src, check(slim(src, 'js'), f) + '\n');
}
const page = 'index-google.html', html = fs.readFileSync(path.join(dir, page), 'utf8'); let n = 0;
put(page, html, html.replace(/<(script|style)([^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attr, body) => {
  if (/\bsrc=/.test(attr) || !body.trim()) return all; n++;
  const code = slim(body, tag === 'script' ? 'js' : 'css'); if (tag === 'script') check(code, page + '#' + n);
  if (new RegExp('</' + tag, 'i').test(code)) throw new Error('閉じタグが混ざりました: ' + n);
  return `<${tag}${attr}>${code}</${tag}>`;
}));
for (const k of ['__GMAP_KEY__', '__MAPBOX_KEY__', '__FEST_MAP_ID__', '__GOOGLE_CLIENT_ID__', '__FIREBASE_WEB_KEY__']) if (!out[page].includes(k)) throw new Error('キーの差し込み口がなくなりました: ' + k);
for (const f in out) fs.writeFileSync(path.join(dir, f), out[f]);
console.log(`${Object.keys(out).length}ファイル（HTMLの中は${n}か所）: ${Math.round(before / 1024)}KB → ${Math.round(after / 1024)}KB`);
