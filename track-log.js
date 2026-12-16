/* ===== 移動の軌跡（ドライブ版） =====
   追跡中（メーターが賃走の間）、1分に1回だけ位置を記録する。「精算」で点をつないで軌跡にし、レイヤー「移動の軌跡」に残す。
   記録はこの端末の中（localStorage）だけに置き、どこにも送らない。
   ・精算の前にページが閉じられても、次に開いたときに軌跡として残す
   ・画面を消す・別のアプリに切り替えている間は、ブラウザが位置を取れない。2分半以上あいた区間は点線でつなぐ */
(function(){
'use strict';
const K_REC='tabi_trk_rec',K_TR='tabi_tracks',EVERY=60000,GAP=150,MAX_ACC=150,STAY_M=12,DOT_ZOOM=12;
const COLS=['#ff9500','#0a84ff','#af52de','#ff2d55','#30b0c7','#34c759'];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const TRASH='<svg class="svgi" viewBox="0 0 24 24"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/><path d="M10 11v6M14 11v6"/></svg>';
const PEN='<svg class="svgi" viewBox="0 0 24 24"><path d="M4 20h4.2L20 8.2 15.8 4 4 15.8z"/><path d="M14.4 5.4l4.2 4.2"/></svg>';
let rec=null;          // 記録中：{sid,t0,pts:[[緯度,経度,時刻(秒)],…]}
let tracks=[];         // 保存済み：{id,name,color,visible,pts,dist,ms,fare,t0,t1}
let lastFix=null,asking=false,timer=null,expanded=true,dotsOn=null,hooked=false;
const obj=new Map();   // 軌跡のid -> 地図の部品

const sid=(()=>{try{let v=sessionStorage.getItem('trk_sid');if(!v){v=Math.random().toString(36).slice(2,10);sessionStorage.setItem('trk_sid',v);}return v;}catch(e){return 'x';}})();
const p2=n=>String(n).padStart(2,'0');
const hm=t=>{const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes());};
const md=t=>{const d=new Date(t);return (d.getMonth()+1)+'/'+d.getDate();};
const ll=p=>({lat:p[0],lng:p[1]});
const say=t=>{showStatus(t,false);hideStatusLater();};
function saveRec(){try{rec?localStorage.setItem(K_REC,JSON.stringify(rec)):localStorage.removeItem(K_REC);}catch(e){}}
function plain(t){return {id:t.id,name:t.name,color:t.color,visible:t.visible!==false,pts:t.pts,dist:t.dist,ms:t.ms,fare:t.fare,t0:t.t0,t1:t.t1};}
function saveTracks(){try{localStorage.setItem(K_TR,JSON.stringify(tracks.map(plain)));return true;}catch(e){return false;}}
function okPts(a){return Array.isArray(a)?a.filter(p=>Array.isArray(p)&&p.length>=3&&p.every(v=>typeof v==='number'&&isFinite(v))):[];}
const pathLen=pts=>{let d=0;for(let i=1;i<pts.length;i++)d+=distMeters(ll(pts[i-1]),ll(pts[i]));return d;};

/* ---------- 記録 ---------- */
function begin(){rec={sid,t0:Date.now(),pts:[]};saveRec();if(!timer)timer=setInterval(tick,5000);}
function discard(){rec=null;saveRec();}
const last=()=>rec&&rec.pts.length?rec.pts[rec.pts.length-1]:null;
function due(){const p=last();return !p||Date.now()-p[2]*1000>=EVERY-1500;}
function take(f){
  if(!rec||!f||f.acc>MAX_ACC)return false;
  const t=Math.round(f.t/1000),p=last();let a=+f.lat.toFixed(5),b=+f.lng.toFixed(5);
  if(p&&distMeters(ll(p),{lat:a,lng:b})<STAY_M){a=p[0];b=p[1];}   // 止まっている間のGPSの揺らぎで線がもつれないように
  rec.pts.push([a,b,t]);saveRec();return true;
}
const fixOf=pos=>({lat:pos.coords.latitude,lng:pos.coords.longitude,acc:pos.coords.accuracy||0,t:Date.now()});
function onFix(pos){   // 追跡が新しい位置を受け取るたびに呼ばれる。記録するのは1分に1回
  lastFix=fixOf(pos);
  if(!rec&&(!taxiOn||taxiState==='run'))begin();
  if(rec&&due())take(lastFix);
}
function tick(){   // 止まっていて新しい位置が届かないときは、こちらから1回だけ取りに行く
  if(!rec||liveWatchId==null||!due()||asking)return;
  if(lastFix&&Date.now()-lastFix.t<10000&&take(lastFix))return;
  asking=true;
  navigator.geolocation.getCurrentPosition(pos=>{asking=false;lastFix=fixOf(pos);if(rec&&due())take(lastFix);},()=>{asking=false;},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
}
function makeTrack(r,o){
  const pts=okPts(r.pts);if(pts.length<2)return null;
  if(!pts.some(p=>distMeters(ll(pts[0]),ll(p))>=STAY_M))return null;   // ほとんど動いていない
  const t0=pts[0][2]*1000,t1=pts[pts.length-1][2]*1000;
  const t={id:Date.now(),name:md(t0)+' '+hm(t0)+'〜'+hm(t1)+(o.suffix||''),color:COLS[tracks.length%COLS.length],visible:true,pts,
    dist:Math.round(o.dist>0?o.dist:pathLen(pts)),ms:o.ms>0?o.ms:t1-t0,fare:o.fare>0?o.fare:0,t0,t1};
  tracks.push(t);const ok=saveTracks();draw(t);renderLayerPanel();
  if(!ok)say('端末の保存容量が足りず、この軌跡は画面を閉じると消えます');
  return t;
}
// 精算：最後の位置を足して軌跡にする。戻り値は保存した軌跡（保存しなかったら null）
function settle(o){
  if(!rec)return null;
  const p=last();if(lastFix&&Date.now()-lastFix.t<60000&&(!p||lastFix.t-p[2]*1000>3000))take(lastFix);
  const t=makeTrack(rec,o||{});discard();
  if(t){fit(t);say('移動の軌跡（'+t.pts.length+'点）をレイヤーに保存しました');}
  return t;
}
function onStop(){   // メーターを使わない設定のときは精算ボタンがないので、追跡を止めた時点で軌跡にする
  if(rec&&!taxiOn&&!settle({}))say('移動がほとんどないため、軌跡は保存しませんでした');
}

/* ---------- 地図に描く ---------- */
function draw(t){
  undraw(t.id);const o={lines:[],ends:[],dots:[]};
  const segs=[];let cur=[t.pts[0]];
  for(let i=1;i<t.pts.length;i++){const a=t.pts[i-1],b=t.pts[i];
    if(b[2]-a[2]>GAP){if(cur.length>1)segs.push({p:cur});segs.push({p:[a,b],gap:true});cur=[b];}else cur.push(b);}
  if(cur.length>1)segs.push({p:cur});
  segs.forEach(s=>{const path=s.p.map(ll);
    if(s.gap)o.lines.push(new google.maps.Polyline({path,strokeOpacity:0,zIndex:4,icons:[{icon:{path:'M 0,-1 0,1',strokeColor:t.color,strokeOpacity:.95,scale:3},offset:'0',repeat:'12px'}]}));
    else{o.lines.push(new google.maps.Polyline({path,strokeColor:mapIsDark()?'#000':'#ffffff',strokeOpacity:.7,strokeWeight:7,zIndex:3,clickable:false}));
      const l=new google.maps.Polyline({path,strokeColor:t.color,strokeOpacity:.95,strokeWeight:3.8,zIndex:4});l.__c=1;o.lines.push(l);}});
  o.lines.forEach(l=>l.addListener('click',e=>info(t,e.latLng)));
  // 1分ごとの点（同じ場所に止まっていた間は1つにまとめる）
  for(let i=0;i<t.pts.length;){let j=i;while(j+1<t.pts.length&&t.pts[j+1][0]===t.pts[i][0]&&t.pts[j+1][1]===t.pts[i][1])j++;
    const a=hm(t.pts[i][2]*1000),b=hm(t.pts[j][2]*1000);
    const m=zoomPin(new google.maps.Marker({position:ll(t.pts[i]),icon:dotIc(t.color),title:a===b?a:a+'〜'+b,zIndex:5}));
    m.addListener('click',()=>info(t,m.getPosition()));o.dots.push(m);i=j+1;}
  [[t.pts[0],'乗'],[t.pts[t.pts.length-1],'降']].forEach(([p,s])=>{
    const m=zoomPin(new google.maps.Marker({position:ll(p),icon:pinIcon(t.color,1.4),label:{text:s,fontSize:'10px',color:'#fff',fontWeight:'700'},zIndex:6}));
    m.addListener('click',()=>info(t,m.getPosition()));o.ends.push(m);});
  obj.set(t.id,o);show(t);
}
function dotIc(c){return {path:google.maps.SymbolPath.CIRCLE,scale:3.6,fillColor:'#ffffff',fillOpacity:1,strokeColor:c,strokeWeight:2};}
function show(t){const o=obj.get(t.id);if(!o)return;const m=t.visible!==false?map:null,d=m&&(map.getZoom()||0)>=DOT_ZOOM?map:null;
  o.lines.concat(o.ends).forEach(x=>x.setMap(m));o.dots.forEach(x=>x.setMap(d));}
function undraw(id){const o=obj.get(id);if(!o)return;o.lines.concat(o.ends,o.dots).forEach(x=>x.setMap(null));obj.delete(id);}
function dotsSync(){const on=(map.getZoom()||0)>=DOT_ZOOM;if(on===dotsOn)return;dotsOn=on;tracks.forEach(show);}   // 引いたときは点を隠して線だけにする
function fit(t){if(typeof liveFollow!=='undefined'&&liveWatchId!=null){liveFollow=false;liveFabUi();}   // 追従で元の位置に戻されないように
  const b=new google.maps.LatLngBounds();t.pts.forEach(p=>b.extend(ll(p)));
  const mt=document.getElementById('taxiMeter'),h=mt&&mt.classList.contains('open')&&mt.classList.contains('dock-b')?mt.offsetHeight+30:60;
  map.fitBounds(b,{top:130,bottom:Math.min(h,innerHeight*.5),left:40,right:70});}
function info(t,pos){
  const row=(a,b)=>`<div class="meta">${a}：<b>${b}</b></div>`;
  infoWindow.setContent(`<div class="popup"><h3>${esc(t.name)}</h3>${row('乗車',md(t.t0)+' '+hm(t.t0))}${row('降車',hm(t.t1))}${row('移動',(t.dist/1000).toFixed(2)+'km・'+taxiDurJ(t.ms))}${t.fare?row('メーター（演出）','¥'+taxiFmt(t.fare)):''}${row('記録',t.pts.length+'点（1分ごと）')}</div>`);
  infoWindow.setPosition(pos);infoWindow.open(map);curInfoMarker=null;
}

/* ---------- レイヤー ---------- */
function layerHtml(){
  if(!tracks.length)return '';
  const any=tracks.some(t=>t.visible!==false);
  let h=`<div class="ly-item ly-grp" id="trkGrpHead"><span class="ly-caret">${expanded?'▾':'▸'}</span><span class="ly-sw trk-all${any?' on':''}" title="すべての軌跡の表示/非表示" style="border:1px solid ${COLS[0]};"></span><span class="ly-name">移動の軌跡 (${tracks.length})<small style="color:var(--muted);font-weight:500;">　${expanded?'タップで閉じる':'タップで一覧'}</small></span><button class="ly-del trk-delall" title="軌跡をすべて削除">${TRASH}</button></div>`;
  if(expanded)h+='<div class="ly-subwrap">'+tracks.map(t=>`<div class="ly-item ly-subitem"><span class="ly-sw trk-sw${t.visible!==false?' on':''}" data-id="${t.id}" style="border:1px solid ${t.color};"></span><span class="ly-name trk-go" data-id="${t.id}" style="cursor:pointer;">${esc(t.name)}<br><small style="color:var(--muted);font-weight:500;">${(t.dist/1000).toFixed(1)}km・${fmtDuration(t.ms/1000)}${t.fare?'・¥'+taxiFmt(t.fare):''}</small></span><button class="ly-del trk-ren" data-id="${t.id}" title="名前を変更">${PEN}</button><button class="ly-color trk-col" data-id="${t.id}" style="background:${t.color};" title="色を変更"></button><button class="ly-del trk-del" data-id="${t.id}" title="この軌跡を削除">${TRASH}</button></div>`).join('')+'</div>';
  return h;
}
function layerBind(list){
  const by=e=>tracks.find(t=>t.id===+e.dataset.id),each=(q,fn)=>list.querySelectorAll(q).forEach(b=>b.onclick=ev=>{ev.stopPropagation();const t=by(b);if(t)fn(t,b);});
  const head=list.querySelector('#trkGrpHead');if(!head)return;
  head.onclick=()=>{expanded=!expanded;renderLayerPanel();};
  list.querySelector('.trk-all').onclick=ev=>{ev.stopPropagation();const v=!tracks.some(t=>t.visible!==false);tracks.forEach(t=>{t.visible=v;show(t);});saveTracks();renderLayerPanel();};
  list.querySelector('.trk-delall').onclick=ev=>{ev.stopPropagation();if(!confirm('移動の軌跡 '+tracks.length+'件をすべて削除します。元に戻せません。よろしいですか？'))return;tracks.forEach(t=>undraw(t.id));tracks=[];saveTracks();renderLayerPanel();};
  each('.trk-sw',t=>{t.visible=t.visible===false;show(t);saveTracks();renderLayerPanel();});
  each('.trk-go',t=>{if(t.visible===false){t.visible=true;show(t);saveTracks();renderLayerPanel();}fit(t);});
  each('.trk-ren',t=>{const v=prompt('軌跡の名前',t.name);if(v==null||!v.trim())return;t.name=v.trim().slice(0,60);saveTracks();renderLayerPanel();});
  each('.trk-col',(t,b)=>openColorPalette(b,t.color,c=>{t.color=c;draw(t);saveTracks();renderLayerPanel();}));
  each('.trk-del',t=>{if(!confirm('軌跡「'+t.name+'」を削除します。元に戻せません。よろしいですか？'))return;undraw(t.id);tracks=tracks.filter(x=>x!==t);saveTracks();renderLayerPanel();});
}
function load(a,keep){   // 端末の保存分・保存したレイヤーから読み込む
  tracks.forEach(t=>undraw(t.id));
  tracks=(Array.isArray(a)?a:[]).map(t=>Object.assign({},t,{pts:okPts(t&&t.pts),color:/^#[0-9a-f]{6}$/i.test(t&&t.color)?t.color:COLS[0],id:+(t&&t.id)||0,dist:+(t&&t.dist)||0,ms:+(t&&t.ms)||0,fare:+(t&&t.fare)||0})).filter(t=>t.id&&t.pts.length>1);
  tracks.forEach(draw);if(!keep)saveTracks();
}

/* ---------- 起動 ---------- */
function recover(){   // 精算の前に閉じられた記録を軌跡にする。別のタブで記録中（新しい記録）なら触らない
  if(rec)return;
  let r=null;try{r=JSON.parse(localStorage.getItem(K_REC)||'null');}catch(e){}
  if(!r)return;const pts=okPts(r.pts),lt=pts.length?pts[pts.length-1][2]*1000:(r.t0||0);
  if(r.sid!==sid&&Date.now()-lt<180000){setTimeout(recover,180000);return;}
  try{localStorage.removeItem(K_REC);}catch(e){}
  if(makeTrack(r,{suffix:'（精算前に終了）'}))setTimeout(()=>say('前回、精算の前に閉じた移動の記録を、軌跡としてレイヤーに保存しました'),3000);   // 起動時の案内に上書きされないように少し待つ
}
function clearAll(){tracks.forEach(t=>undraw(t.id));tracks=[];saveTracks();}   // 「すべて消去」ボタン：保存した軌跡を全部消す（記録中のものは続ける）
window.trackLog={clearAll,onFix,begin,settle,discard,onStop,layerHtml,layerBind,load,recording:()=>rec?rec.pts.length:0,exportList:()=>tracks.filter(t=>t.visible!==false&&obj.get(t.id)).map(t=>{const o=obj.get(t.id);return {name:t.name,objs:[...o.lines,...o.ends,...o.dots]};}),count:()=>tracks.length,serialize:()=>tracks.map(plain)};
(function wait(n){
  if(typeof map!=='undefined'&&map&&window.google&&google.maps&&google.maps.Marker&&map.getZoom()!=null){
    if(!hooked){hooked=true;map.addListener('zoom_changed',dotsSync);}
    let a=[];try{a=JSON.parse(localStorage.getItem(K_TR)||'[]');}catch(e){}
    load(a,true);recover();renderLayerPanel();return;}
  if(n<400)setTimeout(()=>wait(n+1),150);
})(0);
})();
