// 旅行アドバイザーのツール定義。実行するのは端末側（ai-advisor.js）で、地図・Googleの検索・行程に触れる。
// 定義はここだけに置き（端末からは変えられない）、並び順を固定してプロンプトキャッシュを効かせる。
import type Anthropic from "@anthropic-ai/sdk";

const LATLNG = {
  type: "object",
  properties: {
    lat: { type: "number", description: "緯度" },
    lng: { type: "number", description: "経度" },
  },
  required: ["lat", "lng"],
  additionalProperties: false,
} as const;

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "search_places",
    description:
      "Googleの施設検索で場所を1件ずつ確かめる。正式名称・place_id・緯度経度・住所・営業状態（business_status）・評価を最大5件返す。" +
      "提案・ピン・行程に使う場所は、必ずこのツールで取得した place_id を使う。複数の候補は、1回の応答でこのツールを並べて呼んでよい。",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "検索語。施設名に地域名を添えると確実（例：「箱根湯寮 箱根町」）" },
        near: { ...LATLNG, description: "この地点の近くを優先して探す。省略時は <context> の origin" },
        radius_km: { type: "number", description: "near からの優先範囲（km、1〜50）。省略時は50" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "get_drive_times",
    description:
      "出発地から複数の場所への車の所要時間（分）と距離（km）を、今出発した場合の交通状況でまとめて取得する（最大10か所）。",
    input_schema: {
      type: "object",
      properties: {
        origin_place_id: {
          type: "string",
          description: "出発地の place_id。\"origin\" または省略で <context> の origin",
        },
        destination_place_ids: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          maxItems: 10,
          description: "所要時間を調べる場所の place_id（search_places で取得したもの）",
        },
      },
      required: ["destination_place_ids"],
      additionalProperties: false,
    },
  },
  {
    name: "place_pins",
    description:
      "提案する場所に番号付きのピンを地図に立てる。座標はアプリが place_id から引く。" +
      "mode \"replace\" は今のピンを全て消してから立てる。\"add\" は今のピンを残して追加する。",
    input_schema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["replace", "add"] },
        pins: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: {
            type: "object",
            properties: {
              number: { type: "integer", minimum: 1, maximum: 20, description: "回答の①②③…と同じ番号" },
              place_id: { type: "string" },
              name: { type: "string", description: "ピンに出す短い名称" },
              note: { type: "string", description: "ピンを押したときに出す一言（40字以内）" },
            },
            required: ["number", "place_id", "name"],
            additionalProperties: false,
          },
        },
      },
      required: ["mode", "pins"],
      additionalProperties: false,
    },
  },
  {
    name: "get_itinerary",
    description:
      "アプリの現在の行程を返す。各地点の番号（0が出発地）・役割・名称・滞在時間、出発日時、ルート計算済みなら行程表（到着・出発時刻）と合計の距離・時間。",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "edit_itinerary",
    description:
      "アプリの行程を編集し、ルートを計算し直して、新しい行程と行程表を返す。operations は上から順に適用し、index はその時点の行程の番号（0が出発地）。" +
      "途中の操作が1つでも失敗したら、行程は変えずにエラーを返す。ユーザーは画面の「元に戻す」で編集前に戻せる。\n" +
      "op の種類：\n" +
      "- add：place_id の場所を追加。position（挿入する番号）を省略すると末尾。role は via（経由地）・dest（目的地）・lodge（宿泊地：ここで1泊し、翌朝9時に出発。stay_minutes は付けない）。stay_minutes で滞在時間\n" +
      "- remove：index の地点を外す\n" +
      "- move：index の地点を position へ移す\n" +
      "- set_stay：index の地点の滞在時間を stay_minutes にする（0〜600）\n" +
      "- set_role：index の地点の役割を role にする\n" +
      "- set_time：datetime（YYYY-MM-DDTHH:MM、日本時間）と time_mode（depart＝出発時刻、arrive＝最後の目的地への到着時刻）を設定\n" +
      "- clear：行程を空にする\n" +
      "place_id には search_places・existing_pins・saved_pins の place_id か、\"origin\"（<context> の origin）、空港なら \"air_\" ＋3文字の空港番号（例：air_HND、air_CTS）を使う。\n" +
      "clear をすると、add_flight で入れた航空便も一緒に外れる。",
    input_schema: {
      type: "object",
      properties: {
        operations: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          items: {
            type: "object",
            properties: {
              op: { type: "string", enum: ["add", "remove", "move", "set_stay", "set_role", "set_time", "clear"] },
              place_id: { type: "string" },
              index: { type: "integer", minimum: 0 },
              position: { type: "integer", minimum: 0 },
              role: { type: "string", enum: ["via", "dest", "lodge"] },
              stay_minutes: { type: "integer", minimum: 0, maximum: 600 },
              datetime: { type: "string", description: "YYYY-MM-DDTHH:MM（日本時間）" },
              time_mode: { type: "string", enum: ["depart", "arrive"] },
            },
            required: ["op"],
            additionalProperties: false,
          },
        },
      },
      required: ["operations"],
      additionalProperties: false,
    },
  },
  {
    name: "search_flights",
    description:
      "航空券の便と運賃を検索する（国内線・国際線）。便名・発着時刻・所要時間・乗り継ぎ回数・人数分の合計運賃（円・目安）・往復なら着いた先で過ごせる時間（time_at_destination_minutes）と flight_id を、安い順を中心に最大8件返す。" +
      "往復（return_date あり）は、行きと帰りを組にした結果になる。1回の問い合わせに10秒ほどかかり、回数に上限があるので、同じ条件で何度も呼ばない。",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string", description: "出発する空港。3文字の番号（HND、CTS など。東京のすべては TYO、大阪のすべては OSA）" },
        to: { type: "string", description: "到着する空港。3文字の番号" },
        date: { type: "string", description: "出発日 YYYY-MM-DD" },
        return_date: { type: "string", description: "帰りの日 YYYY-MM-DD。往復のときだけ" },
        adults: { type: "integer", minimum: 1, maximum: 9, description: "大人（12歳以上）の人数。省略時は1" },
        children: { type: "integer", minimum: 0, maximum: 8, description: "子ども（2〜11歳）の人数" },
        direct_only: { type: "boolean", description: "直行便だけにするか" },
        depart_after: { type: "string", description: "行きは、この時刻以降に出る便（HH:MM）" },
        arrive_before: { type: "string", description: "行きは、この時刻までに着く便（HH:MM）" },
        return_depart_after: { type: "string", description: "帰りは、この時刻以降に出る便（HH:MM）" },
        return_arrive_before: { type: "string", description: "帰りは、この時刻までに着く便（HH:MM）" },
      },
      required: ["from", "to", "date"],
      additionalProperties: false,
    },
  },
  {
    name: "add_flight",
    description:
      "search_flights で見つけた便を1つ、アプリの行程に入れる。地図に便の線を引き、費用に航空券を加え、行程の中の合う位置（出発地側の地点と、到着地側の地点の間）に、出発の空港・到着の空港をはさんでつなぐ。" +
      "空港は自動で入るので、edit_itinerary で空港を足す必要はない。往復の便は、行きと帰りの両方がつながる。出発日時は、便に間に合う時刻に自動で決まる。" +
      "先に edit_itinerary で、出発地・着いた先の立ち寄り先（帰りもあるなら最後に出発地）を入れておくこと。前にこのツールで入れた同じ区間の便は、入れ替わる。新しい行程と行程表を返す。",
    input_schema: {
      type: "object",
      properties: { flight_id: { type: "string", description: "search_flights の結果の flight_id（F1 など）" } },
      required: ["flight_id"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_flight",
    description: "行程に入れた航空便を外す（地図の線と費用も消える）。flight_key は get_itinerary・edit_itinerary・add_flight の結果の flights にある。",
    input_schema: {
      type: "object",
      properties: { flight_key: { type: "string" } },
      required: ["flight_key"],
      additionalProperties: false,
    },
  },
];

export const TOOL_NAMES = new Set(TOOLS.map((t) => t.name));
