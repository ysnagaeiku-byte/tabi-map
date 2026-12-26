/* ===== マップの編集（ドライブ版） =====
   地図の上に、テキスト・付箋・図形・写真を置く。置いたものは緯度経度に固定され、地図と一緒に動く。
   ・編集できるのは「マップの編集」タブを開いている間だけ（ふだんは地図やピンの操作を邪魔しない）
   ・文字や配置は localStorage、写真は IndexedDB。どちらもこの端末の中だけで、どこにも送らない
   ・写真は長辺1600pxに縮めて描き直してから保存する（撮影場所などの付加情報は残らない） */
(function(){
'use strict';
const K='tabi_edit_items',PHOTO_PX=1600,PHOTO_MAX=10,HIST_MAX=60;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const $=id=>document.getElementById(id);
const say=t=>{showStatus(t,false);hideStatusLater();};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const TRASH='<svg class="svgi" viewBox="0 0 24 24"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/><path d="M10 11v6M14 11v6"/></svg>';
const sv=d=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';
const IC={text:sv('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'),note:sv('<path d="M5 4.5h14v9.5l-5.5 5.5H5z"/><path d="M19 14h-5.5v5.5"/>'),
  shape:sv('<rect x="3.5" y="3.5" width="10" height="10" rx="1.5"/><circle cx="15.5" cy="15.5" r="5"/>'),photo:sv('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="m4 17.5 5-5 4 4 3-3 4.5 4.5"/>'),
  undo:sv('<path d="M8.5 5 4 9.5 8.5 14"/><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-3"/>'),redo:sv('<path d="M15.5 5 20 9.5 15.5 14"/><path d="M20 9.5H10a5.5 5.5 0 0 0 0 11h3"/>'),
  left:sv('<path d="M4 6h16M4 12h10M4 18h13"/>'),center:sv('<path d="M4 6h16M7 12h10M5.5 18h13"/>'),right:sv('<path d="M4 6h16M10 12h10M7 18h13"/>'),
  front:sv('<rect x="8" y="8" width="12" height="12" rx="2" fill="currentColor"/><path d="M5 15.5V6a2 2 0 0 1 2-2h8.5"/>'),back:sv('<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M19 8.5V17a2 2 0 0 1-2 2H8.5" /><path d="M12 12h8v8h-8z" fill="currentColor"/>'),
  copy:sv('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5"/>'),del:TRASH,
  pen:sv('<path d="M4 20h4.2L20 8.2 15.8 4 4 15.8z"/><path d="M14.4 5.4l4.2 4.2"/>'),
  draw:sv('<path d="M3.5 17.5c2.2-3.2 4-4.6 5.4-4.1 2 .7-.6 4.6 1.4 5.2 1.6.5 3.3-2.9 5-6.1"/><path d="m14.6 13.8 5.6-8.6a1.4 1.4 0 0 0-2.3-1.5l-5.6 8.6-.5 2.9z"/>'),
  thin:sv('<path d="M5 19 16.5 7.5"/><path d="m15 6 3-3 3 3-3 3z"/>'),thick:sv('<path d="M5.5 18.5 15 9" stroke-width="3.6"/><path d="m14.5 6.5 3-3 3 3-3 3z"/>'),
  marker:sv('<path d="M4 20h7" stroke-width="3.2" opacity=".5"/><path d="m9.5 14.5 7.8-9.3a1.6 1.6 0 0 1 2.3-.2l.4.4a1.6 1.6 0 0 1-.1 2.3l-9.3 7.8z"/><path d="m9.5 14.5-1.8 3.2 3.2-1.8"/>'),
  eraser:sv('<path d="m9.5 19.5-5-5a1.8 1.8 0 0 1 0-2.5l7.5-7.5a1.8 1.8 0 0 1 2.5 0l5 5a1.8 1.8 0 0 1 0 2.5l-7.5 7.5z"/><path d="m7.5 9.5 7 7M9.5 19.5H20"/>')};
const PENS={thin:{l:'細いペン',w:2.5,o:1},thick:{l:'太いペン',w:6.5,o:1},marker:{l:'マーカー',w:18,o:.38}},ERASE=[11,42];
const PEN_COLS=['#1c1c1e','#ffffff','#ff3b30','#ff9500','#ffcc00','#34c759','#007aff','#a3d8ea','#00a9bc'];   // 青2色＝ホリゾンブルー・ブルードゥコートダジュール
const PEN_COL_NAME={'#a3d8ea':'ホリゾンブルー','#00a9bc':'ブルードゥコートダジュール'};
/* テキストの書体。手書き風・丸ゴシック等は Google Fonts の日本語フォント（いずれも SIL Open Font License 1.1＝商用利用・埋め込み可）。使うときだけ読み込む */
const CK=/Mac|iP(hone|ad|od)/.test(navigator.platform||'')?'⌘':'Ctrl+';   // ショートカットの表記（Mac は ⌘C、Windows は Ctrl+C）
const FONTS={sans:{l:'ゴシック',css:'-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP","Yu Gothic UI","Yu Gothic",Meiryo,sans-serif'},
  serif:{l:'明朝',css:'"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",serif'},
  maru:{l:'丸ゴシック',g:'Zen+Maru+Gothic:wght@500;700',css:'"Zen Maru Gothic",sans-serif'},
  klee:{l:'手書き風（鉛筆）',g:'Klee+One:wght@400;600',css:'"Klee One",cursive'},
  yomogi:{l:'手書き風（ペン）',g:'Yomogi',css:'"Yomogi",cursive'},
  kure:{l:'手書き風（筆ペン）',g:'Zen+Kurenaido',css:'"Zen Kurenaido",cursive'},
  pop:{l:'手書き風（丸文字）',g:'Hachi+Maru+Pop',css:'"Hachi Maru Pop",cursive'}};
const fontLoaded={};
function useFont(k){const f=FONTS[k];if(!f||!f.g||fontLoaded[k])return;fontLoaded[k]=1;const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+f.g+'&display=swap';document.head.appendChild(l);}
// アイコン：丸い下地（塗り）の上に絵柄（線の色）を描く。24×24の枠で描き、塗りの部分は currentColor
const ICONS={
  inn:['宿泊','#5856d6','<path d="M5 7.5v10M5 14.5h14v3M19 14.5V12a2 2 0 0 0-2-2h-6.5v4.5"/><circle cx="7.9" cy="11.6" r="1.4" fill="currentColor" stroke="none"/>'],
  train:['在来線','#34c759','<rect x="7" y="4.8" width="10" height="11" rx="2.6"/><path d="M7 10.3h10M9.4 15.8 8 19M14.6 15.8 16 19"/><circle cx="9.6" cy="13" r=".9" fill="currentColor" stroke="none"/><circle cx="14.4" cy="13" r=".9" fill="currentColor" stroke="none"/>'],
  shink:['新幹線','#007aff','<path d="M4 15.5h12.2c2.3 0 3.8-1 3.8-2.1 0-1.3-2.4-2.6-5.6-4L12.2 8.3H4z"/><path d="M6.3 11.3h3.6M4 18.7h16"/>'],
  camp:['キャンプ','#ff9500','<path d="M4.2 17.8 12 6l7.8 11.8z"/><path d="M10 17.8l2-4.2 2 4.2M3 17.8h18"/>'],
  onsen:['温泉','#ff3b30','<path d="M5 14.3c0 2.6 3.1 4.6 7 4.6s7-2 7-4.6"/><path d="M8.6 13c-1.1-1.3-1.1-2.4 0-3.6s1.1-2.4 0-3.6M12 13c-1.1-1.3-1.1-2.4 0-3.6s1.1-2.4 0-3.6M15.4 13c-1.1-1.3-1.1-2.4 0-3.6s1.1-2.4 0-3.6"/>'],
  sky:['星空','#1c1c1e','<path d="M15.2 6a6.2 6.2 0 1 0 3.9 11 5 5 0 0 1-3.9-11z"/><path d="M7.6 5.4l.55 1.3 1.3.55-1.3.55-.55 1.3-.55-1.3-1.3-.55 1.3-.55zM10.6 9.8l.35.85.85.35-.85.35-.35.85-.35-.85-.85-.35.85-.35z" fill="currentColor" stroke="none"/>']};
const isIcon=it=>it.t==='shape'&&!!ICONS[it.sh];
const SHAPES=[['rect','四角形'],['round','角丸'],['ellipse','円'],['tri','三角形'],['star','星'],['line','直線'],['arrow','矢印']].concat(Object.keys(ICONS).map(k=>[k,ICONS[k][0]]));
const SH_NAME=Object.fromEntries(SHAPES);
const COLORS=['#1c1c1e','#ffffff','#ff3b30','#ff9500','#ffcc00','#34c759','#30b0c7','#007aff','#5856d6','#af52de','#ff2d55','#8e8e93'];
const NOTES=['#ffe27a','#ffc9a3','#ffb8c9','#d9c7ff','#b5dcff','#bff0c9','#ffffff','#e5e5ea'];
const isCol=c=>/^#[0-9a-f]{6}$/i.test(c||'');
const isLine=it=>it.t==='shape'&&(it.sh==='line'||it.sh==='arrow');

let items=[],sel=null,on=false,ov=null,box=null,selEl=null,editing=null,pal=null,shMenu=false,phMenu=false,phFr='w',expanded=false,nAdd=0;
// 手書き：penMenu＝ペンの段を開いている／penMode＝使っている道具（null＝地図を動かせる）／drawId＝いま書き足している手書き（地図を動かすと新しい手書きになる）
let mini=false;   // パネルをたたんだ（細い帯だけ）
const FREE=t=>t==='text'||t==='note';   // 文字と付箋は、編集タブを開いていなくても動かせる・書き換えられる
let penMenu=false,penMode=null,penLast='thin',penCol='#ff3b30',mkCol='#ffcc00',eraseBig=false,drawId=null,cap=null;
let hist=[],hp=-1;
const els=new Map(),urls=new Map();   // 部品のid -> 要素 ／ 写真のid -> 表示用のURL
const get=id=>items.find(x=>x.id===id)||null;
/* 複数選択：Shift を押しながら押すと足す（もう一度押すと外す）。msel＝選んでいるもの全部（2つ以上のときだけ使う。sel はその中で最後に選んだもの） */
let msel=new Set();
function grp(){   // まとめて選んでいるもの（2つ以上）。なければ null
  if(!sel||msel.size<2||!msel.has(sel)){msel.clear();return null;}
  for(const id of [...msel])if(!get(id))msel.delete(id);
  if(msel.size<2||!msel.has(sel)){msel.clear();return null;}
  return [...msel].map(get);}
const selIds=()=>{const g=grp();return g?g.map(i=>i.id):(sel&&get(sel)?[sel]:[]);};
/* グループ：同じ gp を持つものは、押すと全部選ばれ、一緒に動く */
const mem=id=>{const it=get(id);if(!it||!it.gp)return [id];const a=items.filter(x=>x.gp===it.gp).map(x=>x.id);return a.length>1?a:[id];};
function pickSet(ids,last){if(ids.length>1){msel=new Set(ids);sel=ids.includes(last)?last:ids[ids.length-1];}else{msel.clear();sel=ids[0]||null;}pal=null;shMenu=false;phMenu=false;frame();panel();}
const wholeGroup=G=>!!(G&&G[0].gp&&G.every(x=>x.gp===G[0].gp)&&items.filter(x=>x.gp===G[0].gp).length===G.length);
function regroup(arr){const m={},n={};arr.forEach(x=>{if(x.gp)n[x.gp]=(n[x.gp]||0)+1;});arr.forEach(x=>{if(!x.gp)return;if(n[x.gp]<2){delete x.gp;return;}x.gp=m[x.gp]||(m[x.gp]=uid());});return arr;}   // 複製・貼り付けしたものは別のグループにする
function groupSel(){endText();const ids=selIds();if(ids.length<2){say('2つ以上選ぶとグループにできます（Shift を押しながら押す）');return;}const g=uid();ids.forEach(i=>{get(i).gp=g;});commit();frame();panel();say(ids.length+'個をグループにしました');}
function ungroupSel(){endText();const ids=selIds();let n=0;ids.forEach(i=>{const it=get(i);if(it.gp){delete it.gp;n++;}});if(!n)return;commit();frame();panel();say('グループを解除しました');}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);

/* ---------- 写真の置き場（IndexedDB） ---------- */
let dbP=null;
function db(){if(!dbP)dbP=new Promise((ok,ng)=>{const r=indexedDB.open(typeof WORLD!=='undefined'&&WORLD?'tabi_edit_world':'tabi_edit',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('img'))r.result.createObjectStore('img',{keyPath:'id'});};r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error);}).catch(e=>{dbP=null;throw e;});return dbP;}
function tx(mode,fn){return db().then(d=>new Promise((ok,ng)=>{const t=d.transaction('img',mode),rq=fn(t.objectStore('img'));t.oncomplete=()=>ok(rq&&rq.result);t.onerror=t.onabort=()=>ng(t.error||new Error('idb'));}));}
const imgPut=(id,blob)=>tx('readwrite',s=>s.put({id,blob}));
const imgGet=id=>tx('readonly',s=>s.get(id));
const dataCache=new Map();   // 写真の data URL（コピーのとき、その場でクリップボードに入れるため先に作っておく）
const cacheData=(id,b)=>{if(dataCache.has(id))return;const r=new FileReader();r.onload=()=>dataCache.set(id,r.result);r.readAsDataURL(b);};
const usedImgs=()=>new Set(items.filter(i=>i.t==='photo').map(i=>i.img));
async function imgUrls(){   // 表示に要る写真を読み出してURLにする
  for(const id of usedImgs()){if(urls.has(id))continue;
    try{const r=await imgGet(id);if(r&&r.blob){urls.set(id,URL.createObjectURL(r.blob));items.filter(i=>i.img===id).forEach(paint);cacheData(id,r.blob);}}catch(e){}}
  for(const id of usedImgs())if(!dataCache.has(id))imgGet(id).then(r=>{if(r&&r.blob)cacheData(id,r.blob);}).catch(()=>{});}
async function imgSweep(){   // 起動時に、どこからも使われていない写真を片付ける
  try{const keys=await tx('readonly',s=>s.getAllKeys()),u=usedImgs(),dead=(keys||[]).filter(k=>!u.has(k));if(dead.length)await tx('readwrite',s=>{dead.forEach(k=>s.delete(k));});}catch(e){}}

/* ---------- データ ---------- */
const gpOf=i=>typeof i.gp==='string'&&i.gp?i.gp.slice(0,40):undefined;
function clean(a){   // 保存分の読み込み：おかしな値を落とす
  const n=(v,d,lo,hi)=>{v=+v;return isFinite(v)?clamp(v,lo,hi):d;};
  const strokes=s=>(Array.isArray(s)?s:[]).filter(k=>k&&Array.isArray(k.p)&&k.p.length>=2&&k.p.length%2===0&&k.p.every(v=>typeof v==='number'&&isFinite(v))).slice(0,3000)
    .map(k=>({c:isCol(k.c)?k.c:'#1c1c1e',w:n(k.w,2,.05,400),o:n(k.o,1,.05,1),p:k.p.slice(0,20000)}));
  return (Array.isArray(a)?a:[]).filter(i=>i&&i.id&&['text','note','shape','photo','draw'].includes(i.t)&&isFinite(i.lat)&&isFinite(i.lng)&&(i.t!=='shape'||SH_NAME[i.sh])&&(i.t!=='draw'||strokes(i.st).length)).map(i=>i.t==='draw'?({
    id:String(i.id),t:'draw',lat:+i.lat,lng:+i.lng,z:n(i.z,12,0,23),w:n(i.w,10,.5,20000),h:n(i.h,10,.5,20000),vw:n(i.vw,10,.5,20000),vh:n(i.vh,10,.5,20000),r:n(i.r,0,-720,720),sm:i.sm==='auto'?'auto':'map',
    op:n(i.op,1,.1,1),vis:i.vis!==false,gp:gpOf(i),st:strokes(i.st),fill:'none',stroke:'none',sw:3,col:'#1c1c1e',fs:18,b:false,al:'left',text:'',fr:''}):({
    id:String(i.id),t:i.t,sh:i.sh,img:i.img,lat:+i.lat,lng:+i.lng,z:n(i.z,12,0,23),w:n(i.w,160,4,6000),h:n(i.h,120,2,6000),r:n(i.r,0,-720,720),sm:i.sm==='map'?'map':'auto',
    fill:isCol(i.fill)?i.fill:'none',stroke:isCol(i.stroke)?i.stroke:'none',sw:n(i.sw,3,0,40),op:n(i.op,1,.1,1),col:isCol(i.col)?i.col:'#1c1c1e',fs:n(i.fs,18,6,300),b:!!i.b,al:['left','center','right'].includes(i.al)?i.al:'left',
    text:String(i.text||'').slice(0,4000),ff:FONTS[i.ff]?i.ff:'sans',fr:i.fr===true?'w':(i.fr==='w'||i.fr==='k'?i.fr:''),vis:i.vis!==false,gp:gpOf(i)}));
}
function persist(){try{localStorage.setItem(K,JSON.stringify(items));return true;}catch(e){say('端末の保存容量が足りず、編集した内容を保存できませんでした');return false;}}
function readText(){const e=editing&&els.get(editing),it=editing&&get(editing);if(e&&it)it.text=e.firstChild.innerText.replace(/\u00a0/g,' ').replace(/\n+$/,'').slice(0,4000);}
function commit(){readText();const s=JSON.stringify(items);if(hist[hp]===s)return;hist=hist.slice(0,hp+1);hist.push(s);if(hist.length>HIST_MAX)hist.shift();hp=hist.length-1;persist();if(layerOpen())renderLayerPanel();panel();}
function step(d){endText();if(hp+d<0||hp+d>=hist.length)return;hp+=d;items=clean(JSON.parse(hist[hp]));if(sel&&!get(sel))sel=null;persist();rebuild();imgUrls();panel();if(layerOpen())renderLayerPanel();}
const layerOpen=()=>{const p=$('layerPanel');return !!(p&&p.classList.contains('open'));};

/* ---------- 地図への重ね方 ---------- */
// 大きさ：map＝地図と同じ倍率で伸び縮み（範囲を示す図形向き）。auto＝寄っても大きくならず、引くとゆるやかに小さくなる（文字・写真向き）
function scaleOf(it){const d=(map.getZoom()||0)-it.z;return it.sm==='map'?Math.pow(2,d):clamp(Math.pow(2,d*.5),.14,1);}
const proj=()=>ov&&ov.getProjection&&ov.getProjection();
const toPx=it=>proj().fromLatLngToDivPixel(new google.maps.LatLng(it.lat,it.lng));
function setPx(it,x,y){const l=proj().fromDivPixelToLatLng(new google.maps.Point(x,y));it.lat=+l.lat().toFixed(7);it.lng=+l.lng().toFixed(7);}
function ensureOv(){
  if(ov)return;ov=new google.maps.OverlayView();
  ov.onAdd=function(){box=document.createElement('div');box.className='me-layer';this.getPanes().overlayMouseTarget.appendChild(box);
    google.maps.OverlayView.preventMapHitsAndGesturesFrom(box);   // 部品の上での操作を地図に渡さない（編集中だけ部品が反応する）
    selEl=document.createElement('div');selEl.className='me-sel me-ui';box.appendChild(selEl);box.classList.toggle('on',on);rebuild();};
  ov.draw=layout;ov.onRemove=function(){if(box)box.remove();box=selEl=null;els.clear();};ov.setMap(map);
}
function rebuild(){if(!box)return;els.forEach((e,id)=>{if(!get(id)){e.remove();els.delete(id);}});items.forEach(paint);layout();}
function shapeSvg(it){
  if(ICONS[it.sh]){const g=it.stroke==='none'?'#ffffff':it.stroke,bg=it.fill==='none'?'':`<circle cx="12" cy="12" r="11.6" fill="${it.fill}"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" preserveAspectRatio="none" width="100%" height="100%">${bg}<g color="${g}" fill="none" stroke="${g}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[it.sh][2]}</g></svg>`;}
  const w=it.w,h=it.h,s=it.stroke==='none'?0:it.sw,m=s/2,f=it.fill,a=`fill="${f}" stroke="${it.stroke}" stroke-width="${s}" stroke-linejoin="round"`;let g='';
  const W=Math.max(1,w-s),H=Math.max(1,h-s);
  if(it.sh==='rect'||it.sh==='round')g=`<rect x="${m}" y="${m}" width="${W}" height="${H}" rx="${it.sh==='round'?Math.min(W,H)*.18:0}" ${a}/>`;
  else if(it.sh==='ellipse')g=`<ellipse cx="${w/2}" cy="${h/2}" rx="${W/2}" ry="${H/2}" ${a}/>`;
  else if(it.sh==='tri')g=`<path d="M${w/2} ${m}L${w-m} ${h-m}L${m} ${h-m}Z" ${a}/>`;
  else if(it.sh==='star'){const p=[];for(let i=0;i<10;i++){const r=i%2?.4:1,t=-Math.PI/2+i*Math.PI/5;p.push((w/2+Math.cos(t)*r*W/2).toFixed(1)+' '+(h/2+Math.sin(t)*r*H/2).toFixed(1));}g=`<path d="M${p.join('L')}Z" ${a}/>`;}
  else{const c=it.stroke==='none'?'#1c1c1e':it.stroke,k=it.sw,y=h/2,hd=it.sh==='arrow'?Math.min(w*.6,k*3.2+6):0;
    g=`<path d="M${k/2} ${y}L${w-(hd?hd*.8:k/2)} ${y}" fill="none" stroke="${c}" stroke-width="${k}" stroke-linecap="round"/>`;
    if(hd)g+=`<path d="M${w} ${y}L${w-hd} ${y-hd*.55}L${w-hd} ${y+hd*.55}Z" fill="${c}"/>`;}
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" width="100%" height="100%">${g}</svg>`;
}
// 手書き：点の列をなめらかな線にする（中点を通る2次曲線）。点が1つなら丸い点
function penPath(p){
  const n=p.length,f=v=>Math.round(v*10)/10;if(n<4)return `M${f(p[0])} ${f(p[1])}l0 .01`;
  let d=`M${f(p[0])} ${f(p[1])}`;for(let i=2;i<n-2;i+=2)d+=`Q${f(p[i])} ${f(p[i+1])} ${f((p[i]+p[i+2])/2)} ${f((p[i+1]+p[i+3])/2)}`;return d+`L${f(p[n-2])} ${f(p[n-1])}`;
}
function drawSvg(it){
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-it.vw/2} ${-it.vh/2} ${it.vw} ${it.vh}" preserveAspectRatio="none" width="100%" height="100%">`+
    it.st.map(s=>`<path d="${penPath(s.p)}" fill="none" stroke="${s.c}" stroke-width="${s.w}"${s.o<1?` stroke-opacity="${s.o}"`:''} stroke-linecap="round" stroke-linejoin="round"/>`).join('')+'</svg>';
}
const lightCol=c=>{const n=parseInt(c.slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>150;};
/* 重なりの順：置いた順。ただしマーカーの線は「背景のない文字」の下に描く（上から半透明の色を重ねると文字が薄く見えるため）。
   背景のあるテキスト・付箋は不透明なので、その上に描き、乗算で重ねる（蛍光ペンと同じく、黒い文字は黒のまま、白い背景だけに色が付く）。
   マーカーより前（下）にある「背景のない文字」を、そのマーカーのすぐ上へ持ち上げる（文字どうしの順は保つ）。写真・図形・ペン・背景のある文字との上下は置いた順のまま */
const isMk=it=>it.t==='draw'&&Array.isArray(it.st)&&it.st.length>0&&it.st.every(s=>s.o<1);
const bareText=it=>it.t==='text'&&(!it.fill||it.fill==='none');
function applyZ(){const out=[];
  for(const x of items){if(isMk(x)){const up=out.filter(bareText);if(up.length){const rest=out.filter(y=>!bareText(y));out.length=0;out.push(...rest,x,...up);continue;}}out.push(x);}
  out.forEach((x,i)=>{const e=els.get(x.id);if(e){e.style.zIndex=i+1;e.classList.toggle('me-mk',isMk(x));}});}
function paint(it){   // 中身を作る・見た目を合わせる（位置と大きさは place）
  if(!box)return;let e=els.get(it.id);
  if(!e){e=document.createElement('div');e.dataset.id=it.id;e.className='me-it me-'+it.t;e.innerHTML=it.t==='text'||it.t==='note'?'<div class="me-tx"></div>':'<div class="me-in"></div>';
    bindItem(e,it.id);box.insertBefore(e,selEl);els.set(it.id,e);}
  const c=e.firstChild;e.style.opacity=it.op;applyZ();
  if(it.t==='text'||it.t==='note'){
    if(editing!==it.id&&c.textContent!==it.text)c.textContent=it.text;
    c.style.color=it.col;c.style.fontWeight=it.b?'800':'500';c.style.textAlign=it.al;useFont(it.ff);c.style.fontFamily=(FONTS[it.ff]||FONTS.sans).css;
    e.style.background=it.fill==='none'?'transparent':it.fill;
    const g=lightCol(it.col)?'rgba(0,0,0,.75)':'rgba(255,255,255,.9)';
    c.style.textShadow=it.t==='text'&&it.fill==='none'?`0 0 2px ${g},0 0 3px ${g},0 0 5px ${g}`:'none';   // 背景なしの文字は、地図の上でも読めるように縁をぼかす
  }else if(it.t==='shape')c.innerHTML=shapeSvg(it);
  else if(it.t==='draw')c.innerHTML=drawSvg(it);
  else{const u=urls.get(it.img);let im=c.querySelector('img');
    if(u){if(!im){c.textContent='';im=document.createElement('img');im.alt='';im.draggable=false;c.appendChild(im);}if(im.src!==u)im.src=u;}
    else c.innerHTML='<span class="me-noimg">写真を読み込めません</span>';
    e.classList.toggle('fr-w',it.fr==='w');e.classList.toggle('fr-k',it.fr==='k');}
}
function place(it){
  const e=els.get(it.id);if(!e)return;const s=scaleOf(it),txt=it.t==='text'||it.t==='note',c=e.firstChild;
  const W=it.w*s,hide=!it.vis||W>16000||it.h*s>16000||(W<2&&it.h*s<2);e.style.display=hide?'none':'';if(hide)return;
  const p=toPx(it);e.style.width=W+'px';
  if(txt){c.style.fontSize=it.fs*s+'px';const pd=it.t==='note'?it.fs*.75*s:(it.fill==='none'?0:it.fs*.4*s);e.style.padding=pd+'px';e.style.borderRadius=(it.t==='note'?3:6)*s+'px';
    e.style.height='auto';e.style.minHeight=it.t==='note'?it.h*s+'px':'0';
    const h=e.offsetHeight/s;if(it.t==='text'&&h>0)it.h=h;it._h=h;}   // 文字の高さは中身に合わせる
  else{it._h=it.h;e.style.height=it.h*s+'px';}
  const H=it._h*s;e.style.left=p.x-W/2+'px';e.style.top=p.y-H/2+'px';e.style.transform=it.r?`rotate(${it.r}deg)`:'none';
}
function layout(){if(!box||!proj())return;items.forEach(place);frame();}

/* ---------- 選択枠とつまみ ---------- */
const HANDLES={shape:['nw','ne','sw','se','n','s','e','w'],note:['nw','ne','sw','se','n','s','e','w'],photo:['nw','ne','sw','se'],draw:['nw','ne','sw','se'],text:['nw','ne','sw','se','e','w']};
function frame(){
  if(!selEl)return;const g=on?grp():null;els.forEach((e,id)=>e.classList.toggle('me-ms',!!g&&msel.has(id)));
  if(g){selEl.style.display='none';selEl.dataset.k='';return;}
  const it=sel&&get(sel);
  if(!on||!it||!it.vis||!els.get(it.id)||els.get(it.id).style.display==='none'){selEl.style.display='none';selEl.dataset.k='';return;}
  const s=scaleOf(it),W=it.w*s,H=it._h*s,p=toPx(it);
  let hs=isLine(it)?['p1','p2']:(isIcon(it)?['nw','ne','sw','se']:HANDLES[it.t]).filter(h=>h.length===2||(h==='n'||h==='s'?W>=54:H>=54||it.t==='text'));   // 文字は小さくても左右のつまみ（幅だけ変える）を出す
  if(editing===it.id)hs=[];else if(!isLine(it))hs=hs.concat('rot');
  const key=it.id+hs.join();if(selEl.dataset.k!==key){selEl.dataset.k=key;selEl.innerHTML=hs.map(h=>`<i class="me-h h-${h}" data-h="${h}"></i>`).join('');selEl.querySelectorAll('.me-h').forEach(bindHandle);}
  Object.assign(selEl.style,{display:'block',left:p.x-W/2+'px',top:p.y-H/2+'px',width:W+'px',height:H+'px',transform:`rotate(${it.r}deg)`,zIndex:items.length+5});
  selEl.classList.toggle('ln',isLine(it));selEl.classList.toggle('sm',it.t==='text'&&H<54);   // 低い文字は左右のつまみを外側へ出し、四隅と重ならないように
}
function select(id){if(editing&&editing!==id)endText();if(sel!==id){pal=null;shMenu=false;phMenu=false;}sel=id;frame();panel();}
let tapT=0,tapId=null;
function drag(el,e,move,done){   // 指・マウスを離すまで追う
  const x0=e.clientX,y0=e.clientY,pid=e.pointerId;let moved=false;try{el.setPointerCapture(pid);}catch(_){}
  const mv=v=>{if(v.pointerId!==pid)return;const dx=v.clientX-x0,dy=v.clientY-y0;if(!moved&&Math.hypot(dx,dy)<4)return;moved=true;v.preventDefault();move(dx,dy,v);};
  const up=v=>{if(v.pointerId!==pid)return;['pointermove','pointerup','pointercancel'].forEach((n,i)=>el.removeEventListener(n,i?up:mv));done(moved);};
  el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
}
function bindItem(el,id){
  el.addEventListener('pointerdown',e=>{
    if(editing===id||e.button>0||!e.isPrimary)return;
    const it=get(id);if(!it||(!on&&!FREE(it.t)))return;e.preventDefault();e.stopPropagation();if(document.activeElement&&document.activeElement.blur&&document.activeElement!==document.body)document.activeElement.blur();
    let ids=[id],unsel=false;const sh=on&&e.shiftKey,M=mem(id),cur=on?selIds():[],inSel=M.every(i=>cur.includes(i));
    if(sh){if(editing)endText();
      if(inSel){unsel=true;ids=cur;}   // 選んであるものは、動かさずに離したら外す（動かせばまとめて移動）
      else{pickSet(cur.filter(i=>!M.includes(i)).concat(M),id);ids=selIds();}}
    else if(inSel&&cur.length>1)ids=cur;   // まとめて選んだもの（グループ）の1つをつかむと、全部一緒に動く
    else if(on){if(M.length>1){if(editing)endText();pickSet(M,id);ids=M;}else{msel.clear();select(id);}}
    else{if(editing)endText();freeSel=id;ids=M;}   // タブを閉じていても、グループの文字はまとめて動く
    const p0=ids.map(i=>{const m=get(i);return [m,toPx(m)];});
    drag(el,e,(dx,dy)=>{p0.forEach(([m,p])=>{if(get(m.id)){setPx(m,p.x+dx,p.y+dy);place(m);}});frame();},moved=>{
      if(moved){tapId=null;commit();return;}
      if(unsel){tapId=null;pickSet(cur.filter(i=>!M.includes(i)),sel);return;}
      if(sh)return;
      if(inSel&&cur.length>M.length){if(M.length>1)pickSet(M,id);else{msel.clear();select(id);}}   // Shift なしで押しただけなら、それ（のグループ）だけの選択に戻す
      const now=Date.now();if(tapId===id&&now-tapT<400){tapId=null;startText(id);}else{tapId=id;tapT=now;}});
  });
}
function bindHandle(h){
  h.addEventListener('pointerdown',e=>{
    if(e.button>0||!e.isPrimary)return;const it=sel&&get(sel);if(!it)return;e.preventDefault();e.stopPropagation();
    const k=h.dataset.h,s=scaleOf(it),c=toPx(it),th=it.r*Math.PI/180,cs=Math.cos(th),sn=Math.sin(th),w0=it.w*s,h0=it._h*s,fs0=it.fs,r0=it.r;
    const rot=(x,y)=>[x*cs-y*sn,x*sn+y*cs],inv=(x,y)=>[x*cs+y*sn,-x*sn+y*cs];
    const redraw=()=>{paint(it);place(it);frame();};
    if(k==='rot'){const b=selEl.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2,a0=Math.atan2(e.clientY-cy,e.clientX-cx);
      drag(h,e,(dx,dy,v)=>{let a=r0+(Math.atan2(v.clientY-cy,v.clientX-cx)-a0)*180/Math.PI;a=((a+180)%360+360)%360-180;const n=Math.round(a/45)*45;if(Math.abs(a-n)<4)a=n;it.r=Math.round(a*10)/10;place(it);frame();},m=>{if(m)commit();});return;}
    if(k==='p1'||k==='p2'){const sg=k==='p1'?-1:1,[ex,ey]=rot(sg*w0/2,0),fx=c.x-ex,fy=c.y-ey;   // 反対側の端を固定
      drag(h,e,(dx,dy)=>{const px=c.x+ex+dx,py=c.y+ey+dy,L=Math.max(12,Math.hypot(px-fx,py-fy));let a=Math.atan2((py-fy)*sg,(px-fx)*sg)*180/Math.PI;const n=Math.round(a/45)*45;if(Math.abs(a-n)<2)a=n;
        it.r=Math.round(a*10)/10;it.w=L/s;const t=it.r*Math.PI/180;setPx(it,fx+sg*Math.cos(t)*L/2,fy+sg*Math.sin(t)*L/2);redraw();},m=>{if(m)commit();});return;}
    const hx=k.includes('e')?1:k.includes('w')?-1:0,hy=k.includes('s')?1:k.includes('n')?-1:0,[ox,oy]=rot(-hx*w0/2,-hy*h0/2),ax=c.x+ox,ay=c.y+oy;   // 反対側の角・辺を固定
    drag(h,e,(dx,dy,v)=>{const [lx,ly]=inv(dx,dy);let w=w0+hx*lx,hh=h0+hy*ly;
      if(hx&&hy&&(it.t!=='shape'&&it.t!=='note'||isIcon(it)||v.shiftKey)){const q=Math.max(24/Math.max(w0,h0),(w*w0+hh*h0)/(w0*w0+h0*h0));w=w0*q;hh=h0*q;if(it.t==='text')it.fs=clamp(fs0*q,6,300);}
      w=Math.max(16,w);hh=Math.max(16,hh);it.w=w/s;if(it.t!=='text')it.h=hh/s;
      paint(it);place(it);const H=it._h*s,[mx,my]=rot(hx*it.w*s/2,hy*H/2);let cx=ax+mx,cy=ay+my;
      if(!hy&&it.t==='text'){const [ux,uy]=rot(0,(H-h0)/2);cx+=ux;cy+=uy;}   // 幅だけ変えて行数が増えたら下に伸ばす
      setPx(it,cx,cy);place(it);frame();},m=>{if(m)commit();});
  });
}

/* ---------- 文字の編集 ---------- */
function startText(id,all){
  const it=get(id),e=els.get(id);if(!it||!e||(it.t!=='text'&&it.t!=='note'))return;
  if(editing&&editing!==id)endText();msel.clear();sel=id;editing=id;const c=e.firstChild;e.classList.add('ed');
  c.setAttribute('contenteditable','plaintext-only');if(c.contentEditable!=='plaintext-only')c.setAttribute('contenteditable','true');
  c.focus({preventScroll:true});const r=document.createRange();r.selectNodeContents(c);if(!all)r.collapse(false);const g=getSelection();g.removeAllRanges();g.addRange(r);
  const grow=()=>{const s=scaleOf(it),h=it._h,p=toPx(it);place(it);const d=(it._h-h)*s/2;if(Math.abs(d)>.2){const t=it.r*Math.PI/180;setPx(it,p.x-Math.sin(t)*d,p.y+Math.cos(t)*d);place(it);}frame();};   // 上の辺を動かさずに下へ伸ばす
  c.oninput=grow;c.onblur=()=>endText();
  c.onpaste=v=>{v.preventDefault();const t=(v.clipboardData||window.clipboardData).getData('text/plain');document.execCommand('insertText',false,t);};
  c.onkeydown=v=>{v.stopPropagation();if(v.key==='Escape'&&!v.isComposing)endText();};
  frame();panel();
}
function endText(){
  if(!editing)return;readText();const id=editing,it=get(id),e=els.get(id);editing=null;
  if(e){const c=e.firstChild;e.classList.remove('ed');c.oninput=c.onblur=c.onpaste=c.onkeydown=null;c.removeAttribute('contenteditable');c.blur();}
  if(it&&it.t==='text'&&!it.text.trim()){items=items.filter(x=>x!==it);if(sel===id)sel=null;rebuild();}
  else if(it){paint(it);place(it);}
  frame();commit();panel();
}

/* ---------- 追加 ---------- */
function centerPx(){   // 置く場所：パネルの下に見えている地図の真ん中あたり
  const m=map.getDiv().getBoundingClientRect(),p=$('editPanel'),b=p&&on?p.getBoundingClientRect().bottom:m.top,vv=window.visualViewport,bot=Math.min(m.bottom,vv?vv.offsetTop+vv.height:m.bottom);
  const k=(nAdd++%5)*16,x=m.width/2-32+k,y=(b-m.top)+(bot-b)*.4-32+k;return proj().fromLatLngToDivPixel(proj().fromContainerPixelToLatLng(new google.maps.Point(x,y)));
}
function add(o){
  if(!proj()){say('地図の準備ができていません');return null;}endText();
  const it=Object.assign({id:uid(),z:Math.round((map.getZoom()||12)*100)/100,r:0,sm:'auto',fill:'none',stroke:'none',sw:3,op:1,col:'#1c1c1e',fs:18,b:false,al:'left',text:'',fr:'',vis:true},o);
  const p=centerPx();setPx(it,p.x,p.y);items.push(it);paint(it);place(it);pal=null;shMenu=false;phMenu=false;sel=it.id;frame();return it;
}
function addText(){const it=add({t:'text',w:130,h:22,fs:15,b:true,al:'center',col:mapIsDark()?'#ffffff':'#1c1c1e',text:'テキスト'});if(it)startText(it.id,true);}
function addNote(){const it=add({t:'note',w:92,h:92,fs:12,fill:NOTES[0]});if(it)startText(it.id,true);}
function addShape(sh){
  if(ICONS[sh]){const it=add({t:'shape',sh,sm:'auto',w:30,h:30,stroke:'#ffffff',sw:2,fill:ICONS[sh][1],op:1});if(it)commit();return;}   // アイコンは寄っても大きくならない（読みやすい大きさのまま）
  const ln=sh==='line'||sh==='arrow',st=sh==='star',sq=sh==='ellipse';   // 初期は小さめ。直線・矢印・星は特に小さく
  const it=add({t:'shape',sh,sm:'map',w:ln?80:st?34:sq?130:170,h:ln?14:st?34:sq?130:115,stroke:ln?'#ff3b30':'#007aff',sw:ln?3:st?2:3,fill:ln?'none':'#007aff',op:ln?1:.45});if(it)commit();}
function pickPhoto(fr){phFr=fr;const i=document.createElement('input');i.type='file';i.accept='image/*';i.multiple=true;i.style.display='none';document.body.appendChild(i);   // iPhone で選択後に消えないよう、使い終わるまで置いておく
  i.onchange=()=>{const f=[...i.files];i.remove();addPhotos(f);};i.click();}
async function shrink(file){
  const u=URL.createObjectURL(file);
  try{const im=new Image();await new Promise((ok,ng)=>{im.onload=ok;im.onerror=()=>ng(new Error('decode'));im.src=u;});
    const k=Math.min(1,PHOTO_PX/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(1,Math.round(im.naturalWidth*k)),h=Math.max(1,Math.round(im.naturalHeight*k));
    const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);
    const type=/png|webp|gif|svg/.test(file.type)?'image/png':'image/jpeg';   // 透明な部分がありうる形式はPNGのまま
    const blob=await new Promise((ok,ng)=>c.toBlob(b=>b?ok(b):ng(new Error('encode')),type,.86));return {blob,w,h};
  }finally{URL.revokeObjectURL(u);}
}
async function addPhotos(files,at){
  if(!files.length)return;const over=files.length>PHOTO_MAX;files=files.slice(0,PHOTO_MAX);showStatus('写真を読み込んでいます…',true);let ok=0,bad=0,full=false;
  for(const f of files){try{const p=await shrink(f),id=uid();try{await imgPut(id,p.blob);}catch(e){full=true;throw e;}
      urls.set(id,URL.createObjectURL(p.blob));cacheData(id,p.blob);const k=Math.min(220/p.w,220/p.h),it=add({t:'photo',img:id,w:p.w*k,h:p.h*k,fr:phFr});if(!it)throw new Error('map');if(at){setPx(it,at.x+ok*20,at.y+ok*20);place(it);frame();}ok++;}catch(e){bad++;}}
  if(ok)commit();
  say(full?'端末の空き容量が足りず、写真を保存できませんでした':bad?bad+'枚は読み込めませんでした（対応していない形式の可能性があります）':over?'一度に追加できるのは'+PHOTO_MAX+'枚までです（'+ok+'枚を追加しました）':'写真を'+ok+'枚追加しました');
}

/* ---------- 手書き（ペン・マーカー・消しゴム） ----------
   書いている間は地図の上に透明な板（cap）を敷いて、指・マウスの動きを線にする（地図は動かない）。
   線の点は「手書き」1つ分の中心からの距離で持つ。拡大・縮小・回転は他の部品と同じ仕組みで効く */
const f1=v=>Math.round(v*10)/10;
function drawK(it){return it.w/(it.vw||1)||1;}   // つまみで大きさを変えた倍率
function toLocal(it,x,y){const f=scaleOf(it)*drawK(it),C=toPx(it),t=-it.r*Math.PI/180,dx=x-C.x,dy=y-C.y;return [(dx*Math.cos(t)-dy*Math.sin(t))/f,(dx*Math.sin(t)+dy*Math.cos(t))/f,f];}
function fitDraw(it){   // 線が収まる大きさに枠を合わせ、中心を線の真ん中へ動かす
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  it.st.forEach(s=>{const h=s.w/2;for(let i=0;i<s.p.length;i+=2){x0=Math.min(x0,s.p[i]-h);x1=Math.max(x1,s.p[i]+h);y0=Math.min(y0,s.p[i+1]-h);y1=Math.max(y1,s.p[i+1]+h);}});
  if(!isFinite(x0))return;const k=drawK(it),cx=(x0+x1)/2,cy=(y0+y1)/2;
  if(Math.abs(cx)>.05||Math.abs(cy)>.05){it.st.forEach(s=>{for(let i=0;i<s.p.length;i+=2){s.p[i]=f1(s.p[i]-cx);s.p[i+1]=f1(s.p[i+1]-cy);}});
    const f=scaleOf(it)*k,t=it.r*Math.PI/180,C=toPx(it);setPx(it,C.x+(cx*Math.cos(t)-cy*Math.sin(t))*f,C.y+(cx*Math.sin(t)+cy*Math.cos(t))*f);}
  it.vw=Math.max(.5,x1-x0);it.vh=Math.max(.5,y1-y0);it.w=it.vw*k;it.h=it.vh*k;
}
let capOff=null,live=null,erasing=false,erased=false,lastE=null,wheelT=0;
function capOffset(){const P=proj(),o=P.fromLatLngToDivPixel(P.fromContainerPixelToLatLng(new google.maps.Point(0,0)));return [o.x,o.y];}   // 画面の点→重ねている層の点
function capSync(){
  if(!penMode){if(cap)cap.style.display='none';return;}
  if(!cap){cap=document.createElement('div');cap.className='me-cap me-ui';cap.innerHTML='<svg class="me-live"><path fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><i class="me-er"></i>';
    map.getDiv().appendChild(cap);bindCap();}
  cap.style.display='block';cap.classList.toggle('er',penMode==='eraser');cap.style.pointerEvents='';
  const er=cap.querySelector('.me-er'),R=ERASE[eraseBig?1:0];er.style.width=er.style.height=R*2+'px';er.style.margin=-R+'px 0 0 '+(-R)+'px';
}
function bindCap(){
  const pt=e=>{const r=map.getDiv().getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  const path=cap.querySelector('path'),er=cap.querySelector('.me-er');
  const show=()=>{if(!live)return;const pen=PENS[penMode];path.setAttribute('stroke',penMode==='marker'?mkCol:penCol);path.setAttribute('stroke-width',pen.w);path.setAttribute('stroke-opacity',pen.o);
    path.setAttribute('d',penPath(live.flat()));};
  const eraseTo=p=>{const R=ERASE[eraseBig?1:0];if(lastE){const d=Math.hypot(p[0]-lastE[0],p[1]-lastE[1]),n=Math.ceil(d/(R*.5));for(let i=1;i<n;i++)if(eraseAt(lastE[0]+(p[0]-lastE[0])*i/n,lastE[1]+(p[1]-lastE[1])*i/n,R))erased=true;}
    if(eraseAt(p[0],p[1],R))erased=true;lastE=p;};
  cap.addEventListener('pointerdown',e=>{
    if(!penMode||!proj()||e.button>0)return;e.preventDefault();
    if(!e.isPrimary){live=null;path.removeAttribute('d');erasing=false;return;}   // 2本目の指：書きかけを取り消す
    try{cap.setPointerCapture(e.pointerId);}catch(_){}capOff=capOffset();const p=pt(e);
    if(penMode==='eraser'){erasing=true;erased=false;lastE=null;eraseTo(p);}else{live=[p];show();}
  });
  cap.addEventListener('pointermove',e=>{
    const p=pt(e);er.style.left=p[0]+'px';er.style.top=p[1]+'px';
    if(erasing){eraseTo(p);return;}
    if(!live||!e.isPrimary)return;e.preventDefault();
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    (evs.length?evs:[e]).forEach(v=>{const q=pt(v),l=live[live.length-1];if(Math.hypot(q[0]-l[0],q[1]-l[1])>=1.6)live.push(q);});show();
  });
  const end=e=>{if(e&&!e.isPrimary)return;
    if(erasing){erasing=false;lastE=null;if(erased){erased=false;commit();}}
    if(live){const l=live;live=null;path.removeAttribute('d');addStroke(l);}};
  cap.addEventListener('pointerup',end);cap.addEventListener('pointercancel',end);
  cap.addEventListener('pointerleave',()=>{er.style.left='-99px';});
  // ホイール：書いている間も地図の拡大・縮小はできるように、回している間だけ板を素通りさせる
  document.addEventListener('wheel',()=>{if(!cap||!penMode)return;cap.style.pointerEvents='none';clearTimeout(wheelT);wheelT=setTimeout(()=>{if(cap)cap.style.pointerEvents='';},700);},{capture:true,passive:true});
}
function addStroke(pts){
  if(!pts.length||!proj())return;const o=capOff||capOffset(),pen=PENS[penMode];if(!pen)return;
  let it=drawId&&get(drawId);
  if(!it){it={id:uid(),t:'draw',z:Math.round((map.getZoom()||12)*100)/100,r:0,sm:'map',op:1,vis:true,st:[],w:1,h:1,vw:1,vh:1,fill:'none',stroke:'none',sw:3,col:'#1c1c1e',fs:18,b:false,al:'left',text:'',fr:''};
    setPx(it,pts[0][0]+o[0],pts[0][1]+o[1]);items.push(it);drawId=it.id;}
  let f=1;const p=[];pts.forEach(q=>{const l=toLocal(it,q[0]+o[0],q[1]+o[1]);f=l[2];p.push(f1(l[0]),f1(l[1]));});
  it.st.push({c:penMode==='marker'?mkCol:penCol,w:Math.round(pen.w/f*100)/100,o:pen.o,p});
  fitDraw(it);paint(it);place(it);commit();
}
function eraseAt(x,y,R){   // 画面の点(x,y)から半径Rの中にかかった線を消す（線は途中で切れて2本になる）
  const o=capOff||capOffset();x+=o[0];y+=o[1];let any=false;
  items.slice().forEach(it=>{
    if(it.t!=='draw'||!it.vis)return;const e=els.get(it.id);if(!e||e.style.display==='none')return;
    const [qx,qy,f]=toLocal(it,x,y),rr=R/f;if(Math.abs(qx)>it.vw/2+rr||Math.abs(qy)>it.vh/2+rr)return;
    let ch=false;const out=[];
    it.st.forEach(s=>{const rq=rr+s.w/2,r2=rq*rq,a=s.p;
      let bx0=Infinity,by0=Infinity,bx1=-Infinity,by1=-Infinity;for(let i=0;i<a.length;i+=2){bx0=Math.min(bx0,a[i]);bx1=Math.max(bx1,a[i]);by0=Math.min(by0,a[i+1]);by1=Math.max(by1,a[i+1]);}
      if(qx<bx0-rq||qx>bx1+rq||qy<by0-rq||qy>by1+rq){out.push(s);return;}   // この線の範囲の外
      const p=[],step=Math.max(rq*.5,.3);for(let i=0;i<a.length;i+=2){if(i){const dx=a[i]-a[i-2],dy=a[i+1]-a[i-1],d=Math.hypot(dx,dy);if(d>step){const n=Math.ceil(d/step);for(let j=1;j<n;j++)p.push(a[i-2]+dx*j/n,a[i-1]+dy*j/n);}}p.push(a[i],a[i+1]);}
      let run=[],hit=false;
      for(let i=0;i<p.length;i+=2){if((p[i]-qx)*(p[i]-qx)+(p[i+1]-qy)*(p[i+1]-qy)<=r2){hit=true;if(run.length>=4)out.push({c:s.c,w:s.w,o:s.o,p:run.map(f1)});run=[];}else run.push(p[i],p[i+1]);}
      if(!hit){out.push(s);return;}ch=true;if(run.length>=4)out.push({c:s.c,w:s.w,o:s.o,p:run.map(f1)});});
    if(!ch)return;any=true;
    if(!out.length){items=items.filter(z=>z!==it);e.remove();els.delete(it.id);if(drawId===it.id)drawId=null;if(sel===it.id)sel=null;}
    else{it.st=out;fitDraw(it);paint(it);place(it);}
  });
  return any;
}
function setPen(m){   // m：道具（同じものをもう一度押すと止めて、地図を動かせるようにする）
  endText();if(m&&m===penMode)m=null;penMode=m;if(m&&m!=='eraser')penLast=m;drawId=null;if(m){sel=null;pal=null;frame();}capSync();panel();}
function penOff(){penMenu=false;if(penMode){penMode=null;drawId=null;capSync();}}

/* ---------- 選んだものの操作 ---------- */
function mod(fn){const it=sel&&get(sel);if(!it)return;fn(it);paint(it);place(it);frame();}
function remove(id){endText();const it=get(id);if(!it)return;items=items.filter(x=>x!==it);if(sel===id)sel=null;rebuild();commit();panel();}
function dup(){endText();const ids=selIds();if(!ids.length)return;const cp=regroup(ids.map(id=>JSON.parse(JSON.stringify(get(id)))));const nw=cp.map(n=>{const p=toPx(n);n.id=uid();setPx(n,p.x+18,p.y+18);items.push(n);return n.id;});
  sel=nw[nw.length-1];msel=nw.length>1?new Set(nw):new Set();rebuild();commit();}
function removeSel(){const ids=selIds();if(ids.length<2){if(sel)remove(sel);return;}endText();items=items.filter(x=>!ids.includes(x.id));sel=null;msel.clear();rebuild();commit();panel();say(ids.length+'個を削除しました（「元に戻す」で戻せます）');}
/* ---------- コピー・貼り付け（置いたものごと） ----------
   ⌘/Ctrl+C で選んでいるもの（タブを閉じているときは最後に触った文字・付箋）を覚え、⌘/Ctrl+V でマウスの位置に貼る。
   パネルの「コピー」「貼り付け」でも同じ（スマホ用。貼る場所は元の隣、元が画面の外なら見えている地図の中ほど）。
   コピーした文字は端末のクリップボードにも入れる。ほかで文字をコピーしてから貼ったときは、その文字を新しいテキストとして置く */
let clip=null,clipText='',clipCid='',freeSel=null,lastPt=null,pasteWait=null;
const copyTarget=()=>{if(on){const g=grp();if(g)return g;}return on?(sel&&get(sel)):(freeSel&&get(freeSel));};
const clipName=c=>Array.isArray(c)?c.length+'個':nameOf(c);
function copyItem(it){if(!it)return;readText();clip=JSON.stringify(it);clipCid=uid();const arr=Array.isArray(it)?it:[it];
  clipText=arr.filter(x=>FREE(x.t)&&x.text.trim()).map(x=>x.text.trim()).join('\n')||clipName(it);
  try{writeClip(arr.map(x=>JSON.parse(JSON.stringify(x))),clipText,clipCid).catch(()=>{});}catch(e){}   // 1つだけのときも配列で渡す（以前は1つだけのコピーで端末のクリップボードに入らず、⌘V で前の中身が貼られていた）
  say('コピーしました（'+clipName(it)+'）');panel();}
/* 端末のクリップボードにも、写真と色付きの文字のまま入れる（ほかのアプリに貼れる）。
   HTML の中に、置いたものの中身（data-tabimap）を入れておき、たびマップに貼り直したときは元どおりに戻す */
const blobData=b=>new Promise((ok,ng)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>ng(r.error);r.readAsDataURL(b);});
async function toPng(b){if(b.type==='image/png')return b;const u=URL.createObjectURL(b);try{const im=new Image();im.src=u;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);
  return await new Promise((ok,ng)=>c.toBlob(x=>x?ok(x):ng(new Error('png')),'image/png'));}finally{URL.revokeObjectURL(u);}}
function richHtml(arr,cid){
  const P=proj(),pos=x=>{try{return P.fromLatLngToDivPixel(new google.maps.LatLng(x.lat,x.lng));}catch(e){return {x:0,y:0};}};
  const list=arr.slice().sort((a,b)=>{const p=pos(a),q=pos(b);return Math.abs(p.y-q.y)>8?p.y-q.y:p.x-q.x;});   // 上から順に（同じ高さなら左から）
  let h='';const seen=new Set();
  for(const x of list){
    if(FREE(x.t)&&x.text.trim()){const bg=x.fill&&x.fill!=='none'?`background:${x.fill};padding:2px 6px;`:'';
      h+=`<p style="margin:0 0 6px;color:${x.col};font-weight:${x.b?700:400};font-size:${Math.round(x.fs)}px;${bg}font-family:${(FONTS[x.ff]||FONTS.sans).css.replace(/"/g,"'")}">${esc(x.text).replace(/\n/g,'<br>')}</p>`;}
    else if(x.t==='photo'&&x.img&&!seen.has(x.img)&&dataCache.has(x.img)){seen.add(x.img);h+=`<p style="margin:0 0 6px"><img data-tmid="${esc(x.img)}" src="${dataCache.get(x.img)}" width="${Math.round(x.w)}" alt=""></p>`;}
  }
  return `<div data-tabimap="${esc(JSON.stringify({v:1,cid,items:arr}))}">${h}</div>`;}
async function writeClip(arr,text,cid){
  const html=richHtml(arr,cid),ph=arr.find(x=>x.t==='photo'&&x.img),C=navigator.clipboard;let ok=false;
  // まず、その場でコピーの操作として入れる（どのブラウザでも使える。文字と HTML）
  const h=e=>{try{e.clipboardData.setData('text/plain',text);e.clipboardData.setData('text/html',html);e.preventDefault();ok=true;}catch(_){}};
  // Safari などは、ページで何も選んでいないとコピーの操作そのものをしない。見えない所の文字を一瞬だけ選んでからコピーする（元の選択は戻す）
  const g=getSelection(),saved=g&&g.rangeCount?g.getRangeAt(0).cloneRange():null;let tmp=$('meCopy');
  if(!tmp){tmp=document.createElement('div');tmp.id='meCopy';tmp.setAttribute('aria-hidden','true');tmp.style.cssText='position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;white-space:pre;-webkit-user-select:text;user-select:text;';document.body.appendChild(tmp);}
  tmp.textContent=text||' ';
  document.addEventListener('copy',h,true);
  try{if(g){const r=document.createRange();r.selectNodeContents(tmp);g.removeAllRanges();g.addRange(r);}document.execCommand('copy');}catch(e){}
  document.removeEventListener('copy',h,true);
  try{if(g){g.removeAllRanges();if(saved)g.addRange(saved);}}catch(e){}tmp.textContent='';
  // 写真を含むときは、使える端末では画像としても入れる（画像だけを受け付けるアプリ向け）
  if(C&&C.write&&window.ClipboardItem&&(ph||!ok)){
    const o={'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})};
    if(ph)o['image/png']=imgGet(ph.img).then(r=>toPng(r.blob));
    try{await C.write([new ClipboardItem(o)]);return;}catch(e){}}
  if(!ok&&C&&C.writeText){try{await C.writeText(text);}catch(e){}}}
// クリップボードの HTML から、たびマップの中身を取り出す（なければ null）
function readPayload(html){
  if(!html||html.indexOf('data-tabimap')<0)return null;
  try{const d=new DOMParser().parseFromString(html,'text/html'),el=d.querySelector('[data-tabimap]');if(!el)return null;
    const p=JSON.parse(el.getAttribute('data-tabimap'));if(!p||!Array.isArray(p.items))return null;
    p.imgs={};d.querySelectorAll('img[data-tmid]').forEach(i=>{p.imgs[i.getAttribute('data-tmid')]=i.getAttribute('src');});return p;}catch(e){return null;}}
async function importPayload(p,text){   // ほかのタブ・前に開いたページでコピーしたもの：写真は端末に入っていなければ取り込む
  const list=clean(p.items),keep=[];
  for(const x of list){
    if(x.t==='photo'){let has=false;try{has=!!(await imgGet(x.img));}catch(e){}
      if(!has){const u=p.imgs&&p.imgs[x.img];if(!u||!/^data:image\//.test(u))continue;
        try{const b=await (await fetch(u)).blob(),nid=uid();await imgPut(nid,b);urls.set(nid,URL.createObjectURL(b));dataCache.set(nid,u);list.forEach(y=>{if(y.img===x.img&&y!==x)y.img=nid;});x.img=nid;}catch(e){continue;}}}
    keep.push(x);}
  if(!keep.length){say('貼り付けられるものがありませんでした');return;}
  clip=JSON.stringify(keep.length===1?keep[0]:keep);clipCid=p.cid||uid();clipText=text||clipName(keep);pasteClip(true);imgUrls();}
// ほかのアプリでコピーした文字の色と太さ（色付きのときだけ使う。黒・灰・白は今までどおり）
function htmlStyle(html){
  if(!html)return null;
  try{const d=new DOMParser().parseFromString(html,'text/html'),w=d.createTreeWalker(d.body,NodeFilter.SHOW_TEXT);let n;
    while((n=w.nextNode())){if(!n.nodeValue.trim())continue;let col=null,b=null;
      for(let e=n.parentElement;e&&e!==d.body;e=e.parentElement){
        if(!col){const c=(e.style&&e.style.color)||(e.tagName==='FONT'&&e.getAttribute('color'))||'';if(c)col=c;}
        if(b==null){const fw=e.style&&e.style.fontWeight;if(fw)b=fw==='bold'||+fw>=600;else if(/^(B|STRONG|H[1-6])$/.test(e.tagName))b=true;}}
      const r={};if(b!=null)r.b=b;
      if(col){const x=document.createElement('canvas').getContext('2d');x.fillStyle='#000';x.fillStyle=col;const hx=x.fillStyle;
        if(/^#[0-9a-f]{6}$/i.test(hx)){const v=[1,3,5].map(i=>parseInt(hx.slice(i,i+2),16));if(Math.max(...v)-Math.min(...v)>40)r.col=hx;}}
      return r;}}catch(e){}
  return null;}
function pastePx(src,mouse){
  const P=proj(),m=map.getDiv().getBoundingClientRect();
  if(mouse&&lastPt&&Date.now()-lastPt.t<120000&&lastPt.x>=m.left&&lastPt.x<=m.right&&lastPt.y>=m.top&&lastPt.y<=m.bottom)
    return P.fromLatLngToDivPixel(P.fromContainerPixelToLatLng(new google.maps.Point(lastPt.x-m.left,lastPt.y-m.top)));
  if(src&&isFinite(src.lat)){const ll=new google.maps.LatLng(src.lat,src.lng),c=P.fromLatLngToContainerPixel(ll);
    if(c.x>20&&c.y>20&&c.x<m.width-20&&c.y<m.height-20){const d=P.fromLatLngToDivPixel(ll);return {x:d.x+22,y:d.y+22};}}
  return centerPx();}
function pasteClip(mouse){
  if(!clip||!proj())return;endText();const src=JSON.parse(clip);
  if(Array.isArray(src)){   // まとめてコピーしたもの：並びを保ったまま、1つめを貼る場所に合わせて置く
    const p=pastePx(src[0],mouse),o=toPx(src[0]),nw=regroup(src.map(x=>JSON.parse(JSON.stringify(x)))).map(n=>{const q=toPx(n);Object.assign(n,{id:uid(),vis:true});setPx(n,q.x+p.x-o.x,q.y+p.y-o.y);items.push(n);return n;});
    if(on){sel=nw[nw.length-1].id;msel=new Set(nw.map(n=>n.id));pal=null;}ensureOv();rebuild();commit();if(on){frame();panel();}
    clip=JSON.stringify(nw);say('貼り付けました（'+nw.length+'個）');return;}
  const n=Object.assign(src,{id:uid(),vis:true}),p=pastePx(n,mouse);delete n.gp;
  setPx(n,p.x,p.y);items.push(n);if(on){sel=n.id;pal=null;}ensureOv();rebuild();commit();if(on){frame();panel();}
  clip=JSON.stringify(n);   // 続けて貼ると、さらに隣へずらして置く
  say('貼り付けました（'+nameOf(n)+'）');}
function pasteText(t,sty){sty=sty||{};const it=add({t:'text',w:Math.min(260,Math.max(60,t.length*15)),h:22,fs:15,b:sty.b!=null?sty.b:true,al:'center',col:sty.col||(mapIsDark()?'#ffffff':'#1c1c1e'),text:t.slice(0,500)});if(!it)return;
  const p=pastePx(null,true);setPx(it,p.x,p.y);place(it);frame();commit();panel();say('文字を貼り付けました');}
// 押したキーの文字。Windows の日本語入力がオンのときは、Ctrl＋文字でも「Process」としか来ないことがあるので、キーの位置（KeyC など）で読む
function keyOf(e){let k=String(e.key||'').toLowerCase();if((e.ctrlKey||e.metaKey)&&!/^[a-z]$/.test(k)&&/^Key[A-Z]$/.test(e.code||''))k=e.code.slice(3).toLowerCase();return k;}
function onCopyKey(e){   // keydown（キャプチャ）から：処理したら true
  const tg=e.target;if(editing||e.altKey||!(e.metaKey||e.ctrlKey))return false;
  if(tg&&tg.closest&&tg.closest('input,textarea,select,[contenteditable]'))return false;
  const k=keyOf(e);
  if(k==='c'){const it=copyTarget(),g=getSelection();if(!it||(g&&!g.isCollapsed&&String(g).trim()))return false;copyItem(it);e.preventDefault();e.stopPropagation();return true;}
  if(k==='v'&&(clip||on)){clearTimeout(pasteWait);pasteWait=setTimeout(()=>{pasteWait=null;catchOff();if(clip)pasteClip(true);},300);catchOn();return true;}   // 中身は paste で受け取る（来なければ覚えたものを貼る）
  return false;}
/* 入力欄でない所で ⌘V を押しても貼り付けの知らせが来ないブラウザがあるので、押した瞬間だけ見えない受け皿に入力を向ける */
function catchOn(){let c=$('meCatch');if(!c){c=document.createElement('div');c.id='meCatch';c.contentEditable='true';c.tabIndex=-1;c.setAttribute('aria-hidden','true');
    c.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none;white-space:pre;z-index:-1;';document.body.appendChild(c);}
  c.textContent='';try{c.focus({preventScroll:true});}catch(e){}}
function catchOff(){const c=$('meCatch');if(!c)return;c.textContent='';if(document.activeElement===c)c.blur();}
function onPaste(e){
  const tg=e.target,isC=!!(tg&&tg.id==='meCatch');
  if(isC){try{pasteFrom(e);}finally{e.preventDefault();setTimeout(catchOff,0);}return;}
  pasteFrom(e);}
function pasteFrom(e){
  const tg=e.target,isC=!!(tg&&tg.id==='meCatch');
  if(!isC&&(editing||(tg&&tg.closest&&tg.closest('input,textarea,select,[contenteditable]')))){clearTimeout(pasteWait);pasteWait=null;return;}
  if(!pasteWait&&!on)return;clearTimeout(pasteWait);pasteWait=null;
  const cd=e.clipboardData,t=((cd&&cd.getData('text/plain'))||'').trim(),html=(cd&&cd.getData('text/html'))||'';
  const pl=readPayload(html);
  if(pl){e.preventDefault();if(clip&&pl.cid&&pl.cid===clipCid)pasteClip(true);else importPayload(pl,t);return;}   // たびマップでコピーしたもの（写真・色・グループもそのまま）
  if(clip&&t&&t===clipText){e.preventDefault();pasteClip(true);return;}   // このページでコピーしたもの（ブラウザが HTML を書き換えて中身が読めなくても、覚えたものを貼る。写真入りでも画像だけにしない）
  const files=cd?[...cd.files].filter(f=>/^image\//.test(f.type)):[];
  if(files.length&&on){e.preventDefault();addPhotos(files,pastePx(null,true));return;}   // ほかのアプリでコピーした画像は写真として置く
  if(clip&&(!t||t===clipText)){e.preventDefault();pasteClip(true);return;}
  if(t&&on){e.preventDefault();pasteText(t,htmlStyle(html));return;}
  if(clip&&!t){e.preventDefault();pasteClip(true);}}
function order(front){const it=sel&&get(sel);if(!it)return;items=items.filter(x=>x!==it);front?items.push(it):items.unshift(it);rebuild();commit();}
function resizeMode(){mod(it=>{const s=scaleOf(it),z=Math.round((map.getZoom()||12)*100)/100;['w','h','fs','sw'].forEach(k=>it[k]*=s);it.z=z;it.sm=it.sm==='map'?'auto':'map';});commit();}   // 今の見た目の大きさのまま切り替える

/* ---------- パネル ---------- */
const FOLD='<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',UNFOLD='<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
function panel(){
  const p=$('editPanel');if(!p||!on)return;const G=grp(),it=G?null:sel&&get(sel);
  p.classList.toggle('mini',mini);
  if(mini){p.innerHTML=`<button type="button" class="me-unfold" data-a="mini" title="パネルを広げる">${UNFOLD}<span>マップの編集${penMode?'（'+({thin:'細いペン',thick:'太いペン',marker:'マーカー',eraser:'消しゴム'}[penMode]||'ペン')+'）':''}</span><b>広げる</b></button>`;return;}
  const tool=(k,l)=>`<button type="button" class="me-tool${(k==='shape'&&shMenu)||(k==='photo'&&phMenu)||(k==='draw'&&penMenu)?' on':''}" data-a="${k}">${IC[k]}<span>${l}</span></button>`;
  const SP=inCustom(),tools=tool('text','テキスト')+tool('note','付箋')+tool('shape','図形')+tool('photo','写真')+tool('draw','ペン');   // スマホ：カスタムの中の画面なので、戻るボタンと見出しを付ける
  let h=(SP?'<div class="me-row me-head"><button type="button" class="me-backto" data-a="custom" aria-label="カスタムに戻る">‹ カスタム</button><b>マップの編集</b>':'<div class="me-row me-tools">'+tools)+`<span class="me-sp"></span><button type="button" class="me-ib" data-a="undo" aria-label="元に戻す" title="元に戻す"${hp<=0?' disabled':''}>${IC.undo}</button><button type="button" class="me-ib" data-a="redo" aria-label="やり直す" title="やり直す"${hp>=hist.length-1?' disabled':''}>${IC.redo}</button>${SP?`<button type="button" class="me-ib me-foldb" data-a="mini" title="パネルをたたむ（地図を広く使う）" aria-label="パネルをたたむ">${FOLD}</button>`:''}</div>`+(SP?'<div class="me-row me-tools">'+tools+'</div>':'');
  if(shMenu)h+='<div class="me-row me-shapes">'+SHAPES.map(([k,l])=>{const ln=k==='line'||k==='arrow';return (k==='inn'?'<span class="me-lab">アイコン</span>':'')+`<button type="button" class="me-shp" data-sh="${k}" title="${l}" aria-label="${l}"><span>${shapeSvg({sh:k,w:24,h:k==='rect'||k==='round'?18:24,stroke:'#8e8e93',sw:ln?2.4:2,fill:'none'})}</span></button>`;}).join('')+'</div>';
  if(phMenu)h+='<div class="me-row me-phm"><span class="me-lab">写真の枠</span>'+[['w','白い枠'],['k','黒い枠'],['','枠なし']].map(([k,l])=>`<button type="button" class="me-tb me-frb" data-ph="${k}"><i class="fr-${k||'n'}"></i>${l}</button>`).join('')+'</div>';
  if(penMenu){
    const pb=(k,l)=>`<button type="button" class="me-pen${penMode===k?' on':''}" data-pen="${k}" title="${l}">${IC[k]}<span>${l}</span></button>`,m=penMode||penLast;
    h+='<div class="me-row me-pens">'+pb('thin','細いペン')+pb('thick','太いペン')+pb('marker','マーカー')+pb('eraser','消しゴム')+'</div>';
    if(penMode==='eraser')h+='<div class="me-row me-pcs"><span class="me-segp"><b>消しゴムの大きさ</b>'+[['0','小'],['1','大']].map(([k,l])=>`<button type="button" class="${(eraseBig?'1':'0')===k?'on':''}" data-er="${k}">${l}</button>`).join('')+'</span></div>';
    else{const cur=m==='marker'?mkCol:penCol;h+='<div class="me-row me-pcs"><span class="me-lab">色</span>'+PEN_COLS.map(c=>`<button type="button" class="me-c${cur===c?' on':''}" data-pc="${c}" style="background:${c}${m==='marker'?';opacity:.6':''}" aria-label="${PEN_COL_NAME[c]||c}" title="${PEN_COL_NAME[c]||''}"></button>`).join('')+'</div>';}
    const nd=items.filter(i=>i.t==='draw').length;
    h+='<div class="me-hint">'+(penMode?(penMode==='eraser'?'なぞった所の線を消します。':'地図の上に指やマウスで書けます。')+'地図を動かすときは、選んでいる道具をもう一度押してください。':'今は地図を動かせます。書くときは道具を選んでください。')+'</div>';
    h+='<div class="me-row me-pfoot"><button type="button" class="me-tb me-del" data-a="penclr"'+(nd?'':' disabled')+'>'+IC.del+'手書きを全部消す'+(nd?'（'+nd+'）':'')+'</button></div>';
  }
  if(it){
    const txt=it.t==='text'||it.t==='note',ln=isLine(it),sw=(k,l,c)=>`<button type="button" class="me-sw${pal===k?' on':''}" data-p="${k}"><i style="${c==='none'?'':'background:'+c}" class="${c==='none'?'no':''}"></i>${l}</button>`;
    const num=(k,l,v)=>`<span class="me-num"><button type="button" data-n="${k}" data-d="-1" aria-label="${l}を小さく">−</button><b title="${l}">${l} ${v}</b><button type="button" data-n="${k}" data-d="1" aria-label="${l}を大きく">＋</button></span>`;
    let r='';
    if(txt)r+=`<button type="button" class="me-tb" data-a="edit">${editing===it.id?'入力を終える':IC.pen+'文字を編集'}</button>`+num('fs','文字',Math.round(it.fs))+`<button type="button" class="me-ib me-b${it.b?' on':''}" data-a="bold" aria-label="太字" title="太字">B</button><button type="button" class="me-ib" data-a="align" aria-label="文字の揃え" title="文字の揃え">${IC[it.al]}</button><button type="button" class="me-tb${pal==='ff'?' on':''}" data-p="ff" title="書体">書体：${(FONTS[it.ff]||FONTS.sans).l}</button>`+sw('col','文字',it.col)+sw('fill',it.t==='note'?'紙':'背景',it.fill);
    if(isIcon(it))r+=sw('fill','下地',it.fill)+sw('stroke','絵柄',it.stroke);
    else if(it.t==='shape')r+=(ln?'':sw('fill','塗り',it.fill))+sw('stroke','線',it.stroke)+num('sw','太さ',Math.round(it.sw*10)/10);
    if(it.t==='photo')r+='<span class="me-segp"><b>枠</b>'+[['','なし'],['w','白'],['k','黒']].map(([k,l])=>`<button type="button" class="${it.fr===k?'on':''}" data-fr="${k}">${l}</button>`).join('')+'</span>';
    if(editing!==it.id)r+=`<label class="me-op">透明度<input type="range" min="0" max="90" step="5" value="${Math.round((1-it.op)*100)}" id="meOp" aria-label="透明度"></label>`;
    r+=`<button type="button" class="me-tb${it.sm==='map'?' on':''}" data-a="sm" title="オン：地図を拡大・縮小すると同じ割合で伸び縮みする／オフ：読みやすい大きさを保つ">地図に合わせて拡大</button>`;
    r+=`<button type="button" class="me-tb" data-a="copy" title="コピー（${CK}C）">コピー</button>`;
    r+=`<button type="button" class="me-ib" data-a="front" aria-label="いちばん前へ" title="いちばん前へ">${IC.front}</button><button type="button" class="me-ib" data-a="back" aria-label="いちばん後ろへ" title="いちばん後ろへ">${IC.back}</button><span class="me-fix"><button type="button" class="me-ib" data-a="dup" aria-label="複製" title="複製">${IC.copy}</button><button type="button" class="me-ib me-del" data-a="del" aria-label="削除" title="削除">${IC.del}</button></span>`;
    h+='<div class="me-row me-props">'+r+'</div>';
    if(pal==='ff')h+='<div class="me-row me-fonts">'+Object.keys(FONTS).map(k=>{useFont(k);return `<button type="button" class="me-tb${(it.ff||'sans')===k?' on':''}" data-ff="${k}" style="font-family:${FONTS[k].css.replace(/"/g,"'")}">${FONTS[k].l}</button>`;}).join('')+'</div>';
    else if(pal){const cur=it[pal],cs=pal==='fill'&&it.t==='note'?NOTES:COLORS;
      h+='<div class="me-row me-pal">'+((pal==='fill'&&it.t!=='note')||(pal==='stroke'&&!ln)?`<button type="button" class="me-c no${cur==='none'?' on':''}" data-c="none" aria-label="なし" title="なし"></button>`:'')+cs.map(c=>`<button type="button" class="me-c${cur===c?' on':''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')+(editing===it.id?'':`<label class="me-c me-cus" title="ほかの色"><input type="color" id="meCol" value="${isCol(cur)?cur:'#007aff'}" aria-label="ほかの色"></label>`)+'</div>';}
  }
  if(G)h+=`<div class="me-row me-props"><b class="me-lab me-cnt">${wholeGroup(G)?'グループ（'+G.length+'個）':G.length+'個を選択中'}</b>${wholeGroup(G)?'<button type="button" class="me-tb" data-a="ungroup" title="グループ解除（'+CK+'Shift+G）">グループ解除</button>':'<button type="button" class="me-tb" data-a="group" title="グループ化（'+CK+'G）">グループ化</button>'}<button type="button" class="me-tb" data-a="copy" title="コピー（${CK}C）">コピー</button><button type="button" class="me-tb" data-a="unsel">選択を解除</button><span class="me-fix"><button type="button" class="me-ib" data-a="dup" aria-label="まとめて複製" title="まとめて複製">${IC.copy}</button><button type="button" class="me-ib me-del" data-a="del" aria-label="まとめて削除" title="まとめて削除">${IC.del}</button></span></div><div class="me-hint">ドラッグや矢印キーで、まとめて動かせます。Shift を押しながら押すと、選択に足す・外すができます。グループにすると、次から1回押すだけで全部選べます。</div>`;
  if(clip&&!shMenu&&!phMenu&&!penMenu){let cn='';try{cn=clipName(JSON.parse(clip));}catch(e){}h+=`<div class="me-row me-clip"><button type="button" class="me-tb" data-a="paste" title="貼り付け（${CK}V）">${IC.copy}貼り付け</button><span class="me-lab">${esc(cn)}</span></div>`;}
  if(!it&&!G&&!shMenu&&!phMenu&&!penMenu)h+=`<div class="me-hint">${items.length?'置いたものを押すと、色や大きさを変えられます。ドラッグで移動、文字はダブルタップで編集。PCは Shift を押しながら押すと、複数選んでまとめて動かせます。文字と付箋は、この画面を閉じていても動かせます。「コピー」で覚え、「貼り付け」で置けます（PCは '+CK+'C・V）。':'追加したいものを選んでください。地図の上に置かれ、地図と一緒に動きます。「ペン」で地図に直接書き込めます。'}</div>`;
  if(!SP)h+=`<button type="button" class="me-fold" data-a="mini" title="パネルをたたむ（地図を広く使う）" aria-label="パネルをたたむ">${FOLD}</button>`;
  const old=p.querySelector('.me-props'),x=old?old.scrollLeft:0;p.innerHTML=h;const nw=p.querySelector('.me-props');if(nw)nw.scrollLeft=x;
  const op=$('meOp');if(op){op.oninput=()=>mod(i=>{i.op=Math.round((1-op.value/100)*100)/100;});op.onchange=()=>commit();}
  const mc=$('meCol');if(mc){mc.oninput=()=>mod(i=>{i[pal]=mc.value;});mc.onchange=()=>commit();}
}
function onPanel(e){
  const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
  if(d.pen){setPen(d.pen);return;}
  if(d.pc){const m=penMode||penLast;if(m==='marker')mkCol=d.pc;else penCol=d.pc;if(!penMode)setPen(m);else panel();return;}
  if(d.er){eraseBig=d.er==='1';capSync();panel();return;}
  if(d.sh){addShape(d.sh);return;}
  if('ph' in d){phMenu=false;panel();pickPhoto(d.ph);return;}   // 枠を選んだら写真の選択へ
  if('fr' in d){mod(i=>{i.fr=d.fr;});commit();return;}
  if(d.ff){mod(i=>{i.ff=d.ff;});commit();panel();return;}
  if(d.p){pal=pal===d.p?null:d.p;panel();return;}
  if(d.c){mod(i=>{i[pal]=d.c;if(i.t==='shape'&&i.fill==='none'&&i.stroke==='none')i.stroke='#007aff';});commit();panel();return;}
  if(d.n){mod(i=>{const v=i[d.n],st=d.n==='sw'?1:v>=40?4:2;i[d.n]=d.n==='sw'?clamp(Math.round(v+st*d.d),1,40):clamp(Math.round(v+st*d.d),8,200);});commit();panel();return;}
  const A={text(){penOff();addText();},note(){penOff();addNote();},shape(){endText();penOff();phMenu=false;shMenu=!shMenu;if(shMenu){sel=null;frame();}panel();},photo(){endText();penOff();shMenu=false;phMenu=!phMenu;if(phMenu){sel=null;frame();}panel();},
    draw(){endText();shMenu=false;phMenu=false;if(penMenu){penOff();panel();}else{penMenu=true;setPen(penLast);}},undo:()=>step(-1),redo:()=>step(1),
    penclr(){const n=items.filter(i=>i.t==='draw').length;if(!n)return;items=items.filter(i=>i.t!=='draw');if(sel&&!get(sel))sel=null;drawId=null;rebuild();commit();panel();say('手書きを'+n+'個消しました（「元に戻す」で戻せます）');},
    edit(){if(editing)endText();else if(sel)startText(sel);},bold(){mod(i=>{i.b=!i.b;});commit();},align(){mod(i=>{i.al={left:'center',center:'right',right:'left'}[i.al];});commit();},
    mini(){mini=!mini;panel();},custom(){selectTab('custom');},copy(){copyItem(copyTarget());},unsel(){msel.clear();select(null);},group:groupSel,ungroup:ungroupSel,paste(){pasteClip(false);},sm:resizeMode,front:()=>order(true),back:()=>order(false),dup,del:removeSel};
  if(A[d.a])A[d.a]();
}
function onKey(e){
  if(onCopyKey(e))return;
  if(!on||editing)return;if(penMode&&e.key==='Escape'){setPen(null);e.preventDefault();return;}const t=e.target;if(t&&t.closest&&t.closest('input,textarea,select,[contenteditable]'))return;
  const c=e.metaKey||e.ctrlKey,k=keyOf(e);let hit=true;
  if(c&&k==='z')step(e.shiftKey?1:-1);else if(c&&k==='y')step(1);
  else if(c&&k==='g'&&sel){e.shiftKey?ungroupSel():groupSel();}
  else if(!sel)hit=false;
  else if(k==='delete'||k==='backspace')removeSel();else if(k==='escape'){msel.clear();select(null);}else if(c&&k==='d')dup();
  else if(k.startsWith('arrow')){const s=e.shiftKey?10:1,dx=k==='arrowright'?s:k==='arrowleft'?-s:0,dy=k==='arrowdown'?s:k==='arrowup'?-s:0;
    selIds().forEach(id=>{const it=get(id),p=toPx(it);setPx(it,p.x+dx,p.y+dy);place(it);});frame();commit();}
  else hit=false;
  if(hit){e.preventDefault();e.stopPropagation();}
}
const inCustom=()=>typeof editInCustom==='function'&&editInCustom();
// スマホ：カスタムのいちばん上に置く道具の列（押すと編集の画面になり、そのまま道具が使える）
function quick(el){
  try{ensureOv();}catch(e){}   // 押したときにすぐ置けるよう、重ねる面を先に用意しておく（iPhoneは押した瞬間でないとキーボードが出ない）
  el.className='me-quick';el.innerHTML='<button type="button" class="mq-t" data-q=""><b>マップの編集</b><small>'+(items.length?items.length+'個を配置中':'')+'</small><i>›</i></button><div class="mq-r">'+[['text','テキスト'],['note','付箋'],['shape','図形'],['photo','写真'],['draw','ペン']].map(([k,l])=>'<button type="button" data-q="'+k+'">'+IC[k]+'<span>'+l+'</span></button>').join('')+'</div>';
  el.onclick=e=>{const b=e.target.closest('[data-q]');if(!b)return;const k=b.dataset.q;selectTab('edit');if(!k)return;let n=0;(function run(){if(!proj()&&n++<20)return setTimeout(run,100);const t=on&&$('editPanel').querySelector('.me-tools [data-a='+k+']');if(t)t.click();})();};
}
function open(){on=true;mini=false;ensureOv();if(box)box.classList.add('on');$('editPanel').classList.add('open');closeInfo();panel();layout();}
function close(){if(!on)return;endText();penOff();on=false;sel=null;pal=null;shMenu=false;if(box)box.classList.remove('on');const ep=$('editPanel');ep.classList.remove('open');ep.classList.remove('mini');mini=false;frame();}

/* ---------- レイヤー ---------- */
const nameOf=it=>it.t==='draw'?'手書き':it.t==='shape'?(ICONS[it.sh]?'アイコン：':'図形：')+SH_NAME[it.sh]:it.t==='photo'?'写真':(it.t==='note'?'付箋：':'テキスト：')+((it.text||'').replace(/\s+/g,' ').trim().slice(0,18)||'（空）');
const lyItems=()=>items.filter(i=>i.t!=='draw');   // 手書きはレイヤーに出さない（消すときはペンの「手書きを全部消す」）
function layerHtml(){
  const items=lyItems();if(!items.length)return '';const any=items.some(i=>i.vis);
  let h=`<div class="ly-item ly-grp" id="meGrpHead"><span class="ly-caret">${expanded?'▾':'▸'}</span><span class="ly-sw me-all${any?' on':''}" title="すべての表示/非表示" style="border:1px solid #e8590c;"></span><span class="ly-name">マップの編集 (${items.length})<small style="color:var(--muted);font-weight:500;">　${expanded?'タップで閉じる':'タップで一覧'}</small></span><button class="ly-del me-delall" title="すべて削除">${TRASH}</button></div>`;
  if(expanded)h+='<div class="ly-subwrap">'+items.slice().reverse().map(i=>`<div class="ly-item ly-subitem"><span class="ly-sw me-vis${i.vis?' on':''}" data-id="${esc(i.id)}" style="border:1px solid #e8590c;"></span><span class="ly-name me-go" data-id="${esc(i.id)}" style="cursor:pointer;">${esc(nameOf(i))}</span><button class="ly-del me-rm" data-id="${esc(i.id)}" title="削除">${TRASH}</button></div>`).join('')+'</div>';
  return h;
}
function layerBind(list){
  const head=list.querySelector('#meGrpHead');if(!head)return;const each=(q,fn)=>list.querySelectorAll(q).forEach(b=>b.onclick=ev=>{ev.stopPropagation();const i=get(b.dataset.id);if(i)fn(i);});
  head.onclick=()=>{expanded=!expanded;renderLayerPanel();};
  list.querySelector('.me-all').onclick=ev=>{ev.stopPropagation();endText();const L=lyItems(),v=!L.some(i=>i.vis);L.forEach(i=>i.vis=v);layout();commit();renderLayerPanel();};
  list.querySelector('.me-delall').onclick=ev=>{ev.stopPropagation();const L=lyItems();if(!confirm('マップの編集で置いたもの '+L.length+'個をすべて削除します（手書きは残ります）。よろしいですか？'))return;endText();items=items.filter(i=>i.t==='draw');sel=null;rebuild();commit();renderLayerPanel();};
  each('.me-vis',i=>{i.vis=!i.vis;layout();commit();renderLayerPanel();});
  each('.me-rm',i=>{remove(i.id);renderLayerPanel();});
  each('.me-go',i=>{i.vis=true;if(activeTab!=='edit')selectTab('edit');map.panTo({lat:i.lat,lng:i.lng});const d=(map.getZoom()||0)-i.z;if(Math.abs(d)>2)map.setZoom(Math.round(i.z));if(innerWidth<700)$('layerPanel').classList.remove('open');layout();select(i.id);commit();});
}
// 「保存したレイヤー」用：写真の中身も一緒に持たせる
async function pack(){endText();const imgs=[];for(const id of usedImgs()){const r=await imgGet(id).catch(()=>null);if(r&&r.blob)imgs.push({id,blob:r.blob});}return {items:JSON.parse(JSON.stringify(items)),imgs};}
async function load(p){endText();for(const g of (p&&p.imgs)||[]){try{if(g.blob instanceof Blob)await imgPut(g.id,g.blob);}catch(e){}}
  items=clean(p&&p.items);sel=null;if(items.length)ensureOv();rebuild();await imgUrls();commit();}

/* ---------- 見た目 ---------- */
const css=document.createElement('style');css.textContent=`
:root{--c-edit:#e8590c;}
#editPanel{display:none;margin:8px 12px 0;padding:8px 10px;border-radius:18px;background:var(--panel);-webkit-backdrop-filter:var(--mat);backdrop-filter:var(--mat);box-shadow:var(--elev);color:var(--fg);max-width:600px;}
#editPanel.open{display:block;}
#editPanel svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block;flex:none;}
.me-row{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;}.me-row::-webkit-scrollbar{display:none;}.me-row>*{flex:none;}
.me-row+.me-row{margin-top:7px;padding-top:7px;border-top:.5px solid var(--sep,var(--line));}
#editPanel button{font:inherit;color:inherit;border:none;background:none;cursor:pointer;padding:0;}
#editPanel .me-tool{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:54px;padding:5px 6px;border-radius:11px;font-size:11px;font-weight:600;}
#editPanel .me-tool:hover,#editPanel .me-ib:hover{background:var(--fill);}
#editPanel .me-tool.on,#editPanel .me-ib.on,#editPanel .me-tb.on,#editPanel .me-sw.on{background:var(--c-edit);color:#fff;}
#editPanel .me-row .me-sp{flex:1 1 0;min-width:0;}
#editPanel .me-head{gap:4px;margin-bottom:2px;}#editPanel .me-head b{font-size:13.5px;}#editPanel .me-backto{color:var(--accent);font-weight:700;font-size:13px;padding:6px 6px 6px 2px;}#editPanel .me-foldb{color:var(--muted);}html.sp #editPanel .me-tools{justify-content:space-between;}html.sp #editPanel .me-tools .me-tool{flex:1 1 0;min-width:0;}
.me-quick{width:100%;border-bottom:1px solid var(--line);padding-bottom:6px;margin-bottom:1px;}.me-quick button{font:inherit;color:inherit;border:none;background:none;cursor:pointer;padding:0;}.me-quick .mq-t{display:flex;align-items:center;gap:6px;width:100%;padding:1px 2px 4px;text-align:left;}.me-quick .mq-t b{font-size:12.5px;font-weight:700;}.me-quick .mq-t small{flex:1;color:var(--muted);font-size:10.5px;}.me-quick .mq-t i{font-style:normal;color:var(--muted);font-size:15px;line-height:1;}
.me-quick .mq-r{display:flex;gap:5px;}.me-quick .mq-r button{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px 5px;border-radius:11px;background:var(--fill);font-size:10.5px;font-weight:600;}.me-quick svg{width:19px;height:19px;fill:none;stroke:var(--c-edit);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block;}
#editPanel .me-ib{width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:10px;}#editPanel .me-ib:disabled{opacity:.28;cursor:default;background:none;}
#editPanel .me-b{font-weight:800;font-size:16px;}#editPanel .me-del{color:#ff3b30;}
#editPanel .me-tb,#editPanel .me-sw{display:flex;align-items:center;gap:6px;height:32px;padding:0 11px;border-radius:10px;background:var(--fill);font-size:12.5px;font-weight:600;white-space:nowrap;}#editPanel .me-tb svg{width:16px;height:16px;}
.me-sw i{width:17px;height:17px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(127,127,127,.55);}
.me-sw i.no,.me-c.no{background:linear-gradient(to top right,#fff 46%,#ff3b30 46% 54%,#fff 54%);}
.me-num{display:flex;align-items:center;height:32px;border-radius:10px;background:var(--fill);font-size:12.5px;}.me-num b{font-weight:600;min-width:46px;text-align:center;font-variant-numeric:tabular-nums;}#editPanel .me-num button{width:30px;height:32px;font-size:16px;font-weight:700;}
.me-op{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:600;}.me-op input{width:84px;accent-color:var(--c-edit);}
#editPanel .me-c{width:28px;height:28px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(127,127,127,.5);position:relative;}#editPanel .me-c.on{outline:2.5px solid var(--c-edit);outline-offset:1.5px;}
.me-pal{padding:3px 3px 3px;}.me-cus{background:conic-gradient(#ff3b30,#ffcc00,#34c759,#30b0c7,#007aff,#af52de,#ff3b30);overflow:hidden;cursor:pointer;}.me-cus input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;}
#editPanel .me-shp{width:42px;height:38px;display:flex;align-items:center;justify-content:center;border-radius:10px;background:var(--fill);}.me-shp span{width:24px;height:24px;display:flex;align-items:center;}#editPanel .me-shp svg{width:24px;height:auto;stroke:none;stroke-linecap:butt;overflow:visible;}
.me-lab{font-size:12px;font-weight:700;color:var(--muted);padding:0 4px;}
#editPanel .me-frb i{width:16px;height:12px;box-sizing:border-box;background:linear-gradient(135deg,#6ec3ff,#2e7d4f);}.me-frb i.fr-w{border:2.5px solid #fff;box-shadow:0 0 0 .5px rgba(0,0,0,.35);}.me-frb i.fr-k{border:2.5px solid #1c1c1e;box-shadow:0 0 0 .5px rgba(255,255,255,.35);}
.me-segp{display:flex;align-items:center;height:32px;border-radius:10px;background:var(--fill);padding:0 2px 0 10px;font-size:12.5px;gap:1px;}.me-segp b{font-weight:600;margin-right:5px;}#editPanel .me-segp button{height:26px;padding:0 10px;border-radius:8px;font-size:12.5px;font-weight:600;}#editPanel .me-segp button.on{background:var(--c-edit);color:#fff;}
.me-hint{font-size:12px;line-height:1.5;color:var(--muted);padding:6px 4px 1px;}
.me-layer{position:absolute;left:0;top:0;width:0;height:0;isolation:isolate;}   /* マーカーの乗算は、置いたもの同士の間だけで効かせる（地図の色とは混ぜない） */
.me-it{position:absolute;box-sizing:border-box;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transform-origin:50% 50%;}
.me-layer.on .me-it,.me-layer .me-text,.me-layer .me-note{pointer-events:auto;cursor:move;touch-action:none;}
.me-it.ed{cursor:text;user-select:text;-webkit-user-select:text;}
.me-tx{font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere;min-height:1.35em;outline:none;}.me-it.ed .me-tx{user-select:text;-webkit-user-select:text;touch-action:auto;}
.me-it.me-mk{mix-blend-mode:multiply;}
.me-note{box-shadow:0 1px 2px rgba(0,0,0,.18),0 6px 16px rgba(0,0,0,.2);}
.me-in{width:100%;height:100%;}.me-in svg{display:block;width:100%;height:100%;overflow:visible;}
.me-photo{box-shadow:0 2px 10px rgba(0,0,0,.3);background:rgba(142,142,147,.35);overflow:hidden;}.me-photo.fr-w{border:5px solid #fff;}.me-photo.fr-k{border:5px solid #1c1c1e;}.me-photo img{display:block;width:100%;height:100%;max-width:none;}
.me-noimg{display:flex;height:100%;align-items:center;justify-content:center;font-size:11px;color:#fff;text-align:center;}
.me-sel{position:absolute;display:none;box-sizing:border-box;pointer-events:none;outline:1.5px solid #0a84ff;outline-offset:1px;transform-origin:50% 50%;}.me-sel.ln{outline:none;}
.me-it.me-ms{outline:1.5px dashed #0a84ff;outline-offset:2px;}.me-cnt{font-weight:700;color:var(--fg);white-space:nowrap;}
.me-h{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;pointer-events:auto;touch-action:none;}
.me-h::after{content:"";position:absolute;left:9px;top:9px;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #0a84ff,0 1px 4px rgba(0,0,0,.35);}
.h-nw,.h-w,.h-sw,.h-p1{left:0;}.h-n,.h-s,.h-rot{left:50%;}.h-ne,.h-e,.h-se,.h-p2{left:100%;}.h-nw,.h-n,.h-ne{top:0;}.h-w,.h-e,.h-p1,.h-p2{top:50%;}.h-sw,.h-s,.h-se{top:100%;}
.h-n::after,.h-s::after{width:18px;height:7px;left:6px;top:11.5px;border-radius:4px;}.h-e::after,.h-w::after{width:7px;height:18px;left:11.5px;top:6px;border-radius:4px;}
.h-nw,.h-se{cursor:nwse-resize;}.h-ne,.h-sw{cursor:nesw-resize;}.h-n,.h-s{cursor:ns-resize;}.h-e,.h-w{cursor:ew-resize;}.h-p1,.h-p2{cursor:crosshair;}
.me-sel.sm .h-e{margin-left:11px;}.me-sel.sm .h-w{margin-left:-41px;}.me-sel.sm .h-e::after,.me-sel.sm .h-w::after{height:16px;top:7px;}
.h-rot{top:-30px;cursor:grab;}.h-rot::after{background:#0a84ff;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.35);}
#editPanel .me-pen{display:flex;align-items:center;gap:5px;height:34px;padding:0 11px 0 8px;border-radius:10px;background:var(--fill);font-size:12.5px;font-weight:600;white-space:nowrap;}
#editPanel .me-pen.on{background:var(--c-edit);color:#fff;}
.me-pcs .me-c{width:26px;height:26px;}.me-pfoot{justify-content:flex-end;}#editPanel .me-pfoot .me-tb{height:30px;font-size:12px;gap:4px;}#editPanel .me-pfoot svg{width:15px;height:15px;}#editPanel .me-tb:disabled{opacity:.4;cursor:default;}
.me-fonts{flex-wrap:wrap;}#editPanel .me-fonts .me-tb{font-size:13.5px;}
.me-cap{position:absolute;inset:0;z-index:6;display:none;cursor:crosshair;touch-action:none;-webkit-user-select:none;user-select:none;}
.me-cap.er{cursor:none;}
.me-cap svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;}
.me-er{position:absolute;left:-99px;top:0;display:none;border-radius:50%;border:1.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.55),inset 0 0 0 1px rgba(0,0,0,.35);background:rgba(255,255,255,.18);pointer-events:none;}
.me-cap.er .me-er{display:block;}
.me-fix{display:flex;gap:2px;}
#editPanel .me-fold{display:flex;align-items:center;justify-content:center;width:100%;height:16px;margin:5px 0 -4px;border-radius:8px;color:var(--muted);}#editPanel .me-fold:hover{background:var(--fill);}#editPanel .me-fold svg{width:18px;height:18px;}
#editPanel.mini{display:none;padding:3px;border-radius:999px;width:max-content;max-width:calc(100vw - 24px);}#editPanel.open.mini{display:block;}
#editPanel .me-unfold{display:flex;align-items:center;gap:6px;height:30px;padding:0 6px 0 9px;border-radius:999px;font-size:12.5px;font-weight:700;}#editPanel .me-unfold svg{width:16px;height:16px;color:var(--c-edit);}
#editPanel .me-unfold b{font-weight:700;color:#fff;background:var(--c-edit);border-radius:999px;padding:3px 10px;}
@media(min-width:601px){.me-props{flex-wrap:wrap;overflow:visible;}.me-fix{margin-left:auto;}}
@media(max-width:600px){.me-fix{position:sticky;right:0;margin-left:auto;padding-left:4px;background:var(--p-bg,var(--panel));border-radius:10px;box-shadow:-8px 0 8px -4px var(--p-bg,transparent);}
#editPanel{margin:6px 8px 0;padding:6px 8px;}#editPanel .me-tool{min-width:44px;padding:5px 4px;}#editPanel .me-pen{padding:0 7px 0 5px;gap:3px;font-size:11.5px;}#editPanel .me-pen svg{width:17px;height:17px;}.me-pens{gap:4px;}}
`;document.head.appendChild(css);

function clearAll(){endText();items=[];sel=null;rebuild();commit();}   // 「すべて消去」ボタン：置いたものを全部消す
window.mapEdit={quick,refresh:()=>{if(on)panel();},clearAll,open,close,layerHtml,layerBind,pack,load,count:()=>items.length,layerCount:()=>lyItems().length,
  exportList:()=>items.filter(i=>i.vis&&els.get(i.id)).map(i=>({name:nameOf(i),hide:()=>{const e=els.get(i.id);if(!e)return()=>{};const d=e.style.display;e.style.display='none';return()=>{e.style.display=d;};}}))};   // 画像出力で、写すものを個別に選ぶ
(function wait(n){
  if(typeof map!=='undefined'&&map&&window.google&&google.maps&&google.maps.OverlayView){
    const p=$('editPanel');p.addEventListener('click',onPanel);p.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();});   // ボタンを押しても文字の入力を続けられるように
    document.addEventListener('keydown',onKey,true);document.addEventListener('paste',onPaste,true);
    map.getDiv().addEventListener('pointermove',e=>{if(e.pointerType==='mouse')lastPt={x:e.clientX,y:e.clientY,t:Date.now()};},{passive:true});
    map.addListener('click',()=>{freeSel=null;if(on||editing)endText();if(on){shMenu=false;select(null);}});map.addListener('dragstart',()=>{if(on)endText();});map.addListener('bounds_changed',()=>{drawId=null;});
    let a=[];try{a=JSON.parse(localStorage.getItem(K)||'[]');}catch(e){}
    items=clean(a);hist=[JSON.stringify(items)];hp=0;if(items.length){ensureOv();imgUrls();renderLayerPanel();}imgSweep();
    buildTabs();if(activeTab==='edit')open();return;}
  if(n<400)setTimeout(()=>wait(n+1),150);
})(0);
})();
