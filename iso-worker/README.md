# アイソクロンマップの中継

たびマップの「アイソクロンマップ（○分で行ける範囲）」から、[Google の Isochrones API](https://developers.google.com/maps/documentation/isochrones/overview) を呼ぶための Cloudflare Worker です。Google がブラウザーからの直接の呼び出しを避けるよう案内しているため、ここを通します。APIキーは Worker Secret にだけ置き、公開リポジトリ・GitHub Pages・端末には置きません。

```
端末（index-google.html）──地点・移動手段・時間──▶ Worker ──▶ Google Isochrones API
        ◀──────── 時間ごとの多角形 ────────┘  回数の上限を D1 で管理
```

- 端末から受け取るのは地点・移動手段・時間だけ。IPアドレスは、日ごとに変わる値と混ぜたハッシュで回数を数えるためだけに使い、そのままは残しません。地点もログに出しません。
- 結果は Google の規約に合わせて、Worker にも端末にも保存しません。
- このフォルダは GitHub Pages に載りません（`.github/workflows/deploy.yml` の許可リスト）。

## API

| メソッド・パス | 内容 |
| --- | --- |
| `POST /api/v1/isochrones` | `{lat,lng,mode,minutes:[30,60]}` → `{items:[{m,c}],miss:[…]}`（`c` は GeoJSON の MultiPolygon の座標） |
| `GET /api/v1/isochrones/limits` | キーが登録済みか・上限・呼び出し元の今日の回数 |
| `GET /health` | `{"ok":true,"ready":true}`（`ready` は、キーが登録済みか） |

`mode` は `driving`（60分まで）・`walking`・`cycling`（120分まで）。

エラー：`400 bad_request`、`403 origin`、`422 no_road`、`429 daily_limit｜daily_total｜monthly_total`、`502 upstream_bad`、`503 not_configured｜upstream_auth｜upstream_busy｜upstream_unreachable`。

## 上限（wrangler.jsonc の vars）

| 変数 | 既定 | 内容 |
| --- | --- | --- |
| `DAILY_PER_IP` | 100 | 接続元ごとの1日の回数 |
| `DAILY_TOTAL` | 500 | 全体の1日の回数 |
| `MONTHLY_TOTAL` | 9000 | 全体の1か月の回数 |

時間1つにつき1回と数えます（Google への問い合わせの数と同じ。失敗した分は数えません）。

## キーの登録

1. Google Cloud の「APIとサービス」で **Isochrones API** を有効にする
2. 「認証情報」でAPIキーを新しく作り、「APIの制限」で Isochrones API だけを選ぶ（地図用のキーはウェブサイトの制限があるので、ここでは使えません）
3. 次を実行して、キーを貼る（画面には出ません）

```sh
cd iso-worker
npx wrangler secret put GOOGLE_ISO_KEY
```

## 開発

```sh
npm ci
npm test            # 自動テスト（Google は呼ばずに差し替え）
npm run typecheck
npm run db:prod     # D1 の表を作る（最初だけ）
npx wrangler deploy
```
