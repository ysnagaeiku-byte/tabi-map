/* たびマップ 鉄道マップ（index-google.html?m=rail）
   本体（index-google.html）のあとに読み込み、ルート計算・費用表示・検索・都道府県タップを鉄道用に差し替える。
   運賃・料金の計算は rail-fare.js（window.RailFare）。所要時間は営業キロからの目安で、時刻表ではない。
   路線図（デフォルメ地図）は rail-schem.js。 */
(function(){
'use strict';
if(typeof RAIL==='undefined'||!RAIL||!window.RailFare)return;
const RF=window.RailFare;
let G=null;
const CO_COL={H:'#2fa84f',E:'#1e8a3c',C:'#f2711c',W:'#1f6fc4',S:'#12a3c9',K:'#e0242f'};
const CO_NAME={H:'JR北海道',E:'JR東日本',C:'JR東海',W:'JR西日本',S:'JR四国',K:'JR九州'};
const KIND_NAME=['幹線','地方交通線','新幹線','航路'];
const PREF_NAMES=['','北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const yen=v=>'¥'+Math.round(v).toLocaleString();
const $=id=>document.getElementById(id);
const pad2=n=>String(n).padStart(2,'0');
const clock=d=>pad2(d.getHours())+':'+pad2(d.getMinutes());

/* ---------- 設定 ---------- */
const ST_KEY='tabi_rail';
let st={adult:1,child:0,seat:'reserved',ov:{},lines:true,kinds:{conv:true,ltd:true,shk:true,ferry:true},cand:'fast',fareOnly:false};
try{const s0=JSON.parse(localStorage.getItem(ST_KEY)||'{}');Object.assign(st,s0);st.kinds=Object.assign({conv:true,ltd:true,shk:true,ferry:true},s0.kinds||{});}catch(e){}
function saveSt(){try{localStorage.setItem(ST_KEY,JSON.stringify(st));}catch(e){}}

/* ---------- 路線の色・記号（路線図・経路表示で共通） ---------- */
const LINE_STYLE={
  '山手線':['#80c241','JY'],'東海道本線|E':['#f68b1e','JT'],'横須賀線':['#0067c0','JO'],'総武本線':['#ffc20e','JB'],'東北本線|E':['#f68b1e','JU'],'高崎線':['#f68b1e','JU'],
  '常磐線':['#00b261','JJ'],'中央本線|E':['#f15a22','JC'],'京葉線':['#c9242f','JE'],'武蔵野線':['#eb5a28','JM'],'南武線':['#ffd400','JN'],'横浜線':['#7fc342','JH'],
  '根岸線':['#00b2e5','JK'],'赤羽線':['#00ac9a','JA'],'川越線':['#00ac9a','JA'],'鶴見線':['#ffd400','JI'],'青梅線':['#f15a22','JC'],'五日市線':['#f15a22','JC'],'相模線':['#009793','相'],
  '東海道本線|C':['#f77321','CA'],'中央本線|C':['#f77321','CF'],'関西本線|C':['#00a0a8','CJ'],
  '東海道本線|W':['#0072bc','A'],'山陽本線|W':['#0072bc','A'],'大阪環状線':['#ee7b1a','O'],'阪和線':['#f5a200','R'],'関西空港線':['#2b6cb0','S'],'湖西線':['#00b2e5','B'],
  '片町線':['#e85298','H'],'JR東西線':['#e85298','H'],'おおさか東線':['#7d7d7d','F'],'福知山線':['#f7a600','G'],'奈良線':['#a3825a','D'],'草津線':['#7fbe41','C'],'桜島線':['#2b6cb0','P'],
  '関西本線|W':['#009944','Q'],'山陰本線|W':['#8f3f97','E'],'北陸本線|W':['#0b6db5','A'],'紀勢本線|W':['#2b6cb0','W'],
  '東海道新幹線':['#0b4ea2','新'],'山陽新幹線':['#0b4ea2','新'],'九州新幹線':['#d61f26','新'],'西九州新幹線':['#b01e2e','新'],'東北新幹線':['#1c8f3c','新'],'北海道新幹線':['#5aa53b','新'],
  '上越新幹線':['#e04d8b','新'],'北陸新幹線':['#8c4fa8','新'],'JR宮島フェリー':['#2b6cb0','船']};
const PALETTE=['#e4007f','#0099d9','#f39800','#009944','#8f3f97','#e60012','#00a0a8','#c49a00','#6d7f00','#b5446e','#2b6cb0','#d9541e','#5a6fb5','#2a9d8f'];
function hashStr(s){let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return Math.abs(h);}
function lineStyle(li){const L=G.l[li];const n=L[0];const s=LINE_STYLE[n+'|'+L[1]]||LINE_STYLE[n];
  if(s)return {c:s[0],code:s[1]};return {c:PALETTE[hashStr(n)%PALETTE.length],code:n.replace(/本線$|線$/,'').slice(0,1)};}

/* ---------- データ読み込み（JR宮島フェリーを追加） ---------- */
function patchGraph(g){
  const mk=g.s.findIndex(s=>s[0]==='宮島口');
  if(mk>=0&&!g.l.some(l=>l[0]==='JR宮島フェリー')){g.s.push(['宮島桟橋',34.29868,132.32155,'',34]);g.l.push(['JR宮島フェリー','W',3,[mk,g.s.length-1],[0,18]]);}
  return g;}
window.railReady=Promise.all([
  fetch('rail/rail-graph.json?v=1').then(r=>{if(!r.ok)throw new Error('rail-graph '+r.status);return r.json();}),
  fetch('rail/rail-fare-data.json?v=1').then(r=>{if(!r.ok)throw new Error('rail-fare-data '+r.status);return r.json();})
]).then(([g,t])=>{patchGraph(g);RF.init(g,t);G=g;const errs=window.RailDia.init(g,RF);if(errs.length)console.warn('rail-svc',errs);setTimeout(()=>{try{window.railBoot();}catch(e){}},0);}).catch(e=>{console.warn(e);showStatus('鉄道データの読み込みに失敗しました',false);});

/* ---------- 見た目（業務端末風） ---------- */
const css=document.createElement('style');css.textContent=`
html.rail{--mx-bg:#eef1f4;--mx-key:#ffffff;--mx-key-b:#9aa6b2;--mx-on:#16447a;--mx-on-fg:#fff;--mx-h:#2c3e55;--mx-h-fg:#fff;--mx-ln:#c3ccd5;--mx-mono:"SF Mono","Menlo","Consolas","Osaka-Mono",monospace;}
html.rail[data-theme="dark"]{--mx-bg:#161c25;--mx-key:#222b37;--mx-key-b:#3c4958;--mx-on:#2f6fb8;--mx-h:#0f1620;--mx-ln:#2e3946;}
#railCond,#railPanel{font-size:12.5px;}
.mx-box{background:var(--mx-bg);border:1px solid var(--mx-ln);border-radius:3px;padding:6px;margin:6px 0;}
.mx-h{background:var(--mx-h);color:var(--mx-h-fg);font-size:11.5px;font-weight:800;letter-spacing:.08em;padding:3px 8px;margin:12px 0 6px;border-radius:2px;display:flex;align-items:center;gap:8px;}
.mx-h small{font-weight:700;opacity:.75;letter-spacing:0;margin-left:auto;}
.mx-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:3px 0;}
.mx-lab{min-width:34px;font-size:11px;font-weight:800;color:var(--muted);}
.mx-keys{display:flex;flex-wrap:wrap;gap:3px;}
.mx-k{min-height:30px;min-width:44px;padding:0 9px;border:1px solid var(--mx-key-b);border-radius:2px;background:var(--mx-key);color:var(--fg);font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;box-shadow:0 1px 0 rgba(0,0,0,.08);}
.mx-k.on{background:var(--mx-on);color:var(--mx-on-fg);border-color:var(--mx-on);}
.mx-k:disabled{opacity:.35;cursor:default;}
.mx-keys.sm .mx-k{min-height:26px;min-width:0;padding:0 7px;font-size:11px;}
.mx-num{display:inline-flex;align-items:center;border:1px solid var(--mx-key-b);border-radius:2px;background:var(--mx-key);}
.mx-num button{width:28px;height:28px;border:none;background:none;color:var(--fg);font-weight:900;font-size:15px;cursor:pointer;}
.mx-num b{min-width:22px;text-align:center;font-family:var(--mx-mono);font-size:14px;}
.mx-seg{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:6px;padding:3px 0;border-top:1px dotted var(--mx-ln);}
.mx-seg:first-child{border-top:none;}
.mx-seg .n{font-family:var(--mx-mono);font-size:11px;color:var(--muted);}
.mx-seg .od{font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.mx-cands{display:flex;gap:6px;overflow-x:auto;padding:2px 1px 6px;scroll-snap-type:x proximity;}
.mx-cand{flex:none;scroll-snap-align:start;width:150px;text-align:left;border:1px solid var(--mx-key-b);border-radius:3px;background:var(--mx-key);color:var(--fg);padding:6px 8px;cursor:pointer;font-family:inherit;display:flex;flex-direction:column;gap:3px;}
.mx-cand.on{border-color:var(--mx-on);box-shadow:0 0 0 2px var(--mx-on) inset;}
.mx-cand .bd{display:flex;gap:3px;min-height:16px;}
.mx-cand .bd i{font-style:normal;font-size:10.5px;font-weight:900;color:#fff;border-radius:2px;padding:0 4px;line-height:16px;}
.mx-cand .bd .b-f{background:#d9480f;} .mx-cand .bd .b-e{background:#2f9e44;} .mx-cand .bd .b-c{background:#e8a200;}
.mx-cand .tm{font-family:var(--mx-mono);font-weight:800;font-size:14px;}
.mx-cand .du{font-size:11px;color:var(--muted);font-weight:700;}
.mx-cand .ch{display:flex;flex-wrap:wrap;gap:2px;}
.mx-cand .pr{font-family:var(--mx-mono);font-weight:900;font-size:13.5px;margin-top:auto;}
.mx-code{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:18px;padding:0 3px;border:2px solid var(--lc);border-radius:3px;background:#fff;color:#111;font:900 10.5px/1 Arial,sans-serif;letter-spacing:-.02em;}
.mx-code.shk{background:var(--lc);color:#fff;}
.mx-tl{display:grid;grid-template-columns:52px 22px 1fr;column-gap:6px;}
.mx-tl .t{font-family:var(--mx-mono);font-weight:800;font-size:12.5px;text-align:right;line-height:1.25;padding-top:1px;}
.mx-tl .t small{display:block;font-size:10.5px;color:var(--muted);font-weight:700;}
.mx-tl .nd{position:relative;display:flex;justify-content:center;}
.mx-tl .nd i{width:12px;height:12px;border:3px solid var(--fg);border-radius:50%;background:var(--surface);margin-top:2px;z-index:1;}
.mx-tl .sn{font-weight:900;font-size:14px;padding:1px 0 6px;}
.mx-tl .sn small{font-weight:700;font-size:11px;color:var(--muted);margin-left:6px;}
.mx-tl .bar{display:flex;justify-content:center;}
.mx-tl .bar span{width:6px;background:var(--lc);border-radius:1px;}
.mx-tl .bar.ferry span{background:repeating-linear-gradient(var(--lc) 0 6px,transparent 6px 10px);}
.mx-tl .rd{padding:2px 0 8px;}
.mx-tl .rd .ln{display:flex;align-items:center;gap:6px;font-weight:900;font-size:13px;flex-wrap:wrap;}
.mx-tl .rd .sub{font-size:11px;color:var(--muted);font-weight:700;margin:2px 0 4px;font-family:var(--mx-mono);}
.mx-tl .xf{font-size:11px;font-weight:800;color:var(--muted);padding:2px 0 6px;}
.mx-tl .t small.nx{display:inline;font-size:9.5px;margin-right:1px;}
.mx-tl .rd .ln .gr{font-weight:800;color:var(--muted);font-size:11.5px;}
.mx-stops{margin:2px 0 4px;}
.mx-stops summary{font-size:11px;color:var(--muted);font-weight:700;font-family:var(--mx-mono);cursor:pointer;list-style:none;}
.mx-stops summary::-webkit-details-marker{display:none;}
.mx-stops summary::after{content:' ▸';}
.mx-stops[open] summary::after{content:' ▾';}
.mx-stops>div{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:1px 8px;margin-top:4px;font-size:11.5px;font-weight:700;}
.mx-stops>div span b{font-family:var(--mx-mono);font-weight:800;color:var(--muted);margin-right:5px;}
.mx-tickets{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 8px;scroll-snap-type:x proximity;}
@media(min-width:1000px){.mx-tickets{flex-wrap:wrap;overflow-x:visible;}}
.mx-tbl{width:100%;border-collapse:collapse;font-size:12px;}
.mx-tbl td{padding:4px 4px;border-bottom:1px solid var(--mx-ln);vertical-align:top;}
.mx-tbl td.v{text-align:right;font-weight:800;white-space:nowrap;font-family:var(--mx-mono);}
.mx-tbl td small{display:block;color:var(--muted);font-size:10.5px;font-weight:700;}
.mx-tbl tr.sum td{border-bottom:none;font-weight:900;font-size:13px;}
.mx-est{display:inline-block;font-size:10px;font-weight:800;color:#b35c00;border:1px solid #e8a200;border-radius:2px;padding:0 3px;margin-left:4px;}
.mx-pass{display:grid;grid-template-columns:1fr auto;gap:1px 8px;padding:5px 6px;border-bottom:1px dotted var(--mx-ln);}
.mx-pass.best{background:rgba(47,158,68,.1);}
.mx-pass .pn{font-weight:900;}
.mx-pass .pv{font-family:var(--mx-mono);font-weight:900;text-align:right;white-space:nowrap;}
.mx-pass .pv.gain{color:#2f9e44;}
.mx-pass .pd{grid-column:1 / -1;font-size:10.5px;color:var(--muted);font-weight:700;line-height:1.45;}
.mx-more{margin-top:4px;}
.mx-cap{font-size:10.5px;color:var(--muted);margin-top:4px;}
/* マルス券（85×57.5mm）のイメージ */
.marsu{flex:none;scroll-snap-align:start;width:320px;height:216px;position:relative;border-radius:4px;color:#1b1b1b;overflow:hidden;
  background-color:#d9eff8;box-shadow:0 1px 3px rgba(0,0,0,.25);
  font-family:"Osaka-Mono","MS Gothic","Noto Sans Mono CJK JP","Hiragino Kaku Gothic ProN",monospace;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='46' height='26'%3E%3Ctext x='2' y='12' font-family='Arial' font-weight='700' font-size='10' fill='%23a9d6ea'%3EJR%3C/text%3E%3Ctext x='25' y='24' font-family='Arial' font-weight='700' font-size='10' fill='%23a9d6ea'%3EJR%3C/text%3E%3C/svg%3E");}
.marsu.kyushu{background-color:#fde6e6;}
.marsu .m-ttl{position:absolute;left:0;right:0;top:9px;text-align:center;font-size:17px;font-weight:700;letter-spacing:.55em;}
.marsu .m-ttl.sm{font-size:14px;letter-spacing:.15em;}
.marsu .m-child{position:absolute;right:14px;top:8px;border:1.5px solid #1b1b1b;border-radius:50%;width:22px;height:22px;text-align:center;line-height:20px;font-size:13px;font-weight:700;}
.marsu .m-od{position:absolute;left:14px;right:14px;top:42px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:18px;font-weight:700;white-space:nowrap;}
.marsu .m-od .a{flex:1;text-align:center;overflow:hidden;text-overflow:clip;}
.marsu .m-od .ar{flex:none;font-size:16px;}
.marsu .m-via{position:absolute;left:16px;right:14px;top:78px;font-size:11.5px;white-space:nowrap;overflow:hidden;}
.marsu .m-val{position:absolute;left:16px;top:104px;font-size:13px;}
.marsu .m-price{position:absolute;right:16px;top:100px;font-size:18px;font-weight:700;}
.marsu .m-gezen{position:absolute;left:16px;top:130px;font-size:12px;}
.marsu .m-extra{position:absolute;left:16px;right:14px;top:152px;font-size:11px;white-space:nowrap;overflow:hidden;}
.marsu .m-foot{position:absolute;left:16px;right:14px;bottom:10px;font-size:10.5px;display:flex;justify-content:space-between;}
.marsu .m-mihon{position:absolute;right:18px;top:128px;transform:rotate(-8deg);border:1.5px solid #d42a2a;color:#d42a2a;border-radius:4px;
  width:30px;padding:1px 0;display:flex;flex-direction:column;align-items:center;font-size:10px;font-weight:700;line-height:1.15;opacity:.85;font-family:"Hiragino Mincho ProN","Yu Mincho",serif;}
#railHl{position:fixed;left:50%;transform:translateX(-50%);top:calc(118px + env(safe-area-inset-top));z-index:30;display:none;align-items:center;gap:8px;
  background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:999px;padding:5px 6px 5px 12px;font-size:12.5px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.18);max-width:92vw;}
#railHl.show{display:flex;}
#railHl button{border:none;background:var(--accent-weak);color:var(--accent);font-weight:900;border-radius:999px;min-height:28px;padding:0 10px;cursor:pointer;}
#railPref{position:fixed;right:12px;top:calc(160px + env(safe-area-inset-top));z-index:29;width:min(330px,calc(100vw - 24px));max-height:min(62vh,560px);display:none;flex-direction:column;
  background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 26px rgba(0,0,0,.22);overflow:hidden;}
#railPref.show{display:flex;}
#railPref .rpf-h{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;background:var(--mx-h);color:var(--mx-h-fg);font-weight:900;font-size:13px;}
#railPref .rpf-h button{border:none;background:none;color:inherit;font-size:16px;cursor:pointer;min-width:32px;min-height:30px;}
#railPref .rpf-b{overflow:auto;padding:4px 6px 8px;}
#railPref .rpf-row{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:none;border-bottom:1px dotted var(--line);background:none;color:var(--fg);padding:7px 6px;cursor:pointer;font-size:13px;font-weight:800;}
#railPref .rpf-row:hover{background:var(--accent-weak);}
#railPref .rpf-row small{margin-left:auto;color:var(--muted);font-weight:700;white-space:nowrap;font-family:var(--mx-mono);}
.rp-line-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px;vertical-align:0;}
.rl-pop{max-width:300px;}
.rl-pop .rl-sts{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0;max-height:180px;overflow:auto;}
.rl-pop .rl-sts span{font-size:11px;background:var(--accent-weak);border-radius:3px;padding:1px 5px;}
.rl-pop .rl-sts span small{color:var(--muted);margin-left:2px;}
html.rail .seg-rail{display:none;}
/* 運賃のみ：時刻にかかわる表示を出さない */
html.rail.rail-fo #timeModeSeg,html.rail.rail-fo #timeModeHint,html.rail.rail-fo #itinSec,html.rail.rail-fo #restSec,html.rail.rail-fo #schedBtn,html.rail.rail-fo .nav-row,html.rail.rail-fo #depNowBtn{display:none!important;}
html.rail.rail-fo #depTime{display:none;}
#railFoDate{display:none;}
html.rail.rail-fo #railFoDate{display:block;}
.mx-tl.fo{grid-template-columns:22px 1fr;}
.mx-cand.fo .tm{font-size:12.5px;}
`;document.head.appendChild(css);

// 機能メニュー：道路交通・天気・ドライブの演出の見出しを隠す
document.querySelectorAll('#toolMenu .tm-sec').forEach(el=>{if(/道路交通|天気|ドライブの演出/.test(el.textContent))el.classList.add('rail-hide');});
(function relabel(){
  const lab=(id,t)=>{const v=$(id);if(!v)return;const k=v.parentElement&&v.parentElement.querySelector('.k');if(k)k.firstChild.nodeValue=t;};
  lab('rDist','営業キロ');lab('rTime','所要時間');lab('rToll','特急券等');lab('rTotal','運賃・料金計');
  const gl=$('rGasLabel');if(gl)gl.textContent='乗車券';
  const ts=$('topSearch');if(ts)ts.placeholder='駅名・路線名・場所を検索';
  const hint=document.querySelector('#routeSheet .rs-hint');if(hint)hint.style.display='none';
  const gi0=$('geoInput');if(gi0)gi0.placeholder='駅名で検索して追加';
  const hd=document.querySelector('#routeSheet .rs-head b');if(hd)hd.textContent='経路・運賃';
  const ul=$('useLoc');if(ul)ul.textContent='最寄り駅';
  const res=$('rsResult');if(res&&!$('railPanel')){const d=document.createElement('div');d.id='railPanel';res.parentNode.insertBefore(d,res.nextSibling);}
  const det=$('rsDetails');if(det&&!$('railCond')){const d=document.createElement('div');d.id='railCond';det.parentNode.insertBefore(d,det);}
  if(!$('railHl')){const h=document.createElement('div');h.id='railHl';document.body.appendChild(h);}
  if(!$('railPref')){const p=document.createElement('div');p.id='railPref';p.innerHTML='<div class="rpf-h"><span id="railPrefT"></span><button id="railPrefX" title="閉じる">✕</button></div><div class="rpf-b" id="railPrefB"></div>';document.body.appendChild(p);
    $('railPrefX').onclick=()=>{p.classList.remove('show');railHlClear();};}
  const tm=$('toolMenu');if(tm&&!$('tmRailLines')){const b=document.createElement('button');b.className='tm-item';b.id='tmRailLines';
    b.innerHTML='<span class="tm-ic"><svg class="svgi" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 19l-2 2.5M15 19l2 2.5M9.5 13.2h.01M14.5 13.2h.01"/></svg></span><span class="tm-lab">JR線の表示<small>会社別の色・新幹線は太線</small></span><span class="tm-sw"></span>';
    const sec=tm.querySelector('.tm-sec');if(sec)sec.parentNode.insertBefore(b,sec.nextSibling);else tm.appendChild(b);
    b.onclick=()=>{st.lines=!st.lines;saveSt();linesShow(st.lines);b.classList.toggle('on',st.lines);};b.classList.toggle('on',st.lines!==false);}
})();

/* ---------- 地図：JR線・駅 ---------- */
let linePolys=[],stMarkers=new Map(),hlActive=null;
function lineWeight(li,z){const k=G.l[li][2];const base=k===2?4.2:(k===0?2.6:(k===3?1.6:1.9));return base*(z>=12?1.5:z>=9?1.2:z<=6?0.8:1);}
function linesDraw(){if(!G||!map)return;linePolys.forEach(p=>p.setMap(null));linePolys=[];const z=map.getZoom()||5;
  G.l.forEach((l,li)=>{const path=l[3].map(i=>({lat:G.s[i][1],lng:G.s[i][2]}));
    const o={path,strokeColor:CO_COL[l[1]]||'#555',strokeOpacity:l[2]===1?0.75:0.92,strokeWeight:lineWeight(li,z),zIndex:l[2]===2?6:5,clickable:true,map:st.lines!==false?map:null};
    if(l[2]===3){o.strokeOpacity=0;o.icons=[{icon:{path:'M 0,-1 0,1',strokeOpacity:0.9,strokeColor:'#2b6cb0',scale:2.5},offset:'0',repeat:'9px'}];}
    const p=new google.maps.Polyline(o);p._li=li;p.addListener('click',e=>lineInfo(l[0],e.latLng));linePolys.push(p);});
  railClickSync();}
function linesShow(on){linePolys.forEach(p=>p.setMap(on?map:null));if(!on){stMarkers.forEach(m=>m.setMap(null));stMarkers.clear();}else stationsSync();}
function linesRestyle(){const z=map.getZoom()||5;linePolys.forEach(p=>{if(G.l[p._li][2]===3)return;const dim=hlActive&&!hlActive.has(p._li);p.setOptions({strokeWeight:lineWeight(p._li,z)*(hlActive&&!dim?1.9:1),strokeOpacity:dim?0.16:(G.l[p._li][2]===1?0.75:0.92),zIndex:hlActive&&!dim?9:(G.l[p._li][2]===2?6:5)});});
  if(window.railSchem)window.railSchem.hl(hlActive);}
function stIcon(sz,col){return {path:google.maps.SymbolPath.CIRCLE,scale:sz,fillColor:'#ffffff',fillOpacity:1,strokeColor:col||'#333',strokeWeight:1.6};}
function stationsSync(){if(!G||!map||st.lines===false)return;const z=map.getZoom()||5,b=map.getBounds();
  if(z<11||!b){stMarkers.forEach(m=>m.setMap(null));stMarkers.clear();return;}
  const want=new Set();let n=0;
  for(let i=0;i<G.s.length&&n<700;i++){const s=G.s[i];if(!b.contains({lat:s[1],lng:s[2]}))continue;want.add(i);n++;}
  stMarkers.forEach((m,i)=>{if(!want.has(i)){m.setMap(null);stMarkers.delete(i);}});
  want.forEach(i=>{if(stMarkers.has(i))return;const s=G.s[i];const co=stationCos(i)[0]||'E';
    const m=new google.maps.Marker({position:{lat:s[1],lng:s[2]},map,icon:stIcon(z>=13?5:3.6,CO_COL[co]),zIndex:20,title:stDisplay(i)});
    m.addListener('click',()=>stationInfo(i,m));stMarkers.set(i,m);});}
const _stLines=new Map();
function stationLines(i){if(_stLines.has(i))return _stLines.get(i);const out=[];G.l.forEach((l,li)=>{if(l[3].includes(i)&&!out.some(x=>x.n===l[0]))out.push({n:l[0],co:l[1],k:l[2],li});});_stLines.set(i,out);return out;}
function stationCos(i){return [...new Set(stationLines(i).map(x=>x.co))];}
function isPier(i){const ls=stationLines(i);return ls.length>0&&ls.every(x=>x.k===3);}
function stDisplay(i){const s=G.s[i];return s[0]+(isPier(i)?'':'駅')+(s[3]?'（'+s[3]+'）':'');}
function stationInfo(i,m){const s=G.s[i];const ls=stationLines(i);
  const html=`<div class="popup rl-pop"><h3>${esc(stDisplay(i))}</h3><div class="meta">${esc(PREF_NAMES[s[4]]||'')}・${[...new Set(ls.map(x=>CO_NAME[x.co]))].join('・')}</div>
  <div class="rl-sts">${ls.map(x=>`<span style="cursor:pointer" onclick="window.railLine('${esc(x.n)}')"><i class="rp-line-dot" style="background:${CO_COL[x.co]}"></i>${esc(x.n)}</span>`).join('')}</div>
  ${routeActionsHtml(s[1],s[2],stDisplay(i))}</div>`;
  openInfo(m,html);}
function lisOf(name){return G.l.map((l,i)=>l[0]===name?i:-1).filter(i=>i>=0);}
window.railLine=function(name){const lis=lisOf(name);if(!lis.length)return;const p=$('railPref');if(p)p.classList.remove('show');railHl(lis,name);
  if(window.railSchem&&window.railSchem.on()){window.railSchem.showLine(name);return;}
  fitLis(lis);const l=G.l[lis[0]];const mid=l[3][Math.floor(l[3].length/2)];lineInfo(name,new google.maps.LatLng(G.s[mid][1],G.s[mid][2]));};
function fitLis(lis){const b=new google.maps.LatLngBounds();lis.forEach(li=>G.l[li][3].forEach(i=>b.extend({lat:G.s[i][1],lng:G.s[i][2]})));if(!b.isEmpty())map.fitBounds(b,{top:150,bottom:60,left:40,right:40});}
function lineInfoHtml(name){const lis=lisOf(name);if(!lis.length)return '';
  const secs=lis.map(li=>{const l=G.l[li];const km=(l[4][l[4].length-1]-l[4][0])/10;return {li,l,km};});
  const tot=secs.reduce((a,x)=>a+x.km,0);const cos=[...new Set(secs.map(x=>x.l[1]))];const sty=lineStyle(lis[0]);
  let body='';secs.forEach(x=>{const l=x.l;body+=`<div class="meta" style="margin-top:6px;"><b>${esc(G.s[l[3][0]][0])}〜${esc(G.s[l[3][l[3].length-1]][0])}</b>　${x.km.toFixed(1)}km・${KIND_NAME[l[2]]}・${CO_NAME[l[1]]}</div>
    <div class="rl-sts">${l[3].map((i,k)=>`<span>${esc(G.s[i][0])}<small>${(l[4][k]/10).toFixed(1)}</small></span>`).join('')}</div>`;});
  return `<div class="popup rl-pop"><h3><span class="mx-code${G.l[lis[0]][2]===2?' shk':''}" style="--lc:${sty.c};margin-right:6px">${esc(sty.code)}</span>${esc(name)}</h3><div class="meta">${cos.map(c=>CO_NAME[c]).join('・')}・${tot.toFixed(1)}km</div>${body}
  <div class="links"><button onclick="window.railLineHl('${esc(name)}')">この路線を強調</button></div></div>`;}
function lineInfo(name,latLng){const html=lineInfoHtml(name);if(!html)return;infoWindow.setContent(html);infoWindow.setPosition(latLng);infoWindow.open(map);curInfoMarker=null;}
window.railLineHl=function(name){const lis=lisOf(name);railHl(lis,name);if(window.railSchem&&window.railSchem.on())window.railSchem.fitLines(lis);else fitLis(lis);closeInfo();};
function railHl(lis,label){hlActive=new Set(lis);linesRestyle();const h=$('railHl');h.innerHTML=`<span>${esc(label)}</span><button type="button">解除</button>`;h.classList.add('show');h.querySelector('button').onclick=()=>{railHlClear();const p=$('railPref');if(p)p.classList.remove('show');};}
function railHlClear(){hlActive=null;linesRestyle();const h=$('railHl');if(h)h.classList.remove('show');}

/* ---------- 都道府県タップ → その都道府県の路線 ---------- */
let prefData=null,prefTopo=null;
function topoToGeo(topo,objName){const tr=topo.transform;const arcs=topo.arcs.map(a=>{let x=0,y=0;return a.map(p=>{if(tr){x+=p[0];y+=p[1];return [x*tr.scale[0]+tr.translate[0],y*tr.scale[1]+tr.translate[1]];}return p;});});
  const ring=ix=>{let out=[];ix.forEach(i=>{const a=i>=0?arcs[i]:arcs[~i].slice().reverse();out=out.length?out.concat(a.slice(1)):out.concat(a);});return out;};
  const feats=topo.objects[objName].geometries.map(g=>{let coords;if(g.type==='Polygon')coords=[g.arcs.map(ring)];else coords=g.arcs.map(p=>p.map(ring));
    return {type:'Feature',properties:g.properties||{},geometry:{type:'MultiPolygon',coordinates:coords}};});
  return {type:'FeatureCollection',features:feats};}
window.railPrefGeo=null;
function prefInit(){fetch('https://raw.githubusercontent.com/dataofjapan/land/master/japan.topojson').then(r=>r.json()).then(t=>{
  const name=Object.keys(t.objects)[0];const geo=topoToGeo(t,name);window.railPrefGeo=geo;if(window.railSchem)window.railSchem.setLand(geo);
  prefData=new google.maps.Data({map});prefData.addGeoJson(geo);
  prefData.setStyle({fillOpacity:0,strokeWeight:0,clickable:true,zIndex:1});
  prefData.addListener('click',ev=>{const id=+ev.feature.getProperty('id');prefShow(id);});
  prefData.addListener('dblclick',ev=>{if(activeTab==='route')addPointMap(ev.latLng.lat(),ev.latLng.lng());});
  railClickSync();}).catch(e=>console.warn('pref',e));}
function railClickSync(){const off=(typeof activeTab!=='undefined')&&(activeTab==='route'||activeTab==='iso');
  if(prefData)prefData.setStyle({fillOpacity:0,strokeWeight:0,clickable:!off,zIndex:1});
  linePolys.forEach(p=>p.setOptions({clickable:!off}));}
function prefShow(id){if(!G)return;const lis=new Set();const per={};
  G.l.forEach((l,li)=>{let km=0,n=0;for(let k=0;k+1<l[3].length;k++){const a=l[3][k],b=l[3][k+1];if(G.s[a][4]===id&&G.s[b][4]===id){km+=(l[4][k+1]-l[4][k])/10;n++;}}
    if(n){lis.add(li);const o=per[l[0]]||(per[l[0]]={n:l[0],co:l[1],k:l[2],km:0,li});o.km+=km;}});
  G.l.forEach((l,li)=>{if(!lis.has(li)&&l[3].some(i=>G.s[i][4]===id)){lis.add(li);if(!per[l[0]])per[l[0]]={n:l[0],co:l[1],k:l[2],km:0,li};}});
  const rows=Object.values(per).sort((a,b)=>(a.k===2?-1:0)-(b.k===2?-1:0)||b.km-a.km);
  railHl([...lis],PREF_NAMES[id]);
  const p=$('railPref');$('railPrefT').textContent=PREF_NAMES[id]+'　'+rows.length+'路線';
  $('railPrefB').innerHTML=rows.map(r=>{const sty=lineStyle(r.li);return `<button class="rpf-row" data-n="${esc(r.n)}"><span class="mx-code${r.k===2?' shk':''}" style="--lc:${sty.c}">${esc(sty.code)}</span>${esc(r.n)}<small>${r.km>0?r.km.toFixed(1)+'km':''}</small></button>`;}).join('');
  $('railPrefB').querySelectorAll('.rpf-row').forEach(b=>b.onclick=()=>window.railLine(b.dataset.n));
  p.classList.add('show');
  if(window.railSchem&&window.railSchem.on()){window.railSchem.fitStations(G.s.map((s,i)=>s[4]===id?i:-1).filter(i=>i>=0));return;}
  const b=new google.maps.LatLngBounds();G.s.forEach(s=>{if(s[4]===id)b.extend({lat:s[1],lng:s[2]});});if(!b.isEmpty())map.fitBounds(b,60);}
window.railPrefShow=prefShow;

/* ---------- 検索：駅名・路線名を先に出す ---------- */
const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
function findSts(q){const nq=norm(q).replace(/駅$/,'');const sts=[];G.s.forEach((s,i)=>{const x=norm(s[0]);if(x===nq)sts.unshift(i);else if(x.startsWith(nq)||(nq.length>=2&&x.includes(nq)))sts.push(i);});return sts;}
const origTopSearch=window.doTopSearch;
window.doTopSearch=function(){const q=$('topSearch').value.trim();const box=$('topResults');
  if(!q||!G)return origTopSearch();
  const nq=norm(q).replace(/駅$/,''),nl=nq.replace(/(本線|線)$/,'');
  const lnames=[...new Set(G.l.map(l=>l[0]))].filter(n=>{const x=norm(n);return x.includes(nq)||(nl.length>=2&&x.replace(/(本線|線)$/,'').includes(nl));}).slice(0,8);
  const stl=findSts(q).slice(0,10);
  if(!lnames.length&&!stl.length)return origTopSearch();
  const exact=lnames.find(n=>norm(n)===nq||norm(n).replace(/(本線|線)$/,'')===nl);if(exact||lnames.length===1)window.railLineHl(exact||lnames[0]);
  box.classList.add('show');box.innerHTML='';
  lnames.forEach(n=>{const li=lisOf(n)[0];const l=G.l[li];const sty=lineStyle(li);const r=document.createElement('button');r.className='tr-item';
    r.innerHTML=`<span class="tr-ic"><span class="mx-code${l[2]===2?' shk':''}" style="--lc:${sty.c}">${esc(sty.code)}</span></span><span class="tr-tx"><b>${esc(n)}</b><small>${CO_NAME[l[1]]}・${KIND_NAME[l[2]]}</small></span>`;
    r.onclick=()=>{box.classList.remove('show');window.railLine(n);};box.appendChild(r);});
  stl.forEach(i=>{const s=G.s[i];const r=document.createElement('button');r.className='tr-item';
    r.innerHTML=`<span class="tr-ic"><svg class="svgi" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 19l-2 2.5M15 19l2 2.5"/></svg></span><span class="tr-tx"><b>${esc(stDisplay(i))}</b><small>${esc(PREF_NAMES[s[4]]||'')}・${esc(stationLines(i).map(x=>x.n).slice(0,4).join('・'))}</small></span>`;
    r.onclick=()=>{box.classList.remove('show');pushSearchHist({name:stDisplay(i),lat:s[1],lng:s[2],sub:PREF_NAMES[s[4]]||''});
      if(window.railSchem&&window.railSchem.on()){window.railSchem.focusStation(i);return;}
      placeTempPin(s[1],s[2],stDisplay(i),stationLines(i).map(x=>x.n).join('・'));};box.appendChild(r);});
  const more=document.createElement('button');more.className='tr-item';more.innerHTML='<span class="tr-ic"></span><span class="tr-tx"><b>Googleで検索</b><small>バス停・港・空港・施設</small></span>';more.onclick=()=>origTopSearch();box.appendChild(more);
};
const origGeocode=window.doGeocode;
window.doGeocode=function(){const gi=$('geoInput');const q=gi.value.trim();if(!q)return;if(!G)return origGeocode();
  const sts=findSts(q);if(!sts.length)return origGeocode();
  const box=$('geoResults');box.classList.add('show');box.innerHTML='';
  sts.slice(0,10).forEach(i=>{const s=G.s[i];const b=document.createElement('button');b.className='geo-item';
    b.innerHTML=`<div style="font-weight:700;">${esc(stDisplay(i))}</div><div style="font-size:11px;color:var(--muted);">${esc(PREF_NAMES[s[4]]||'')}・${esc(stationLines(i).map(x=>x.n).slice(0,4).join('・'))}</div>`;
    b.onclick=()=>{pushSearchHist({name:stDisplay(i),lat:s[1],lng:s[2],sub:PREF_NAMES[s[4]]||''});window.addPoint(s[1],s[2],stDisplay(i));box.classList.remove('show');box.innerHTML='';gi.value='';};box.appendChild(b);});
  const more=document.createElement('button');more.className='geo-item';more.innerHTML='<div style="font-weight:700;">Googleで検索</div><div style="font-size:11px;color:var(--muted);">最寄りのJR駅に置き換え</div>';more.onclick=()=>origGeocode();box.appendChild(more);
};
if($('geoBtn'))$('geoBtn').onclick=()=>window.doGeocode();

/* ---------- 地点：駅に合わせる ---------- */
function snap(p){if(!G)return null;const near=RF.nearestStation(p.lat,p.lng,15);if(!near)return null;
  if(p.label){const nm=String(p.label).replace(/駅.*$/,'').replace(/[（(].*$/,'').trim();const c=RF.findStation(nm);
    if(c.length){let best=c[0],bd=Infinity;c.forEach(i=>{const d=Math.hypot(G.s[i][1]-p.lat,(G.s[i][2]-p.lng)*Math.cos(p.lat*Math.PI/180));if(d<bd){bd=d;best=i;}});if(bd<0.15)return {i:best,km:bd*111};}}
  return near;}
function snapPoints(){const moved=[];for(let k=points.length-1;k>=0;k--){const p=points[k];if(p._st!=null&&G.s[p._st]&&Math.abs(G.s[p._st][1]-p.lat)<1e-5&&Math.abs(G.s[p._st][2]-p.lng)<1e-5)continue;
    const r=snap(p);if(!r){moved.push('×'+(p.label||'地点'));points.splice(k,1);continue;}
    const s=G.s[r.i];if(r.km>0.4)moved.push((p.label||'地点')+'→'+s[0]);
    p.lat=s[1];p.lng=s[2];p.label=stDisplay(r.i);p._st=r.i;}
  return moved;}
const origAddPoint=window.addPoint;
window.addPoint=function(lat,lng,label){if(!G)return;const r=snap({lat,lng,label});if(!r){showStatus('近くにJRの駅がありません',false);hideStatusLater();return;}
  const s=G.s[r.i];if(r.km>0.4){showStatus('最寄り駅：'+stDisplay(r.i)+'（約'+r.km.toFixed(1)+'km）',false);hideStatusLater();}
  return origAddPoint(s[1],s[2],stDisplay(r.i));};
window.addPointMap=function(lat,lng){window.addPoint(lat,lng,null);};

/* ---------- 経路探索の条件 ----------
   区間の方針（points[i].segPref）：未設定/'fast'=候補に従う・'shk'=新幹線優先・'ltd'=特急優先・'avoid'=普通列車
   候補：fast=早い・easy=乗換が少ない・cheap=安い（普通列車・営業キロ最短）・ltd=新幹線を使わない */
const POL=[['','自動'],['shk','新幹線'],['ltd','特急'],['avoid','普通']];
function segPol(i){const v=points[i]&&points[i].segPref;return (v==='shk'||v==='ltd'||v==='avoid')?v:'';}
const D=window.RailDia;
function allowFor(pol,cand){const K=st.kinds;const a={L:K.conv,R:K.conv,X:K.ltd,S:K.shk,M:K.shk,F:K.ferry};
  if(pol==='avoid'){a.X=a.S=a.M=false;a.L=a.R=true;}
  else if(pol==='ltd'){a.S=a.M=false;a.X=true;}
  else if(pol==='shk'){a.S=a.M=true;}
  else if(cand==='cheap'){a.X=a.S=a.M=false;a.L=a.R=true;}
  else if(cand==='ltd'){a.S=a.M=false;}
  const o={};Object.keys(a).forEach(k=>o[k]=a[k]?1:0);return o;}

/* ---------- 経路と列車（運転系統・パターンダイヤ） ---------- */
let R=null,CANDS=[];
function legName(l){return G.l[l.li][0];}
function baseDate(){const dv=$('depTime')&&$('depTime').value;return dv?new Date(dv):new Date();}
function midnightOf(d){const m=new Date(d);m.setHours(0,0,0,0);return m;}
function dwellSec(i){const p=points[i];return p?((p.depOv!=null?p.depOv:(p.stay||0)*60)||0):0;}
function pickRes(rs,cand){const ok=rs.filter(x=>x.legs&&x.legs.length);if(!ok.length)return null;const fast=ok[ok.length-1];
  if(cand==='easy'){const dur=fast.arr-fast.legs[0].dep;return ok.find(x=>x.arr<=fast.arr+Math.max(60,dur*0.5))||fast;}
  return fast;}
function runChain(t0,cand){const legs=[];let t=t0;
  for(let i=0;i+1<points.length;i++){const a=points[i]._st,b=points[i+1]._st;if(a==null||b==null)return null;
    const dw=i>0?dwellSec(i)/60:0;t+=dw;
    if(a===b)continue;
    // 経由駅での乗換は乗換時間をとる（滞在なしで同じ列車に乗り続けるのは可）
    const lastL=legs[legs.length-1];const o={k0:lastL&&!dw?lastL.svc.k:null,ri0:lastL&&!dw?lastL.ri:undefined};
    let r=pickRes(D.search(a,b,t,Object.assign({allow:allowFor(segPol(i),cand)},o)),cand);
    if(!r)r=pickRes(D.search(a,b,t,o),cand);
    if(!r)throw new Error(G.s[a][0]+'〜'+G.s[b][0]+'の経路が見つかりません');
    r.legs.forEach(l=>legs.push(Object.assign({pair:i},l)));t=r.arr;}
  // 経由駅をそのまま通過する同じ列車はつなぐ
  const out=[];legs.forEach(l=>{const p=out[out.length-1];if(p&&p.ri===l.ri&&p.to===l.from&&p.arr===l.dep&&!dwellSec(l.pair)){p.legs=RF.mergeLegs(p.legs.concat(l.legs));p.to=l.to;p.arr=l.arr;p.km+=l.km;p.stops=p.stops.concat(l.stops.slice(1));p.stopOff=p.stopOff.concat(l.stopOff.slice(1));}else out.push(Object.assign({},l));});
  return out;}
function arriveMode(){return typeof timeMode!=='undefined'&&timeMode==='arrive';}
function chainFor(cand){const base=baseDate();const mid=midnightOf(base);const tb=Math.round((base-mid)/60000);
  if(st.fareOnly)return {legs:runChain(600,cand),mid};   // 運賃のみ：時刻は使わないので、列車の多い日中（10時）を基準に経路だけ決める
  if(!arriveMode())return {legs:runChain(tb,cand),mid};
  // 着時刻に間に合う最も遅い出発：まず間に合う出発を探し、その後は二分探索
  let t=tb-120,best=null,hi=null;
  for(let it=0;it<16;it++){let L=null;try{L=runChain(t,cand);}catch(e){L=null;}
    const arr=L&&L.length?L[L.length-1].arr:Infinity;
    if(arr<=tb){if(!best||L[0].dep>best[0].dep)best=L;const lo=best[0].dep+1;if(hi!=null&&hi-lo<=1)break;t=hi!=null?Math.floor((lo+hi)/2):best[0].dep+Math.max(1,tb-arr);}
    else{if(best){hi=t;const lo=best[0].dep+1;if(hi-lo<=1)break;t=Math.floor((lo+hi)/2);}else t-=Math.max(30,arr===Infinity?120:arr-tb+15);}}
  return {legs:best||runChain(tb-720,cand),mid};}
function svcG(svc){return svc.g||(svc.k==='X'?'RG':(svc.k==='S'||svc.k==='M')?'RFG':'F');}
function mkTrain(l){const k=l.svc.k;
  const t={svc:l.svc,ri:l.ri,pair:l.pair,legs:l.legs,dep:l.dep,arr:l.arr,from:l.from,to:l.to,km:l.km,stops:l.stops,stopOff:l.stopOff,
    kind:(k==='S'||k==='M')?'shk':(k==='F'?'ferry':'conv'),type:k==='S'?'shk':k==='M'?'mini':k==='X'?'ltd':'local',mini:l.svc.mini||null,shkKind:l.svc.fk||'h'};
  t.key=l.svc.n+'|'+G.s[l.from][0]+'>'+G.s[l.to][0];
  const op=trainOptions(t);let ov=st.ov[t.key];if(ov&&typeof ov==='object')ov=null;
  let v=ov&&op.some(o=>o[0]===ov)?ov:null;
  if(!v&&op.length){if(t.kind==='shk'){const want=op.find(o=>o[0].endsWith('|'+(st.seat||'reserved')));v=(want||op[0])[0];}else v=op[0][0];}
  setTrainVal(t,v);return t;}
function setTrainVal(t,v){if(!v){t.seat='free';return;}const [a,s]=v.split('|');t.seat=s;if(t.kind==='conv')t.type=a;}
function computeRail(cand){
  if(points.length<2)return null;
  const ch=chainFor(cand);if(!ch.legs||!ch.legs.length)return null;
  const trains=ch.legs.map(mkTrain);const t0=trains[0].dep;
  const timeline=[],events=[],fullPath=[],segs=[];let km=0;
  trains.forEach((tr,ti)=>{
    if(ti>0){const prev=trains[ti-1];const w=tr.dep-prev.arr;tr.wait=w*60;
      if(w>0)events.push({t:(prev.arr-t0)*60,type:'xfer',name:G.s[tr.from][0]+'（'+prev.svc.n+' → '+tr.svc.n+'）'});}
    const pts=[];tr.legs.forEach(l=>{const info=RF.legInfo(l);info.stations.forEach((i,k)=>{if(k===0&&pts.length)return;pts.push(i);});});
    const kms=[0];for(let i=1;i<pts.length;i++){const a=G.s[pts[i-1]],b=G.s[pts[i]];kms.push(kms[i-1]+Math.hypot(a[1]-b[1],(a[2]-b[2])*0.82));}
    const tot=kms[kms.length-1]||1;const path=pts.map(i=>({lat:G.s[i][1],lng:G.s[i][2]}));
    path.forEach((p,k)=>timeline.push({lat:p.lat,lng:p.lng,t:(tr.dep-t0+(tr.arr-tr.dep)*kms[k]/tot)*60}));
    tr.legs.forEach(l=>{const info=RF.legInfo(l);segs.push({color:CO_COL[info.co]||'#555',path:info.stations.map(i=>({lat:G.s[i][1],lng:G.s[i][2]}))});});
    fullPath.push(...path);tr.sec=(tr.arr-tr.dep)*60;km+=tr.km;});
  const last=trains[trains.length-1];
  const pointT=[0];for(let i=1;i<points.length;i++){const trs=trains.filter(x=>x.pair===i-1);pointT.push(trs.length?(trs[trs.length-1].arr-t0)*60:pointT[i-1]);}
  const legArr=[];for(let i=1;i<points.length;i++){const trs=trains.filter(x=>x.pair===i-1);legArr.push({km:trs.reduce((a,x)=>a+x.km,0),sec:pointT[i]-pointT[i-1],nexcoKm:0,nexcoKinkoKm:0,shutokoKm:0});}
  return {cand,trains,km,sec:(last.arr-t0)*60,depMin:t0,arrMin:last.arr,mid:ch.mid,timeline,pointT,events,legArr,fullPath,segs};
}
function lastSt(tr){return tr.to!=null?tr.to:(()=>{const l=tr.legs[tr.legs.length-1];return G.l[l.li][3][l.b];})();}
function firstSt(tr){return tr.from!=null?tr.from:(()=>{const l=tr.legs[0];return G.l[l.li][3][l.a];})();}
function isPointSt(i){return points.some(p=>p._st===i);}
function trainLabelShort(t){return t.svc?t.svc.n:'';}
function routeSig(r){return r.trains.map(t=>t.svc.n+'@'+t.from+'>'+t.to+'@'+t.dep+'/'+t.seat).join('|');}
CANDS=[];
const CAND_ORDER=['fast','easy','cheap','ltd'];
document.addEventListener('change',e=>{if(e.target&&e.target.classList&&e.target.classList.contains('pt-stay-in'))setTimeout(()=>window.computeRoute(),0);});
window.computeRoute=function(opts){
  if(!G){showStatus('鉄道データを読み込み中です…',true);(window.railReady||Promise.resolve()).then(()=>window.computeRoute(opts));return;}
  const moved=snapPoints();if(moved.length){renderPoints();showStatus('駅に合わせました：'+moved.slice(0,3).join('、')+(moved.length>3?' ほか':''),false);hideStatusLater();}
  if(points.length<2){R=null;CANDS=[];clearRouteLine();routeAlts=[];renderAltSelector();lastDistanceKm=lastDurationSec=null;lastRests=[];lastEvents=[];lastPointT=[];
    $('rsResult').classList.remove('show');$('restSec').style.display='none';$('rsDetails').style.display='none';$('rsPeek').classList.remove('show');$('railPanel').innerHTML='';renderCond();if(window.railSchem)window.railSchem.route(null);return;}
  const list=[];let err=null;
  CAND_ORDER.forEach(c=>{let r=null;try{r=computeRail(c);}catch(e){err=e;}if(!r)return;r.sig=routeSig(r);r.cost=calcFor(r);
    const dup=list.find(x=>x.sig===r.sig||(r.trains.length===x.trains.length&&Math.abs(r.sec-x.sec)<300&&Math.abs((r.cost.fareA+r.cost.feeA)-(x.cost.fareA+x.cost.feeA))<50));if(dup){dup.alias.push(c);return;}r.alias=[c];list.push(r);});
  if(!list.length){showStatus(String((err&&err.message)||'経路が見つかりません'),false);hideStatusLater();return;}
  const minT=Math.min(...list.map(r=>r.sec)),minP=Math.min(...list.map(r=>r.cost.fareA+r.cost.feeA)),minX=Math.min(...list.map(r=>r.trains.length));
  list.forEach(r=>{r.badge={f:r.sec===minT,c:(r.cost.fareA+r.cost.feeA)===minP,e:r.trains.length===minX};});
  CANDS=list;R=list.find(r=>r.alias.includes(st.cand))||list[0];
  renderPoints();
  const d={distKm:R.km,baseSec:R.sec,trafSec:R.sec,legTraf:null,legArr:R.legArr,legSteps:R.legArr.map(()=>[]),flatYen:0,flatNames:[],timeline:R.timeline,
    segs:R.segs,fullPath:R.fullPath,events:R.events,pointT:R.pointT,nexRuns:[],shuRuns:[],engine:'JR営業キロ'};
  routeAlts=[d];altIndex=0;renderAltSelector();applyRoute(d);
  if(window.railSchem)window.railSchem.route(R);
};

/* ---------- 運賃・料金 ---------- */
function depDate(){if(st.fareOnly)return baseDate();try{return getEffDep();}catch(e){return new Date();}}
function ticketsOf(r){
  const out=[];const bnd=segBoundaries();
  for(let s=0;s+1<bnd.length;s++){const trs=r.trains.filter(t=>t.pair>=bnd[s]&&t.pair<bnd[s+1]);if(!trs.length)continue;
    RF.chunksNoRepeat(RF.stepsOf(trs.map(t=>({legs:t.legs,type:t.type})))).forEach(stp=>out.push(stp));}
  return out.map(stp=>{const legs=RF.mergeLegs(stp.map(x=>({li:x.li,a:x.a,b:x.b})));const f=RF.fareOf(legs);return {legs,f,face:RF.ticketFace(legs,f)};});
}
function feeTrains(r){return r.trains.map(t=>({legs:t.legs,type:t.kind==='ferry'?'none':(t.type==='mini'?'mini':t.type),seat:t.seat,shkKind:t.shkKind}));}
function calcFor(r){const dd=depDate();const tickets=ticketsOf(r);const fees=RF.feesOf(feeTrains(r),dd);
  const ad=Math.max(0,+st.adult||0),ch=Math.max(0,+st.child||0);const half=v=>Math.floor(v/2/10)*10;
  const fareA=tickets.reduce((a,x)=>a+x.f.fare,0),fareC=tickets.reduce((a,x)=>a+x.f.child,0);
  const feeA=fees.total,feeC=fees.items.reduce((a,x)=>a+(x.v?half(x.v):0),0);
  const fare=fareA*ad+fareC*ch,fee=feeA*ad+feeC*ch;
  return {dd,tickets,fees,fareA,fareC,feeA,feeC,fare,fee,total:fare+fee,ad,ch};}
function calcAll(){return R?calcFor(R):null;}
const SUB=t=>`<div style="font-size:10.5px;font-weight:800;margin-top:1px;color:var(--muted)">${t}</div>`;
window.updateCost=function(){
  const result=$('rsResult');
  if(lastDistanceKm==null||!R){result.classList.remove('show');$('rsPeek').classList.remove('show');$('rsDetails').style.display='none';return;}
  $('rsDetails').style.display='block';
  const c=calcAll();R.cost=c;const restSec=totalDwellSec();
  const calcKm=c.tickets.reduce((a,x)=>a+x.f.calc,0);
  $('rDist').innerHTML=lastDistanceKm.toFixed(1)+' km'+(Math.abs(calcKm-lastDistanceKm)>0.05?SUB('計算 '+calcKm.toFixed(1)+'km'):'');
  {const k=$('rTime').parentElement.querySelector('.k');if(k)k.firstChild.nodeValue=st.fareOnly?'乗換':'所要時間';}
  $('rTime').innerHTML=st.fareOnly?('乗換'+(R.trains.length-1)+'回'):fmtDuration(lastDurationSec+restSec)+SUB('乗換'+(R.trains.length-1)+'回');
  $('rGas').innerHTML=yen(c.fare)+(c.tickets.length>1?SUB(c.tickets.length+'枚'):'');
  $('rToll').innerHTML=yen(c.fee)+(c.fees.items.some(x=>x.est)?'<span class="mx-est">目安</span>':'');
  $('rTotal').textContent=yen(c.total);$('rGrand').textContent=yen(c.total);
  const gs=$('rGrandSub');if(gs)gs.textContent=(c.ad+c.ch>1)?('1人 '+yen(Math.ceil(c.total/(c.ad+c.ch)))):'';
  const peek=$('rsPeek');
  if(points.length>=2){const col=routeSheet.classList.contains('collapsed');peek.innerHTML=`<span class="pk-main">${lastDistanceKm.toFixed(0)}km・${st.fareOnly?'乗換'+(R.trains.length-1)+'回':fmtDuration(lastDurationSec+restSec)}<small>${col?'詳細':'地図'}</small></span><span class="pk-cost">${yen(c.total)}</span><span class="pk-x">${col?'▲':'▼'}</span>`;peek.classList.add('show');}
  $('rNote').textContent='';
  if(typeof updateTimeModeUI==='function')updateTimeModeUI();foSync();
  renderCond();renderRailPanel(c);
  renderItinerary();result.classList.add('show');persistState();
};

/* ---------- 条件（使用する列車・人数・区間ごとの方針） ---------- */
function foSync(){document.documentElement.classList.toggle('rail-fo',!!st.fareOnly);
  // 運賃のみ：出発日時の代わりに乗車日だけを入れる欄
  const dt=$('depTime');let fd=$('railFoDate');
  if(dt&&!fd){fd=document.createElement('input');fd.type='date';fd.id='railFoDate';fd.className=dt.className;fd.setAttribute('aria-label','乗車日');dt.parentNode.insertBefore(fd,dt.nextSibling);
    fd.addEventListener('change',()=>{if(!fd.value)return;const cur=dt.value||'';dt.value=fd.value+'T'+(cur.slice(11,16)||'10:00');if(typeof depTimeManual!=='undefined')depTimeManual=true;if(points.length>=2)window.computeRoute();});}
  if(fd&&dt){const b=baseDate();fd.value=b.getFullYear()+'-'+pad2(b.getMonth()+1)+'-'+pad2(b.getDate());}const l=$('depLab');if(l&&st.fareOnly)l.textContent='乗車日';else if(l&&typeof updateTimeModeUI==='function'&&l.textContent==='乗車日')updateTimeModeUI();}
foSync();
const KINDS=[['conv','在来線'],['ltd','特急'],['shk','新幹線'],['ferry','フェリー'],['bus','バス']];
function renderCond(){const box=$('railCond');if(!box||!G)return;
  let h=`<div class="mx-box"><div class="mx-row"><span class="mx-lab">表示</span><div class="mx-keys" id="mxMode"><button class="mx-k${st.fareOnly?'':' on'}" data-fo="0">乗換案内</button><button class="mx-k${st.fareOnly?' on':''}" data-fo="1">運賃のみ</button></div></div>
  <div class="mx-row"><span class="mx-lab">列車</span><div class="mx-keys" id="mxKinds">${KINDS.map(([k,l])=>`<button class="mx-k${k!=='bus'&&st.kinds[k]?' on':''}" data-k="${k}"${k==='bus'?' disabled title="JRバス・BRTは未対応"':''}>${l}</button>`).join('')}</div></div>
  <div class="mx-row"><span class="mx-lab">人数</span>大人<span class="mx-num"><button data-p="adult" data-d="-1">−</button><b>${st.adult}</b><button data-p="adult" data-d="1">＋</button></span>
  小児<span class="mx-num"><button data-p="child" data-d="-1">−</button><b>${st.child}</b><button data-p="child" data-d="1">＋</button></span></div>`;
  if(points.length>=2){h+='<div id="mxSegs">';
    for(let i=0;i+1<points.length;i++){const a=points[i],b=points[i+1];const pol=segPol(i);
      h+=`<div class="mx-seg"><span class="n">${pad2(i+1)}</span><span class="od">${esc(shortSt(a))} → ${esc(shortSt(b))}</span><div class="mx-keys sm">${POL.map(([v,l])=>`<button class="mx-k${pol===v?' on':''}" data-i="${i}" data-v="${v}">${l}</button>`).join('')}</div></div>`;}
    h+='</div>';}
  h+='</div>';box.innerHTML=h;
  box.querySelectorAll('#mxKinds .mx-k').forEach(b=>b.onclick=()=>{const k=b.dataset.k;if(k==='bus')return;st.kinds[k]=!st.kinds[k];
    if(!st.kinds.conv&&!st.kinds.ltd&&!st.kinds.shk)st.kinds.conv=true;saveSt();if(points.length>=2)window.computeRoute();else renderCond();});
  box.querySelectorAll('#mxMode .mx-k').forEach(b=>b.onclick=()=>{const v=b.dataset.fo==='1';if(st.fareOnly===v)return;st.fareOnly=v;saveSt();foSync();if(points.length>=2)window.computeRoute();else renderCond();});
  box.querySelectorAll('.mx-num button').forEach(b=>b.onclick=()=>{const p=b.dataset.p;st[p]=Math.max(p==='adult'?0:0,Math.min(99,(+st[p]||0)+(+b.dataset.d)));if(st.adult+st.child<1)st.adult=1;saveSt();if(R)window.updateCost();else renderCond();});
  box.querySelectorAll('#mxSegs .mx-k').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;if(!points[i])return;points[i].segPref=b.dataset.v||null;window.computeRoute();});}
function shortSt(p){return String(p.label||'').replace(/駅(（.*）)?$/,'').replace(/（.*）$/,'');}

/* ---------- 鉄道パネル ---------- */
const DOW='日月火水木金土';
const CAND_NAME={fast:'早さ優先',easy:'乗換少',cheap:'普通列車',ltd:'新幹線なし'};
const CODE_COL={};Object.keys(LINE_STYLE).forEach(k=>{const v=LINE_STYLE[k];if(v&&v.code&&!CODE_COL[v.code])CODE_COL[v.code]=v.c;});
function trainStyle(t){const base=lineStyle(t.kind==='shk'?t.legs[t.legs.length-1].li:t.legs[0].li);const c=t.svc&&t.svc.c;
  if(t.kind==='shk')return base;if(c&&CODE_COL[c])return {c:CODE_COL[c],code:c};return {c:base.c,code:c||base.code};}
function codeHtml(t){const s=trainStyle(t);return `<span class="mx-code${t.kind==='shk'?' shk':''}" style="--lc:${s.c}">${esc(s.code)}</span>`;}
function clockM(r,m){const d=new Date(r.mid.getTime()+m*60000);const day=Math.floor(m/1440);return (day>0?'<small class="nx">翌</small>':'')+clock(d);}
function candTimes(r){return {dep:new Date(r.mid.getTime()+r.depMin*60000),arr:new Date(r.mid.getTime()+r.arrMin*60000),tot:r.sec};}
function renderCands(){if(CANDS.length<2)return '';
  const fo=st.fareOnly;let h='<div class="mx-h">経路候補'+(fo?'':'<small>時刻は目安</small>')+'</div><div class="mx-cands">';
  CANDS.forEach((r,k)=>{const on=r===R;const p=r.cost.fareA+r.cost.feeA;
    const codes=[];r.trains.forEach(t=>{const c=codeHtml(t);if(codes[codes.length-1]!==c)codes.push(c);});
    h+=`<button class="mx-cand${on?' on':''}${fo?' fo':''}" data-k="${k}"><div class="bd">${!fo&&r.badge.f?'<i class="b-f">早</i>':''}${r.badge.e?'<i class="b-e">楽</i>':''}${r.badge.c?'<i class="b-c">安</i>':''}</div>
      ${fo?`<div class="tm">${r.km.toFixed(1)}km</div><div class="du">乗換${r.trains.length-1}</div>`:`<div class="tm">${clockM(r,r.depMin)}→${clockM(r,r.arrMin)}</div><div class="du">${fmtDuration(r.sec)}・乗換${r.trains.length-1}</div>`}<div class="ch">${codes.join('')}</div><div class="pr">${yen(p)}</div></button>`;});
  return h+'</div>';}
function rideLabel(t){return t.svc?t.svc.n:'';}
function gradeLabel(t){if(t.kind==='ferry')return '';const s=t.seat;
  if(t.kind==='shk')return s==='free'?'自由席':s==='green'?'グリーン車':'指定席';
  if(t.type==='ltd')return s==='free'?'自由席':s==='green'?'グリーン車':'指定席';
  return s==='green'?'グリーン車':s==='reserved'?'指定席':'';}
// 運賃のみ：駅と列車だけを並べる（時刻・待ち時間・所要時間は出さない）
function renderRouteFo(r){let h='<div class="mx-h">経路</div><div class="mx-tl fo">';
  r.trains.forEach((t,ti)=>{const s=trainStyle(t);
    h+=`<div class="nd"><i></i></div><div class="sn">${esc(G.s[t.from][0])}</div>`;
    const nst=t.stops.length-1;const opts=trainOptions(t);
    h+=`<div class="bar${t.kind==='ferry'?' ferry':''}" style="--lc:${s.c}"><span></span></div><div class="rd"><div class="ln">${codeHtml(t)}${esc(t.svc.n)}<span class="gr">${esc(gradeLabel(t))}</span></div>
      <details class="mx-stops"><summary>${nst}駅 ${t.km.toFixed(1)}km</summary><div>${t.stops.map(x=>`<span>${esc(G.s[x][0])}</span>`).join('')}</div></details>${opts.length>1?`<div class="mx-keys sm" data-ti="${ti}">${opts.map(([v,l])=>`<button class="mx-k${v===trainVal(t)?' on':''}" data-v="${v}">${l}</button>`).join('')}</div>`:''}</div>`;
    if(ti===r.trains.length-1)h+=`<div class="nd"><i></i></div><div class="sn">${esc(G.s[t.to][0])}</div>`;});
  return h+'</div>';}
function renderRoute(r){if(st.fareOnly)return renderRouteFo(r);let h='<div class="mx-h">経路</div><div class="mx-tl">';
  r.trains.forEach((t,ti)=>{const s=trainStyle(t);
    if(ti===0)h+=`<div class="t">${clockM(r,t.dep)}<small>発</small></div><div class="nd"><i></i></div><div class="sn">${esc(G.s[t.from][0])}</div>`;
    else{const prev=r.trains[ti-1];const w=t.dep-prev.arr;const stay=t.pair!==prev.pair?dwellSec(t.pair)/60:0;
      h+=`<div class="t">${clockM(r,prev.arr)}<small>着</small>${clockM(r,t.dep)}<small>発</small></div><div class="nd"><i></i></div><div class="sn">${esc(G.s[t.from][0])}<small>${stay?'滞在 '+Math.round(stay)+'分':''}${w-stay>0?(stay?'・':'')+'待ち '+Math.round(w-stay)+'分':''}</small></div>`;}
    const nst=t.stops.length-1;const opts=trainOptions(t);
    const stopsHtml=t.stops.map((x,k)=>`<span><b>${clockM(r,t.stopOff[k])}</b>${esc(G.s[x][0])}</span>`).join('');
    h+=`<div></div><div class="bar${t.kind==='ferry'?' ferry':''}" style="--lc:${s.c}"><span></span></div><div class="rd"><div class="ln">${codeHtml(t)}${esc(t.svc.n)}<span class="gr">${esc(gradeLabel(t))}</span></div>
      <details class="mx-stops"><summary>${nst}駅 ${t.km.toFixed(1)}km ${fmtDuration(t.sec)}</summary><div>${stopsHtml}</div></details>${opts.length>1?`<div class="mx-keys sm" data-ti="${ti}">${opts.map(([v,l])=>`<button class="mx-k${v===trainVal(t)?' on':''}" data-v="${v}">${l}</button>`).join('')}</div>`:''}</div>`;
    if(ti===r.trains.length-1)h+=`<div class="t">${clockM(r,t.arr)}<small>着</small></div><div class="nd"><i></i></div><div class="sn">${esc(G.s[t.to][0])}</div>`;});
  return h+'</div>';}
function renderRailPanel(c){const box=$('railPanel');if(!box||!R)return;const dd=c.dd;
  let h=renderCands()+renderRoute(R);
  // 券面
  h+=`<div class="mx-h">券面<small>見本</small></div><div class="mx-tickets">`;
  c.tickets.forEach((tk,i)=>{h+=ticketHtml(tk,i,c.tickets.length,dd,false);});
  R.trains.forEach(t=>{if(t.kind==='ferry'||(t.type==='local'&&t.seat==='free'))return;const one=RF.feesOf([feeTrains({trains:[t]})[0]],dd);if(one.total)h+=feeTicketHtml(t,{v:one.total,k:(one.items[0]||{}).k||''},dd);});
  h+='</div>';
  // 内訳
  h+=`<div class="mx-h">運賃・料金<small>${dd.getMonth()+1}/${dd.getDate()}（${DOW[dd.getDay()]}）${esc(c.fees.season.k)}</small></div><table class="mx-tbl">`;
  c.tickets.forEach((tk,i)=>{const f=tk.f;h+=`<tr><td><b>${f.ferry?'乗船券':'乗車券'}</b> ${esc(zoneName(tk.face.from))}→${esc(zoneName(tk.face.to))}<small>${f.eig.toFixed(1)}km${Math.abs(f.calc-f.eig)>0.05?'（計算 '+f.calc.toFixed(1)+'km）':''}・${f.validDays<=1?'当日':f.validDays+'日間'}${f.ferry?'':'・'+f.breakdown.map(x=>esc(x.k)+' '+yen(x.v)).join('／')}</small></td><td class="v">${yen(f.fare)}</td></tr>`;});
  c.fees.items.forEach(x=>{h+=`<tr><td>${esc(x.k)}${x.est?'<span class="mx-est">目安</span>':''}</td><td class="v">${x.v==null?'—':yen(x.v)}</td></tr>`;});
  h+=`<tr class="sum"><td>大人1人</td><td class="v">${yen(c.fareA+c.feeA)}</td></tr>`;
  if(c.ch)h+=`<tr class="sum"><td>小児1人</td><td class="v">${yen(c.fareC+c.feeC)}</td></tr>`;
  if(c.ad+c.ch>1)h+=`<tr class="sum"><td>計（大人${c.ad}${c.ch?'・小児'+c.ch:''}）</td><td class="v">${yen(c.total)}</td></tr>`;
  h+='</table>';
  h+=`<div class="mx-h">割引・フリーきっぷ<small>大人1人</small></div><div id="rpPasses"></div>`;
  box.innerHTML=h;
  box.querySelectorAll('.mx-cand').forEach(b=>b.onclick=()=>{const r=CANDS[+b.dataset.k];if(!r)return;st.cand=r.alias[0];saveSt();window.computeRoute();});
  box.querySelectorAll('.mx-tl .mx-keys').forEach(g=>g.querySelectorAll('.mx-k').forEach(b=>b.onclick=()=>{const t=R.trains[+g.dataset.ti];const [a,s]=b.dataset.v.split('|');
    st.ov[t.key]=b.dataset.v;
    saveSt();window.computeRoute();}));
  renderPasses(dd);
}
function zoneName(n){return n==='山手線内'?'東京山手線内':n;}
function ticketHtml(tk,idx,n,dd,child){const f=tk.f,face=tk.face;const d=dd;
  const m=d.getMonth()+1,day=d.getDate();const sp=x=>String(x).padStart(2,' ');
  const valid=face.validDays<=1?`${sp(m)}月${sp(day)}日　当日限り有効`:`${sp(m)}月${sp(day)}日から${face.validDays}日間有効`;
  const via=f.ferry?'JR宮島フェリー':'経由：'+face.via.join('・');
  const fromN=zoneName(face.from),toN=zoneName(face.to);
  const kyu=f.cos&&f.cos.length===1&&f.cos[0]==='K';
  const ds=d.getFullYear()+'.'+sp(m).replace(' ','-')+'.'+sp(day).replace(' ','-');
  const price=child?f.child:f.fare;
  return `<div class="marsu${kyu?' kyushu':''}" aria-label="乗車券の見本">
  <div class="m-ttl">${f.ferry?'乗船券':'乗車券'}</div>${child?'<div class="m-child">小</div>':''}
  <div class="m-od"><span class="a">${esc(fromN)}</span><span class="ar">→</span><span class="a">${esc(toN)}</span></div>
  <div class="m-via">${esc(via)}</div>
  <div class="m-val">${esc(valid)}</div><div class="m-price">￥${price.toLocaleString()}</div>
  <div class="m-gezen">${esc(face.gezen||'')}</div>
  <div class="m-extra">${n>1?('（'+(idx+1)+'／'+n+'）'):''}</div>
  <div class="m-foot"><span>${ds}　たびマップ駅ＭＶ０（０－ミ）</span><span>00000-00</span></div>
  <div class="m-mihon"><span>見本</span><span>切符</span></div></div>`;}
function hmM(m){m=((m%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,' ')+':'+String(m%60).padStart(2,'0');}
function feeTicketHtml(t,item,dd){const m=dd.getMonth()+1,day=dd.getDate();const a=G.s[firstSt(t)][0],b=G.s[lastSt(t)][0];
  const ttl=t.type==='shk'||t.type==='mini'?'新幹線特急券':(t.type==='ltd'?(t.seat==='green'?'特急券・グリーン券':'特急券'):(t.seat==='green'?'グリーン券':'指定席券'));
  const seat=t.seat==='free'?'自由席':(t.seat==='green'?'グリーン車':'普通車指定席');
  return `<div class="marsu${t.legs.every(l=>G.l[l.li][1]==='K')?' kyushu':''}" aria-label="料金券の見本">
  <div class="m-ttl sm">${esc(ttl)}</div>
  <div class="m-od"><span class="a">${esc(a)}</span><span class="ar">→</span><span class="a">${esc(b)}</span></div>
  <div class="m-via">（${esc(rideLabel(t))}）　${esc(seat)}</div>
  <div class="m-val">${m}月${day}日${st.fareOnly?'':`（${esc(hmM(t.dep))}発）（${esc(hmM(t.arr))}着）`}</div><div class="m-price">￥${(item&&item.v||0).toLocaleString()}</div>
  <div class="m-gezen">${item&&/期/.test(item.k)?esc((item.k.match(/（([^（）]*期)）/)||[])[1]||''):''}</div>
  <div class="m-foot"><span>${dd.getFullYear()}.${String(m).padStart(2,'-')}.${String(day).padStart(2,'-')}　たびマップ駅ＭＶ０</span><span>00000-00</span></div>
  <div class="m-mihon"><span>見本</span><span>切符</span></div></div>`;}

/* ---------- 列車ごとに選べる席（系統データの座席 g） ---------- */
function trainOptions(t){if(t.kind==='ferry')return [];const g=svcG(t.svc);const o=[];
  if(t.kind==='shk'){const f=t.shkKind||'h';if(g.includes('R'))o.push([f+'|reserved','指定']);if(g.includes('F'))o.push([f+'|free','自由']);if(g.includes('G'))o.push([f+'|green','グリーン']);return o;}
  if(t.svc.k==='X'){if(g.includes('R'))o.push(['ltd|reserved','指定']);if(g.includes('F'))o.push(['ltd|free','自由']);if(g.includes('G'))o.push(['ltd|green','グリーン']);return o;}
  o.push(['local|free','普通車']);if(g.includes('G'))o.push(['local|green','グリーン']);if(g.includes('R'))o.push(['local|reserved','指定席']);return o;}
function trainVal(t){return t.kind==='shk'?((t.shkKind||'h')+'|'+t.seat):(t.type+'|'+t.seat);}

/* ---------- 割引・フリーきっぷ ---------- */
let passExpand=false;
function renderPasses(dd){const el=$('rpPasses');if(!el)return;const tr=feeTrains(R);const c=calcAll();const bopt={base:{fare:c.fareA,fees:c.feeA,total:c.fareA+c.feeA}};
  let res;try{res=RF.passesFor(tr,dd,bopt);}catch(e){console.warn(e);el.innerHTML='';return;}
  const base=res.base.total;let h=`<div class="mx-pass"><span class="pn">通常</span><span class="pv">${yen(base)}</span></div>`;
  const y=RF.yutaiSim(tr,dd,bopt);
  if(y&&y.usable)h+=`<div class="mx-pass${y.saving>0?' best':''}"><span class="pn">JR東日本 株主優待（4割引）</span><span class="pv${y.saving>0?' gain':''}">${yen(y.total)}${y.saving>0?' −'+yen(y.saving):''}</span><div class="pd">${y.items.map(i=>esc(i.k)+' '+yen(i.v)).join('／')}</div></div>`;
  const ok=res.list.filter(r=>r.dateOk&&r.total<base*1.5);   // 通常の1.5倍以上かかるきっぷは候補にしない
  const gainN=Math.max(2,ok.filter(r=>r.saving>0).length);const show=passExpand?ok:ok.slice(0,gainN);
  show.forEach((r,i)=>{const ps=r.ps;const gain=r.saving>0;
    h+=`<div class="mx-pass${gain&&i===0?' best':''}"><span class="pn">${esc(ps.name)}${ps.approx?'<span class="mx-est">範囲目安</span>':''}</span><span class="pv${gain?' gain':''}">${yen(r.total)} ${gain?'−'+yen(r.saving):'+'+yen(-r.saving)}</span>
    <div class="pd">${yen(ps.price)}・${esc(ps.days)}・${esc(ps.when)}　フリー ${r.coveredKm.toFixed(1)}/${r.totalKm.toFixed(1)}km${r.tickets.length?'　区間外 '+r.tickets.map(t=>esc(t.k.replace(/^乗車券 /,''))+' '+yen(t.v)).join('、'):''}</div></div>`;});
  if(ok.length>gainN)h+=`<button class="mx-k mx-more" id="rpMore">${passExpand?'閉じる':'ほか'+(ok.length-gainN)+'件'}</button>`;
  el.innerHTML=h;const mb=$('rpMore');if(mb)mb.onclick=()=>{passExpand=!passExpand;renderPasses(dd);};}

/* ---------- 行程表の予算欄 ---------- */
window.railBudgetHtml=function(bc,yenF,splitN){if(!R)return '';const c=calcAll();const n=Math.max(1,c.ad+c.ch);
  return '<div class="bg-h">BUDGET</div><div class="bgrid">'
    +bc('キロ程','<span class="bv km">'+lastDistanceKm.toFixed(1)+' km</span>','営業キロ')
    +bc('乗車券代','<span class="bv cst">'+yenF(c.fare)+'</span>',c.tickets.length+'枚・大人'+c.ad+(c.ch?'・小児'+c.ch:''))
    +bc('特急券等','<span class="bv cst">'+yenF(c.fee)+'</span>','特急・指定席・グリーン券')
    +bc('その他','<span class="bv ce cst" contenteditable="true"></span>','')
    +'</div><div class="btot"><span class="k">予算総額</span><span class="sum" id="budgetTotal">'+yenF(c.total)+'</span></div>'
    +'<div class="bper"><span class="k">1人当たり（'+n+'人）</span><span class="sum" id="budgetPer">'+yenF(Math.ceil(c.total/n))+'/人</span></div>';};

window.navHandoff=function(){if(points.length<2)return;const a=points[0],b=points[points.length-1];
  const u='https://www.google.com/maps/dir/?api=1&origin='+a.lat+','+a.lng+'&destination='+b.lat+','+b.lng+'&travelmode=transit';window.open(u,'_blank','noopener');};

const origSelectTab=window.selectTab;window.selectTab=function(k){const r=origSelectTab.apply(this,arguments);railClickSync();return r;};
const origSetPlain=window.setPlain;if(origSetPlain)window.setPlain=function(){const r=origSetPlain.apply(this,arguments);railClickSync();return r;};
const origRenderPoints=window.renderPoints;window.renderPoints=function(){const r=origRenderPoints.apply(this,arguments);try{renderCond();}catch(e){}return r;};

/* ---------- 路線図（rail-schem.js）から使う ---------- */
window.__rail={get G(){return G;},RF,lineStyle,stDisplay,stationLines,lisOf,CO_NAME,PREF_NAMES,KIND_NAME,esc,lineInfoHtml,
  get R(){return R;},firstSt,lastSt,hlClear:railHlClear,
  addStation(i,role){const s=G.s[i];if(role==='from'&&points.length){points.unshift({lat:s[1],lng:s[2],label:stDisplay(i),stay:0});renderPoints();window.computeRoute();return;}
    if(typeof selectTab==='function'&&activeTab!=='route')selectTab('route');window.addPoint(s[1],s[2],stDisplay(i));}};

let booted=false;
window.railBoot=function(){if(!G||booted)return;if(typeof map==='undefined'||!map){setTimeout(()=>window.railBoot(),200);return;}booted=true;linesDraw();stationsSync();prefInit();renderCond();
  map.addListener('zoom_changed',()=>linesRestyle());
  let tmr=null;map.addListener('idle',()=>{clearTimeout(tmr);tmr=setTimeout(stationsSync,120);});
  const b=$('tmRailLines');if(b)b.classList.toggle('on',st.lines!==false);
  window.__railBooted=true;if(window.railSchem)window.railSchem.boot();};   // 路線図の読み込みが後になったときは rail-schem.js 側で起動する
})();
