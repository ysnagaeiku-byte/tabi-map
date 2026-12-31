/* ===== 画像出力（ドライブ版） =====
   ボタンを押すと、何を写すかを選ぶ画面を開く。
   ・表示中の地図：マップの編集・ピン（AIの提案を含む）・ルート（行程・保存ルート・移動の軌跡）・アイソクロンマップ・距離円を、
     まとめて／1つずつ、写す・写さないを選べる。選ばなかったものは写す間だけ隠して、終わったら元に戻す。
   ・地図だけ：標準／道路／白地図／航空と、全国・地方（複数可）を選ぶ。B5／A4／A3（72〜450dpi・初期300dpi。スマホは約1550万画素まで）いっぱいに、カラーか白黒で、地名を描き入れて出力する。
     全国＝政令指定都市・東京と地方の大都市（人口順の大きさ）＋都道府県名（極小）。南西諸島は右下の枠に入れる。地方＝都道府県名と市区町村名（人口の多い順に、重ならない範囲で）。
   ・スマホは作った画像を共有シートに渡す（「画像を保存」で写真に入る）。パソコンはそのまま保存する。 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const TOUCH=matchMedia('(pointer:coarse)').matches;
const K='tabi_imgx';
let st={mode:'view',base:'map',regs:['all'],orient:'auto',paper:'A4',color:'color',sea:'clear',dpiV:Math.round(Math.min(window.devicePixelRatio||1,2)*96),dpiB:300,fmt:'png'};   // dpiV＝表示中の地図（画面の1px＝1/96インチとして）、dpiB＝地図だけ   // sea：地図だけ×標準のときの外海（keep=そのまま／white=白／clear=透明）
try{Object.assign(st,JSON.parse(localStorage.getItem(K)||'{}'));}catch(e){}
if(typeof WORLD!=='undefined'&&WORLD)st.mode='view';   // 世界地図は「表示中の地図」だけ（「地図だけ」は日本の地図のため）
const saveSt=()=>{try{localStorage.setItem(K,JSON.stringify({mode:st.mode,base:st.base,regs:st.regs,orient:st.orient,paper:st.paper,color:st.color,sea:st.sea,dpiV:st.dpiV,dpiB:st.dpiB,fmt:st.fmt}));}catch(e){}};
const DPI_MIN=72,DPI_MAX=450,PX_MAX=TOUCH?15.5e6:40e6;   // スマホのブラウザが扱える画像の大きさに収める
const clampDpi=v=>Math.max(DPI_MIN,Math.min(DPI_MAX,Math.round(+v)||300));
st.dpiV=clampDpi(st.dpiV);st.dpiB=clampDpi(st.dpiB);if(st.fmt!=='jpg'&&st.fmt!=='pdf')st.fmt='png';
let cat=[],offSet=new Set(),openG=new Set(),busy=false,result=null,live=[],pvTok=0,pvTimer=null;

/* ---------- 地図の上にあるものの一覧 ---------- */
const onMap=o=>!!(o&&o.getMap&&o.getMap()===map&&(!o.getVisible||o.getVisible()!==false));
const titleOf=(m,d)=>{let t='';try{t=(m.getTitle&&m.getTitle())||'';}catch(e){}if(!t){try{const l=m.getLabel&&m.getLabel();t=l&&(l.text||l)||'';}catch(e){}}return String(t||d).replace(/\s+/g,' ').slice(0,40);};
function buildCatalog(){
  const G=[];const add=(sect,key,name,items)=>{items=items.filter(x=>x.hide||(x.objs&&x.objs.some(onMap)));if(items.length)G.push({sect,key,name,items});};
  const safe=f=>{try{return f()||[];}catch(e){return [];}};
  if(window.mapEdit&&mapEdit.exportList)add('edit','edit','マップの編集',safe(()=>mapEdit.exportList()));
  // ピン
  add('pin','saved','保存ピン',safe(()=>savedPins.filter(p=>p.marker).map(p=>({name:p.name||'ピン',objs:[p.marker],pin:p}))));
  if(window.aiAdvisor&&aiAdvisor.markers)add('pin','ai','AIの提案ピン',safe(()=>aiAdvisor.markers()));
  add('pin','search','検索結果のピン',safe(()=>[...searchMarkers,...customSearchPins,...poiMarkers,tempPin].filter(m=>m&&m.getMap).map(m=>({name:titleOf(m,'検索結果'),objs:[m]}))));
  safe(()=>Object.keys(poiLayers)).forEach(c=>{const L=poiLayers[c];add('pin','poi:'+c,((typeof CATS!=='undefined'&&CATS[c]&&CATS[c].label)||c),safe(()=>L.markers.map(m=>({name:titleOf(m,'施設'),objs:[m]}))));});
  add('pin','onsen','温泉街',safe(()=>onsengoMarkers.map(m=>({name:titleOf(m,'温泉街'),objs:[m]}))));
  add('pin','ski','スキー/スノボ',safe(()=>(typeof skiMarkers!=='undefined'?skiMarkers:[]).map(m=>({name:titleOf(m,'スキー場'),objs:[m]}))));
  if(typeof SPOT_DEFS!=='undefined')Object.keys(SPOT_DEFS).forEach(k=>add('pin','spot:'+k,SPOT_DEFS[k].label,safe(()=>(spotMarkers[k]||[]).map(m=>({name:titleOf(m,SPOT_DEFS[k].label),objs:[m]})))));
  add('pin','live','現在地',safe(()=>liveMarker?[{name:'現在地',objs:[liveMarker,liveCircle]}]:[]));
  // ルート
  add('route','cur','行程（ルート・費用タブ）',safe(()=>{const o=[routeLine,routeCasing,...(typeof routeCas2!=='undefined'?routeCas2:[]),...(typeof altShapes!=='undefined'?altShapes:[]),...routeSegs,...routeMarkers,...restMarkers];return o.some(onMap)?[{name:'表示中の行程',objs:o}]:[];}));
  add('route','routes','保存したルート',safe(()=>savedRoutes.map(r=>({name:(r.car?r.car+'号車 ':'')+(r.name||r.label||'ルート'),objs:[...(r.polys||[]),...(r.markers||[])]}))));
  if(window.roadSearch)add('route','road','塗った道路',safe(()=>roadSearch.exportList()));
  if(window.flightSearch)add('route','fly','航空便',safe(()=>flightSearch.exportList()));
  if(window.trackLog&&trackLog.exportList)add('route','trk','移動の軌跡',safe(()=>trackLog.exportList()));
  // その他
  add('other','iso','アイソクロンマップ',safe(()=>isoShapes.length?[{name:'アイソクロンマップ',objs:isoShapes}]:[]));
  add('other','buf','距離円',safe(()=>bufferLayers.map(b=>({name:b.name,objs:b.shapes}))));
  if(window.prefHl)add('other','hl','ハイライト表示',safe(()=>prefHl.exportList()));
  return G;
}
function hideItem(it){
  if(it.hide)return it.hide();
  const prev=it.objs.filter(o=>o&&o.setVisible).map(o=>[o,o.getVisible?o.getVisible():true]);prev.forEach(([o])=>o.setVisible(false));
  let lab=[];if(it.pin){const ov=pinLabels[it.pin.id];if(ov)lab=[ov._box,ov._conn,ov._ring].filter(Boolean).map(e=>[e,e.style.visibility]);lab.forEach(([e])=>e.style.visibility='hidden');}
  return ()=>{prev.forEach(([o,v])=>o.setVisible(v));lab.forEach(([e,v])=>e.style.visibility=v);};
}

function restoreLive(){live.reverse().forEach(f=>{try{f();}catch(e){}});live=[];}
function applyLive(){restoreLive();cat.forEach(g=>g.items.forEach((it,i)=>{if(!itemOn(g,i))live.push(hideItem(it));}));}

/* ---------- 画面 ---------- */
const SECT={edit:'マップの編集（図形・文字・写真）',pin:'ピン',route:'ルート',other:'その他'};
const REG=[['hokkaido','北海道'],['tohoku','東北'],['kanto','関東'],['chubu','中部'],['kinki','近畿'],['chugoku','中国'],['shikoku','四国'],['kyushu','九州'],['okinawa','沖縄']];
function ensureUi(){
  if($('ixOverlay'))return;
  const css=document.createElement('style');css.textContent=`
#ixOverlay .modal{max-width:460px;padding:0;display:flex;flex-direction:column;max-height:88dvh;overflow:hidden;}
#ixOverlay .modal-h{padding:16px 18px 0;margin-bottom:12px;}
.ix-seg{display:flex;margin:0 18px 12px;padding:2px;border-radius:10px;background:var(--fill,rgba(118,118,128,.12));}
.ix-seg button{flex:1;height:32px;border:none;background:none;border-radius:8px;font:inherit;font-size:13px;font-weight:600;color:var(--fg);cursor:pointer;}
.ix-seg button.on{background:var(--surface,#fff);box-shadow:0 1px 3px rgba(0,0,0,.16);}
#ixBody{flex:1;overflow-y:auto;padding:0 18px 6px;-webkit-overflow-scrolling:touch;}
.ix-sh{font-size:11.5px;font-weight:700;color:var(--muted);letter-spacing:.04em;margin:12px 2px 6px;}
.ix-card{border-radius:12px;background:var(--fill,rgba(118,118,128,.1));overflow:hidden;}
.ix-row{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;font-size:14px;cursor:pointer;}
.ix-card .ix-row+.ix-row,.ix-card .ix-g+.ix-g{border-top:.5px solid var(--sep,var(--line));}
.ix-row input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--accent,#0a84ff);}
.ix-row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ix-row small{color:var(--muted);font-size:12.5px;font-variant-numeric:tabular-nums;}
.ix-x{border:none;background:none;color:var(--accent,#0a84ff);font:inherit;font-size:12.5px;font-weight:600;padding:8px 0 8px 6px;cursor:pointer;flex:none;}
.ix-items{border-top:.5px solid var(--sep,var(--line));max-height:260px;overflow-y:auto;}
.ix-items .ix-row{min-height:38px;padding-left:42px;font-size:13px;}
.ix-note{font-size:12px;color:var(--muted);line-height:1.55;margin:10px 2px 4px;}
.ix-chips{display:flex;flex-wrap:wrap;gap:6px;}
.ix-chips button{height:34px;padding:0 13px;border:none;border-radius:10px;background:var(--fill,rgba(118,118,128,.12));color:var(--fg);font:inherit;font-size:13px;font-weight:600;cursor:pointer;}
.ix-chips button.on{background:var(--accent,#0a84ff);color:#fff;}
.ix-chips .ix-all{min-width:72px;}
.ix-dpi{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.ix-dpi label{display:flex;align-items:center;gap:4px;font-size:13px;font-weight:600;color:var(--muted);margin-left:2px;}
.ix-dpi input{width:64px;height:34px;box-sizing:border-box;border:none;border-radius:10px;background:var(--fill,rgba(118,118,128,.12));color:var(--fg);font:inherit;font-size:14px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums;padding:0 4px;}
.ix-foot{padding:12px 18px calc(14px + env(safe-area-inset-bottom));display:flex;gap:8px;border-top:.5px solid var(--sep,var(--line));}
.ix-foot button{flex:1;height:46px;border:none;border-radius:12px;font:inherit;font-size:15px;font-weight:700;cursor:pointer;white-space:nowrap;padding:0 8px;}
@media(max-width:420px){.ix-foot button{font-size:14px;}.ix-foot .ix-go{flex:1.3;}}
.ix-go{background:var(--accent,#0a84ff);color:#fff;}.ix-go:disabled{opacity:.55;cursor:default;}
.ix-sub{background:var(--fill,rgba(118,118,128,.12));color:var(--fg);}
.ix-pv{position:relative;margin:0 18px 10px;height:168px;border-radius:12px;background:var(--fill,rgba(118,118,128,.12));display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none;}
.ix-pv img{max-width:calc(100% - 16px);max-height:calc(100% - 16px);display:block;box-shadow:0 1px 2px rgba(0,0,0,.2),0 4px 14px rgba(0,0,0,.16);background:#fff;}
.ix-pv.vw img{max-width:100%;max-height:100%;box-shadow:none;}
.ix-pv span{position:absolute;right:8px;bottom:7px;font-size:11px;font-weight:600;color:#fff;background:rgba(0,0,0,.5);padding:2px 7px;border-radius:6px;opacity:0;transition:opacity .2s;}
.ix-pv.ld span{opacity:1;}
@media(max-width:420px){.ix-pv{height:132px;}}
.ix-prev{display:block;width:100%;max-height:46dvh;object-fit:contain;border-radius:10px;background:var(--fill,#eee);margin:4px 0 8px;}
`;document.head.appendChild(css);
  const ov=document.createElement('div');ov.className='overlay';ov.id='ixOverlay';
  ov.innerHTML='<div class="modal" role="dialog" aria-label="画像出力"><div class="modal-h"><b>画像出力</b><button id="ixClose" aria-label="閉じる">✕</button></div><div class="ix-seg no-free" id="ixSeg"><button data-m="view">表示中の地図</button><button data-m="base">地図だけ</button></div><div class="ix-pv" id="ixPv" aria-label="プレビュー"><span>更新中</span></div><div id="ixBody"></div><div class="ix-foot" id="ixFoot"></div></div>';
  document.body.appendChild(ov);
  ov.addEventListener('click',e=>{if(e.target===ov&&!busy)close();});
  $('ixClose').onclick=()=>{if(!busy)close();};
  $('ixSeg').onclick=e=>{const b=e.target.closest('button');if(!b||busy)return;st.mode=b.dataset.m;saveSt();result=null;render();pv();};
  $('ixBody').addEventListener('click',onBody);$('ixBody').addEventListener('change',onBody);
}
function open(){
  if(FREE)st.mode='view';   // 無料版：「地図だけ」は、地図を新しく読み込む（回数を使う）ので出さない
  if(window.transitSearch&&transitSearch.noImg&&transitSearch.noImg()){setPlain();showStatus('列車の検索結果は、提供元の決まりで画像にできないため閉じました',false);hideStatusLater();}
  ensureUi();cat=buildCatalog();offSet=new Set();openG=new Set();result=null;live=[];$('ixPv').innerHTML='<span>更新中</span>';$('ixOverlay').classList.add('open');render();pv();}
function close(){$('ixOverlay').classList.remove('open');result=null;pvTok++;clearTimeout(pvTimer);restoreLive();}
const itemOn=(g,i)=>!offSet.has(g.key+'#'+i);
function render(){
  $('ixSeg').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.m===st.mode));$('ixSeg').style.display=result?'none':'';$('ixPv').style.display=result?'none':'';
  const body=$('ixBody'),foot=$('ixFoot');let h='';
  if(result){
    h=`<img class="ix-prev" src="${result.url}" alt="出力した画像">`+(result.share?'<div class="ix-note">「写真に保存」を押し、表示された一覧の「画像を保存」を選ぶと写真に入ります。</div>':'');
    body.innerHTML=h;
    foot.innerHTML=(result.share?'<button class="ix-go" id="ixShare">写真に保存</button>':'')+'<button class="ix-sub" id="ixDl">'+(result.share?'ファイルに保存':'もう一度保存')+'</button><button class="ix-sub" id="ixBack">戻る</button>';
    if(result.share)$('ixShare').onclick=shareResult;$('ixDl').onclick=()=>download(result.blob,result.name);$('ixBack').onclick=()=>{result=null;render();pv();};
    return;
  }
  if(st.mode==='view'){
    if(!cat.length)h='<div class="ix-note">選んで外せるもの（ピン・ルート・マップの編集など）は、いま地図に表示されていません。表示中の地図をそのまま画像にします。</div>';
    ['edit','pin','route','other'].forEach(s=>{const gs=cat.filter(g=>g.sect===s);if(!gs.length)return;
      h+=`<div class="ix-sh">${SECT[s]}</div><div class="ix-card">`;
      gs.forEach(g=>{const n=g.items.length,on=g.items.filter((_,i)=>itemOn(g,i)).length,ex=openG.has(g.key);
        h+=`<div class="ix-g"><label class="ix-row"><input type="checkbox" data-g="${esc(g.key)}"${on?' checked':''}${on&&on<n?' data-mix="1"':''}><span>${esc(g.name)}</span><small>${on<n?on+'/':''}${n}</small>${n>1?`<button type="button" class="ix-x" data-x="${esc(g.key)}">${ex?'閉じる':'個別に選ぶ'}</button>`:''}</label>`;
        if(ex&&n>1)h+='<div class="ix-items">'+g.items.map((it,i)=>`<label class="ix-row"><input type="checkbox" data-g="${esc(g.key)}" data-i="${i}"${itemOn(g,i)?' checked':''}><span>${esc(it.name)}</span></label>`).join('')+'</div>';
        h+='</div>';});
      h+='</div>';});
    h+=outUi();
  }else{
    const seg=(k,arr)=>'<div class="ix-chips">'+arr.map(([v,l])=>`<button type="button" data-${k}="${v}" class="${st[k]===v?'on':''}">${l}</button>`).join('')+'</div>';
    h+='<div class="ix-sh">地図の種類</div>'+seg('base',[['map','標準'],['road','道路'],['white','白地図'],['sat','航空']]);
    h+='<div class="ix-sh">範囲（地方は複数選べます）</div><div class="ix-chips"><button type="button" class="ix-all'+(st.regs.includes('all')?' on':'')+'" data-reg="all">全国</button>'+REG.map(([k,l])=>`<button type="button" data-reg="${k}" class="${st.regs.includes(k)?'on':''}">${l}</button>`).join('')+'</div>';
    h+='<div class="ix-sh">用紙</div>'+seg('paper',[['B5','B5'],['A4','A4'],['A3','A3']]);
    h+='<div class="ix-sh">向き</div>'+seg('orient',[['auto','自動'],['land','横'],['port','縦']]);
    h+='<div class="ix-sh">色</div>'+seg('color',[['color','カラー'],['mono','白黒']]);
    if(st.base==='map')h+='<div class="ix-sh">海</div>'+seg('sea',[['clear','透明'],['white','白'],['keep','そのまま']]);
    h+=outUi();
    h+='<div class="ix-note">'+(st.regs.includes('all')?'政令指定都市と大きな都市の名前を入れ、都道府県名は小さく添えます。南西諸島は右下の枠に入ります。':'都道府県名と市町村名を入れます。人口の多い順に、文字が重ならない範囲で入れます。')+'</div>';
  }
  body.innerHTML=h;
  body.querySelectorAll('input[data-mix]').forEach(i=>i.indeterminate=true);
  foot.innerHTML='<button class="ix-go" id="ixGo"'+(busy?' disabled':'')+'>'+(busy?'作成中…':'画像を作る')+'</button>';
  $('ixGo').onclick=run;
}
// 解像度と形式（どちらのモードでも）
function outSize(){
  if(st.mode==='view'){const el=$('map'),w=el?el.clientWidth:0,h=el?el.clientHeight:0;let sc=st.dpiV/96;if(w*h*sc*sc>PX_MAX)sc=Math.sqrt(PX_MAX/(w*h));return {W:Math.round(w*sc),H:Math.round(h*sc),dpi:Math.round(sc*96),sc};}
  const p=paperSize();return {W:p.W,H:p.H,dpi:Math.round(p.dpi)};}
function outUi(){
  const k=st.mode==='view'?'dpiV':'dpiB',v=st[k],o=outSize();
  let h='<div class="ix-sh">解像度</div><div class="ix-dpi"><div class="ix-chips">'+[72,150,300,450].map(d=>`<button type="button" data-dpi="${d}" class="${v===d?'on':''}">${d}</button>`).join('')+'</div>'
    +`<label><input type="number" id="ixDpi" min="${DPI_MIN}" max="${DPI_MAX}" step="1" inputmode="numeric" value="${v}" aria-label="解像度（dpi）">dpi</label></div>`;
  h+='<div class="ix-sh">形式</div><div class="ix-chips">'+[['png','PNG'],['jpg','JPG'],['pdf','PDF']].map(([f,l])=>`<button type="button" data-fmt="${f}" class="${st.fmt===f?'on':''}">${l}</button>`).join('')+'</div>';
  const notes=[`${o.W.toLocaleString()} × ${o.H.toLocaleString()} px`+(st.mode==='view'?'':`（${st.paper}・${o.dpi}dpi）`)];
  if(o.dpi<v)notes.push(`この端末で扱える大きさに合わせて ${o.dpi}dpi にします`);
  if(st.fmt!=='png'&&seaOn()&&st.sea==='clear')notes.push((st.fmt==='pdf'?'PDF':'JPG')+' は透明にできないため、海は白になります');
  if(st.fmt==='pdf')notes.push(st.mode==='view'?'PDF のページは、解像度どおりの大きさになります':'PDF のページは '+st.paper+' の大きさになります');
  return h+'<div class="ix-note">'+notes.join('。')+'</div>';}
function onBody(e){
  const t=e.target;if(busy)return;
  if(e.type==='click'){
    const x=t.closest('[data-x]');if(x){e.preventDefault();const k=x.dataset.x;openG.has(k)?openG.delete(k):openG.add(k);render();return;}
    const b=t.closest('button');if(!b)return;
    if(b.dataset.base){st.base=b.dataset.base;}
    else if(b.dataset.orient){st.orient=b.dataset.orient;}
    else if(b.dataset.paper){st.paper=b.dataset.paper;}
    else if(b.dataset.color){st.color=b.dataset.color;}
    else if(b.dataset.sea){st.sea=b.dataset.sea;}
    else if(b.dataset.dpi){st[st.mode==='view'?'dpiV':'dpiB']=clampDpi(b.dataset.dpi);saveSt();render();return;}
    else if(b.dataset.fmt){st.fmt=b.dataset.fmt;saveSt();render();pv();return;}
    else if(b.dataset.reg){const k=b.dataset.reg;
      if(k==='all')st.regs=['all'];
      else{let a=st.regs.filter(x=>x!=='all');a=a.includes(k)?a.filter(x=>x!==k):a.concat(k);st.regs=a.length?a:['all'];}}
    else return;
    saveSt();render();pv();return;
  }
  if(t.id==='ixDpi'){if(e.type!=='change')return;st[st.mode==='view'?'dpiV':'dpiB']=clampDpi(t.value);saveSt();render();return;}
  if(t.matches('input[data-g]')){const g=cat.find(x=>x.key===t.dataset.g);if(!g)return;
    if(t.dataset.i!=null){const k=g.key+'#'+t.dataset.i;t.checked?offSet.delete(k):offSet.add(k);}
    else g.items.forEach((_,i)=>{const k=g.key+'#'+i;t.checked?offSet.delete(k):offSet.add(k);});
    applyLive();render();pv();}
}

/* ---------- プレビュー（選ぶたびに小さく描き直す） ---------- */
function pv(){clearTimeout(pvTimer);const tok=++pvTok;const box=$('ixPv');if(box)box.classList.add('ld');pvTimer=setTimeout(()=>pvRun(tok),st.mode==='view'?350:500);}
async function pvRun(tok){
  const box=$('ixPv');if(!box||busy||result)return;
  try{
    await h2cLoad();let cv;
    if(st.mode==='view'){const el=$('map');if(live.length)await sleep(250);const sc=Math.min(1,560/Math.max(1,el.clientWidth));
      cv=await grabView(el,sc);stampView(cv,sc);}
    else cv=await renderBase(520);
    if(tok!==pvTok||result)return;
    if(st.mode!=='view'&&seaOn()&&st.sea==='clear'&&st.fmt==='png'){const c2=document.createElement('canvas');c2.width=cv.width;c2.height=cv.height;const x=c2.getContext('2d'),s=8;
      for(let yy=0;yy<c2.height;yy+=s)for(let xx=0;xx<c2.width;xx+=s){x.fillStyle=((xx+yy)/s)%2?'#e6e8eb':'#ffffff';x.fillRect(xx,yy,s,s);}x.drawImage(cv,0,0);cv=c2;}   // 透明はプレビューだけ市松模様で見せる
    const im=new Image();im.alt='プレビュー';im.src=cv.toDataURL('image/jpeg',.85);await im.decode().catch(()=>{});
    if(tok!==pvTok)return;box.classList.toggle('vw',st.mode==='view');box.innerHTML='<span>更新中</span>';box.insertBefore(im,box.firstChild);
  }catch(e){console.warn('imgx pv',e);}
  if(tok===pvTok)box.classList.remove('ld');
}

/* ---------- 保存・共有 ---------- */
function stamp(){const d=new Date(),z=n=>String(n).padStart(2,'0');return d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'_'+z(d.getHours())+z(d.getMinutes())+z(d.getSeconds());}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);}
async function shareResult(){
  try{await navigator.share({files:[result.file]});}
  catch(e){if(e&&e.name==='AbortError')return;download(result.blob,result.name);showStatus('共有できなかったため、ファイルとして保存しました',false);hideStatusLater();}
}
async function deliver(blob,name){
  const file=new File([blob],name,{type:blob.type});
  let share=false;try{share=TOUCH&&!!navigator.canShare&&navigator.canShare({files:[file]});}catch(e){}
  if(result&&result.url)URL.revokeObjectURL(result.url);
  result={blob,name,file,share,url:URL.createObjectURL(blob)};
  if(!share){download(blob,name);showStatus(blob.type==='application/pdf'?'PDF を保存しました':'画像を保存しました',false);hideStatusLater();}
  render();
}

/* ---------- 実行 ---------- */
async function run(){
  if(busy)return;busy=true;pvTok++;clearTimeout(pvTimer);render();showStatus('画像を作っています…',true);
  try{
    await h2cLoad();
    let blob;if(st.mode==='view')blob=await captureView();else{const cv=await renderBase();blob=await encode(cv,paperSize().dpi);}
    showStatus('画像ができました',false);hideStatusLater();
    busy=false;await deliver(blob,'tabimap_'+(st.mode==='view'?'':'map_')+stamp()+(blob.type==='application/pdf'?'.pdf':blob.type==='image/jpeg'?'.jpg':'.png'));
  }catch(e){console.warn('imgx',e);busy=false;showStatus('画像を作れませんでした（通信を確かめて、もう一度お試しください）',false);hideStatusLater();render();}
  busy=false;
}
// PNG／JPG にする。解像度（dpi）をファイルに書き込む（印刷やWordで用紙の大きさどおりに出るように）
async function encode(cv,dpi){
  if(st.fmt==='pdf'){const c=onWhite(cv);return toPdf(new Uint8Array(await (await canvasBlob(c,'image/jpeg',.95)).arrayBuffer()),c.width,c.height,dpi);}
  if(st.fmt==='jpg'){const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,c.width,c.height);x.drawImage(cv,0,0);   // JPG は透明にできないので白の上に重ねる
    return setDpi(await canvasBlob(c,'image/jpeg',.92),dpi);}
  return setDpi(await canvasBlob(cv),dpi);}
async function setDpi(blob,dpi){
  try{dpi=Math.round(dpi);const b=new Uint8Array(await blob.arrayBuffer());
    if(blob.type==='image/jpeg'){   // JFIF の密度（単位＝インチ）
      if(b[2]===0xFF&&b[3]===0xE0&&b[6]===0x4A&&b[7]===0x46&&b[8]===0x49&&b[9]===0x46){b[13]=1;b[14]=dpi>>8;b[15]=dpi&255;b[16]=dpi>>8;b[17]=dpi&255;return new Blob([b],{type:blob.type});}
      return blob;}
    // PNG：IHDR の後ろに pHYs を入れる（すでにあれば入れ替える）
    const ppm=Math.round(dpi/0.0254),dv=new DataView(b.buffer);let o=8,phys=-1,end=0;
    while(o<b.length){const len=dv.getUint32(o),ty=String.fromCharCode(b[o+4],b[o+5],b[o+6],b[o+7]);if(ty==='IHDR')end=o+12+len;if(ty==='pHYs'){phys=o;break;}if(ty==='IDAT')break;o+=12+len;}
    const ch=new Uint8Array(21),cv2=new DataView(ch.buffer);cv2.setUint32(0,9);ch.set([0x70,0x48,0x59,0x73],4);cv2.setUint32(8,ppm);cv2.setUint32(12,ppm);ch[16]=1;cv2.setUint32(17,crc32(ch.subarray(4,17)));
    const out=phys>=0?[b.subarray(0,phys),ch,b.subarray(phys+21)]:[b.subarray(0,end),ch,b.subarray(end)];
    return new Blob(out,{type:'image/png'});
  }catch(e){return blob;}}
function onWhite(cv){const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,c.width,c.height);x.drawImage(cv,0,0);return c;}
// PDF：JPEG を1ページに貼る（ページの大きさ＝画素数÷解像度。用紙を選んだときはその用紙の大きさ）。外部のライブラリは使わない
function toPdf(jpg,w,h,dpi){
  const pw=(w*72/dpi).toFixed(2),ph=(h*72/dpi).toFixed(2),enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const put=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);len+=b.length;};
  const obj=(n,body,stream)=>{offs[n]=len;put(n+' 0 obj\n'+body);if(stream){put('\nstream\n');put(stream);put('\nendstream');}put('\nendobj\n');};
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const cs='q '+pw+' 0 0 '+ph+' 0 0 cm /Im0 Do Q';
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw+' '+ph+'] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>');
  obj(4,'<< /Length '+cs.length+' >>',enc.encode(cs));
  obj(5,'<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>',jpg);
  obj(6,'<< /Title (tabimap) /Producer (tabimap) >>');
  const x=len;let t='xref\n0 7\n0000000000 65535 f \n';for(let n=1;n<=6;n++)t+=String(offs[n]).padStart(10,'0')+' 00000 n \n';
  put(t+'trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n'+x+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});}
let CRC=null;
function crc32(a){if(!CRC){CRC=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC[n]=c>>>0;}}
  let c=0xFFFFFFFF;for(let i=0;i<a.length;i++)c=CRC[(c^a[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
const canvasBlob=(cv,type,q)=>new Promise((ok,ng)=>cv.toBlob(b=>b?ok(b):ng(new Error('blob')),type||'image/png',q));
// 地図の区画（画像）がそろうまで待つ：読み込み済みの枚数が1秒ほど増えなくなったら終わり（読めない画像が混じっても待ち続けない）
async function settleTiles(el,ms){const t0=Date.now();let last=-1,ok=0;
  while(Date.now()-t0<ms){const ims=[...el.querySelectorAll('img')],done=ims.filter(i=>i.complete&&i.naturalWidth>0).length;
    if(done>0&&done===last&&(done===ims.length||ok>=1)){if(++ok>=4)break;}else ok=0;last=done;await sleep(250);}}
async function waitImgs(el,ms){for(let k=0;k<ms/100&&![...el.querySelectorAll('img')].every(i=>i.complete);k++)await sleep(100);}
const ignore=e=>e.tagName==='IFRAME'||IMG_SKIP.test(typeof e.className==='string'?e.className:'')||(e.tagName==='BUTTON'&&/キーボード|ショートカット/.test(e.textContent||''));

// 表示中の地図を写す。倍率が半端だと、地図の区画のつなぎ目に細い線が出るので、整数倍で写してから目的の大きさに縮める（大きすぎるときはそのままの倍率）
async function grabView(el,sc){
  const w=el.clientWidth,h=el.clientHeight,up=Math.max(1,Math.ceil(sc-.001)),k=w*h*up*up<=PX_MAX?up:sc;
  const cv=await html2canvas(el,{useCORS:true,allowTaint:false,backgroundColor:getComputedStyle(el).backgroundColor||'#ffffff',scale:k,logging:false,ignoreElements:ignore,onclone:doc=>imgPrepClone(doc,k,'map')});
  if(k===sc)return cv;
  const o=document.createElement('canvas');o.width=Math.round(w*sc);o.height=Math.round(h*sc);const x=o.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.setTransform(1,0,0,1,0,0);x.drawImage(cv,0,0,o.width,o.height);return o;
}
// 表示中の地図：選ばなかったものを隠して写す
async function captureView(){   // 外したものは画面を開いている間すでに隠してある（閉じると元に戻る）
  const el=$('map');
  {
    if(live.length)await sleep(450);
    if(imgMoving)await new Promise(r=>{google.maps.event.addListenerOnce(map,'idle',r);setTimeout(r,4000);});
    await waitImgs(el,4000);
    const sc=outSize().sc;
    const cv=await grabView(el,sc);
    stampView(cv,sc);
    return await encode(cv,sc*96);
  }
}

/* ---------- 地図だけ ---------- */
/* 外海を透明／白にする（「地図だけ」×「標準」のときだけ）
   水面を SEA_KEY の色で描かせ、写したあと次の手順で「外海」だけを消す：
   ①水面の画素を見分ける ②陸からの距離を測る ③陸から数画素以上離れていて画像の端につながる水面＝海の芯
   ④芯から水面づたいに広げた所までを海とする（陸のふち近くの海も含めるため）。
   海は湾・海峡・瀬戸内海も含めて一律に消す（2026-12-17 方針変更）。細い川の線は芯が通れないので、川でしか海とつながらない湖は色が残る。 */
const SEA_KEY='#9fcdf4',SEA_RGB=[0x9f,0xcd,0xf4];
const seaOn=()=>st.mode!=='view'&&st.base==='map'&&st.sea!=='keep';
function clearSea(cv,mode){
  const W=cv.width,H=cv.height,N=W*H,c=cv.getContext('2d'),img=c.getImageData(0,0,W,H),a=img.data;
  const T=Math.max(3,Math.round(Math.min(cv.width,cv.height)/600));   // 芯の太さ（画素）。川の線より太く、湾の口より細く
  const water=new Uint8Array(N);
  // 海の上に引かれる都道府県境（灰色の線）は水面として扱う（陸とみなすと外海の判定がそこで止まる）。線の色と水面の色を結ぶ線分の近くの色＝線
  const G=[0x6b,0x72,0x80],V=[SEA_RGB[0]-G[0],SEA_RGB[1]-G[1],SEA_RGB[2]-G[2]],VV=V[0]*V[0]+V[1]*V[1]+V[2]*V[2];
  for(let i=0,j=0;i<N;i++,j+=4){const R=a[j],Gg=a[j+1],B=a[j+2];
    if(a[j+3]<200){water[i]=3;continue;}   // 地図タイルの継ぎ目にできる透明な隙間（陸とみなすと外海の判定がタイルの格子で止まる）
    if(Math.abs(R-SEA_RGB[0])+Math.abs(Gg-SEA_RGB[1])+Math.abs(B-SEA_RGB[2])<30){water[i]=1;continue;}
    if(B-R>35&&B>=Gg-6){water[i]=2;continue;}   // 青みの強い画素（海上の境界線・タイルの継ぎ目の濃い線・海岸の混ざり）も水面として扱う。陸の色（ベージュ・緑・灰・白・道路の黄）には当たらない
    const u=((R-G[0])*V[0]+(Gg-G[1])*V[1]+(B-G[2])*V[2])/VV;if(u<-0.05||u>1.05)continue;
    const dr=R-G[0]-u*V[0],dg=Gg-G[1]-u*V[1],db=B-G[2]-u*V[2];if(dr*dr+dg*dg+db*db<15*15)water[i]=2;}
  const INF=65535,dist=new Uint16Array(N).fill(INF),q=new Int32Array(N);let qh=0,qt=0;
  for(let i=0;i<N;i++)if(!water[i]){dist[i]=0;q[qt++]=i;}
  const DX=[-1,1,0,0,-1,1,-1,1],DY=[0,0,-1,1,-1,-1,1,1];
  const each=(i,fn)=>{const x=i%W,y=(i-x)/W;for(let n=0;n<8;n++){const nx=x+DX[n],ny=y+DY[n];if(nx>=0&&nx<W&&ny>=0&&ny<H)fn(ny*W+nx);}};
  let cur=0;const f2=k=>{if(dist[k]>cur){dist[k]=cur;q[qt++]=k;}};
  while(qh<qt){const i=q[qh++];cur=dist[i]+1;if(cur>T+1)continue;each(i,f2);}   // ②陸からの距離（T+1まで測れば足りる）
  const sea=new Uint8Array(N);qh=qt=0;
  const seed=i=>{if(water[i]&&dist[i]>T&&!sea[i]){sea[i]=1;q[qt++]=i;}};
  for(let x=0;x<W;x++){seed(x);seed(N-W+x);}for(let y=0;y<H;y++){seed(y*W);seed(y*W+W-1);}
  const f3=k=>{if(water[k]&&dist[k]>T&&!sea[k]){sea[k]=1;q[qt++]=k;}};
  while(qh<qt)each(q[qh++],f3);   // ③外海の芯
  const g=new Uint16Array(N);qh=0;const core=qt;for(let k=0;k<core;k++)g[q[k]]=1;
  let gd=0;const f4=k=>{if(water[k]&&!sea[k]){sea[k]=1;g[k]=gd;q[qt++]=k;}};
  while(qh<qt){const i=q[qh++];gd=g[i]+1;if(gd>T+2)continue;each(i,f4);}   // ④芯から水面づたいに広げる
  // 陸のふちの、水と陸が混ざった画素：外海に接していれば水の色を抜いて陸の色に寄せる
  for(let i=0;i<N;i++){
    if(sea[i]){const j=i*4;if(mode==='white'){a[j]=a[j+1]=a[j+2]=255;a[j+3]=255;}else a[j+3]=0;continue;}
    if(water[i])continue;
    const x=i%W;if(!((x>0&&sea[i-1])||(x<W-1&&sea[i+1])||(i>=W&&sea[i-W])||(i<N-W&&sea[i+W])))continue;
    const j=i*4,s=Math.abs(a[j]-SEA_RGB[0])+Math.abs(a[j+1]-SEA_RGB[1])+Math.abs(a[j+2]-SEA_RGB[2]);
    if(s<110){if(mode==='white'){a[j]=Math.round((a[j]+255)/2);a[j+1]=Math.round((a[j+1]+255)/2);a[j+2]=Math.round((a[j+2]+255)/2);}else a[j+3]=Math.round(255*Math.min(1,s/110));}
  }
  c.putImageData(img,0,0);
}
/* 見本（マスク）で外海を消す（2026-12-18〜）：同じ地図を「陸＝黒・水面＝SEA_KEY」だけで描き直して写し、
   その画素で水面の割合 f（0〜1、海岸の中間色も割合で分かる）を測る。色を推し量る clearSea より海岸線が正確で、陸が削れず海も残らない。
   外海の決め方：画像の端の広い水面（陸から T 画素より離れた所）から水面づたいに広げる。細い水面（陸から T 画素以内）は続けて L＝6T 画素まで
   しか進めない。海峡は短いので通り抜けて瀬戸内海などにも届き、川は長いので途中で止まる（川でしかつながらない湖は残る）。
   消すとき：海の画素と、その2画素以内の海岸の画素は「元の色＝陸の色×(1−f)＋水の色×f」から陸の色を取り出し、透明度（白なら白との混ぜ具合）を f で決める。 */
const MASK_STYLE=[{stylers:[{visibility:'off'}]},{featureType:'landscape',elementType:'geometry',stylers:[{visibility:'on'},{color:'#000000'}]},{featureType:'water',elementType:'geometry',stylers:[{visibility:'on'},{color:SEA_KEY}]}];
function clearSeaMask(cv,mk,mode){
  const W=cv.width,H=cv.height,N=W*H,c=cv.getContext('2d'),img=c.getImageData(0,0,W,H),a=img.data,m=mk.getContext('2d').getImageData(0,0,W,H).data;
  const T=Math.max(3,Math.round(Math.min(W,H)/600));
  const f=new Float32Array(N),water=new Uint8Array(N);
  for(let i=0,j=0;i<N;i++,j+=4){
    if(m[j+3]<200){f[i]=1;water[i]=3;continue;}   // タイルの継ぎ目の透明な隙間：つながりを切らないよう水面扱い（色は元のまま）
    let v=Math.max(0,Math.min(1,(m[j]/SEA_RGB[0]+m[j+1]/SEA_RGB[1]+m[j+2]/SEA_RGB[2])/3));
    if(v<0.5&&Math.abs(a[j]-SEA_RGB[0])+Math.abs(a[j+1]-SEA_RGB[1])+Math.abs(a[j+2]-SEA_RGB[2])<8)v=1;   // 見本は陸でも元の地図が水の色そのもの＝見本の区画の読み込みずれ。水面とみなす
    f[i]=v;if(v>=0.5)water[i]=1;}
  const INF=65535,dist=new Uint16Array(N).fill(INF),q=new Int32Array(N);let qh=0,qt=0;
  for(let i=0;i<N;i++)if(!water[i]){dist[i]=0;q[qt++]=i;}
  const DX=[-1,1,0,0,-1,1,-1,1],DY=[0,0,-1,1,-1,-1,1,1];
  const each=(i,fn)=>{const x=i%W,y=(i-x)/W;for(let n=0;n<8;n++){const nx=x+DX[n],ny=y+DY[n];if(nx>=0&&nx<W&&ny>=0&&ny<H)fn(ny*W+nx);}};
  let cur=0;const fd=k=>{if(dist[k]>cur){dist[k]=cur;q[qt++]=k;}};
  while(qh<qt){const i=q[qh++];cur=dist[i]+1;if(cur>T+1)continue;each(i,fd);}
  // 外海：画像の端の広い水面から、水面づたいに広げる。陸から T 画素以内の「細い水面」は続けて L 画素までしか進めない
  // （海峡は短いので通り抜けて先の広い海＝瀬戸内海などへ届く。川は長いので途中で止まり、川でつながる湖は残る）
  const L=T*6,bud=new Int16Array(N).fill(-1),sea=new Uint8Array(N);qh=qt=0;
  const wide=k=>dist[k]>T;
  const seed=i=>{if(water[i]&&wide(i)&&bud[i]<L){bud[i]=L;q[qt++]=i;}};
  for(let x=0;x<W;x++){seed(x);seed(N-W+x);}for(let y=0;y<H;y++){seed(y*W);seed(y*W+W-1);}
  let h2=0,cnt=qt;   // q をそのまま輪の形の待ち行列に使う（同じ画素が残りの歩数を増やして入り直すことがある）
  let pb=0;const fb=k=>{if(!water[k])return;const nb=wide(k)?L:pb-1;if(nb>bud[k]&&cnt<N){bud[k]=nb;q[(h2+cnt)%N]=k;cnt++;}};
  while(cnt>0){const i=q[h2];h2=(h2+1)%N;cnt--;pb=bud[i];if(pb<=0&&!wide(i))continue;each(i,fb);}
  for(let k=0;k<N;k++)if(bud[k]>=0)sea[k]=1;
  // 海の近く（2画素以内）
  const near=new Uint8Array(N);qh=qt=0;for(let i=0;i<N;i++)if(sea[i]){near[i]=1;q[qt++]=i;}
  const fn=k=>{if(!near[k]){near[k]=near[cur]+1;q[qt++]=k;}};
  while(qh<qt){cur=q[qh++];if(near[cur]>=3)continue;each(cur,fn);}
  for(let i=0;i<N;i++){
    if(!near[i]||water[i]===3&&!sea[i])continue;
    const j=i*4;let v=sea[i]?Math.max(f[i],water[i]===3?1:0):f[i];if(!sea[i]&&water[i])continue;   // 海につながらない水面（湖）はそのまま
    if(v<=0.02)continue;
    if(v>=0.97){if(mode==='white'){a[j]=a[j+1]=a[j+2]=255;a[j+3]=255;}else a[j+3]=0;continue;}
    const k=1-v;for(let t=0;t<3;t++)a[j+t]=Math.max(0,Math.min(255,Math.round((a[j+t]-SEA_RGB[t]*v)/k)));   // 水の色を抜いて陸の色に
    if(mode==='white'){for(let t=0;t<3;t++)a[j+t]=Math.round(a[j+t]*k+255*v);}else a[j+3]=Math.round(a[j+3]*k);
  }
  c.putImageData(img,0,0);
}
// 見本と元の地図の食い違い：32画素の区画ごとに「見本は水なのに元は陸の色（緑・黄土）」の画素が3割を超える区画があれば、見本の区画がまだ描き変わっていない
function maskBad(cv,mk){
  const W=cv.width,H=cv.height,a=cv.getContext('2d').getImageData(0,0,W,H).data,m=mk.getContext('2d').getImageData(0,0,W,H).data,B=32;
  for(let by=0;by+B<=H;by+=B)for(let bx=0;bx+B<=W;bx+=B){let n=0;
    for(let y=by;y<by+B;y+=2)for(let x=bx;x<bx+B;x+=2){const j=(y*W+x)*4;if(m[j+3]<200)continue;
      const mw=(m[j]/SEA_RGB[0]+m[j+1]/SEA_RGB[1]+m[j+2]/SEA_RGB[2])/3>0.9,land=(a[j+1]-a[j+2]>15)||(a[j]-a[j+2]>20);if(mw&&land)n++;}
    if(n>B*B/4*0.3)return true;}
  return false;
}
function mainBad(cv,mk){   // 見本は陸なのに元の地図が水の色そのもの、の画素が3割を超える32画素の区画がある
  const W=cv.width,H=cv.height,a=cv.getContext('2d').getImageData(0,0,W,H).data,m=mk.getContext('2d').getImageData(0,0,W,H).data,B=32;
  for(let by=0;by+B<=H;by+=B)for(let bx=0;bx+B<=W;bx+=B){let n=0;
    for(let y=by;y<by+B;y+=2)for(let x=bx;x<bx+B;x+=2){const j=(y*W+x)*4;if(m[j+3]<200)continue;
      if((m[j]/SEA_RGB[0]+m[j+1]/SEA_RGB[1]+m[j+2]/SEA_RGB[2])/3<0.1&&Math.abs(a[j]-SEA_RGB[0])+Math.abs(a[j+1]-SEA_RGB[1])+Math.abs(a[j+2]-SEA_RGB[2])<8)n++;}
    if(n>B*B/4*0.3)return true;}
  return false;
}
async function shootMask(m,div,W,H,scale,quick,cv){
  const done=new Promise(r=>{let d=false;const fin=()=>{if(!d){d=true;r();}};google.maps.event.addListenerOnce(m,'tilesloaded',fin);setTimeout(fin,quick?4000:15000);});
  m.__masked=true;m.setOptions({styles:MASK_STYLE});await done;await sleep(quick?200:500);
  await waitImgs(div,quick?2500:8000);await settleTiles(div,quick?4000:12000);await sleep(quick?150:600);   // 区画の切り替え（ふわっと出る効果）が終わるのを待つ
  let mk=await grabMask(div,W,H,scale);
  for(let t=0;t<(quick?1:3)&&cv&&mk.width===cv.width&&maskBad(cv,mk);t++){await sleep(1200);await settleTiles(div,4000);mk=await grabMask(div,W,H,scale);}   // 食い違えば撮り直す
  return mk;
}
function grabMask(div,W,H,scale){
  return html2canvas(div,{useCORS:true,allowTaint:false,backgroundColor:null,scale,logging:false,width:W,height:H,windowWidth:Math.max(W,innerWidth),windowHeight:Math.max(H,innerHeight),
    ignoreElements:e=>e.tagName==='IFRAME'||(e.tagName==='BUTTON'&&/キーボード|ショートカット/.test(e.textContent||'')),onclone:doc=>imgPrepClone(doc,scale,div.id)});
}
// [北端緯度, 西端経度, 南端緯度, 東端経度] ではなく [南, 西, 北, 東]
const RB={hokkaido:[41.33,139.3,45.56,145.85],tohoku:[36.78,139.1,41.58,142.1],kanto:[34.88,138.4,37.18,140.92],chubu:[34.55,135.45,38.58,139.95],kinki:[33.42,134.25,35.8,136.99],
  chugoku:[33.72,130.85,36.36,134.48],shikoku:[32.7,132.0,34.5,134.82],kyushu:[30.2,128.55,34.72,132.1],okinawa:[24.0,122.9,27.95,131.35]};
const NATION=[30.2,128.55,45.56,145.85],NANSEI=[24.0,122.9,28.6,131.35];
// 都道府県：名前・ラベル位置（本土側の面の重心）・人口（2020年国勢調査、千人）
const PREF=[['北海道',43.384,142.572,5225],['青森県',40.784,140.829,1238],['岩手県',39.597,141.36,1211],['宮城県',38.45,140.924,2302],['秋田県',39.753,140.405,960],['山形県',38.45,140.1,1068],['福島県',37.382,140.223,1833],
  ['茨城県',36.31,140.316,2867],['栃木県',36.693,139.816,1933],['群馬県',36.508,138.982,1939],['埼玉県',36.0,139.344,7345],['千葉県',35.517,140.201,6284],['東京都',35.715,139.434,14048],['神奈川県',35.417,139.335,9237],
  ['新潟県',37.485,138.956,2201],['富山県',36.639,137.265,1035],['石川県',36.767,136.768,1133],['福井県',35.85,136.225,767],['山梨県',35.616,138.608,810],['長野県',36.136,138.043,2048],['岐阜県',35.781,137.054,1979],['静岡県',35.02,138.327,3633],['愛知県',35.038,137.211,7542],
  ['三重県',34.518,136.378,1770],['滋賀県',35.219,136.135,1414],['京都府',35.256,135.441,2578],['大阪府',34.626,135.509,8838],['兵庫県',35.094,134.824,5465],['奈良県',34.319,135.869,1324],['和歌山県',33.914,135.504,923],
  ['鳥取県',35.363,133.849,553],['島根県',35.015,132.525,671],['岡山県',34.906,133.812,1888],['広島県',34.627,132.787,2800],['山口県',34.211,131.552,1342],['徳島県',33.92,134.238,720],['香川県',34.215,133.973,950],['愛媛県',33.606,132.851,1335],['高知県',33.426,133.367,692],
  ['福岡県',33.525,130.665,5135],['佐賀県',33.287,130.116,811],['長崎県',32.947,129.924,1312],['熊本県',32.647,130.831,1738],['大分県',33.203,131.429,1124],['宮崎県',32.195,131.298,1070],['鹿児島県',31.637,130.63,1588],['沖縄県',26.495,127.959,1467]];
let placesP=null;
// 全国図に載せる都市：政令指定都市＋東京（23区）と、三大都市圏の外の人口40万人以上の市（人口は千人）
const CITY1=[['東京',35.6812,139.7671,9733],['横浜',35.4503,139.6344,3777],['大阪',34.6938,135.5015,2691],['名古屋',35.1851,136.8998,2236],['札幌',43.0619,141.3543,1973],['福岡',33.5899,130.4018,1612],['川崎',35.5307,139.7038,1538],['神戸',34.6932,135.1944,1537],['京都',35.0116,135.7681,1475],['広島',34.3917,132.4518,1201],['さいたま',35.8616,139.6456,1182],['仙台',38.2678,140.8691,1094],['千葉',35.6071,140.1063,975],['北九州',33.883,130.8749,939],['堺',34.5737,135.4829,839],['新潟',37.9164,139.0365,812],['浜松',34.711,137.7259,797],['熊本',32.8034,130.7083,739],['相模原',35.5715,139.3731,725],['岡山',34.6554,133.9195,719],['静岡',34.9752,138.3832,706]];
const CITY2=[['鹿児島',31.5968,130.5572,593],['姫路',34.8154,134.6855,536],['宇都宮',36.555,139.8829,519],['松山',33.8395,132.7654,511],['倉敷',34.5851,133.772,477],['大分',33.2394,131.6097,476],['金沢',36.5616,136.6569,466],['福山',34.4857,133.3623,461],['高松',34.3426,134.0465,427],['富山',36.6958,137.2136,421],['長崎',32.7502,129.8781,409],['岐阜',35.4231,136.7628,404],['宮崎',31.9076,131.4204,401]];
function cityLabels(L,px,unit,list,big){   // 点＋都市名（大きい順に置き、重なるものは省く）
  list.slice().sort((a,b)=>b[3]-a[3]).forEach(([n,la,ln,pop])=>{const [x,y]=px(la,ln);
    const fs=Math.round((big?(30+15*Math.sqrt(pop/9733)):25)*unit),r=(big?(pop>=2000?8:6.5):5)*unit;
    L.point(n,x,y,fs,r,big?0:1,{wt:big?(pop>=1000?800:700):600,ls:.03});});
}
const loadPlaces=()=>placesP||(placesP=fetch('jp-places.json?v=1').then(r=>{if(!r.ok)throw new Error('places');return r.json();}).catch(e=>{placesP=null;throw e;}));
const wx=lng=>(lng+180)/360,wy=lat=>{const s=Math.sin(lat*Math.PI/180);return .5-Math.log((1+s)/(1-s))/(4*Math.PI);};
/* 縮尺・方位（右下に極小で）
   mpp＝画像1画素あたりの実距離（m）、u＝大きさの単位（画面の1px相当）、rot＝北の向き（度・時計回り） */
function scaleNorth(ctx,W,H,mpp,u,o){
  if(!(mpp>0&&isFinite(mpp)))return;o=o||{};
  const maxM=52*u*mpp,p=Math.pow(10,Math.floor(Math.log10(maxM)));let m=p;for(const k of [5,2,1])if(k*p<=maxM){m=k*p;break;}
  const len=m/mpp,lab=m>=1000?(m/1000).toLocaleString('ja-JP')+' km':m+' m';
  const fs=7.5*u,pad=3*u,nw=8*u,gap=5*u;
  ctx.save();ctx.setTransform(1,0,0,1,0,0);   // html2canvas は拡大の設定を残したまま返すので、元に戻してから描く
  ctx.font=`700 ${fs}px ${FONT}`;const tw=ctx.measureText(lab).width,bw=Math.max(len,tw);
  const pw=pad+bw+gap+nw+pad,ph=pad+fs+1.5*u+2.6*u+pad,x0=W-(o.right!=null?o.right:6*u)-pw,y0=H-(o.bottom!=null?o.bottom:6*u)-ph,r=2.5*u;
  ctx.beginPath();ctx.moveTo(x0+r,y0);ctx.arcTo(x0+pw,y0,x0+pw,y0+ph,r);ctx.arcTo(x0+pw,y0+ph,x0,y0+ph,r);ctx.arcTo(x0,y0+ph,x0,y0,r);ctx.arcTo(x0,y0,x0+pw,y0,r);ctx.closePath();
  ctx.fillStyle='rgba(255,255,255,.82)';ctx.fill();
  const ink='#1d2025',bx=x0+pad+(bw-len)/2,by=y0+pad+fs+1.5*u,bh=2.6*u;
  ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText(lab,bx+len/2,y0+pad);
  ctx.fillRect(bx,by,len/2,bh);ctx.lineWidth=Math.max(1,.8*u);ctx.strokeStyle=ink;ctx.strokeRect(bx,by,len,bh);
  // 方位（北）：N と矢じり。地図が回っていれば一緒に回す
  ctx.translate(x0+pw-pad-nw/2,y0+ph/2);ctx.rotate((o.rot||0)*Math.PI/180);
  const hh=ph/2-pad*.6;ctx.font=`800 ${6.5*u}px ${FONT}`;ctx.textBaseline='top';ctx.fillText('N',0,-hh);
  const t=-hh+6.8*u,b=hh,w=3*u;
  ctx.beginPath();ctx.moveTo(0,t);ctx.lineTo(-w,b);ctx.lineTo(0,b-1.6*u);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(0,t);ctx.lineTo(w,b);ctx.lineTo(0,b-1.6*u);ctx.closePath();ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=Math.max(1,.6*u);ctx.lineJoin='round';ctx.stroke();
  ctx.restore();}
// 表示中の地図の縮尺（1px あたり m）と回転
function viewScale(){const c=map.getCenter(),z=map.getZoom();const h=(map.getHeading&&map.getHeading())||0;
  return {mpp:156543.03392*Math.cos(c.lat()*Math.PI/180)/Math.pow(2,z),rot:-h};}
function stampView(cv,sc){try{const v=viewScale();scaleNorth(cv.getContext('2d'),cv.width,cv.height,v.mpp/sc,sc,{rot:v.rot,bottom:18*sc,right:6*sc});}catch(e){}
  try{const o=logoAt($('map'),sc)||{};o.road=!!window.roadSearch&&roadSearch.exportList().some((r,i)=>itemOn({key:'road'},i)&&r.objs.some(l=>l.getVisible()));credit(cv.getContext('2d'),cv.width,cv.height,sc,o);}catch(e){}}
/* クレジット（左下に極小で）：黒地に白字で「たびマップ」と出力した日時。Google のロゴの右隣に置く */
function logoAt(root,sc){   // 地図の左下にある Google のロゴの位置（画像の画素で）
  try{const im=root&&root.querySelector('img[alt="Google"]');if(!im)return null;const r=im.getBoundingClientRect(),R=root.getBoundingClientRect();
    if(!(r.width>0&&r.height>0))return null;return {left:(r.right-R.left)*sc+4*sc,midB:(R.bottom-(r.top+r.bottom)/2)*sc};}catch(e){return null;}}
function credit(ctx,W,H,u,o){
  o=o||{};const d=new Date(),z=n=>String(n).padStart(2,'0');
  const s='たびマップ  '+d.getFullYear()+'/'+z(d.getMonth()+1)+'/'+z(d.getDate())+' '+z(d.getHours())+':'+z(d.getMinutes())+(o.road?'  道路の線 © OpenStreetMap contributors':'');
  const fs=5.5*u,px=2*u,py=1.1*u;
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.font=`600 ${fs}px ${FONT}`;
  const w=ctx.measureText(s).width+px*2,h=fs+py*2,x=o.left!=null?o.left:6*u,y=o.midB!=null?H-o.midB-h/2:H-(o.bottom!=null?o.bottom:6*u)-h;
  ctx.fillStyle='rgba(0,0,0,.82)';ctx.fillRect(x,y,w,h);
  ctx.fillStyle='#fff';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(s,x+px,y+h/2+.3*u);
  ctx.restore();}
const FONT='"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif';
function styleFor(base){
  const off=[{elementType:'labels',stylers:[{visibility:'off'}]},{featureType:'poi',stylers:[{visibility:'off'}]},{featureType:'transit.station',stylers:[{visibility:'off'}]}];
  const pref=[{featureType:'administrative.province',elementType:'geometry.stroke',stylers:[{visibility:'on'},{color:base==='white'?'#4b5563':'#6b7280'},{weight:1.3}]},{featureType:'administrative.country',elementType:'geometry.stroke',stylers:[{visibility:'on'},{color:'#6b7280'},{weight:1.2}]},{featureType:'administrative.locality',elementType:'geometry.stroke',stylers:[{visibility:'off'}]}];
  if(base==='white')return WHITE_STYLE.concat(off,pref);
  if(base==='road')return ROAD_STYLE.concat(off,pref);
  if(seaOn())return off.concat(pref.filter(s=>s.featureType!=='administrative.country'),[{featureType:'water',elementType:'geometry',stylers:[{color:SEA_KEY}]}]);   // 外海を消す：水面を決まった色に（国境線は海上に引かれるので消す）
  return off.concat(pref);
}
// 範囲を指定の大きさの画像に、地図（文字なし）を写す。戻り値：{cv, px(lat,lng)→[x,y]}
const pvMaps={};
async function shootMap(b,outW,outH,base,reuse){
  const [s,w,n,e]=b,TW=outW/2,TH=outH/2,bw=(wx(e)-wx(w))*256,bh=(wy(s)-wy(n))*256;
  const zf=Math.log2(Math.min(TW/bw,TH/bh)),z=Math.min(17,Math.ceil(zf-0.15)),k=Math.pow(2,z-zf);
  const W=Math.round(TW*k),H=Math.round(TH*k),scale=outW/W;
  const cx=(wx(w)+wx(e))/2,cy=(wy(n)+wy(s))/2;
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*cy)))*180/Math.PI,lng=cx*360-180;
  const P=reuse&&pvMaps[reuse];let div;
  const opt={center:{lat,lng},zoom:z,mapTypeId:base==='sat'?'satellite':'roadmap',styles:base==='sat'?[]:styleFor(base)};
  if(P){div=P.div;div.style.width=W+'px';div.style.height=H+'px';}
  else{div=document.createElement('div');div.id='ixMap'+Math.random().toString(36).slice(2,7);
    div.style.cssText=`position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:-10;pointer-events:none;`;document.body.appendChild(div);}
  try{
    let m;
    if(P){m=P.m;const wasMask=!!m.__masked;m.__masked=false;
      const idle=new Promise(r=>{let d=false;const fin=()=>{if(!d){d=true;r();}};google.maps.event.addListenerOnce(m,wasMask?'tilesloaded':'idle',fin);setTimeout(fin,wasMask?5000:2500);});
      m.setOptions(opt);await idle;await sleep(250);if(wasMask)await settleTiles(div,4000);}   // 前回が見本（マスク）の色なら、区画が描き直されるまで待つ   // プレビュー：同じ地図を動かして使う（毎回地図を作らない）
    else{if(typeof capAdd==='function')capAdd('map');m=new google.maps.Map(div,Object.assign(opt,{disableDefaultUI:true,keyboardShortcuts:false,clickableIcons:false,gestureHandling:'none',backgroundColor:base==='sat'?'#0b1d2a':base==='white'?'#dfe5ec':base==='road'?'#cfe2f0':seaOn()?SEA_KEY:'#aadaff'}));if(typeof gmAdd==='function')gmAdd('map');
      if(reuse)pvMaps[reuse]={div,m};
      await new Promise(r=>{let done=false;const fin=()=>{if(!done){done=true;r();}};google.maps.event.addListenerOnce(m,'tilesloaded',fin);setTimeout(fin,reuse?4000:20000);});
      await sleep(reuse?150:400);}
    await waitImgs(div,reuse?2500:8000);
    if(!reuse)await settleTiles(div,12000);
    let cv=await grabMask(div,W,H,scale);
    const f=256*Math.pow(2,z)*scale;
    const px=(la,ln)=>[(wx(ln)-cx)*f+cv.width/2,(wy(la)-cy)*f+cv.height/2];
    if(seaOn()&&base==='map'){
      let mk=null;try{mk=await shootMask(m,div,W,H,scale,!!reuse,cv);
        for(let t=0;t<(reuse?0:2)&&mk&&mk.width===cv.width&&mainBad(cv,mk);t++){   // 元の地図に読み込めていない区画（水の色のまま）があれば、元の地図を撮り直す
          const done=new Promise(r=>{let d=false;const fin=()=>{if(!d){d=true;r();}};google.maps.event.addListenerOnce(m,'tilesloaded',fin);setTimeout(fin,15000);});
          m.__masked=false;m.setOptions({styles:styleFor(base)});await done;await sleep(500);await waitImgs(div,8000);await settleTiles(div,12000);await sleep(1200);
          cv=await grabMask(div,W,H,scale);}
      }catch(e){mk=null;}
      if(mk&&mk.width===cv.width&&mk.height===cv.height)clearSeaMask(cv,mk,st.sea);else clearSea(cv,st.sea);   // 見本が撮れなかったときは従来の色で見分ける方法
    }
    return {cv,px,sc:scale,logo:logoAt(div,scale)};
  }finally{if(!reuse)div.remove();}
}
// 地名を描く（重なったら位置をずらす・置けなければ省く）
function labeler(ctx,W,H,base,unit){
  const boxes=[],sat=base==='sat';
  const hit=(a)=>a.x<4||a.y<4||a.x+a.w>W-4||a.y+a.h>H-4||boxes.some(b=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h);
  const font=(fs,wt)=>{ctx.font=`${wt} ${fs}px ${FONT}`;};
  const draw=(str,x,y,fs,o)=>{ctx.save();font(fs,o.wt);try{ctx.letterSpacing=(o.ls||0)*fs+'px';}catch(e){}ctx.textAlign=o.align||'center';ctx.textBaseline='middle';ctx.lineJoin='round';
    ctx.strokeStyle=o.halo||(sat?'rgba(0,0,0,.78)':'rgba(255,255,255,.95)');ctx.lineWidth=fs*(o.hw||.26);ctx.strokeText(str,x,y);ctx.fillStyle=o.fill||(sat?'#ffffff':'#1d2025');ctx.fillText(str,x,y);ctx.restore();};
  const measure=(str,fs,o)=>{ctx.save();font(fs,o.wt);try{ctx.letterSpacing=(o.ls||0)*fs+'px';}catch(e){}const w=ctx.measureText(str).width;ctx.restore();return w;};
  return {boxes,
    // 都道府県名など：中心に置く。重なるときは周りへずらし、離れたら引き出し線を付ける
    area(str,x,y,fs,o){const w=measure(str,fs,o)+fs*.3,h=fs*1.25;
      for(const r of [0,.9,1.6,2.4,3.2,4.2])for(let a=0;a<(r?16:1);a++){const t=a*Math.PI/8+Math.PI/2,dx=Math.cos(t)*r*fs*1.5,dy=Math.sin(t)*r*fs*.95,bx={x:x+dx-w/2,y:y+dy-h/2,w,h};
        if(hit(bx))continue;boxes.push(bx);
        if(r>=1.6&&o.lead!==false){ctx.save();ctx.strokeStyle=sat?'rgba(255,255,255,.85)':'rgba(40,44,52,.7)';ctx.lineWidth=Math.max(1.5,unit*1.4);ctx.beginPath();ctx.moveTo(x,y);
          const ex=Math.max(bx.x,Math.min(x,bx.x+w)),ey=Math.max(bx.y,Math.min(y,bx.y+h));ctx.lineTo(ex,ey);ctx.stroke();ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(x,y,unit*3,0,7);ctx.fill();ctx.restore();}
        draw(str,x+dx,y+dy,fs,o);return true;}
      return false;},
    // 市町村名：点の右・左・上・下に置く
    point(str,x,y,fs,r,kind,o){const w=measure(str,fs,o),h=fs*1.2,g=r+fs*.3;
      const cand=[[x+g,y,'left'],[x-g,y,'right'],[x,y-g-h/2,'center'],[x,y+g+h/2,'center']];
      for(const [tx,ty,al] of cand){const bx={x:al==='left'?tx:al==='right'?tx-w:tx-w/2,y:ty-h/2,w,h};const dot={x:x-r,y:y-r,w:r*2,h:r*2};
        if(hit(bx)||hit(dot))continue;boxes.push(bx,dot);
        ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fillStyle=kind===0?(sat?'#fff':'#1d2025'):(sat?'rgba(0,0,0,.5)':'#ffffff');ctx.fill();ctx.lineWidth=Math.max(1.2,r*.38);ctx.strokeStyle=kind===0?(sat?'rgba(0,0,0,.7)':'#ffffff'):(sat?'#fff':'#1d2025');ctx.stroke();ctx.restore();
        draw(str,tx,ty,fs,Object.assign({},o,{align:al}));return true;}
      return false;}};
}
const PAPER={B5:[182,257],A4:[210,297],A3:[297,420]};   // mm（B5はJIS）
function gray(cv){const c=cv.getContext('2d'),d=c.getImageData(0,0,cv.width,cv.height),a=d.data;
  for(let i=0;i<a.length;i+=4){const y=a[i]*.299+a[i+1]*.587+a[i+2]*.114;a[i]=a[i+1]=a[i+2]=y;}c.putImageData(d,0,0);}
// 用紙と解像度から、出力する画像の大きさ（画素）を決める
function paperSize(){
  const regs=st.regs.includes('all')?['all']:st.regs.slice(),all=regs[0]==='all';
  const withOki=all||regs.includes('okinawa'),onlyOki=!all&&regs.length===1&&regs[0]==='okinawa',inset=withOki&&!onlyOki;
  const main=all?NATION:onlyOki?RB.okinawa:regs.filter(k=>k!=='okinawa').map(k=>RB[k]).reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]);
  const bw=wx(main[3])-wx(main[1]),bh=wy(main[0])-wy(main[2]);
  const land=st.orient==='land'||(st.orient==='auto'&&(all||bw>=bh*.98));   // 全国は横向き（日本列島が斜めに長く、縦だと周りの陸地ばかり広がる）
  const mm=PAPER[st.paper]||PAPER.A4;let dpi=st.dpiB;const px0=mm.map(v=>v/25.4*dpi);
  if(px0[0]*px0[1]>PX_MAX)dpi*=Math.sqrt(PX_MAX/(px0[0]*px0[1]));   // 端末で扱える画像の大きさに収める
  return {all,inset,onlyOki,main,land,mm,dpi,W:Math.round((land?mm[1]:mm[0])/25.4*dpi),H:Math.round((land?mm[0]:mm[1])/25.4*dpi)};}
async function renderBase(pv){   // pv＝プレビューの長辺（px）。なければ本番の大きさ
  const P=paperSize(),{all,inset,onlyOki,main,land,mm,dpi}=P;let {W,H}=P;const regs=st.regs.includes('all')?['all']:st.regs.slice();
  const ps=pv?pv/Math.max(W,H):1;W=Math.round(W*ps);H=Math.round(H*ps);
  const unit=dpi/300*ps,nk=Math.pow(mm[0]/210,.7),base=st.base;   // 文字は紙の上で同じ大きさ（都道府県名だけ紙に合わせて少し大きく）
  const say=t=>{if(!pv)showStatus(t,true);};
  let places=null;if(!all){say('地名を読み込んでいます…');places=await loadPlaces();}
  say('地図を読み込んでいます…');
  const pad=.03,mb=[main[0]-(main[2]-main[0])*pad,main[1]-(main[3]-main[1])*pad,main[2]+(main[2]-main[0])*pad,main[3]+(main[3]-main[1])*pad];
  const A=await shootMap(mb,W,H,base,pv?'pvA':'');
  const out=document.createElement('canvas');out.width=W;out.height=H;const ctx=out.getContext('2d');ctx.drawImage(A.cv,0,0,W,H);
  if(base==='sat')await drawBorders(ctx,A.px,unit);
  const L=labeler(ctx,W,H,base,unit);
  // 南西諸島（右下の枠）
  let ib=null;
  if(inset){const nb=all?NANSEI:RB.okinawa,r=(wx(nb[3])-wx(nb[1]))/(wy(nb[0])-wy(nb[2]));
    const iw=Math.round((land?.3:.42)*W),ih=Math.round(iw/r),m=Math.round(40*unit),yb=H-ih-Math.round(110*unit);
    const cs=[{x:W-iw-m,y:yb},{x:m,y:yb},{x:W-iw-m,y:m},{x:m,y:m}].map(c=>Object.assign(c,{w:iw,h:ih}));
    const cnt=c=>(places||[]).reduce((s,p)=>{if(p[1]<28.7&&p[2]<131.5)return s;const [x,y]=A.px(p[1],p[2]);return s+(x>c.x&&x<c.x+c.w&&y>c.y&&y<c.y+c.h?1:0);},0);
    ib=all?cs[0]:cs.reduce((a,c)=>cnt(c)<cnt(a)?c:a);   // 地方のときは、市町村の少ない隅に置く（陸地を隠さないように）
    say('南西諸島の地図を読み込んでいます…');
    const B=await shootMap(nb,iw,ih,base,pv?'pvB':'');
    if(seaOn()&&base==='map'&&st.sea==='clear')ctx.clearRect(ib.x,ib.y,ib.w,ib.h);   // 海を透明にするときは枠の中も透明（下の地図は消す）
    else{ctx.save();ctx.shadowColor='rgba(0,0,0,.25)';ctx.shadowBlur=18*unit;ctx.fillStyle='#fff';ctx.fillRect(ib.x,ib.y,ib.w,ib.h);ctx.restore();}
    ctx.drawImage(B.cv,ib.x,ib.y,ib.w,ib.h);
    if(base==='sat')await drawBorders(ctx,(la,ln)=>{const p=B.px(la,ln);return [ib.x+p[0]*ib.w/B.cv.width,ib.y+p[1]*ib.h/B.cv.height];},unit,ib);
    ctx.lineWidth=3*unit;ctx.strokeStyle=base==='sat'?'#ffffff':'#1d2025';ctx.strokeRect(ib.x,ib.y,ib.w,ib.h);
    L.boxes.push({x:ib.x-6,y:ib.y-6,w:ib.w+12,h:ib.h+12});
    const IL=labeler(ctx,W,H,base,unit),ipx=(la,ln)=>{const p=B.px(la,ln);return [ib.x+p[0]*ib.w/B.cv.width,ib.y+p[1]*ib.h/B.cv.height];};
    IL.boxes.push(...[[0,0,ib.x,H],[ib.x+ib.w,0,W,H],[0,0,W,ib.y],[0,ib.y+ib.h,W,H]].map(([a,b,c,d])=>({x:a,y:b,w:c-a,h:d-b})));   // 枠の外にはみ出さない
    const tag=all?'南西諸島':'沖縄';ctx.save();ctx.font=`700 ${Math.round(26*unit)}px ${FONT}`;const tw=ctx.measureText(tag).width+24*unit;ctx.fillStyle=base==='sat'?'#ffffff':'#1d2025';ctx.fillRect(ib.x,ib.y,tw,40*unit);ctx.fillStyle=base==='sat'?'#1d2025':'#ffffff';ctx.textBaseline='middle';ctx.fillText(tag,ib.x+12*unit,ib.y+20*unit);ctx.restore();
    IL.boxes.push({x:ib.x,y:ib.y,w:tw,h:40*unit});
    if(all){cityLabels(IL,ipx,unit*nk,[['那覇',26.2124,127.6792,317]],false);prefLabels(IL,ipx,unit*nk,true,[['沖縄県',26.6,127.95,1467],['鹿児島県（奄美）',28.3,129.5,104]]);}
    else townLabels(IL,ipx,unit,places,nb);
  }
  if(all){cityLabels(L,A.px,unit*nk,CITY1,true);cityLabels(L,A.px,unit*nk,CITY2,false);prefLabels(L,A.px,unit*nk,true,PREF.filter(p=>p[0]!=='沖縄県'||!inset));}
  else{prefLabels(L,A.px,unit,false,PREF.filter(p=>inBox(p[1],p[2],mb)));townLabels(L,A.px,unit,places,mb);}
  // 出典（地名を描いたとき）
  if(!all){ctx.save();const fs=Math.round(20*unit);ctx.font=`500 ${fs}px ${FONT}`;ctx.textAlign='left';ctx.textBaseline='bottom';const s='地名 © OpenStreetMap contributors';ctx.lineWidth=fs*.3;ctx.strokeStyle=base==='sat'?'rgba(0,0,0,.7)':'rgba(255,255,255,.9)';ctx.lineJoin='round';ctx.strokeText(s,24*unit,H-Math.round(72*unit));ctx.fillStyle=base==='sat'?'#fff':'#3a3f47';ctx.fillText(s,24*unit,H-Math.round(72*unit));ctx.restore();}
  {const la=(mb[0]+mb[2])/2,lo=(mb[1]+mb[3])/2,d=A.px(la,lo+1)[0]-A.px(la,lo)[0];   // 縮尺は地図の中ほどの緯度で
    if(d>0)scaleNorth(ctx,W,H,111320*Math.cos(la*Math.PI/180)/d,2.4*unit,{right:24*unit,bottom:16*(A.sc||1)+8*unit});}
  {const g=A.logo,k=W/A.cv.width;credit(ctx,W,H,2.4*unit,g?{left:g.left*k,midB:g.midB*k}:{left:24*unit,bottom:16*(A.sc||1)+8*unit});}
  if(st.color==='mono')gray(out);
  return out;
}
const inBox=(la,ln,b)=>la>=b[0]&&la<=b[2]&&ln>=b[1]&&ln<=b[3];
function prefLabels(L,px,unit,nation,list){
  const mx=14048;
  list.slice().sort((a,b)=>b[3]-a[3]).forEach(([n,la,ln,pop])=>{const [x,y]=px(la,ln);
    if(nation)L.area(n,x,y,Math.round(19*unit),{wt:700,ls:.22,lead:false,...prefTone(true)});
    else L.area(n,x,y,Math.round(54*unit),{wt:800,ls:.28,fill:null,lead:false,alpha:true,...prefTone()});});
}
function prefTone(n){return st.base==='sat'?{fill:n?'rgba(255,255,255,.78)':'rgba(255,255,255,.62)',halo:'rgba(0,0,0,.35)',hw:n?.22:.14}:{fill:n?'rgba(55,60,70,.6)':'rgba(55,60,70,.42)',halo:'rgba(255,255,255,.75)',hw:n?.22:.14};}
function townLabels(L,px,unit,places,b){
  (places||[]).forEach(([n,la,ln,k,pop])=>{if(!inBox(la,ln,b))return;const [x,y]=px(la,ln);
    const fs=Math.round((pop>=1e6?40:pop>=3e5?34:pop>=1e5?30:pop>=5e4?27:pop>=2e4?25:k===2?22:23)*unit),r=(k===0?(pop>=3e5?7:5.5):k===1?4.5:4)*unit;
    L.point(n,x,y,fs,r,k,{wt:k===0&&pop>=1e5?700:600,ls:.02});});
}
async function drawBorders(ctx,px,unit,clip){
  let raw=null;try{if(typeof ensureQuakeTopo==='function'){await ensureQuakeTopo();raw=typeof quakePrefRaw!=='undefined'?quakePrefRaw:null;}}catch(e){}
  if(!raw||typeof tjBorders!=='function')return;
  ctx.save();if(clip){ctx.beginPath();ctx.rect(clip.x,clip.y,clip.w,clip.h);ctx.clip();}
  ctx.lineJoin='round';ctx.lineCap='round';
  const lines=tjBorders(raw);
  [[ 'rgba(0,0,0,.45)',4.2],['rgba(255,255,255,.9)',1.8]].forEach(([c,lw])=>{ctx.strokeStyle=c;ctx.lineWidth=lw*unit;ctx.beginPath();
    lines.forEach(l=>l.forEach((p,i)=>{const [x,y]=px(p[1],p[0]);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}));ctx.stroke();});
  ctx.restore();
}

(function wait(n){
  const b=$('imgBtn');
  if(b&&typeof map!=='undefined'&&map&&typeof h2cLoad==='function'){b.onclick=open;return;}
  if(n<400)setTimeout(()=>wait(n+1),150);
})(0);
window.imgExport={open};
})();
