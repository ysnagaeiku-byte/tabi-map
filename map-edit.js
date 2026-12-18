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
  pen:sv('<path d="M4 20h4.2L20 8.2 15.8 4 4 15.8z"/><path d="M14.4 5.4l4.2 4.2"/>')};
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

let items=[],sel=null,on=false,ov=null,box=null,selEl=null,editing=null,pal=null,shMenu=false,phMenu=false,phFr='w',expanded=true,nAdd=0;
let hist=[],hp=-1;
const els=new Map(),urls=new Map();   // 部品のid -> 要素 ／ 写真のid -> 表示用のURL
const get=id=>items.find(x=>x.id===id)||null;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);

/* ---------- 写真の置き場（IndexedDB） ---------- */
let dbP=null;
function db(){if(!dbP)dbP=new Promise((ok,ng)=>{const r=indexedDB.open('tabi_edit',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('img'))r.result.createObjectStore('img',{keyPath:'id'});};r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error);}).catch(e=>{dbP=null;throw e;});return dbP;}
function tx(mode,fn){return db().then(d=>new Promise((ok,ng)=>{const t=d.transaction('img',mode),rq=fn(t.objectStore('img'));t.oncomplete=()=>ok(rq&&rq.result);t.onerror=t.onabort=()=>ng(t.error||new Error('idb'));}));}
const imgPut=(id,blob)=>tx('readwrite',s=>s.put({id,blob}));
const imgGet=id=>tx('readonly',s=>s.get(id));
const usedImgs=()=>new Set(items.filter(i=>i.t==='photo').map(i=>i.img));
async function imgUrls(){   // 表示に要る写真を読み出してURLにする
  for(const id of usedImgs()){if(urls.has(id))continue;
    try{const r=await imgGet(id);if(r&&r.blob){urls.set(id,URL.createObjectURL(r.blob));items.filter(i=>i.img===id).forEach(paint);}}catch(e){}}}
async function imgSweep(){   // 起動時に、どこからも使われていない写真を片付ける
  try{const keys=await tx('readonly',s=>s.getAllKeys()),u=usedImgs(),dead=(keys||[]).filter(k=>!u.has(k));if(dead.length)await tx('readwrite',s=>{dead.forEach(k=>s.delete(k));});}catch(e){}}

/* ---------- データ ---------- */
function clean(a){   // 保存分の読み込み：おかしな値を落とす
  const n=(v,d,lo,hi)=>{v=+v;return isFinite(v)?clamp(v,lo,hi):d;};
  return (Array.isArray(a)?a:[]).filter(i=>i&&i.id&&['text','note','shape','photo'].includes(i.t)&&isFinite(i.lat)&&isFinite(i.lng)&&(i.t!=='shape'||SH_NAME[i.sh])).map(i=>({
    id:String(i.id),t:i.t,sh:i.sh,img:i.img,lat:+i.lat,lng:+i.lng,z:n(i.z,12,0,23),w:n(i.w,160,4,6000),h:n(i.h,120,2,6000),r:n(i.r,0,-720,720),sm:i.sm==='map'?'map':'auto',
    fill:isCol(i.fill)?i.fill:'none',stroke:isCol(i.stroke)?i.stroke:'none',sw:n(i.sw,3,0,40),op:n(i.op,1,.1,1),col:isCol(i.col)?i.col:'#1c1c1e',fs:n(i.fs,18,6,300),b:!!i.b,al:['left','center','right'].includes(i.al)?i.al:'left',
    text:String(i.text||'').slice(0,4000),fr:i.fr===true?'w':(i.fr==='w'||i.fr==='k'?i.fr:''),vis:i.vis!==false}));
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
const lightCol=c=>{const n=parseInt(c.slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>150;};
function paint(it){   // 中身を作る・見た目を合わせる（位置と大きさは place）
  if(!box)return;let e=els.get(it.id);
  if(!e){e=document.createElement('div');e.dataset.id=it.id;e.className='me-it me-'+it.t;e.innerHTML=it.t==='text'||it.t==='note'?'<div class="me-tx"></div>':'<div class="me-in"></div>';
    bindItem(e,it.id);box.insertBefore(e,selEl);els.set(it.id,e);}
  const c=e.firstChild;e.style.opacity=it.op;e.style.zIndex=items.indexOf(it)+1;
  if(it.t==='text'||it.t==='note'){
    if(editing!==it.id&&c.textContent!==it.text)c.textContent=it.text;
    c.style.color=it.col;c.style.fontWeight=it.b?'800':'500';c.style.textAlign=it.al;
    e.style.background=it.fill==='none'?'transparent':it.fill;
    const g=lightCol(it.col)?'rgba(0,0,0,.75)':'rgba(255,255,255,.9)';
    c.style.textShadow=it.t==='text'&&it.fill==='none'?`0 0 2px ${g},0 0 3px ${g},0 0 5px ${g}`:'none';   // 背景なしの文字は、地図の上でも読めるように縁をぼかす
  }else if(it.t==='shape')c.innerHTML=shapeSvg(it);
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
const HANDLES={shape:['nw','ne','sw','se','n','s','e','w'],note:['nw','ne','sw','se','n','s','e','w'],photo:['nw','ne','sw','se'],text:['nw','ne','sw','se','e','w']};
function frame(){
  if(!selEl)return;const it=sel&&get(sel);
  if(!on||!it||!it.vis||!els.get(it.id)||els.get(it.id).style.display==='none'){selEl.style.display='none';selEl.dataset.k='';return;}
  const s=scaleOf(it),W=it.w*s,H=it._h*s,p=toPx(it);
  let hs=isLine(it)?['p1','p2']:(isIcon(it)?['nw','ne','sw','se']:HANDLES[it.t]).filter(h=>h.length===2||(h==='n'||h==='s'?W>=54:H>=54));
  if(editing===it.id)hs=[];else if(!isLine(it))hs=hs.concat('rot');
  const key=it.id+hs.join();if(selEl.dataset.k!==key){selEl.dataset.k=key;selEl.innerHTML=hs.map(h=>`<i class="me-h h-${h}" data-h="${h}"></i>`).join('');selEl.querySelectorAll('.me-h').forEach(bindHandle);}
  Object.assign(selEl.style,{display:'block',left:p.x-W/2+'px',top:p.y-H/2+'px',width:W+'px',height:H+'px',transform:`rotate(${it.r}deg)`,zIndex:items.length+5});
  selEl.classList.toggle('ln',isLine(it));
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
    if(!on||editing===id||e.button>0||!e.isPrimary)return;
    const it=get(id);if(!it)return;e.preventDefault();if(document.activeElement&&document.activeElement.blur&&document.activeElement!==document.body)document.activeElement.blur();
    select(id);const p=toPx(it);
    drag(el,e,(dx,dy)=>{const m=get(id);if(!m)return;setPx(m,p.x+dx,p.y+dy);place(m);frame();},moved=>{
      if(moved){tapId=null;commit();return;}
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
  if(editing&&editing!==id)endText();sel=id;editing=id;const c=e.firstChild;e.classList.add('ed');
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
async function addPhotos(files){
  if(!files.length)return;const over=files.length>PHOTO_MAX;files=files.slice(0,PHOTO_MAX);showStatus('写真を読み込んでいます…',true);let ok=0,bad=0,full=false;
  for(const f of files){try{const p=await shrink(f),id=uid();try{await imgPut(id,p.blob);}catch(e){full=true;throw e;}
      urls.set(id,URL.createObjectURL(p.blob));const k=Math.min(220/p.w,220/p.h);if(!add({t:'photo',img:id,w:p.w*k,h:p.h*k,fr:phFr}))throw new Error('map');ok++;}catch(e){bad++;}}
  if(ok)commit();
  say(full?'端末の空き容量が足りず、写真を保存できませんでした':bad?bad+'枚は読み込めませんでした（対応していない形式の可能性があります）':over?'一度に追加できるのは'+PHOTO_MAX+'枚までです（'+ok+'枚を追加しました）':'写真を'+ok+'枚追加しました');
}

/* ---------- 選んだものの操作 ---------- */
function mod(fn){const it=sel&&get(sel);if(!it)return;fn(it);paint(it);place(it);frame();}
function remove(id){endText();const it=get(id);if(!it)return;items=items.filter(x=>x!==it);if(sel===id)sel=null;rebuild();commit();panel();}
function dup(){endText();const it=sel&&get(sel);if(!it)return;const n=Object.assign({},it,{id:uid()}),p=toPx(it);setPx(n,p.x+18,p.y+18);items.push(n);sel=n.id;rebuild();commit();}
function order(front){const it=sel&&get(sel);if(!it)return;items=items.filter(x=>x!==it);front?items.push(it):items.unshift(it);rebuild();commit();}
function resizeMode(){mod(it=>{const s=scaleOf(it),z=Math.round((map.getZoom()||12)*100)/100;['w','h','fs','sw'].forEach(k=>it[k]*=s);it.z=z;it.sm=it.sm==='map'?'auto':'map';});commit();}   // 今の見た目の大きさのまま切り替える

/* ---------- パネル ---------- */
function panel(){
  const p=$('editPanel');if(!p||!on)return;const it=sel&&get(sel);
  const tool=(k,l)=>`<button type="button" class="me-tool${(k==='shape'&&shMenu)||(k==='photo'&&phMenu)?' on':''}" data-a="${k}">${IC[k]}<span>${l}</span></button>`;
  let h=`<div class="me-row me-tools">${tool('text','テキスト')}${tool('note','付箋')}${tool('shape','図形')}${tool('photo','写真')}<span class="me-sp"></span><button type="button" class="me-ib" data-a="undo" aria-label="元に戻す" title="元に戻す"${hp<=0?' disabled':''}>${IC.undo}</button><button type="button" class="me-ib" data-a="redo" aria-label="やり直す" title="やり直す"${hp>=hist.length-1?' disabled':''}>${IC.redo}</button></div>`;
  if(shMenu)h+='<div class="me-row me-shapes">'+SHAPES.map(([k,l])=>{const ln=k==='line'||k==='arrow';return (k==='inn'?'<span class="me-lab">アイコン</span>':'')+`<button type="button" class="me-shp" data-sh="${k}" title="${l}" aria-label="${l}"><span>${shapeSvg({sh:k,w:24,h:k==='rect'||k==='round'?18:24,stroke:'#8e8e93',sw:ln?2.4:2,fill:'none'})}</span></button>`;}).join('')+'</div>';
  if(phMenu)h+='<div class="me-row me-phm"><span class="me-lab">写真の枠</span>'+[['w','白い枠'],['k','黒い枠'],['','枠なし']].map(([k,l])=>`<button type="button" class="me-tb me-frb" data-ph="${k}"><i class="fr-${k||'n'}"></i>${l}</button>`).join('')+'</div>';
  if(it){
    const txt=it.t==='text'||it.t==='note',ln=isLine(it),sw=(k,l,c)=>`<button type="button" class="me-sw${pal===k?' on':''}" data-p="${k}"><i style="${c==='none'?'':'background:'+c}" class="${c==='none'?'no':''}"></i>${l}</button>`;
    const num=(k,l,v)=>`<span class="me-num"><button type="button" data-n="${k}" data-d="-1" aria-label="${l}を小さく">−</button><b title="${l}">${l} ${v}</b><button type="button" data-n="${k}" data-d="1" aria-label="${l}を大きく">＋</button></span>`;
    let r='';
    if(txt)r+=`<button type="button" class="me-tb" data-a="edit">${editing===it.id?'入力を終える':IC.pen+'文字を編集'}</button>`+num('fs','文字',Math.round(it.fs))+`<button type="button" class="me-ib me-b${it.b?' on':''}" data-a="bold" aria-label="太字" title="太字">B</button><button type="button" class="me-ib" data-a="align" aria-label="文字の揃え" title="文字の揃え">${IC[it.al]}</button>`+sw('col','文字',it.col)+sw('fill',it.t==='note'?'紙':'背景',it.fill);
    if(isIcon(it))r+=sw('fill','下地',it.fill)+sw('stroke','絵柄',it.stroke);
    else if(it.t==='shape')r+=(ln?'':sw('fill','塗り',it.fill))+sw('stroke','線',it.stroke)+num('sw','太さ',Math.round(it.sw*10)/10);
    if(it.t==='photo')r+='<span class="me-segp"><b>枠</b>'+[['','なし'],['w','白'],['k','黒']].map(([k,l])=>`<button type="button" class="${it.fr===k?'on':''}" data-fr="${k}">${l}</button>`).join('')+'</span>';
    if(editing!==it.id)r+=`<label class="me-op">透明度<input type="range" min="0" max="90" step="5" value="${Math.round((1-it.op)*100)}" id="meOp" aria-label="透明度"></label>`;
    r+=`<button type="button" class="me-tb${it.sm==='map'?' on':''}" data-a="sm" title="オン：地図を拡大・縮小すると同じ割合で伸び縮みする／オフ：読みやすい大きさを保つ">地図に合わせて拡大</button>`;
    r+=`<button type="button" class="me-ib" data-a="front" aria-label="いちばん前へ" title="いちばん前へ">${IC.front}</button><button type="button" class="me-ib" data-a="back" aria-label="いちばん後ろへ" title="いちばん後ろへ">${IC.back}</button><span class="me-fix"><button type="button" class="me-ib" data-a="dup" aria-label="複製" title="複製">${IC.copy}</button><button type="button" class="me-ib me-del" data-a="del" aria-label="削除" title="削除">${IC.del}</button></span>`;
    h+='<div class="me-row me-props">'+r+'</div>';
    if(pal){const cur=it[pal],cs=pal==='fill'&&it.t==='note'?NOTES:COLORS;
      h+='<div class="me-row me-pal">'+((pal==='fill'&&it.t!=='note')||(pal==='stroke'&&!ln)?`<button type="button" class="me-c no${cur==='none'?' on':''}" data-c="none" aria-label="なし" title="なし"></button>`:'')+cs.map(c=>`<button type="button" class="me-c${cur===c?' on':''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')+(editing===it.id?'':`<label class="me-c me-cus" title="ほかの色"><input type="color" id="meCol" value="${isCol(cur)?cur:'#007aff'}" aria-label="ほかの色"></label>`)+'</div>';}
  }else if(!shMenu&&!phMenu)h+=`<div class="me-hint">${items.length?'置いたものを押すと、色や大きさを変えられます。ドラッグで移動、文字はダブルタップで編集。':'追加したいものを選んでください。地図の上に置かれ、地図と一緒に動きます。'}</div>`;
  const old=p.querySelector('.me-props'),x=old?old.scrollLeft:0;p.innerHTML=h;const nw=p.querySelector('.me-props');if(nw)nw.scrollLeft=x;
  const op=$('meOp');if(op){op.oninput=()=>mod(i=>{i.op=Math.round((1-op.value/100)*100)/100;});op.onchange=()=>commit();}
  const mc=$('meCol');if(mc){mc.oninput=()=>mod(i=>{i[pal]=mc.value;});mc.onchange=()=>commit();}
}
function onPanel(e){
  const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
  if(d.sh){addShape(d.sh);return;}
  if('ph' in d){phMenu=false;panel();pickPhoto(d.ph);return;}   // 枠を選んだら写真の選択へ
  if('fr' in d){mod(i=>{i.fr=d.fr;});commit();return;}
  if(d.p){pal=pal===d.p?null:d.p;panel();return;}
  if(d.c){mod(i=>{i[pal]=d.c;if(i.t==='shape'&&i.fill==='none'&&i.stroke==='none')i.stroke='#007aff';});commit();panel();return;}
  if(d.n){mod(i=>{const v=i[d.n],st=d.n==='sw'?1:v>=40?4:2;i[d.n]=d.n==='sw'?clamp(Math.round(v+st*d.d),1,40):clamp(Math.round(v+st*d.d),8,200);});commit();panel();return;}
  const A={text:addText,note:addNote,shape(){endText();phMenu=false;shMenu=!shMenu;if(shMenu){sel=null;frame();}panel();},photo(){endText();shMenu=false;phMenu=!phMenu;if(phMenu){sel=null;frame();}panel();},undo:()=>step(-1),redo:()=>step(1),
    edit(){if(editing)endText();else if(sel)startText(sel);},bold(){mod(i=>{i.b=!i.b;});commit();},align(){mod(i=>{i.al={left:'center',center:'right',right:'left'}[i.al];});commit();},
    sm:resizeMode,front:()=>order(true),back:()=>order(false),dup,del(){if(sel)remove(sel);}};
  if(A[d.a])A[d.a]();
}
function onKey(e){
  if(!on||editing||e.isComposing)return;const t=e.target;if(t&&t.closest&&t.closest('input,textarea,select,[contenteditable]'))return;
  const c=e.metaKey||e.ctrlKey,k=e.key.toLowerCase();let hit=true;
  if(c&&k==='z')step(e.shiftKey?1:-1);else if(c&&k==='y')step(1);
  else if(!sel)hit=false;
  else if(k==='delete'||k==='backspace')remove(sel);else if(k==='escape')select(null);else if(c&&k==='d')dup();
  else if(k.startsWith('arrow')){const s=e.shiftKey?10:1,it=get(sel),p=toPx(it);setPx(it,p.x+(k==='arrowright'?s:k==='arrowleft'?-s:0),p.y+(k==='arrowdown'?s:k==='arrowup'?-s:0));place(it);frame();commit();}
  else hit=false;
  if(hit){e.preventDefault();e.stopPropagation();}
}
function open(){on=true;ensureOv();if(box)box.classList.add('on');$('editPanel').classList.add('open');closeInfo();panel();layout();}
function close(){if(!on)return;endText();on=false;sel=null;pal=null;shMenu=false;if(box)box.classList.remove('on');$('editPanel').classList.remove('open');frame();}

/* ---------- レイヤー ---------- */
const nameOf=it=>it.t==='shape'?(ICONS[it.sh]?'アイコン：':'図形：')+SH_NAME[it.sh]:it.t==='photo'?'写真':(it.t==='note'?'付箋：':'テキスト：')+((it.text||'').replace(/\s+/g,' ').trim().slice(0,18)||'（空）');
function layerHtml(){
  if(!items.length)return '';const any=items.some(i=>i.vis);
  let h=`<div class="ly-item ly-grp" id="meGrpHead"><span class="ly-caret">${expanded?'▾':'▸'}</span><span class="ly-sw me-all${any?' on':''}" title="すべての表示/非表示" style="border:1px solid #e8590c;"></span><span class="ly-name">マップの編集 (${items.length})<small style="color:var(--muted);font-weight:500;">　${expanded?'タップで閉じる':'タップで一覧'}</small></span><button class="ly-del me-delall" title="すべて削除">${TRASH}</button></div>`;
  if(expanded)h+='<div class="ly-subwrap">'+items.slice().reverse().map(i=>`<div class="ly-item ly-subitem"><span class="ly-sw me-vis${i.vis?' on':''}" data-id="${esc(i.id)}" style="border:1px solid #e8590c;"></span><span class="ly-name me-go" data-id="${esc(i.id)}" style="cursor:pointer;">${esc(nameOf(i))}</span><button class="ly-del me-rm" data-id="${esc(i.id)}" title="削除">${TRASH}</button></div>`).join('')+'</div>';
  return h;
}
function layerBind(list){
  const head=list.querySelector('#meGrpHead');if(!head)return;const each=(q,fn)=>list.querySelectorAll(q).forEach(b=>b.onclick=ev=>{ev.stopPropagation();const i=get(b.dataset.id);if(i)fn(i);});
  head.onclick=()=>{expanded=!expanded;renderLayerPanel();};
  list.querySelector('.me-all').onclick=ev=>{ev.stopPropagation();endText();const v=!items.some(i=>i.vis);items.forEach(i=>i.vis=v);layout();commit();renderLayerPanel();};
  list.querySelector('.me-delall').onclick=ev=>{ev.stopPropagation();if(!confirm('マップの編集で置いたもの '+items.length+'個をすべて削除します。よろしいですか？'))return;endText();items=[];sel=null;rebuild();commit();renderLayerPanel();};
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
.me-layer{position:absolute;left:0;top:0;width:0;height:0;}
.me-it{position:absolute;box-sizing:border-box;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transform-origin:50% 50%;}
.me-layer.on .me-it{pointer-events:auto;cursor:move;touch-action:none;}
.me-it.ed{cursor:text;user-select:text;-webkit-user-select:text;}
.me-tx{font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere;min-height:1.35em;outline:none;}.me-it.ed .me-tx{user-select:text;-webkit-user-select:text;touch-action:auto;}
.me-note{box-shadow:0 1px 2px rgba(0,0,0,.18),0 6px 16px rgba(0,0,0,.2);}
.me-in{width:100%;height:100%;}.me-in svg{display:block;width:100%;height:100%;overflow:visible;}
.me-photo{box-shadow:0 2px 10px rgba(0,0,0,.3);background:rgba(142,142,147,.35);overflow:hidden;}.me-photo.fr-w{border:5px solid #fff;}.me-photo.fr-k{border:5px solid #1c1c1e;}.me-photo img{display:block;width:100%;height:100%;max-width:none;}
.me-noimg{display:flex;height:100%;align-items:center;justify-content:center;font-size:11px;color:#fff;text-align:center;}
.me-sel{position:absolute;display:none;box-sizing:border-box;pointer-events:none;outline:1.5px solid #0a84ff;outline-offset:1px;transform-origin:50% 50%;}.me-sel.ln{outline:none;}
.me-h{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;pointer-events:auto;touch-action:none;}
.me-h::after{content:"";position:absolute;left:9px;top:9px;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #0a84ff,0 1px 4px rgba(0,0,0,.35);}
.h-nw,.h-w,.h-sw,.h-p1{left:0;}.h-n,.h-s,.h-rot{left:50%;}.h-ne,.h-e,.h-se,.h-p2{left:100%;}.h-nw,.h-n,.h-ne{top:0;}.h-w,.h-e,.h-p1,.h-p2{top:50%;}.h-sw,.h-s,.h-se{top:100%;}
.h-n::after,.h-s::after{width:18px;height:7px;left:6px;top:11.5px;border-radius:4px;}.h-e::after,.h-w::after{width:7px;height:18px;left:11.5px;top:6px;border-radius:4px;}
.h-nw,.h-se{cursor:nwse-resize;}.h-ne,.h-sw{cursor:nesw-resize;}.h-n,.h-s{cursor:ns-resize;}.h-e,.h-w{cursor:ew-resize;}.h-p1,.h-p2{cursor:crosshair;}
.h-rot{top:-30px;cursor:grab;}.h-rot::after{background:#0a84ff;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.35);}
.me-fix{display:flex;gap:2px;}
@media(min-width:601px){.me-props{flex-wrap:wrap;overflow:visible;}.me-fix{margin-left:auto;}}
@media(max-width:600px){.me-fix{position:sticky;right:0;margin-left:auto;padding-left:4px;background:var(--p-bg,var(--panel));border-radius:10px;box-shadow:-8px 0 8px -4px var(--p-bg,transparent);}
#editPanel{margin:6px 8px 0;padding:6px 8px;}#editPanel .me-tool{min-width:50px;}}
`;document.head.appendChild(css);

function clearAll(){endText();items=[];sel=null;rebuild();commit();}   // 「すべて消去」ボタン：置いたものを全部消す
window.mapEdit={clearAll,open,close,layerHtml,layerBind,pack,load,count:()=>items.length,
  exportList:()=>items.filter(i=>i.vis&&els.get(i.id)).map(i=>({name:nameOf(i),hide:()=>{const e=els.get(i.id);if(!e)return()=>{};const d=e.style.display;e.style.display='none';return()=>{e.style.display=d;};}}))};   // 画像出力で、写すものを個別に選ぶ
(function wait(n){
  if(typeof map!=='undefined'&&map&&window.google&&google.maps&&google.maps.OverlayView){
    const p=$('editPanel');p.addEventListener('click',onPanel);p.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();});   // ボタンを押しても文字の入力を続けられるように
    document.addEventListener('keydown',onKey,true);
    map.addListener('click',()=>{if(on){endText();shMenu=false;select(null);}});map.addListener('dragstart',()=>{if(on)endText();});
    let a=[];try{a=JSON.parse(localStorage.getItem(K)||'[]');}catch(e){}
    items=clean(a);hist=[JSON.stringify(items)];hp=0;if(items.length){ensureOv();imgUrls();renderLayerPanel();}imgSweep();
    buildTabs();if(activeTab==='edit')open();return;}
  if(n<400)setTimeout(()=>wait(n+1),150);
})(0);
})();
