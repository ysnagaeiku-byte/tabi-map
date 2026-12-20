/* ===== ヘルプ（使い方）：ドライブ版の全機能の説明 =====
   右上の「？」から開く。初めて開いたときに読み込む（ふだんの起動を重くしない）。
   見出しをタップで開閉、上の欄で全文を検索できる。 */
(function(){
'use strict';
if(window.tabiHelp)return;
const esc=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

/* [章の見出し, 一言の説明, [[項目の見出し, 本文(HTML)], ...]] */
const H=[
['はじめに','画面の見方と、まず試したいこと',[
 ['画面の見方',`<ul>
  <li><b>上の検索欄</b>：場所・施設・住所を探します。右の「AI」は旅の相談相手です。</li>
  <li><b>右上の丸いボタン</b>：左から「？（このヘルプ）」「全消去」「機能」「テーマ（ライト/ダーク）」「設定」。スマホでは右上の「☰」の中にまとまっています。</li>
  <li><b>タブ</b>：「観光特集」「カスタム」「マップの編集」「ルート・費用」。もう一度押すと閉じます（スマホ版の観光特集は「機能」の中）。</li>
  <li><b>地図の種類</b>：右上の「標準／白地図／航空／無料版」。</li>
  <li><b>右下のボタン</b>：「画像出力」「割り勘」「レイヤー」「追跡」「現在地」。</li>
  <li><b>時計</b>：地図の種類の下。日本時間（時刻合わせ済み）と、その場所の天気を表示します（PCのみ）。</li></ul>`],
 ['まず試したいこと',`<ol>
  <li>検索欄に行き先を入れ、出てきたピンの「目的地」を押す</li>
  <li>「ルート・費用」タブの「現在地を追加」で出発地を入れる（地図をダブルクリックでも追加できます）</li>
  <li>距離・時間・ガソリン代・高速料金・総予算が自動で出ます</li>
  <li>「工程表を作成」で、印刷できる旅のしおりになります</li></ol>`],
 ['保存について',`ルート・ピン・設定などは<b>この端末のブラウザの中</b>に保存され、外部には送りません。別の端末へ移すときは「設定 → 端末間で共有」を使います。ブラウザの履歴やサイトデータを消すと、保存した内容も消えます。`]
]],
['場所を探す','検索・検索履歴・お気に入り・AI',[
 ['検索のしかた',`上の検索欄に、施設名・地名・住所を入れて Enter（または候補を選ぶ）。候補を選ぶと地図がその場所へ動き、<b>仮のピン</b>が立ちます。仮のピンはポップアップを閉じると消えます。残したいときはポップアップの「ピンを残す」を押します。`],
 ['検索履歴',`検索欄を押すと、最近の検索が出ます。選ぶとすぐその場所へ移動します。<ul><li>1件だけ消す：行の右端の「✕」</li><li>全部消す：「すべて削除」</li></ul>履歴はどの検索欄（上の検索・カスタム・ルート）でも共通です。`],
 ['お気に入り',`検索結果の「★」でお気に入りに登録できます。登録した場所は「ルート・費用」タブの上に並び、押すとルートの地点に加わります。右の「✕」で外せます。`],
 ['AI旅行プランナー',`検索欄の右の「AI」から開きます。はじめに旅のコンセプトを選び、ご希望をお送りいただくと、施設を探して地図にピンを立てます。「箱根で日帰り旅行を組んで」など、旅行やルートを組む依頼では、行き先のご提案から行程（ルート）の作成までまとめて行います。<ul><li>提案のピンは「出発地・経由地・目的地」でルートに入れられます</li><li>AIが変えた行程は「元に戻す」で戻せます</li><li>旅行・おでかけに関係のないご相談にはお答えしません</li><li>ページを再読み込みすると、新しい相談（初期画面）に戻ります</li><li>1日に使える回数には上限があります</li><li>内容は参考です。営業時間などは公式の情報で確かめてください</li></ul>`]
]],
['地図の表示','地図の種類・テーマ・時計',[
 ['地図の種類',`<ul><li><b>標準</b>：Googleの通常の地図</li><li><b>白地図</b>：色を抑えた地図。ルートや書き込みが見やすくなります</li><li><b>航空</b>：航空写真</li><li><b>無料版</b>：OpenStreetMapの地図。一部の機能（高速道路・鉄道の強調など）は使えません</li></ul>`],
 ['テーマ（ライト/ダーク）',`右上の月／太陽のボタンで切り替えます。ダークでは地図も暗い色になり、夜の車内でもまぶしくありません。距離円などの線の色もテーマに合わせて変わります。`],
 ['時計と天気',`地図の種類の下の時計は、ネットで時刻を合わせた日本時間です。横に、現在地あたりの今日の天気・気温・降水確率を出します。時計を2回続けて押すと<b>緊急避難</b>（近くの海抜40m以上の所と道すじ）を表示します。スマホ版は時計を出さず、緊急避難は「機能」の中にあります。`]
]],
['ルート・費用','地点の入れ方から、費用・休憩・工程表まで',[
 ['地点の入れ方',`次のどれでも追加できます。<ul><li>ピンのポップアップの「出発地」「経由地」「目的地」</li><li>地図をダブルクリック（スマホはダブルタップ）。海の上には置けません</li><li>「ルート・費用」タブの検索欄・「現在地を追加」</li><li>お気に入りの場所を押す</li></ul>経由地はいくつでも入れられます。`],
 ['地点の並べ替え・役割',`<ul><li><b>⇅ 反転</b>：出発と到着を入れ替えます</li><li><b>最適順</b>：経由地を、いちばん効率のよい順に並べ替えます</li><li>途中の地点の役割ボタンで「経由地／目的地／宿泊地」を切り替えられます。<b>宿泊地</b>にすると、工程表がそこで日を改めます（翌朝9時出発として計算）</li><li>地点の「✕」で削除します</li></ul>`],
 ['高速優先・下道・時刻',`<ul><li><b>高速優先／下道</b>：ルート全体の方針です</li><li>行程の左の色の帯を押すと、<b>区間ごと</b>に高速と下道を切り替えられます</li><li><b>出発時刻で計算／到着時刻で計算</b>：日時を入れると、その時間帯の混み具合を見込んだ所要時間と、深夜・休日割引を計算します</li></ul>`],
 ['結果の見方',`実走行距離・所要時間（休憩・滞在込み）・ガソリン代・高速料金・車両費用計・総予算・1人あたり を表示します。<ul><li>ルートの線の色：緑＝高速（順調）、青＝一般道、橙＝やや混雑、赤＝渋滞</li><li>ルートの候補が複数あるときは、上の候補から選べます</li><li>高速料金はNEXCOの料金体系とETC割引（深夜・休日・首都高の深夜）をもとにした<b>概算</b>です</li></ul>`],
 ['費用の詳細設定',`見出しを押すと開きます。<ul><li><b>タイムズカー料金計算・その他レンタカー</b>：レンタル代を費用に加えます</li><li><b>タクシー利用</b>：このルートをタクシーで走ったとした運賃の概算を出します（東京23区・武蔵野・三鷹／多摩地区の運賃。深夜割増・遠距離割引・渋滞の低速分を含み、迎車料金は含みません）。ガソリン代は「ー」になり、高速料金は別に加えます</li><li><b>ガソリン</b>：種類・単価・燃費</li><li><b>高速料金・車種</b>：軽〜特大。割引の自動適用のオン/オフ</li><li><b>車両費用</b>：保険などのその他の費用</li></ul>`],
 ['休憩の設定',`見出しを押すと開きます（見出しの右に今の設定が出ます）。<ul><li>「1.5時間／2時間／3時間ごと」に、ルート沿いの休憩場所を自動で提案します。高速ではSA/PAの規模を見て大きい所を、下道ではコンビニや道の駅を選びます</li><li>出発地・経由地・目的地の前後1時間は、立ち寄りで休憩したものとして省きます</li><li>1回の休憩時間を変えられます。個別の休憩時間は行程の中で変えられ、「一括で既定にリセット」で戻せます</li><li>「休憩なし」にすると提案しません</li></ul>`],
 ['走行注意（凍結・積雪の目安）',`オンにすると、ルート沿いで凍結・積雪のおそれがある区間を地図と行程に示します。気象庁の予報とアメダスの観測をもとにした<b>目安</b>です。判定は出発の約2週間前からです。冬用タイヤ・チェーンの判断は、道路管理者の情報も確かめてください。`],
 ['このルートを保存',`今のルートを「レイヤー」に残し、別のルートを作っても地図に重ねて表示できます。割り勘の対象にもなります。`],
 ['工程表を作成',`時刻・区間・料金所・休憩・費用をまとめた旅のしおりを作ります。A4/B5を選び、印刷またはPDFにできます。宿泊地があるときは日ごとにページを分けます。<br>下の<b>「書き込み」</b>で、用紙の上に細いペン・太いペン・マーカーで手書きでき、消しゴムで消せます。テキスト・付箋・写真も置けます（青い丸でつかんで移動、右下の丸で大きさ、✕で削除）。書き込みは印刷・PDFにもそのまま出ます。その画面を閉じると消えます。`],
 ['Googleマップで案内',`今のルート（経由地込み）をGoogleマップで開き、そのまま音声案内を始められます。運転中の案内はGoogleマップを使ってください。「区間だけ出力」で一部の区間だけを開くこともできます。`]
]],
['割り勘','複数のルート・車・費用をまとめて人数で割る',[
 ['使い方',`右下の「割り勘」を押します。<ul><li>上の欄で<b>人数</b>を決めます（−／＋でも変更できます）</li><li>まだ保存していない今のルートは上に「今のルート」として出ます。<b>「保存して入れる」</b>で割り勘に加わります</li><li>保存したルートごとにチェックがあり、<b>チェックを外したものは合計に入りません</b>。候補として保存しただけのルートは外してください</li><li>「＋ 費用を追加」で、駐車場代・食事代などを名前と金額で加えられます</li><li>下に合計と1人あたりが出ます</li></ul>`],
 ['工程表との関係',`ここで決めた人数は、工程表の「1人当たり予算」とルート・費用タブの「1人あたり」にも使います。`]
]],
['カスタム','全国の地点・周辺の施設・道路の強調・アイソクロンマップ・ピン',[
 ['全国の地点',`アプリに入っているデータを地図に出します。<ul><li><b>温泉街</b>：全国の主な温泉地</li><li><b>スキー/スノボ</b>：全国のスキー場</li><li><b>空港</b>：定期便のある空港などの民間空港（自衛隊の飛行場は除く）</li><li><b>駅（新幹線）</b>：新幹線の停車駅（秋田・山形新幹線の区間を含む）</li></ul>地図を引いて見ているときは、重ならないように主な所だけを出し、寄ると全部出ます。`],
 ['周辺の施設',`温泉・銭湯、駐車場、SA/PA、ガソリンスタンドを、<b>今表示している地図の範囲</b>から探します。地図を動かしたあとは、下の「このエリアを検索」で探し直せます。`],
 ['路線・道路の強調',`高速道路（緑）・鉄道（JR・私鉄）・航路を地図の上で目立たせます。もう一度押すと消えます。`],
 ['アイソクロンマップ',`ある地点から「車で○分」で行ける範囲を色の面で描きます（車・徒歩・自転車）。60分までは道路に沿った範囲、60分を超える分は平均の速さから出した<b>直線距離の円（目安）</b>です。ピンのポップアップの「アイソクロンマップ」からも描けます。`],
 ['保存ピン',`「ピンを残す」で残したピン（友達の家・集合場所など）を一覧で管理します。まとめて「ピン集合」として保存し、あとで一括で描き直すこともできます。`]
]],
['ピンのボタン','ポップアップで使えること',[
 ['出発地・経由地・目的地',`押すと、その場所がルートの地点になり「ルート・費用」タブが開きます。`],
 ['距離円',`その場所を中心に5〜100kmの同心円を描きます。複数同時に描け、「レイヤー」で個別に消せます。線の色は、ライトでは黒、ダークでは白です。`],
 ['アイソクロンマップ',`その場所から車で○分の範囲を描きます。`],
 ['ピンを残す・詳細',`<ul><li><b>ピンを残す</b>：仮のピンを保存ピンにします</li><li><b>詳細／ナビ</b>：Googleの検索・Googleマップで開きます</li></ul>`]
]],
['観光特集','全国の見どころを探す',[
 ['使い方',`「観光特集」タブ（スマホ版は「機能」の中の「観光特集」）で、都道府県・分類（絶景・温泉・歴史・レジャー・グルメ）・キーワードで全国の観光地を絞り込めます。一覧を押すと地図がその場所へ動き、ポップアップからルートに入れられます。「たたむ」で一覧を小さくできます。スマホ版は「閉じる」で観光特集を閉じます。`]
]],
['マップの編集','地図に文字・付箋・図形・アイコン・写真・手書きを置く',[
 ['置き方',`「マップの編集」タブを開いている間だけ編集できます。<ul><li><b>テキスト</b>・<b>付箋</b>：置くとすぐ文字を入力できます。あとから文字を直すときはダブルタップ。「書体」でゴシック・明朝・丸ゴシック・手書き風（鉛筆・ペン・筆ペン・丸文字）に変えられます</li><li><b>図形</b>：四角・円・三角・星・直線・矢印と、<b>アイコン</b>（宿泊・在来線・新幹線・キャンプ・温泉・星空）</li><li><b>写真</b>：白い枠・黒い枠・枠なしを選んで追加します</li></ul>`],
 ['手書き（ペン）',`「ペン」を押すと、地図の上に指やマウスで直接書けます。<ul><li><b>細いペン・太いペン・マーカー</b>（半透明で下が透ける）から選び、下の色を選びます</li><li><b>消しゴム</b>：なぞった所の線だけを消します（大きさは小・大）</li><li><b>手書きを全部消す</b>：書いた線をまとめて消します（「元に戻す」で戻せます）。手書きはレイヤーの一覧には出ません</li><li>書いている間は地図が動きません。地図を動かすときは、選んでいる道具をもう一度押します（PCはマウスのホイールで拡大・縮小できます）</li><li>書いた線は「手書き」として地図に貼り付き、地図と一緒に動きます。選ぶと移動・大きさ・回転・透明度を変えられます</li></ul>`],
 ['動かす・整える',`<ul><li>ドラッグで移動、四隅のつまみで大きさ、上の丸いつまみで回転</li><li>選ぶと、色・太さ・透明度・前後の重なり・複製・削除のボタンが出ます</li><li>「地図に合わせて拡大」をオンにすると、地図の拡大・縮小に合わせて伸び縮みします</li><li>左上の矢印で、元に戻す・やり直す</li></ul>`],
 ['保存',`置いたものはこの端末に自動で保存されます。写真は縮めて保存し、撮影場所などの情報は残しません。`]
]],
['レイヤー','地図に重ねたものの管理',[
 ['使い方',`右下の「レイヤー」で、保存ルート・ピン・距離円・アイソクロンマップ・温泉街・空港・移動の軌跡・マップの編集などを一覧にします。<ul><li>左の四角：表示／非表示</li><li>ごみ箱：削除</li></ul>`],
 ['保存したレイヤー',`レイヤーパネル右上の「保存」で、今のレイヤーをまとめて名前を付けて保存できます（最大300件）。呼び出しは「設定 → 保存したレイヤー」から。旅行の計画を何通りも残しておくのに便利です。`]
]],
['画像出力','地図を画像にして共有・印刷',[
 ['使い方',`右下の「画像出力」から。<ul><li><b>写すもの</b>を個別に選べます（ルート・ピン・書き込みなど）</li><li><b>地図だけ</b>：全国・地方の地図を地名入りで、A4などの大きさで出力します。海を白や透明にすることもできます</li><li>スマホでは共有の画面から「写真に保存」できます</li></ul>大きな範囲の出力は20秒ほどかかります。`]
]],
['現在地・追跡','今いる場所・移動の記録',[
 ['現在地',`右下の「現在地」で、今いる場所へ地図を動かします（1回だけ）。位置情報の許可が必要です。`],
 ['追跡（タクシーメーター）',`「追跡」を押すと、現在地を追い続けながら、タクシーメーター風の画面で走行距離と「運賃」を表示します（東京の運賃体系をまねた遊びの表示です）。<ul><li>「賃走」で記録を始め、「精算」で領収書を出します</li><li>走った道は1分に1回記録され、精算すると<b>移動の軌跡</b>としてレイヤーに残ります</li><li>画面を消している間は位置を取れないため、その区間は点線でつなぎます</li></ul>`]
]],
['機能メニュー','右上のレンチのボタン（スマホは☰の中）',[
 ['地図に重ねる',`<ul><li><b>雨雲レーダー</b>：気象庁のナウキャスト（実況と1時間先まで）</li><li><b>積雪</b>：気象庁の積雪の深さとアメダスの観測</li><li><b>光害マップ</b>：夜空の明るさ。暗い所ほど星がよく見えます。表示中は左下に<b>月の満ち欠け</b>（今日から1週間。ルートで出発日時を指定していればその日と前後3日）を、月の形と呼び名（満月・十六夜など）で出します</li></ul>`],
 ['道路交通',`<ul><li><b>リアルタイム渋滞</b>：Googleの交通情報（緑・橙・赤）</li><li><b>高速の通行止め・規制</b>：公式のハイウェイ交通情報を開きます</li><li><b>SA/PA検索</b>：路線名・SA/PA名・施設（温泉・コンビニ・ガソリンなど）で全国のSA/PAを探せます</li></ul>`],
 ['天気予報',`都道府県を押すと、代表地点の週間予報と1時間ごとの予報を表示します。`],
 ['画面を消さない',`表示している間、スマホやPCをスリープさせません。`],
 ['防災（リアルタイム受信）',`<ul><li><b>津波情報</b>：大津波警報＝紫、津波警報＝赤、津波注意報＝黄で沿岸を縁取ります。若干の海面変動が予想されるときは水色で縁取り、上に青い帯でお知らせします</li><li><b>地震情報・緊急地震速報</b>：画面の最上部の黒い帯に流し、最大震度4以上で都道府県を色分けします</li></ul>どちらも参考の表示です。避難は自治体の指示・現地の標識に従ってください。`]
]],
['全消去・設定','まとめて消す・設定',[
 ['全消去（ごみ箱）',`地図の上のレイヤー・検索ピン・アイソクロンマップ・距離円・ルート・マップの編集・移動の軌跡をまとめて消します。<b>保存ピン（ピン集合）とお気に入りは残ります</b>。確認のあとに消えます。`],
 ['設定',`<ul><li><b>保存したレイヤー</b>：保存したレイヤーの一覧・読み込み・名前の変更・削除</li><li><b>端末間で共有</b>：保存ピン・ピン集合・保存したレイヤーを、共有コードで別の端末に移せます。片方で「共有」→表示されたコードを、もう片方で入力して「読込」</li></ul>`]
]],
['スマホで使う','ホーム画面に追加して、アプリのように使う',[
 ['アプリとして追加',`<ul><li><b>iPhone</b>：Safariの共有ボタン →「ホーム画面に追加」</li><li><b>Android</b>：Chromeのメニュー →「アプリをインストール」または「ホーム画面に追加」</li></ul>アプリとして開くと、画面を広く使えます。`],
 ['スマホ版',`画面が小さいので、使える機能を少し絞っています（左下に「スマホver.」と出ます）。<ul><li><b>観光特集</b>：タブではなく「機能」の中にあります。「閉じる」で閉じます</li><li><b>時計・天気</b>：出しません。<b>緊急避難</b>は「機能」の防災の欄から使えます</li><li>カスタムの全国の地点（温泉街・スキー場など）は、北海道〜九州が見える大きさで表示します</li></ul>PCの画面ではすべての機能を使えます。`],
 ['スマホの操作',`<ul><li>右上の「☰」に、ヘルプ・全消去・機能・テーマ・設定がまとまっています</li><li>「ルート・費用」の下の画面は、上下にすべらせて大きさを変えられます</li><li>地点の追加は地図をダブルタップ</li></ul>`]
]],
['困ったとき','よくある質問',[
 ['地図が出ない・真っ白になる',`ページを再読み込みしてください（検索欄の左の丸い矢印）。続く場合は、時間をおいて開き直すか、このアプリのリンクを教えてくれた人に知らせてください。`],
 ['現在地が出ない',`ブラウザ（またはスマホの設定）で、このサイトの位置情報を「許可」にしてください。屋内では位置がずれることがあります。`],
 ['高速料金が実際と違う',`料金は距離と料金体系からの概算です。均一料金の区間・特別な割引・乗り継ぎなどで実際と差が出ることがあります。正確な料金はNEXCOの料金検索で確かめてください。`],
 ['所要時間が実際と違う',`出発日時を入れると、その時間帯の混み具合を見込んで計算します。事故・工事・通行止めは反映しきれないことがあります。出発前に「機能 → 高速の通行止め・規制」も確認してください。`],
 ['保存したものが消えた',`保存はこのブラウザの中にあります。別のブラウザやシークレットモードで開いた・サイトデータを消した・ホーム画面のアプリとSafariを行き来した、といった場合は見えなくなります。端末を移るときは「設定 → 端末間で共有」を使ってください。`]
]]
];

let box=null,q='';
function build(){
  box=document.createElement('div');box.id='helpModal';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','使い方（ヘルプ）');
  box.innerHTML=`<div class="hp-card"><div class="hp-head"><b>使い方</b><span class="hp-sub">たびマップの機能をまとめました</span><button type="button" class="hp-x" aria-label="閉じる">✕</button></div>
    <div class="hp-search"><input type="search" id="hpQ" placeholder="知りたいことで検索（例：割り勘、休憩、印刷）" autocomplete="off" aria-label="ヘルプを検索"></div>
    <div class="hp-toc">${H.map((c,i)=>`<button type="button" data-i="${i}">${esc(c[0])}</button>`).join('')}</div>
    <div class="hp-body" id="hpBody"></div></div>`;
  document.body.appendChild(box);
  box.addEventListener('click',e=>{if(e.target===box||e.target.closest('.hp-x'))close();
    const t=e.target.closest('.hp-toc button');if(t){const s=box.querySelector('#hpS'+t.dataset.i);if(s){s.querySelectorAll('details').forEach((d,j)=>{if(j===0)d.open=true;});s.scrollIntoView({behavior:'smooth',block:'start'});}}});
  const qi=box.querySelector('#hpQ');qi.addEventListener('input',()=>{q=qi.value.trim();render();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&box.classList.contains('open'))close();});
  render();
}
function render(){
  const body=box.querySelector('#hpBody'),k=q.toLowerCase();let h='',hit=0;
  H.forEach((c,i)=>{
    const its=c[2].filter(it=>!k||(c[0]+it[0]+it[1].replace(/<[^>]+>/g,'')).toLowerCase().includes(k));if(!its.length)return;hit+=its.length;
    h+=`<section class="hp-sec" id="hpS${i}"><h3>${esc(c[0])}<small>${esc(c[1])}</small></h3>`+its.map(it=>`<details${k?' open':''}><summary>${esc(it[0])}</summary><div class="hp-tx">${it[1]}</div></details>`).join('')+'</section>';});
  body.innerHTML=h||'<div class="hp-none">見つかりませんでした。別のことばで探してください。</div>';
  box.querySelector('.hp-toc').style.display=k?'none':'';
}
function open(){if(!box)build();box.classList.add('open');document.documentElement.classList.add('hp-open');}
function close(){if(box){box.classList.remove('open');document.documentElement.classList.remove('hp-open');}}

const css=document.createElement('style');css.textContent=`
#helpModal{display:none;position:fixed;inset:0;z-index:1400;background:rgba(0,0,0,.35);align-items:center;justify-content:center;padding:16px;}
#helpModal.open{display:flex;}
#helpModal .hp-card{width:min(680px,100%);max-height:min(86vh,900px);display:flex;flex-direction:column;background:var(--panel);-webkit-backdrop-filter:var(--mat);backdrop-filter:var(--mat);color:var(--fg);border-radius:18px;box-shadow:var(--elev,0 14px 40px rgba(0,0,0,.3));overflow:hidden;}
#helpModal .hp-head{display:flex;align-items:baseline;gap:10px;padding:14px 14px 8px 18px;}
#helpModal .hp-head b{font-size:17px;font-weight:800;}
#helpModal .hp-sub{font-size:12px;color:var(--muted);flex:1;min-width:0;}
#helpModal .hp-x{border:none;background:var(--fill);color:var(--fg);width:30px;height:30px;border-radius:50%;font-size:13px;cursor:pointer;align-self:center;}
#helpModal .hp-search{padding:0 14px 8px;}
#helpModal .hp-search input{width:100%;box-sizing:border-box;padding:9px 12px;border:none;border-radius:10px;background:var(--fill);color:var(--fg);font-size:14px;}
#helpModal .hp-head,#helpModal .hp-search,#helpModal .hp-toc{flex:none;}
#helpModal .hp-toc{display:flex;gap:6px;overflow-x:auto;padding:0 14px 10px;scrollbar-width:none;}#helpModal .hp-toc::-webkit-scrollbar{display:none;}
#helpModal .hp-toc button{flex:none;border:none;background:var(--fill);color:var(--fg);border-radius:999px;padding:6px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;}
#helpModal .hp-toc button:hover{background:var(--accent-weak);color:var(--accent);}
#helpModal .hp-body{overflow-y:auto;padding:0 14px 18px;overscroll-behavior:contain;border-top:.5px solid var(--sep,var(--line));}
#helpModal .hp-sec{scroll-margin-top:8px;}
#helpModal h3{margin:16px 4px 6px;font-size:14.5px;font-weight:800;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;}
#helpModal h3 small{font-size:11.5px;font-weight:600;color:var(--muted);}
#helpModal details{background:var(--fill);border-radius:11px;margin-bottom:5px;}
#helpModal summary{list-style:none;cursor:pointer;padding:10px 34px 10px 12px;font-size:13.5px;font-weight:700;position:relative;}
#helpModal summary::-webkit-details-marker{display:none;}
#helpModal summary::after{content:"";position:absolute;right:14px;top:50%;width:7px;height:7px;border-right:1.7px solid var(--muted);border-bottom:1.7px solid var(--muted);transform:translateY(-70%) rotate(45deg);transition:transform .15s;}
#helpModal details[open] summary::after{transform:translateY(-30%) rotate(-135deg);}
#helpModal .hp-tx{padding:0 14px 12px 12px;font-size:13px;line-height:1.75;}
#helpModal .hp-tx ul,#helpModal .hp-tx ol{margin:4px 0 0;padding-left:1.3em;}#helpModal .hp-tx li{margin:2px 0;}
#helpModal .hp-none{padding:24px 8px;text-align:center;color:var(--muted);font-size:13px;}
@media(max-width:600px){#helpModal{padding:0;align-items:flex-end;}#helpModal .hp-card{width:100%;max-height:92vh;border-radius:18px 18px 0 0;padding-bottom:env(safe-area-inset-bottom);}}
`;document.head.appendChild(css);
window.tabiHelp={open,close};
})();
