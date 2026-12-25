# 列車・バス検索の中継

たびマップ（Google版・鉄道マップ）の「列車・バス」から、経路検索のAPIを呼ぶための Cloudflare Worker です。APIキーは Worker Secret にだけ置き、公開リポジトリ・GitHub Pages・端末には置きません。

```
端末（transit-search.js）──出発・到着・日時・条件──▶ Worker ──▶ 提供元（列車／バスで別々）
          ◀── アプリ共通の形に直した経路・運賃 ──┘  回数の上限と、短い時間の結果の使い回しを D1 で管理
```

| | いまの提供元 | 料金 | キー |
| --- | --- | --- | --- |
| 列車 | NAVITIME Route(totalnavi)（RapidAPI） | 無料枠 月500回 | `RAPIDAPI_KEY` |
| バス | [Transit API](https://api.transit.ls8h.com/)（非公式・オープンデータの時刻表） | 無料 | なし |
| 運行情報（都営） | [公共交通オープンデータセンター](https://www.odpt.org/)の公開用の窓口（CC BY 4.0） | 無料 | なし |
| 運行情報（東京メトロ） | 公共交通オープンデータセンター（開発者登録が必要） | 無料 | `ODPT_KEY` |

- 端末から受け取るのは、出発・到着の場所と日時・条件だけ。IPアドレスは、日ごとに変わる値と混ぜたハッシュで回数を数えるためだけに使い、そのままは残しません。
- NAVITIME の結果は、規約に合わせて保存も使い回しもしません（`cache: 0`）。端末側も、結果を保存せず、現在地を追っている間は地図に線を出しません。
- NAVITIME（RapidAPI版）の時刻は、平均の待ち時間から計算した**目安**です（時刻表の時刻ではない）。端末側は `real: false` を見て「目安」と出します。
- このフォルダは GitHub Pages に載りません（`.github/workflows/deploy.yml` の許可リスト）。

## サービスを差し替える

`wrangler.jsonc` の `TRAIN_PROVIDER`・`BUS_PROVIDER` を書き換えて `npx wrangler deploy` するだけです。端末側は直しません。

| 名前 | 使えるもの | ファイル |
| --- | --- | --- |
| `navitime` | 列車 | `src/navitime.ts` |
| `transit-ls8h` | バス・列車 | `src/transit-ls8h.ts` |

新しいサービスを足すときは、`src/types.ts` の `Provider` の形のファイルを1つ作り、`src/providers.ts` の一覧に入れます。`real`（時刻表の時刻か）・`official`（公式のデータか）・`credit`（出典の表示）を返すと、画面の注意書きも自動で変わります。

`transit-ls8h` は列車の検索もできますが、元のデータに鉄道会社の時刻表を集めたものが含まれるため、使っていません。

## API

| メソッド・パス | 内容 |
| --- | --- |
| `POST /api/v1/transit/search` | `{kind,from,to,at,by,avoid?,direct?}` → 経路の一覧（`kind` は `train`／`bus`、`by` は `dep`／`arr`、`avoid` は使わないもの：列車 `shinkansen,ltd,air,shuttle`、バス `route,highway,night,airport`） |
| `GET /api/v1/transit/suggest?q=` | バス停・駅の候補 |
| `GET /api/v1/transit/status?lines=Toei.Asakusa,TokyoMetro.Ginza` | 運行情報。路線ごとに `ok`（平常）・`ng`（遅れなど。状態と文つき）・`na`（いまの情報がない）。`ready` は会社ごとに使える状態か |
| `GET /api/v1/transit/limits` | 上限と、呼び出し元の今日の回数（設定画面に出す） |
| `GET /health` | `{"ok":true,"train":true,"bus":true,"metro":false}`（それぞれ、使える状態か） |

エラー：`400 bad_request`、`403 origin`、`429 daily_limit｜daily_total｜monthly_total`、`503 not_configured`、ほかに提供元の不調。

## 上限（wrangler.jsonc の vars）

| | 1人あたり・1日 | 全体・1日 | 全体・1か月 |
| --- | --- | --- | --- |
| 列車 | `TRAIN_PER_IP` 30 | `TRAIN_TOTAL` 100 | `TRAIN_MONTH` 480 |
| バス | `BUS_PER_IP` 100 | `BUS_TOTAL` 1000 | `BUS_MONTH` 15000 |

日付は日本時間で切り替わります。RapidAPI の1か月は契約した日から数えるので、こちらの月初めとはずれます。

## 動かし方

```sh
cd transit-worker
npm ci
npx wrangler d1 create tabimap-transit --location=apac   # 表示された database_id を wrangler.jsonc に書く
npm run db:prod
npx wrangler deploy
npx wrangler secret put RAPIDAPI_KEY                     # キーを貼る（画面には出ない）
```

東京メトロの運行情報を使うときは、[開発者サイト](https://developer.odpt.org/)で登録して受け取ったアクセストークンを入れます。

```sh
npx wrangler secret put ODPT_KEY                         # トークンを貼る（画面には出ない）
```

運行情報は、会社ごとに1分に1回までしか取り寄せません（使う人が増えても変わりません）。だれがどの路線を見たかは残しません。有効期限（`dct:valid`）を過ぎた情報は返しません。

キーを登録するまで、列車の検索は「準備中」と出ます。バスはそのまま使えます。

## 開発

```sh
npm test            # 自動テスト（提供元は呼ばずに差し替え）
npm run typecheck
```

駅の一覧（`stations.json`）は `tools/build-stations.py` で作ります（© OpenStreetMap contributors）。
