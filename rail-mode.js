/* たびマップ 鉄道マップ（index-google.html?m=rail）
   本体（index-google.html）のあとに読み込み、ルート計算・費用表示・検索・都道府県タップを鉄道用に差し替える。
   運賃・料金の計算は rail-fare.js（window.RailFare）。所要時間は営業キロからの目安で、時刻表ではない。 */
(function(){
'use strict';
if(typeof RAIL==='undefined'||!RAIL||!window.RailFare)return;
const RF=window.RailFare;
let G=null;
const CO_COL={H:'#2fa84f',E:'#1e8a3c',C:'#f2711c',W:'#1f6fc4',S:'#12a3c9',K:'#e0242f'};
const CO_NAME={H:'JR北海道',E:'JR東日本',C:'JR東海',W:'JR西日本',S:'JR四国',K:'JR九州'};
const KIND_NAME=['幹線','地方交通線','新幹線'];
const PREF_NAMES=['','北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const yen=v=>'¥'+Math.round(v).toLocaleString();
const $=id=>document.getElementById(id);

/* ---------- 設定（大人・こどもの人数、列車の選び方） ---------- */
const ST_KEY='tabi_rail';
let st={adult:1,child:0,seat:'reserved',ov:{},lines:true};
try{Object.assign(st,JSON.parse(localStorage.getItem(ST_KEY)||'{}'));}catch(e){}
function saveSt(){try{localStorage.setItem(ST_KEY,JSON.stringify(st));}catch(e){}}

/* ---------- データ読み込み ---------- */
window.railReady=Promise.all([
  fetch('rail/rail-graph.json?v=1').then(r=>{if(!r.ok)throw new Error('rail-graph '+r.status);return r.json();}),
  fetch('rail/rail-fare-data.json?v=1').then(r=>{if(!r.ok)throw new Error('rail-fare-data '+r.status);return r.json();})
]).then(([g,t])=>{RF.init(g,t);G=g;}).catch(e=>{console.warn(e);showStatus('鉄道データの読み込みに失敗しました',false);});

/* ---------- 画面の文言・部品 ---------- */
const css=document.createElement('style');css.textContent=`
#railPanel{margin-top:10px;}
#railPanel .rp-sec{border-top:1px solid var(--line);padding-top:10px;margin-top:10px;}
#railPanel .rp-h{font-size:12px;font-weight:800;color:var(--muted);margin:0 0 6px;display:flex;align-items:center;gap:6px;}
#railPanel .rp-h small{font-weight:700;}
.rp-people{display:flex;gap:8px;flex-wrap:wrap;}
.rp-people label{flex:1;min-width:120px;font-size:12px;font-weight:700;color:var(--muted);display:flex;flex-direction:column;gap:3px;}
.rp-people input{min-height:34px;border:1px solid var(--line);border-radius:9px;padding:0 8px;background:var(--surface);color:var(--fg);font-size:14px;}
.rp-train{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-items:center;padding:7px 0;border-bottom:1px dashed var(--line);}
.rp-train:last-child{border-bottom:none;}
.rp-train .tl{font-size:12.5px;font-weight:800;line-height:1.35;}
.rp-train .tl small{display:block;font-weight:700;color:var(--muted);font-size:11px;}
.rp-train select{min-height:32px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--fg);font-size:12px;font-weight:700;max-width:170px;}
.rp-line-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px;vertical-align:0;}
.rp-tbl{width:100%;border-collapse:collapse;font-size:12px;}
.rp-tbl td{padding:4px 2px;border-bottom:1px solid var(--line);vertical-align:top;}
.rp-tbl td.v{text-align:right;font-weight:800;white-space:nowrap;}
.rp-tbl tr.sum td{border-bottom:none;font-weight:900;font-size:13px;}
.rp-note{font-size:11px;color:var(--muted);line-height:1.5;margin-top:6px;}
.rp-est{display:inline-block;font-size:10px;font-weight:800;color:#b35c00;background:#fff1dc;border-radius:5px;padding:0 5px;margin-left:4px;}
html[data-theme="dark"] .rp-est{background:#4a3410;color:#ffc46b;}
.rp-pass{border:1px solid var(--line);border-radius:11px;padding:8px 10px;margin:6px 0;background:var(--surface);}
.rp-pass.best{border-color:#2f9e44;box-shadow:0 0 0 1px #2f9e44 inset;}
.rp-pass .pn{font-weight:900;font-size:12.5px;display:flex;justify-content:space-between;gap:8px;}
.rp-pass .pn .gain{color:#2f9e44;white-space:nowrap;}
.rp-pass .pn .loss{color:var(--muted);white-space:nowrap;}
.rp-pass .pd{font-size:11px;color:var(--muted);line-height:1.45;margin-top:3px;}
.rp-pass .pd b{color:var(--fg);}
.rp-more{width:100%;min-height:32px;border:1px solid var(--line);border-radius:9px;background:var(--surface);color:var(--fg);font-weight:800;font-size:12px;cursor:pointer;margin-top:4px;}
.rp-tickets{display:flex;flex-direction:column;gap:10px;align-items:flex-start;overflow-x:auto;padding-bottom:4px;}
/* マルス券（85×57.5mm）のイメージ。地紋は「JR」の淡い繰り返し模様 */
.marsu{flex:none;width:320px;height:216px;position:relative;border-radius:4px;color:#1b1b1b;overflow:hidden;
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
.marsu .m-mihon{position:absolute;right:58px;top:60px;transform:rotate(-16deg);border:3px solid #d42a2a;color:#d42a2a;font-weight:900;font-size:30px;
  padding:0 10px;border-radius:6px;opacity:.82;letter-spacing:.2em;font-family:"Hiragino Mincho ProN","Yu Mincho",serif;background:rgba(255,255,255,.25);}
.rp-qr{font-size:10.5px;color:var(--muted);line-height:1.5;}
#railHl{position:fixed;left:50%;transform:translateX(-50%);top:calc(118px + env(safe-area-inset-top));z-index:30;display:none;align-items:center;gap:8px;
  background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:999px;padding:5px 6px 5px 12px;font-size:12.5px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.18);max-width:92vw;}
#railHl.show{display:flex;}
#railHl button{border:none;background:var(--accent-weak);color:var(--accent);font-weight:900;border-radius:999px;min-height:28px;padding:0 10px;cursor:pointer;}
#railPref{position:fixed;right:12px;top:calc(160px + env(safe-area-inset-top));z-index:29;width:min(330px,calc(100vw - 24px));max-height:min(62vh,560px);display:none;flex-direction:column;
  background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:14px;box-shadow:0 8px 26px rgba(0,0,0,.22);overflow:hidden;}
#railPref.show{display:flex;}
#railPref .rpf-h{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--line);font-weight:900;}
#railPref .rpf-h button{border:none;background:none;color:var(--muted);font-size:16px;cursor:pointer;min-width:32px;min-height:32px;}
#railPref .rpf-b{overflow:auto;padding:6px 8px 10px;}
#railPref .rpf-row{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:none;background:none;color:var(--fg);padding:8px 6px;border-radius:9px;cursor:pointer;font-size:13px;font-weight:800;}
#railPref .rpf-row:hover{background:var(--accent-weak);}
#railPref .rpf-row small{margin-left:auto;color:var(--muted);font-weight:700;white-space:nowrap;}
.rl-pop{max-width:300px;}
.rl-pop .rl-sts{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0;max-height:180px;overflow:auto;}
.rl-pop .rl-sts span{font-size:11px;background:var(--accent-weak);border-radius:6px;padding:1px 5px;}
.rl-pop .rl-sts span small{color:var(--muted);margin-left:2px;}
`;document.head.appendChild(css);

// 機能メニュー：道路交通・天気・ドライブの演出の見出しを隠す
document.querySelectorAll('#toolMenu .tm-sec').forEach(el=>{if(/道路交通|天気|ドライブの演出/.test(el.textContent))el.classList.add('rail-hide');});
// 費用カードの見出し
(function relabel(){
  const lab=(id,t)=>{const v=$(id);if(!v)return;const k=v.parentElement&&v.parentElement.querySelector('.k');if(k)k.firstChild.nodeValue=t;};
  lab('rDist','キロ程（営業キロ）');lab('rTime','所要時間（目安）');lab('rToll','特急券等');lab('rTotal','運賃・料金計');
  const gl=$('rGasLabel');if(gl)gl.textContent='乗車券代';
  const ts=$('topSearch');if(ts)ts.placeholder='駅名・路線名・場所を検索';
  const hint=document.querySelector('#routeSheet .rs-hint');if(hint)hint.textContent='駅を検索・駅をタップ・地図をダブルタップ（最寄り駅）で追加';
  const gi0=$('geoInput');if(gi0)gi0.placeholder='駅名で検索して追加（バス停・港・空港も可）';
  const hd=document.querySelector('#routeSheet .rs-head b');if(hd)hd.textContent='ルート・運賃';
  const ul=$('useLoc');if(ul)ul.textContent='最寄り駅を追加';
  const res=$('rsResult');if(res&&!$('railPanel')){const d=document.createElement('div');d.id='railPanel';res.parentNode.insertBefore(d,res.nextSibling);}
  if(!$('railHl')){const h=document.createElement('div');h.id='railHl';document.body.appendChild(h);}
  if(!$('railPref')){const p=document.createElement('div');p.id='railPref';p.innerHTML='<div class="rpf-h"><span id="railPrefT"></span><button id="railPrefX" title="閉じる">✕</button></div><div class="rpf-b" id="railPrefB"></div>';document.body.appendChild(p);
    $('railPrefX').onclick=()=>{p.classList.remove('show');railHlClear();};}
  // 機能メニューに「JR線の表示」を追加
  const tm=$('toolMenu');if(tm&&!$('tmRailLines')){const b=document.createElement('button');b.className='tm-item';b.id='tmRailLines';
    b.innerHTML='<span class="tm-ic"><svg class="svgi" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 19l-2 2.5M15 19l2 2.5M9.5 13.2h.01M14.5 13.2h.01"/></svg></span><span class="tm-lab">JR線の表示<small>全国のJR線（会社別の色・新幹線は太線）と駅</small></span><span class="tm-sw"></span>';
    const sec=tm.querySelector('.tm-sec');if(sec)sec.parentNode.insertBefore(b,sec.nextSibling);else tm.appendChild(b);
    b.onclick=()=>{st.lines=!st.lines;saveSt();linesShow(st.lines);b.classList.toggle('on',st.lines);};b.classList.toggle('on',st.lines!==false);}
})();

/* ---------- 地図：JR線・駅 ---------- */
let linePolys=[],stMarkers=new Map(),hlPolys=[],hlActive=null;
function lineWeight(li,z){const k=G.l[li][2];const base=k===2?4.2:(k===0?2.6:1.9);return base*(z>=12?1.5:z>=9?1.2:z<=6?0.8:1);}
function linesDraw(){if(!G||!map)return;linePolys.forEach(p=>p.setMap(null));linePolys=[];const z=map.getZoom()||5;
  G.l.forEach((l,li)=>{const path=l[3].map(i=>({lat:G.s[i][1],lng:G.s[i][2]}));
    const p=new google.maps.Polyline({path,strokeColor:CO_COL[l[1]]||'#555',strokeOpacity:l[2]===1?0.75:0.92,strokeWeight:lineWeight(li,z),zIndex:l[2]===2?6:5,clickable:true,map:st.lines!==false?map:null});
    p._li=li;p.addListener('click',e=>lineInfo(l[0],e.latLng));linePolys.push(p);});
  railClickSync();}
function linesShow(on){linePolys.forEach(p=>p.setMap(on?map:null));if(!on){stMarkers.forEach(m=>m.setMap(null));stMarkers.clear();}else stationsSync();}
function linesRestyle(){const z=map.getZoom()||5;linePolys.forEach(p=>{const dim=hlActive&&!hlActive.has(p._li);p.setOptions({strokeWeight:lineWeight(p._li,z)*(hlActive&&!dim?1.9:1),strokeOpacity:dim?0.16:(G.l[p._li][2]===1?0.75:0.92),zIndex:hlActive&&!dim?9:(G.l[p._li][2]===2?6:5)});});}
function stIcon(sz,col){return {path:google.maps.SymbolPath.CIRCLE,scale:sz,fillColor:'#ffffff',fillOpacity:1,strokeColor:col||'#333',strokeWeight:1.6};}
function stationsSync(){if(!G||!map||st.lines===false)return;const z=map.getZoom()||5,b=map.getBounds();
  if(z<11||!b){stMarkers.forEach(m=>m.setMap(null));stMarkers.clear();return;}
  const want=new Set();let n=0;
  for(let i=0;i<G.s.length&&n<700;i++){const s=G.s[i];if(!b.contains({lat:s[1],lng:s[2]}))continue;want.add(i);n++;}
  stMarkers.forEach((m,i)=>{if(!want.has(i)){m.setMap(null);stMarkers.delete(i);}});
  want.forEach(i=>{if(stMarkers.has(i))return;const s=G.s[i];const co=stationCos(i)[0]||'E';
    const m=new google.maps.Marker({position:{lat:s[1],lng:s[2]},map,icon:stIcon(z>=13?5:3.6,CO_COL[co]),zIndex:20,title:s[0]+'駅'});
    m.addListener('click',()=>stationInfo(i,m));stMarkers.set(i,m);});}
function stationLines(i){const out=[];G.l.forEach((l,li)=>{if(l[3].includes(i)&&!out.some(x=>x.n===l[0]))out.push({n:l[0],co:l[1],k:l[2],li});});return out;}
function stationCos(i){return [...new Set(stationLines(i).map(x=>x.co))];}
function stDisplay(i){const s=G.s[i];return s[0]+'駅'+(s[3]?'（'+s[3]+'）':'');}
function stationInfo(i,m){const s=G.s[i];const ls=stationLines(i);
  const html=`<div class="popup rl-pop"><h3>${esc(stDisplay(i))}</h3><div class="meta">${esc(PREF_NAMES[s[4]]||'')}・${[...new Set(ls.map(x=>CO_NAME[x.co]))].join('・')}</div>
  <div class="rl-sts">${ls.map(x=>`<span style="cursor:pointer" onclick="window.railLine('${esc(x.n)}')"><i class="rp-line-dot" style="background:${CO_COL[x.co]}"></i>${esc(x.n)}</span>`).join('')}</div>
  ${routeActionsHtml(s[1],s[2],s[0]+'駅')}</div>`;
  openInfo(m,html);}
window.railLine=function(name){const lis=G.l.map((l,i)=>l[0]===name?i:-1).filter(i=>i>=0);if(!lis.length)return;railHl(lis,name);fitLis(lis);
  const l=G.l[lis[0]];const mid=l[3][Math.floor(l[3].length/2)];lineInfo(name,new google.maps.LatLng(G.s[mid][1],G.s[mid][2]));};
function fitLis(lis){const b=new google.maps.LatLngBounds();lis.forEach(li=>G.l[li][3].forEach(i=>b.extend({lat:G.s[i][1],lng:G.s[i][2]})));if(!b.isEmpty())map.fitBounds(b,70);}
function lineInfo(name,latLng){const lis=G.l.map((l,i)=>l[0]===name?i:-1).filter(i=>i>=0);if(!lis.length)return;
  const secs=lis.map(li=>{const l=G.l[li];const km=(l[4][l[4].length-1]-l[4][0])/10;return {li,l,km};});
  const tot=secs.reduce((a,x)=>a+x.km,0);const cos=[...new Set(secs.map(x=>x.l[1]))];
  let body='';secs.forEach(x=>{const l=x.l;body+=`<div class="meta" style="margin-top:6px;"><b>${esc(G.s[l[3][0]][0])}〜${esc(G.s[l[3][l[3].length-1]][0])}</b>　${x.km.toFixed(1)}km・${KIND_NAME[l[2]]}・${CO_NAME[l[1]]}</div>
    <div class="rl-sts">${l[3].map((i,k)=>`<span>${esc(G.s[i][0])}<small>${(l[4][k]/10).toFixed(1)}</small></span>`).join('')}</div>`;});
  const html=`<div class="popup rl-pop"><h3><i class="rp-line-dot" style="background:${CO_COL[cos[0]]}"></i>${esc(name)}</h3><div class="meta">${cos.map(c=>CO_NAME[c]).join('・')}・営業キロ計 ${tot.toFixed(1)}km</div>${body}
  <div class="links"><button onclick="window.railLineHl('${esc(name)}')">この路線を強調</button></div><div class="rp-note">駅名の右の数字は区間の起点からの営業キロ。停車駅は普通列車の停車駅（主要駅のみの区間あり）。</div></div>`;
  infoWindow.setContent(html);infoWindow.setPosition(latLng);infoWindow.open(map);curInfoMarker=null;}
window.railLineHl=function(name){const lis=G.l.map((l,i)=>l[0]===name?i:-1).filter(i=>i>=0);railHl(lis,name);fitLis(lis);closeInfo();};
function railHl(lis,label){hlActive=new Set(lis);linesRestyle();const h=$('railHl');h.innerHTML=`<span>強調中：${esc(label)}</span><button type="button">解除</button>`;h.classList.add('show');h.querySelector('button').onclick=()=>{railHlClear();const p=$('railPref');if(p)p.classList.remove('show');};}
function railHlClear(){hlActive=null;linesRestyle();const h=$('railHl');if(h)h.classList.remove('show');}

/* ---------- 都道府県タップ → その都道府県の路線図 ---------- */
let prefData=null;
function topoToGeo(topo,objName){const tr=topo.transform;const arcs=topo.arcs.map(a=>{let x=0,y=0;return a.map(p=>{if(tr){x+=p[0];y+=p[1];return [x*tr.scale[0]+tr.translate[0],y*tr.scale[1]+tr.translate[1]];}return p;});});
  const ring=ix=>{let out=[];ix.forEach(i=>{const a=i>=0?arcs[i]:arcs[~i].slice().reverse();out=out.length?out.concat(a.slice(1)):out.concat(a);});return out;};
  const feats=topo.objects[objName].geometries.map(g=>{let coords;if(g.type==='Polygon')coords=[g.arcs.map(ring)];else coords=g.arcs.map(p=>p.map(ring));
    return {type:'Feature',properties:g.properties||{},geometry:{type:'MultiPolygon',coordinates:coords}};});
  return {type:'FeatureCollection',features:feats};}
function prefInit(){fetch('https://raw.githubusercontent.com/dataofjapan/land/master/japan.topojson').then(r=>r.json()).then(t=>{
  const name=Object.keys(t.objects)[0];prefData=new google.maps.Data({map});prefData.addGeoJson(topoToGeo(t,name));
  prefData.setStyle({fillOpacity:0,strokeWeight:0,clickable:true,zIndex:1});
  prefData.addListener('click',ev=>{const id=+ev.feature.getProperty('id');prefShow(id,ev.latLng);});
  prefData.addListener('dblclick',ev=>{if(activeTab==='route')addPointMap(ev.latLng.lat(),ev.latLng.lng());});
  railClickSync();}).catch(e=>console.warn('pref',e));}
function railClickSync(){const off=(typeof activeTab!=='undefined')&&(activeTab==='route'||activeTab==='iso');
  if(prefData)prefData.setStyle({fillOpacity:0,strokeWeight:0,clickable:!off,zIndex:1});
  linePolys.forEach(p=>p.setOptions({clickable:!off}));}
function prefShow(id,latLng){if(!G)return;const lis=new Set();const per={};
  G.l.forEach((l,li)=>{let km=0,n=0;for(let k=0;k+1<l[3].length;k++){const a=l[3][k],b=l[3][k+1];if(G.s[a][4]===id&&G.s[b][4]===id){km+=(l[4][k+1]-l[4][k])/10;n++;}}
    if(n){lis.add(li);const o=per[l[0]]||(per[l[0]]={n:l[0],co:l[1],k:l[2],km:0});o.km+=km;}});
  // 県内に駅が1つだけの路線（県境をまたぐ）も含める
  G.l.forEach((l,li)=>{if(!lis.has(li)&&l[3].some(i=>G.s[i][4]===id)){lis.add(li);if(!per[l[0]])per[l[0]]={n:l[0],co:l[1],k:l[2],km:0};}});
  const rows=Object.values(per).sort((a,b)=>(a.k===2?-1:0)-(b.k===2?-1:0)||b.km-a.km);
  railHl([...lis],PREF_NAMES[id]+'のJR線');
  const p=$('railPref');$('railPrefT').textContent=PREF_NAMES[id]+'のJR線（'+rows.length+'路線）';
  $('railPrefB').innerHTML=rows.map(r=>`<button class="rpf-row" data-n="${esc(r.n)}"><i class="rp-line-dot" style="background:${CO_COL[r.co]}"></i>${esc(r.n)}<small>${r.km>0?('県内 '+r.km.toFixed(1)+'km・'):''}${KIND_NAME[r.k]}</small></button>`).join('')
    +'<div class="rp-note">路線をタップすると停車駅などの詳細を表示します。県内の営業キロは駅の所在地からの目安です。</div>';
  $('railPrefB').querySelectorAll('.rpf-row').forEach(b=>b.onclick=()=>window.railLine(b.dataset.n));
  p.classList.add('show');
  const b=new google.maps.LatLngBounds();G.s.forEach(s=>{if(s[4]===id)b.extend({lat:s[1],lng:s[2]});});if(!b.isEmpty())map.fitBounds(b,60);}

/* ---------- 検索：駅名・路線名を先に出す ---------- */
const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
const origTopSearch=window.doTopSearch;
window.doTopSearch=function(){const q=$('topSearch').value.trim();const box=$('topResults');
  if(!q||!G)return origTopSearch();
  const nq=norm(q).replace(/駅$/,''),nl=nq.replace(/(本線|線)$/,'');
  const lnames=[...new Set(G.l.map(l=>l[0]))].filter(n=>{const x=norm(n);return x.includes(nq)||(nl.length>=2&&x.replace(/(本線|線)$/,'').includes(nl));}).slice(0,8);
  const sts=[];G.s.forEach((s,i)=>{const x=norm(s[0]);if(x===nq)sts.unshift(i);else if(x.startsWith(nq)||(nq.length>=2&&x.includes(nq)))sts.push(i);});
  const stl=sts.slice(0,10);
  if(!lnames.length&&!stl.length)return origTopSearch();
  // 路線名がひとつに決まるときは、その場で強調表示
  const exact=lnames.find(n=>norm(n)===nq||norm(n).replace(/(本線|線)$/,'')===nl);if(exact||lnames.length===1)window.railLineHl(exact||lnames[0]);
  box.classList.add('show');box.innerHTML='';
  lnames.forEach(n=>{const l=G.l.find(x=>x[0]===n);const r=document.createElement('button');r.className='tr-item';
    r.innerHTML=`<span class="tr-ic"><i class="rp-line-dot" style="background:${CO_COL[l[1]]};width:12px;height:12px;"></i></span><span class="tr-tx"><b>${esc(n)}</b><small>${CO_NAME[l[1]]}・${KIND_NAME[l[2]]}・路線を強調</small></span>`;
    r.onclick=()=>{box.classList.remove('show');window.railLine(n);};box.appendChild(r);});
  stl.forEach(i=>{const s=G.s[i];const r=document.createElement('button');r.className='tr-item';
    r.innerHTML=`<span class="tr-ic"><svg class="svgi" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 19l-2 2.5M15 19l2 2.5"/></svg></span><span class="tr-tx"><b>${esc(stDisplay(i))}</b><small>${esc(PREF_NAMES[s[4]]||'')}・${esc(stationLines(i).map(x=>x.n).slice(0,4).join('・'))}</small></span>`;
    r.onclick=()=>{box.classList.remove('show');pushSearchHist({name:s[0]+'駅',lat:s[1],lng:s[2],sub:PREF_NAMES[s[4]]||''});placeTempPin(s[1],s[2],stDisplay(i),stationLines(i).map(x=>x.n).join('・'));};box.appendChild(r);});
  const more=document.createElement('button');more.className='tr-item';more.innerHTML='<span class="tr-ic"></span><span class="tr-tx"><b>ほかの場所をGoogleで検索</b><small>バス停・港・空港・施設など</small></span>';more.onclick=()=>origTopSearch();box.appendChild(more);
};

/* ---------- ルート欄の検索：駅を先に ---------- */
const origGeocode=window.doGeocode;
window.doGeocode=function(){const gi=$('geoInput');const q=gi.value.trim();if(!q)return;if(!G)return origGeocode();
  const nq=norm(q).replace(/駅$/,'');const sts=[];G.s.forEach((s,i)=>{const x=norm(s[0]);if(x===nq)sts.unshift(i);else if(x.startsWith(nq)||(nq.length>=2&&x.includes(nq)))sts.push(i);});
  if(!sts.length)return origGeocode();
  const box=$('geoResults');box.classList.add('show');box.innerHTML='';
  sts.slice(0,10).forEach(i=>{const s=G.s[i];const b=document.createElement('button');b.className='geo-item';
    b.innerHTML=`<div style="font-weight:700;">${esc(stDisplay(i))}</div><div style="font-size:11px;color:var(--muted);">${esc(PREF_NAMES[s[4]]||'')}・${esc(stationLines(i).map(x=>x.n).slice(0,4).join('・'))}</div>`;
    b.onclick=()=>{pushSearchHist({name:s[0]+'駅',lat:s[1],lng:s[2],sub:PREF_NAMES[s[4]]||''});window.addPoint(s[1],s[2],stDisplay(i));box.classList.remove('show');box.innerHTML='';gi.value='';};box.appendChild(b);});
  const more=document.createElement('button');more.className='geo-item';more.innerHTML='<div style="font-weight:700;">ほかの場所をGoogleで検索</div><div style="font-size:11px;color:var(--muted);">バス停・港・空港など（最寄りのJR駅に置き換え）</div>';more.onclick=()=>origGeocode();box.appendChild(more);
};
if($('geoBtn'))$('geoBtn').onclick=()=>window.doGeocode();

/* ---------- 地点：駅に合わせる ---------- */
function snap(p){if(!G)return null;const near=RF.nearestStation(p.lat,p.lng,15);if(!near)return null;
  // 同名駅（出発地の名前に「駅」が含まれる場合は名前を優先）
  if(p.label){const nm=String(p.label).replace(/駅.*$/,'').replace(/[（(].*$/,'').trim();const c=RF.findStation(nm);
    if(c.length){let best=c[0],bd=Infinity;c.forEach(i=>{const d=Math.hypot(G.s[i][1]-p.lat,(G.s[i][2]-p.lng)*Math.cos(p.lat*Math.PI/180));if(d<bd){bd=d;best=i;}});if(bd<0.15)return {i:best,km:bd*111};}}
  return near;}
function snapPoints(){const moved=[];for(let k=points.length-1;k>=0;k--){const p=points[k];if(p._st!=null&&G.s[p._st]&&Math.abs(G.s[p._st][1]-p.lat)<1e-5&&Math.abs(G.s[p._st][2]-p.lng)<1e-5)continue;
    const r=snap(p);if(!r){moved.push('×'+(p.label||'地点'));points.splice(k,1);continue;}
    const s=G.s[r.i];if(r.km>0.4)moved.push((p.label||'地点')+'→'+s[0]+'駅');
    p.lat=s[1];p.lng=s[2];p.label=stDisplay(r.i);p._st=r.i;}
  return moved;}
const origAddPoint=window.addPoint;
window.addPoint=function(lat,lng,label){if(!G)return;const r=snap({lat,lng,label});if(!r){showStatus('近くにJRの駅がありません（駅・バス停・港・空港の近くを選んでください）',false);hideStatusLater();return;}
  const s=G.s[r.i];if(r.km>0.4){showStatus('最寄りのJR駅（'+s[0]+'駅・約'+r.km.toFixed(1)+'km）を使います',false);hideStatusLater();}
  return origAddPoint(s[1],s[2],stDisplay(r.i));};
// 地図のダブルタップ：陸地判定は不要（最寄り駅に合わせる）
window.addPointMap=function(lat,lng){window.addPoint(lat,lng,null);};
// 現在地を追加 → 最寄り駅

/* ---------- 経路と列車 ---------- */
let R=null;   // 直近の計算結果
const SHK_THROUGH=[/^(東海道|山陽|九州)新幹線$/,/^(東北|上越|北陸|北海道)新幹線$/,/^西九州新幹線$/];
function shkGroup(n){for(let i=0;i<SHK_THROUGH.length;i++)if(SHK_THROUGH[i].test(n))return i;return -1;}
function legName(l){return G.l[l.li][0];}
function trainKey(t){const a=t.legs[0],b=t.legs[t.legs.length-1];const A=G.l[a.li][3][a.a],B=G.l[b.li][3][b.b];return G.s[A][0]+'>'+G.s[B][0]+'|'+[...new Set(t.legs.map(legName))].join('/');}
function buildTrains(pairs){   // pairs: [{legs, i}]（i=到着点の番号）
  const trains=[];
  pairs.forEach((pr,pi)=>{const stopHere=pi>0&&(()=>{const p=points[pr.i-1];return (p&&(p.stay>0||p.depOv!=null))||segBoundaries().includes(pr.i-1);})();
    pr.legs.forEach((l,k)=>{const L=G.l[l.li];const isShk=L[2]===2;const last=trains[trains.length-1];
      const back=k===0&&pi>0&&last&&(()=>{const seen=new Set();last.legs.forEach(x=>RF.legInfo(x).stations.forEach(q=>seen.add(q)));return RF.legInfo(l).stations.slice(1).some(q=>seen.has(q));})();   // 折り返しは別の列車
      const cont=last&&!back&&!(k===0&&stopHere)&&(isShk?(last.kind==='shk'&&shkGroup(legName(last.legs[last.legs.length-1]))===shkGroup(L[0])):(last.kind==='conv'&&(()=>{const pl=last.legs[last.legs.length-1];return legName(pl)===L[0]||(RF.isExpLine(pl.li)&&RF.isExpLine(l.li));})()));
      if(cont)last.legs.push(l);else trains.push({kind:isShk?'shk':'conv',legs:[l],pair:pi});});});
  // ミニ新幹線（東北新幹線→奥羽本線 福島以北／田沢湖線）：既定で直通列車にまとめる
  for(let i=0;i+1<trains.length;i++){const a=trains[i],b=trains[i+1];if(a.kind!=='shk'||b.kind!=='conv')continue;
    const lastL=a.legs[a.legs.length-1],fst=b.legs[0];const at=G.s[G.l[lastL.li][3][lastL.b]][0];const ln=legName(fst);
    if(legName(lastL)==='東北新幹線'&&((at==='福島'&&ln==='奥羽本線')||(at==='盛岡'&&ln==='田沢湖線'))){a.mini=ln==='田沢湖線'?'こまち':'つばさ';a.legs=a.legs.concat(b.legs);
      if(ln==='田沢湖線'&&trains[i+2]&&trains[i+2].kind==='conv'&&legName(trains[i+2].legs[0])==='奥羽本線'){a.legs=a.legs.concat(trains[i+2].legs);trains.splice(i+2,1);}
      trains.splice(i+1,1);}}
  trains.forEach(t=>{t.key=trainKey(t);const ov=st.ov[t.key]||{};
    if(t.kind==='shk'){t.type=t.mini?'mini':'shk';t.seat=ov.seat||st.seat||'reserved';t.shkKind=ov.shkKind||'n';}
    else{const km=t.legs.reduce((a,l)=>a+RF.legInfo(l).km,0);const p=points[t.pair];const avoid=p&&(p.segPref||(typeof segPrefAt==='function'?segPrefAt(t.pair):''))==='avoid';
      const defT=(!avoid&&km>=80&&t.legs.every(l=>RF.isExpLine(l.li)))?'ltd':'local';   // 特急の走る長い区間は特急を既定に
      t.type=ov.type||defT;t.seat=ov.seat||(t.type==='local'?'free':'reserved');}});
  return trains;}
function trainSec(t){let s=0;t.legs.forEach(l=>{const info=RF.legInfo(l);s+=RF.legTimeMin(l.li,info.km,t.type==='ltd')*60;});return s;}
function computeRail(){
  const moved=snapPoints();if(moved.length){renderPoints();showStatus('駅に合わせました：'+moved.slice(0,3).join('、')+(moved.length>3?' ほか':''),false);hideStatusLater();}
  if(points.length<2)return null;
  const pairs=[];
  for(let i=0;i+1<points.length;i++){const a=points[i]._st,b=points[i+1]._st;if(a==null||b==null)return null;
    if(a===b){pairs.push({legs:[],i:i+1});continue;}
    const mode=(points[i].segPref||(typeof segPrefAt==='function'?segPrefAt(i):'fast'))==='avoid'?'local':'time';
    const legs=RF.route(a,b,{mode});if(!legs)throw new Error(G.s[a][0]+'〜'+G.s[b][0]+'の経路が見つかりません');pairs.push({legs,i:i+1});}
  const trains=buildTrains(pairs);
  // 時刻：列車ごとの所要（目安）＋乗換10分
  let t=0;const timeline=[],pointT=[0],events=[],legArr=[];let pi=0,pairStart=0;
  const fullPath=[],segs=[];let km=0;
  trains.forEach((tr,ti)=>{if(ti>0){const prev=trains[ti-1];const at=lastSt(prev);const samePair=tr.pair===prev.pair;
      if(samePair||!isPointSt(at)){t+=10*60;events.push({t:t-10*60,type:'xfer',name:G.s[at][0]+'駅（'+trainLabelShort(prev)+' → '+trainLabelShort(tr)+'）'});}}
    const sec=trainSec(tr);const per=[];let kk=0;tr.legs.forEach(l=>{const info=RF.legInfo(l);kk+=info.km;per.push(info);});
    let tt=t;per.forEach(info=>{const lsec=RF.legTimeMin(info.li,info.km,tr.type==='ltd')*60;const path=info.stations.map(i=>({lat:G.s[i][1],lng:G.s[i][2]}));
      path.forEach((p,k)=>{timeline.push({lat:p.lat,lng:p.lng,t:tt+lsec*k/Math.max(1,path.length-1)});});
      segs.push({color:CO_COL[info.co]||'#555',path});fullPath.push(...path);tt+=lsec;});
    tr.t0=t;tr.sec=sec;t+=sec;tr.t1=t;tr.km=kk;km+=kk;});
  // 地点ごとの時刻・区間
  const ptTime=[0];for(let i=1;i<points.length;i++){const trs=trains.filter(x=>x.pair===i-1);ptTime.push(trs.length?trs[trs.length-1].t1:ptTime[i-1]);}
  for(let i=1;i<points.length;i++){const trs=trains.filter(x=>x.pair===i-1);legArr.push({km:trs.reduce((a,x)=>a+x.km,0),sec:ptTime[i]-ptTime[i-1],nexcoKm:0,nexcoKinkoKm:0,shutokoKm:0});}
  return {trains,pairs,km,sec:t,timeline,pointT:ptTime,events,legArr,fullPath,segs};
}
function lastSt(tr){const l=tr.legs[tr.legs.length-1];return G.l[l.li][3][l.b];}
function firstSt(tr){const l=tr.legs[0];return G.l[l.li][3][l.a];}
function isPointSt(i){return points.some(p=>p._st===i);}
function trainLabelShort(t){if(t.type==='mini')return t.mini||'新幹線';const n=[...new Set(t.legs.map(legName))];if(t.kind==='shk')return n[n.length-1].replace(/新幹線$/,'')+'新幹線';return n.join('・')+(t.type==='ltd'?'（特急）':'');}
window.computeRoute=function(opts){
  if(!G){showStatus('鉄道データを読み込み中です…',true);(window.railReady||Promise.resolve()).then(()=>window.computeRoute(opts));return;}
  if(points.length<2){R=null;clearRouteLine();routeAlts=[];renderAltSelector();lastDistanceKm=lastDurationSec=null;lastRests=[];lastEvents=[];lastPointT=[];
    $('rsResult').classList.remove('show');$('restSec').style.display='none';$('rsDetails').style.display='none';$('rsPeek').classList.remove('show');$('railPanel').innerHTML='';snapPoints();return;}
  let r;try{r=computeRail();}catch(e){showStatus(String(e.message||e),false);hideStatusLater();return;}
  if(!r){showStatus('駅を2つ以上選んでください',false);hideStatusLater();return;}
  R=r;renderPoints();
  const d={distKm:r.km,baseSec:r.sec,trafSec:r.sec,legTraf:null,legArr:r.legArr,legSteps:r.legArr.map(()=>[]),flatYen:0,flatNames:[],timeline:r.timeline,
    segs:r.segs,fullPath:r.fullPath,events:r.events,pointT:r.pointT,nexRuns:[],shuRuns:[],engine:'JR営業キロ'};
  routeAlts=[d];altIndex=0;renderAltSelector();applyRoute(d);
};

/* ---------- 運賃・料金 ---------- */
function depDate(){try{return getEffDep();}catch(e){return new Date();}}
function ticketsOf(r){   // 乗車券の分け方：目的地・帰宅で区切り、同じ駅を2回通るところでも分ける
  const out=[];const bnd=segBoundaries();
  for(let s=0;s+1<bnd.length;s++){const trs=r.trains.filter(t=>t.pair>=bnd[s]&&t.pair<bnd[s+1]);if(!trs.length)continue;
    const steps=RF.stepsOf(trs.map(t=>({legs:t.legs,type:t.type})));let cur=[],seen=new Set();
    steps.forEach(x=>{if(!cur.length)seen=new Set([x.from]);if(seen.has(x.to)){out.push(cur);cur=[];seen=new Set([x.from]);}cur.push(x);seen.add(x.to);});
    if(cur.length)out.push(cur);}
  return out.map(stp=>{const legs=RF.mergeLegs(stp.map(x=>({li:x.li,a:x.a,b:x.b})));const f=RF.fareOf(legs);return {legs,f,face:RF.ticketFace(legs,f)};});
}
function feeTrains(r){return r.trains.map(t=>({legs:t.legs,type:t.type==='mini'?'mini':t.type,seat:t.seat,shkKind:t.shkKind}));}
function calcAll(){if(!R)return null;const dd=depDate();const tickets=ticketsOf(R);const fees=RF.feesOf(feeTrains(R),dd);
  const ad=Math.max(0,+st.adult||0),ch=Math.max(0,+st.child||0);const half=v=>Math.floor(v/2/10)*10;
  const fareA=tickets.reduce((a,x)=>a+x.f.fare,0),fareC=tickets.reduce((a,x)=>a+x.f.child,0);
  const feeA=fees.total,feeC=fees.items.reduce((a,x)=>a+(x.v?half(x.v):0),0);
  const fare=fareA*ad+fareC*ch,fee=feeA*ad+feeC*ch;
  return {dd,tickets,fees,fareA,fareC,feeA,feeC,fare,fee,total:fare+fee,ad,ch};}
window.updateCost=function(){
  const result=$('rsResult');
  if(lastDistanceKm==null||!R){result.classList.remove('show');$('rsPeek').classList.remove('show');$('rsDetails').style.display='none';return;}
  $('rsDetails').style.display='block';
  const c=calcAll();const restSec=totalDwellSec();
  const calcKm=c.tickets.reduce((a,x)=>a+x.f.calc,0);
  $('rDist').innerHTML=lastDistanceKm.toFixed(1)+' km'+(Math.abs(calcKm-lastDistanceKm)>0.05?`<div style="font-size:10.5px;font-weight:800;margin-top:1px;color:var(--muted)">運賃計算キロ ${calcKm.toFixed(1)}km</div>`:'');
  $('rTime').innerHTML=fmtDuration(lastDurationSec+restSec)+`<div style="font-size:10.5px;font-weight:800;margin-top:1px;color:var(--muted)">目安・乗換${R.trains.length-1}回${restSec>0?'・滞在'+Math.round(restSec/60)+'分':''}</div>`;
  const ppl=(c.ad+c.ch>1)?`<div style="font-size:10.5px;font-weight:800;margin-top:1px;color:var(--muted)">大人${c.ad}${c.ch?'・こども'+c.ch:''}</div>`:'';
  $('rGas').innerHTML=yen(c.fare)+(c.tickets.length>1?`<div style="font-size:10.5px;font-weight:800;margin-top:1px;color:var(--muted)">乗車券${c.tickets.length}枚</div>`:'')+ppl;
  $('rToll').innerHTML=yen(c.fee)+(c.fees.items.some(x=>x.est)?'<span class="rp-est">目安</span>':'')+(c.fees.season&&c.fees.season.adj?`<div style="font-size:10.5px;font-weight:800;margin-top:1px;color:var(--muted)">${c.fees.season.k}</div>`:'');
  $('rTotal').textContent=yen(c.total);$('rGrand').textContent=yen(c.total);
  const gs=$('rGrandSub');if(gs)gs.textContent=(c.ad+c.ch>1)?('1人あたり '+yen(Math.ceil(c.total/(c.ad+c.ch)))):'';
  const peek=$('rsPeek');
  if(points.length>=2){const col=routeSheet.classList.contains('collapsed');peek.innerHTML=`<span class="pk-main">${lastDistanceKm.toFixed(0)}km・${fmtDuration(lastDurationSec+restSec)}<small>タップで${col?'詳細を開く':'地図を見る'}</small></span><span class="pk-cost">${yen(c.total)}</span><span class="pk-x">${col?'▲':'▼'}</span>`;peek.classList.add('show');}
  $('rNote').textContent='運賃はJR各社の運賃表・特例（特定都区市内・特定区間・分岐駅通過など）で計算。料金は通常期の指定席を基準に、乗車日の季節で加減しています。所要時間は営業キロからの目安です。';
  if(typeof updateTimeModeUI==='function')updateTimeModeUI();
  renderRailPanel(c);
  renderItinerary();result.classList.add('show');persistState();
};

/* ---------- 鉄道パネル（列車・乗車券の券面・内訳・お得なきっぷ・株主優待） ---------- */
const DOW='日月火水木金土';
function ticketHtml(tk,idx,n,dd,child){const f=tk.f,face=tk.face;const d=dd;
  const m=d.getMonth()+1,day=d.getDate();const sp=x=>String(x).padStart(2,' ');
  const valid=face.validDays<=1?`${sp(m)}月${sp(day)}日　当日限り有効`:`${sp(m)}月${sp(day)}日から${face.validDays}日間有効`;
  const via=face.via.length>1||!/^(新幹線)$/.test(face.via[0]||'')?'経由：'+face.via.join('・'):'経由：'+face.via.join('・');
  const fromN=zoneName(face.from),toN=zoneName(face.to);
  const kyu=f.cos&&f.cos.length===1&&f.cos[0]==='K';
  const ds=d.getFullYear()+'.'+sp(m).replace(' ','-')+'.'+sp(day).replace(' ','-');
  const price=child?f.child:f.fare;
  return `<div class="marsu${kyu?' kyushu':''}" aria-label="乗車券の見本">
  <div class="m-ttl">乗車券</div>${child?'<div class="m-child">小</div>':''}
  <div class="m-od"><span class="a">${esc(fromN)}</span><span class="ar">→</span><span class="a">${esc(toN)}</span></div>
  <div class="m-via">${esc(via)}</div>
  <div class="m-val">${esc(valid)}</div><div class="m-price">￥${price.toLocaleString()}${child?'':''}</div>
  <div class="m-gezen">${esc(face.gezen||'')}</div>
  <div class="m-extra">${n>1?('（'+(idx+1)+'／'+n+'）'):''}</div>
  <div class="m-foot"><span>${ds}　たびマップ駅ＭＶ０（０－ミ）</span><span>00000-00</span></div>
  <div class="m-mihon">見本</div></div>`;}
function zoneName(n){return n==='山手線内'?'東京山手線内':n;}
function feeTicketHtml(t,item,dd){const m=dd.getMonth()+1,day=dd.getDate();const a=G.s[firstSt(t)][0],b=G.s[lastSt(t)][0];
  const ttl=t.type==='shk'||t.type==='mini'?'新幹線特急券':(t.type==='ltd'?(t.seat==='green'?'特急券・グリーン券':'特急券'):(t.seat==='green'?'グリーン券':'指定席券'));
  const seat=t.seat==='free'?'自由席':(t.seat==='green'?'グリーン車':'普通車指定席');
  return `<div class="marsu${t.legs.every(l=>G.l[l.li][1]==='K')?' kyushu':''}" aria-label="料金券の見本">
  <div class="m-ttl sm">${esc(ttl)}</div>
  <div class="m-od"><span class="a">${esc(a)}</span><span class="ar">→</span><span class="a">${esc(b)}</span></div>
  <div class="m-via">（${esc(trainLabelShort(t))}${t.type==='shk'&&t.shkKind==='n'&&/東海道|山陽|九州|東北/.test(G.l[t.legs[t.legs.length-1].li][0])?'・最速タイプ':''}）　${esc(seat)}</div>
  <div class="m-val">${m}月${day}日　${t.seat==='free'?'当日限り有効':'列車・座席は未指定'}</div><div class="m-price">￥${(item&&item.v||0).toLocaleString()}</div>
  <div class="m-gezen">${item&&/期/.test(item.k)?esc((item.k.match(/（(.*期)）/)||[])[1]||''):''}</div>
  <div class="m-foot"><span>${dd.getFullYear()}.${String(m).padStart(2,'-')}.${String(day).padStart(2,'-')}　たびマップ駅ＭＶ０</span><span>00000-00</span></div>
  <div class="m-mihon">見本</div></div>`;}
function trainOptions(t){
  if(t.kind==='shk'){const ln=G.l[t.legs[t.legs.length-1].li][0];const hasN=/東海道|山陽|九州|東北/.test(t.legs.map(legName).join(','))&&!/上越|北陸/.test(ln);
    const o=[];if(hasN)o.push(['n|reserved',/九州/.test(ln)&&!/山陽/.test(t.legs.map(legName).join(','))?'指定席（みずほ・さくら等）':/東北|北海道/.test(ln)?'指定席（はやぶさ等）':'指定席（のぞみ・みずほ）'],['h|reserved',/東北/.test(ln)?'指定席（やまびこ・なすの等）':'指定席（ひかり・こだま等）']);
    else o.push(['h|reserved','指定席']);
    o.push(['h|free','自由席'],[(hasN?'n':'h')+'|green','グリーン車']);return o;}
  return [['local|free','普通列車（料金なし）'],['ltd|reserved','特急 指定席'],['ltd|free','特急 自由席'],['ltd|green','特急 グリーン車'],['local|green','普通列車グリーン車'],['local|reserved','快速等の指定席']];}
function trainVal(t){return t.kind==='shk'?(t.shkKind+'|'+t.seat):(t.type+'|'+t.seat);}
function renderRailPanel(c){const box=$('railPanel');if(!box||!R)return;const dd=c.dd;
  let h='';
  // 人数
  h+=`<div class="rp-sec" style="border-top:none;margin-top:0;padding-top:0;"><div class="rp-people"><label>大人<input type="number" min="0" max="99" id="rpAd" value="${c.ad}"></label><label>こども（小学生）<input type="number" min="0" max="99" id="rpCh" value="${c.ch}"></label></div></div>`;
  // 列車
  h+=`<div class="rp-sec"><div class="rp-h">乗る列車<small>（区間ごとに選択・料金に反映）</small></div>`;
  R.trains.forEach((t,i)=>{const a=G.s[firstSt(t)][0],b=G.s[lastSt(t)][0];const col=CO_COL[G.l[t.legs[0].li][1]];
    h+=`<div class="rp-train"><div class="tl"><i class="rp-line-dot" style="background:${col}"></i>${esc(a)} → ${esc(b)}<small>${esc(trainLabelShort(t))}・${t.km.toFixed(1)}km・約${fmtDuration(t.sec)}</small></div>
    <select data-i="${i}">${trainOptions(t).map(([v,lab])=>`<option value="${v}"${v===trainVal(t)?' selected':''}>${esc(lab)}</option>`).join('')}</select></div>`;});
  h+='</div>';
  // 乗車券の券面
  h+=`<div class="rp-sec"><div class="rp-h">きっぷのイメージ<small>（マルス券の配列・見本）</small></div><div class="rp-tickets">`;
  c.tickets.forEach((tk,i)=>{h+=ticketHtml(tk,i,c.tickets.length,dd,false);});
  R.trains.forEach((t,i)=>{if(t.type==='local'&&t.seat==='free')return;const one=RF.feesOf([feeTrains({trains:[t]})[0]],dd);if(one.total)h+=feeTicketHtml(t,{v:one.total,k:(one.items[0]||{}).k||''},dd);});
  h+=`</div><div class="rp-qr">券面は窓口のマルス券の配列を再現した見本で、実際のきっぷではありません。発行駅・番号は架空です。JR各社は磁気乗車券からQRコード乗車券への置き換えを進めており、券面の様式は変わることがあります。</div></div>`;
  // 運賃の内訳
  h+=`<div class="rp-sec"><div class="rp-h">運賃・料金の内訳<small>（大人1人）</small></div><table class="rp-tbl">`;
  c.tickets.forEach((tk,i)=>{const f=tk.f;h+=`<tr><td><b>乗車券${c.tickets.length>1?(i+1):''}</b> ${esc(zoneName(tk.face.from))}→${esc(zoneName(tk.face.to))}<br><span class="rp-note">営業キロ ${f.eig.toFixed(1)}km${Math.abs(f.calc-f.eig)>0.05?'・運賃計算キロ '+f.calc.toFixed(1)+'km':''}・${f.validDays<=1?'当日限り':f.validDays+'日間有効'}・${f.stopover?'途中下車可':'途中下車不可'}<br>${f.breakdown.map(x=>esc(x.k)+' '+yen(x.v)).join('／')}${f.notes.length?'<br>'+f.notes.map(esc).join('<br>'):''}</span></td><td class="v">${yen(f.fare)}</td></tr>`;});
  c.fees.items.forEach(x=>{h+=`<tr><td>${esc(x.k)}${x.est?'<span class="rp-est">目安</span>':''}</td><td class="v">${x.v==null?'—':yen(x.v)}</td></tr>`;});
  h+=`<tr class="sum"><td>大人1人</td><td class="v">${yen(c.fareA+c.feeA)}</td></tr>`;
  if(c.ch)h+=`<tr class="sum"><td>こども1人（運賃・料金とも半額・10円未満切り捨て）</td><td class="v">${yen(c.fareC+c.feeC)}</td></tr>`;
  h+=`</table><div class="rp-note">乗車日 ${dd.getMonth()+1}/${dd.getDate()}（${DOW[dd.getDay()]}）・${c.fees.season.k}。指定席の料金は最繁忙期+400円・繁忙期+200円・閑散期−200円（自由席・JR北海道の在来線は通年同額）。<span class="rp-est">目安</span>の付いた料金は駅間の料金表がなく、通しのルール・キロ帯から推定した値です。</div></div>`;
  // お得なきっぷ・株主優待
  h+=`<div class="rp-sec"><div class="rp-h">お得なきっぷ・割引の比較<small>（大人1人・この行程1回分）</small></div><div id="rpPasses"></div></div>`;
  box.innerHTML=h;
  $('rpAd').onchange=e=>{st.adult=Math.max(0,Math.min(99,parseInt(e.target.value)||0));saveSt();window.updateCost();};
  $('rpCh').onchange=e=>{st.child=Math.max(0,Math.min(99,parseInt(e.target.value)||0));saveSt();window.updateCost();};
  box.querySelectorAll('.rp-train select').forEach(sel=>sel.onchange=()=>{const t=R.trains[+sel.dataset.i];const [a,b]=sel.value.split('|');
    if(t.kind==='shk'){t.shkKind=a;t.seat=b;st.ov[t.key]={shkKind:a,seat:b};}else{t.type=a;t.seat=b;st.ov[t.key]={type:a,seat:b};}
    saveSt();
    // 特急の選択で所要時間（目安）が変わるので組み直す
    if(t.kind!=='shk')window.computeRoute();else window.updateCost();});
  renderPasses(dd);
}
let passExpand=false;
function renderPasses(dd){const el=$('rpPasses');if(!el)return;const tr=feeTrains(R);const c=calcAll();const bopt={base:{fare:c.fareA,fees:c.feeA,total:c.fareA+c.feeA}};
  let res;try{res=RF.passesFor(tr,dd,bopt);}catch(e){console.warn(e);el.innerHTML='<div class="rp-note">計算できませんでした</div>';return;}
  const base=res.base.total;let h=`<div class="rp-note" style="margin-top:0">通常のきっぷ：<b>${yen(base)}</b>（乗車券 ${yen(res.base.fare)}＋料金 ${yen(res.base.fees)}）</div>`;
  const y=RF.yutaiSim(tr,dd,bopt);
  if(y&&y.usable){h+=`<div class="rp-pass${y.saving>0?' best':''}"><div class="pn"><span>JR東日本 株主優待割引券（1枚・4割引）</span><span class="${y.saving>0?'gain':'loss'}">${yen(y.total)}${y.saving>0?'（−'+yen(y.saving)+'）':''}</span></div>
    <div class="pd">${y.items.map(i=>esc(i.k)+' <b>'+yen(i.v)+'</b>').join('<br>')}<br>JR東日本の区間の乗車券1枚と、その区間内の列車1本の料金券が4割引（10円未満切り捨て）。${y.split?'他社の区間は別のきっぷになるため、通しの運賃より割高になる部分があります。':''}優待券の購入費は含みません。</div></div>`;}
  else h+=`<div class="rp-note">株主優待割引券：${esc((y&&y.reason)||'対象外')}</div>`;
  const list=res.list;const ok=list.filter(r=>r.dateOk);const ng=list.filter(r=>!r.dateOk);
  const show=passExpand?ok:ok.slice(0,5);
  if(!ok.length)h+='<div class="rp-note">この行程・乗車日に使えるフリーきっぷはありません。</div>';
  show.forEach((r,i)=>{const ps=r.ps;const gain=r.saving>0;
    h+=`<div class="rp-pass${gain&&i===0?' best':''}"><div class="pn"><span>${esc(ps.name)}${ps.approx?'<span class="rp-est">範囲は目安</span>':''}</span><span class="${gain?'gain':'loss'}">${yen(r.total)}${gain?'（−'+yen(r.saving)+'）':'（+'+yen(-r.saving)+'）'}</span></div>
    <div class="pd">${esc(ps.co)}・${yen(ps.price)}・${esc(ps.days)}・${esc(ps.when)}<br>フリー区間 <b>${r.coveredKm.toFixed(1)}km</b>／全${r.totalKm.toFixed(1)}km${r.tickets.length?'・区間外の乗車券 '+r.tickets.map(t=>esc(t.k.replace(/^乗車券 /,''))+' '+yen(t.v)).join('、'):''}${r.feeItems.length?'<br>料金 '+r.feeItems.map(t=>esc(t.k)+' '+yen(t.v)).join('、'):''}<br>${esc(ps.note||'')}</div></div>`;});
  if(ok.length>5)h+=`<button class="rp-more" id="rpMore">${passExpand?'上位5件だけ表示':'ほか'+(ok.length-5)+'件を表示'}</button>`;
  if(ng.length)h+=`<div class="rp-note">乗車日の条件で使えないきっぷ：${ng.map(r=>esc(r.ps.name)+'（'+esc(r.dateWhy)+'）').join('、')}</div>`;
  h+='<div class="rp-note">フリーきっぷは区間内の運賃（きっぷによっては特急料金も）を含み、区間外は普通乗車券を別に買う前提で比較しています。価格・利用条件は2026年12月時点の各社の発表・案内に基づく目安で、発売期間・利用日・購入方法の条件があります。購入前に各社の案内で確認してください。</div>';
  el.innerHTML=h;const mb=$('rpMore');if(mb)mb.onclick=()=>{passExpand=!passExpand;renderPasses(dd);};}

/* ---------- 行程表の予算欄 ---------- */
window.railBudgetHtml=function(bc,yenF,splitN){if(!R)return '';const c=calcAll();const n=Math.max(1,c.ad+c.ch);
  return '<div class="bg-h">BUDGET</div><div class="bgrid">'
    +bc('キロ程','<span class="bv km">'+lastDistanceKm.toFixed(1)+' km</span>','営業キロ')
    +bc('乗車券代','<span class="bv cst">'+yenF(c.fare)+'</span>',c.tickets.length+'枚・大人'+c.ad+(c.ch?'・こども'+c.ch:''))
    +bc('特急券等','<span class="bv cst">'+yenF(c.fee)+'</span>','特急・指定席・グリーン券など')
    +bc('その他','<span class="bv ce cst" contenteditable="true"></span>','宿泊・食費など（記入）')
    +'</div><div class="btot"><span class="k">予算総額</span><span class="sum" id="budgetTotal">'+yenF(c.total)+'</span></div>'
    +'<div class="bper"><span class="k">1人当たり予算（'+n+'人）</span><span class="sum" id="budgetPer">'+yenF(Math.ceil(c.total/n))+'/人</span></div>';};

/* ---------- Googleマップへ（公共交通機関の経路） ---------- */
window.navHandoff=function(){if(points.length<2)return;const a=points[0],b=points[points.length-1];
  const u='https://www.google.com/maps/dir/?api=1&origin='+a.lat+','+a.lng+'&destination='+b.lat+','+b.lng+'&travelmode=transit';window.open(u,'_blank','noopener');};

/* ---------- タブ切替に合わせてクリックの可否を変える ---------- */
const origSelectTab=window.selectTab;window.selectTab=function(k){const r=origSelectTab.apply(this,arguments);railClickSync();return r;};
const origSetPlain=window.setPlain;if(origSetPlain)window.setPlain=function(){const r=origSetPlain.apply(this,arguments);railClickSync();return r;};

/* ---------- 起動（地図の準備後に本体から呼ばれる） ---------- */
window.railBoot=function(){if(!G)return;linesDraw();stationsSync();prefInit();
  map.addListener('zoom_changed',()=>linesRestyle());
  let tmr=null;map.addListener('idle',()=>{clearTimeout(tmr);tmr=setTimeout(stationsSync,120);});
  const b=$('tmRailLines');if(b)b.classList.toggle('on',st.lines!==false);
  const ul=$('useLoc');if(ul)ul.title='現在地の最寄り駅を追加';};
})();
