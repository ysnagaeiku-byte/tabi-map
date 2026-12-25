/* ===== ヘルプ（使い方）：ドライブ版の全機能を、図とアイコンで説明する =====
   右上の「？」から開く。初めて開いたときに読み込む（ふだんの起動を重くしない）。
   図は help-img/（tools/help-shots.mjs で公開中のアプリから撮り直せる）。枠と番号の位置は下の M（同じ道具が書き込む）。
   アイコンは、アプリの画面にあるものをそのまま写す（ボタンの絵を変えたら、ヘルプも自動で変わる）。 */
(function(){
'use strict';
if(window.tabiHelp)return;
const VER='23';   // 図を撮り直したら上げる
const M=/*MARKS*/{"home":{"w":1500,"h":966,"m":[[6.7,2.2,42.6,3.4,""],[49.5,1.7,4.7,4.5,"b"],[0.8,7.5,54.1,5.3,"b"],[65.9,1.4,14.4,5,"b"],[80.5,1.1,18.7,5.8,"r"],[80.1,7,19.2,4.7,"l"],[80.1,11.7,19.2,6.6,"l"],[94.7,46.4,4.6,39.7,"l"]]},"sp-home":{"w":660,"h":1354,"m":[[18.7,1.8,51.3,3.3,"b"],[86.9,0.6,11.3,5.5,"b"],[1,6.4,46.5,4.8,"l"],[0.3,93.3,20.5,6.6,"t"],[19.2,93.3,21.5,6.6,"t"],[42.1,93.6,15.9,6.3,"t"],[59.2,93.3,21.5,6.6,"t"],[79.2,93.3,20.5,6.6,"t"]]},"dark":{"w":1000,"h":644,"m":[]},"search":{"w":1000,"h":434,"m":[[11.9,5.9,69.8,9,"b"],[1.4,19.1,96.1,24.3,"l"],[90.7,25.5,4.4,11.1,"r"]]},"popup":{"w":900,"h":529,"m":[[8,39.6,84.1,29.9,""],[8,71.5,20.7,14.9,"b"],[28.9,71.5,15.2,14.9,"b"],[44.3,71.5,31.6,14.9,"b"],[76.1,71.5,16,14.9,"b"]]},"hist":{"w":1000,"h":450,"m":[]},"ai-form":{"w":760,"h":1049,"m":[[14.6,22.5,80.7,9.5,"l"],[14.6,65.1,73.2,11.7,"l"]]},"ai-res":{"w":1300,"h":837,"m":[]},"route-all":{"w":1500,"h":966,"m":[[0.8,13.8,35.1,85,""],[0.1,0.1,99.8,99.7,""]]},"route-pts":{"w":840,"h":1304,"m":[[4,14,91.9,23.6,""],[40.1,26.6,10.7,4.1,"t"],[27.6,37.6,31.4,4.9,"r"],[4,45.9,37.4,5.8,"l"],[16.4,52.2,51.4,5.5,"l"],[34.7,71.2,61.3,8.1,"l"],[4,86,46,5.8,"l"],[50,86,46,5.8,"r"],[4,91.8,91.9,5.8,"l"]]},"route-itin":{"w":840,"h":1304,"m":[[4,2.5,91.9,6.6,"l"],[4,9.4,91.9,6.4,"l"],[4,16,91.9,29,""],[4,50.6,3.1,22.3,"l"],[13,67.7,12.6,4.1,"r"]]},"cost":{"w":840,"h":1304,"m":[]},"rest":{"w":840,"h":1304,"m":[[4,8.2,91.9,24.7,"t"],[7.9,59.1,88.1,11.5,"l"],[31.1,62.7,28,4.1,"r"]]},"sheet":{"w":1200,"h":860,"m":[]},"settle":{"w":680,"h":742,"m":[[53.1,17.5,40.1,9.7,"t"],[7.9,39.5,2.1,1.9,"l"],[6.8,81.4,86.5,12.9,"l"]]},"custom":{"w":892,"h":782,"m":[[3.4,3.3,93.3,9.5,""],[3.4,19.7,80.5,16.4,"l"],[3.4,44,67.9,8.2,"l"],[3.4,60.1,46.4,8.2,"l"],[3.4,68.8,93.3,14.3,"l"]]},"tour":{"w":1100,"h":819,"m":[[2.7,24.4,16,6.3,"l"],[2.7,31.1,62.6,5.9,"l"],[49,18,8,5.9,"r"]]},"edit":{"w":1100,"h":708,"m":[[1.6,14.6,10.3,7.2,"b"],[11.9,14.6,5.1,7.2,"b"],[17,14.6,5.1,7.2,"b"],[22.1,14.6,5.1,7.2,"b"],[44.5,15.6,6.8,5.3,"b"]]},"shapes":{"w":900,"h":221,"m":[]},"pen":{"w":900,"h":358,"m":[]},"layer":{"w":680,"h":350,"m":[[6.8,45.4,6.5,12.6,"l"],[73.8,43.1,8.8,17.1,"t"],[83.5,45.1,9.7,13.1,"t"],[68.5,12.9,14.7,17.7,"t"],[43.5,66.3,31.5,16.6,"b"]]},"imgout":{"w":900,"h":1180,"m":[[5.9,18.1,88.1,27.2,"l"],[6.4,10.9,87.3,5.9,"l"],[51.1,63.8,14.3,6.3,"r"],[5.9,74.6,36,6.3,"l"],[5.9,88,88.1,8.1,"l"]]},"tools":{"w":672,"h":1157,"m":[]},"set":{"w":760,"h":1308,"m":[[6.2,13.7,87.6,7.2,"l"],[9,27.4,40.8,16.7,"l"],[50.2,27.4,40.8,16.7,"r"],[6.2,53.2,87.6,7.2,"l"],[6.2,73.8,87.6,7.2,"l"],[6.2,81.2,87.6,7.2,"l"],[6.2,88.6,87.6,7.2,"l"]]},"base-map":{"w":520,"h":325,"m":[]},"base-white":{"w":520,"h":325,"m":[]},"base-sat":{"w":520,"h":325,"m":[]},"onsen":{"w":900,"h":586,"m":[]},"hwy":{"w":900,"h":586,"m":[]},"rings":{"w":900,"h":604,"m":[]},"iso-panel":{"w":760,"h":701,"m":[]},"iso":{"w":900,"h":628,"m":[]},"taxi":{"w":660,"h":1354,"m":[[3.8,84,23.2,5.5,"t"],[27.1,84,23.2,5.5,"t"],[50.3,84,23.2,5.5,"t"]]},"receipt":{"w":660,"h":1354,"m":[]},"rain":{"w":900,"h":586,"m":[]},"snow":{"w":900,"h":586,"m":[]},"light":{"w":900,"h":586,"m":[]},"traffic":{"w":900,"h":586,"m":[]},"weather":{"w":760,"h":1131,"m":[]},"sapa":{"w":760,"h":1131,"m":[]},"sp-menu":{"w":660,"h":711,"m":[]},"sp-route":{"w":660,"h":1354,"m":[]},"road":{"w":1300,"h":837,"m":[[6.7,2.2,39.3,3.4,"b"],[45.8,37.2,16.4,3.7,"r"],[45.8,47.9,8.6,5.7,"b"],[54.4,47.9,10.6,5.7,"b"]]},"lbl-on":{"w":800,"h":471,"m":[]},"lbl-off":{"w":800,"h":471,"m":[]},"route-alt":{"w":1300,"h":837,"m":[]},"fl-in":{"w":760,"h":669,"m":[[4.3,15.7,91.4,10.1,"l"],[4.3,26.4,91.4,16.1,"l"],[4.3,43,91.4,10.8,"l"],[4.3,55.9,70.9,9.3,"r"],[4.3,81.7,91.4,13.4,"l"]]},"fl-list":{"w":1500,"h":966,"m":[[1.9,19.8,34.1,14,"r"],[1.9,34.3,34.1,7,"l"],[1.9,41.7,34.1,4.7,"l"],[1.3,46.7,35.4,8.6,"r"],[14.2,89.2,11.7,5.8,"b"],[26.1,89.2,9.9,5.8,"b"]]},"fl-cal":{"w":760,"h":1102,"m":[]},"fl-det":{"w":760,"h":1102,"m":[]},"sp-tool":{"w":660,"h":1354,"m":[]},"sp-clean":{"w":660,"h":1354,"m":[]},"fl-link":{"w":760,"h":1176,"m":[[51.3,26.8,12.7,4.1,"l"],[6.8,31.4,88.7,6.1,"l"],[4.5,37,91,6.1,"l"],[4.5,65.7,91,6.1,"l"]]},"tr-in":{"w":760,"h":906,"m":[[4.6,10.9,90.9,8.6,"l"],[4.6,20.1,90.9,19.8,"l"],[5.3,41.1,89.4,7.1,"l"],[4.6,59.7,73.6,15.3,"r"],[4.6,84.1,90.9,10.5,"l"]]},"tr-list":{"w":1500,"h":966,"m":[[1.9,22.1,32,6.8,"r"],[1.3,28.6,33.4,12.8,"r"],[26.6,89.2,7.4,5.8,"r"]]},"tr-det":{"w":760,"h":657,"m":[]},"lbl-white":{"w":800,"h":471,"m":[]},"sp-custom":{"w":660,"h":1354,"m":[]}}/*END*/;
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const sv=(p,w)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w||1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

/* ---------- アイコン：アプリの画面から写す。無いものだけここで描く ---------- */
const FROM={help:'#helpBtn svg',clear:'#clearAllBtn svg',tool:'#toolBtn svg',theme:'#themeBtn svg',set:'#setBtn svg',img:'#imgBtn svg',settle:'#settleBtn svg',layer:'#layerBtn svg',track:'#trackFab svg',loc:'#myLocFab svg',ai:'#aiBtn svg',
  rain:'#tmRain .tm-ic svg',snow:'#tmSnow .tm-ic svg',light:'#tmLP .tm-ic svg',traffic:'#tmTraffic .tm-ic svg',hw:'#tmHighway .tm-ic svg',sapa:'#tmSapa .tm-ic svg',wx:'#tmWeather .tm-ic svg',awake:'#tmAwake .tm-ic svg',tsunami:'#tmTsunami .tm-ic svg',quake:'#tmQuake .tm-ic svg',evac:'#tmEvac .tm-ic svg'};
const DRAW={help:'<path d="M9.2 9.2a2.9 2.9 0 1 1 4.1 2.7c-.9.4-1.3 1-1.3 2"/><path d="M12 17.2v.1"/><circle cx="12" cy="12" r="9"/>',menu:'<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>',search:'<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.4 4.4"/>',
  home:'<path d="m4 11.2 8-6.7 8 6.7"/><path d="M6.2 9.6V19h11.6V9.6"/>',view:'<rect x="3.5" y="5" width="17" height="14" rx="2.4"/><path d="M3.5 9.5h17M8.5 9.5V19"/>',sheet:'<path d="M6.5 3.5h8L19 8v12.5H6.5z"/><path d="M14.2 3.8V8.3H19M9.5 12h6.4M9.5 15.5h6.4"/>',phone:'<rect x="7" y="2.8" width="10" height="18.4" rx="2.4"/><path d="M10.8 18.4h2.4"/>',
  quest:'<path d="M4 5.5h16v11h-8.5L7.5 20v-3.5H4z"/><path d="M10.3 9.2a1.8 1.8 0 1 1 2.5 1.7c-.5.2-.8.6-.8 1.1"/><path d="M12 14v.1"/>',share:'<path d="M12 14.5V3.8M8.2 7.2 12 3.5l3.8 3.7"/><path d="M7.5 10.5h-2v10h13v-10h-2"/>',star:'<path d="m12 4 2.4 5 5.5.7-4 3.8 1 5.4-4.9-2.7-4.9 2.7 1-5.4-4-3.8 5.5-.7z"/>',
  pin:'<path d="M12 21.2s-6.6-5.5-6.6-11a6.6 6.6 0 0 1 13.2 0c0 5.5-6.6 11-6.6 11z"/><circle cx="12" cy="10.2" r="2.3"/>',ring:'<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r=".9"/>',clock:'<circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3 2"/>',hist:'<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4.8v3.8h3.8"/><path d="M12 8v4.2l2.8 1.7"/>',
  yen:'<circle cx="12" cy="12" r="8.6"/><path d="m8.8 7.6 3.2 4.6 3.2-4.6M12 12.2v4.6M9.2 12.6h5.6M9.2 14.9h5.6"/>',cup:'<path d="M5 9h11v5.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 10.5h1.6a2.2 2.2 0 0 1 0 4.5H16M8.5 3.5v2M12 3.5v2"/>',nav:'<path d="m20 4-6.6 16-2.6-6.8L4 10.600z"/>',swap:'<path d="M8 4.5v14M4.8 7.6 8 4.4l3.200 3.200M16 19.500v-14M12.800 16.400l3.200 3.200 3.200-3.200"/>',bed:'<path d="M3.500 18v-11M3.500 14.500h17V18M20.500 14.500V12a2.500 2.500 0 0 0-2.500-2.500h-7.500v5"/><circle cx="7" cy="11" r="1.600"/>',
  text:'<path d="M5.500 6V4.800h13V6M12 4.800v14.400M9.500 19.200h5"/>',shape:'<rect x="4" y="4" width="9.500" height="9.500" rx="1.500"/><circle cx="15.500" cy="15.500" r="5"/>',photo:'<rect x="3.500" y="5" width="17" height="14" rx="2.400"/><circle cx="8.500" cy="10" r="1.700"/><path d="m4 17 5-4 3.500 2.700L16 12l4.500 4.300"/>',pen:'<path d="m5 19 1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L9 18z"/>',group:'<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2.600"/><rect x="7.500" y="7.500" width="5" height="5" rx="1"/><circle cx="15" cy="15" r="2.300"/>',copy:'<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  car:'<path d="M4 16.500v-4l2-5.500h12l2 5.500v4z"/><path d="M4.200 12.300h15.600M6.500 16.500v2M17.500 16.500v2"/>',road:'<path d="M8 4 4.500 20M16 4l3.500 16M12 5v2.500M12 11v2.500M12 17v2.500"/>',print:'<path d="M7 9V4h10v5M7 17H4.500V9h15v8H17"/><path d="M7 14h10v6H7z"/>'};
let TI={},TAP='ダブルクリック';try{TI=TAB_ICONS;TAP=TAP2;}catch(e){}
const SP=document.documentElement.classList.contains('sp'),RB=innerWidth<=600?'画面の下の':'右下の',TB='PCは右上、スマホは画面の下の左端の ';   // 画像出力・割り勘などのボタンの場所（スマホは下の帯）
function ic(k){if(TI[k])return sv(TI[k]);if(FROM[k]){const e=$(FROM[k]);if(e){const c=e.cloneNode(true);c.removeAttribute('id');c.removeAttribute('width');c.removeAttribute('height');c.removeAttribute('style');c.setAttribute('aria-hidden','true');if(k==='ai')c.style.fill='currentColor';return c.outerHTML;}}return DRAW[k]?sv(DRAW[k]):'';}
const B=(k,l)=>`<span class="hp-b">${ic(k)}${l}</span>`;   // 文の中に置く「アプリのボタン」
const L=(...a)=>'<ul>'+a.map(x=>`<li>${x}</li>`).join('')+'</ul>';

/* ---------- 中身 ----------
   章 = {id, i:アイコン, t:見出し, s:一言, b:[かたまり…]}
   かたまり = {h:見出し, i:アイコン, p:文, f:図の名前, g:[番号の説明…], k:[[アイコン,名前,説明]…], v:[[図,名前,説明]…]（並べて見くらべる図）, m:[[くわしくの見出し,本文]…]} */
const CH=()=>[
{id:'view',i:'view',t:'画面の見方',s:'どこに何があるか',b:[
 {h:'パソコンの画面',i:'view',f:'home',g:['<b>検索欄</b>　場所・施設・住所を探す','<b>AI</b>　旅の相談から行程づくりまで','<b>タブ</b>　カスタム・ルート・航空券・列車・バスなど。もう一度押すと閉じる','<b>道路ラベル・地名</b>　地図の文字を出す・隠す','<b>右上のボタン</b>（下の表）','<b>地図の種類</b>　標準・白地図・航空','<b>時計と天気</b>　2回続けて押すと緊急避難','<b>右下のボタン</b>（下の表）']},
 {h:SP?'右上のメニュー':'右上のボタン',k:[['help','ヘルプ','この画面'],['clear','全消去','地図に出したものをまとめて消す'],...(SP?[]:[['tool','機能','雨雲・渋滞・天気・防災など']]),['theme','テーマ','明るい／暗い画面の切り替え'],['set','設定','保存したレイヤー・ほかの端末への引き継ぎ・初期化']]},
 {h:RB+'ボタン',k:[SP?['tool','機能','地図の種類・雨雲・渋滞・天気・防災など']:['img','画像出力','地図を画像・PDFにする'],['settle','割り勘','費用を人数で割る'],['layer','レイヤー','地図に重ねたものの管理'],['track','タクシーメーター','現在地を追って、走った道を記録'],['loc','現在地','今いる場所へ地図を動かす（緑のボタン）']]},
 {h:'スマホの画面',i:'phone',f:'sp-home',g:['<b>検索欄</b>','<b>メニュー</b>　ヘルプ・全消去・テーマ・設定','<b>タブ</b>　横にすべらせると、続きが出る。「マップの編集」は「カスタム」の中','<b>機能</b>　地図の種類・雨雲・防災など','<b>割り勘</b>','<b>現在地</b>　緑のボタン。今いる場所へ','<b>レイヤー</b>','<b>タクシーメーター</b>']},
 {h:'地図の種類',i:'layer',p:`PCは右上のバー、スマホは ${B('tool','機能')} の中で切り替えます。選んだものは次に開いたときも同じです。`,v:[['base-map','標準','ふだんの地図'],['base-white','白地図','色を抑えた地図。ルートや書き込みが見やすい'],['base-sat','航空','航空写真']]},
 {h:'道路ラベル・地名を隠す',i:'road',p:`「標準」では「道路ラベル」（国道・県道などの番号）と「地名」、「白地図」では「地名」を隠せます。押すと消え、もう一度押すと戻ります。PCは右上のヘルプの左、スマホは ${B('tool','機能')} の中にあります。`,v:[['lbl-on','いつもの表示','どちらも出ている'],['lbl-off','両方を隠したとき','ルートや書き込みだけを見せたいときに'],['lbl-white','白地図で地名を隠したとき','地形と境目だけの、まっさらな地図']]},
 {h:'暗い画面（ダーク）',i:'theme',p:`${B('theme','テーマ')} で切り替えます。夜の車内でもまぶしくありません。`,f:'dark'}
]},
{id:'find',i:'search',t:'場所を探す',s:'検索・ピン・お気に入り',b:[
 {h:'検索する',i:'search',f:'search',g:['施設名・地名・住所を入れる','候補を押すと、地図が動いてピンが立つ','<b>★</b>　お気に入りに登録']},
 {h:'ピンでできること',i:'pin',f:'popup',g:['<b>出発地・経由地・目的地</b>　ルートに入れる','<b>ピンを残す</b>　押さないと、閉じたときに消える','<b>距離円</b>　5kmごとの円を描く','<b>アイソクロンマップ</b>　車で○分の範囲を描く','<b>保存</b>　お気に入りに登録'],m:[['ピンを残したあと',`残したピンは「カスタム」タブの下のほうに並びます。友達の家や集合場所をまとめて「ピン集合」として保存し、あとで一度に描き直すこともできます。`],['覚え書きを残すには',`${B('edit','マップの編集')} の付箋かテキストを、ピンのそばに置きます。`]]},
 {h:'道路を探して、色で示す',i:'road',f:'road',g:['道路の名前や番号を入れる（東名、国道16号、県道12号、環七など）','<b>道路の名前</b>　地図には、道路の全体が細い線で出る','<b>地図に残す</b>　押さないと、消去や次の検索で消える','<b>色</b>と<b>消す</b>'],p:'候補のうち、道路の印が付いたものを押します。',m:[['道路が重なる所の色','E1 と東名・名神のように同じ所を通る道路は、範囲のせまい道路の色が上に出ます。'],['知っておいてほしいこと',L('線の形は OpenStreetMap のデータです。実際の道と少しずれたり、途切れたりすることがあります','残した道路は「レイヤー」に並び、色の変更・表示の切り替え・削除ができます','細い通りは色を付けられません。名前で探すと、場所として出ます')]]},
 {h:'前に探した場所',i:'hist',f:'hist',p:'検索欄を押すと、最近の検索が出ます。選ぶとその場所へ移動。右の「✕」で1件ずつ、「すべて削除」で全部消せます。'},
 {h:'お気に入り',i:'star',p:'登録した場所は「ルート・費用」タブの上に並び、押すだけでルートに入ります。右の「✕」で外せます。'}
]},
{id:'ai',i:'ai',t:'AI旅行プランナー',s:'相談から行程づくりまで',b:[
 {h:'1．旅のコンセプトを選ぶ',i:'ai',p:`検索欄の右の ${B('ai','AI')} を押します。`,f:'ai-form',g:['<b>旅のかたち</b>　①は当日中、②は翌朝までに帰る日帰り。決まっていなければ「その他・未定」','<b>使用する交通手段</b>　いくつでも。選ばなくてもよい'],m:[['続きは下に','指で下へ送ると「重視したいもの」があります。最後に「この内容で相談をはじめる」を押します。']]},
 {h:'2．希望を送ると、行程までできる',i:'route',p:'「箱根で日帰り旅行を組んで」のように送ると、行き先を探して地図にピンを立て、ルートも作ります。',f:'ai-res',m:[['飛行機で行く旅',L('「羽田から札幌へ飛行機で」のように送ると、AIが便と運賃をさがして案を出します','選んだ便は地図に線が出て、空港と車のルートも1つの行程につながります','便と運賃は、さがした時点のものです。予約は「航空券」のタブからどうぞ')],['知っておいてほしいこと',L('AIが変えた行程は「元に戻す」で戻せます','再読み込みすると、新しい相談に戻ります','1日に使える回数に上限があります','旅行・おでかけ以外の相談には答えません','営業時間などは、公式の情報で確かめてください')]]}
]},
{id:'route',i:'route',t:'ルート・費用',s:'距離・時間・料金を出す',b:[
 {h:'地点を入れると、すぐ計算',i:'route',p:'左に費用と行程、地図にルートが出ます。線の色は <span class="hp-dot" style="--c:#1e8e3e"></span>高速（順調）　<span class="hp-dot" style="--c:#1a73e8"></span>一般道　<span class="hp-dot" style="--c:#f9a825"></span>やや混雑　<span class="hp-dot" style="--c:#d93025"></span>渋滞。',f:'route-all',nomark:1},
 {h:'ほかのルート候補',i:'swap',f:'route-alt',p:'候補が2つ以上あるときは、おすすめのAを太い線、ほかを細い線で色分けして出します。Aと重なる所はAの線だけです。細い線か、左の候補を押すと切り替わります。'},
 {h:'上半分：地点と条件',i:'pin',f:'route-pts',g:['<b>地点</b>　検索して追加。▲▼で並べ替え、✕で削除','<b>役割</b>　押すたびに 経由地・目的地・宿泊地','<b>反転</b>と<b>最適順</b>（効率のよい順に並べ替え）','<b>高速優先／下道</b>','<b>日時</b>　混み具合と深夜・休日割引を計算に入れる','<b>総予算</b>　ガソリン代・高速料金などの合計','<b>このルートを保存</b>　レイヤーと割り勘に入る','<b>行程表を作成</b>　印刷できる旅のしおり','<b>Googleマップで案内</b>　運転中の音声案内へ'],m:[['地点の入れ方は4通り',L('ピンの「出発地・経由地・目的地」','地図をダブルクリック（スマホはダブルタップ）。海の上には置けません','「ルート・費用」タブの検索欄・「現在地を追加」','お気に入りの場所を押す')],['宿泊地にすると','行程表がそこで日を改めます（翌朝9時出発として計算）。'],['Googleマップへの渡し方','経由地も含めて渡します。「区間だけ出力」で一部の区間だけを開くこともできます。']]},
 {h:'下半分：設定と行程',i:'clock',f:'route-itin',g:['<b>費用の詳細設定</b>（下で説明）','<b>休憩の設定</b>（下で説明）','<b>雪と気温</b>　通る時刻の予報','<b>色の帯</b>　押すと、その区間だけ高速と下道を切り替え','<b>出発時刻</b>　押して直せる'],m:[['雪と気温について',L('翌日の24時までは、3時間ごとの降雪量と気温。色が濃いほど雪が多い','積雪深は6時間先まで。それより先は、今の深さ','その先は、雪や冷え込みのある所だけ、通る所ごとの1日の予報（10日先まで）。押すと、3日先までは1時間ごとも見られる','予報が取れない所は、県・地方ごとの週間予報（気象庁）','5日先までは「大雪の可能性」（気象庁）','黄色や赤の行は、通る市町村に出ている注意報・警報')+'<br>路面が凍っているかどうかは分かりません。「道路の予測」「通行止め・チェーン規制」も確かめてください。']]},
 {h:'費用の詳細設定',i:'yen',f:'cost',p:'車種・燃費・ガソリンの単価・ETC割引・保険代などを決めます。',m:[['レンタカー・タクシー',L('<b>タイムズカー・その他レンタカー</b>：レンタル代を費用に加えます','<b>タクシー利用</b>：このルートをタクシーで走ったときの運賃の概算（東京23区・武蔵野・三鷹／多摩地区の運賃。深夜割増・遠距離割引・渋滞の分を含み、迎車料金は含みません）。ガソリン代は「ー」になり、高速料金は別に加えます')],['高速料金について',L('ETCの通常料金は Google の経路データの金額を使い、深夜・休日などの割引はこのアプリで計算します','金額が取れない区間（SA/PAを経由地にしたとき、阪神高速の一部など）は、距離からの概算です。実際と数％ちがうことがあります')]]},
 {h:'休憩を自動で提案',i:'cup',f:'rest',g:['間隔（1.5・2・3時間）と、1回の長さを決める','ルート沿いの休憩場所が行程に入る','<b>宿泊地にする</b>　その休憩地を宿泊地に変える'],m:[['休憩地を宿泊地にすると','翌朝9:00発になり、行程表も日ごとに分かれます。出発の時刻は、行程で直せます。地図の休憩の印を押しても選べます。同じ所に出る「休憩地に戻す」で、ただの休憩に戻ります。'],['選び方の決まり',L('高速では規模の大きいSA/PA、下道ではコンビニや道の駅を選びます','出発地・経由地・目的地・宿泊地の前後1時間は、立ち寄りで休憩したものとして省きます','休憩時間は行程の中で1か所ずつ変えられ、「一括で既定にリセット」で戻せます')]]}
]},
{id:'flight',i:'flight',t:'航空券',s:'便と運賃をさがす',b:[
 {h:'1．行き先と日付を決める',i:'flight',p:`上の ${B('flight','航空券')} を押します。国内線も海外の便もさがせます。`,f:'fl-in',g:['片道か、往復か','<b>出発と到着</b>　都市・空港の名前でさがす。真ん中の矢印で入れ替え','<b>日付と人数</b>','<b>直行便だけ</b>・<b>最安のみ表示</b>（いちばん安い運賃の便だけ）・<b>前後の日も見る</b>（前後3日の運賃を並べる）','<b>さがす</b>'],m:[['地図から選ぶ','「地図で選ぶ」を押すと空港のピンが出ます。ピンの「ここから飛行機」「ここへ飛行機」で決まります。'],['はじめからやり直す','右上の「クリア」を押すか、「航空券」のタブを閉じると、条件と結果が消えて最初の画面に戻ります。「行程に入れた便」は残ります。'],['東京・大阪などの「すべて」','羽田と成田、伊丹・関西・神戸のように、近くの空港をまとめてさがします。']]},
 {h:'2．便をくらべる',i:'swap',f:'fl-list',g:['<b>条件</b>　押して、その場で変えられる','<b>安い・早く着く・短い</b>　並べ替え','<b>しぼり込み</b>　直行便・最安のみ・時間帯・航空会社・金額・前後の日','<b>便</b>　押すと、地図に飛ぶ線が出る','<b>行程に入れる</b>（下で説明）','<b>予約先を見る</b>'],m:[['スマホでは','便を押すと、すぐにくわしい画面と予約先が開きます。']]},
 {h:'3．安い日をさがす',i:'clock',p:'日付を押すと、その日のいちばん安い運賃がカレンダーに並びます。',f:'fl-cal',nomark:1},
 {h:'4．予約する',i:'share',p:'航空会社や旅行サイトの名前を押すと、その会社の画面が開きます。予約と支払いは、そちらで行います。',f:'fl-det',nomark:1,m:[['「行程に入れる」とどうなる？',L('便と空港が「ルート・費用」の行程に入ります（下の5）','飛ぶ線が地図に残ります','運賃が「割り勘」に入ります','やめるときは、次の画面の「取り消す」を押します')],['運賃は目安です','さがした時点の運賃です。席の残りや手荷物・座席指定の料金で変わるので、最後は予約先の画面で確かめてください。'],['1日に使える回数','さがせる回数に上限があります。「今日の検索の上限に達しました」と出たら、次の日にまた使えます。'],['送られるもの','さがすときに送るのは、区間・日付・人数だけです。名前や現在地は送りません。']]},
 {h:'5．車のルートとつなげる',i:'route',p:'「行程に入れる」を押すと、便と空港がルートに自動で入ります。あとは「ルート・費用」で、出発する所と、着いてからの行き先を足します。',f:'fl-link',g:['<b>◯分前着</b>　便の何分前に空港に着くか。出発する時刻は、ここから自動で決まる','<b>便</b>　✕を押すと、行程から外れる','<b>着いた空港</b>　観光や宿は、ここから帰りの便までの間に入る','<b>帰りの空港</b>　着いた後の行き先（自宅など）は、この下に入る'],m:[['例：羽田から沖縄へ行って、泊まって帰る',L('往復の便を「行程に入れる」','「ルート・費用」に、出発する所（自宅など）を入れて、▲でいちばん上に移す','沖縄で寄る所と宿を足す。宿は「宿泊」に切り替えます','最後に自宅を足すと、羽田空港からの帰り道も出ます')],['行きと帰りを別々にさがしたとき','片道の便を2つ入れておけば、出発の早い順につながります。'],['便を選び直す','「レイヤー」を開き、便の「便を選び直す」を押します。同じ区間・日付でさがし直すので、選んで「この便に変える」を押すと、ルートの便と割り勘の運賃が入れ替わります。空港や日付を変えてもかまいません。'],['外した便を、もう一度入れる','「レイヤー」を開き、便の「ルートに追加」を押します。'],['同じ区間の便を、もう1つ入れたとき','新しい便がルートに入り、前の便はルートと割り勘から外れます。前の便は「レイヤー」に残ります。'],['便に間に合わないとき','行程の空港の所に、赤い字で「便に間に合いません」と出ます。出発日時や、途中の滞在を短くしてください。'],['知っておくこと',L('便が入った行程では、「反転」と「到着時刻で計算」は使えません','「Googleマップで開く」は、これから走る車の区間だけを開きます','韓国のように、車の道の情報がない国では、着いてからのルートは出せません')]]}
]},
{id:'transit',i:'transit',t:'列車・バス（α ver.）',s:'経路・時間・運賃をさがす',b:[
 {h:'1．出発と到着を決める',i:'transit',p:`先に「設定」の「α/β機能の表示」をオンにします（オフの間は灰色で押せません）。それから、上の ${B('transit','列車・バス')} を押します。`,f:'tr-in',g:['<b>列車</b>か<b>バス</b>か','<b>出発と到着</b>　駅名（ひらがなでも可）・バス停・施設・住所でさがす。右の矢印で入れ替え','<b>いま出発・出発時刻・到着時刻</b>','<b>使う</b>　青い印が付いているものだけでさがす','<b>さがす</b>'],m:[['「使う」で選べるもの',L('列車：新幹線・特急・飛行機','バス：路線バス・高速バス・夜行バス・空港連絡バス','はじめは全部がオンです')],['α ver. とは','開発中の試験版のことです。さがせる会社や見せ方は、これから増えたり変わったりします。'],['地図から選ぶ','出発か到着を押して「地図で選ぶ」を選び、地図を押します。'],['はじめからやり直す','右上の「クリア」を押すか、「列車・バス」のタブを閉じると、最初の画面に戻ります。']]},
 {h:'2．経路をくらべる',i:'swap',f:'tr-list',g:['<b>早く着く・安い・乗り換え</b>　並べ替え','<b>経路</b>　押すと、地図に線が出る','<b>くわしく</b>　乗り場・途中の停留所・区間ごとの運賃'],m:[['前の便・あとの便','バスは、一覧の上と下のボタンで前後の時間の便を見られます。'],['車のルートとは別です','ここでさがした経路は、「ルート・費用」の行程には入りません。']]},
 {h:'3．くわしく見る',i:'clock',f:'tr-det',nomark:1,m:[['列車の時刻は目安です','平均の待ち時間から計算した時刻で、時刻表の時刻とは違います。乗る列車は「Googleマップで時刻を見る」や、鉄道会社の案内で確かめてください。経路・所要時間・運賃をくらべるのに使います。'],['バスの時刻','公開されている時刻表の時刻です。非公式のサービスなので、正しさは保証されません。運休や遅れ、変更は、バス会社の案内で確かめてください。'],['バスが見つからないとき','時刻表を公開していない会社のバスは出ません（高速バス・観光地のバスに多く、夜行バスはほとんど出ません）。「Googleマップで調べる」から同じ区間を開けます。'],['1日に使える回数','さがせる回数に上限があります。「今日の検索の回数がいっぱいになりました」と出たら、次の日にまた使えます。'],['送られるもの','さがすときに送るのは、出発・到着の場所と日時、条件だけです。結果は保存しません。'],['出典','列車：NAVITIME　バス：Transit API　駅の一覧：© OpenStreetMap contributors']]}
]},
{id:'sheet',i:'sheet',t:'行程表（しおり）',s:'印刷・PDF・手書き',b:[
 {h:'旅のしおりを作る',i:'sheet',p:'「ルート・費用」タブの「行程表を作成」を押します。上でA4・B5を選び、「印刷 / PDF保存」へ。',f:'sheet',m:[['書き込み',`下の道具で、用紙に手書き・テキスト・付箋・写真を置けます。青い丸でつかんで移動、右下の丸で大きさ、✕で削除。印刷・PDFにもそのまま出ますが、画面を閉じると消えます。`],['スマホでアプリに戻る','左上の「アプリに戻る」を押します。用紙は2本の指で広げると大きくなります。'],['泊まりの旅','宿泊地があると、日ごとにページを分けます。'],['1人あたりの予算','人数は「割り勘」で決めた数を使います。']]}
]},
{id:'settle',i:'settle',t:'割り勘',s:'ルートと費用を人数で割る',b:[
 {h:'1人いくらかを出す',i:'settle',p:`${RB} ${B('settle','割り勘')} を押します。`,f:'settle',g:['人数を決める（運転手も入れる）','入れるルートにチェック','駐車場代・食事代などを追加'],m:[['保存していないルートがあるとき','上に「今のルート」として出ます。「保存して入れる」で加わります。'],['候補で保存しただけのルート','チェックを外すと、合計に入りません。']]}
]},
{id:'custom',i:'custom',t:'カスタム',s:'温泉・スキー場・高速道路など',b:[
 {h:'地図に出すものを選ぶ',i:'custom',f:SP?'sp-custom':'custom',...(SP?{p:'いちばん上に「マップの編集」があります。テキスト・付箋・図形・写真・ペンを押すと、そのまま地図に書き込めます。'}:{}),g:SP?0:['場所の検索','<b>全国の地点</b>　温泉街・スキー場・空港・新幹線の駅・日本百名山・アウトレット','<b>周辺の施設</b>　今見ている範囲から探す','<b>路線・道路の強調</b>','<b>アイソクロンマップ</b>']},
 {h:'こんなふうに出ます',v:[['onsen','温泉街とスキー場','引いて見ると主な所だけ、寄ると全部'],['hwy','高速道路の強調','もう一度押すと消える'],['rings','距離円','ピンの「距離円」から']],m:[['周辺の施設',L('押すと印が出て、もう一度押すと消えます','地図を動かしたあとは、下の「このエリアを検索」で探し直せます','出るのは1種類につき20件までです。多い所では、地図を寄せてから探してください')],['空港','黒い印は主要空港（羽田・成田・伊丹・関西・神戸・中部・新千歳・仙台・福岡・那覇）、紫の印はそのほかの空港です。'],['新幹線の駅','停車駅と、線路を細い線で出します（秋田・山形新幹線の区間を含む）。'],['日本百名山','押すと標高と都道府県が出ます。印は山頂の位置なので、車で行くときは登山口や駐車場を目的地にしてください。'],['アウトレット','全国32か所です（2026年12月に、営業していることを確かめたもの）。営業時間は「公式ページ」で確かめてください。'],['距離円','いくつでも描けて、「レイヤー」で1つずつ消せます。']]},
 {h:'アイソクロンマップ（○分で行ける範囲）',i:'iso',p:'車・徒歩・自転車で、その時間に着ける範囲を色で描きます。',v:[['iso-panel','時間と移動手段を選ぶ','場所を検索するか、「現在地を基準にする」'],['iso','色の面が行ける範囲','青30分・緑60分']],m:[['長い時間を選んだとき','車は60分、徒歩と自転車は120分までが、道路に沿って計算した範囲です。それを超える時間は、平均の速さから出した円（直線距離の目安）になります。色の一覧に「直線距離の目安」と出ます。']]}
]},
{id:'tour',i:'tour',t:'観光特集',s:'全国の見どころを探す',b:[
 {h:'県と分類でしぼり込む',i:'tour',f:'tour',g:['都道府県（右の欄でことば検索も）','絶景・温泉・歴史・レジャー・グルメ','<b>たたむ</b>　一覧を小さくする'],p:'一覧を押すと地図がその場所へ動き、そのままルートに入れられます。',m:[['開き方',`${TB}${B('tool','機能')} の中の「観光特集」です。「閉じる」で終わります。`]]}
]},
{id:'edit',i:'edit',t:'マップの編集',s:'文字・付箋・図形・写真・手書き',b:[
 {h:'地図に書き込む',i:'edit',...(SP?{p:`${B('custom','カスタム')} のいちばん上にあります。終わったら、左上の「カスタム」で戻ります。`}:{}),f:'edit',g:['<b>テキスト・付箋</b>　置いてすぐ入力。直すときはダブルタップ','<b>図形</b>とアイコン','<b>写真</b>　枠は白・黒・なし','<b>ペン</b>　手書き','元に戻す・やり直す']},
 {h:'図形とアイコン',i:'shape',f:'shapes',p:'四角・円・星・矢印のほか、宿・電車・新幹線・キャンプ・温泉・星空。'},
 {h:'手書き（ペン）',i:'pen',f:'pen',p:'道具と色を選んで、地図の上に直接書きます。書いている間、地図は動きません。動かすときは、選んでいる道具をもう一度押します。',m:[['マーカー・消しゴム',L('マーカーは蛍光ペンのように透け、文字の上に引いても文字は薄くなりません','消しゴムは、なぞった所の線だけを消します（大・小）','「手書きを全部消す」のあとも、「元に戻す」で戻せます')]]},
 {h:'動かす・整える',k:[['swap','移動・大きさ・回転','ドラッグで移動、四隅で大きさ、上の丸で回転'],['group','まとめて選ぶ（PC）','Shift を押しながら押す。⌘/Ctrl＋G でグループ化'],['copy','コピー・貼り付け','⌘/Ctrl＋C・V。ほかのアプリの文字や画像も貼れる'],['text','文字の幅','左右の細長いつまみで、大きさを変えずに幅だけ広げる']],m:[['細かい設定',L('選ぶと、色・太さ・書体・透明度・前後の重なり・複製・削除のボタンが出ます','「地図に合わせて拡大」をオンにすると、地図の拡大・縮小に合わせて伸び縮みします','グループの解除は ⌘/Ctrl＋Shift＋G','パネルの下の小さな矢印でパネルをたたむと、地図の左上も使えます')],['保存','この端末に自動で保存されます。写真は縮めて保存し、撮影場所などの情報は残しません。']]}
]},
{id:'layer',i:'layer',t:'レイヤー',s:'地図に重ねたものの管理',b:[
 {h:'出す・隠す・消す',i:'layer',p:`${RB} ${B('layer','レイヤー')} を押します。ルート・ピン・距離円・軌跡・書き込みなどが並びます。`,f:'layer',g:['表示／非表示','色を変える','削除','今のレイヤーをまとめて保存','行程をもう一度編集する']},
 {h:'まとめて保存・呼び出す',i:'sheet',p:`「保存」で名前を付けて残します（最大300件）。呼び出すときは ${B('set','設定')} →「保存したレイヤー」。計画を何通りも残しておくのに便利です。`}
]},
SP?{id:'img',i:'photo',t:'地図を写真に残す',s:'ボタンのない画面をスクリーンショット',b:[
 {h:'地図だけの画面にする',i:'photo',p:`${B('tool','機能')} の「地図だけ表示」を押すと、検索欄・タブ・ボタンが消えます。そのままスマホのスクリーンショットを撮ってください。画面を1回押すと元に戻ります。`,v:[['sp-tool','「地図だけ表示」を押す','「機能」の上のほう'],['sp-clean','ボタンが消えたところ','動かす・拡大するのは、このままできます']],m:[['消えないもの','Google や OpenStreetMap などの出典は、地図を使う決まりなので残ります。防災の帯も出ます。'],['画像やPDFのファイルがほしいとき','PCで開くと「画像出力」が使えます。印刷用の大きな地図も作れます。']]}
]}:{id:'img',i:'img',t:'画像出力',s:'画像・PDFで共有、印刷',b:[
 {h:'地図を画像にする',i:'img',p:`${RB} ${B('img','画像出力')} を押します。`,f:'imgout',g:['できあがりの見本','<b>表示中の地図</b>か、<b>地図だけ</b>（全国・地方をA4などの大きさで）','細かさ。印刷するなら300','PNG・JPG・PDF','押すと画像ができる'],m:[['写すものを選ぶ','ルート・ピン・書き込みなどを1つずつ選べます。'],['地図だけ','地名入りの全国・地方の地図です。海を白や透明にできます（JPG・PDFは透明にできないため白になります）。'],['スマホでは',`画像出力の代わりに、${B('tool','機能')} の「地図だけ表示」でボタンを隠して、スクリーンショットを撮ります。`],['時間','大きな範囲は20秒ほどかかります。画像の下に、縮尺・方位・出力日時が小さく入ります。']]}
]},
{id:'track',i:'track',t:'現在地・タクシー',s:'走った道を記録する',b:[
 {h:'タクシーメーター（追跡と記録）',i:'track',p:`${RB} ${B('track','タクシーメーター')} を押すと、現在地を追いながら、距離と「運賃」を出します。東京の運賃をまねた遊びの表示です。`,v:[['taxi','走っているとき','「賃走」で始め、「精算」で終わる'],['receipt','精算すると','領収書が出て、走った道がレイヤーに残る']],m:[['乗りごこち（スマホ）',L('スマホの加速度センサーで、車や電車のゆれと急な動きを測ります。右の棒人間が、体が感じる向きに倒れます（足もとの▲が前。ブレーキは前、発車はうしろ、左カーブは右）。強さはGで出ます','iPhoneは、はじめに「乗りごこちを測る」を押して許可してください','画面の上を、進む向きに合わせて置くと、倒れる向きが合います','「賃走」の間の加速度の最大は、領収書に出ます。料金表の下の設定で、出さないこともできます','測った値は、この端末の外に送りません。運転中は画面を見ないでください')],['記録のしかた',L('位置は1分に1回記録します','画面を消している間は位置を取れないため、その区間は点線でつなぎます',`${B('tool','機能')} の「画面を消さない」をオンにしておくと途切れにくくなります`)]]},
 {h:'現在地',i:'loc',p:`${B('loc','現在地')} は、今いる場所へ1回だけ地図を動かします。位置情報の許可が必要です。スマホでは、アプリを開いたときにも今いる場所のまわりを表示します。`}
]},
{id:'tools',i:'tool',t:'機能メニュー',s:'雨雲・渋滞・天気・防災・観光',b:[
 {h:'開き方と、できること',i:'tool',p:`${TB}${B('tool','機能')} を押します。右のスイッチでオン・オフします。まわりの余白を押すと閉じます。`,f:'tools',k:[['hw','高速の通行止め・規制','公式のハイウェイ交通情報を開く'],['awake','画面を消さない','表示中は、スマホやPCをスリープさせない'],['tsunami','津波情報','警報の出た沿岸を縁取る'],['quake','地震情報・緊急地震速報','上の黒い帯に流し、最大震度4以上で県を色分け'],['quest','特別警報','発表中は、いちばん上の帯に種類と地域を出す'],['evac','緊急避難','近くの海抜40m以上の所と道すじ']],m:[['津波情報の色',`<span class="hp-dot" style="--c:#a100c8"></span>大津波警報　<span class="hp-dot" style="--c:#e0202a"></span>津波警報　<span class="hp-dot" style="--c:#f2c200"></span>津波注意報　<span class="hp-dot" style="--c:#4cb8e8"></span>若干の海面変動`],['帯の並び順','同時に出たときは、上から 緊急地震速報・津波情報・特別警報・列車の遅延 の順です。'],['防災の表示について','参考の表示です。避難は、自治体の指示と現地の標識に従ってください。']]},
 {h:'地図に重ねる',i:'rain',v:[['rain','雨雲レーダー','気象庁。1時間先まで'],['snow','積雪','深さとアメダスの観測'],['light','光害マップ','暗い所ほど星がよく見える。標準の地図の夜の画面になる'],['traffic','リアルタイム渋滞','緑・橙・赤で混み具合']],m:[['光害マップをオフにすると','もとの地図の種類と、明るい・暗い画面に戻ります。'],['光害マップの細かさ','もとのデータは約1kmごとです。拡大してもなめらかに見えますが、それより細かい違いまでは分かりません。']]},
 {h:'調べる',i:'sapa',v:[['weather','天気予報','オンにして地図を押すと、その県の週間と1時間ごと'],['sapa','SA/PA検索','名前・県・路線・施設で探す']],m:[['SA/PA検索の使い方',L('「静岡 温泉」「九州 ガソリン」のように、空白で区切って重ねられます','緑の「＋」は、コンビニ・売店が24時間営業の印です','<b>地図で見る</b>：その場所へ動いて、仮のピンを立てます','<b>経由地に追加</b>：いまのルートの、通る順番の所に入ります。走る向きの反対側（上り・下りが逆）のときは入れずに、お知らせします','全国の876か所。設備や駐車台数は変わることがあるので、公式の案内も確かめてください')]]}
]},
{id:'set',i:'set',t:'設定・共有・全消去',s:'別の端末へ移す・初期化',b:[
 {h:'別の端末に移す',i:'share',p:`${B('set','設定')} を開きます。`,f:'set',g:['<b>保存したレイヤー</b>　まとめて保存した地図を開く','<b>渡す</b>　移すほうの端末で押すと、6文字のコードが出る（期限は1年）','<b>受け取る</b>　もう一方の端末でコードを入れて「読込」。今あるものに追加される','<b>α/β機能の表示</b>（下で説明）','<b>アプリとして追加</b>　ホーム画面やデスクトップから、すぐに開ける','<b>アプリの初期化</b>（下で説明）','<b>利用規約</b>（下で説明）'],m:[['移るもの','保存ピン・ピン集合・保存したレイヤーと、いまの地図（文字・付箋・図形・写真、ルート、距離円、軌跡など）。受け取った側では「共有元の地図」として保存レイヤーに入ります。'],['ふだんの保存先','この端末のブラウザの中だけです。ブラウザのサイトデータを消すと、保存した内容も消えます。']]},
 {h:'開発中の機能を使う',i:'set',p:`${B('set','設定')} の「α/β機能の表示」をオンにします。はじめはオフで、開発中の機能のボタンは灰色になっていて押せません。`,m:[['オンで使えるもの',L('<b>列車・バス（α ver.）</b>：経路・時間・運賃をさがす','<b>遅延の案内（α ver.）</b>：下で説明')],['α・β とは','どちらも試験版です。動きや見た目が変わったり、うまく動かなかったりすることがあります。']]},
 {h:'遅延の案内（α ver.）',i:'transit',p:'登録した駅と路線に遅れや見合わせがあるときだけ、画面のいちばん上の黒い帯に流れます。',m:[['登録のしかた',L('「設定」の「遅延の案内」を押す','最寄り駅を入れる（ひらがなでも可・5駅まで）。その駅を通る路線が、全部入ります','よく使う路線は、名前を押して選ぶ')],['出る路線',L('都営地下鉄・都電荒川線・日暮里・舎人ライナー','東京メトロは準備中です','ほかの鉄道会社は、まだ出ません')],['いつの情報？','アプリを開いている間、1〜4分ごとに調べます。帯の「◯時◯分時点」が、鉄道会社が出した時刻です。都営は、15分以上の遅れが出たときか、見込まれるときに流れます。'],['正しさについて','公共交通オープンデータセンターのデータを使っています。正確さは保証されません。お出かけの前に、鉄道会社の公式の案内で確かめてください。鉄道会社へのお問い合わせはご遠慮ください。'],['保存されるもの','登録した駅と路線は、この端末にだけ保存します。送るのは、路線の番号だけです。']]},
 {h:'全消去',i:'clear',p:`${B('clear','全消去')} は、ルート・ピン・距離円・地図に残した道路・書き込み・軌跡などをまとめて消します（確認が出ます）。<b>「保存済みのピン集合」に入っているピンと、お気に入りだけが残ります。</b>`},
 {h:'アプリの初期化',i:'set',p:`${B('set','設定')} のいちばん下にあります。保存したレイヤー・ピン・ルート・お気に入りなどをすべて消し、設定も最初の状態に戻します。確認の画面で「初期化する」を押すまでは消えません。<b>消したものは元に戻せません。</b>`,m:[['残しておきたいものがあるとき','先に「渡す」でコードを発行しておくと、初期化のあとに「受け取る」で戻せます。'],['初期化したあと','次に開くと、利用規約への同意の画面がもう一度出ます。']]},
 {h:'利用規約',i:'set',p:`${B('set','設定')} のいちばん下にあります。はじめて開いたときに同意した内容を、いつでも読み直せます。`,m:[['とくに気をつけたいこと',L('運転中は操作しない。実際の標識や規制が優先','時間・料金・運賃・時刻・天気は目安。予約や出発の前に公式の案内で確かめる','地図や検索結果を、転載する・ためる・売ることはできない','行程表や画像は、自分と同行者がその旅行で使う範囲で')],['送られる情報','どの機能で、どのサービスに、何が送られるかは、規約の最後の「別表」にまとめています。']]}
]},
{id:'sp',i:'phone',t:'スマホで使う',s:'ホーム画面に追加・操作',b:[
 {h:'アプリのように使う',i:'phone',p:`${B('set','設定')} の下のほうの「アプリとして追加」からもできます。ホーム画面のアプリは、ブラウザと保存場所が別です。先に使っていたものは「渡す」「受け取る」で移せます。`,k:[['share','iPhone（Safari）','共有ボタン →「ホーム画面に追加」'],['phone','Android（Chrome）','メニュー →「アプリをインストール」か「ホーム画面に追加」']]},
 {h:'スマホの画面',v:[['sp-menu','右上のメニュー','ヘルプ・全消去・テーマ・設定'],['sp-tool','機能（下の帯の左端）','地図の種類、道路ラベル・地名、雨雲・防災など'],['sp-route','ルート・費用','下の画面は、上下にすべらせて大きさを変える']],m:[['PCとの違い',L('開くと、今いる場所のまわりを表示します（位置情報の許可が必要）','はじめは標準の地図・昼の画面です。変えると、次に開いたときも同じになります','割り勘・レイヤーなどのボタンは、画面のいちばん下に並びます（真ん中が現在地）','「マップの編集」は、「カスタム」のいちばん上にあります','画像出力はありません。「機能」の「地図だけ表示」でボタンを隠して、スクリーンショットを撮ります','時計と天気は出しません。緊急避難は「機能」の防災の欄から','温泉街・スキー場などは、北海道〜九州が見える大きさで表示します','地点の追加は、地図をダブルタップ')]]}
]},
{id:'faq',i:'quest',t:'困ったとき',s:'よくある質問',b:[
 {h:'よくある質問',i:'quest',q:1,m:[['アプリのバージョンを知りたい','地図の左下にある「V1.6.0」のような小さな文字です。パソコンは「Google」の右、スマホは「Google」の上に出ています。'],['地図が出ない・真っ白になる','検索欄の左の丸い矢印で、ページを再読み込みしてください。続くときは時間をおいて開き直すか、このアプリのリンクを教えてくれた人に知らせてください。'],['現在地が出ない','ブラウザ（またはスマホの設定）で、このサイトの位置情報を「許可」にしてください。屋内では位置がずれることがあります。'],['高速料金が実際と違う','ふつうは実際の料金とほぼ同じですが、一部の区間は距離からの概算になります。特別な割引・乗り継ぎなどで差が出ることもあります。正確な料金は、高速道路会社の料金検索で確かめてください。'],['所要時間が実際と違う','出発日時を入れると、その時間帯の混み具合を見込みます。事故・工事・通行止めは反映しきれないことがあるので、出発前に「機能 → 高速の通行止め・規制」も確認してください。'],['保存したものが消えた','保存はこのブラウザの中にあります。別のブラウザやシークレットモードで開いた、サイトデータを消した、ホーム画面のアプリとSafariを行き来した、といった場合は見えなくなります。別の端末へは「設定」の「ほかの端末に引き継ぐ」で移せます。'],['地図を押しても天気が出ない','「機能」の「天気予報」をオンにすると、地図を押した県の天気が出ます。ルートとマップの編集のタブを開いている間は出ません。']]}
]}];

/* ---------- 組み立て ---------- */
let D=null,box=null,cur='',q='';
const badge=(p,i)=>{const s=p[4],x=p[0]+(s==='r'?p[2]:(s==='t'||s==='b')?p[2]/2:0),y=p[1]+(s==='b'?p[3]:(s==='l'||s==='r')?p[3]/2:0);
  return `<i class="hp-bx" data-n="${i+1}" style="left:${p[0]}%;top:${p[1]}%;width:${p[2]}%;height:${p[3]}%"></i><b class="hp-nb" data-n="${i+1}" style="left:${Math.min(98,Math.max(2,x))}%;top:${Math.min(98,Math.max(2,y))}%">${i+1}</b>`;};
function img(n,alt,mk){const m=M[n];if(!m)return '';return `<button type="button" class="hp-im" data-z="${n}" aria-label="${esc(alt)}の図を大きく見る" style="aspect-ratio:${m.w}/${m.h}"><img loading="lazy" decoding="async" src="help-img/${n}.webp?v=${VER}" alt="${esc(alt)}" width="${m.w}" height="${m.h}">${mk?(m.m||[]).map((p,i)=>p&&i<mk?badge(p,i):'').join(''):''}</button>`;}
const more=(m,open)=>m?m.map(x=>`<details${open?' open':''}><summary>${esc(x[0])}</summary><div class="hp-tx">${x[1]}</div></details>`).join(''):'';
function block(b,id,i){
  let h=`<section class="hp-blk" id="hpB-${id}-${i}"><h4>${b.i?`<span class="hp-hi">${ic(b.i)}</span>`:''}${esc(b.h)}</h4>`;
  if(b.p)h+=`<p>${b.p}</p>`;
  if(b.f&&M[b.f]){const m=M[b.f],tall=m.h>m.w*.86,wide=m.w>=1200||(m.w>=1000&&!tall);
    h+=`<div class="hp-fig${b.g||b.k?(tall?' side':''):' solo'}${tall?' tall':''}${wide?' wide':''}">${img(b.f,b.h,b.g?b.g.length:0)}${b.g?`<ol>${b.g.map((g,j)=>`<li data-n="${j+1}"><i>${j+1}</i><span>${g}</span></li>`).join('')}</ol>`:(b.k&&tall?keys(b.k):'')}</div>`;
    if(b.k&&!tall)h+=keys(b.k);}
  else if(b.k)h+=keys(b.k);
  if(b.v){const sp=b.v.every(v=>M[v[0]]&&M[v[0]].h>M[v[0]].w*1.6);h+=`<div class="hp-gal${sp?' sp':''}">${b.v.map(v=>`<figure>${img(v[0],v[1],0)}<figcaption><b>${esc(v[1])}</b>${esc(v[2])}</figcaption></figure>`).join('')}</div>`;}
  h+=b.m?`<div class="hp-more">${b.q?'':'<span class="hp-ml">くわしく</span>'}${more(b.m)}</div>`:'';
  return h+'</section>';
}
const keys=k=>`<div class="hp-keys">${k.map(x=>`<div><span class="hp-ki">${ic(x[0])}</span><span><b>${esc(x[1])}</b>${esc(x[2])}</span></div>`).join('')}</div>`;
function homeHtml(){
  const st=[['search','行き先を探す','検索欄に入れて、候補を選ぶ','find'],['popup','「目的地」を押す','ルートに入る','route'],['route-pts','出発地を足す','「現在地を追加」か、地図を'+TAP,'route'],['sheet','行程表にする','印刷・PDFで旅のしおりに','sheet']];
  return `<div class="hp-hm"><h3>はじめての方へ</h3><div class="hp-steps">${st.map((s,i)=>`<button type="button" data-go="${s[3]}"><span class="hp-th">${M[s[0]]?`<img loading="lazy" decoding="async" src="help-img/${s[0]}.webp?v=${VER}" alt="">`:''}</span><span class="hp-sn">${i+1}</span><b>${s[1]}</b><small>${s[2]}</small></button>`).join('')}</div>
   <h3>知りたいことを選ぶ</h3><div class="hp-tiles">${D.map(c=>`<button type="button" data-go="${c.id}"><span class="hp-ti">${ic(c.i)}</span><b>${esc(c.t)}</b><small>${esc(c.s)}</small></button>`).join('')}</div></div>`;
}
function chapHtml(c){const i=D.indexOf(c),p=D[i-1],n=D[i+1];
  return `<div class="hp-ch"><header><span class="hp-ti">${ic(c.i)}</span><div><h3>${esc(c.t)}</h3><small>${esc(c.s)}</small></div></header>${c.b.map((b,j)=>block(b,c.id,j)).join('')}
   <nav class="hp-pn">${p?`<button type="button" data-go="${p.id}">‹ ${esc(p.t)}</button>`:'<span></span>'}${n?`<button type="button" data-go="${n.id}">${esc(n.t)} ›</button>`:'<span></span>'}</nav>
   ${c.b.some(b=>b.f||b.v)?'<p class="hp-cr">図の地図：地図データ ©2026 Google ほか（図の中に表示）。画面は2026年12月のものです。</p>':''}</div>`;}
const plain=h=>String(h||'').replace(/<svg[\s\S]*?<\/svg>/g,'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ');
function findHtml(){
  const ks=q.toLowerCase().split(/[\s　]+/).filter(Boolean);let n=0;const out=[];
  D.forEach(c=>c.b.forEach((b,j)=>{
    const parts=[b.p,...(b.g||[]),...(b.k||[]).map(x=>x[1]+'　'+x[2]),...(b.v||[]).map(x=>x[1]+'　'+x[2]),...(b.m||[]).map(x=>x[0]+'　'+x[1])].filter(Boolean).map(plain),all=(c.t+' '+b.h+' '+parts.join(' ')).toLowerCase();
    if(!ks.every(k=>all.includes(k)))return;n++;
    const hit=parts.find(t=>t.toLowerCase().includes(ks[0]))||parts[0]||'',at=Math.max(0,hit.toLowerCase().indexOf(ks[0])-18),cut=(at?'…':'')+hit.slice(at,at+72)+(hit.length>at+72?'…':'');
    const fig=b.f||(b.v&&b.v[0][0]);
    out.push([ks.every(k=>(b.h+c.t).toLowerCase().includes(k))?0:1,`<button type="button" class="hp-hit" data-go="${c.id}" data-b="${j}"><span class="hp-th">${fig&&M[fig]?`<img loading="lazy" decoding="async" src="help-img/${fig}.webp?v=${VER}" alt="">`:`<span class="hp-ti">${ic(b.i||c.i)}</span>`}</span><span><small>${esc(c.t)}</small><b>${esc(b.h)}</b><em>${esc(cut)}</em></span></button>`]);}));
  const h=out.sort((a,b)=>a[0]-b[0]).map(x=>x[1]).join('');
  return `<div class="hp-hm"><h3>${n?`「${esc(q)}」の説明　${n}件`:'見つかりませんでした'}</h3>${n?`<div class="hp-hits">${h}</div>`:'<p>別のことばで探してください。</p>'}</div>`;
}
function render(b){
  const body=box.querySelector('.hp-body'),c=D.find(x=>x.id===cur);
  body.innerHTML=q?findHtml():c?chapHtml(c):homeHtml();body.scrollTop=0;
  box.classList.toggle('in',!!(c&&!q)||!!q);
  box.querySelectorAll('.hp-nav button').forEach(x=>{const on=!q&&x.dataset.go===cur;x.classList.toggle('on',on);if(on)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');});
  if(b!=null){const e=body.querySelector('#hpB-'+cur+'-'+b);if(e){requestAnimationFrame(()=>{e.scrollIntoView({block:'start'});e.classList.add('hp-fl');});}}
}
function go(id,b){cur=id||'';q='';const i=box.querySelector('#hpQ');i.value='';render(b);}
function zoom(n){const m=M[n];if(!m)return;const z=document.createElement('div');z.className='hp-zoom';z.innerHTML=`<img src="help-img/${n}.webp?v=${VER}" alt="" style="--w:${Math.round(m.w/(m.w>=1000?1.1:1.35))}px"><button type="button" class="hp-x" aria-label="閉じる">✕</button>`;z.onclick=()=>z.remove();box.appendChild(z);}
function build(){
  D=CH();if(innerWidth<=600){const b=D[0].b,i=b.findIndex(x=>x.f==='sp-home');b.unshift(b.splice(i,1)[0]);}   // スマホでは、スマホの画面の説明を先に
  box=document.createElement('div');box.id='helpModal';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','使い方（ヘルプ）');
  box.innerHTML=`<div class="hp-card"><div class="hp-head"><button type="button" class="hp-bk" data-go="">‹ 目次</button><b>使い方</b><label class="hp-search">${sv(DRAW.search)}<input type="search" id="hpQ" placeholder="${innerWidth>600?'ことばで探す（例：休憩、印刷）':'ことばで探す'}" autocomplete="off" aria-label="ヘルプを検索"></label><button type="button" class="hp-x" data-x aria-label="閉じる">✕</button></div>
   <div class="hp-main"><nav class="hp-nav" aria-label="目次"><button type="button" data-go=""><span>${sv(DRAW.home)}</span>はじめに</button>${D.map(c=>`<button type="button" data-go="${c.id}"><span>${ic(c.i)}</span>${esc(c.t)}</button>`).join('')}</nav><div class="hp-body" tabindex="-1"></div></div></div>`;
  document.body.appendChild(box);
  box.addEventListener('click',e=>{if(e.target===box||e.target.closest('[data-x]'))return close();
    const g=e.target.closest('[data-go]');if(g)return go(g.dataset.go,g.dataset.b);
    const z=e.target.closest('[data-z]');if(z)return zoom(z.dataset.z);});
  const hi=(e,on)=>{const l=e.target.closest&&e.target.closest('.hp-fig [data-n]');if(!l)return;l.closest('.hp-fig').querySelectorAll('[data-n="'+l.dataset.n+'"]').forEach(x=>x.classList.toggle('hi',on));};
  box.addEventListener('mouseover',e=>hi(e,true));box.addEventListener('mouseout',e=>hi(e,false));
  let t=0;box.querySelector('#hpQ').addEventListener('input',e=>{clearTimeout(t);t=setTimeout(()=>{q=e.target.value.trim();render();},120);});
  document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!box.classList.contains('open'))return;const z=box.querySelector('.hp-zoom');if(z)z.remove();else close();});
  render();
}
function open(id){if(!box)build();if(typeof id==='string')go(id);box.classList.add('open');document.documentElement.classList.add('hp-open');}
function close(){if(box){box.classList.remove('open');document.documentElement.classList.remove('hp-open');}}

const css=document.createElement('style');css.textContent=`
#helpModal{display:none;position:fixed;inset:0;z-index:1400;background:rgba(0,0,0,.42);align-items:center;justify-content:center;padding:20px;--hp-r:#e0322b;}
#helpModal.open{display:flex;}
#helpModal button{font-family:inherit;color:inherit;}
#helpModal .hp-card{width:min(1080px,100%);height:min(88vh,860px);display:flex;flex-direction:column;background:var(--surface,#fff);color:var(--fg);border-radius:20px;box-shadow:0 24px 70px rgba(0,0,0,.35);overflow:hidden;position:relative;}
#helpModal .hp-head{flex:none;display:flex;align-items:center;gap:14px;padding:12px 14px 12px 22px;border-bottom:1px solid var(--line);}
#helpModal .hp-head>b{font-size:18px;font-weight:800;white-space:nowrap;}
#helpModal .hp-bk{display:none;border:none;background:none;color:var(--accent);font-size:15px;font-weight:700;padding:8px 6px 8px 0;cursor:pointer;white-space:nowrap;}
#helpModal .hp-search{flex:1;max-width:380px;margin-left:auto;display:flex;align-items:center;gap:8px;background:var(--fill);border-radius:11px;padding:0 12px;min-width:0;}
#helpModal .hp-search svg{width:17px;height:17px;flex:none;color:var(--muted);}
#helpModal .hp-search input{flex:1;min-width:0;border:none;background:none;color:var(--fg);font-size:14px;padding:10px 0;outline:none;font-family:inherit;}
#helpModal .hp-search:focus-within{box-shadow:0 0 0 2px var(--accent);}
#helpModal .hp-x{flex:none;border:none;background:var(--fill);width:34px;height:34px;border-radius:50%;font-size:14px;cursor:pointer;}
#helpModal .hp-main{flex:1;min-height:0;display:flex;}
#helpModal .hp-nav{flex:none;width:206px;overflow-y:auto;padding:12px 10px;border-right:1px solid var(--line);display:flex;flex-direction:column;gap:1px;}
#helpModal .hp-nav button{display:flex;align-items:center;gap:10px;border:none;background:none;border-radius:10px;padding:8px 10px;font-size:13.5px;font-weight:600;text-align:left;cursor:pointer;}
#helpModal .hp-nav span{display:grid;place-items:center;width:20px;height:20px;color:var(--muted);flex:none;}
#helpModal .hp-nav svg{width:19px;height:19px;}
#helpModal .hp-nav button:hover{background:var(--fill);}
#helpModal .hp-nav button.on{background:var(--accent-weak);color:var(--accent);font-weight:800;}#helpModal .hp-nav button.on span{color:inherit;}
#helpModal .hp-body{flex:1;min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:24px 30px 34px;outline:none;}
#helpModal h3{margin:0;font-size:19px;font-weight:800;line-height:1.4;}
#helpModal p{margin:0 0 12px;font-size:14px;line-height:1.8;}
#helpModal .hp-ti{display:grid;place-items:center;width:44px;height:44px;border-radius:13px;background:var(--accent-weak);color:var(--accent);flex:none;}
#helpModal .hp-ti svg{width:24px;height:24px;}
#helpModal .hp-hm h3{font-size:16px;margin:0 0 12px;}
#helpModal .hp-steps{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:28px;}
#helpModal .hp-steps button{position:relative;display:flex;flex-direction:column;align-items:flex-start;border:1px solid var(--line);background:none;border-radius:14px;padding:0 12px 12px;text-align:left;cursor:pointer;overflow:hidden;}
#helpModal .hp-steps .hp-th{align-self:stretch;margin:0 -12px 18px;height:112px;overflow:hidden;background:var(--fill);}
#helpModal .hp-steps img{width:100%;height:100%;object-fit:cover;object-position:left top;display:block;}
#helpModal .hp-steps button:nth-child(3) img{object-position:left 38%;}
#helpModal .hp-sn{position:absolute;left:12px;top:98px;width:28px;height:28px;border-radius:50%;background:var(--accent);color:#fff;font-weight:800;font-size:14px;display:grid;place-items:center;box-shadow:0 0 0 3px var(--surface,#fff);}
#helpModal .hp-steps b{font-size:14px;line-height:1.45;}#helpModal .hp-steps small,#helpModal .hp-tiles small{font-size:12px;color:var(--muted);line-height:1.55;}
#helpModal .hp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:10px;}
#helpModal .hp-tiles button{display:grid;grid-template-columns:44px 1fr;column-gap:11px;align-items:center;border:1px solid var(--line);background:none;border-radius:14px;padding:11px;text-align:left;cursor:pointer;}
#helpModal .hp-tiles b,#helpModal .hp-tiles small,#helpModal .hp-steps b,#helpModal .hp-steps small{word-break:auto-phrase;text-wrap:pretty;}#helpModal .hp-tiles .hp-ti{grid-row:span 2;}#helpModal .hp-tiles b{font-size:13.5px;line-height:1.35;align-self:end;}#helpModal .hp-tiles small{align-self:start;font-size:11.5px;line-height:1.4;}
#helpModal .hp-steps button:hover,#helpModal .hp-tiles button:hover,#helpModal .hp-hit:hover{border-color:var(--accent);}
#helpModal .hp-ch header{display:flex;align-items:center;gap:13px;margin-bottom:22px;}#helpModal .hp-ch header small{font-size:13px;color:var(--muted);}
#helpModal .hp-blk{margin:0 0 34px;scroll-margin-top:14px;border-radius:12px;}
#helpModal h4{margin:0 0 10px;font-size:16px;font-weight:800;display:flex;align-items:center;gap:8px;line-height:1.45;}
#helpModal .hp-hi{color:var(--accent);display:grid;}#helpModal .hp-hi svg{width:21px;height:21px;}
#helpModal .hp-b{display:inline-flex;align-items:center;gap:4px;padding:1px 9px 1px 6px;border-radius:8px;background:var(--fill);font-weight:700;font-size:.93em;white-space:nowrap;vertical-align:middle;position:relative;top:-1px;}
#helpModal .hp-b svg{width:16px;height:16px;transform:translateY(-.5px);}
#helpModal .hp-dot{display:inline-block;width:15px;height:5px;border-radius:3px;background:var(--c);margin:0 5px 2px 0;}
#helpModal .hp-im{display:block;position:relative;width:100%;padding:0;border:1px solid var(--line);border-radius:12px;background:var(--fill);cursor:zoom-in;box-sizing:content-box;}
#helpModal .hp-im img{display:block;width:100%;height:100%;border-radius:11px;object-fit:cover;}
html[data-theme="dark"] #helpModal img{filter:brightness(.9);}
#helpModal .hp-fig{display:grid;gap:16px;align-items:start;}
#helpModal .hp-fig .hp-im{max-width:calc(100% - 2px);}
#helpModal .hp-fig:not(.wide):not(.side) .hp-im{max-width:560px;}
#helpModal .hp-fig.solo.tall .hp-im{max-width:360px;}
#helpModal .hp-fig.side{grid-template-columns:minmax(0,400px) minmax(0,1fr);gap:24px;}
#helpModal .hp-bx{position:absolute;box-sizing:border-box;border:2px solid var(--hp-r);border-radius:8px;pointer-events:none;transition:background .12s;}
#helpModal .hp-nb{position:absolute;transform:translate(-50%,-50%);min-width:20px;height:20px;border-radius:10px;background:var(--hp-r);color:#fff;font-size:12px;font-weight:800;display:grid;place-items:center;box-shadow:0 0 0 2px #fff;pointer-events:none;transition:transform .12s;}
#helpModal .hp-bx.hi{background:rgba(224,50,43,.16);}#helpModal .hp-nb.hi{transform:translate(-50%,-50%) scale(1.25);}
#helpModal ol{list-style:none;margin:0;padding:0;display:grid;gap:3px;align-content:start;}
#helpModal .hp-fig:not(.side)>ol{grid-template-columns:repeat(auto-fit,minmax(250px,1fr));column-gap:18px;}
#helpModal ol li{display:flex;gap:10px;font-size:13.5px;line-height:1.65;padding:5px 8px 5px 4px;border-radius:9px;}
#helpModal ol li.hi{background:var(--fill);}
#helpModal ol li i{flex:none;font-style:normal;width:21px;height:21px;margin-top:1px;border-radius:50%;background:var(--hp-r);color:#fff;font-weight:800;font-size:12px;display:grid;place-items:center;}
#helpModal .hp-keys{display:grid;grid-template-columns:repeat(auto-fit,minmax(236px,1fr));gap:8px;align-content:start;}
#helpModal .hp-fig .hp-keys{grid-template-columns:1fr;}
#helpModal .hp-keys>div{display:flex;gap:12px;align-items:center;background:var(--fill);border-radius:13px;padding:10px 12px;font-size:12.5px;line-height:1.55;}
#helpModal .hp-keys b{display:block;font-size:13.5px;}
#helpModal .hp-ki{flex:none;width:42px;height:42px;border-radius:12px;background:var(--surface,#fff);display:grid;place-items:center;box-shadow:0 1px 3px rgba(0,0,0,.12);}
html[data-theme="dark"] #helpModal .hp-ki{background:var(--fill);}
#helpModal .hp-ki svg{width:22px;height:22px;}
#helpModal .hp-gal{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;align-items:start;}
#helpModal .hp-gal.sp{grid-template-columns:repeat(auto-fill,minmax(200px,250px));}
#helpModal figure{margin:0;min-width:0;}#helpModal figure .hp-im{width:calc(100% - 2px);}
#helpModal figcaption{font-size:12.5px;color:var(--muted);line-height:1.6;padding:7px 2px 0;}#helpModal figcaption b{display:block;color:var(--fg);font-size:13.5px;}
#helpModal .hp-more{margin-top:14px;}#helpModal .hp-ml{display:block;font-size:12px;font-weight:700;color:var(--muted);margin:0 0 5px 2px;}
#helpModal details{background:var(--fill);border-radius:11px;margin-bottom:5px;}
#helpModal summary{list-style:none;cursor:pointer;padding:10px 36px 10px 13px;font-size:13.5px;font-weight:700;position:relative;}
#helpModal summary::-webkit-details-marker{display:none;}
#helpModal summary::after{content:"";position:absolute;right:15px;top:50%;width:7px;height:7px;border-right:1.7px solid var(--muted);border-bottom:1.7px solid var(--muted);transform:translateY(-70%) rotate(45deg);transition:transform .15s;}
#helpModal details[open] summary::after{transform:translateY(-30%) rotate(-135deg);}
#helpModal .hp-tx{padding:0 14px 12px 13px;font-size:13.5px;line-height:1.75;}#helpModal .hp-tx ul{margin:2px 0 0;padding-left:1.25em;}#helpModal .hp-tx li{margin:2px 0;}
#helpModal .hp-pn{display:flex;justify-content:space-between;gap:10px;border-top:1px solid var(--line);padding-top:16px;}
#helpModal .hp-pn button{border:none;background:var(--fill);border-radius:11px;padding:11px 15px;font-size:13.5px;font-weight:700;color:var(--accent);cursor:pointer;}
#helpModal .hp-cr{font-size:11.5px;color:var(--muted);margin:14px 0 0;}
#helpModal .hp-hits{display:grid;gap:8px;}
#helpModal .hp-hit{display:grid;grid-template-columns:104px 1fr;gap:14px;align-items:center;border:1px solid var(--line);background:none;border-radius:14px;padding:9px;text-align:left;cursor:pointer;}
#helpModal .hp-hit .hp-th{height:66px;border-radius:9px;overflow:hidden;background:var(--fill);display:grid;place-items:center;}#helpModal .hp-hit img{width:104px;height:66px;object-fit:cover;object-position:left top;display:block;}
#helpModal .hp-hit small,#helpModal .hp-hit em{display:block;font-size:12px;color:var(--muted);font-style:normal;line-height:1.55;}#helpModal .hp-hit b{font-size:14px;}
#helpModal .hp-fl{animation:hpfl 1.6s ease-out;}@keyframes hpfl{0%,35%{box-shadow:0 0 0 8px var(--accent-weak);background:var(--accent-weak);}100%{box-shadow:0 0 0 8px transparent;background:transparent;}}
#helpModal .hp-zoom{position:fixed;inset:0;z-index:5;background:rgba(0,0,0,.82);overflow:auto;display:grid;cursor:zoom-out;padding:14px;}
#helpModal .hp-zoom img{margin:auto;width:var(--w);max-width:none;border-radius:10px;}
#helpModal .hp-zoom .hp-x{position:fixed;right:18px;top:calc(18px + env(safe-area-inset-top));background:#fff;color:#111;box-shadow:0 2px 10px rgba(0,0,0,.4);}
@media(min-width:861px){#helpModal .hp-zoom img{max-width:calc(100vw - 28px);max-height:calc(100vh - 28px);width:auto;}}
@media(max-width:860px){
 #helpModal{padding:0;align-items:flex-end;}
 #helpModal .hp-card{height:94dvh;border-radius:20px 20px 0 0;}
 #helpModal .hp-nav{display:none;}
 #helpModal .hp-head{padding:10px 12px 10px 16px;gap:10px;}
 #helpModal.in .hp-bk{display:block;}#helpModal.in .hp-head>b{display:none;}
 #helpModal .hp-body{padding:18px 16px calc(26px + env(safe-area-inset-bottom));}
 #helpModal .hp-search input{font-size:16px;}
 #helpModal .hp-steps{grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:24px;}
 #helpModal .hp-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}#helpModal .hp-tiles button{grid-template-columns:44px minmax(0,1fr);}
 #helpModal .hp-fig.side{grid-template-columns:1fr;gap:12px;}
 #helpModal .hp-fig.tall .hp-im{max-width:min(calc(100% - 2px),420px);margin:0 auto;}
 #helpModal .hp-fig>ol{grid-template-columns:1fr!important;}
 #helpModal .hp-gal{grid-template-columns:1fr 1fr;gap:12px 10px;}#helpModal .hp-gal.sp{grid-template-columns:1fr 1fr;}
 #helpModal .hp-nb{min-width:17px;height:17px;font-size:10.5px;box-shadow:0 0 0 1.5px #fff;}#helpModal .hp-bx{border-width:1.5px;border-radius:5px;}
}
@media(max-width:340px){#helpModal .hp-tiles{grid-template-columns:1fr;}}
@media(prefers-reduced-motion:reduce){#helpModal .hp-fl{animation:none;}}
`;document.head.appendChild(css);
window.tabiHelp={open,close};
})();
