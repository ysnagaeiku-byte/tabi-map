# 旅行アドバイザーの中継（AI相談）

たびマップ（Google版）の「AI相談」から Claude（Haiku 5.5）を呼ぶための Cloudflare Worker です。Anthropic の API キーは Worker Secret にだけ置き、公開リポジトリ・GitHub Pages・端末には置きません。

```
端末（ai-advisor.js）──POST 会話＋アクセスキー──▶ Worker ──▶ Claude API（claude-haiku-5-5）
   │  ツールを実行（施設検索・所要時間・飛行機・ピン・行程の編集）      │  モデル・システムプロンプト・ツール定義は Worker が決める
   └──────────── tool_result を付けて再送 ◀────────────────┘  1日の回数・金額の上限を D1 で数える
```

- 会話は端末が持ち、毎回全体を送ります（Worker は会話を保存しません。D1 には日付ごとの回数・トークン数・概算金額だけ）。
- ツールは端末で動きます。施設検索と所要時間は、地図と同じ Google のキー（端末側）を使います。
- このフォルダは GitHub Pages に載りません（公開は許可リストの地図資産のみ。`.github/workflows/deploy.yml`）。

## API

| メソッド・パス | 内容 |
| --- | --- |
| `POST /api/v1/advise` | `{messages}` を受け取り、Claude に1回問い合わせて `{content, stop_reason, stop_details, remaining}` を返す |
| `GET /api/v1/me` | このキー（または接続元）の今日の回数と上限 |
| `OPTIONS /api/v1/*` | 許可した Origin のプリフライトだけ 204 |
| `GET /health` | `{"ok":true}` |

エラー：`401 key_required｜unauthorized`、`403 origin`、`400 bad_request`（会話の形が不正）、`413 too_large`、`429 daily_limit｜daily_budget`、`503 not_configured｜upstream_*`。

## 使える人と上限（wrangler.jsonc の vars）

| 変数 | 既定 | 内容 |
| --- | --- | --- |
| `ACCESS_MODE` | `key` | `key`＝アクセスキーを持つ端末だけ。`open`＝誰でも（キーのない端末は接続元ごとに数える） |
| `DAILY_REQUESTS_PER_KEY` | 300 | キーごとの1日の呼び出し回数（1回の相談はツールの往復で3〜6回） |
| `DAILY_REQUESTS_PER_IP` | 40 | `open` のとき、キーのない接続元ごとの1日の回数 |
| `DAILY_BUDGET_USD` | 3 | 全体の1日の上限（Haiku 5.5 の単価 $0.10／$0.50 per 1M トークンで概算） |
| `EFFORT` | `low` | 考える深さ（`low`｜`medium`｜`high`） |

日付は日本時間で切り替わります。

### 誰でも使えるように切り替えるとき

1. `wrangler.jsonc` の `ACCESS_MODE` を `"open"` にして `npx wrangler deploy`。必要なら `DAILY_REQUESTS_PER_IP`・`DAILY_BUDGET_USD` を見直す。
2. `ai-advisor.js` の `OPEN_TO_ALL` を `true` にして push（キーのない端末にも「AI」ボタンが出る）。
3. 配ったアクセスキーはそのまま使えます（キーの上限で数える）。

## 初めて動かすとき（本番）

Node.js 24 と wrangler（`npx wrangler login` 済み）が要ります。

```sh
cd advisor-worker
npm ci
npx wrangler d1 create tabimap-advisor --location=apac   # 表示された database_id を wrangler.jsonc に書く
npm run db:prod                                          # 利用量の表を作る
npx wrangler deploy                                      # URL は https://tabimap-advisor.<アカウント>.workers.dev
npx wrangler secret put ANTHROPIC_API_KEY                # Claude Console で作った API キーを貼る（画面には出ない）
npm run keys -- add 自分                                  # アクセスキーを作り、ハッシュを Secret に登録
npm run keys -- add 家族
```

`advisor-worker/.secrets/setup.html` を開き、使う端末でその人のリンクを開くと、アクセスキーが端末に保存されて「AI」ボタンが出ます（リンクにキーが入っているので、ファイルは人に渡さない）。

- キーの取り消し：`npm run keys -- remove 家族`（Secret が更新され、すぐ使えなくなる）
- Worker の URL を変えたときは `ai-advisor.js` の `API_DEFAULT` を直す（端末ごとに試すなら localStorage の `tabi_ai_api`）。

## 開発

```sh
npm test            # 自動テスト（Workers 実行環境＋ローカル D1。Claude は呼ばずに差し替え）
npm run typecheck
npm run db:local && npm run keys -- local && npm run dev   # http://127.0.0.1:8788（.dev.vars に自分の API キーを入れたときだけ実際に呼ぶ）
```

システムプロンプトは `src/prompt.ts`、ツール定義は `src/tools.ts`。どちらも毎回同じ文面にして、プロンプトキャッシュを効かせています（日時など毎回変わる値は端末が `<context>` として相談文の先頭に付ける）。

## 版

| もの | 版 |
| --- | --- |
| @anthropic-ai/sdk | 1.20.0 |
| wrangler / workerd | 4.151.0 / 1.20261012.1（`compatibility_date` 2026-10-12） |
| vitest / @cloudflare/vitest-plugin | 4.1.11 / 1.4.2 |
| モデル | `claude-haiku-5-5` |
