# アイソクロンマップと、その先の天気の中継

たびマップの「アイソクロンマップ（○分で行ける範囲）」から、[Google の Isochrones API](https://developers.google.com/maps/documentation/isochrones/overview) を呼ぶための Cloudflare Worker です。Google がブラウザーからの直接の呼び出しを避けるよう案内しているため、ここを通します。APIキーは Worker Secret にだけ置き、公開リポジトリ・GitHub Pages・端末には置きません。

```
端末（index-google.html）──地点・移動手段・時間──▶ Worker ──▶ Google Isochrones API
        ◀──────── 時間ごとの多角形 ────────┘  回数の上限を D1 で管理
```

- 端末から受け取るのは地点・移動手段・時間だけ。IPアドレスは、日ごとに変わる値と混ぜたハッシュで回数を数えるためだけに使い、そのままは残しません。地点もログに出しません。
- アイソクロンの結果は Google の規約に合わせて、Worker にも端末にも保存しません。
- ルートの「雪と気温」で、気象庁の時間ごとの予報より先の日に使う予報も、ここから [Weather API](https://developers.google.com/maps/documentation/weather/overview) を呼びます（`src/weather.ts`）。同じ地点（約5kmのます目）の結果は、1日ごとは6時間、1時間ごとは30分だけ D1 に残して使い回し、15分ごとの定期の処理で消します（規約の上限は24時間と1時間）。地点と利用者は結び付けません。
- このフォルダは GitHub Pages に載りません（`.github/workflows/deploy.yml` の許可リスト）。

## API

| メソッド・パス | 内容 |
| --- | --- |
| `POST /api/v1/isochrones` | `{lat,lng,mode,minutes:[30,60]}` → `{items:[{m,c}],miss:[…]}`（`c` は GeoJSON の MultiPolygon の座標） |
| `GET /api/v1/isochrones/limits` | キーが登録済みか・上限・呼び出し元の今日の回数 |
| `POST /api/v1/weather` | `{points:[[lat,lng],…]}`（8地点まで）→ 1日ごと10日分　／　`{hourly:[lat,lng],hours:24\|48\|72}` → 1時間ごと |
| `GET /api/v1/weather/limits` | 使えるか・上限・呼び出し元の今日の回数 |
| `GET /api/v1/caps` | アプリの「Google の1日の上限」の全員の値（端末が6時間に1回読む） |
| `PUT /api/v1/caps` | 同上を変える。`Authorization: Bearer <合言葉>`、`{caps:{route,place,geo,map}}`（0〜999） |
| `GET /api/v1/bill` | 管理者だけ。Google が請求する品目（SKU）ごとの今月と先月の回数、AI の実際の金額、航空券・列車・バスの回数、為替（設定の「今月の費用」） |
| `GET /health` | `{"ok":true,"ready":true}`（`ready` は、キーが登録済みか） |

`mode` は `driving`（60分まで）・`walking`・`cycling`（120分まで）。

エラー：`400 bad_request`、`403 origin`、`422 no_road`、`429 daily_limit｜daily_total｜monthly_total`、`502 upstream_bad`、`503 not_configured｜upstream_auth｜upstream_busy｜upstream_unreachable`。

## 上限（wrangler.jsonc の vars）

| 変数 | 既定 | 内容 |
| --- | --- | --- |
| `DAILY_PER_IP` | 100 | 接続元ごとの1日の回数 |
| `DAILY_TOTAL` | 500 | 全体の1日の回数 |
| `MONTHLY_TOTAL` | 9000 | 全体の1か月の回数 |
| `WX_PER_IP`・`WX_TOTAL`・`WX_MONTH` | 60・400・9000 | 天気の、接続元ごと1日・全体1日・全体1か月の回数（無料枠は月1万回） |

時間1つにつき1回と数えます（Google への問い合わせの数と同じ。失敗した分は数えません）。天気は、1日ごとが1地点1回（10日分）、1時間ごとが24時間分につき1回です。使い回せた分は数えません。

## 今月の費用のもと（`src/bill.ts`）

- 月の区切りは Google の請求と同じ、太平洋時間の1日0時（日本時間の17時。夏は16時）。無料枠もこの時刻に戻ります。2027年1月分から数えます。
- 端末は、品目ごとの1か月の合計を `POST /api/v1/usage` の `gm` に付けて送ります。足し算ではなく大きいほうを残すので、二重に送っても増えません。到達圏と天気は、ここで Google に聞けた分を数えます。
- 残すのは今月と先月だけです（`gmlog`）。自分の記録を消す操作で、一緒に消えます。
- AI・航空券・列車・バスは、それぞれの中継サーバーの D1（`AI_DB`・`FLY_DB`・`TRA_DB`）を読むだけです。
- 為替は、月に1回だけ [Frankfurter](https://frankfurter.dev/)（欧州中央銀行の参考レート）から取ります。

## Google の請求データ（`src/gcp.ts`）
Google Cloud の「課金データのエクスポート」で BigQuery に書き出した、品目（SKU）ごとの実際の回数と金額を読む。端末で数えられない分（無料版の端末、ほかの使い道）も入る。およそ1日おくれる。

- 読むのは6時間に1回。1回に読む量の上限は100MB（BigQuery の無料枠は月1TiB）。だめだったときは、前の中身を残したまま15分ごとにやり直す
- 控え（conf の `bq`）には、月・品目・回数・金額だけを残す。表の名前（請求先の番号が入っている）とプロジェクトの名前は、控えにも返事にもログにも出さない
- 状態：`none` 鍵が無い／`table` 書き出しがまだ届いていない／`key` 鍵が使えない／`role` 権限が足りない／`api` BigQuery API が無効／`net` 通信など／`ok`

用意すること（どれも Google Cloud の画面で行う）
1. お支払い → 課金データのエクスポート → 「標準の使用料金」の設定を編集。データセットを新しく作る（場所は**マルチリージョンの US**。前の月の分からさかのぼって入る。表の有効期限は付けない）
2. IAM と管理 → サービス アカウントを作る。役割は「BigQuery データ閲覧者」と「BigQuery ジョブユーザー」の2つだけ
3. そのサービス アカウントの「鍵」→ JSON の鍵を作る（ファイルが保存される）
4. 登録して、保存されたファイルを消す
   ```bash
   npx wrangler secret put GOOGLE_BILLING_KEY < 保存されたファイル.json
   ```

## キーの登録

1. Google Cloud の「APIとサービス」で **Isochrones API** と **Weather API** を有効にする
2. 「認証情報」でAPIキーを新しく作り、「APIの制限」で Isochrones API と Weather API だけを選ぶ（地図用のキーはウェブサイトの制限があるので、ここでは使えません）
3. 次を実行して、キーを貼る（画面には出ません）

```sh
cd iso-worker
npx wrangler secret put GOOGLE_ISO_KEY
```

## 全員の上限を変えるための合言葉

設定画面の「Google の1日の上限」→「全員」で使います。12文字以上の合言葉を自分で決めて、次を実行し、貼り付けます（画面には出ません）。登録するまで、だれも変えられません。

```sh
cd iso-worker
npx wrangler secret put ADMIN_KEY
```

## 開発

```sh
npm ci
npm test            # 自動テスト（Google は呼ばずに差し替え）
npm run typecheck
npm run db:prod     # D1 の表を作る（最初だけ）
npx wrangler deploy
```
