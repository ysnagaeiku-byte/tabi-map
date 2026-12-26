# 航空券検索の中継

たびマップ（Google版）の「航空券」タブから、運賃のAPI（いまは [Ignav](https://ignav.com/)）を呼ぶための Cloudflare Worker です。APIキーは Worker Secret にだけ置き、公開リポジトリ・GitHub Pages・端末には置きません。

```
端末（flight-search.js）──区間・日付・人数──▶ Worker ──▶ 運賃API
        ◀── アプリ共通の形に直した便・運賃 ──┘  回数の上限と、短い時間の結果の使い回しを D1 で管理
```

- 端末から受け取るのは区間・日付・人数・客室だけ。IPアドレスは、日ごとに変わる値と混ぜたハッシュで回数を数えるためだけに使い、そのままは残しません。
- 運賃の形はアプリ共通（`src/types.ts`）。APIを替えるときは、`src/ignav.ts` と同じ `Provider` の形のファイルを足し、`src/app.ts` で差し替えます。端末側は直さなくて済みます。
- このフォルダは GitHub Pages に載りません（`.github/workflows/deploy.yml` の許可リスト）。

## API

| メソッド・パス | 内容 |
| --- | --- |
| `POST /api/v1/flights/search` | `{from,to,date,ret?,adults?,children?,cabin?,direct?}` → 便と運賃（安い順） |
| `POST /api/v1/flights/calendar` | `{from,to,start,end,stay?,…}` → 日ごとのいちばん安い運賃（31日まで） |
| `POST /api/v1/flights/links` | `{id}` → 予約先の一覧 |
| `GET /api/v1/flights/limits` | 上限と、呼び出し元の今日の回数（設定画面に出す） |
| `GET /health` | `{"ok":true,"ready":true}`（`ready` は、キーが登録済みか） |

エラー：`400 bad_request`、`403 origin`、`410 gone`（便の情報が古い）、`422 unsupported`、`429 daily_limit｜daily_total｜monthly_total`、`503 not_configured｜upstream_*`。

## 上限（wrangler.jsonc の vars）

| 変数 | 既定 | 内容 |
| --- | --- | --- |
| `DAILY_PER_IP` | 100 | 接続元ごとの1日の回数 |
| `DAILY_TOTAL` | 500 | 全体の1日の回数 |
| `MONTHLY_TOTAL` | 1000 | 全体の1か月の回数（使いすぎを防ぐ） |

Ignav の無料分は、アカウントにつき最初の1,000回だけです（毎月は戻りません。[料金](https://ignav.com/pricing)）。使い切ると、支払い方法を登録するまで止まります。登録すると、1,000回につき2ドルです。

数えるのは、運賃APIへ実際に問い合わせた分だけ（使い回した結果と失敗は数えない）。日付は日本時間で切り替わります。

## 動かし方

```sh
cd flight-worker
npm ci
npx wrangler d1 create tabimap-flight --location=apac   # 表示された database_id を wrangler.jsonc に書く
npm run db:prod
npx wrangler deploy
npx wrangler secret put IGNAV_API_KEY                   # キーを貼る（画面には出ない）
```

キーを替えるときも、最後の1行をもう一度実行するだけです。

## 開発

```sh
npm test            # 自動テスト（運賃APIは呼ばずに差し替え）
npm run typecheck
```
