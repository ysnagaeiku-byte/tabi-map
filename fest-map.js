// 本祭支援ツール（?m=senshu）専用の地図の描画と内蔵データ。index-google.html の本体の直前に読み込む（ふだんの画面では読み込まない）。
// 本体の変数・関数は、呼ばれた時に使うだけなので先に読んでよい。変えたら index-google.html の ?v= を上げる。
/* ===== 試験用ページ（学園祭・本部用）の地図描画 ==========================================
   対象：専修大学 生田キャンパス 〜 向ヶ丘遊園駅の導線（将来は生田駅・登戸駅まで拡張予定）
   内蔵データ（取得待ちなしで描画。形状は © OpenStreetMap contributors / ODbL 由来）
     FEST_CAMPUS キャンパス外周69点／FEST_BLD 建物63棟（外形・高さ=PLATEAU、名称=大学公式の配置図・OSM・位置照合の推定）
     FEST_VEH 車両動線（構内道路・構内を通る道路・周辺の道路。幅員つき）／FEST_VENT 車両の出入り地点／FEST_PARK 駐車場／FEST_BUS・FEST_BSTOP 路線バス
     FEST_FAC 構内の施設
   ※OSMの構内情報は部分的なので、本部用の正確な動線・施設は簡易編集で足していく前提。
   ベースマップ：標準（建物・道路を強調）／航空写真／3D（ベクター地図のMap IDがあれば建物が立体） */
const FEST_BOUNDS={s:35.6068,w:139.5496,n:35.6190,e:139.5668};
const FEST_STATIONS=[
  {n:'向ヶ丘遊園駅',lat:35.617508,lng:139.564790,main:true},
  {n:'生田駅',lat:35.615039,lng:139.542241},
  {n:'登戸駅',lat:35.621113,lng:139.569546}
];
const FEST_FAC_JP={gate:'門・ゲート',atm:'ATM',cafe:'カフェ',fast_food:'飲食',vending_machine:'自販機',
  bicycle_rental:'駐輪・レンタサイクル',post_box:'郵便ポスト',telephone:'公衆電話',recycling:'リサイクル',
  waste_basket:'ゴミ箱',toilets:'トイレ',parking:'駐車場',convenience:'コンビニ'};
let festBase='map', festCampusOn=false, festWayOn=false, festFacOn=false, festOsmOn=false;
let festShapes=[], festLabels=[], festWayShapes=[], festFacShapes=[], festOsmData=null;
let festZoomHooked=false, festMapId='';
// 標準地図で「建物・道路を識別しやすく」するスタイル（試験用ページのみ／ラスター地図のとき）
const FEST_EMPH_LIGHT=[
  {featureType:'poi',elementType:'labels',stylers:[{visibility:'off'}]},
  {featureType:'poi.school',elementType:'geometry',stylers:[{color:'#eceff7'}]},
  {featureType:'landscape.man_made',elementType:'geometry.fill',stylers:[{color:'#dfe4ef'}]},
  {featureType:'landscape.man_made',elementType:'geometry.stroke',stylers:[{color:'#a7b0c4'},{weight:1.2}]},
  {featureType:'road',elementType:'geometry.fill',stylers:[{color:'#ffffff'}]},
  {featureType:'road',elementType:'geometry.stroke',stylers:[{color:'#97a1b4'},{weight:0.9}]},
  {featureType:'road.arterial',elementType:'geometry.fill',stylers:[{color:'#ffeeb0'}]},
  {featureType:'road.highway',elementType:'geometry.fill',stylers:[{color:'#ffd166'}]},
  {featureType:'road',elementType:'labels.text.fill',stylers:[{color:'#59636f'}]},
  {featureType:'transit',stylers:[{visibility:'on'}]},
  {featureType:'transit.line',elementType:'geometry',stylers:[{color:'#c3c9d6'}]},
  {featureType:'water',elementType:'geometry',stylers:[{color:'#cfe0f3'}]}
];
const FEST_EMPH_DARK=[
  {featureType:'poi',elementType:'labels',stylers:[{visibility:'off'}]},
  {featureType:'landscape.man_made',elementType:'geometry.fill',stylers:[{color:'#2b3344'}]},
  {featureType:'landscape.man_made',elementType:'geometry.stroke',stylers:[{color:'#5a6680'},{weight:1.2}]},
  {featureType:'road',elementType:'geometry.fill',stylers:[{color:'#3a4354'}]},
  {featureType:'road',elementType:'geometry.stroke',stylers:[{color:'#6b7792'},{weight:0.9}]},
  {featureType:'road.arterial',elementType:'geometry.fill',stylers:[{color:'#5c5330'}]},
  {featureType:'transit',stylers:[{visibility:'on'}]}
];
function festMapIdGet(){   // 3D（ベクター地図）の Map ID：端末の設定（個別の上書き）→ 公開時に埋め込んだ値
  try{const v=localStorage.getItem('tabi_fest_mapid');if(v)return v;}catch(e){}
  const inj=(window.__TABI_KEYS__||{}).festMapId;return (inj&&!/^__.*__$/.test(inj))?inj:'';}
// 既定の画角：構内全体を斜め上から、少し引きで（ユーザー指定のアングル。画面幅に合わせてズームを調整）。向きは FEST_ROT_HEADING
const FEST_CAM={center:{lat:35.6101,lng:139.5546},zoom:17.0,tilt:37};   // 傾き：以前の47°より10°真上寄り
function festCamZoom(){const w=(map&&map.getDiv&&map.getDiv().clientWidth)||910;   // 縦長のスマホは横幅で合わせると引きすぎるので寄せる（幅600px以下で+1.0、600〜900pxは段階的に）
  const nb=w<=600?1.0:(w<900?1.0*(900-w)/300:0);return Math.max(15.6,Math.min(18.2,FEST_CAM.zoom+Math.log2(w/910)+nb));}
const festSmall=()=>window.innerWidth<=600;   // スマホ：学内施設の文字などを少し小さく
let festFitCam=null;   // 既定の視点に合わせた直後のカメラ（画面の大きさが変わったとき、そのままなら合わせ直す）
function festAtFit(){if(!festFitCam||!map||!map.getCenter)return false;const c=map.getCenter();if(!c)return false;
  return Math.abs(c.lat()-festFitCam.lat)<2e-5&&Math.abs(c.lng()-festFitCam.lng)<2e-5&&Math.abs((map.getZoom()||0)-festFitCam.z)<0.02;}
function festFit(){
  setTimeout(()=>{try{const c=map&&map.getCenter&&map.getCenter();if(c)festFitCam={lat:c.lat(),lng:c.lng(),z:map.getZoom()||0};}catch(e){}},0);
  if(fest3d){try{fest3d.flyCameraTo({endCamera:Object.assign({},FEST_P3D_CAM,{heading:festP3dHeading()}),durationMillis:1200});}catch(e){}return;}
  if(!map)return;
  if(festMapId){
    const cam={center:FEST_CAM.center,zoom:festCamZoom(),tilt:festBase==='3d'?FEST_CAM.tilt:0,heading:festRotOn?FEST_ROT_HEADING:0};
    if(map.moveCamera)map.moveCamera(cam);else{map.setCenter(cam.center);map.setZoom(cam.zoom);map.setTilt(cam.tilt);map.setHeading(cam.heading);}
    return;
  }
  map.setCenter(FEST_CAM.center);map.setZoom(Math.round(festCamZoom()));   // ラスター地図は回転・傾斜なし
}
function festSetBase(b){
  festBase=(['map','white','sat','3d','p3d'].indexOf(b)>=0)?b:'map';
  try{localStorage.setItem('fest_base',festBase);}catch(e){}
  const seg=document.getElementById('festBaseSeg');
  festBaseSegUi();
  if(!map)return;
  if(festBase!=='white')festWhiteOff();
  if(festBase==='p3d'){festB3dSync();festP3dOpen();updateMapOverlayInfo();festTiltUi();return;}   // 実写3D（フォトリアル）は別の地図要素を重ねる
  festP3dClose();
  const vec=!!festMapId;                       // ベクター地図なら標準地図のままでも建物が立体になる
  if(festBase==='white'){                      // 白地図：Googleの地図を白で覆い、国土地理院の道路縁・建物線を描く
    festWhiteOn();map.setTilt(0);
  }else if(festBase==='3d'){
    map.setMapTypeId(vec?'roadmap':'hybrid');  // ベクター未設定のときはGoogleの45°斜め写真で代用
    map.setTilt(vec?FEST_CAM.tilt:45);
    if(!vec){showStatus('3D：ベクター地図のMap IDが未設定のため、Googleの45°斜め写真で表示します（設定→本祭支援ツールで登録）',false);hideStatusLater();}
  }else{
    map.setMapTypeId(festBase==='sat'?'hybrid':'roadmap');
    map.setTilt(0);
  }
  festApplyHeading();festTiltUi();
  applyMapStyles();updateMapOverlayInfo();
  if(festCampusOn)festDrawCampus(true);        // 航空写真・白地図では配色を変える（3Dの立体化もここで連動）
  else festB3dSync();
  if(festWayOn)festDrawWays(true,true);        // 3D（高低差あり）⇔ それ以外で動線・印の描き方が変わる
  try{festShRender();}catch(e){}               // 位置情報共有：車両の印
}
// --- キャンパス外周・建物・駅
const festPkBig=k=>!!(k.fee||k.id==='P1');   // Pを大きく出す駐車場：有料と9号館駐車場（P1）
let festZoomIn=[], festZoomInSt=null;   // 既定のアングルでは極小、寄ると通常の大きさで出す印（Googleの印）
function festZoomInUi(){
  if(!map)return;const on=(map.getZoom()||0)>=festCamZoom()+0.5;festZoomInSt=on;
  festZoomIn=festZoomIn.filter(m=>festShapes.indexOf(m)>=0);
  festZoomIn.forEach(m=>{if(!(m instanceof google.maps.Marker))return;
    if(m.__ln){if(m.__vis!==on){m.__vis=on;m.setOptions({visible:on});}return;}   // 出店区画の提灯：既定の視点では出さない
    if(m.__big!==on){m.__big=on;const z=on?15:8;   // 既定の視点では極小、寄ると通常の大きさ
    m.setIcon({url:FEST_GB_ICON,scaledSize:new google.maps.Size(z,z),anchor:new google.maps.Point(z/2,z/2)});}});
}
function festDrawCampus(on){
  festCampusOn=!!on;
  festShapes.forEach(s=>s.setMap(null));festShapes=[];
  festLabels.forEach(m=>m.setMap(null));festLabels=[];
  if(!festCampusOn){festB3dSync();try{renderToolMenu();}catch(e){}updateMapOverlayInfo();return;}
  const sat=(festBase==='sat'||festBase==='3d'), dark=(currentTheme==='dark'&&festBase!=='white'), tilt3d=(festBase==='3d'), wh=(festBase==='white');
  const light=sat||dark, lcls=light?'fest-lbl-d':'fest-lbl';
  const roof3d=festB3dWanted();   // 3D立体化中は建物名を屋上の高さに出す（地図側のラベルは作らない）
  // 3D（傾斜）では地図側の建物が立ち上がるため、地面に貼り付く塗りつぶしは描かない（建物名と外周だけ）
  const terr=festPinsActive();   // 3Dの高低差ON：外周・駐車場は地形に沿ってWebGLで描き、印は地形の高さに置く
  if(!terr)festShapes.push(new google.maps.Polygon({paths:FEST_CAMPUS.map(p=>({lat:p[0],lng:p[1]})),
    strokeColor:'#7048e8',strokeOpacity:tilt3d?.7:.95,strokeWeight:tilt3d?2:2.6,fillColor:'#7048e8',fillOpacity:tilt3d?0:(sat?.03:.05),map,clickable:false,zIndex:3}));
  FEST_PARK.forEach(k=>{   // 駐車場（キャンパス詳細の一部）
    if(!terr){const pg=new google.maps.Polygon({paths:k.p.map(p=>({lat:p[0],lng:p[1]})),strokeColor:k.fee?'#e67700':'#1971c2',strokeOpacity:.9,strokeWeight:1.5,fillColor:k.fee?'#ffd43b':'#4dabf7',fillOpacity:k.fee?.38:.22,map,clickable:true,zIndex:3});   // 有料は黄色
      pg.addListener('click',e=>festVehInfo(k,e.latLng));festShapes.push(pg);festVehObj[k.id]=pg;}
    const big=festPkBig(k),pw=k.bk?14:(big?15:12),ph=k.bk?Math.round(pw*15/17):pw;   // 有料・9号館駐車場は大きいP、その他は少し小さく。バイクは三角にP
    festShapes.push(festMk('pk_'+k.id,k.c[0],k.c[1],k.bk?'<div class="fp-mc">'+FEST_MC_SVG+'</div>':'<div class="fp-p'+(big?'':' sm')+'">P</div>',k.n,()=>festVehInfo(k,null),
      {clickable:true,zIndex:6,icon:{url:k.bk?FEST_MC_ICON:FEST_P_ICON,scaledSize:new google.maps.Size(pw,ph),anchor:new google.maps.Point(pw/2,ph/2)}}));
  });
  FEST_AREAS.forEach(a=>{if(a.k!=='garbage')return;   // ごみ収集場所（本祭期間）：茶色の区画＋印（印は既定のアングルでは極小）
    if(!terr){const pg=new google.maps.Polygon({paths:a.p.map(p=>({lat:p[0],lng:p[1]})),strokeColor:'#8a5a2b',strokeOpacity:.9,strokeWeight:1.5,fillColor:'#c9a26b',fillOpacity:.45,map,clickable:true,zIndex:3});
      pg.addListener('click',()=>festAreaInfo(a));festShapes.push(pg);}
    const m=festMk('gb_'+a.id,a.c[0],a.c[1],'<div class="fp-gb">'+FEST_GB_SVG+'</div>',a.n,()=>festAreaInfo(a),
      {clickable:true,zIndex:6,icon:{url:FEST_GB_ICON,scaledSize:new google.maps.Size(15,15),anchor:new google.maps.Point(7.5,7.5)}});
    m.__zIn=true;festShapes.push(m);festZoomIn.push(m);
  });
  FEST_AREAS.forEach(a=>{if(!a.sh)return;   // 出店区画（本祭期間）：地面を塗り分け（色は建物と同じように変えられる）＋寄ると提灯の印
    const col=festAreaColor(a);
    if(!terr){const pg=new google.maps.Polygon({paths:a.p.map(p=>({lat:p[0],lng:p[1]})),strokeColor:festMix(col,'#000000',.35),strokeOpacity:.9,strokeWeight:1.2,fillColor:col,fillOpacity:.6,map,clickable:true,zIndex:3});
      pg.addListener('click',()=>festAreaInfo(a));festShapes.push(pg);}
    const m=festMk('ln_'+a.id,a.c[0],a.c[1],'<div class="fp-ln">'+FEST_LN_SVG+'</div>',a.n,()=>festAreaInfo(a),
      {clickable:true,zIndex:6,visible:false,icon:{url:FEST_LN_ICON,scaledSize:new google.maps.Size(16,20),anchor:new google.maps.Point(8,10)}});
    m.__zIn=true;m.__ln=true;festShapes.push(m);festZoomIn.push(m);
  });
  festZoomInUi();
  festBldPoly={};
  const uni={},uSkip=new Set();   // 白地図：建物群（9号館など）は外形を1つにまとめて縁取る。中に入る名前のない小さな建物は描かない
  if(wh){const G={};FEST_BLD.forEach(b=>{if(b.st)return;const k=festBldGroupKey(b);if(k)(G[k]=G[k]||[]).push(b);});
    Object.values(G).forEach(M=>{if(M.length<2)return;const ring=festUnionRing(M.map(b=>b.p));if(!ring)return;
      const o={ring,main:M.find(b=>!b.nl)||M[0],ids:M.map(b=>b.id),done:false};M.forEach(b=>uni[b.id]=o);
      FEST_BLD.forEach(x=>{if(x.n||uni[x.id])return;const c=x.c||x.p[0];if(festPip(c[1],c[0],ring.map(q=>[q[1],q[0]])))uSkip.add(x.id);});});}
  FEST_BLD.forEach(b=>{
    if(festTiny(b)&&(wh||tilt3d))return;   // 名前のない極小の付属物は3D・白地図では描かない
    if(wh&&(b.st||uSkip.has(b.id)))return;   // 白地図：10号館の大階段は描かない
    const U=wh?uni[b.id]:null;if(U&&U.done)return;
    const named=!!b.n;
    if(!tilt3d){   // 名称あり＝紫、名称未確認＝グレー（仮番号を表示）。タップで詳細
      const bb=U?U.main:b;
      const cc=festBldColor(bb);   // 一括・個別で色を変えた建物
      const po={paths:(U?U.ring:b.p).map(p=>({lat:p[0],lng:p[1]})),
        strokeColor:cc?(light?festMix(cc,'#ffffff',.45):festMix(cc,'#000000',.42)):(named?(light?'#d0bfff':'#5f3dc4'):(light?'#ced4da':(wh?'#495057':'#6c757d'))),strokeOpacity:.95,strokeWeight:(named||cc)?1.4:1,
        fillColor:cc||(named?(light?'#845ef7':(wh?'#b197fc':'#9775fa')):(light?'#adb5bd':(wh?'#dee2e6':'#868e96'))),fillOpacity:cc?(sat?.55:(wh?.5:.5)):(named?(sat?.5:(wh?.38:.42)):(sat?.4:(wh?.6:.3))),map,clickable:true,zIndex:4};
      const pg=new google.maps.Polygon(po);
      pg.__base={strokeColor:po.strokeColor,strokeWeight:po.strokeWeight,fillColor:po.fillColor,fillOpacity:po.fillOpacity};   // 押して濃くした後に戻す色
      pg.addListener('click',e=>festBldClick(bb,e.latLng));
      festShapes.push(pg);if(U){U.done=true;U.ids.forEach(id=>festBldPoly[id]=pg);}else festBldPoly[b.id]=pg;
    }
    if(/駐車場/.test(b.fp||''))festShapes.push(festMk('fp_'+b.id,b.pc?b.pc[0]:b.c[0]-0.00013,b.pc?b.pc[1]:b.c[1],   /* pc＝Pの位置（6号館は中庭の中央）。その他の駐車場と同じく少し小さく */'<div class="fp-p sm">P</div>',b.n+'（本祭期間は駐車場としても利用）',null,
      {clickable:false,zIndex:6,icon:{url:FEST_P_ICON,scaledSize:new google.maps.Size(14,14),anchor:new google.maps.Point(7,7)}}));
    if(named&&!b.nl&&!roof3d)festLabels.push(new google.maps.Marker({position:{lat:b.c[0],lng:b.c[1]},map:null,clickable:false,zIndex:6,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
      label:{text:b.n,fontSize:festSmall()?(tilt3d?'8.5px':'8px'):(tilt3d?'9.5px':'9px'),fontWeight:'800',color:light?'#ffffff':'#2b1a66',className:lcls}}));
  });
  if(festBase==='map')FEST_VEH.filter(v=>v.t&&/WING/.test(v.n)).forEach(v=>{const a=v.p[0],b=v.p[v.p.length-1];   // 標準地図：トンネルの名前（白地図は白地図の側で表示）
    festLabels.push(new google.maps.Marker({position:{lat:(a[0]+b[0])/2-0.00006,lng:(a[1]+b[1])/2},map:null,clickable:false,zIndex:5,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
      label:{text:v.n,fontSize:'10px',fontWeight:'700',color:light?'#ffffff':'#495057',className:lcls}}));});
  FEST_EVAC.forEach(ev=>{   // 避難場所 A〜D（赤い丸に記号）。タップで対象の建物
    festShapes.push(festMk('ev_'+ev.k,ev.c[0],ev.c[1],'<div class="fp-row"><div class="fp-ev">'+ev.k+'</div><span class="fp-lb">避難場所 '+escapeHtml(ev.n)+'</span></div>','避難場所 '+ev.k+' '+ev.n,()=>festEvacInfo(ev),
      {clickable:true,zIndex:8,icon:{path:google.maps.SymbolPath.CIRCLE,scale:(festSmall()?8.5:10),fillColor:'#e03131',fillOpacity:1,strokeColor:'#ffffff',strokeWeight:2.5},
      label:{text:ev.k,fontSize:(festSmall()?'10.5px':'12px'),fontWeight:'900',color:'#ffffff'}},festSmall()?9.5:11,festSmall()?9.5:11));
    if(!terr)festLabels.push(new google.maps.Marker({position:{lat:ev.c[0]-0.00016,lng:ev.c[1]},map:null,clickable:false,zIndex:8,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
      label:{text:'避難場所 '+ev.n,fontSize:(festSmall()?'8.5px':'9.5px'),fontWeight:'800',color:light?'#ffc9c9':'#c92a2a',className:lcls}}));
  });
  FEST_STATIONS.forEach(s=>{
    festShapes.push(zoomPin(new google.maps.Marker({position:{lat:s.lat,lng:s.lng},map,clickable:false,zIndex:7,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:s.main?7:5.5,fillColor:'#1c7ed6',fillOpacity:1,strokeColor:'#ffffff',strokeWeight:2.2}})));
    festShapes.push(new google.maps.Marker({position:{lat:s.lat+0.00032,lng:s.lng},map,clickable:false,zIndex:7,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
      label:{text:s.n,fontSize:'10px',fontWeight:'800',color:light?'#ffffff':'#13487f',className:lcls}}));
  });
  festLabelZoom();
  if(!festZoomHooked){festZoomHooked=true;map.addListener('zoom_changed',()=>{const z=Math.floor(map.getZoom()||16);if(z!==festLblZ)festLabelZoom();
    if(((map.getZoom()||0)>=festCamZoom()+0.5)!==festZoomInSt)festZoomInUi();
    if(festBase==='white')festShiroStyle();});}   // 白地図の道の幅はズームに合わせる（0.25段ごと）
  if(festEmph.ids)festEmphApply();
  festB3dDirty=true;festB3dSync();
  try{renderToolMenu();}catch(e){}
  updateMapOverlayInfo();
}
let festLblZ=null;
function festLabelZoom(){   // ズームの段（整数）が変わったときだけ表示を切り替える（同じ地図への setMap は描き直しになるので避ける）
  if(!map)return;const z=map.getZoom()||16;festLblZ=Math.floor(z);
  const vis=(m,on)=>{const w=on?map:null;if(m.getMap()!==w)m.setMap(w);};
  festLabels.forEach(m=>vis(m,festCampusOn&&z>=(m.__id?18:17)));   // 仮番号は一段寄ってから
  festFacShapes.forEach(m=>{if(m.__lab)vis(m,festFacOn&&z>=18);});
  festWayShapes.forEach(m=>{if(m.__vlab)vis(m,festWayOn&&z>=17);});
  if(festBase==='white')festShiroStyle();
}
// --- 実写3D（Googleのフォトリアル3D＝Google Earth風）。2Dの地図の上に3D地図要素を重ねて表示する
const FEST_P3D_CAM={center:{lat:35.6103,lng:139.5552,altitude:60},range:1200,tilt:62,heading:330};
let fest3d=null, fest3dBox=null, fest3dLoading=false;
async function festP3dOpen(){
  if(fest3d||fest3dLoading)return;
  fest3dLoading=true;
  showStatus('実写3Dを読み込み中…',true);
  try{
    const {Map3DElement,Marker3DElement,Polyline3DElement}=await google.maps.importLibrary('maps3d');
    fest3dBox=document.createElement('div');fest3dBox.id='fest3d';
    const mapEl=document.getElementById('map');mapEl.parentNode.insertBefore(fest3dBox,mapEl.nextSibling);
    fest3d=new Map3DElement(Object.assign({mode:'HYBRID'},FEST_P3D_CAM,{heading:festP3dHeading()}));
    try{fest3d.addEventListener('gmp-tiltchange',festTiltUi);}catch(e){}
    fest3dBox.appendChild(fest3d);if(typeof gmAdd==='function')gmAdd('im');
    const P=a=>a.map(p=>({lat:p[0],lng:p[1]}));
    const line=(path,color,w,outer)=>{const o={path,strokeColor:color,strokeWidth:w,altitudeMode:'CLAMP_TO_GROUND',drawsOccludedSegments:true};
      if(outer){o.outerColor=outer;o.outerWidth=0.6;}fest3d.append(new Polyline3DElement(o));};
    const ring=P(FEST_CAMPUS);ring.push(ring[0]);
    line(ring,'#9775fa',5,'#ffffff');
    if(festWayOn){
      FEST_VEH.filter(festVehShown).forEach(w=>line(P(w.p),(FEST_VEH_ST[w.k]||FEST_VEH_ST.in).c,w.k==='edge'?5:7));   // 単色（白い縁なし）
    }
    // ラベルは「遠いと主要な建物だけ→寄るほど細かく」出し分け、重なるものは優先度の低い方を自動で隠す。
    // 既定の大きなピンではなく小さな点にし、地面からの棒（extruded）も出さない
    const dot=col=>{const t=document.createElement('template');
      t.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.2" fill="'+col+'" stroke="#ffffff" stroke-width="2"/></svg>';return t;};
    const mk=(lat,lng,label,alt,tier,prio,col,req)=>{
      const m=new Marker3DElement({position:{lat,lng,altitude:alt},altitudeMode:'RELATIVE_TO_GROUND',label,sizePreserved:true,
        drawsWhenOccluded:!!req,collisionBehavior:req?'REQUIRED':'OPTIONAL_AND_HIDES_LOWER_PRIORITY',collisionPriority:prio,zIndex:prio});
      try{m.append(dot(col));}catch(e){}
      festP3dMk.push({m,tier,on:false});};
    festP3dMk=[];
    if(festCampusOn)FEST_BLD.forEach(b=>{if(!b.n||b.nl)return;const a=b.a||0;
      mk(b.c[0],b.c[1],b.n,(b.h||12)+3,b.lz?3:(a>=2000?1:(a>=700?2:3)),Math.min(9999,Math.round(a/10)),'#7048e8',false);});
    FEST_STATIONS.forEach(s=>mk(s.lat,s.lng,s.n,30,0,10000,'#1c7ed6',true));
    if(festFacOn)FEST_FAC.forEach(f=>mk(f.c[0],f.c[1],(f.n||FEST_FAC_JP[f.k]||f.k),6,4,1,'#0ca678',false));
    festP3dTier();
    let rq=0;fest3d.addEventListener('gmp-rangechange',()=>{if(rq)return;rq=requestAnimationFrame(()=>{rq=0;festP3dTier();});});
    try{festShRender();}catch(e){}   // 位置情報共有：車両の印を実写3Dにも
    statusEl.classList.remove('show');
  }catch(e){
    console.warn('p3d',e);festP3dClose();
    showStatus('実写3Dを読み込めませんでした（未対応の地域、またはAPIの設定をご確認ください）',false);hideStatusLater();
    fest3dLoading=false;festSetBase(festMapId?'3d':'map');return;
  }
  fest3dLoading=false;
}
function festP3dClose(){if(fest3dBox)fest3dBox.remove();fest3d=null;fest3dBox=null;festP3dMk=[];}
let festP3dMk=[];
function festP3dTier(){   // カメラの距離(range)で表示する段階を決める：0=駅 1=大きな建物 2=中規模 3=その他の名前つき 4=施設
  if(!fest3d)return;const r=fest3d.range||FEST_P3D_CAM.range, t=r>800?1:(r>450?2:(r>250?3:4));
  festP3dMk.forEach(o=>{const want=o.tier<=t;if(want&&!o.on){fest3d.append(o.m);o.on=true;}else if(!want&&o.on){o.m.remove();o.on=false;}});
}
// --- 白地図（国土地理院 基盤地図情報の道路縁・建物外周線・鉄道・水涯線を白地に描く）
//     データは fest-shiro.json（約210KB）。白地図を初めて開いたときだけ読み込む。構内の建物は FEST_BLD（PLATEAU）で描く
const FEST_DATA_V=7;
const FEST_P_ICON='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22"><rect x="1" y="1" width="20" height="20" rx="4" fill="#1971c2" stroke="#ffffff" stroke-width="2"/><path d="M8 17V5.5h4.2a3.6 3.6 0 0 1 0 7.2H8" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round"/></svg>');
const FEST_MC_SVG='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="12.4" viewBox="0 0 22 19.4"><path d="M11 1.6 20.6 18H1.4Z" fill="#1971c2" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.9 16.2V8.6h2.5a2.25 2.25 0 0 1 0 4.5H8.9" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linejoin="round"/></svg>';   // バイク置き場：三角の枠にP
const FEST_MC_ICON='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(FEST_MC_SVG);
const FEST_GB_SVG='<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 18 18"><rect x="1" y="1" width="16" height="16" rx="3.5" fill="#8a5a2b" stroke="#ffffff" stroke-width="1.6"/><path d="M5 6.2h8M7.4 6.2V4.8h3.2v1.4M6.1 7.6l.6 5.8h4.6l.6-5.8" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';   // ごみ収集場所：ごみ箱の印
const FEST_GB_ICON='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(FEST_GB_SVG);
const FEST_LN_SVG='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="20" viewBox="0 0 16 20"><path d="M8 0v2" stroke="#212529" stroke-width="1.2"/>'   // 出店区画の印：提灯
  +'<rect x="4.4" y="1.6" width="7.2" height="2.3" rx=".7" fill="#212529" stroke="#ffffff" stroke-width=".8"/><ellipse cx="8" cy="10.2" rx="6.7" ry="6.1" fill="#e03131" stroke="#ffffff" stroke-width="1.2"/>'
  +'<path d="M2.3 8.1h11.4M1.6 10.2h12.8M2.3 12.3h11.4" stroke="#a51111" stroke-width=".8"/><rect x="4.4" y="16.1" width="7.2" height="2.3" rx=".7" fill="#212529" stroke="#ffffff" stroke-width=".8"/></svg>';
const FEST_LN_ICON='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(FEST_LN_SVG);
const FEST_SHIRO_ST={rd:{c:'#5c6370',w:1,z:0},sw:{c:'#b5bbc4',w:.8,z:17},bk:{c:'#5f6670',w:1,z:15},bd:{c:'#9ba2ac',w:.75,z:15},wl:{c:'#4a90d9',w:1,z:0}};
let festShiro=null, festShiroLoading=false, festShiroData=null, festShiroLines=[], festShiroTowns=[], festWhiteOv=null, festShiroRdC=null, festShiroRdF=null;   // RdC/RdF＝白地図の道路（縁取り／中の白）
function festDecode(e){   // Google式の折れ線エンコード（精度1e-6）→[[lat,lng],...]
  const out=[];let i=0,la=0,ln=0;
  while(i<e.length){
    for(let k=0;k<2;k++){let sh=0,r=0,c;do{c=e.charCodeAt(i++)-63;r|=(c&31)<<sh;sh+=5;}while(c>=32);
      const d=(r&1)?~(r>>1):(r>>1);if(k)ln+=d;else la+=d;}
    out.push([la/1e6,ln/1e6]);
  }
  return out;
}
function festWhiteTile(){
  if(!festWhiteTile.u){const c=document.createElement('canvas');c.width=c.height=4;const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,4,4);festWhiteTile.u=c.toDataURL('image/png');}
  return festWhiteTile.u;
}
function festWhiteType(){return new google.maps.ImageMapType({getTileUrl:()=>festWhiteTile(),tileSize:new google.maps.Size(256,256),minZoom:3,maxZoom:22,name:'白地図'});}
function festWhiteOn(){
  if(!map.mapTypes.get('fest_white'))map.mapTypes.set('fest_white',festWhiteType());
  map.setMapTypeId(festRotOn&&festWhiteVec?'roadmap':'fest_white');   // 回転できない端末と分かっている場合は最初からベクターの標準地図＋白い下地
  if(!festWhiteOv){festWhiteOv=festWhiteType();map.overlayMapTypes.insertAt(0,festWhiteOv);}   // ベクター地図で独自の地図種別が効かない場合に備えて下地も白で覆う
  if(!festWhiteCover){const B=FEST_BOUNDS,m=0.03;   // 回転してもずれない白い下地（ベクター地図では図形として描かれる）
    festWhiteCover=new google.maps.Polygon({paths:[{lat:B.s-m,lng:B.w-m},{lat:B.s-m,lng:B.e+m},{lat:B.n+m,lng:B.e+m},{lat:B.n+m,lng:B.w-m}],
      strokeOpacity:0,strokeWeight:0,fillColor:'#ffffff',fillOpacity:1,clickable:false,zIndex:-1});}
  festWhiteCover.setMap(map);
  festShiroShow(true);
}
function festWhiteOff(){
  if(festWhiteOv){removeOverlay(festWhiteOv);festWhiteOv=null;}
  if(festWhiteCover)festWhiteCover.setMap(null);
  festShiroShow(false);
}
// --- 地図の向き：「遊園側を手前」＝向ヶ丘遊園駅から歩いて来る人が見慣れた向き（ほぼ南が上・北が下。大学の配置図と同じ）
//     構内を通る道路（V09・正門前〜図書館前の直線部分は方位約197°）が画面の奥へまっすぐ伸びるよう、真南から17°回す
//     回転はベクター地図（Map ID）のときだけ。建物名などの文字は回転しても正立のまま
const FEST_ROT_HEADING=197;
let festRotOn=false, festWhiteVec=false, festWhiteCover=null;
function festRotLoad(){try{const v=localStorage.getItem('fest_rot');festRotOn=(v===null)?true:(v==='1');}catch(e){festRotOn=true;}}   // 未設定なら遊園側（既定の向き）
function festRotUi(){const b=document.getElementById('festRotBtn');if(!b)return;b.classList.toggle('on',festRotOn);b.setAttribute('aria-pressed',festRotOn?'true':'false');}
function festP3dHeading(){return festRotOn?FEST_ROT_HEADING:FEST_P3D_CAM.heading;}
function festRotToggle(){
  if(!map)return;
  if(festBase!=='p3d'&&!festMapId){showStatus('地図の回転はベクター地図のときだけ使えます（設定→本祭支援ツールでMap IDを登録）',false);hideStatusLater();return;}
  festRotOn=!festRotOn;try{localStorage.setItem('fest_rot',festRotOn?'1':'0');}catch(e){}
  festRotUi();
  if(festBase==='white'&&!festRotOn&&festWhiteVec)map.setMapTypeId('fest_white');
  festApplyHeading();
  showStatus(festRotOn?'向ヶ丘遊園側を手前に表示しました（ほぼ南が上・構内を通る道路が正面にまっすぐ伸びる向き）':'北が上の向きに戻しました',false);hideStatusLater();
}
function festApplyHeading(){
  if(!map)return;
  if(festBase==='p3d'){
    if(fest3d){try{fest3d.flyCameraTo({endCamera:{center:fest3d.center,range:fest3d.range,tilt:fest3d.tilt,heading:festP3dHeading()},durationMillis:900});}catch(e){}}
    return;
  }
  if(!festMapId)return;   // ラスター地図は2Dの回転ができない
  map.setHeading(festRotOn?FEST_ROT_HEADING:0);
  if(!festRotOn)return;
  google.maps.event.addListenerOnce(map,'idle',()=>{   // 実際にベクター描画で回っているかを確認
    if(!festRotOn||festBase==='p3d')return;
    const rt=map.getRenderingType?map.getRenderingType():'';
    if(rt!=='RASTER')return;
    if(festBase==='white'){festWhiteVec=true;map.setMapTypeId('roadmap');map.setHeading(FEST_ROT_HEADING);}   // 白地図をベクターの標準地図＋白い下地に切替
    else if(festBase==='sat'){showStatus('航空写真は回転できません（標準・白地図・3Dで「遊園側」が使えます）',false);hideStatusLater();}
  });
}
async function festShiroShow(on){
  if(!on){if(festShiroData)festShiroData.setMap(null);[festShiroRdC,festShiroRdF].forEach(d=>{if(d)d.setMap(null);});festShiroLines.forEach(l=>l.setMap(null));festShiroTowns.forEach(m=>m.setMap(null));return;}
  if(!festShiroData){
    if(festShiroLoading)return;festShiroLoading=true;
    showStatus('白地図を読み込み中…',true);
    try{await festShiroFetch();}
    catch(e){festShiroLoading=false;console.warn('shiro',e);showStatus('白地図のデータを読み込めませんでした（通信状態を確認してください）',false);hideStatusLater();return;}
    festShiroLoading=false;statusEl.classList.remove('show');
    festShiroBuild();
    if(festBase!=='white')return;
  }
  festShiroData.setMap(map);[festShiroRdC,festShiroRdF].forEach(d=>{if(d)d.setMap(map);});festShiroStyle(true);
}
let festShiroP=null;
function festShiroFetch(){
  if(festShiro)return Promise.resolve(festShiro);
  if(!festShiroP)festShiroP=Promise.all([fetch('fest-shiro.json?v='+FEST_DATA_V).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}),
      festTerrDataFetch().catch(()=>null)])   // 道路は道路中心線（fest-terr）から描く
    .then(([j])=>{festShiro=j;return j;}).catch(e=>{festShiroP=null;throw e;});
  return festShiroP;
}
function festShiroRdW(w,fl){   // 白地図の道の幅（m）：種類ごとにそろえてデフォルメ（太さを一様に）
  if(fl&4)return 2.2;return w<4?4.5:(w<6?5.5:(w<10?8:(w<16?12:16)));}
function festShiroClipper(){   // 白地図：建物（構内・学外の施設）の中に入っている道の部分を除く。縁から0.6m以内は残す（壁ぎわの道を削らない）
  const k0=Math.cos(FEST_CENTER.lat*Math.PI/180)*111320,K=110940,xy=q=>[(q[1]-FEST_CENTER.lng)*k0,(q[0]-FEST_CENTER.lat)*K];
  const BP=FEST_BLD.filter(b=>b.p&&b.p.length>2&&!b.st&&!festTiny(b)).map(b=>{const P=b.p.map(xy),xs=P.map(q=>q[0]),ys=P.map(q=>q[1]);
    return {P,bb:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};});
  const inside=(x,y)=>BP.some(o=>{if(x<o.bb[0]||x>o.bb[2]||y<o.bb[1]||y>o.bb[3]||!festPip(x,y,o.P))return false;
    for(let i=0;i<o.P.length;i++){const a=o.P[i],b=o.P[(i+1)%o.P.length],dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((x-a[0])*dx+(y-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));
      if(Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)<0.6)return false;}return true;});
  return LL=>{   // 戻り値：建物の外の区間（点の並び）の配列
    const P=LL.map(xy),xs=P.map(q=>q[0]),ys=P.map(q=>q[1]),bb=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
    if(!BP.some(o=>!(o.bb[0]>bb[2]||o.bb[2]<bb[0]||o.bb[1]>bb[3]||o.bb[3]<bb[1])))return [LL];   // どの建物とも重ならない道はそのまま
    const S=[];   // 1mごとに調べる（元の頂点は残す）
    for(let i=0;i<LL.length-1;i++){const n=Math.max(1,Math.ceil(Math.hypot(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1])));
      for(let t=0;t<n;t++){const f=t/n;S.push({q:[LL[i][0]+(LL[i+1][0]-LL[i][0])*f,LL[i][1]+(LL[i+1][1]-LL[i][1])*f],v:t===0,o:!inside(P[i][0]+(P[i+1][0]-P[i][0])*f,P[i][1]+(P[i+1][1]-P[i][1])*f)});}}
    const e=LL[LL.length-1];S.push({q:e,v:true,o:!inside(P[P.length-1][0],P[P.length-1][1])});
    if(S.every(x=>x.o))return [LL];
    const out=[];let run=[];
    S.forEach((x,i)=>{if(x.o){if(!run.length||x.v||i===S.length-1||!S[i+1].o)run.push(x.q);}else{if(run.length>=2)out.push(run);run=[];}});
    if(run.length>=2)out.push(run);
    return out;
  };
}
function festShiroRoads(){   // 国土地理院の道路縁の代わりに、道路中心線（角を丸めた線）から一様な幅の道を描く：縁取り（灰）の上に白を重ねる
  const T=festTerrData;if(!T||!T.r)return false;const B=FEST_BOUNDS,m=0.004,clip=festShiroClipper();
  const fC=[],fF=[];
  T.r.forEach(r=>{if(!r.LL.some(q=>q[0]>B.s-m&&q[0]<B.n+m&&q[1]>B.w-m&&q[1]<B.e+m))return;
    const LL=festChaikin(r.LL,2),pr={w:festShiroRdW(r.w,r.fl),ped:(r.fl&4)?1:0};
    ((r.fl&1)?[LL]:clip(LL)).forEach(seg=>{   // 橋・トンネル（fl&1）は削らない
      const g={type:'LineString',coordinates:seg.map(q=>[q[1],q[0]])};
      fC.push({type:'Feature',properties:pr,geometry:g});fF.push({type:'Feature',properties:pr,geometry:g});});});
  festShiroRdC=new google.maps.Data();festShiroRdC.addGeoJson({type:'FeatureCollection',features:fC});
  festShiroRdF=new google.maps.Data();festShiroRdF.addGeoJson({type:'FeatureCollection',features:fF});
  (T.g||[]).forEach(LL=>festShiroLines.push(new google.maps.Polygon({paths:LL.map(q=>({lat:q[0],lng:q[1]})),strokeColor:'#5c6370',strokeOpacity:1,strokeWeight:1,fillColor:'#e3efdc',fillOpacity:1,clickable:false,zIndex:3})));   // ロータリー中央の島
  return true;
}
function festShiroBuild(){
  const L=festShiro.l||{}, feats=[], rdOk=festShiroRoads();
  ['wl','rd','sw','bd','bk'].forEach(k=>{if(!L[k]||(rdOk&&(k==='rd'||k==='sw')))return;   // 道路は中心線から描く（縁の線は使わない）
    feats.push({type:'Feature',properties:{k},geometry:{type:'MultiLineString',coordinates:L[k].map(e=>festDecode(e).map(p=>[p[1],p[0]]))}});});
  festShiroData=new google.maps.Data();
  festShiroData.addGeoJson({type:'FeatureCollection',features:feats});
  // 鉄道（黒白の縞）・地下区間（破線）・徒歩道（破線）は線種が要るのでPolylineで描く
  const P=e=>festDecode(e).map(p=>({lat:p[0],lng:p[1]}));
  const dash=(col,w,len,rep)=>[{icon:{path:'M 0,-1 0,1',strokeColor:col,strokeOpacity:1,strokeWeight:w,scale:len},offset:'0',repeat:rep}];
  (L.rl||[]).forEach(e=>{const path=P(e);
    festShiroLines.push(new google.maps.Polyline({path,strokeColor:'#212529',strokeOpacity:1,strokeWeight:4.6,clickable:false,zIndex:2}));
    festShiroLines.push(new google.maps.Polyline({path,strokeOpacity:0,clickable:false,zIndex:2,icons:dash('#ffffff',2.4,3,'14px')}));});
  (L.rt||[]).forEach(e=>festShiroLines.push(new google.maps.Polyline({path:P(e),strokeOpacity:0,clickable:false,zIndex:2,icons:dash('#495057',2.2,2.5,'11px')})));
  (L.fp||[]).forEach(e=>festShiroLines.push(new google.maps.Polyline({path:P(e),strokeOpacity:0,clickable:false,zIndex:1,icons:dash('#868e96',1.2,2,'8px')})));
  festShiroLines.push(new google.maps.Rectangle({bounds:{south:FEST_BOUNDS.s,west:FEST_BOUNDS.w,north:FEST_BOUNDS.n,east:FEST_BOUNDS.e},
    strokeColor:'#adb5bd',strokeOpacity:.9,strokeWeight:1,fillOpacity:0,clickable:false,zIndex:1}));   // 白地図データの範囲
  FEST_VEH.filter(v=>v.t).forEach(v=>{   // 白地図：トンネル（WINGトンネル）＝道の両側を破線で
    const kx=Math.cos(v.p[0][0]*Math.PI/180)*111320,ky=110940,hw=3.2;
    [-1,1].forEach(sd=>{const path=v.p.map((q,i)=>{const a=v.p[Math.max(0,i-1)],b=v.p[Math.min(v.p.length-1,i+1)],dx=(b[1]-a[1])*kx,dy=(b[0]-a[0])*ky,l=Math.hypot(dx,dy)||1;
      return {lat:q[0]+sd*(dx/l)*hw/ky,lng:q[1]-sd*(dy/l)*hw/kx};});
      festShiroLines.push(new google.maps.Polyline({path,strokeOpacity:0,clickable:false,zIndex:3,icons:dash('#5c6370',1.4,2.2,'9px')}));});});
  FEST_VEH.filter(v=>v.t&&/WING/.test(v.n)).forEach(v=>{const a=v.p[0],b=v.p[v.p.length-1];   // 白地図：トンネルの名前（白地図だけで出す）
    const m=new google.maps.Marker({position:{lat:(a[0]+b[0])/2-0.00006,lng:(a[1]+b[1])/2},clickable:false,zIndex:3,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
      label:{text:v.n,fontSize:'10px',fontWeight:'700',color:'#495057',className:'fest-lbl'}});m.__rn=1;festShiroTowns.push(m);});
  (festShiro.t||[]).forEach(t=>festShiroTowns.push(new google.maps.Marker({position:{lat:t[0],lng:t[1]},clickable:false,zIndex:1,
    icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
    label:{text:t[2],fontSize:'10px',fontWeight:'600',color:'#868e96',className:'fest-lbl'}})));
}
let festShiroKey='';
function festShiroStyle(force){
  if(!festShiroData||!map)return;const z=map.getZoom()||16, on=(festBase==='white'),zq=Math.round(z*4)/4,k=zq+'|'+on;
  if(!force&&k===festShiroKey)return;festShiroKey=k;   // 線の太さ・表示の切替はズーム0.25段ごと（毎フレームの setStyle は重い）
  if(festShiroRdF){const mpp=156543.034*Math.cos(35.61*Math.PI/180)/Math.pow(2,zq),px=w=>w/mpp;   // 道の幅（m）を画面の太さへ
    festShiroRdC.setStyle(f=>{const w=px(f.getProperty('w')),ped=f.getProperty('ped');return {strokeColor:ped?'#b5bbc4':'#5c6370',strokeWeight:Math.max(ped?1.6:2.6,w+(ped?1.2:2)),strokeOpacity:1,clickable:false,zIndex:1,visible:!ped||z>=16};});
    festShiroRdF.setStyle(f=>{const w=px(f.getProperty('w')),ped=f.getProperty('ped');return {strokeColor:'#ffffff',strokeWeight:Math.max(ped?.6:1.2,w),strokeOpacity:1,clickable:false,zIndex:2,visible:!ped||z>=16};});}
  festShiroData.setStyle(f=>{const st=FEST_SHIRO_ST[f.getProperty('k')]||FEST_SHIRO_ST.rd;
    return {strokeColor:st.c,strokeWeight:st.w*(z>=18?1.3:1),strokeOpacity:1,clickable:false,zIndex:1,visible:z>=st.z};});
  festShiroLines.forEach(l=>l.setMap(on?map:null));
  festShiroTowns.forEach(m=>m.setMap(on&&(m.__rn?z>=16:(z>=14&&z<=17))?map:null));
}
// --- 3D（ベクター地図）：大学周辺だけを PLATEAU の実測の外形・高さで立体化する（WebGLOverlayView・WebGLで直接描画）
//     構内63棟＝FEST_BLD（名前あり=紫系・未確認=グレー）、周辺の約900棟＝fest-3d.json（白系）。建物をタップすると詳細
//     ※Google側の建物も立体のままだと重なるため、Map IDのスタイル設定で建物を「Footprints（平面）」にする前提
const FEST_B3D_O={lat:35.6100,lng:139.5540}, FEST_ER=6371010;
// 3Dで描く駅舎（PLATEAU 川崎市2022 の運輸施設のうち OSM の駅舎に重なるもの）
const FEST_STN3D=[{"n":"向ヶ丘遊園駅","c":[35.617508,139.56479],"parts":[[11.6,[[35.617452,139.564616],[35.617465,139.564607],[35.617374,139.564401],[35.617375,139.564401],[35.617344,139.56433],[35.617315,139.564349],[35.617331,139.564384],[35.617295,139.564408],[35.617309,139.564441],[35.617358,139.564411],[35.617358,139.564412],[35.617362,139.564409]]],[10.9,[[35.616989,139.564684],[35.617043,139.564651],[35.616971,139.564483],[35.616999,139.564466],[35.616928,139.5643],[35.616897,139.56432],[35.616878,139.564275],[35.616865,139.564284],[35.616917,139.564406],[35.616869,139.564439],[35.616936,139.564589],[35.616948,139.564582]]],[3.9,[[35.6176,139.565073],[35.617644,139.565043],[35.617607,139.56496],[35.617562,139.564989]]],[4.4,[[35.616835,139.564452],[35.61691,139.564402],[35.616835,139.564232],[35.616761,139.564282]]],[10.6,[[35.617044,139.564809],[35.617109,139.564769],[35.617064,139.564658],[35.61705,139.564668],[35.617047,139.564662],[35.616997,139.564693]]],[9.3,[[35.61752,139.564933],[35.617633,139.564859],[35.617566,139.564706],[35.617553,139.564714],[35.61753,139.564661],[35.617498,139.564682],[35.61747,139.564618],[35.617451,139.564631],[35.617435,139.564595],[35.617398,139.564619],[35.617465,139.564773],[35.617453,139.56478]]],[6.9,[[35.617619,139.56494],[35.617597,139.564887],[35.617511,139.564943],[35.617546,139.565025],[35.617567,139.565011],[35.617554,139.564982]]]]},{"n":"登戸駅","c":[35.621113,139.569546],"parts":[[11.4,[[35.620692,139.570398],[35.62069,139.570401],[35.620651,139.570505],[35.620607,139.570598],[35.620531,139.570748],[35.620568,139.570774],[35.620591,139.570736],[35.620667,139.570597],[35.620744,139.57045],[35.620752,139.570435]]],[6.1,[[35.620491,139.570436],[35.620464,139.570504],[35.620518,139.570539],[35.620516,139.570543],[35.620475,139.570629],[35.620413,139.570741],[35.620358,139.570842],[35.620306,139.570936],[35.620293,139.570956],[35.620321,139.570983],[35.620333,139.570965],[35.620366,139.570907],[35.62043,139.570792],[35.620486,139.570691],[35.620544,139.570574],[35.620598,139.570455],[35.620639,139.570365],[35.620617,139.570352],[35.620564,139.570481]]],[18.3,[[35.620693,139.569751],[35.620619,139.569532],[35.620674,139.569423],[35.620743,139.569478],[35.62092,139.569607],[35.621144,139.569744],[35.621152,139.569749],[35.621325,139.56984],[35.62175,139.570042],[35.621798,139.56993],[35.621689,139.569862],[35.621685,139.569871],[35.621604,139.569819],[35.621597,139.56983],[35.621517,139.569779],[35.62151,139.569789],[35.621436,139.569739],[35.621432,139.569748],[35.621384,139.56972],[35.621381,139.569729],[35.621143,139.569588],[35.621133,139.569581],[35.621143,139.569554],[35.621145,139.569549],[35.621461,139.569731],[35.621705,139.569864],[35.621805,139.569917],[35.621849,139.569812],[35.621419,139.569543],[35.621143,139.56938],[35.621114,139.569363],[35.620927,139.569254],[35.620544,139.569029],[35.620241,139.56885],[35.620119,139.568776],[35.620091,139.568842],[35.620521,139.569142],[35.620507,139.569172],[35.620409,139.569109],[35.620376,139.569162],[35.6205,139.569263],[35.620494,139.569278],[35.620422,139.569441],[35.620458,139.569464],[35.620443,139.569497],[35.620495,139.569644],[35.620584,139.569905],[35.6206,139.569913],[35.620582,139.569952],[35.620601,139.569966],[35.620527,139.570143],[35.620587,139.570178],[35.620747,139.569793],[35.62069,139.569758]]],[17.4,[[35.620898,139.570365],[35.620912,139.570373],[35.621048,139.569968],[35.621039,139.569962],[35.621016,139.569948],[35.621008,139.569943],[35.621001,139.569959],[35.620977,139.569944],[35.621043,139.569784],[35.621011,139.569764],[35.621023,139.569736],[35.620765,139.569577],[35.620753,139.569607],[35.620693,139.569751],[35.62069,139.569758],[35.620747,139.569793],[35.620587,139.570178],[35.620539,139.570296],[35.620547,139.570301],[35.620491,139.570436],[35.620564,139.570481],[35.620617,139.570352],[35.620639,139.570365],[35.620692,139.570398],[35.620752,139.570435],[35.620803,139.570467],[35.620856,139.570339],[35.620868,139.570347]]]]},{"n":"生田駅","c":[35.615039,139.542241],"parts":[[16.3,[[35.615124,139.542365],[35.615119,139.542318],[35.615257,139.542292],[35.615251,139.542218],[35.615128,139.542248],[35.615109,139.542043],[35.615071,139.542048],[35.615033,139.542053],[35.614976,139.542061],[35.614953,139.542065],[35.61491,139.542071],[35.614901,139.542009],[35.614893,139.541947],[35.614887,139.541895],[35.614869,139.541897],[35.61489,139.542123],[35.614878,139.542125],[35.614885,139.542197],[35.614912,139.542193],[35.614919,139.54227],[35.614793,139.542286],[35.614802,139.542376],[35.614922,139.542359],[35.614973,139.542352],[35.614976,139.542386],[35.615002,139.542383],[35.615064,139.542374]]],[14.2,[[35.614924,139.542362],[35.614799,139.542386],[35.614804,139.542422],[35.614943,139.542395]]],[13.5,[[35.614943,139.542395],[35.614983,139.542462],[35.615021,139.54284],[35.615051,139.542835],[35.615002,139.542383],[35.614976,139.542386],[35.614973,139.542352],[35.614922,139.542359],[35.614924,139.542362]]]]}];
// --- 3Dの高低差（地形）：国土地理院 5mメッシュ標高を約6m間隔にした fest-dem.json で大学周辺の地面を立体化（ON/OFFで平らな3Dに戻せる）
//     基準＝構内の建物の地面の中央値（約76m）。地面・等高線・道路縁・動線・駐車場をWebGLで地形に沿って描き、建物は地面の高さから立ち上げる
const FEST_DEM_V=4, FEST_TERR_EXAG=2, FEST_TERR_V=8, FEST_RAIL_V=2;   // 範囲は北東の枡形6丁目（セブン-イレブン・枡形天神社）まで。高低差を2倍に強調して描く（建物・印・当たり判定も同じ倍率の地面に乗る）
let festTerrainOn=true, festDem=null, festDemLoading=false, festTerrBusy=false, festB3dTop={};
// 道路・緑地・水面（fest-terr.json：道路中心線＝国土地理院、緑地・水面＝OSM）。道路は道に沿って高さをならし、道路まわりの地面もその高さへ寄せる
let festTerrData=null, festTerrDataP=null, festTerrZd=null, festTerrRd=null, festTerrCls=null, festTerrCache=null, festTerrRS=null, festTerrRail=null;
function festBaseSegUi(){   // 地図の切り替えの押されている所：3D は高低差の有無で「3D」「3D+」に分ける
  const seg=document.getElementById('festBaseSeg');if(!seg)return;const k=(festBase==='3d'&&festTerrainOn)?'3dt':festBase;
  seg.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.b===k));
}
function festPickBase(b){   // TOP画面の地図の切り替え。3D+＝3D＋高低差、3D＝高低差なし
  if(b==='3d'||b==='3dt'){const on=(b==='3dt');
    if(festBase==='3d'){if(festTerrainOn!==on)festTerrainToggle();else festBaseSegUi();return;}   // 3Dのまま：高低差だけ切り替える（角度はそのまま）
    if(festTerrainOn!==on){festTerrainOn=on;try{localStorage.setItem('tabi_fest_terrain',on?'1':'0');}catch(e){}if(on&&!festDem)festDemFetch();}
    festSetBase('3d');return;}
  festSetBase(b);
}
function festTerrainLoad(){try{const v=localStorage.getItem('tabi_fest_terrain');festTerrainOn=(v===null)?true:(v==='1');}catch(e){}}
function festTrafficOn(){return typeof trafficOn!=='undefined'&&trafficOn;}   // 渋滞の表示中は、Google側の渋滞の色が地形に隠れないよう高低差なしで描く
function festTerrainActive(){return !!(festTerrainOn&&festDem&&festB3d&&!festTrafficOn());}
function festPinsActive(){return !!(festTerrainOn&&festDem&&festB3dWanted()&&!festTrafficOn());}   // これから3D（地形あり）で描くか（切替の途中でも正しく判定）
function festTerrainZ0(lat,lng){   // 元の標高−基準（m・強調後）。範囲外は0
  const D=festDem;if(!D)return 0;
  const fx=(lng-D.w)/(D.e-D.w)*(D.nx-1),fy=(lat-D.s)/(D.n-D.s)*(D.ny-1);
  if(!(fx>=0&&fy>=0&&fx<=D.nx-1&&fy<=D.ny-1))return 0;
  const i=Math.min(D.nx-2,Math.floor(fx)),j=Math.min(D.ny-2,Math.floor(fy)),u=fx-i,v=fy-j,Z=D.z,nx=D.nx;
  return Z[j*nx+i]*(1-u)*(1-v)+Z[j*nx+i+1]*u*(1-v)+Z[(j+1)*nx+i]*(1-u)*v+Z[(j+1)*nx+i+1]*u*v;
}
// 各点の描く高さ（強調後）。基準の高さは大学の周り（外周から120m）では一定（D.base）、そこから600mまでに周りの平均の標高（約75mの範囲でならした値）へ移す。
// Googleの文字・アイコン（バス停・道路番号など）は高さ0の平面に描かれるため、大学から離れた低い土地でも地面が0付近に来るようにする（宙に浮いて見えない）
function festDemZ(D){
  const nx=D.nx,ny=D.ny,n=nx*ny,h=new Float32Array(n);for(let k=0;k<n;k++)h[k]=D.h[k]*D.scale;
  let a=h.slice();const b=new Float32Array(n),R=12;
  for(let pass=0;pass<3;pass++){   // 箱形のぼかし×3（ほぼガウス）
    for(let j=0;j<ny;j++){let s=0;for(let i=-R;i<=R;i++)s+=a[j*nx+Math.min(nx-1,Math.max(0,i))];for(let i=0;i<nx;i++){b[j*nx+i]=s/(2*R+1);s+=a[j*nx+Math.min(nx-1,i+R+1)]-a[j*nx+Math.max(0,i-R)];}}
    for(let i=0;i<nx;i++){let s=0;for(let j=-R;j<=R;j++)s+=b[Math.min(ny-1,Math.max(0,j))*nx+i];for(let j=0;j<ny;j++){a[j*nx+i]=s/(2*R+1);s+=b[Math.min(ny-1,j+R+1)*nx+i]-b[Math.max(0,j-R)*nx+i];}}
  }
  const kx=Math.cos((D.s+D.n)/2*Math.PI/180)*111320,ky=110940,C=FEST_CAMPUS.map(p=>[(p[1]-D.w)*kx,(p[0]-D.s)*ky]),z=new Float32Array(n);
  const cx0=Math.min(...C.map(p=>p[0])),cx1=Math.max(...C.map(p=>p[0])),cy0=Math.min(...C.map(p=>p[1])),cy1=Math.max(...C.map(p=>p[1]));
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=(D.e-D.w)*i/(nx-1)*kx,y=(D.n-D.s)*j/(ny-1)*ky;let d=0;
    if(x<cx0-600||x>cx1+600||y<cy0-600||y>cy1+600)d=1e9;   // 大学から十分離れた所は距離を計算しない
    else if(!festPip(x,y,C)){d=1e9;for(let q=0;q<C.length;q++){const A=C[q],B=C[(q+1)%C.length],dx=B[0]-A[0],dy=B[1]-A[1],L=dx*dx+dy*dy;let t=L?((x-A[0])*dx+(y-A[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));const e=Math.hypot(x-A[0]-t*dx,y-A[1]-t*dy);if(e<d)d=e;}}
    let w=1-Math.max(0,Math.min(1,(d-120)/480));w=w*w*(3-2*w);
    let ex=Math.max(0,Math.min(1,(d-30)/150));ex=ex*ex*(3-2*ex);   // 高さの強調：構内（外周から30m）は実際の高さ（1倍）、外へ180mまでに2倍へ（斜面の建物が埋もれないように）
    const k=j*nx+i;z[k]=(h[k]-(w*D.base+(1-w)*a[k]))*(1+(FEST_TERR_EXAG-1)*ex);}
  festDemFlat(D,z,kx,ky);
  return z;
}
// 建物の周りと平らな区画（芝生・テニスコート）をならす。高低差を2倍にしているため、斜面に建つ建物は山側の地面に埋もれ、周りが不自然に盛り上がる。
// 建物は外周から4mまでを建物の下の地面の中央値の高さにそろえ、さらに14mかけて元の地面へなめらかにつなぐ（実際の高さとは多少ずれる）
function festDemFlat(D,z,kx,ky){
  const nx=D.nx,ny=D.ny,gx=(D.e-D.w)*kx/(nx-1),gy=(D.n-D.s)*ky/(ny-1),XY=p=>[(p[1]-D.w)*kx,(p[0]-D.s)*ky];
  const Wt=new Float32Array(nx*ny),PZ=new Float32Array(nx*ny);
  const zAt=(x,y)=>{const fi=Math.max(0,Math.min(nx-1.001,x/gx)),fj=Math.max(0,Math.min(ny-1.001,y/gy)),i=Math.floor(fi),j=Math.floor(fj),u=fi-i,v=fj-j;
    return z[j*nx+i]*(1-u)*(1-v)+z[j*nx+i+1]*u*(1-v)+z[(j+1)*nx+i]*(1-u)*v+z[(j+1)*nx+i+1]*u*v;};
  const item=(LL,M,F,over)=>{
    const P=LL.map(XY),xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),R=M+F;
    const i0=Math.max(0,Math.floor((Math.min(...xs)-R)/gx)),i1=Math.min(nx-1,Math.ceil((Math.max(...xs)+R)/gx)),j0=Math.max(0,Math.floor((Math.min(...ys)-R)/gy)),j1=Math.min(ny-1,Math.ceil((Math.max(...ys)+R)/gy));
    if(i0>i1||j0>j1)return;
    const zs=[];for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)if(festPip(i*gx,j*gy,P))zs.push(z[j*nx+i]);
    if(zs.length<4)P.forEach(p=>zs.push(zAt(p[0],p[1])));zs.sort((a,b)=>a-b);const pad=zs[Math.floor(zs.length/2)];   // 下の地面の中央値
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=i*gx,y=j*gy;let d=0;
      if(!festPip(x,y,P)){d=1e9;for(let q=0;q<P.length;q++){const A=P[q],B=P[(q+1)%P.length],dx=B[0]-A[0],dy=B[1]-A[1],L=dx*dx+dy*dy;let t=L?((x-A[0])*dx+(y-A[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));const e=Math.hypot(x-A[0]-t*dx,y-A[1]-t*dy);if(e<d)d=e;}}
      if(d>=R)continue;let w=d<=M?1:1-(d-M)/F;w=w*w*(3-2*w);const k=j*nx+i;
      if(w>Wt[k]||(over&&w>0&&w>=Wt[k])){Wt[k]=w;PZ[k]=pad;}}
  };
  FEST_BLD.forEach(b=>{if(b.p&&b.p.length>2&&!b.pd)item(b.p,4,14,false);});   // pd＝低層部（屋上が上の地面の高さ）は平らにしない
  (typeof FEST_AREAS!=='undefined'?FEST_AREAS:[]).forEach(a=>{if(a.flat)item(a.p,0,8,true);});   // 芝生・テニスコートは区画ごとに真っ平（建物より優先）
  for(let k=0;k<z.length;k++)if(Wt[k]>0)z[k]+=(PZ[k]-z[k])*Wt[k];
  // 低層部（9号館のロータリー側・10号館の駐車場側）：壁の外側の斜面を下の道路の高さまで下げ、まっすぐな壁が立つようにする（壁の内側8mも同じ高さにして、壁をまたぐ地面の三角形が外へはみ出さないように）
  const low=new Float32Array(nx*ny).fill(Infinity);D.pdLow=low;   // 下げた高さを覚えておき、道路の処理の後にもう一度当てる（festTerrPrep）
  const z1=z.slice(),zA=(x,y)=>{const fi=Math.max(0,Math.min(nx-1.001,x/gx)),fj=Math.max(0,Math.min(ny-1.001,y/gy)),i=Math.floor(fi),j=Math.floor(fj),u=fi-i,v=fj-j;
    return z1[j*nx+i]*(1-u)*(1-v)+z1[j*nx+i+1]*u*(1-v)+z1[(j+1)*nx+i]*(1-u)*v+z1[(j+1)*nx+i+1]*u*v;};
  FEST_BLD.forEach(b=>{if(!b.pd||!b.p)return;const P=b.p.map(XY),xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),RO=10,RI=8;
    const i0=Math.max(0,Math.floor((Math.min(...xs)-RO)/gx)),i1=Math.min(nx-1,Math.ceil((Math.max(...xs)+RO)/gx)),j0=Math.max(0,Math.floor((Math.min(...ys)-RO)/gy)),j1=Math.min(ny-1,Math.ceil((Math.max(...ys)+RO)/gy));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=i*gx,y=j*gy;let d=1e9,qx=0,qy=0;
      for(let q=0;q<P.length;q++){const A=P[q],B2=P[(q+1)%P.length],dx=B2[0]-A[0],dy=B2[1]-A[1],L=dx*dx+dy*dy;let t=L?((x-A[0])*dx+(y-A[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));
        const ex=A[0]+t*dx,ey=A[1]+t*dy,e=Math.hypot(x-ex,y-ey);if(e<d){d=e;qx=ex;qy=ey;}}
      if(d<1e-3)continue;const ins=festPip(x,y,P);if(d>(ins?RI:RO))continue;
      const sx=(ins?qx-x:x-qx)/d,sy=(ins?qy-y:y-qy)/d,zf=zA(qx+sx*RO,qy+sy*RO),k=j*nx+i;if(zf<z[k]){z[k]=zf;if(zf<low[k])low[k]=zf;}}
    if(b.st&&b.zr){   // 大階段：下の地面を各段の高さより低くする（段の上に地面が顔を出さないように）
      const st=b.st,N=st.n||12,V=i=>XY(b.p[i]),A0=V(st.a[0]),A1=V(st.a[1]),B0=V(st.b[0]),B1=V(st.b[1]);
      const mt=[(A0[0]+B0[0])/2,(A0[1]+B0[1])/2],mb=[(A1[0]+B1[0])/2,(A1[1]+B1[1])/2],L=Math.hypot(mb[0]-mt[0],mb[1]-mt[1])||1,ux=(mb[0]-mt[0])/L,uy=(mb[1]-mt[1])/L;
      const zr=XY(b.zr),zT=zA(zr[0],zr[1])+(b.h||0),zB=Math.min(zA(A1[0],A1[1]),zA(B1[0],B1[1]),zA(A1[0]+ux*RO,A1[1]+uy*RO),zA(B1[0]+ux*RO,B1[1]+uy*RO));
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=i*gx,y=j*gy;if(!festPip(x,y,P))continue;
        const t=Math.max(0,Math.min(.999,((x-mt[0])*ux+(y-mt[1])*uy)/L)),top=zT-(zT-zB)*Math.min(N,Math.floor(t*N)+1)/N-.4,k=j*nx+i;if(top<z[k])z[k]=top;if(top<low[k])low[k]=top;}
    }
  });
  D.padW=Wt;D.padZ=PZ;   // 道路・通路の高さも建物の周りではこれにそろえる（festTerrPrep）
}
function festTerrainZ(lat,lng){   // 描画する地面の高さ（道路まわりをならした後。未計算なら元の標高）
  const D=festDem,Z=festTerrZd;if(!D)return 0;if(!Z)return festTerrainZ0(lat,lng);
  const fx=(lng-D.w)/(D.e-D.w)*(D.nx-1),fy=(lat-D.s)/(D.n-D.s)*(D.ny-1);
  if(!(fx>=0&&fy>=0&&fx<=D.nx-1&&fy<=D.ny-1))return 0;
  const i=Math.min(D.nx-2,Math.floor(fx)),j=Math.min(D.ny-2,Math.floor(fy)),u=fx-i,v=fy-j,nx=D.nx;
  const z00=Z[j*nx+i],z10=Z[j*nx+i+1],z01=Z[(j+1)*nx+i],z11=Z[(j+1)*nx+i+1];
  return u>=v?z00+u*(z10-z00)+v*(z11-z10):z00+u*(z11-z01)+v*(z01-z00);   // 描画と同じ三角形で補間
}
function festTerrDataFetch(){
  if(festTerrData)return Promise.resolve(festTerrData);
  if(!festTerrDataP)festTerrDataP=fetch('fest-terr.json?v='+FEST_TERR_V).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
    .then(j=>{festTerrData={r:(j.r||[]).map(a=>({w:a[0]/10,fl:a[1],LL:festDecode(a[2])})),a:(j.a||[]).map(festDecode),g:(j.g||[]).map(festDecode),f:(j.f||[]).map(festDecode),p:(j.p||[]).map(festDecode),w:(j.w||[]).map(festDecode)};
      festTerrZd=festTerrRd=festTerrCls=festTerrCache=null;festB3dDirty=true;if(festB3d)festB3d.requestRedraw();return festTerrData;})
    .catch(e=>{festTerrDataP=null;console.warn('fest-terr',e);throw e;});
  return festTerrDataP;
}
// 道路の高さをならし（道に沿って移動平均・橋は両端を直線で）、道路から約8mまでの地面をその高さへ寄せる。緑地・水面は格子点ごとに分類
function festChaikin(LL,it){   // 折れ線の角を丸める（両端はそのまま）
  let P=LL;for(let t=0;t<it;t++){if(P.length<3)return P;const Q=[P[0]];
    for(let k=0;k<P.length-1;k++){const a=P[k],b=P[k+1];if(k>0)Q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25]);if(k<P.length-2)Q.push([a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]);}
    Q.push(P[P.length-1]);P=Q;}
  return P;
}
// 帯（道路の面）：角は継ぎ目なくつなぎ（マイター）、両端は丸める
function festStrip(add,A,x,y,z,ins,hw,c,caps){
  const n=x.length;if(n<2)return;
  for(let k=0;k<n-1;k++){if(!ins[k]||!ins[k+1])continue;
    const N=q=>{const a=Math.max(0,q-1),b=Math.min(n-1,q+1);let dx1=x[q]-x[a],dy1=y[q]-y[a],dx2=x[b]-x[q],dy2=y[b]-y[q];const l1=Math.hypot(dx1,dy1)||1,l2=Math.hypot(dx2,dy2)||1;
      dx1/=l1;dy1/=l1;dx2/=l2;dy2/=l2;if(q===0){dx1=dx2;dy1=dy2;}if(q===n-1){dx2=dx1;dy2=dy1;}
      let tx=dx1+dx2,ty=dy1+dy2;const tl=Math.hypot(tx,ty)||1;tx/=tl;ty/=tl;const m=1/Math.max(.55,tx*dx1+ty*dy1);return[-ty*hw*m,tx*hw*m];};
    const na=N(k),nb2=N(k+1);
    add(A,x[k]+na[0],y[k]+na[1],z[k],c);add(A,x[k+1]+nb2[0],y[k+1]+nb2[1],z[k+1],c);add(A,x[k+1]-nb2[0],y[k+1]-nb2[1],z[k+1],c);
    add(A,x[k]+na[0],y[k]+na[1],z[k],c);add(A,x[k+1]-nb2[0],y[k+1]-nb2[1],z[k+1],c);add(A,x[k]-na[0],y[k]-na[1],z[k],c);}
  if(caps)[0,n-1].forEach(k=>{if(!ins[k])return;const j=k?k-1:1,a0=Math.atan2(y[k]-y[j],x[k]-x[j])-Math.PI/2,S=6;   // 外向きの半円だけ（三角形を減らす）
    for(let q=0;q<S;q++){const t1=a0+q/S*Math.PI,t2=a0+(q+1)/S*Math.PI;
    add(A,x[k],y[k],z[k],c);add(A,x[k]+Math.cos(t1)*hw,y[k]+Math.sin(t1)*hw,z[k],c);add(A,x[k]+Math.cos(t2)*hw,y[k]+Math.sin(t2)*hw,z[k],c);}});
}
// 多角形を地形に沿って敷く：地形の三角形ごとに多角形を切り抜き（Sutherland–Hodgman）、地面と平行に dz だけ浮かせる。縁は多角形どおり、地面にもぐらない
function festFillPoly(add,A,LL,c,dz,zfn){
  const D=festDem;if(!D)return;const nx=D.nx,ny=D.ny;
  const P=festRing(LL.map(q=>festB3dXY(q[0],q[1])));if(P.length<3)return;
  const gxy=(i,j)=>festB3dXY(D.s+(D.n-D.s)*j/(ny-1),D.w+(D.e-D.w)*i/(nx-1));
  const lat=LL.map(q=>q[0]),lng=LL.map(q=>q[1]);
  const i0=Math.max(0,Math.floor((Math.min(...lng)-D.w)/(D.e-D.w)*(nx-1))),i1=Math.min(nx-2,Math.floor((Math.max(...lng)-D.w)/(D.e-D.w)*(nx-1)));
  const j0=Math.max(0,Math.floor((Math.min(...lat)-D.s)/(D.n-D.s)*(ny-1))),j1=Math.min(ny-2,Math.floor((Math.max(...lat)-D.s)/(D.n-D.s)*(ny-1)));
  const cr=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  const clipTri=(poly,T)=>{let o=poly;for(let e=0;e<3&&o.length>2;e++){const a=T[e],b=T[(e+1)%3],src=o;o=[];
    for(let k=0;k<src.length;k++){const p=src[k],q=src[(k+1)%src.length],ip=cr(a,b,p)>=-1e-9,iq=cr(a,b,q)>=-1e-9;
      const X=()=>{const d1=cr(a,b,p),d2=cr(a,b,q),t=d1/(d1-d2);return[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];};
      if(ip&&iq)o.push(q);else if(ip&&!iq)o.push(X());else if(!ip&&iq){o.push(X());o.push(q);}}}return o;};
  const zAt=(x,y)=>{const q=festB3dLL(x,y);return (zfn?zfn(q[0],q[1],x,y):festTerrainZ(q[0],q[1]))+dz;};
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const v00=gxy(i,j),v10=gxy(i+1,j),v01=gxy(i,j+1),v11=gxy(i+1,j+1);
    [[v00,v10,v11],[v00,v11,v01]].forEach(T=>{const Q=clipTri(P,T);if(Q.length<3)return;const R=festRing(Q);if(R.length<3)return;
      const tri=festTri(R);
      const put=(a,b,d,dep)=>{const L=Math.max(Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(b[0]-d[0],b[1]-d[1]),Math.hypot(d[0]-a[0],d[1]-a[1]));
        if(zfn&&L>2&&dep<5){const m1=[(a[0]+b[0])/2,(a[1]+b[1])/2],m2=[(b[0]+d[0])/2,(b[1]+d[1])/2],m3=[(d[0]+a[0])/2,(d[1]+a[1])/2];
          put(a,m1,m3,dep+1);put(m1,b,m2,dep+1);put(m3,m2,d,dep+1);put(m1,m2,m3,dep+1);return;}
        [a,b,d].forEach(q=>add(A,q[0],q[1],zAt(q[0],q[1]),c));};
      for(let k=0;k<tri.length;k+=3)put(R[tri[k]],R[tri[k+1]],R[tri[k+2]],0);});
  }
}
function festRoadSurf(x,y,dil){   // その場所の道路の路面の高さ（路面＝道路z+0.5）。道路でなければ -Infinity。dil=周り2mの最大（段差の際用）
  const T=festTerrRS;if(!T)return -Infinity;const fx=x-T.x0,fy=y-T.y0,ti=Math.floor(fx/T.TS),tj=Math.floor(fy/T.TS),key=ti*100000+tj;
  let t=T.tiles.get(key);if(t===undefined){t=festRsTile(T,ti,tj);T.tiles.set(key,t);}if(!t)return -Infinity;
  const S=T.TS+6,i=Math.round(fx)-ti*T.TS+3,j=Math.round(fy)-tj*T.TS+3;if(i<0||j<0||i>=S||j>=S)return -Infinity;
  const v=(dil?t.Dl:t.G)[j*S+i];return v>-1e8?v:-Infinity;
}
function festRsTile(T,ti,tj){   // 64m四方（周り3mの余白つき）の路面の高さを作る
  const L=T.idx.get(ti*100000+tj);if(!L)return null;
  const S=T.TS+6,ox=T.x0+ti*T.TS-3,oy=T.y0+tj*T.TS-3,G=new Float32Array(S*S).fill(-1e9);
  const disk=(cx,cy,r,z)=>{const i0=Math.max(0,Math.floor(cx-ox-r)),i1=Math.min(S-1,Math.ceil(cx-ox+r)),j0=Math.max(0,Math.floor(cy-oy-r)),j1=Math.min(S-1,Math.ceil(cy-oy+r));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const dx=i+ox-cx,dy=j+oy-cy;if(dx*dx+dy*dy<=r*r){const k=j*S+i;if(z>G[k])G[k]=z;}}};
  for(let q=0;q<L.length;q+=2){const r=T.rd[L[q]],k=L[q+1],hw=r.dw/2+.3,n=Math.max(1,Math.ceil(Math.hypot(r.x[k+1]-r.x[k],r.y[k+1]-r.y[k])/0.8));
    for(let t=0;t<=n;t++)disk(r.x[k]+(r.x[k+1]-r.x[k])*t/n,r.y[k]+(r.y[k+1]-r.y[k])*t/n,hw,r.z[k]+(r.z[k+1]-r.z[k])*t/n+.5);}
  const tmp=new Float32Array(S*S),Dl=new Float32Array(S*S);   // 周り2mの最大
  for(let j=0;j<S;j++)for(let i=0;i<S;i++){let m=-1e9;for(let q=-2;q<=2;q++){const ii=i+q;if(ii>=0&&ii<S){const v=G[j*S+ii];if(v>m)m=v;}}tmp[j*S+i]=m;}
  for(let j=0;j<S;j++)for(let i=0;i<S;i++){let m=-1e9;for(let q=-2;q<=2;q++){const jj=j+q;if(jj>=0&&jj<S){const v=tmp[jj*S+i];if(v>m)m=v;}}Dl[j*S+i]=m;}
  return{G,Dl};
}
const FEST_CORE={s:35.6050,n:35.6175,w:139.5480,e:139.5612};   // 大学の周り（細かく描く範囲）。外側は軽くする
function festInCore(la,ln){const c=FEST_CORE;return la>=c.s&&la<=c.n&&ln>=c.w&&ln<=c.e;}
function festTerrPrep(){
  const D=festDem;if(!D||!festTerrData||festTerrRd)return;
  const nx=D.nx,ny=D.ny,X=new Float64Array(nx),Y=new Float64Array(ny);
  for(let i=0;i<nx;i++)X[i]=festB3dXY(D.s,D.w+(D.e-D.w)*i/(nx-1))[0];
  for(let j=0;j<ny;j++)Y[j]=festB3dXY(D.s+(D.n-D.s)*j/(ny-1),D.w)[1];
  const inB=(la,ln)=>la>=D.s&&la<=D.n&&ln>=D.w&&ln<=D.e,rd=[];
  const pdP=FEST_BLD.filter(b=>b.pd&&b.p).map(b=>{const P=b.p.map(q=>festB3dXY(q[0],q[1])),xs=P.map(q=>q[0]),ys=P.map(q=>q[1]);return {P,bb:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};});
  const inPd=(px,py)=>pdP.some(o=>{if(!(px>=o.bb[0]-3&&px<=o.bb[2]+3&&py>=o.bb[1]-3&&py<=o.bb[3]+3))return false;if(festPip(px,py,o.P))return true;   // 縁から2m以内も（帯の幅で中へはみ出さないように）
    for(let q=0;q<o.P.length;q++){const A=o.P[q],B=o.P[(q+1)%o.P.length],dx=B[0]-A[0],dy=B[1]-A[1],L=dx*dx+dy*dy;let t=L?((px-A[0])*dx+(py-A[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));if(Math.hypot(px-A[0]-t*dx,py-A[1]-t*dy)<2)return true;}return false;});   // 低層部（屋上が上の地面の高さ）の中の道は描かない（屋上を突き抜けないように）
  festTerrData.r.forEach(r=>{
    const out=!r.LL.some(q=>festInCore(q[0],q[1]));if(out&&(r.fl&4))return;   // 大学から離れた所（登戸・生田の方）は歩道・通路を省く
    const ST=out?5:2.5,x=[],y=[],z=[],ins=[],LL=festChaikin(r.LL,2);   // 角を丸める。離れた所は点の間隔を広く
    for(let k=0;k<LL.length-1;k++){const a=LL[k],b=LL[k+1],xa=festB3dXY(a[0],a[1]),xb=festB3dXY(b[0],b[1]),n=Math.max(1,Math.ceil(Math.hypot(xb[0]-xa[0],xb[1]-xa[1])/ST));
      for(let t=0;t<n;t++){const la=a[0]+(b[0]-a[0])*t/n,ln=a[1]+(b[1]-a[1])*t/n;x.push(xa[0]+(xb[0]-xa[0])*t/n);y.push(xa[1]+(xb[1]-xa[1])*t/n);z.push(festTerrainZ0(la,ln));ins.push(inB(la,ln));}}
    const e=LL[LL.length-1],xe=festB3dXY(e[0],e[1]);x.push(xe[0]);y.push(xe[1]);z.push(festTerrainZ0(e[0],e[1]));ins.push(inB(e[0],e[1]));
    const n=z.length;if(n<2||!ins.some(Boolean))return;
    let zz=Float64Array.from(z);const R=Math.max(2,Math.round(12/ST));
    for(let pass=0;pass<2;pass++){const o=new Float64Array(n);for(let k=0;k<n;k++){let s=0,c=0;for(let q=Math.max(0,k-R);q<=Math.min(n-1,k+R);q++){s+=zz[q];c++;}o[k]=s/c;}zz=o;}
    if(r.fl&1){const a=zz[0],b=zz[n-1];for(let k=0;k<n;k++)zz[k]=a+(b-a)*k/(n-1);}
    else if(r.fl&16){   // fl&16＝勾配が一定の道（第1体育館と6号館の間など）：端の影響を除いた中ほど（20〜80%）の地面を直線で近似して、でこぼこをなくす
      const k0=Math.floor(n*.2),k1=Math.max(k0+2,Math.ceil(n*.8));let sk=0,sz=0,skk=0,skz=0,c=0;
      for(let k=k0;k<k1&&k<n;k++){sk+=k;sz+=z[k];skk+=k*k;skz+=k*z[k];c++;}
      const den=c*skk-sk*sk,b=den?(c*skz-sk*sz)/den:0,a=(sz-b*sk)/c;for(let k=0;k<n;k++)zz[k]=a+b*k;}
    const pin=out?null:x.map((_,k)=>inPd(x[k],y[k]));
    if(!pin||!pin.some(Boolean)){rd.push({w:r.w,fl:r.fl,x,y,z:zz,ins,out});return;}
    for(let k=0;k<n;){while(k<n&&pin[k])k++;let e=k;while(e<n&&!pin[e])e++;
      if(e-k>=2)rd.push({w:r.w,fl:r.fl,x:x.slice(k,e),y:y.slice(k,e),z:zz.slice(k,e),ins:ins.slice(k,e),out});k=e;}
  });
  // 種類と表示の幅：構内を通る道路（FEST_VEH の thru に沿う道）は太く強調、構外の車道は少し太く（見やすさ優先のデフォルメ）
  const thru=FEST_VEH.filter(v=>v.k==='thru').map(v=>v.p.map(q=>festB3dXY(q[0],q[1]))),camp=FEST_CAMPUS.map(q=>festB3dXY(q[0],q[1]));
  const dSeg=(px,py,P)=>{let b=1e9;for(let k=0;k<P.length-1;k++){const ax=P[k][0],ay=P[k][1],dx=P[k+1][0]-ax,dy=P[k+1][1]-ay,L=dx*dx+dy*dy;let t=L?((px-ax)*dx+(py-ay)*dy)/L:0;t=Math.max(0,Math.min(1,t));const d=Math.hypot(px-ax-t*dx,py-ay-t*dy);if(d<b)b=d;}return b;};
  let bx0=1e9,bx1=-1e9,by0=1e9,by1=-1e9;thru.forEach(P=>P.forEach(q=>{bx0=Math.min(bx0,q[0]);bx1=Math.max(bx1,q[0]);by0=Math.min(by0,q[1]);by1=Math.max(by1,q[1]);}));
  const nearT=(x,y,tx,ty)=>{if(!(x>bx0-6&&x<bx1+6&&y>by0-6&&y<by1+6))return false;   // 6m以内で、向きが30°以内にそろう区間がある（交わる側道は除く）
    for(const P of thru)for(let k=0;k<P.length-1;k++){const ax=P[k][0],ay=P[k][1],dx=P[k+1][0]-ax,dy=P[k+1][1]-ay,L=dx*dx+dy*dy;if(!L)continue;
      let t=((x-ax)*dx+(y-ay)*dy)/L;t=Math.max(0,Math.min(1,t));if(Math.hypot(x-ax-t*dx,y-ay-t*dy)>=6)continue;
      if(Math.abs(tx*dx+ty*dy)/Math.sqrt(L)>=0.86)return true;}
    return false;};
  const rdS=[];
  rd.forEach(r=>{const n=r.x.length,stp=Math.max(1,Math.floor(n/12));let c=0,no=0;
    for(let k=0;k<n;k+=stp){c++;if(!festPip(r.x[k],r.y[k],camp))no++;}
    const bc=(r.fl&4)?'p':(((r.fl&2)||r.w>=7)?'m':'r'),bdw=(bc!=='p'&&no/c>0.6)?r.w*1.2+0.4:r.w;
    const T=w=>Object.assign(w,{cls:'t',dw:Math.max(r.w,6)+3}),B=w=>Object.assign(w,{cls:bc,dw:bdw});
    if(bc==='p'){rdS.push(B(r));return;}
    const nf=new Uint8Array(n);for(let k=0;k<n;k++){const a=Math.max(0,k-1),b=Math.min(n-1,k+1),tx=r.x[b]-r.x[a],ty=r.y[b]-r.y[a],tl=Math.hypot(tx,ty)||1;nf[k]=nearT(r.x[k],r.y[k],tx/tl,ty/tl)?1:0;}
    for(let k=0;k<n;){let e=k;while(e<n&&nf[e]===nf[k])e++;if(nf[k]&&e-k<4)for(let q=k;q<e;q++)nf[q]=0;k=e;}   // 交差点で少しかすめるだけの所は太くしない
    let k0=0;
    for(let k=1;k<=n;k++){if(k<n&&nf[k]===nf[k0])continue;   // 沿い始める・外れる所で分ける（1点重ねてすき間を作らない）
      const a=k0,b=Math.min(n-1,k),sl=A=>A.slice(a,b+1),w={w:r.w,fl:r.fl,x:sl(r.x),y:sl(r.y),z:r.z.slice(a,b+1),ins:sl(r.ins),out:r.out};
      if(w.x.length>=2)rdS.push(nf[k0]?T(w):B(w));k0=k;}
  });
  rd.length=0;rdS.forEach(r=>rd.push(r));
  // 道どうしを交差点でつなぎ、高さをネットワーク全体でならす（つなぎ目の段差をなくす）
  {const off=[];let N=0;rd.forEach(r=>{off.push(N);N+=r.x.length;});
    const SX=new Float64Array(N),SY=new Float64Array(N),RI=new Int32Array(N),FX=new Uint8Array(N);let SZ=new Float64Array(N);
    rd.forEach((r,ri)=>{for(let k=0;k<r.x.length;k++){const i=off[ri]+k;SX[i]=r.x[k];SY[i]=r.y[k];SZ[i]=r.z[k];RI[i]=ri;FX[i]=(r.fl&17)?1:0;}});   /* 橋・fl&16 の道は高さを固定し、つながる道の方を合わせる */
    const nb=Array.from({length:N},()=>[]);
    rd.forEach((r,ri)=>{const o=off[ri];for(let k=0;k<r.x.length-1;k++){nb[o+k].push(o+k+1);nb[o+k+1].push(o+k);}});
    const G=3,gm=new Map(),gk=(cx,cy)=>(cx+20000)*40000+(cy+20000);
    for(let i=0;i<N;i++){const k=gk(Math.floor(SX[i]/G),Math.floor(SY[i]/G));let a=gm.get(k);if(!a){a=[];gm.set(k,a);}a.push(i);}
    rd.forEach((r,ri)=>{[0,r.x.length-1].forEach(k=>{const i=off[ri]+k,cx=Math.floor(SX[i]/G),cy=Math.floor(SY[i]/G),best=new Map();
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){(gm.get(gk(cx+dx,cy+dy))||[]).forEach(j=>{if(RI[j]===ri)return;const d=Math.hypot(SX[j]-SX[i],SY[j]-SY[i]);if(d<3&&(!best.has(RI[j])||d<best.get(RI[j]).d))best.set(RI[j],{j,d});});}
      best.forEach(({j})=>{nb[i].push(j);nb[j].push(i);});});});
    for(let it=0;it<24;it++){const Z2=SZ.slice();for(let i=0;i<N;i++){if(FX[i])continue;const a=nb[i];if(!a.length)continue;let t=0;for(const j of a)t+=SZ[j];Z2[i]=SZ[i]*.5+.5*t/a.length;}SZ=Z2;}
    rd.forEach((r,ri)=>{for(let k=0;k<r.x.length;k++)r.z[k]=SZ[off[ri]+k];});}
  if(D.padW){const PW=D.padW,PZ=D.padZ;   // 建物の周り・平らな区画では、道路・通路の高さもならした地面にそろえる（地面が道路に引っぱられて盛り上がらないように）
    rd.forEach(r=>{if(r.fl&17)return;for(let k=0;k<r.x.length;k++){const q=festB3dLL(r.x[k],r.y[k]),fx=(q[1]-D.w)/(D.e-D.w)*(nx-1),fy=(q[0]-D.s)/(D.n-D.s)*(ny-1);
      if(!(fx>=0&&fy>=0&&fx<=nx-1&&fy<=ny-1))continue;const i=Math.min(nx-2,Math.floor(fx)),j=Math.min(ny-2,Math.floor(fy)),u=fx-i,v=fy-j;
      const c=[[i,j,(1-u)*(1-v)],[i+1,j,u*(1-v)],[i,j+1,(1-u)*v],[i+1,j+1,u*v]];let w=0,wz=0;c.forEach(([a,b,f])=>{const kk=b*nx+a;w+=PW[kk]*f;wz+=PW[kk]*PZ[kk]*f;});
      if(w>0.001)r.z[k]+=(wz/w-r.z[k])*w;}});}
  const Z0=D.z.slice();   // 描く高さ（festDemZ）
  const Zd=Z0.slice(),CS=8,grid=new Map(),key=(cx,cy)=>(cx+4096)*8192+(cy+4096);
  rd.forEach(r=>{if(r.fl&1)return;for(let k=0;k<r.x.length;k++){const kk=key(Math.floor(r.x[k]/CS),Math.floor(r.y[k]/CS));let a=grid.get(kk);if(!a){a=[];grid.set(kk,a);}a.push(r.x[k],r.y[k],r.z[k],r.dw/2);}});
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=X[i],y=Y[j],cx=Math.floor(x/CS),cy=Math.floor(y/CS);let bf=0,bz=0,bd=1e9;
    for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){const a=grid.get(key(cx+dx,cy+dy));if(!a)continue;
      for(let q=0;q<a.length;q+=4){const d=Math.hypot(a[q]-x,a[q+1]-y)-a[q+3];if(d>=8)continue;
        const t=d<=1.5?1:1-(d-1.5)/6.5,f=t*t*(3-2*t);if(f>bf+1e-6||(Math.abs(f-bf)<1e-6&&d<bd)){bf=f;bz=a[q+2];bd=d;}}}
    if(bf>0){const k=j*nx+i;Zd[k]=Z0[k]+(bz-Z0[k])*bf;}
  }
  festTerrRail=festRail?festRail.t.map(tr=>{   // 線路：3m間隔、なだらかな高さ（±24m の移動平均×2）
    const LL=festChaikin(tr.LL,2),x=[],y=[],z=[],ins=[];
    for(let k=0;k<LL.length-1;k++){const a=LL[k],b=LL[k+1],xa=festB3dXY(a[0],a[1]),xb=festB3dXY(b[0],b[1]),n=Math.max(1,Math.ceil(Math.hypot(xb[0]-xa[0],xb[1]-xa[1])/3));
      for(let t=0;t<n;t++){const la=a[0]+(b[0]-a[0])*t/n,ln=a[1]+(b[1]-a[1])*t/n;x.push(xa[0]+(xb[0]-xa[0])*t/n);y.push(xa[1]+(xb[1]-xa[1])*t/n);z.push(festTerrainZ0(la,ln));ins.push(inB(la,ln));}}
    const e=LL[LL.length-1],xe=festB3dXY(e[0],e[1]);x.push(xe[0]);y.push(xe[1]);z.push(festTerrainZ0(e[0],e[1]));ins.push(inB(e[0],e[1]));
    let zz=Float64Array.from(z);const n=zz.length;for(let pass=0;pass<2;pass++){const o=new Float64Array(n);for(let k=0;k<n;k++){let s2=0,c=0;for(let q=Math.max(0,k-8);q<=Math.min(n-1,k+8);q++){s2+=zz[q];c++;}o[k]=s2/c;}zz=o;}
    return{f:tr.f,x,y,z:zz,ins};}):null;
  {const fxy=(x,y)=>{const q=festB3dLL(x,y);return[(q[1]-D.w)/(D.e-D.w)*(nx-1),(q[0]-D.s)/(D.n-D.s)*(ny-1)];};
    const cut=(x,y,zmax)=>{const f=fxy(x,y);if(!(f[0]>=0&&f[1]>=0&&f[0]<=nx-1&&f[1]<=ny-1))return;const i=Math.min(nx-2,Math.floor(f[0])),j=Math.min(ny-2,Math.floor(f[1]));
      [[i,j],[i+1,j],[i,j+1],[i+1,j+1]].forEach(([a,b])=>{const k=b*nx+a;if(Zd[k]>zmax)Zd[k]=zmax;});};
    rd.forEach(r=>{if(r.fl&1)return;const n=r.x.length,hw=r.dw/2+0.9;
      for(let k=0;k<n;k++){const a=Math.max(0,k-1),b=Math.min(n-1,k+1);let tx=r.x[b]-r.x[a],ty=r.y[b]-r.y[a];const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l;
        const zm=r.z[k]+0.2,m=Math.max(2,Math.ceil(hw/1.5));
        for(let q=-m;q<=m;q++){const o=hw*q/m;cut(r.x[k]-ty*o,r.y[k]+tx*o,zm);
          if(k<n-1){const zm2=Math.min(zm,r.z[k+1]+0.2);cut((r.x[k]+r.x[k+1])/2-ty*o,(r.y[k]+r.y[k+1])/2+tx*o,zm2);}}}});
    (festTerrRail||[]).forEach(r=>{if(r.f&1)return;const n=r.x.length;   // 線路の下（道床の幅＋余白）も削る
      for(let k=0;k<n;k++){if(!r.ins[k])continue;const a=Math.max(0,k-1),b=Math.min(n-1,k+1);let tx=r.x[b]-r.x[a],ty=r.y[b]-r.y[a];const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l;
        for(let q=-3;q<=3;q++){const o=3.2*q/3;cut(r.x[k]-ty*o,r.y[k]+tx*o,r.z[k]+0.1);}}});}
  if(D.padZ&&typeof FEST_AREAS!=='undefined')FEST_AREAS.forEach(a=>{if(!a.flat)return;   // 芝生・テニスコートは、道路に引っぱられた後でも中（縁から2m以上内側）を真っ平に戻す
    const P=a.p.map(q=>festB3dXY(q[0],q[1])),xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    for(let j=0;j<ny;j++){if(Y[j]<y0||Y[j]>y1)continue;for(let i=0;i<nx;i++){if(X[i]<x0||X[i]>x1||!festPip(X[i],Y[j],P))continue;
      let d=1e9;for(let q=0;q<P.length;q++){const A=P[q],B=P[(q+1)%P.length],dx=B[0]-A[0],dy=B[1]-A[1],L=dx*dx+dy*dy;let t=L?((X[i]-A[0])*dx+(Y[j]-A[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));d=Math.min(d,Math.hypot(X[i]-A[0]-t*dx,Y[j]-A[1]-t*dy));}
      if(d>=2)Zd[j*nx+i]=D.padZ[j*nx+i];}}});
  if(D.pdLow)for(let k=0;k<Zd.length;k++)if(D.pdLow[k]<Zd[k])Zd[k]=D.pdLow[k];   // 低層部の壁ぎわ・大階段の下：道路に引き上げられた地面をもう一度下げる
  const cls=new Uint8Array(nx*ny);   // 1=公園・草地 2=樹林 3=水面
  [['p',1],['f',2],['w',3]].forEach(([k,c])=>(festTerrData[k]||[]).forEach(LL=>{
    const P=LL.map(q=>festB3dXY(q[0],q[1])),xs=P.map(q=>q[0]),ys=P.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    for(let j=0;j<ny;j++){if(Y[j]<y0||Y[j]>y1)continue;for(let i=0;i<nx;i++){if(X[i]<x0||X[i]>x1)continue;if(festPip(X[i],Y[j],P))cls[j*nx+i]=c;}}}));
  festTerrZd=Zd;festTerrRd=rd;festTerrCls=cls;
  // 路面の高さの格子（1m）：道路（縁取りまで）の範囲に路面＝道路z+0.5。Dl は周り2mの最大（段差の際用）。範囲が広いので、問い合わせのあった64m四方だけ作る
  {const a0=festB3dXY(D.s,D.w),x0=Math.floor(a0[0]),y0=Math.floor(a0[1]),TS=64,idx=new Map();
    rd.forEach((r,ri)=>{const m=r.dw/2+.3+4;for(let k=0;k<r.x.length-1;k++){
      const i0=Math.floor((Math.min(r.x[k],r.x[k+1])-m-x0)/TS),i1=Math.floor((Math.max(r.x[k],r.x[k+1])+m-x0)/TS),j0=Math.floor((Math.min(r.y[k],r.y[k+1])-m-y0)/TS),j1=Math.floor((Math.max(r.y[k],r.y[k+1])+m-y0)/TS);
      for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const key=i*100000+j;let a=idx.get(key);if(!a){a=[];idx.set(key,a);}a.push(ri,k);}}});
    festTerrRS={x0,y0,TS,idx,rd,tiles:new Map()};}
}
function festTZ(lat,lng){return festTerrainActive()?festTerrainZ(lat,lng):0;}
async function festDemFetch(){
  if(festDem||festDemLoading)return;festDemLoading=true;
  try{const r=await fetch('fest-dem.json?v='+FEST_DEM_V);if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();
    const bin=atob(j.d),a=new Int16Array(j.nx*j.ny);for(let k=0;k<a.length;k++)a[k]=((bin.charCodeAt(2*k)|(bin.charCodeAt(2*k+1)<<8))<<16)>>16;
    festDem={s:j.s,w:j.w,n:j.n,e:j.e,nx:j.nx,ny:j.ny,base:j.base,scale:j.scale,h:a};festDem.z=festDemZ(festDem);
  }catch(e){console.warn('dem',e);festDemLoading=false;return;}
  festDemLoading=false;festTerrainChanged();
}
function festTerrainToggle(){
  festTerrainOn=!festTerrainOn;try{localStorage.setItem('tabi_fest_terrain',festTerrainOn?'1':'0');}catch(e){}
  if(festTerrainOn&&!festDem)festDemFetch();
  festTerrainChanged();festBaseSegUi();
}
function festTerrainChanged(){   // 地形の有無で、外周・動線・印の描き方（Google地図の図形 ⇔ WebGL・地形に沿った印）を切り替える
  if(festTerrBusy)return;festTerrBusy=true;
  try{festB3dDirty=true;if(festB3d)festB3d.requestRedraw();
    if(festTerrainActive()&&!festTerrData)festTerrDataFetch().catch(()=>{});
    if(festCampusOn)festDrawCampus(true);if(festWayOn)festDrawWays(true,true);
    try{renderToolMenu();}catch(e){}
    try{window.dispatchEvent(new Event('festterrain'));}catch(e){}
    try{festShRender();}catch(e){}   // 位置情報共有：車両の印も描き方を切り替える
  }finally{festTerrBusy=false;}
}
// 地形に沿った印（DOM）：地図の点を3Dの高さ付きで画面に投影して置く（地形ONの間、Googleの印の代わりに使う）
let festPins={};
function festB3dBox(){
  if(!festB3dLblBox){festB3dLblBox=document.createElement('div');festB3dLblBox.className='fest-r3';map.getDiv().appendChild(festB3dLblBox);
    Object.values(festPins).forEach(p=>festB3dLblBox.appendChild(p.el));}
  return festB3dLblBox;
}
function festPinSet(id,lat,lng,el,ax,ay){const o=festPins[id];if(o&&o.el!==el)o.el.remove();el.classList.add('fest-pin');if(!o||o.el!==el)el.style.display='none';   /* 位置が決まるまで隠す（左上に一瞬出ないように） */
  festPins[id]={lat,lng,el,ax,ay,w:null,h:null,zin:/^(gb_|ln_)/.test(id),shown:o&&o.el===el?o.shown:undefined};   /* zin＝既定のアングルでは極小（寄ると通常の大きさ） */   /* 中身が変わることがあるので大きさは次の描画で測り直す */if(festB3d)festB3dBox().appendChild(el);if(festB3d)festB3d.requestRedraw();}
function festPinDel(id){const o=festPins[id];if(o){o.el.remove();delete festPins[id];}}
function festMk(id,lat,lng,html,title,onClick,gOpt,ax,ay){   // 地形ONなら地形に沿った印、OFFならGoogleの印
  if(festPinsActive()){const el=document.createElement('div');el.innerHTML=html;el.title=title||'';
    if(onClick)el.onclick=ev=>{ev.stopPropagation();onClick();};else el.style.pointerEvents='none';
    festPinSet(id,lat,lng,el,ax,ay);return{setMap(m){if(!m)festPinDel(id);},addListener(){return{remove(){}};}};}
  const m=zoomPin(new google.maps.Marker(Object.assign({position:{lat,lng},map,title:title||''},gOpt||{})));if(onClick)m.addListener('click',onClick);return m;
}
window.festPinSet=festPinSet;window.festPinDel=festPinDel;window.festPinsActive=festPinsActive;window.festTZ=festTZ;
let festB3dHi=null;
let festB3d=null, festB3dSur=null, festB3dSurLoading=false, festB3dDirty=true, festB3dM=null, festB3dLblBox=null, festB3dLbls=[], festB3dClickL=null, festB3dPick=null;
function festB3dXY(lat,lng){   // 基準点からの東(x)・北(y)方向の距離m。Googleの変換行列と同じ球面メルカトル×基準緯度の縮尺
  const r=Math.PI/180, k=Math.cos(FEST_B3D_O.lat*r)*FEST_ER;
  return [(lng-FEST_B3D_O.lng)*r*k,(Math.log(Math.tan(Math.PI/4+lat*r/2))-Math.log(Math.tan(Math.PI/4+FEST_B3D_O.lat*r/2)))*k];
}
function festB3dLL(x,y){   // festB3dXY の逆（m→緯度経度）
  const r=Math.PI/180,k=Math.cos(FEST_B3D_O.lat*r)*FEST_ER,m=y/k+Math.log(Math.tan(Math.PI/4+FEST_B3D_O.lat*r/2));
  return[(2*Math.atan(Math.exp(m))-Math.PI/2)/r,FEST_B3D_O.lng+x/(k*r)];
}
function festB3dWanted(){
  if(!FEST||festBase!=='3d'||!festMapId||!festCampusOn||!map)return false;
  if(typeof google==='undefined'||typeof google.maps.WebGLOverlayView!=='function')return false;
  const rt=map.getRenderingType?map.getRenderingType():'';return rt!=='RASTER';
}
function festB3dSync(){
  const want=festB3dWanted();
  if(want&&!festB3d){
    festB3d=festB3dMake();festB3d.setMap(map);
    festB3dClickL=map.addListener('click',festB3dClick);
    festB3dSurLoad();festB3dHint();
    if(festTerrainOn&&!festDem)festDemFetch();
    if(festTerrainOn&&!festTerrData)festTerrDataFetch().catch(()=>{});
    if(festTerrainActive())setTimeout(festTerrainChanged,0);
  }else if(!want&&festB3d){
    const was=festTerrainActive();
    festB3d.setMap(null);festB3d=null;festB3dM=null;
    if(festB3dClickL){festB3dClickL.remove();festB3dClickL=null;}
    festB3dLblClear();
    if(was)setTimeout(festTerrainChanged,0);
  }else if(want&&festB3dDirty)festB3d.requestRedraw();
}
function festB3dHint(){
  let seen=false;try{seen=localStorage.getItem('fest_b3d_hint')==='1';localStorage.setItem('fest_b3d_hint','1');}catch(e){}
  // 地図の切り替えのたびの説明は出さない（通知は最小限）
}
let festRail=null;
async function festRailLoad(){   // 小田急線（登戸〜生田）の線路・ホーム
  if(festRail)return;
  try{const r=await fetch('fest-rail.json?v='+FEST_RAIL_V);if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();
    festRail={vs:j.vs,t:(j.t||[]).map(a=>({f:a[0],LL:festDecode(a[1])})),p:(j.p||[]).map(a=>({l:a[0],LL:festDecode(a[1])})),x:(j.x||[]).map(festDecode),hw:(j.hw||[]).map(festDecode)};   // x＝小田急線以外の鉄道（強調用）
    festTerrRd=null;festTerrCache=null;festB3dDirty=true;if(festB3d)festB3d.requestRedraw();   // 地形：線路の下も削り直す
  }catch(e){console.warn('fest-rail',e);}
}
async function festB3dSurLoad(){
  festRailLoad();
  if(festB3dSur||festB3dSurLoading)return;festB3dSurLoading=true;
  try{const r=await fetch('fest-3d.json?v='+FEST_DATA_V);if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();
    festB3dSur=(j.b||[]).map(a=>{const LL=festDecode(a[1]);return{h:a[0],LL,P:LL.map(p=>festB3dXY(p[0],p[1]))};});
    festB3dDirty=true;if(festB3d)festB3d.requestRedraw();
  }catch(e){console.warn('fest-3d',e);}
  festB3dSurLoading=false;
}
function festRing(P){   // 重複点を除き、反時計回り（外向き法線が計算しやすい向き）にそろえる
  const Q=[];P.forEach(p=>{const q=Q[Q.length-1];if(!q||Math.hypot(p[0]-q[0],p[1]-q[1])>0.05)Q.push(p);});
  if(Q.length>2&&Math.hypot(Q[0][0]-Q[Q.length-1][0],Q[0][1]-Q[Q.length-1][1])<0.05)Q.pop();
  let a=0;for(let i=0;i<Q.length;i++){const p=Q[i],q=Q[(i+1)%Q.length];a+=p[0]*q[1]-q[0]*p[1];}
  if(a<0)Q.reverse();return Q;
}
function festTri(P){    // 耳刈り取り法で多角形（反時計回り）を三角形に分割。失敗時は扇形で埋める
  const V=P.map((_,i)=>i), out=[];
  const cr=(a,b,c)=>(P[b][0]-P[a][0])*(P[c][1]-P[a][1])-(P[b][1]-P[a][1])*(P[c][0]-P[a][0]);
  const inT=(p,a,b,c)=>{const s=(u,v)=>(P[v][0]-P[u][0])*(p[1]-P[u][1])-(P[v][1]-P[u][1])*(p[0]-P[u][0]);return s(a,b)>=0&&s(b,c)>=0&&s(c,a)>=0;};
  let guard=0;
  while(V.length>3&&guard++<4000){
    let cut=false;
    for(let i=0;i<V.length;i++){
      const a=V[(i+V.length-1)%V.length],b=V[i],c=V[(i+1)%V.length];
      if(cr(a,b,c)<=1e-9)continue;
      if(V.some(j=>j!==a&&j!==b&&j!==c&&inT(P[j],a,b,c)))continue;
      out.push(a,b,c);V.splice(i,1);cut=true;break;
    }
    if(!cut){for(let i=1;i<V.length-1;i++)out.push(V[0],V[i],V[i+1]);return out;}
  }
  if(V.length===3)out.push(V[0],V[1],V[2]);
  return out;
}
function FestBuf(n){this.cap=n||16384;this.b=new ArrayBuffer(this.cap*16);this.f=new Float32Array(this.b);this.u=new Uint8Array(this.b);this.n=0;this.length=0;}   // 頂点の入れ物：位置3（float）＋色（RGBA各1バイト）＝16バイト。JSの配列より省メモリ
FestBuf.prototype.push=function(x,y,z,r,g,b){if(this.n>=this.cap){const nb=new ArrayBuffer(this.cap*32);new Uint8Array(nb).set(this.u);this.cap*=2;this.b=nb;this.f=new Float32Array(nb);this.u=new Uint8Array(nb);}
  const o=this.n*4,f=this.f,u=this.u,q=o*4+12;f[o]=x;f[o+1]=y;f[o+2]=z;u[q]=r>=1?255:(r<=0?0:r*255+.5);u[q+1]=g>=1?255:(g<=0?0:g*255+.5);u[q+2]=b>=1?255:(b<=0?0:b*255+.5);u[q+3]=255;this.n++;this.length=this.n*6;};   // length は従来どおり「頂点数×6」
FestBuf.prototype.out=function(){const L=this.n*16;return this.cap*16>L*1.25?this.u.slice(0,L):this.u.subarray(0,L);};
const FEST_BLD_HX=1.25;   // 学内施設・G倉庫・セブン-イレブン2店・枡形天神社（FEST_BLD）は高さを1.25倍で描く（詳細カードの高さは実測のまま）
function festStairGeom(b,P,g,terr,one,CC,K,dark){   // 大階段：上の辺（st.a[0]→st.b[0]）から下の辺（st.a[1]→st.b[1]）へ n 段で下る。細部はデフォルメ（エスカレーターも含めて1つの階段）
  const st=b.st,XY=i=>festB3dXY(b.p[i][0],b.p[i][1]),A0=XY(st.a[0]),A1=XY(st.a[1]),B0=XY(st.b[0]),B1=XY(st.b[1]),N=st.n||12;
  const lerp=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  const zTop=terr?festTerrainZ(b.zr[0],b.zr[1])+(b.h||0):(b.hf||3),zBot=terr?Math.min(festTerrainZ(b.p[st.a[1]][0],b.p[st.a[1]][1]),festTerrainZ(b.p[st.b[1]][0],b.p[st.b[1]][1])):0;
  const base=Math.min(g.z0,zBot-.5),hi=festB3dHi&&festB3dHi.has(b.id),cc0=festBldColor(b),cc=hi?festMix(cc0||FEST_DEF_NAMED,'#000000',.38):cc0,pc=cc?CC(cc):(dark?K('n'):CC(FEST_DEF_NAMED));
  for(let k=0;k<N;k++){const t0=k/N,t1=(k+1)/N,Q=festRing([lerp(A0,A1,t0),lerp(A0,A1,t1),lerp(B0,B1,t1),lerp(B0,B1,t0)]),top=zTop-(zTop-zBot)*k/N;
    one(Q,top-base,pc,0,{z0:base,zm:base});}
  const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]);festB3dTop[b.id]=zTop;
  festB3dPick.push({b,P,h:zTop-base,z0:base,z1:zTop,bb:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]});
}
const FEST_RB={c:[35.61106,139.5536799],ri:7.3,ro:12.8};   // 9号館前のロータリー（航空写真：中央の島 半径7.3m・外周 半径12.8m）
function festRbGeom(add,T,C,dark,terr,one){
  const c=festB3dXY(FEST_RB.c[0],FEST_RB.c[1]),ring=(r,a0,a1,n)=>{const P=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;P.push([c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r]);}return P;};
  let zr=0;if(terr){zr=-Infinity;for(let k=0;k<8;k++){const a=k*Math.PI/4,v=festRoadSurf(c[0]+Math.cos(a)*10,c[1]+Math.sin(a)*10);if(v>zr)zr=v;}
    if(!(zr>-1e8)){const ll=FEST_RB.c;zr=festTerrainZ(ll[0],ll[1])+.5;}}   // 周りの路面の高さ
  const curb=dark?{r:'#5b616b',w:'#4a5058',e:'#7c838c'}:{r:'#d5d8dc',w:'#b9bdc3',e:'#9aa0a8'};
  const green=dark?{r:'#3f5f3a',w:'#5b616b',e:'#7c838c'}:{r:'#8cbf6e',w:'#c3c7cc',e:'#8f959d'};
  // 中央の島：縁石（高さ0.5m）で囲った植え込み
  const isl=ring(FEST_RB.ri,0,2*Math.PI,40);isl.pop();one(festRing(isl),.55,green,0,{z0:zr-.6,zm:zr-.05});
  // 北側の弓形の島（駐車場との仕切り）：外周の外側 12.9〜14.7m、北東〜北西
  const a0=67*Math.PI/180,a1=124*Math.PI/180,arc=ring(14.7,a0,a1,14).concat(ring(12.9,a1,a0,14));one(festRing(arc),.2,curb,0,{z0:zr-.4,zm:zr-.05});
  // 高木（島の北寄り）と低木：幹＋楕円体の樹冠（低ポリゴン）
  const leaf=C(dark?'#2f5a2c':'#4f8a3c'),leafL=C(dark?'#3c6b37':'#6aa64f'),trunk=C(dark?'#4a3a2c':'#7a5a3e');
  const crown=(x,y,z0,rx,rz,col,colTop,seg)=>{const nb=4,pts=[];for(let i=0;i<=nb;i++){const t=Math.PI*i/nb,row=[];for(let j=0;j<seg;j++){const a=2*Math.PI*j/seg;row.push([x+Math.cos(a)*Math.sin(t)*rx,y+Math.sin(a)*Math.sin(t)*rx,z0+rz*(1-Math.cos(t))]);}pts.push(row);}
    for(let i=0;i<nb;i++)for(let j=0;j<seg;j++){const a=pts[i][j],b=pts[i][(j+1)%seg],d=pts[i+1][j],e=pts[i+1][(j+1)%seg],cl=i>=nb/2?colTop:col;
      [a,d,e,a,e,b].forEach(p=>add(T,p[0],p[1],p[2],cl));}};
  const zi=zr+.5,tx=c[0],ty=c[1]+1.2;
  {const w=.35,P=[[tx-w,ty-w],[tx+w,ty-w],[tx+w,ty+w],[tx-w,ty+w]];for(let k=0;k<4;k++){const p=P[k],q=P[(k+1)%4];[[p,zi],[q,zi],[q,zi+3],[p,zi],[q,zi+3],[p,zi+3]].forEach(([u,z])=>add(T,u[0],u[1],z,trunk));}}
  crown(tx,ty,zi+2.2,3.4,4.1,leaf,leafL,10);   // 高さ約10m
  for(let k=0;k<6;k++){const a=k*Math.PI/3+.4,r=5.1;crown(c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r,zi-.1,1.3,.7,leaf,leafL,7);}
}
function festB3dGeom(dark){
  const T=new FestBuf(1<<18),L=new FestBuf(1<<17);
  const C=(hex,f)=>{const n=parseInt(hex.slice(1),16);f=f||1;return[((n>>16)&255)/255*f,((n>>8)&255)/255*f,(n&255)/255*f];};
  const pal=dark?{nr:'#4a4273',nw:'#6b5bd0',ne:'#d0c4ff',ur:'#3d434d',uw:'#5a626e',ue:'#aab3c0',sr:'#2f343c',sw:'#3d434c',se:'#69717e'}
                :{nr:'#f1edff',nw:'#ae9cf5',ne:'#4c3a99',ur:'#f3f4f6',uw:'#c4c9d0',ue:'#5c636e',sr:'#fbfbfc',sw:'#dde0e4',se:'#a3a9b2'};
  const SX=-0.35,SY=-0.94;   // 日の当たる向き（南南西）。日が当たる壁ほど明るく
  const add=(A,x,y,z,c)=>A.push(x,y,z,c[0],c[1],c[2]);
  const K=k=>({r:pal[k+'r'],w:pal[k+'w'],e:pal[k+'e']});
  const CC=c=>dark?{r:festMix(c,'#000000',.45),w:festMix(c,'#000000',.12),e:festMix(c,'#ffffff',.55)}
                  :{r:festMix(c,'#000000',.10),w:festMix(c,'#000000',.32),e:festMix(c,'#000000',.62)};   // 昼モードは明度を下げて濃く（明るい地図とのコントラスト確保）。夜モードは指定色のまま
  const terr=festTerrainActive();if(terr)festTerrPrep();
  const ground=LL=>{if(!terr)return{z0:0,zm:0};const zs=LL.map(p=>festTerrainZ(p[0],p[1]));return{z0:Math.min(...zs)-.5,zm:zs.reduce((a,c)=>a+c,0)/zs.length};};
  const one=(P,h,pc,fl,g)=>{
    if(P.length<3||!(h>0))return;
    g=g||{z0:0,zm:0};const z0=g.z0,h0=g.zm;   // 壁は地面の最も低い所から、屋上は地面の平均＋実測の高さ
    const roof=C(pc.r),edge=C(pc.e),flc=C(pc.w,.78);
    festTri(P).forEach(i=>add(T,P[i][0],P[i][1],h0+h,roof));
    for(let i=0;i<P.length;i++){
      const o=P[(i+P.length-1)%P.length],p=P[i],q=P[(i+1)%P.length],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1;
      const nx=dy/len,ny=-dx/len, w=C(pc.w,0.7+0.3*Math.max(0,nx*SX+ny*SY));
      const zt=h0+h;
      add(T,p[0],p[1],z0,w);add(T,q[0],q[1],z0,w);add(T,q[0],q[1],zt,w);
      add(T,p[0],p[1],z0,w);add(T,q[0],q[1],zt,w);add(T,p[0],p[1],zt,w);
      add(L,p[0],p[1],zt,edge);add(L,q[0],q[1],zt,edge);                       // 屋上の縁
      const ax=p[0]-o[0],ay=p[1]-o[1],la=Math.hypot(ax,ay)||1;
      if(Math.abs(ax*dy-ay*dx)/(la*len)>0.42){add(L,p[0],p[1],z0,edge);add(L,p[0],p[1],zt,edge);}   // 向きが変わる角だけ縦線
      for(let k=1;k<fl;k++){const z=h0+h*k/fl;add(L,p[0],p[1],z,flc);add(L,q[0],q[1],z,flc);}    // 階の区切り（構内のみ）
    }
  };
  festB3dPick=[];festB3dTop={};
  FEST_BLD.forEach(b=>{
    if(festTiny(b))return;   // 名前のない極小の付属物（数〜数十m²）は描かない
    const P=festRing(b.p.map(p=>festB3dXY(p[0],p[1]))), g=ground(b.p);let h=(b.h||((b.f||1)*3.5))*FEST_BLD_HX;
    if(b.st){festStairGeom(b,P,g,terr,one,CC,K,dark);return;}   // 大階段（10号館の西端）：段を重ねて描く
    if(b.zr){h=terr?festTerrainZ(b.zr[0],b.zr[1])+b.h-g.zm:(b.hf||b.h);}   // 低層部：屋上は上の地面（zr）の高さ＋h。壁は下の道路まで（平らな3Dでは hf の高さ）
    else if(terr){let rm=-1e9;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],L=Math.hypot(q[0]-p[0],q[1]-p[1])||1,nx=(q[1]-p[1])/L,ny=-(q[0]-p[0])/L,m=Math.max(1,Math.ceil(L/4));
      for(let t=0;t<=m;t++){const x=p[0]+(q[0]-p[0])*t/m,y=p[1]+(q[1]-p[1])*t/m;for(const d of [2,5,8]){const ll=festB3dLL(x+nx*d,y+ny*d);rm=Math.max(rm,festTerrainZ(ll[0],ll[1]));}}}
      if(rm>g.zm+h*0.65)h=rm+h*0.35-g.zm;}   // 斜面の建物：山側の地面に埋もれないよう、少なくとも高さの35%は地面の上に出す（実際より高く見えることがある）
    const hi=festB3dHi&&festB3dHi.has(b.id),cc0=festBldColor(b),cc=hi?festMix(cc0||(b.n?FEST_DEF_NAMED:FEST_DEF_UNNAMED),'#000000',.38):cc0;   // 押した建物（群）は一時的に濃く
    one(P,h,cc?CC(cc):(dark?K(b.n?'n':'u'):CC(b.n?FEST_DEF_NAMED:FEST_DEF_UNNAMED)),(b.f&&b.f>1&&b.f<20)?b.f:0,g);
    const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]);festB3dTop[b.id]=g.zm+h;
    festB3dPick.push({b,P,h,z0:g.z0,z1:g.zm+h,bb:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]});
  });
  festRbGeom(add,T,C,dark,terr,one);   // 9号館前のロータリー：中央の島（縁石つきの植え込み・高木）と北側の弓形の島
  const ks=K('s');(festB3dSur||[]).forEach(o=>one(festRing(o.P),o.h*2/3,ks,0,o.LL?ground(o.LL):null));
  const kst=dark?{r:'#3b4a8c',w:'#5c7cfa',e:'#bac8ff'}:CC('#5c7cfa');   // 駅舎：青で区別
  if(festRail)festRailGeom(add,T,L,C,dark,terr,one);
  FEST_STN3D.forEach(st=>st.parts.forEach(([h,LL])=>one(festRing(LL.map(q=>festB3dXY(q[0],q[1]))),h,kst,0,ground(LL))));   // 一般の建物は高さ2/3（構内・名前つきの施設を引き立てる）
  let tc=null;
  if(terr){const sig=[dark,festCampusOn,festWayOn,JSON.stringify(festWayL),!!festTerrRd,festEmphOn('rail'),festEmphOn('highway'),!!festRail].join('|');
    if(!festTerrCache||festTerrCache.sig!==sig){const TT=new FestBuf(1<<20),TD=new FestBuf(1<<17),TL=new FestBuf(1<<12),TC=new FestBuf(1<<17),TR=new FestBuf(1<<20),TB=new FestBuf(1<<15);const nRc=festTerrainGeom(dark,TT,TD,TL,add,C,TC,TR,TB);
      festTerrCache={sig,TT:TT.out(),TD:TD.out(),TL:TL.out(),TC:TC.out(),TR:TR.out(),TB:TB.out(),nR:nRc};}
    tc=festTerrCache;}
  return {T:T.out(),L:L.out(),terr:tc};
}
// 小田急線を立体で：地上＝道床（台形）＋レール2本＋架線柱、橋＝桁、 高架橋＝床版・側壁・橋脚（登戸に向かって8mまで上がる）、ホーム
function festRailGeom(add,T,L,C,dark,terr,one){
  const vs=festB3dXY(festRail.vs[0],festRail.vs[1]);
  const col=dark?{bal:'#40454d',bals:'#33373e',rail:'#aeb6c1',con:'#59606a',conT:'#6a727d',pole:'#9aa3ae',pf:{r:'#5f6670',w:'#4d535c',e:'#9aa3ae'}}
                :{bal:'#c4bdb1',bals:'#ada69a',rail:'#5d6268',con:'#c9cdd2',conT:'#dde0e4',pole:'#7c838c',pf:{r:'#eef0f2',w:'#c6cbd1',e:'#7c838c'}};
  const cb=C(col.bal),cbs=C(col.bals),cr=C(col.rail),cc=C(col.con),cct=C(col.conT),cp=C(col.pole);
  const quad=(a,b,c2,d,cl)=>{add(T,a[0],a[1],a[2],cl);add(T,b[0],b[1],b[2],cl);add(T,c2[0],c2[1],c2[2],cl);add(T,a[0],a[1],a[2],cl);add(T,c2[0],c2[1],c2[2],cl);add(T,d[0],d[1],d[2],cl);};
  const box=(x,y,w,dd,z0,z1,cl)=>{const P=[[x-w,y-dd],[x+w,y-dd],[x+w,y+dd],[x-w,y+dd]];for(let k=0;k<4;k++){const a=P[k],b=P[(k+1)%4];quad([a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1],[a[0],a[1],z1],cl);}
    quad([P[0][0],P[0][1],z1],[P[1][0],P[1][1],z1],[P[2][0],P[2][1],z1],[P[3][0],P[3][1],z1],cl);};
  const src=(terr&&festTerrRail)?festTerrRail:festRail.t.map(tr=>{const LL=festChaikin(tr.LL,2),x=[],y=[];
    for(let k=0;k<LL.length-1;k++){const a=festB3dXY(LL[k][0],LL[k][1]),b=festB3dXY(LL[k+1][0],LL[k+1][1]),n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3));for(let t=0;t<n;t++){x.push(a[0]+(b[0]-a[0])*t/n);y.push(a[1]+(b[1]-a[1])*t/n);}}
    const e=festB3dXY(LL[LL.length-1][0],LL[LL.length-1][1]);x.push(e[0]);y.push(e[1]);return{f:tr.f,x,y,z:x.map(()=>0)};});
  src.forEach(r=>{const n=r.x.length;if(n<2)return;
    const lift=k=>{if(r.f&1){const d=Math.hypot(r.x[k]-vs[0],r.y[k]-vs[1]),t=Math.min(1,d/180);return 8*t*t*(3-2*t);}return (r.f&2)?0.6:0;};
    const G=r.z,H=Array.from({length:n},(_,k)=>lift(k));
    const nrm=k=>{const a=Math.max(0,k-1),b=Math.min(n-1,k+1);let tx=r.x[b]-r.x[a],ty=r.y[b]-r.y[a];const l=Math.hypot(tx,ty)||1;return[-ty/l,tx/l,tx/l,ty/l];};
    const em=festEmphOn('rail')?C('#7048e8'):null;   // カスタムタブの「鉄道」の強調：線路の上に紫の帯
    for(let k=0;k<n-1;k++){const A=nrm(k),B=nrm(k+1),za=G[k]+H[k],zb=G[k+1]+H[k+1];
      const P=(i,o,z)=>{const N=i?B:A,ii=i?k+1:k;return[r.x[ii]+N[0]*o,r.y[ii]+N[1]*o,z];};
      if(em)quad(P(0,-1.7,za+1.1),P(1,-1.7,zb+1.1),P(1,1.7,zb+1.1),P(0,1.7,za+1.1),em);
      if(H[k]>1.2||H[k+1]>1.2){   // 高架橋：床版（上面・側面）と側壁
        quad(P(0,-2.3,za),P(1,-2.3,zb),P(1,2.3,zb),P(0,2.3,za),cct);
        [-2.3,2.3].forEach(o=>{quad(P(0,o,za-1.1),P(1,o,zb-1.1),P(1,o,zb+1.0),P(0,o,za+1.0),cc);});
        quad(P(0,-2.3,za-1.1),P(1,-2.3,zb-1.1),P(1,2.3,zb-1.1),P(0,2.3,za-1.1),cc);
      }else if(r.f&2){   // 小さな橋：桁
        quad(P(0,-2.0,za),P(1,-2.0,zb),P(1,2.0,zb),P(0,2.0,za),cct);
        [-2.0,2.0].forEach(o=>quad(P(0,o,za-0.9),P(1,o,zb-0.9),P(1,o,zb+0.3),P(0,o,za+0.3),cc));
      }
      // 道床（台形）
      const zt=0.5,ztA=za+zt,ztB=zb+zt;
      quad(P(0,-1.5,ztA),P(1,-1.5,ztB),P(1,1.5,ztB),P(0,1.5,ztA),cb);
      quad(P(0,-2.1,za-0.15),P(1,-2.1,zb-0.15),P(1,-1.5,ztB),P(0,-1.5,ztA),cbs);
      quad(P(0,1.5,ztA),P(1,1.5,ztB),P(1,2.1,zb-0.15),P(0,2.1,za-0.15),cbs);
      // レール（2本）
      [-0.53,0.53].forEach(o=>{const a=P(0,o,ztA+0.16),b=P(1,o,ztB+0.16);add(L,a[0],a[1],a[2],cr);add(L,b[0],b[1],b[2],cr);});
    }
    // 架線柱（約50mごと）と、高架の橋脚（約20mごと）
    let acc=0,accP=0;
    for(let k=1;k<n;k++){const d=Math.hypot(r.x[k]-r.x[k-1],r.y[k]-r.y[k-1]);acc+=d;accP+=d;const N=nrm(k),z=G[k]+H[k]+0.5;
      if(acc>=50&&!(r.f&4)){acc=0;const bx=r.x[k]+N[0]*2.6,by=r.y[k]+N[1]*2.6;add(L,bx,by,z,cp);add(L,bx,by,z+5.8,cp);add(L,bx,by,z+5.6,cp);add(L,r.x[k]-N[0]*0.3,r.y[k]-N[1]*0.3,z+5.6,cp);}
      if(H[k]>2.5&&accP>=20){accP=0;box(r.x[k],r.y[k],0.8,0.8,G[k]-0.5,G[k]+H[k]-1.1,cc);}}
  });
  // ホーム（高架のホームは床版の上）
  festRail.p.forEach(pl=>{const P=festRing(pl.LL.map(q=>festB3dXY(q[0],q[1])));if(P.length<3)return;
    const cx=P.reduce((a,q)=>a+q[0],0)/P.length,cy=P.reduce((a,q)=>a+q[1],0)/P.length,ll=festB3dLL(cx,cy);
    const g=terr?festTerrainZ(ll[0],ll[1]):0,h=pl.l>=2?8:0;
    one(P,1.6,col.pf,0,{z0:g+h-0.2,zm:g+h-0.2});});
}
function festTerrainGeom(dark,TT,TD,TL,add,C,TC,TR,TB){
  const D=festDem,nx=D.nx,ny=D.ny,H=D.h,sc=D.scale,base=D.base,Zd=festTerrZd,cls=festTerrCls;
  let mn=1e9,mx=-1e9;for(let k=0;k<H.length;k++){const v=H[k]*sc;if(v<mn)mn=v;if(v>mx)mx=v;}
  const X=new Float64Array(nx),Y=new Float64Array(ny);
  for(let i=0;i<nx;i++)X[i]=festB3dXY(D.s,D.w+(D.e-D.w)*i/(nx-1))[0];
  for(let j=0;j<ny;j++)Y[j]=festB3dXY(D.s+(D.n-D.s)*j/(ny-1),D.w)[1];
  const EX=FEST_TERR_EXAG,E=(i,j)=>H[j*nx+i]*sc,Z=Zd?((i,j)=>Zd[j*nx+i]):((i,j)=>D.z[j*nx+i]);
  // Googleマップに近い配色：陸地は淡いグレー（高い所ほどわずかに濃く）、公園・樹林は控えめな緑、水面は青。陰影は弱め
  const pal=dark?{lo:'#1b2129',hi:'#242b35',park:'#1e382e',wood:'#1a3128',water:'#152e47',soil:'#13171d',c5:'#242b34',c25:'#2c343e',
                   rf:'#465061',rc:'#2a313b',mf:'#566174',mc:'#2a313b',pf:'#3a4350',pc:'#2a313b',tf:'#6a768b',tc:'#2a313b',plz:'#2b323d'}
                :{lo:'#ecebe6',hi:'#e2dfd8',park:'#cfe8c2',wood:'#bfdeb0',water:'#a6d0f0',soil:'#d3cec2',c5:'#e1ded6',c25:'#d4d0c5',
                   rf:'#ffffff',rc:'#cdd1d7',mf:'#ffffff',mc:'#cdd1d7',pf:'#ffffff',pc:'#d6d9de',tf:'#ffffff',tc:'#cdd1d7',plz:'#f7f6f3'};
  const LX=-0.42,LY=0.52,LZ=0.74,sh0=dark?0.8:0.9;   // 北西からの光（弱め）
  const col=new Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const i0=Math.max(0,i-1),i1=Math.min(nx-1,i+1),j0=Math.max(0,j-1),j1=Math.min(ny-1,j+1);
    const gx=(Z(i1,j)-Z(i0,j))/(X[i1]-X[i0]),gy=(Z(i,j1)-Z(i,j0))/(Y[j1]-Y[j0]),nl=Math.hypot(gx,gy,1);
    const c=cls?cls[j*nx+i]:0,lit=Math.max(0,(-gx*LX-gy*LY+LZ)/nl);
    const baseC=c===1?pal.park:(c===2?pal.wood:(c===3?pal.water:festMix(pal.lo,pal.hi,Math.max(0,Math.min(1,(E(i,j)-mn)/(mx-mn))))));
    col[j*nx+i]=C(baseC,c===3?1:sh0+(1-sh0)*lit);
  }
  const v=(i,j)=>add(TT,X[i],Y[j],Z(i,j),col[j*nx+i]);
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){v(i,j);v(i+1,j);v(i+1,j+1);v(i,j);v(i+1,j+1);v(i,j+1);}
  // 崖の側面（地形の範囲の縁を下まで下ろして、模型のように見せる）
  let zmn=1e9;for(let k=0;k<D.z.length;k++)if(D.z[k]<zmn)zmn=D.z[k];const zb=zmn-4,soil=C(pal.soil);   // 側面の下端＝描く高さの最も低い所より4m下
  const edge=(pts)=>{for(let k=0;k<pts.length-1;k++){const[a1,b1]=pts[k],[a2,b2]=pts[k+1];
    add(TT,X[a1],Y[b1],Z(a1,b1),soil);add(TT,X[a2],Y[b2],Z(a2,b2),soil);add(TT,X[a2],Y[b2],zb,soil);
    add(TT,X[a1],Y[b1],Z(a1,b1),soil);add(TT,X[a2],Y[b2],zb,soil);add(TT,X[a1],Y[b1],zb,soil);}};
  const r=(n,f)=>Array.from({length:n},(_,k)=>f(k));
  edge(r(nx,k=>[k,0]));edge(r(nx,k=>[k,ny-1]));edge(r(ny,k=>[0,k]));edge(r(ny,k=>[nx-1,k]));
  // 等高線（5mごと・25mごと。目立たない色）
  const c5=C(pal.c5),c25=C(pal.c25);
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){   // セルごとに、またぐ高さだけ調べる（範囲が広くても速い）
    const e0=E(i,j),e1=E(i+1,j),e2=E(i+1,j+1),e3=E(i,j+1),lo=Math.min(e0,e1,e2,e3),hi=Math.max(e0,e1,e2,e3);
    for(let lv=Math.ceil(lo/5)*5;lv<=hi;lv+=5){
      const cc=(lv%25===0)?c25:c5,q=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]],pts=[];
      for(let k=0;k<4;k++){const[a1,b1]=q[k],[a2,b2]=q[(k+1)%4],z1=E(a1,b1),z2=E(a2,b2);
        if((z1<lv)!==(z2<lv)){const t=(lv-z1)/(z2-z1);pts.push([X[a1]+(X[a2]-X[a1])*t,Y[b1]+(Y[b2]-Y[b1])*t,Z(a1,b1)+(Z(a2,b2)-Z(a1,b1))*t]);}}
      for(let k=0;k+1<pts.length;k+=2){add(TC,pts[k][0],pts[k][1],pts[k][2]+.25,cc);add(TC,pts[k+1][0],pts[k+1][1],pts[k+1][2]+.25,cc);}
    }
  }
  // 道路：通常の3Dと同じように面で描く（縁取り→路面）。高さは道路網でならした値（festTerrPrep）。表示幅はデフォルメ（dw）
  const nR=[0,0,0,0,0];
  if(festTerrRd){
    const plz=C(pal.plz);   // 広場・歩行者空間（面）
    (festTerrData&&festTerrData.a||[]).forEach(LL=>{if(LL.some(q=>festInCore(q[0],q[1])))festFillPoly(add,TR,LL,plz,.35);});   // 広場は大学の周りだけ
    const isl=C(pal.wood,.92);(festTerrData&&festTerrData.g||[]).forEach(LL=>festFillPoly(add,TR,LL,isl,.4));   // ロータリー中央の島など
    const ZO=(o,dz)=>Array.from(o.z,v=>v+dz);
    festTerrRd.forEach(o=>{if(!o.out)strip0(o,o.dw/2+.3,.4,C(o.cls==='p'?pal.pc:pal.rc));});   // 縁取りは細く（太い道も同じ）。大学から離れた所は省く（遠くでは見えない・軽くする）
    const bank=C(festMix(pal.lo,'#000000',dark?.0:.1));   // 土手：道路の端から下へ（地面が道路より低い所の隙間を隠す）
    festTerrRd.forEach(o=>{if(o.out)return;const n=o.x.length,hw=o.dw/2+.3;for(let k=0;k<n-1;k++){if(!o.ins[k]||!o.ins[k+1])continue;   // 大学から離れた道は土手を省く
      let tx=o.x[k+1]-o.x[k],ty=o.y[k+1]-o.y[k];const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l;
      [1,-1].forEach(sd=>{const ax=o.x[k]-ty*hw*sd,ay=o.y[k]+tx*hw*sd,bx=o.x[k+1]-ty*hw*sd,by=o.y[k+1]+tx*hw*sd,za=o.z[k]+.35,zb=o.z[k+1]+.35;
        const gz=(x,y)=>{const q=festB3dLL(x,y);return festTerrainZ(q[0],q[1]);};if(za-gz(ax,ay)<.25&&zb-gz(bx,by)<.25&&(za+zb)/2-gz((ax+bx)/2,(ay+by)/2)<.25)return;   // 地面が道路より低くない所は土手が要らない
        add(TT,ax,ay,za,bank);add(TT,bx,by,zb,bank);add(TT,bx,by,zb-4,bank);add(TT,ax,ay,za,bank);add(TT,bx,by,zb-4,bank);add(TT,ax,ay,za-4,bank);});}});
    nR[0]=TR.length/6;
    ['p','r','m','t'].forEach((k,ix)=>{festTerrRd.forEach(o=>{if(o.cls===k)strip0(o,o.dw/2,.5+ix*.04,C(pal[k+'f']));});nR[ix+1]=TR.length/6;});
    function strip0(o,hw,dz,c){festStrip(add,TR,o.x,o.y,ZO(o,dz),o.ins,hw,c,true);}
  }
  const inBox=(la,ln)=>la>=D.s&&la<=D.n&&ln>=D.w&&ln<=D.e;
  const dense=(LL,step)=>{const o=[];for(let k=0;k<LL.length-1;k++){const a=LL[k],b=LL[k+1],xa=festB3dXY(a[0],a[1]),xb=festB3dXY(b[0],b[1]),n=Math.max(1,Math.ceil(Math.hypot(xb[0]-xa[0],xb[1]-xa[1])/step));
    for(let t=0;t<n;t++)o.push([a[0]+(b[0]-a[0])*t/n,a[1]+(b[1]-a[1])*t/n]);}if(LL.length)o.push(LL[LL.length-1]);return o;};
  const lineDrape=(LL,c,dz)=>{const d=dense(LL,2);for(let k=0;k<d.length-1;k++){const a=d[k],b=d[k+1];if(!inBox(a[0],a[1])||!inBox(b[0],b[1]))continue;
    const xa=festB3dXY(a[0],a[1]),xb=festB3dXY(b[0],b[1]);add(TL,xa[0],xa[1],Math.max(festTerrainZ(a[0],a[1]),festRoadSurf(xa[0],xa[1]))+dz,c);add(TL,xb[0],xb[1],Math.max(festTerrainZ(b[0],b[1]),festRoadSurf(xb[0],xb[1]))+dz,c);}};
  const SZ0=(x,y)=>{const q=festB3dLL(x,y);return Math.max(festTerrainZ(q[0],q[1]),festRoadSurf(x,y));};   // 地面と路面の高い方
  const TZ=(x,y)=>{const q=festB3dLL(x,y);return festTerrainZ(q[0],q[1]);};
  const SZ=(x,y)=>Math.max(TZ(x,y),TZ(x+1.5,y),TZ(x-1.5,y),TZ(x,y+1.5),TZ(x,y-1.5),festRoadSurf(x,y,true));   // 地面・路面とも周り1.5〜2mも含めて（段差の際・凸の所でももぐらない）
  const tun=FEST_VEH.filter(v=>v.t).map(v=>v.p.map(q=>festB3dXY(q[0],q[1])));   // トンネル：中は描かない（山の上に帯が出ないように）
  const inTun=(x,y)=>tun.some(P=>{const e0=P[0],e1=P[P.length-1];if(Math.hypot(x-e0[0],y-e0[1])<4||Math.hypot(x-e1[0],y-e1[1])<4)return false;
    for(let k=0;k<P.length-1;k++){const ax=P[k][0],ay=P[k][1],dx=P[k+1][0]-ax,dy=P[k+1][1]-ay,L=dx*dx+dy*dy;let t=L?((x-ax)*dx+(y-ay)*dy)/L:0;t=Math.max(0,Math.min(1,t));if(Math.hypot(x-ax-t*dx,y-ay-t*dy)<7)return true;}return false;});
  const ribbon=(LL,wd,c,dz,closed)=>{const d=dense(closed?LL:festChaikin(LL,2),2),n=d.length;if(n<2)return;
    const x=[],y=[],z0=[],ins=d.map(q=>inBox(q[0],q[1]));d.forEach((q,k)=>{const xy=festB3dXY(q[0],q[1]);x.push(xy[0]);y.push(xy[1]);if(!closed&&inTun(xy[0],xy[1]))ins[k]=false;});
    for(let k=0;k<n;k++){const a=Math.max(0,k-1),b=Math.min(n-1,k+1);let tx=x[b]-x[a],ty=y[b]-y[a];const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l;const h=wd/2;
      z0.push(Math.max(SZ(x[k],y[k]),SZ(x[k]-ty*h,y[k]+tx*h),SZ(x[k]+ty*h,y[k]-tx*h)));}   // 帯の中心と両端で、地面・路面の一番高い所
    if(closed){   // 大学の境界線：高さを前後約16mでならす（G倉庫の付近などで上下に波打たないように）。地面より少し低くなる所は、描くときに手前へ寄せて隠れないようにする
      const m=n-1,at=(A,i)=>A[((i%m)+m)%m],avg=A=>A.map((_,i)=>{let t=0;for(let q=i-4;q<=i+4;q++)t+=at(A,q);return t/9;});
      const zs=avg(avg(z0.slice(0,m))).map(v=>v+dz);zs.push(zs[0]);festStrip(add,TB,x,y,zs,ins,wd/2,c,false);return;}
    const z=z0.map((_,k)=>{let t=0,c2=0;for(let q=Math.max(0,k-2);q<=Math.min(n-1,k+2);q++){t+=z0[q];c2++;}return Math.max(z0[k],t/c2)+dz;});   // 高さをならす（地面・路面にもぐらない）
    festStrip(add,TD,x,y,z,ins,wd/2,c,!closed);};
  // キャンパス詳細：外周・駐車場
  if(festCampusOn){
    ribbon(FEST_CAMPUS.concat([FEST_CAMPUS[0]]),1.6,C('#7048e8'),.4,true);
    const pc=C(dark?'#1c4f80':'#74c0fc'),po=C(dark?'#74c0fc':'#1971c2'),fc=C(dark?'#7a5c00':'#ffe066'),fo=C(dark?'#ffd43b':'#e67700');   // 有料は黄色
    FEST_PARK.forEach(k=>{   // 多角形どおりに切り抜いて地面の起伏どおりに敷く＋縁取り
      festFillPoly(add,TD,k.p,k.fee?fc:pc,.2,(la,ln,x,y)=>SZ(x,y));
      lineDrape(k.p.concat([k.p[0]]),k.fee?fo:po,.35);});
    FEST_AREAS.forEach(a=>{if(a.k!=='garbage')return;   // ごみ収集場所（本祭期間）：茶色
      festFillPoly(add,TD,a.p,C(dark?'#6b4a26':'#d8b98a'),.2,(la,ln,x,y)=>SZ(x,y));lineDrape(a.p.concat([a.p[0]]),C(dark?'#d8b98a':'#8a5a2b'),.35);});
    FEST_AREAS.forEach(a=>{if(!a.sh)return;   // 出店区画（本祭期間）：地面を塗り分け（色は変えられる）
      const col=festAreaColor(a);festFillPoly(add,TD,a.p,C(dark?festMix(col,'#000000',.35):col),.25,(la,ln,x,y)=>SZ(x,y));lineDrape(a.p.concat([a.p[0]]),C(festMix(col,'#000000',dark?.1:.35)),.4);});
  }
  // 構内の動線（レイヤーで選んだ要素だけ）
  if(festWayOn){
    if(festWayL.bus)FEST_BUS.forEach(b=>ribbon(b.p,b.m?7:5,C(dark?'#1b4a7a':'#a5d8ff'),.4));
    FEST_VEH.forEach(vv=>{if(!festWayL[{in:'vin',thru:'vthru',edge:'vthru'}[vv.k]]||vv.hid)return;ribbon(vv.p,vv.k==='edge'?4.4:(vv.k==='thru'?8:5),C((FEST_VEH_ST[vv.k]||FEST_VEH_ST.in).c),vv.k==='thru'?.6:.55);});   // 構内を通る道路は太く強調、周辺の道路も少し太く
  }
  // カスタムタブの「鉄道」「高速道路」の強調：3Dの地面の上に帯で描く（Google側の地図は地形に隠れるため）。小田急線は線路の模型の上（festRailGeom）
  if(festRail){if(festEmphOn('rail'))(festRail.x||[]).forEach(LL=>ribbon(LL,3.4,C('#7048e8'),.9));   // 小田急線以外（JR南武線）：地面の上に紫の帯
    if(festEmphOn('highway'))(festRail.hw||[]).forEach(LL=>ribbon(LL,9,C('#1e8e3e'),.9));}   // 高速道路（3Dの範囲には無いが、データがあれば緑の帯）
  return nR;
}
function festEmphOn(k){return !!(FEST&&typeof lineLayers!=='undefined'&&lineLayers[k]&&lineLayers[k].visible);}
const FEST_LINE_LIFT=6;   // 境界線を視線に沿って手前へ寄せる量（m）。画面上の位置は変えず、奥行きだけ
function festEyeOf(M){   // 変換行列（列優先）の射影中心＝カメラの位置（M⁻¹·(0,0,1,0)）
  const I=festInv4(M);if(!I||!I[11]||!isFinite(I[11]))return null;return [I[8]/I[11],I[9]/I[11],I[10]/I[11]];
}
function festB3dMake(){
  const ov=new google.maps.WebGLOverlayView();
  let gl0=null,prog=null,bT=null,bL=null,bTT=null,bTD=null,bTL=null,bTC=null,bTR=null,bTB=null,nT=0,nL=0,nTT=0,nTD=0,nTL=0,nTC=0,nTR=0,nTB=0,nRc=0,upT=null,lP=-1,lC=-1,lM=null,lE=null,vao=null,vx=null,g2=false;
  ov.onAdd=()=>{};
  ov.onContextRestored=({gl})=>{
    gl0=gl;g2=(typeof WebGL2RenderingContext!=='undefined'&&gl instanceof WebGL2RenderingContext);
    const sh=(t,src)=>{const o=gl.createShader(t);gl.shaderSource(o,src);gl.compileShader(o);
      if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o;};
    prog=gl.createProgram();
    gl.attachShader(prog,sh(gl.VERTEX_SHADER,'attribute vec3 aP;attribute vec3 aC;uniform mat4 uM;uniform vec4 uE;varying vec3 vC;void main(){vC=aC;vec3 p=aP;if(uE.w>0.0)p+=normalize(uE.xyz-aP)*uE.w;gl_Position=uM*vec4(p,1.0);}'));
    gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.0);}'));
    gl.linkProgram(prog);
    lP=gl.getAttribLocation(prog,'aP');lC=gl.getAttribLocation(prog,'aC');lM=gl.getUniformLocation(prog,'uM');lE=gl.getUniformLocation(prog,'uE');
    bT=gl.createBuffer();bL=gl.createBuffer();bTT=gl.createBuffer();bTD=gl.createBuffer();bTL=gl.createBuffer();bTC=gl.createBuffer();bTR=gl.createBuffer();bTB=gl.createBuffer();upT=null;
    vx=g2?null:gl.getExtension('OES_vertex_array_object');
    vao=g2?gl.createVertexArray():(vx?vx.createVertexArrayOES():null);
    festB3dDirty=true;
  };
  ov.onContextLost=()=>{prog=bT=bL=bTT=bTD=bTL=bTC=bTR=bTB=vao=null;upT=null;};
  ov.onDraw=({gl,transformer})=>{
    if(!prog)return;
    const M=transformer.fromLatLngAltitude({lat:FEST_B3D_O.lat,lng:FEST_B3D_O.lng,altitude:0});
    festB3dM=M;
    const bindV=v=>{if(g2)gl.bindVertexArray(v);else if(vx)vx.bindVertexArrayOES(v);};
    bindV(vao);   // 自前のVAOに切り替えて基盤地図側の頂点設定を汚さない
    if(festB3dDirty){
      const g=festB3dGeom(currentTheme==='dark');
      gl.bindBuffer(gl.ARRAY_BUFFER,bT);gl.bufferData(gl.ARRAY_BUFFER,g.T,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER,bL);gl.bufferData(gl.ARRAY_BUFFER,g.L,gl.STATIC_DRAW);
      nT=g.T.length/16;nL=g.L.length/16;festB3dDirty=false;   // 1頂点16バイト
      const t=g.terr;
      if(t!==upT){upT=t;
        if(t){[[bTT,t.TT],[bTD,t.TD],[bTL,t.TL],[bTC,t.TC],[bTR,t.TR],[bTB,t.TB]].forEach(([b,a])=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);});
          nTT=t.TT.length/16;nTD=t.TD.length/16;nTL=t.TL.length/16;nTC=t.TC.length/16;nTR=t.TR.length/16;nTB=t.TB.length/16;nRc=t.nR;}
        else{nTT=nTD=nTL=nTC=nTR=nTB=0;nRc=null;}}
    }
    gl.useProgram(prog);
    gl.uniformMatrix4fv(lM,false,new Float32Array(M));gl.uniform4f(lE,0,0,0,0);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    const attrs=b=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(lP);gl.vertexAttribPointer(lP,3,gl.FLOAT,false,16,0);
      gl.enableVertexAttribArray(lC);gl.vertexAttribPointer(lC,3,gl.UNSIGNED_BYTE,true,16,12);};
    if(nTT){   // 地形：平らな基盤地図の奥行きを消し、地形→地形に沿った線・帯の順に描く
      gl.disable(gl.SCISSOR_TEST);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2,4);attrs(bTT);gl.drawArrays(gl.TRIANGLES,0,nTT);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      if(nTC){attrs(bTC);gl.drawArrays(gl.LINES,0,nTC);}
      gl.enable(gl.POLYGON_OFFSET_FILL);
      if(nTR&&nRc){attrs(bTR);let a0=0;nRc.forEach((b,ix)=>{if(b>a0){gl.depthMask(ix>0);gl.polygonOffset(-1-ix,-2-ix*2);gl.drawArrays(gl.TRIANGLES,a0,b-a0);}a0=b;});gl.depthMask(true);}   // 縁取り→歩道→車道→主要→構内を通る道路の順に手前へ
      gl.polygonOffset(-7,-14);
      if(nTD){attrs(bTD);gl.drawArrays(gl.TRIANGLES,0,nTD);}
      if(nTB){const e=festEyeOf(M);gl.uniform4f(lE,e?e[0]:0,e?e[1]:0,e?e[2]:0,e?FEST_LINE_LIFT:0);attrs(bTB);gl.drawArrays(gl.TRIANGLES,0,nTB);gl.uniform4f(lE,0,0,0,0);}   // 大学の境界線：視線に沿って手前へ寄せて、地面に少しもぐる所も見せる
      gl.disable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(0,0);
      if(nTL){attrs(bTL);gl.drawArrays(gl.LINES,0,nTL);}
    }
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,2);   // 面を少し奥へ→輪郭線がきれいに乗る
    if(nT){attrs(bT);gl.drawArrays(gl.TRIANGLES,0,nT);}
    gl.disable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(0,0);
    if(nL){attrs(bL);gl.drawArrays(gl.LINES,0,nL);}
    // 後始末：GLの状態を既定に戻す（基盤地図の描画と競合させない）
    gl.disableVertexAttribArray(lP);gl.disableVertexAttribArray(lC);
    gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.useProgram(null);bindV(null);
    gl.disable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);
    try{festB3dLabels(M);}catch(e){}
  };
  ov.onRemove=()=>{festB3dLblClear();};
  return ov;
}
let festB3dWH=null, festIwOpen=false;
function festB3dLblClear(){if(festB3dLblBox)festB3dLblBox.remove();festB3dLblBox=null;festB3dLbls=[];festB3dWH=null;Object.values(festPins).forEach(p=>{p.shown=undefined;p.tf=undefined;});}
const FEST_LBL_MERGE=[{id:'M12',n:'自治会館❶❷',ids:['B17','B18']}];   // 既定のアングルでは1つの名前にまとめる（寄ると別々に）
function festB3dLabels(M){   // 建物名を屋上の少し上に表示（重なるものは小さい建物から隠す）＋地形に沿った印を配置
  const box=festB3dBox();
  if(!festB3dLbls.length){
    const mem={};FEST_LBL_MERGE.forEach(g=>g.ids.forEach(id=>mem[id]=1));
    const L=FEST_BLD.filter(b=>b.n&&!b.nl).map(b=>({id:b.id,n:b.n,c:b.c,a:b.a||0,h:b.h,lz:!!b.lz,mm:!!mem[b.id]}));
    FEST_LBL_MERGE.forEach(g=>{const B=g.ids.map(id=>FEST_BLD.find(x=>x.id===id)).filter(Boolean);if(!B.length)return;
      L.push({id:g.id,n:g.n,c:[B.reduce((a,b)=>a+b.c[0],0)/B.length,B.reduce((a,b)=>a+b.c[1],0)/B.length],a:B.reduce((a,b)=>a+(b.a||0),0),h:Math.max(...B.map(b=>b.h||10)),mg:g.ids});});
    L.sort((a,b)=>b.a-a.a).forEach(b=>{
      const el=document.createElement('div');el.className='fest-r3l';el.textContent=b.n;box.appendChild(el);
      const xy=festB3dXY(b.c[0],b.c[1]);festB3dLbls.push({el,id:b.id,lz:b.lz,mm:b.mm,mg:b.mg||null,x:xy[0],y:xy[1],h0:(b.h||10),w:el.offsetWidth,hh:el.offsetHeight});
    });
  }
  if(!festB3dWH||festB3dWH.box!==box){festB3dWH={box,W:box.clientWidth,H:box.clientHeight};if(window.ResizeObserver){const ro=new ResizeObserver(()=>{if(festB3dWH&&festB3dWH.box===box){festB3dWH.W=box.clientWidth;festB3dWH.H=box.clientHeight;}});ro.observe(box);}}
  const W=festB3dWH.W,H=festB3dWH.H,placed=[],zc=map.getZoom()||17,show=zc>=15.5,zLow=festCamZoom()+0.5,pz=pinZoomF();
  if(box.__pz!==pz){box.__pz=pz;box.style.setProperty('--pz',pz);}   // 引いたときは印だけ小さく（文字はそのまま）
  const prj=(x,y,z)=>{const cx=M[0]*x+M[4]*y+M[8]*z+M[12],cy=M[1]*x+M[5]*y+M[9]*z+M[13],cw=M[3]*x+M[7]*y+M[11]*z+M[15];
    return cw>0?[(cx/cw+1)/2*W,(1-cy/cw)/2*H]:null;};
  if(festIwOpen){const iw=map.getDiv().querySelector('.gm-style-iw-c');   // 開いている吹き出しの範囲は避ける
    if(iw&&iw.offsetParent){const r=iw.getBoundingClientRect(),m=map.getDiv().getBoundingClientRect();
      placed.push({l:r.left-m.left-6,t:r.top-m.top-6,r:r.right-m.left+6,b:r.bottom-m.top+18});}}
  Object.entries(festPins).forEach(([k,p])=>{if(!(/^(pk_|fp_)/.test(k)||(p.zin&&zc>=zLow))||!W)return;   // 駐車場の P（省略しない）を先に障害物として置く
    const xy=festB3dXY(p.lat,p.lng),s2=prj(xy[0],xy[1],festTZ(p.lat,p.lng)+.6);if(!s2)return;const w=p.w||18,h=p.h||18;
    placed.push({l:s2[0]-w/2,t:s2[1]-h/2,r:s2[0]+w/2,b:s2[1]+h/2});});
  festB3dLbls.forEach(o=>{
    let vis=false;
    if(show&&W&&!((o.lz||o.mm)&&zc<zLow)&&!(o.mg&&zc>=zLow)){   // 重要度の低い建物名は、既定のアングルより寄ったときだけ。まとめた名前（自治会館❶❷）は既定のアングルのときだけ
      const z=(o.mg?Math.max(...o.mg.map(id=>festB3dTop[id]!=null?festB3dTop[id]:o.h0)):(festB3dTop[o.id]!=null?festB3dTop[o.id]:o.h0))+2,s2=prj(o.x,o.y,z);
      if(s2){
        if(!o.w){o.el.style.display='';o.shown=true;o.w=o.el.offsetWidth;o.hh=o.el.offsetHeight;}
        for(const dy of [0,o.hh+16,-(o.hh+4)]){   // 重なるときは少し下・上にずらしてみる
          const r={l:s2[0]-o.w/2,t:s2[1]-o.hh+dy,r:s2[0]+o.w/2,b:s2[1]+dy};
          if(r.r>0&&r.l<W&&r.b>0&&r.t<H&&!placed.some(q=>r.l<q.r+4&&r.r>q.l-4&&r.t<q.b+1&&r.b>q.t-1)){
            placed.push(r);vis=true;const tf='translate3d('+Math.round(r.l)+'px,'+Math.round(r.t)+'px,0)';if(o.tf!==tf){o.tf=tf;o.el.style.transform=tf;}break;}}
      }
    }
    if(o.shown!==vis){o.shown=vis;o.el.style.display=vis?'':'none';}
  });
  const pv=Object.values(festPins);
  pv.forEach(p=>{if(!p.el.parentNode)box.appendChild(p.el);if(p.w==null&&(p.ax==null||p.ay==null)){p.el.style.display='';p.shown=true;p.w=p.el.offsetWidth;p.h=p.el.offsetHeight;}});   // 大きさは最初に一度だけ測る
  pv.forEach(p=>{
    const xy=festB3dXY(p.lat,p.lng),s2=prj(xy[0],xy[1],festTZ(p.lat,p.lng)+.6);
    const on=!!s2&&s2[0]>=-40&&s2[1]>=-40&&s2[0]<=W+40&&s2[1]<=H+40;
    if(p.zin){const t=zc<zLow;if(p.tiny!==t){p.tiny=t;p.el.classList.toggle('fz-tiny',t);}}
    if(p.shown!==on){p.shown=on;p.el.style.display=on?'':'none';}
    if(!on)return;
    const ax=p.ax!=null?p.ax:p.w/2,ay=p.ay!=null?p.ay:p.h/2,tf='translate3d('+Math.round(s2[0]-ax)+'px,'+Math.round(s2[1]-ay)+'px,0)';
    if(p.tf!==tf){p.tf=tf;p.el.style.transform=tf;}
  });
}
function festInv4(m){   // 4x4行列の逆行列（列優先）
  const a=m,o=new Float64Array(16);
  o[0]=a[5]*a[10]*a[15]-a[5]*a[11]*a[14]-a[9]*a[6]*a[15]+a[9]*a[7]*a[14]+a[13]*a[6]*a[11]-a[13]*a[7]*a[10];
  o[4]=-a[4]*a[10]*a[15]+a[4]*a[11]*a[14]+a[8]*a[6]*a[15]-a[8]*a[7]*a[14]-a[12]*a[6]*a[11]+a[12]*a[7]*a[10];
  o[8]=a[4]*a[9]*a[15]-a[4]*a[11]*a[13]-a[8]*a[5]*a[15]+a[8]*a[7]*a[13]+a[12]*a[5]*a[11]-a[12]*a[7]*a[9];
  o[12]=-a[4]*a[9]*a[14]+a[4]*a[10]*a[13]+a[8]*a[5]*a[14]-a[8]*a[6]*a[13]-a[12]*a[5]*a[10]+a[12]*a[6]*a[9];
  o[1]=-a[1]*a[10]*a[15]+a[1]*a[11]*a[14]+a[9]*a[2]*a[15]-a[9]*a[3]*a[14]-a[13]*a[2]*a[11]+a[13]*a[3]*a[10];
  o[5]=a[0]*a[10]*a[15]-a[0]*a[11]*a[14]-a[8]*a[2]*a[15]+a[8]*a[3]*a[14]+a[12]*a[2]*a[11]-a[12]*a[3]*a[10];
  o[9]=-a[0]*a[9]*a[15]+a[0]*a[11]*a[13]+a[8]*a[1]*a[15]-a[8]*a[3]*a[13]-a[12]*a[1]*a[11]+a[12]*a[3]*a[9];
  o[13]=a[0]*a[9]*a[14]-a[0]*a[10]*a[13]-a[8]*a[1]*a[14]+a[8]*a[2]*a[13]+a[12]*a[1]*a[10]-a[12]*a[2]*a[9];
  o[2]=a[1]*a[6]*a[15]-a[1]*a[7]*a[14]-a[5]*a[2]*a[15]+a[5]*a[3]*a[14]+a[13]*a[2]*a[7]-a[13]*a[3]*a[6];
  o[6]=-a[0]*a[6]*a[15]+a[0]*a[7]*a[14]+a[4]*a[2]*a[15]-a[4]*a[3]*a[14]-a[12]*a[2]*a[7]+a[12]*a[3]*a[6];
  o[10]=a[0]*a[5]*a[15]-a[0]*a[7]*a[13]-a[4]*a[1]*a[15]+a[4]*a[3]*a[13]+a[12]*a[1]*a[7]-a[12]*a[3]*a[5];
  o[14]=-a[0]*a[5]*a[14]+a[0]*a[6]*a[13]+a[4]*a[1]*a[14]-a[4]*a[2]*a[13]-a[12]*a[1]*a[6]+a[12]*a[2]*a[5];
  o[3]=-a[1]*a[6]*a[11]+a[1]*a[7]*a[10]+a[5]*a[2]*a[11]-a[5]*a[3]*a[10]-a[9]*a[2]*a[7]+a[9]*a[3]*a[6];
  o[7]=a[0]*a[6]*a[11]-a[0]*a[7]*a[10]-a[4]*a[2]*a[11]+a[4]*a[3]*a[10]+a[8]*a[2]*a[7]-a[8]*a[3]*a[6];
  o[11]=-a[0]*a[5]*a[11]+a[0]*a[7]*a[9]+a[4]*a[1]*a[11]-a[4]*a[3]*a[9]-a[8]*a[1]*a[7]+a[8]*a[3]*a[5];
  o[15]=a[0]*a[5]*a[10]-a[0]*a[6]*a[9]-a[4]*a[1]*a[10]+a[4]*a[2]*a[9]+a[8]*a[1]*a[6]-a[8]*a[2]*a[5];
  const det=a[0]*o[0]+a[1]*o[4]+a[2]*o[8]+a[3]*o[12];
  if(!det||!isFinite(det))return null;
  for(let i=0;i<16;i++)o[i]/=det;
  return o;
}
function festB3dHit(nx,ny){   // 画面上の点（-1〜1）から視線を飛ばし、最初に当たる構内の建物を返す
  if(!festB3dM||!festB3dPick)return null;
  const I=festInv4(festB3dM);if(!I)return null;
  const un=z=>{const w=I[3]*nx+I[7]*ny+I[11]*z+I[15];if(Math.abs(w)<1e-12)return null;
    return[(I[0]*nx+I[4]*ny+I[8]*z+I[12])/w,(I[1]*nx+I[5]*ny+I[9]*z+I[13])/w,(I[2]*nx+I[6]*ny+I[10]*z+I[14])/w];};
  let a=un(-1),c=un(0.5);if(!a||!c)return null;
  if(c[2]>a[2]){const t=a;a=c;c=t;}           // カメラ側（高い方）を始点に、下向きの視線にする
  const d=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
  let best=null;
  festB3dPick.forEach(o=>{
    const z0=o.z0||0,z1=o.z1!=null?o.z1:o.h;
    if(d[2]<0){const t=(z1-a[2])/d[2];
      if(t>0&&(!best||t<best.t)){const x=a[0]+d[0]*t,y=a[1]+d[1]*t;
        if(x>=o.bb[0]&&x<=o.bb[2]&&y>=o.bb[1]&&y<=o.bb[3]&&festPip(x,y,o.P))best={t,o};}}
    for(let i=0;i<o.P.length;i++){
      const p=o.P[i],q=o.P[(i+1)%o.P.length],ex=q[0]-p[0],ey=q[1]-p[1],den=d[0]*ey-d[1]*ex;if(Math.abs(den)<1e-12)continue;
      const wx=p[0]-a[0],wy=p[1]-a[1],t=(wx*ey-wy*ex)/den,s=(wx*d[1]-wy*d[0])/den;
      if(t>0&&s>=0&&s<=1&&(!best||t<best.t)){const z=a[2]+d[2]*t;if(z>=z0&&z<=z1)best={t,o};}
    }
  });
  return best?best.o.b:null;
}
function festPip(x,y,P){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];
  if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function festB3dClick(e){
  const ev=e&&e.domEvent, pt=ev&&(ev.changedTouches?ev.changedTouches[0]:ev);
  let b=null;
  if(pt&&typeof pt.clientX==='number'){const r=map.getDiv().getBoundingClientRect();
    b=festB3dHit((pt.clientX-r.left)/r.width*2-1,1-(pt.clientY-r.top)/r.height*2);}
  if(!b&&e&&e.latLng){const xy=festB3dXY(e.latLng.lat(),e.latLng.lng());const o=(festB3dPick||[]).find(o=>festPip(xy[0],xy[1],o.P));if(o)b=o.b;}
  if(b)festBldClick(b,{lat:b.c[0],lng:b.c[1]});else festCardHide();
}
// --- 建物の詳細（2Dで建物をタップ／一覧から選択）
let festBldPoly={};
const FEST_NS={'公':'大学公式の配置図・施設一覧','O':'OpenStreetMap','推':'配置図との位置照合による推定','E':'学生課の避難経路図','U':'本祭実行委員会'};
// --- 建物の色：一括（構内すべて）と個別（建物ごと。一括より優先）。保存は tabi_fest_bldcol（試験用の保存領域）
const FEST_COLORS=[['#9775fa','紫'],['#4dabf7','青'],['#22b8cf','水色'],['#51cf66','緑'],['#fcc419','黄'],['#ff922b','橙'],['#ff6b6b','赤'],['#f783ac','桃'],['#adb5bd','灰'],['#868e96','濃い灰'],['#a5795a','茶']];
const FEST_DEF_NAMED='#9775fa', FEST_DEF_UNNAMED='#adb5bd';
let festBldCol={all:'',per:{}}, festBldInfoCur=null;
const festHex=c=>(typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))?c.toLowerCase():'';
function festBldColLoad(){try{const j=JSON.parse(localStorage.getItem('tabi_fest_bldcol')||'{}');const per={};
  Object.keys(j.per||{}).forEach(k=>{const c=festHex(j.per[k]);if(c&&/^[AB]\d+$/.test(k))per[k]=c;});festBldCol={all:festHex(j.all),per};}catch(e){festBldCol={all:'',per:{}};}}
function festBldColSave(){try{localStorage.setItem('tabi_fest_bldcol',JSON.stringify(festBldCol));}catch(e){}}
function festBldColor(b){return festBldCol.per[b.id]||festBldCol.all||'';}
const FEST_STALL_DEF='#868e96';   // 出店区画の既定の色（濃い灰）
function festAreaColor(a){return festBldCol.per[a.id]||FEST_STALL_DEF;}
let festAreaCur=null;
function festAreaSetColor(id,c){c=festHex(c);if(c)festBldCol.per[id]=c;else delete festBldCol.per[id];festBldColSave();festBldRecolor();
  const a=FEST_AREAS.find(x=>x.id===id);if(a&&festAreaCur===id)festAreaInfo(a);}          // ''＝既定（名前あり紫・未確認グレー）
function festBldShown(b){return festBldColor(b)||(b.n?FEST_DEF_NAMED:FEST_DEF_UNNAMED);}
function festMix(a,b,t){const p=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)),A=p(a),B=p(b);
  return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('');}
function festBldRecolor(){
  if(festCampusOn)festDrawCampus(true);
  festB3dDirty=true;if(festB3d)festB3d.requestRedraw();
  if(document.getElementById('festBldOverlay').classList.contains('open')){festBldList();festBldColUi();}
  festCustomColUi();
}
// 建物群の外形を1つにまとめる（白地図用）：同じ辺を共有する多角形どうしの共有辺を消して外周をつなぐ。つながらない場合は null
function festUnionRing(polys){
  const key=p=>p[0].toFixed(6)+','+p[1].toFixed(6),E=new Map();
  polys.forEach(P0=>{let P=P0.slice();if(P.length>1&&key(P[0])===key(P[P.length-1]))P.pop();
    let a2=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];a2+=p[1]*q[0]-q[1]*p[0];}if(a2<0)P.reverse();   // 向きをそろえる
    for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],a=key(p),b=key(q);if(a===b)continue;
      if(E.has(b+'|'+a))E.delete(b+'|'+a);else E.set(a+'|'+b,[p,q]);}});
  const nx=new Map();for(const [,[p,q]] of E){const a=key(p);if(nx.has(a))return null;nx.set(a,q);}
  if(!nx.size)return null;const first=nx.keys().next().value,ring=[];let cur=first,guard=0;
  do{const q=nx.get(cur);if(!q)return null;ring.push(q);cur=key(q);}while(cur!==first&&++guard<10000);
  return (cur===first&&ring.length===nx.size)?ring:null;
}
// 建物群：同じ名称（または g）の建物はまとめて選択・色の変更ができる（例：10号館の本体と北端の部分）
function festBldGroupKey(b){return b.g||b.n||'';}
function festBldGroup(b){const k=festBldGroupKey(b);return k?FEST_BLD.filter(x=>festBldGroupKey(x)===k):[b];}
let festColScope='g';
function festSetScope(v){festColScope=v==='one'?'one':'g';if(festBldInfoCur)festBldInfo(festBldInfoCur.b,festBldInfoCur.ll);}
function festBldSetColor(id,c){
  c=festHex(c);const b0=FEST_BLD.find(x=>x.id===id);
  (b0&&festColScope==='g'?festBldGroup(b0):[{id}]).forEach(x=>{if(c)festBldCol.per[x.id]=c;else delete festBldCol.per[x.id];});
  festBldColSave();festBldRecolor();
  if(festBldInfoCur&&festBldInfoCur.b.id===id)festBldInfo(festBldInfoCur.b,festBldInfoCur.ll);   // 開いている詳細の選択状態を更新
}
function festBldSetAll(c){festBldCol.all=festHex(c);festBldColSave();festBldRecolor();
  if(festBldInfoCur)festBldInfo(festBldInfoCur.b,festBldInfoCur.ll);}
function festBldClearPer(){festBldCol.per={};festBldColSave();festBldRecolor();if(festBldInfoCur)festBldInfo(festBldInfoCur.b,festBldInfoCur.ll);}
function festSwatches(cur,fn,arg){   // 色見本ボタン（fn=呼び出す関数名、arg=建物ID。一括はarg空）
  const call=c=>fn+'('+(arg?"'"+arg+"',":'')+"'"+c+"')";
  return '<div class="fest-sws">'+FEST_COLORS.map(([c,n])=>'<button type="button" class="fest-sw'+(cur===c?' on':'')+'" style="background:'+c+'" title="'+n+'" aria-label="'+n+'" onclick="'+call(c)+'"></button>').join('')
    +'<label class="fest-sw fest-sw-c'+(cur&&!FEST_COLORS.some(x=>x[0]===cur)?' on':'')+'" title="好きな色を選ぶ"'+(cur&&!FEST_COLORS.some(x=>x[0]===cur)?' style="background:'+cur+'"':'')+'>'
    +'<input type="color" value="'+(cur||'#9775fa')+'" onchange="'+fn+'('+(arg?"'"+arg+"',":'')+'this.value)"></label>'
    +'<button type="button" class="fest-sw-x'+(cur?'':' on')+'" onclick="'+call('')+'">既定</button></div>';
}
function festCustomColSec(){   // カスタムタブ：属性つきの3D施設（学内施設・G倉庫・セブン-イレブン・枡形天神社）の色を一括で変える
  const wrap=document.createElement('div');wrap.id='cFestCol';wrap.style.cssText='width:100%;border-top:1px solid var(--line);padding-top:8px;margin-top:2px;';
  customPanel.appendChild(wrap);festCustomColUi();
}
function festCustomColUi(){
  const w=document.getElementById('cFestCol');if(!w)return;const n=Object.keys(festBldCol.per).length;
  w.innerHTML='<div style="font-size:10.5px;font-weight:800;color:var(--muted);margin-bottom:5px;">3D施設の色を一括変更</div>'+festSwatches(festBldCol.all,'festBldSetAll','')
    +'<div class="fest-sw-note">学内施設・G倉庫・セブン-イレブン・枡形天神社</div>'
    +(n?'<button type="button" class="fest-sw-x" style="margin-top:6px;" onclick="festBldClearPer()">建物ごとの色を解除（'+n+'棟）</button>':'');
}
function festBldColUi(){
  const a=document.getElementById('festColAll');if(a)a.innerHTML=festSwatches(festBldCol.all,'festBldSetAll','');
  const n=Object.keys(festBldCol.per).length, pn=document.getElementById('festColPerN'), pc=document.getElementById('festColPerClr');
  if(pn)pn.textContent=n?('建物ごとに色を変えた建物：'+n+'棟'):'建物ごとの色：なし（地図や一覧で建物を選んで変更）';
  if(pc)pc.style.display=n?'':'none';
}
// 詳細カード：見出し（番号・名称・種類）→ 主要な数値 → 項目一覧 → 注意書き。ライト/ナイトとも高コントラストの専用配色
function festCard(o){
  let h='<div class="popup fest-bi"><div class="fest-bi-h">'+(o.id?'<span class="fest-bi-id">'+escapeHtml(o.id)+'</span>':'')
    +'<div class="fest-bi-t"><b>'+escapeHtml(o.title)+'</b>'+(o.kind?'<span class="fest-bi-k">'+(o.dot?'<i style="background:'+o.dot+'"></i>':'')+escapeHtml(o.kind)+'</span>':'')+'</div></div>';
  if(o.stats&&o.stats.length)h+='<div class="fest-bi-stats" style="grid-template-columns:repeat('+o.stats.length+',1fr)">'+o.stats.map(x=>'<div><b>'+x[0]+'</b><span>'+x[1]+'</span></div>').join('')+'</div>';
  if(o.rows&&o.rows.length)h+='<dl class="fest-bi-dl">'+o.rows.map(r=>'<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>').join('')+'</dl>';
  (o.notes||[]).forEach(n=>{h+='<div class="fest-bi-note '+n[0]+'"><b>'+n[1]+'</b>'+n[2]+'</div>';});
  return h+(o.extra||'')+'</div>';
}
function festCardShow(html){
  let d=document.getElementById('festCard');
  if(!d){d=document.createElement('div');d.id='festCard';d.setAttribute('role','dialog');document.body.appendChild(d);}
  d.innerHTML='<button type="button" class="fest-card-x" aria-label="閉じる">✕</button>'+html;d.classList.add('show');d.scrollTop=0;
  d.querySelector('.fest-card-x').onclick=festCardHide;
}
function festCardHide(){const d=document.getElementById('festCard');if(d)d.classList.remove('show');festBldInfoCur=null;}
function festEvacInfo(ev){
  const L=FEST_BLD.filter(b=>b.ev===ev.k&&!b.nl&&b.n).map(b=>escapeHtml(b.n));
  festCardShow(festCard({id:ev.k,title:'避難場所 '+ev.n,kind:'避難場所',dot:'#e03131',rows:[['対象の建物',L.join('・')||'—']]}));
}
// 構内図：大学公式サイトの配置図（PDF）を各階ごとに表示（fest-floor.js を初めて押したときに読み込む）
const FEST_FLOOR=['8号館','9号館','10号館'];
let festFloorP=null;
function festFloorOpen(n){
  if(window.festFloor){festFloor.open(n);return;}
  if(!festFloorP)festFloorP=new Promise((ok,ng)=>{const sc=document.createElement('script');sc.src='fest-floor.js?v='+FEST_TRK_V;sc.onload=()=>ok();sc.onerror=()=>{festFloorP=null;ng(new Error('floor'));};document.head.appendChild(sc);});
  festFloorP.then(()=>festFloor.open(n)).catch(()=>{showStatus('構内図の機能を読み込めませんでした（通信を確認してください）',false);hideStatusLater();});
}
function festBldInfo(b,ll){
  festBldInfoCur={b,ll:ll||{lat:b.c[0],lng:b.c[1]}};
  const rows=[];   // 備考・建物群は出さない（情報を絞る）
  const notes=[];
  if(b.fp)notes.push(['fest','本祭期間',escapeHtml(statusTrim(b.fp))]);   // （）の補足は出さない
  if(b.ev){const e=FEST_EVAC.find(x=>x.k===b.ev);if(e)notes.push(['evac','避難場所',escapeHtml(e.k+' '+e.n)]);}
  const grp=festBldGroup(b);
  if(b.q)notes.push(['warn','要確認',escapeHtml(typeof b.q==='string'?b.q:'名称の候補：'+[b.n].concat(b.alt||[]).join('／'))]);
  const cur=festBldCol.per[b.id]||'';
  const scope=grp.length>1?'<div class="fest-scope"><button type="button" class="'+(festColScope==='g'?'on':'')+'" onclick="festSetScope(\'g\')">'+escapeHtml(festBldGroupKey(b))+' 全体</button><button type="button" class="'+(festColScope==='g'?'':'on')+'" onclick="festSetScope(\'one\')">この部分だけ</button></div>':'';
  const extra=(FEST_FLOOR.indexOf(b.n)>=0?'<div class="fest-bi-sec">構内図</div><button type="button" class="fest-floor-btn" onclick="festFloorOpen(\''+b.n+'\')"><svg class="svgi" viewBox="0 0 24 24"><path d="M4 4h16v16H4zM4 11h7M11 4v10M15 11h5M11 17h3"/></svg>構内図（各階）を見る</button>':'')
    +'<div class="fest-bi-sec">建物の色</div>'
    +scope+festSwatches(cur,'festBldSetColor',b.id);
  const html=festCard({id:b.id,title:b.n||'名称未確認',kind:(b.x?'学外の施設':'建物'),dot:festBldShown(b),
    stats:[[b.f?b.f:'—','階数'],[(b.hc||b.h)?(b.hc||b.h).toFixed(1):'—','高さ m'],[b.a?b.a.toLocaleString():'—','面積 m²']],rows,notes,extra});
  festCardShow(html);
}
let festTinySet=null;
function festTiny(b){   // 9号館・6号館の周り（約140m以内）の名前のない小さな建物（200m²未満：階段室・渡り廊下・倉庫など）→3Dと白地図では描かない
  if(!festTinySet){festTinySet=new Set();const ref=FEST_BLD.filter(x=>x.n==='9号館'||x.n==='6号館').map(x=>({lat:x.c[0],lng:x.c[1]}));
    FEST_BLD.forEach(x=>{if(x.n||(x.a||0)>=200)return;const q={lat:x.c[0],lng:x.c[1]};if(ref.some(r=>festGd(r,q)<140))festTinySet.add(x.id);});}
  return festTinySet.has(b.id);
}
// 押した建物（建物群ならまとめて）を一時的に濃く：3D表示中は0.15秒・それ以外は0.5秒（続けて押しても延長しない）
const FEST_EMPH_MS=500, FEST_EMPH_MS_3D=150;
let festEmph={key:'',end:0,cnt:0,ids:null,tm:null};
function festBldEmph(b){
  const key=festBldGroupKey(b)||b.id,now=Date.now();
  if(festEmph.key===key&&now<festEmph.end)return;   // 濃く表示している間に同じ建物を押しても延長しない
  const ms=festB3d?FEST_EMPH_MS_3D:FEST_EMPH_MS;
  festEmphClear();festEmph={key,end:now+ms,cnt:1,ids:new Set(festBldGroup(b).map(x=>x.id)),tm:null};
  festEmphApply();clearTimeout(festEmph.tm);festEmph.tm=setTimeout(festEmphClear,ms);
}
// 建物のダブルクリック（ダブルタップ）は無効：2回目は無視し、地図の拡大もしない
let festBldLast={key:'',t:0},festDblTm=null;
function festNoDblZoom(){
  if(!map||activeTab==='route')return;   // ルートのタブではダブルクリック＝地点の追加（従来どおり）
  map.setOptions({disableDoubleClickZoom:true});clearTimeout(festDblTm);
  festDblTm=setTimeout(()=>{if(map)map.setOptions({disableDoubleClickZoom:activeTab==='route'});},600);
}
function festEmphApply(){
  const ids=festEmph.ids;if(!ids)return;
  festB3dHi=ids;festB3dDirty=true;if(festB3d)festB3d.requestRedraw();
  ids.forEach(id=>{const pg=festBldPoly[id],b=FEST_BLD.find(x=>x.id===id);if(!pg||!b)return;const c=festMix(festBldShown(b),'#000000',.38);
    pg.setOptions({fillColor:c,fillOpacity:.9,strokeWeight:2.4,strokeColor:festMix(c,'#000000',.45)});});
}
function festEmphClear(){
  const ids=festEmph.ids;clearTimeout(festEmph.tm);
  if(ids)ids.forEach(id=>{const pg=festBldPoly[id];if(pg&&pg.__base)pg.setOptions(pg.__base);});
  const had=!!festB3dHi;festEmph={key:'',end:0,cnt:0,ids:null,tm:null};
  if(had){festB3dHi=null;festB3dDirty=true;if(festB3d)festB3d.requestRedraw();}
}
function festBldFlash(b){festBldEmph(b);}
function festBldClick(b,ll){   // 地図で建物を押したとき：濃くする＋詳細（表示中の同じ建物なら閉じる）
  const key=festBldGroupKey(b)||b.id,now=Date.now();
  if(festBldLast.key===key&&now-festBldLast.t<450){festBldLast.t=now;return;}   // ダブルクリック（ダブルタップ）の2回目は何もしない
  festBldLast={key,t:now};festNoDblZoom();
  const d=document.getElementById('festCard'),shown=!!(d&&d.classList.contains('show')),cur=festBldInfoCur&&festBldInfoCur.b;
  const same=shown&&cur&&(cur.id===b.id||(festBldGroupKey(b)&&festBldGroupKey(b)===festBldGroupKey(cur)));
  festBldEmph(b);
  if(same)festCardHide();else festBldInfo(b,ll);
}
function festBldGo(id){
  const b=FEST_BLD.find(x=>x.id===id);if(!b||!map)return;
  document.getElementById('festBldOverlay').classList.remove('open');
  if(festBase==='p3d')festSetBase(festMapId?'3d':'map');
  if(!festCampusOn)festDrawCampus(true);
  map.panTo({lat:b.c[0],lng:b.c[1]});   // アングル（ズーム・傾き・向き）は変えずに中心だけ合わせる
  festBldFlash(b);festBldInfo(b,{lat:b.c[0],lng:b.c[1]});
}
let festBldFilter='all';
function festBldList(){
  const box=document.getElementById('festBldList');if(!box)return;
  const f=festBldFilter;
  const L=FEST_BLD.filter(b=>f==='named'?!!b.n:(f==='todo'?(!b.n||b.q):true));
  const nN=FEST_BLD.filter(b=>b.n).length;
  const nE=FEST_BLD.filter(b=>b.n&&b.ns==='推').length;
  document.getElementById('festBldSum').textContent='全'+FEST_BLD.length+'棟（名称あり'+nN+(nE?'〔うち推定'+nE+'〕':'')+'・未確認'+(FEST_BLD.length-nN)+'）';
  box.innerHTML=L.map(b=>'<button class="fest-bl-row'+(b.n?'':' todo')+'" data-id="'+b.id+'"><span class="fest-bl-c'+(festBldCol.per[b.id]?' own':'')+'" style="background:'+festBldShown(b)+'"></span><span class="fest-bl-id">'+b.id+'</span>'
    +'<span class="fest-bl-n">'+escapeHtml(b.n||'名称未確認')+(b.q?' <em>'+(b.ns==='推'?'推定':'要確認')+'</em>':'')+(b.nl?' <small>別部分</small>':'')+(b.x?' <small>学外</small>':'')+(b.fp?' <small class="fest-bl-fp">本祭</small>':'')+(festBldGroup(b).length>1&&!b.nl?' <small>群'+festBldGroup(b).length+'</small>':'')+'</span>'
    +'<span class="fest-bl-m">'+(b.f?b.f+'F':'–')+'・'+(b.h?Math.round(b.h)+'m':'–')+'・'+(b.a?b.a.toLocaleString()+'m²':'–')+'</span></button>').join('')
    ||'<div class="ly-empty">該当する建物はありません</div>';
  box.querySelectorAll('.fest-bl-row').forEach(r=>r.onclick=()=>festBldGo(r.dataset.id));
}
function festBldOpen(){
  document.querySelectorAll('#festBldSeg button').forEach(x=>x.classList.toggle('on',x.dataset.f===festBldFilter));
  festBldColUi();festBldList();document.getElementById('festBldOverlay').classList.add('open');toggleToolMenu(false);
}
(function(){
  const c=document.getElementById('festBldClose'),o=document.getElementById('festBldOverlay');
  if(c)c.onclick=()=>o.classList.remove('open');
  if(o)o.addEventListener('click',e=>{if(e.target===o)o.classList.remove('open');});
  document.querySelectorAll('#festBldSeg button').forEach(x=>x.onclick=()=>{festBldFilter=x.dataset.f;
    document.querySelectorAll('#festBldSeg button').forEach(y=>y.classList.toggle('on',y===x));festBldList();});
})();
// --- 構内の動線（車両が通れる道・歩道）
// 構内の動線の要素（レイヤーで個別に表示/非表示）
const FEST_WAYL=[['vin','構内道路','#d4a017'],['vthru','主要道路','#d9480f'],['bus','路線バス','#1c7ed6'],
  ['bstop','バス停','#1c7ed6'],['vent','車両の出入口（候補）','#e8590c']];
let festWayL={};FEST_WAYL.forEach(x=>festWayL[x[0]]=true);
function festWayLLoad(){try{const j=JSON.parse(localStorage.getItem('tabi_fest_wayl')||'null');if(j)FEST_WAYL.forEach(x=>{if(typeof j[x[0]]==='boolean')festWayL[x[0]]=j[x[0]];});}catch(e){}}
function festWayLSave(){try{localStorage.setItem('tabi_fest_wayl',JSON.stringify(festWayL));}catch(e){}}
function festWayLToggle(k){festWayL[k]=!festWayL[k];festWayLSave();
  if(!FEST_WAYL.some(x=>festWayL[x[0]]))festDrawWays(false);else festDrawWays(true,true);}
function festDrawWays(on,keepSel){
  if(on&&!festWayOn&&(!keepSel||!FEST_WAYL.some(x=>festWayL[x[0]]))){FEST_WAYL.forEach(x=>festWayL[x[0]]=true);festWayLSave();}   // メニューからONにしたときは全要素を表示（起動時は前回の選択）
  festWayOn=!!on;
  festWayShapes.forEach(s=>s.setMap(null));festWayShapes=[];
  Object.keys(festVehObj).forEach(k=>{if(k[0]!=='P')delete festVehObj[k];});
  festB3dDirty=true;if(festB3d)festB3d.requestRedraw();
  if(!festWayOn){try{renderToolMenu();}catch(e){}updateMapOverlayInfo();try{renderLayerPanel();}catch(e){}return;}
  const P=a=>a.map(p=>({lat:p[0],lng:p[1]})),terr=festPinsActive(),L=festWayL;
  if(L.bus&&!terr)FEST_BUS.forEach(b=>festWayShapes.push(new google.maps.Polyline({path:P(b.p),strokeColor:'#1c7ed6',strokeOpacity:b.m?.5:.32,strokeWeight:b.m?11:8,map,clickable:false,zIndex:3})));   // 路線バス（青い帯を下に敷く）
  const arrow={icon:{path:google.maps.SymbolPath.FORWARD_CLOSED_ARROW,scale:2.3,strokeColor:'#ffffff',strokeWeight:1.1,fillColor:'#ffffff',fillOpacity:1},offset:'18px',repeat:'60px'};
  if(!terr)FEST_VEH.forEach(v=>{    // 車両動線：構内道路＝黄土色／主要道路＝濃いオレンジ（単色）。一方通行は白い矢印、トンネルは破線
    if(!L[{in:'vin',thru:'vthru',edge:'vthru'}[v.k]]||v.hid)return;
    const st=FEST_VEH_ST[v.k]||FEST_VEH_ST.in, path=P(v.p), icons=[];
    if(v.o)icons.push(arrow);
    const pl=new google.maps.Polyline({path,strokeColor:st.c,strokeOpacity:v.t?.5:.95,strokeWeight:st.w,map,clickable:true,zIndex:v.k==='edge'?4:5,icons:icons.length?icons:undefined});
    pl.addListener('click',e=>festVehInfo(v,e.latLng));festWayShapes.push(pl);festVehObj[v.id]=pl;
    if(v.t)festWayShapes.push(new google.maps.Polyline({path,strokeOpacity:0,map,clickable:false,zIndex:6,
      icons:[{icon:{path:'M 0,-1 0,1',strokeColor:'#343a40',strokeOpacity:.9,strokeWeight:2,scale:2},offset:'0',repeat:'10px'}]}));
  });
  if(L.vent)FEST_VENT.forEach(en=>{  // 車両の出入り地点（候補）：番号入りのひし形
    const m=festMk('en_'+en.id,en.c[0],en.c[1],'<div class="fp-en"><span>'+en.id+'</span></div>',en.id+' '+en.n,()=>festVehInfo(en,null),
      {clickable:true,zIndex:9,icon:{path:'M 0,-10 10,0 0,10 -10,0 z',fillColor:'#e8590c',fillOpacity:1,strokeColor:'#ffffff',strokeWeight:2,scale:1},
      label:{text:en.id,fontSize:'9px',fontWeight:'800',color:'#ffffff'}});
    festWayShapes.push(m);festVehObj[en.id]=m;
  });
  if(L.bstop)FEST_BSTOP.forEach((b,bi)=>{  // バス停
    festWayShapes.push(festMk('bs_'+bi,b.c[0],b.c[1],'<div class="fp-bs"></div>','バス停：'+b.n,()=>festVehInfo(Object.assign({bs:1},b),null),
      {clickable:true,zIndex:8,icon:{path:'M -6,-6 6,-6 6,6 -6,6 z',fillColor:'#1c7ed6',fillOpacity:1,strokeColor:'#ffffff',strokeWeight:2,scale:1}}));
    if(!terr){const lab=new google.maps.Marker({position:{lat:b.c[0]-0.00011,lng:b.c[1]},map:null,clickable:false,zIndex:8,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
      label:{text:b.n,fontSize:'9px',fontWeight:'700',color:'#1864ab',className:'fest-lbl'}});
    lab.__vlab=true;festWayShapes.push(lab);}
  });
  festLabelZoom();
  try{renderToolMenu();}catch(e){}
  updateMapOverlayInfo();
  try{renderLayerPanel();}catch(e){}
}
// --- 車両動線の詳細・一覧
const FEST_VEH_ST={in:{c:'#d4a017',w:6,lab:'構内道路'},thru:{c:'#d9480f',w:6,lab:'主要道路'},edge:{c:'#d9480f',w:4,lab:'主要道路'}};   // 構内を通る道路と周辺の道路は「主要道路」として同じ色（太さはそれぞれのまま）。構内道路は黄土色
let festVehObj={};
function festVehPos(o){if(o.c)return{lat:o.c[0],lng:o.c[1]};const p=o.p[Math.floor(o.p.length/2)];return{lat:p[0],lng:p[1]};}
function festVehInfo(o,ll){
  const rows=[],notes=[];let card;
  if(o.k){
    if(o.b)rows.push(['路線バス','向10 専明線（専修大学9号館行き）が通る']);
    rows.push(['出典','線形：OpenStreetMap（way '+o.osm+'）'+(o.w?'<br>幅員：PLATEAU（川崎市2022）':'')]);
    if(o.r)rows.push(['備考',escapeHtml(o.r)]);
    card={id:o.id,title:festRoadName(o.n),kind:FEST_VEH_ST[o.k].lab+(o.t?'・トンネル':''),dot:FEST_VEH_ST[o.k].c,
      stats:[[o.w?o.w:'—','幅員 m'],[o.L,'延長 m'],[o.o?'あり':'なし','一方通行']],rows};
  }else if(o.v){
    rows.push(['つながる道路',o.v.map(id=>{const v=FEST_VEH.find(x=>x.id===id);return escapeHtml(id+(v?' '+festRoadName(v.n):''));}).join('<br>')]);
    if(o.r)rows.push(['備考',escapeHtml(o.r)]);
    card={id:o.id,title:o.n,kind:'車両の出入り地点（候補）',dot:'#e8590c',rows};
  }else if(o.bs){
    rows.push(['系統',escapeHtml(o.r)]);
    card={title:o.n,kind:'バス停',dot:'#1c7ed6',rows};
  }else{
    if(o.fee)rows.push(['料金','有料']);rows.push(['出典',escapeHtml(o.src||'OpenStreetMap')]);if(o.r)rows.push(['備考',escapeHtml(o.r)]);
    card={id:o.id,title:o.n,kind:o.fee?'駐車場（有料）':(o.bk?'駐車場（バイク）':'駐車場'),dot:o.fee?'#fcc419':'#4dabf7',stats:[[o.a.toLocaleString(),'面積 m²']],rows};
  }
  if(!o.bs&&!(o.r&&/本祭期間/.test(o.r)))notes.push(['mute','本祭期間','未設定（通行可否・搬入・駐車の割り当ては今後設定）']);
  card.notes=notes;
  festCardShow(festCard(card));
}
function festAreaInfo(a){   // 区画（ごみ収集場所・出店区画など）の詳細。出店区画は色を変えられる
  festAreaCur=a.id;
  const rows=[['出典','航空写真（国土地理院）']];if(a.r)rows.push(['備考',escapeHtml(a.r)]);
  const extra=a.sh?'<div class="fest-bi-sec">区画の色</div>'+festSwatches(festBldCol.per[a.id]||'','festAreaSetColor',a.id):'';
  festCardShow(festCard({id:a.id,title:a.n,kind:a.sh?'出店区画（本祭期間）':(a.k==='garbage'?'ごみ収集場所':'区画'),dot:a.sh?festAreaColor(a):'#c9a26b',stats:[[a.a.toLocaleString(),'面積 m²']],rows,extra}));
}
function festFlash(o){   // 一時的に赤く強調（地図は動かさない）
  let sh;
  if(o.k)sh=new google.maps.Polyline({path:o.p.map(p=>({lat:p[0],lng:p[1]})),strokeColor:'#fa5252',strokeOpacity:.9,strokeWeight:11,map,clickable:false,zIndex:9});
  else if(o.p)sh=new google.maps.Polygon({paths:o.p.map(p=>({lat:p[0],lng:p[1]})),strokeColor:'#fa5252',strokeWeight:4,fillColor:'#fa5252',fillOpacity:.25,map,clickable:false,zIndex:9});
  else sh=new google.maps.Marker({position:festVehPos(o),map,clickable:false,zIndex:10,icon:{path:google.maps.SymbolPath.CIRCLE,scale:16,fillColor:'#fa5252',fillOpacity:.25,strokeColor:'#fa5252',strokeWeight:3}});
  setTimeout(()=>sh.setMap(null),3500);
}
function festVehGo(id){
  const o=FEST_VEH.find(x=>x.id===id)||FEST_VENT.find(x=>x.id===id)||FEST_PARK.find(x=>x.id===id)||FEST_BSTOP.find(x=>'S:'+x.n===id);
  if(!o||!map)return;
  if(festBase==='p3d')festSetBase(festMapId?'3d':'map');
  if(o.a){if(!festCampusOn)festDrawCampus(true);}else if(!festWayOn)festDrawWays(true);
  const pos=festVehPos(o);map.panTo(pos);   // アングル（ズーム・傾き・向き）は変えずに中心だけ合わせる
  festFlash(o);festVehInfo(o.c&&!o.v&&!o.a&&!o.id?Object.assign({bs:1},o):o,pos);
}
// --- 構内の施設（自販機・ATM・門など。名称はズーム18以上）
function festDrawFac(on){
  festFacOn=!!on;
  festFacShapes.forEach(s=>s.setMap(null));festFacShapes=[];
  if(!festFacOn){try{renderToolMenu();}catch(e){}updateMapOverlayInfo();return;}
  const light=(festBase==='sat'||festBase==='3d'||currentTheme==='dark')&&festBase!=='white';
  FEST_FAC.forEach(f=>{
    const col=(f.k==='gate')?'#e03131':(f.k==='toilets'?'#1c7ed6':'#0ca678');
    festFacShapes.push(zoomPin(new google.maps.Marker({position:{lat:f.c[0],lng:f.c[1]},map,clickable:false,zIndex:8,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:4.6,fillColor:col,fillOpacity:1,strokeColor:'#ffffff',strokeWeight:1.8},
      title:(FEST_FAC_JP[f.k]||f.k)+(f.n?('：'+f.n):'')})));
    const lab=new google.maps.Marker({position:{lat:f.c[0]+0.00018,lng:f.c[1]},map:null,clickable:false,zIndex:8,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:.1,fillOpacity:0,strokeOpacity:0},
      label:{text:(f.n||FEST_FAC_JP[f.k]||f.k),fontSize:'9px',fontWeight:'700',color:light?'#ffffff':'#1b4332'}});
    lab.__lab=true;festFacShapes.push(lab);
  });
  festLabelZoom();
  try{renderToolMenu();}catch(e){}
  updateMapOverlayInfo();
}
// --- 周辺の建物（表示中の範囲をOpenStreetMapから取得して薄く重ねる）
async function festOsmLoad(on){
  festOsmOn=!!on;
  if(!festOsmOn){if(festOsmData){festOsmData.setMap(null);festOsmData=null;}try{renderToolMenu();}catch(e){}updateMapOverlayInfo();return;}
  const bb=map&&map.getBounds();
  if(!bb){festOsmOn=false;return;}
  const sw=bb.getSouthWest(),ne=bb.getNorthEast();
  if((ne.lat()-sw.lat())>0.02||(ne.lng()-sw.lng())>0.03){
    festOsmOn=false;try{renderToolMenu();}catch(e){}
    showStatus('範囲が広すぎます。もう少し拡大してから「周辺の建物」をONにしてください',false);hideStatusLater();return;}
  try{renderToolMenu();}catch(e){}
  showStatus('周辺の建物を取得中…（OpenStreetMap）',true);
  const q='[out:json][timeout:25];way["building"]('+sw.lat().toFixed(5)+','+sw.lng().toFixed(5)+','+ne.lat().toFixed(5)+','+ne.lng().toFixed(5)+');out geom tags;';
  try{
    const res=await fetch('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q));
    const j=await res.json();
    const feats=(j.elements||[]).filter(e=>(e.geometry||[]).length>2).map(e=>({type:'Feature',properties:{},
      geometry:{type:'Polygon',coordinates:[e.geometry.map(p=>[p.lon,p.lat])]}}));
    if(festOsmData)festOsmData.setMap(null);
    festOsmData=new google.maps.Data({map});
    festOsmData.addGeoJson({type:'FeatureCollection',features:feats});
    const dark=(currentTheme==='dark'||festBase==='sat'||festBase==='3d')&&festBase!=='white';
    festOsmData.setStyle(()=>({fillColor:dark?'#adb5bd':'#868e96',fillOpacity:.2,strokeColor:dark?'#ced4da':'#495057',strokeWeight:.9,strokeOpacity:.75,clickable:false,zIndex:2}));
    statusEl.classList.remove('show');
    showStatus('周辺の建物 '+feats.length+'棟を表示しました（OpenStreetMap）',false);hideStatusLater();
  }catch(e){
    festOsmOn=false;if(festOsmData){festOsmData.setMap(null);festOsmData=null;}
    showStatus('建物データの取得に失敗しました（Overpassが混雑している可能性があります）',false);hideStatusLater();
  }
  try{renderToolMenu();}catch(e){}
  updateMapOverlayInfo();
}

const FEST_CAMPUS=[[35.609559,139.556],[35.609491,139.556043],[35.609443,139.556112],[35.60941,139.556219],[35.609194,139.556196],[35.609128,139.556174],[35.609013,139.55608],[35.60866,139.555719],[35.608521,139.555596],[35.608234,139.555462],[35.608062,139.555465],[35.607973,139.555431],[35.607715,139.555193],[35.607649,139.55511],[35.607649,139.555008],[35.607745,139.554747],[35.607906,139.55446],[35.608101,139.554424],[35.608331,139.554191],[35.608506,139.554125],[35.608707,139.554854],[35.608772,139.554937],[35.608993,139.554983],[35.609207,139.555051],[35.609402,139.554446],[35.609478,139.554465],[35.609508,139.55429],[35.609522,139.554109],[35.60973,139.553197],[35.609765,139.553145],[35.60982,139.553091],[35.609963,139.552979],[35.609993,139.553003],[35.610106,139.552992],[35.610126,139.552505],[35.610086,139.552124],[35.610018,139.552016],[35.609814,139.551502],[35.609673,139.551083],[35.609766,139.551017],[35.609976,139.551017],[35.610147,139.551066],[35.610295,139.551141],[35.610547,139.551326],[35.610688,139.551417],[35.610819,139.551483],[35.610954,139.551542],[35.611218,139.551587],[35.611525,139.551589],[35.611486,139.552909],[35.611639,139.553021],[35.611697,139.553201],[35.611799,139.553351],[35.611778,139.553403],[35.611852,139.553655],[35.61184,139.553787],[35.611792,139.553962],[35.612319,139.555248],[35.611968,139.555571],[35.611855,139.555795],[35.61153,139.556008],[35.610716,139.556104],[35.610629,139.556239],[35.610419,139.556148],[35.61016,139.556337],[35.610073,139.556181],[35.609896,139.556071],[35.609648,139.555982],[35.609559,139.556]];
// 構内の建物（下書き）：外形・高さ・階数・用途 = 国交省 PLATEAU 川崎市2022（CC BY 4.0）、名称 = 専修大学公式の配置図・施設一覧／OpenStreetMap。
// id=仮番号 n=名称(空=未確認) ns=名称の根拠(公=大学公式/O=OSM/推=配置図との位置照合による推定) h=実測高さm f=地上階数 u=用途 a=面積m2
// s=外形の出典(P=PLATEAU/O=OSM) q=要確認の理由 nl=名前ラベルを出さない別パーツ lz=3Dでは寄ったときだけ名前 r=備考 fp=本祭期間の用途 c=ラベル位置 p=外形
const FEST_BLD=[
 {"id":"B01","n":"1号館","ns":"公","h":19.2,"f":4,"u":"文教厚生","a":2514,"s":"P","r":"教室・CALL教室・研究室・会議室・研究所 ほか","ev":"A","c":[35.608053,139.555173],"p":[[35.608255,139.555234],[35.608264,139.555204],[35.608282,139.555215],[35.608298,139.555209],[35.608317,139.555145],[35.608308,139.555131],[35.608291,139.555125],[35.608279,139.55513],[35.608274,139.555147],[35.608194,139.555109],[35.608203,139.55508],[35.608026,139.554997],[35.608016,139.55503],[35.607995,139.55502],[35.608003,139.554996],[35.607962,139.554977],[35.608017,139.5548],[35.607984,139.554785],[35.608059,139.554544],[35.608033,139.554532],[35.608049,139.55448],[35.608047,139.554468],[35.60804,139.554458],[35.608031,139.554454],[35.608022,139.554456],[35.608012,139.554467],[35.608002,139.554497],[35.607949,139.554473],[35.607943,139.554491],[35.607926,139.554482],[35.60785,139.554727],[35.60781,139.554708],[35.607764,139.554857],[35.60775,139.554851],[35.607741,139.554852],[35.607733,139.55486],[35.607731,139.554882],[35.607738,139.554891],[35.607756,139.554899],[35.607683,139.555132],[35.60783,139.5552],[35.607819,139.555236],[35.608198,139.555413]]},
 {"id":"B02","n":"2号館","ns":"公","h":14.4,"f":null,"u":"不明","a":1813,"s":"P","r":"教室・アカデミーモール・LEARNING STUDIO・LEARNING THEATER・大学院事務課 ほか。正門の近く","ev":"A","c":[35.608713,139.555362],"p":[[35.608373,139.555152],[35.608326,139.555311],[35.609096,139.555649],[35.60913,139.555531],[35.609144,139.555536],[35.609171,139.555443],[35.608595,139.55519],[35.608589,139.55521],[35.608382,139.555119]]},
 {"id":"B03","n":"3号館","ns":"公","h":11.9,"f":null,"u":"不明","a":122,"s":"P","nl":1,"ev":"A","c":[35.609387,139.555799],"p":[[35.609427,139.555818],[35.609438,139.55578],[35.609274,139.555707],[35.609264,139.555738],[35.609367,139.555784],[35.609337,139.555884],[35.609329,139.555881],[35.609313,139.555934],[35.609348,139.555951],[35.609383,139.555835],[35.609403,139.555844],[35.609412,139.555812]]},
 {"id":"B04","n":"3号館","ns":"公","h":33.4,"f":null,"u":"不明","a":940,"s":"P","lz":1,"r":"教室・研究室・院生研究室・学友会室・ラウンジ ほか","ev":"A","c":[35.609096,139.555791],"p":[[35.609313,139.555934],[35.609329,139.555881],[35.609337,139.555884],[35.609363,139.555798],[35.609337,139.555786],[35.609338,139.55578],[35.608969,139.555613],[35.60895,139.555675],[35.608961,139.55568],[35.608945,139.555733],[35.608932,139.555727],[35.608906,139.555813],[35.608923,139.555821],[35.60892,139.555832],[35.609293,139.556001]]},
 {"id":"B05","n":"4号館","ns":"公","h":19.4,"f":5,"u":"文教厚生","a":2213,"s":"P","r":"教室・研究室・教務課・経理課・学生生活課・保健室・キャリア形成支援課 ほか","ev":"A","c":[35.609787,139.555819],"p":[[35.609427,139.555818],[35.609396,139.555921],[35.60952,139.555976],[35.609558,139.555848],[35.609659,139.555893],[35.609657,139.5559],[35.609854,139.555987],[35.609998,139.555498],[35.6098,139.55541],[35.609707,139.555725],[35.609378,139.555579],[35.609382,139.555566],[35.609278,139.55552],[35.609274,139.555534],[35.609201,139.555502],[35.609156,139.555655],[35.609438,139.55578]]},
 {"id":"B06","n":"5号館","ns":"公","h":12.9,"f":3,"u":"文教厚生","a":1913,"s":"P","r":"教室・ゼミ室・研究室・各種実験室","ev":"B","c":[35.609504,139.554769],"p":[[35.60973,139.554585],[35.609636,139.554546],[35.609652,139.554491],[35.609577,139.554459],[35.609572,139.554476],[35.609494,139.554443],[35.609483,139.554483],[35.60942,139.554456],[35.609277,139.554967],[35.609331,139.55499],[35.60932,139.55503],[35.609434,139.555078],[35.609454,139.55504],[35.609587,139.555096]]},
 {"id":"B07","lz":1,"n":"6号館","pc":[35.610489,139.555018],"ns":"O","h":14.7,"f":4,"u":"文教厚生","a":1497,"s":"P","r":"現在は活発には使われていないが、大学院の機能がある","fp":"駐車場としても利用","ev":"B","c":[35.610552,139.554812],"p":[[35.610608,139.555356],[35.610614,139.555358],[35.610647,139.555227],[35.610619,139.555217],[35.610654,139.555081],[35.610683,139.555083],[35.610738,139.554868],[35.610724,139.554862],[35.610737,139.554811],[35.610481,139.554714],[35.610468,139.554762],[35.610383,139.55473],[35.610241,139.555286],[35.610307,139.555311],[35.610319,139.555264],[35.610344,139.555273],[35.610395,139.555072],[35.610368,139.555062],[35.610429,139.554823],[35.610447,139.554829],[35.610444,139.554843],[35.61069,139.554936],[35.610673,139.555002],[35.610608,139.554977],[35.610515,139.555345],[35.610419,139.555308],[35.610426,139.555282],[35.6104,139.555272],[35.610396,139.55529],[35.610377,139.555283],[35.610338,139.555348],[35.610361,139.555357],[35.610345,139.555419],[35.610547,139.555496],[35.610585,139.555347]]},
 {"id":"B08","n":"7号館","ns":"公","h":20.6,"f":3,"u":"文教厚生","a":959,"s":"P","r":"教室・ゼミ室","ev":"B","c":[35.610648,139.554578],"p":[[35.610458,139.554521],[35.610433,139.554619],[35.610498,139.554643],[35.610489,139.554661],[35.610697,139.554741],[35.610704,139.554724],[35.610769,139.55475],[35.61083,139.55452],[35.610819,139.554516],[35.610823,139.554499],[35.610505,139.554374],[35.610501,139.55439],[35.610493,139.554386]]},
 {"id":"B09","n":"8号館","ns":"公","h":20.4,"f":4,"u":"文教厚生","a":1388,"s":"P","r":"教室・研究室・会議室・購買会","ev":"B","c":[35.61015,139.554206],"p":[[35.610388,139.554424],[35.610424,139.554438],[35.610478,139.55422],[35.609817,139.553974],[35.609763,139.554191],[35.60987,139.55423],[35.609881,139.554185],[35.610072,139.554256],[35.610063,139.554292],[35.610194,139.55434],[35.610202,139.554306],[35.610359,139.554365],[35.610348,139.554409]]},
 {"id":"B10","n":"10号館","ns":"公","h":31.8,"f":5,"u":"文教厚生","a":5022,"s":"P","r":"130年記念館。教室・ゼミ室・アカデミーモール・情報コアゾーン・学生ラウンジ・レストラン","fp":"実行委員の本拠地（本祭期間）","ev":"B","c":[35.611402,139.555173],"p":[[35.611853,139.555066],[35.611866,139.555064],[35.611854,139.554932],[35.611842,139.554933],[35.611842,139.554926],[35.611456,139.55498],[35.611454,139.554954],[35.611458,139.554954],[35.611393,139.554243],[35.611279,139.554259],[35.611276,139.554222],[35.611241,139.554227],[35.611234,139.554158],[35.611203,139.554163],[35.611206,139.554199],[35.611188,139.554202],[35.611186,139.554185],[35.61112,139.554194],[35.611199,139.555048],[35.610984,139.555078],[35.610985,139.555086],[35.610938,139.555092],[35.610947,139.555182],[35.610994,139.555176],[35.610995,139.555183],[35.611211,139.555153],[35.611244,139.555505],[35.611312,139.555496],[35.61131,139.555475],[35.611329,139.555472],[35.611333,139.555512],[35.611364,139.555507],[35.61136,139.555464],[35.611395,139.555459],[35.61139,139.555402],[35.611823,139.555342],[35.611801,139.555112],[35.611796,139.555113],[35.611793,139.555074]]},
 {"id":"B11","n":"守衛場","ns":"公","h":8.2,"f":4,"u":"文教厚生","a":99,"s":"P","c":[35.609003,139.555145],"p":[[35.608993,139.555232],[35.609022,139.555218],[35.609052,139.555113],[35.608981,139.555083],[35.608945,139.555212]]},
 {"id":"B12","n":"グリーントップ","ns":"公","h":20.4,"f":3,"u":"文教厚生","a":506,"s":"P","lz":1,"r":"学生相談室・教職員食堂","ev":"A","c":[35.60916,139.556091],"p":[[35.609385,139.556127],[35.609371,139.556121],[35.609376,139.556104],[35.609329,139.556082],[35.609333,139.556069],[35.609241,139.556028],[35.609238,139.556038],[35.609132,139.555991],[35.609122,139.556026],[35.609031,139.555985],[35.609025,139.556008],[35.609013,139.556002],[35.609,139.556045],[35.609054,139.55611],[35.609098,139.556146],[35.609147,139.556173],[35.609198,139.556191],[35.609277,139.556198],[35.609356,139.556183],[35.60937,139.556177]]},
 {"id":"B13","n":"図書館分館","ns":"公","h":4.4,"f":3,"u":"文教厚生","a":520,"s":"P","nl":1,"ev":"A","c":[35.608458,139.554218],"p":[[35.608529,139.5547],[35.608616,139.554669],[35.608488,139.554149],[35.608332,139.554205],[35.608338,139.554229],[35.608301,139.554243],[35.608313,139.554294],[35.608349,139.554281],[35.608354,139.554304],[35.608439,139.554273],[35.608487,139.554471],[35.60852,139.554459],[35.608541,139.554545],[35.608495,139.554562]]},
 {"id":"B14","n":"図書館分館","ns":"公","h":21.8,"f":4,"u":"文教厚生","a":1011,"s":"P","r":"図書館（分館）・研究所・入学課・エクステンションセンター事務課","ev":"A","c":[35.608406,139.55453],"p":[[35.608313,139.554294],[35.608259,139.554314],[35.608332,139.554618],[35.608291,139.554633],[35.608325,139.554774],[35.608428,139.554737],[35.608451,139.554834],[35.608552,139.554797],[35.608495,139.554562],[35.608541,139.554545],[35.60852,139.554459],[35.608487,139.554471],[35.608439,139.554273],[35.608354,139.554304],[35.608349,139.554281]]},
 {"id":"B15","n":"生田会館","ns":"公","h":13.7,"f":3,"u":"文教厚生","a":1102,"s":"P","r":"食堂・喫茶・学生自治会・体育会本部 ほか。実行委員の本拠地（本祭期間の本拠地は10号館）","ev":"B","c":[35.610468,139.55583],"p":[[35.610586,139.555759],[35.610267,139.555629],[35.610209,139.555844],[35.61067,139.556031],[35.610728,139.555816]]},
 {"id":"B16","n":"第1体育館","ns":"公","h":11.8,"f":1,"u":"文教厚生","a":2273,"s":"P","ev":"B","c":[35.609911,139.554954],"p":[[35.610037,139.555293],[35.610184,139.554791],[35.609785,139.554615],[35.609638,139.555118]]},
 {"id":"B17","n":"自治会館❶","ns":"公","h":9.8,"f":3,"u":"文教厚生","a":491,"s":"P","ev":"B","c":[35.610768,139.555499],"p":[[35.61092,139.555093],[35.61089,139.555081],[35.610897,139.555052],[35.610854,139.555036],[35.610847,139.555065],[35.610835,139.55506],[35.610706,139.555556],[35.610741,139.555569],[35.610738,139.555582],[35.610757,139.555589],[35.610762,139.55558],[35.610793,139.555592]]},
 {"id":"B18","n":"自治会館❷","ns":"公","h":15.4,"f":4,"u":"文教厚生","a":234,"s":"P","ev":"B","c":[35.610969,139.555577],"p":[[35.611027,139.555674],[35.611053,139.555516],[35.610911,139.55548],[35.610885,139.555638]]},
 {"id":"B19","n":"自治会館❸","ns":"公","h":16.6,"f":3,"u":"文教厚生","a":369,"s":"P","ev":"B","c":[35.611668,139.555732],"p":[[35.611804,139.555774],[35.611781,139.55563],[35.611599,139.555674],[35.6116,139.555682],[35.611532,139.555699],[35.611553,139.555834]]},
 {"id":"B20","n":"総合体育館","ns":"公","h":21.7,"f":3,"u":"文教厚生","a":5023,"s":"P","r":"温水プール・アリーナ・フェンシング場・柔道場・卓球場・トレーニング室・体育事務課","ev":"D","c":[35.610534,139.55265],"p":[[35.610776,139.553051],[35.610784,139.552883],[35.610849,139.552885],[35.610881,139.552328],[35.610793,139.552326],[35.610487,139.552305],[35.610488,139.552266],[35.610225,139.552248],[35.610221,139.552326],[35.610192,139.552358],[35.610143,139.552355],[35.610125,139.552748],[35.610159,139.55275],[35.610151,139.552934],[35.610383,139.55295],[35.610379,139.553042],[35.61045,139.553047],[35.610451,139.553029]]},
 {"id":"B21","n":"購買会（8号館）","ns":"O","g":"8号館","h":19.3,"f":4,"u":"文教厚生","a":300,"s":"P","lz":1,"r":"8号館の南端に接する部分。公式の施設一覧では購買会は8号館内","ev":"B","c":[35.609714,139.554035],"p":[[35.609657,139.553919],[35.609615,139.554095],[35.609772,139.554151],[35.609814,139.553975]]},
 {"id":"B22","n":"VIEW","ns":"公","h":20.7,"f":1,"u":"文教厚生","a":837,"s":"P","r":"学内での呼称はVIEW（公式名称は「生田食堂館」）","ev":"B","c":[35.610171,139.554509],"p":[[35.6103,139.554657],[35.610339,139.554462],[35.610265,139.554439],[35.610269,139.554422],[35.609979,139.554334],[35.609935,139.554555],[35.61024,139.554647],[35.610241,139.554639]]},
 {"id":"B23","n":"","h":null,"f":null,"u":"不明","a":5,"s":"P","c":[35.612167,139.555138],"p":[[35.612158,139.555155],[35.612184,139.555139],[35.612177,139.555122],[35.612151,139.555138]]},
 {"id":"B24","n":"10号館","ns":"推","h":10.0,"f":1,"u":"文教厚生","a":181,"s":"P","nl":1,"r":"10号館の北端に接する部分（航空写真より）","ev":"B","c":[35.61186,139.555194],"p":[[35.611816,139.555271],[35.611917,139.555257],[35.611903,139.55511],[35.611858,139.555116],[35.611853,139.555066],[35.611793,139.555074],[35.611796,139.555113],[35.611801,139.555112]]},
 {"id":"B25","n":"","h":5.2,"f":null,"u":"不明","a":5,"s":"P","c":[35.611508,139.555699],"p":[[35.611499,139.555714],[35.61152,139.55571],[35.611516,139.555684],[35.611495,139.555689]]},
 {"id":"B26","n":"","h":3.9,"f":1,"u":"文教厚生","a":12,"s":"P","c":[35.611508,139.55579],"p":[[35.611517,139.555819],[35.611518,139.555761],[35.611498,139.55576],[35.611497,139.555819]]},
 {"id":"B27","n":"","h":4.1,"f":1,"u":"文教厚生","a":79,"s":"P","c":[35.61132,139.554186],"p":[[35.611294,139.554257],[35.611357,139.554248],[35.611347,139.554126],[35.611283,139.554135]]},
 {"id":"B28","n":"第1体育寮・第2体育館","ns":"公","h":15.2,"f":3,"u":"文教厚生","a":1787,"s":"P","lz":1,"r":"配置図では1棟に「第1体育寮・第2体育館」と併記","ev":"D","c":[35.611258,139.552498],"p":[[35.611378,139.552778],[35.611363,139.552241],[35.611262,139.552245],[35.611261,139.552221],[35.611162,139.552225],[35.611163,139.552251],[35.611138,139.552252],[35.611154,139.552787],[35.611165,139.552787],[35.611174,139.553099],[35.611168,139.553099],[35.61117,139.553172],[35.611202,139.553171],[35.611201,139.553136],[35.611328,139.55313],[35.611318,139.55278]]},
 {"id":"B29","n":"","h":8.8,"f":1,"u":"文教厚生","a":34,"s":"P","c":[35.611055,139.554035],"p":[[35.611053,139.554126],[35.611071,139.554124],[35.611056,139.553944],[35.611038,139.553946]]},
 {"id":"B30","n":"","h":3.7,"f":1,"u":"文教厚生","a":17,"s":"P","c":[35.611044,139.552252],"p":[[35.611002,139.552263],[35.611087,139.55226],[35.611086,139.55224],[35.611002,139.552243]]},
 {"id":"B31","n":"","h":7.7,"f":1,"u":"文教厚生","a":170,"s":"P","r":"10号館の西側に沿う細長い構造物（通路・階段などの可能性）","c":[35.610926,139.55417],"p":[[35.610887,139.554193],[35.611399,139.554115],[35.611396,139.554083],[35.610883,139.55416]]},
 {"id":"B32","n":"","h":5.2,"f":1,"u":"文教厚生","a":12,"s":"P","c":[35.610915,139.554779],"p":[[35.610923,139.554797],[35.610929,139.55477],[35.610888,139.554755],[35.610881,139.554782]]},
 {"id":"B33","n":"体育寮別館1","ns":"E","h":11.1,"f":3,"u":"共同住宅（寮）","a":185,"s":"P","lz":1,"ev":"D","c":[35.610882,139.551618],"p":[[35.610942,139.551622],[35.610951,139.551581],[35.61094,139.551578],[35.610942,139.551567],[35.610849,139.551535],[35.610805,139.551731],[35.610876,139.551755],[35.610892,139.551682],[35.610916,139.551691],[35.610932,139.551618]]},
 {"id":"B34","n":"","h":6.9,"f":3,"u":"文教厚生","a":97,"s":"P","r":"第1体育寮別館1の東隣","c":[35.61085,139.551859],"p":[[35.610894,139.551916],[35.610894,139.551803],[35.610824,139.551802],[35.610824,139.551813],[35.610798,139.55184],[35.610798,139.551884],[35.610826,139.551904],[35.610826,139.551916]]},
 {"id":"B35","n":"","h":null,"f":1,"u":"文教厚生","a":18,"s":"P","c":[35.61084,139.554745],"p":[[35.610859,139.55477],[35.610872,139.554744],[35.610811,139.554716],[35.610803,139.554744]]},
 {"id":"B36","n":"","h":7.7,"f":1,"u":"文教厚生","a":21,"s":"P","c":[35.610798,139.555797],"p":[[35.610815,139.555827],[35.610825,139.555782],[35.610781,139.555767],[35.610771,139.555812]]},
 {"id":"B37","n":"","h":12.1,"f":1,"u":"文教厚生","a":67,"s":"P","c":[35.610772,139.555865],"p":[[35.610761,139.555926],[35.610764,139.555914],[35.610793,139.555924],[35.610813,139.555836],[35.610748,139.555813],[35.610724,139.555913]]},
 {"id":"B38","n":"","h":5.1,"f":null,"u":"不明","a":8,"s":"P","c":[35.610699,139.553388],"p":[[35.610687,139.553406],[35.610713,139.553402],[35.61071,139.553371],[35.610685,139.553375]]},
 {"id":"B39","n":"","h":null,"f":1,"u":"文教厚生","a":14,"s":"P","c":[35.610665,139.555418],"p":[[35.610672,139.555438],[35.610686,139.555376],[35.610665,139.555369],[35.61065,139.55543]]},
 {"id":"B40","n":"","h":4.8,"f":1,"u":"文教厚生","a":97,"s":"P","c":[35.610652,139.555752],"p":[[35.610586,139.555759],[35.610728,139.555816],[35.610745,139.555756],[35.610604,139.555697]]},
 {"id":"B41","n":"","h":10.9,"f":1,"u":"文教厚生","a":13,"s":"P","c":[35.610649,139.555486],"p":[[35.61065,139.555521],[35.610666,139.555457],[35.610648,139.55545],[35.610632,139.555514]]},
 {"id":"B42","n":"","h":22.4,"f":1,"u":"文教厚生","a":95,"s":"P","c":[35.610595,139.554263],"p":[[35.610545,139.554314],[35.610654,139.554297],[35.610645,139.554212],[35.610536,139.554229]]},
 {"id":"B43","n":"体育寮別館2","ns":"E","h":10.2,"f":3,"u":"共同住宅（寮）","a":325,"s":"P","lz":1,"ev":"D","c":[35.610583,139.551485],"p":[[35.6107,139.551605],[35.610723,139.551501],[35.610647,139.551475],[35.610658,139.551424],[35.610602,139.551407],[35.610609,139.551374],[35.61054,139.551353],[35.610539,139.55136],[35.610501,139.551535],[35.610499,139.551545],[35.610535,139.551557]]},
 {"id":"B44","n":"","h":13.6,"f":1,"u":"文教厚生","a":38,"s":"P","c":[35.610577,139.555426],"p":[[35.610547,139.555496],[35.61057,139.555505],[35.610608,139.555356],[35.610585,139.555347]]},
 {"id":"B45","n":"","h":3.6,"f":1,"u":"文教厚生","a":15,"s":"P","c":[35.610511,139.555311],"p":[[35.610492,139.555336],[35.610515,139.555345],[35.610529,139.555287],[35.610506,139.555278]]},
 {"id":"B46","n":"","h":null,"f":1,"u":"文教厚生","a":12,"s":"P","c":[35.610478,139.555295],"p":[[35.610484,139.555322],[35.610495,139.555275],[35.610471,139.555267],[35.61046,139.555314]]},
 {"id":"B47","n":"","h":null,"f":1,"u":"文教厚生","a":101,"s":"P","r":"6号館の中庭側の細長い部分","c":[35.610477,139.554876],"p":[[35.610681,139.554974],[35.61069,139.554936],[35.610444,139.554843],[35.610434,139.55488]]},
 {"id":"B48","n":"","h":9.6,"f":1,"u":"文教厚生","a":100,"s":"P","r":"食堂館と7号館の間をつなぐ部分","c":[35.610363,139.554492],"p":[[35.610458,139.554521],[35.610466,139.55449],[35.61038,139.554463],[35.610388,139.554424],[35.610358,139.554413],[35.61032,139.554612],[35.610355,139.554624],[35.610382,139.554497]]},
 {"id":"B49","lz":1,"n":"野外音楽堂","ns":"推","h":8.7,"f":1,"u":"文教厚生","a":87,"s":"P","q":"配置図との位置照合による推定（生田会館の東隣・半円形）","c":[35.610358,139.556123],"p":[[35.610313,139.5561],[35.610366,139.556209],[35.610373,139.556217],[35.610391,139.55622],[35.610403,139.556215],[35.610413,139.556204],[35.610417,139.556192],[35.610414,139.556176],[35.610373,139.556081],[35.610313,139.556074],[35.610309,139.556085]]},
 {"id":"B50","n":"","h":5.8,"f":null,"u":"不明","a":6,"s":"P","c":[35.61035,139.553295],"p":[[35.610359,139.553312],[35.610363,139.553284],[35.610341,139.553279],[35.610337,139.553306]]},
 {"id":"B51","n":"9号館","ns":"公","h":23.5,"f":3,"u":"文教厚生","a":6072,"s":"P","r":"120年記念館。図書館（本館）・入学センターインフォメーション・アトリウム・レストラン・情報科学センター・国際交流センター・管理課・学務課 ほか","ev":"B","c":[35.610273,139.553648],"p":[[35.610245,139.553975],[35.610496,139.554067],[35.610483,139.554084],[35.610478,139.554098],[35.610476,139.55413],[35.610487,139.554159],[35.610509,139.554177],[35.610534,139.554181],[35.610558,139.554169],[35.610674,139.554154],[35.610686,139.553953],[35.610683,139.553854],[35.610668,139.5537],[35.61065,139.553572],[35.610603,139.553402],[35.610505,139.553429],[35.610442,139.553405],[35.610447,139.553385],[35.610412,139.553374],[35.610426,139.553309],[35.610394,139.5533],[35.610384,139.55336],[35.60987,139.553197],[35.609826,139.553227],[35.609696,139.553771]]},
 {"id":"B52","n":"","h":17.2,"f":1,"u":"文教厚生","a":94,"s":"P","r":"8号館と9号館の間をつなぐ部分（渡り廊下などの可能性）","c":[35.610197,139.554036],"p":[[35.610209,139.55412],[35.610245,139.553975],[35.610186,139.553953],[35.61015,139.554098]]},
 {"id":"B53","n":"","h":9.1,"f":null,"u":"不明","a":7,"s":"P","c":[35.61005,139.553225],"p":[[35.610059,139.553242],[35.610064,139.553214],[35.610039,139.553208],[35.610034,139.553235]]},
 {"id":"B54","n":"","h":16.1,"f":1,"u":"文教厚生","a":147,"s":"P","r":"8号館と9号館の間をつなぐ部分（渡り廊下などの可能性）","c":[35.60992,139.553933],"p":[[35.609923,139.554013],[35.609958,139.553868],[35.609917,139.553853],[35.60989,139.553967],[35.609668,139.553884],[35.609657,139.553919]]},
 {"id":"B55","n":"","h":23.2,"f":null,"u":"不明","a":68,"s":"P","r":"1号館と2号館の間をつなぐ部分","c":[35.608341,139.555197],"p":[[35.608246,139.555262],[35.608331,139.555295],[35.608373,139.555152],[35.60834,139.555138],[35.608306,139.555256],[35.608255,139.555234]]},
 {"id":"B56","n":"","h":3.7,"f":null,"u":"不明","a":9,"s":"P","c":[35.60827,139.554281],"p":[[35.60827,139.554297],[35.608297,139.554265],[35.608284,139.554248],[35.608257,139.554281]]},
 {"id":"B57","n":"","h":null,"f":null,"u":"不明","a":8,"s":"P","c":[35.608205,139.554581],"p":[[35.608192,139.554597],[35.608223,139.554589],[35.608219,139.554566],[35.608188,139.554574]]},
 {"id":"B58","n":"11号館","ns":"公","h":9.1,"f":2,"u":"文教厚生","a":870,"s":"P","r":"研究室・心理教育相談室。構外の住宅地側にある","ev":"D","c":[35.609083,139.553576],"p":[[35.60909,139.553957],[35.609194,139.553439],[35.609035,139.553392],[35.608933,139.55391]]},
 {"id":"B59","n":"国際交流会館","ns":"公","h":15.3,"f":4,"u":"文教厚生","a":1677,"s":"P","lz":1,"r":"留学生と日本人学生が暮らす教育寮","ev":"C","c":[35.612596,139.55578],"p":[[35.61275,139.555957],[35.61277,139.555845],[35.612782,139.555848],[35.612822,139.555692],[35.612747,139.555663],[35.612731,139.55572],[35.612688,139.555708],[35.612698,139.555661],[35.612543,139.555615],[35.612535,139.555654],[35.612304,139.555586],[35.61229,139.555659],[35.61233,139.555671],[35.612322,139.555712],[35.612463,139.555754],[35.612342,139.55623],[35.612407,139.556256],[35.612412,139.556229],[35.612452,139.556245],[35.612448,139.556272],[35.612507,139.556291],[35.612559,139.556019],[35.612552,139.556016],[35.612573,139.555907]]},
 {"id":"B60","n":"弓道場","ns":"公","h":9.7,"f":1,"u":"文教厚生","a":412,"s":"P","c":[35.612386,139.554417],"p":[[35.61242,139.554651],[35.612457,139.554628],[35.612437,139.554576],[35.612458,139.554563],[35.612438,139.554513],[35.612489,139.554483],[35.612398,139.554257],[35.612319,139.554305],[35.612328,139.554328],[35.612284,139.554354],[35.612407,139.554658]]},
 {"id":"B61","lz":1,"n":"北グラウンド管理棟","ns":"推","h":5.6,"f":1,"u":"文教厚生","a":205,"s":"P","q":"配置図との位置照合による推定（弓道場に隣接）","r":"公式：弓道場・更衣室","ev":"C","c":[35.612237,139.554451],"p":[[35.612322,139.554485],[35.612325,139.554483],[35.612278,139.554359],[35.612273,139.554348],[35.612149,139.554418],[35.6122,139.554554]]},
 {"id":"B62","n":"","h":8.8,"f":1,"u":"文教厚生","a":131,"s":"P","r":"弓道場の東隣","c":[35.612365,139.554739],"p":[[35.612322,139.554485],[35.612403,139.554685],[35.612284,139.554756],[35.612305,139.554807],[35.612434,139.554729],[35.612422,139.554699],[35.612436,139.554691],[35.61242,139.554651],[35.612407,139.554658],[35.612284,139.554354],[35.612278,139.554359],[35.612325,139.554483]]},
 {"id":"B63","n":"セブン","ns":"O","h":9.5,"f":2,"u":"商業系複合（コンビニ）","a":150,"s":"P","r":"専修大学生田校舎店。営業時間は月〜土 8:00〜20:00・日祝休み（OSMの情報）。学内施設として表示","c":[35.609459,139.554316],"p":[[35.609501,139.554289],[35.609487,139.554285],[35.60949,139.554266],[35.609458,139.554258],[35.609454,139.554278],[35.609417,139.554268],[35.609389,139.55443],[35.609473,139.554452]]},
 {"id":"B64","n":"枡形天神社","ns":"U","h":13.7,"f":1,"u":"文教厚生（神社）","a":138,"s":"P","x":1,"r":"学外（枡形6丁目）。OSMの名称は「天神社」","fp":"物資搬送に使用","c":[35.614999,139.557943],"p":[[35.61506,139.557849],[35.615004,139.557825],[35.614983,139.557898],[35.614964,139.557889],[35.61494,139.557974],[35.614962,139.557983],[35.614957,139.558],[35.615001,139.558019],[35.615005,139.558002],[35.615028,139.558012],[35.61505,139.557935],[35.615038,139.55793]]},
 {"id":"B65","n":"セブン-イレブン 川崎枡形6丁目店","ns":"U","h":4.5,"f":1,"u":"商業（コンビニ）","a":228,"s":"P","x":1,"r":"学外。OSMの情報（店舗名）","fp":"来客誘導の目印","c":[35.615376,139.558859],"p":[[35.615417,139.558817],[35.615408,139.558815],[35.615413,139.558774],[35.615321,139.55876],[35.615298,139.558986],[35.615398,139.559002]]},
 {"id":"B66","n":"G倉庫","ns":"U","h":4.5,"f":1,"u":"文教厚生（倉庫）","a":91,"s":"P","x":1,"r":"専修大学生田キャンパスG倉庫（東三田2丁目8-2）。机・椅子・掃除用品・ステージ部品など数トン分を保管","fp":"本番期間に全て運び出す（搬出先は第一体育館前の駐車スペースなど）","c":[35.609944,139.552774],"p":[[35.609984,139.552833],[35.610001,139.552744],[35.609904,139.552715],[35.609887,139.552804]]},
 {"id":"B67","n":"9号館","nl":1,"g":"9号館","ns":"推","h":0.6,"hc":17.2,"hf":2.0,"pd":1,"zr":[35.6107,139.5538],"f":null,"u":"文教厚生","a":1959,"s":"P","r":"9号館の北側の低層部（北側の広場はこの屋上。ロータリー側は高さ約17mの壁）。航空写真と標高から推定／西側の構内道路（V01）にはみ出す部分を道路の縁で切った（2026-10）","c":[35.610566,139.553932],"p":[[35.610245,139.553975],[35.610234,139.554115],[35.610466,139.55415],[35.610494,139.554205],[35.610643,139.5542],[35.610669,139.554278],[35.610878,139.554264],[35.610777,139.553381],[35.610738,139.553371],[35.610515,139.553312],[35.610505,139.553429],[35.610603,139.553402],[35.61065,139.553572],[35.610668,139.5537],[35.610683,139.553854],[35.610686,139.553953],[35.610674,139.554154],[35.610558,139.554169],[35.610534,139.554181],[35.610509,139.554177],[35.610487,139.554159],[35.610476,139.55413],[35.610478,139.554098],[35.610483,139.554084],[35.610496,139.554067]]},
 {"id":"B68","n":"9号館","nl":1,"g":"9号館","ns":"推","h":5.8,"f":null,"u":"文教厚生","a":378,"s":"P","r":"9号館の西側の低層部（総合体育館側）。航空写真から推定／西側の構内道路（V01）にはみ出す部分を道路の縁で切った（2026-10）","c":[35.610341,139.553308],"p":[[35.61047,139.5533],[35.610515,139.553312],[35.610505,139.553429],[35.610442,139.553405],[35.610447,139.553385],[35.610412,139.553374],[35.610426,139.553309],[35.610394,139.5533],[35.610384,139.55336],[35.60987,139.553197],[35.609865,139.55317]]},
 {"id":"B69","n":"10号館","nl":1,"g":"10号館","ns":"推","h":0.3,"hc":6.7,"hf":3.0,"pd":1,"st":{"n":12,"a":[1,0],"b":[2,3]},"zr":[35.611249,139.554464],"f":null,"u":"文教厚生","a":588,"s":"P","r":"10号館の西端の大階段（エスカレーター併設）。10号館の1階から駐車場・ロータリー側へ約7m下る。3Dは1つの大きな階段にデフォルメ（航空写真と標高から推定）","c":[35.611216,139.554014],"p":[[35.611369,139.553901],[35.611383,139.554084],[35.61106,139.554125],[35.611052,139.553945]]}
];
// 車両動線（下書き）：道路の線形＝OpenStreetMap（航空写真で位置を確認）、幅員＝PLATEAU川崎市2022の道路面から計測。
// id=仮番号 n=名称 k=種別(in=構内道路/thru=構内を通る道路/edge=周辺の道路) w=幅員m o=一方通行(線の向き) t=トンネル b=路線バスが通る L=延長m r=備考 osm=OSMのway番号 p=線形
const festVehShown=v=>!v.hid;   // hid＝地図には描かない道路（西グラウンドまわりの構内道路・G倉庫への道以外の周辺の道路）。構内の経路の計算には使う
const FEST_VEH=[
 {"id":"V01","n":"構内道路（9号館前〜第1体育館前）","k":"in","L":407,"osm":960026466,"p":[[35.610903,139.55363],[35.610859,139.553367],[35.610433,139.553254],[35.609929,139.55313],[35.609855,139.553125],[35.609807,139.553173],[35.60977,139.553259],[35.609567,139.554133],[35.609567,139.554262],[35.60958,139.55438],[35.609628,139.554437],[35.60977,139.554541],[35.609947,139.554595],[35.610272,139.554735],[35.610073,139.55541]]},
 {"id":"V02","hid":1,"n":"構内道路（総合体育館南〜西グラウンド）","k":"in","L":147,"osm":570407055,"w":4.1,"p":[[35.610377,139.552162],[35.610407,139.551977],[35.610405,139.551808],[35.61025,139.551325],[35.610187,139.55125],[35.609962,139.551085],[35.609886,139.551034],[35.609848,139.550993],[35.609775,139.550877]]},
 {"id":"V03","n":"WINGトンネル","k":"in","L":109,"osm":319343628,"t":1,"b":1,"r":"路線バス（向10）が通る","p":[[35.61103,139.552104],[35.611087,139.553307]]},
 {"id":"V04","hid":1,"n":"総合体育館西側の道路","k":"in","L":109,"osm":960026475,"w":4.0,"p":[[35.609987,139.552159],[35.610163,139.552146],[35.61032,139.552146],[35.610377,139.552162],[35.610686,139.552194],[35.61097,139.552216]]},
 {"id":"V05","n":"9号館前ロータリー（バス転回・一方通行）","k":"in","L":81,"osm":255641004,"o":1,"b":1,"r":"路線バス（向10）の終点「専修大学9号館」で転回","p":[[35.611079,139.553558],[35.611119,139.553594],[35.611142,139.553637],[35.611148,139.553694],[35.611136,139.553741],[35.611108,139.553775],[35.611026,139.553794],[35.610937,139.553787],[35.610907,139.553753],[35.610898,139.553714],[35.610898,139.553685],[35.610897,139.553648],[35.610903,139.55363],[35.610913,139.5536],[35.61094,139.553579],[35.611003,139.553557],[35.611079,139.553558]]},
 {"id":"V06","n":"西口アプローチ（120年記念館前〜WINGトンネル）","k":"in","L":63,"osm":156132431,"w":8.0,"b":1,"r":"路線バス（向10）が通る","p":[[35.61102,139.551444],[35.610988,139.551561],[35.610951,139.551763],[35.610947,139.551814],[35.610959,139.551911],[35.610992,139.552014],[35.61103,139.552104]]},
 {"id":"V07","hid":1,"n":"体育寮別館への通路","k":"in","L":44,"osm":960026474,"w":4.5,"p":[[35.610686,139.552194],[35.610697,139.551797],[35.61071,139.551706]]},
 {"id":"V08","n":"WINGトンネル東口〜ロータリー","k":"in","L":23,"osm":319343627,"b":1,"r":"路線バス（向10）が通る","p":[[35.611087,139.553307],[35.611079,139.553558]]},
 {"id":"V09","n":"構内を南北に通る道路（正門前）","k":"thru","L":525,"osm":98892787,"w":6.5,"r":"OSMでは一般道（unclassified）。道路面がPLATEAUにあるため公道とみられる（要確認）","p":[[35.612325,139.555382],[35.612244,139.555403],[35.612147,139.555469],[35.61209,139.555516],[35.612057,139.555544],[35.611981,139.555689],[35.611932,139.555775],[35.611827,139.55588],[35.611639,139.55605],[35.611552,139.556074],[35.611454,139.556076],[35.611388,139.556057],[35.611372,139.556036],[35.611343,139.556001],[35.611252,139.555892],[35.611156,139.55583],[35.611052,139.555779],[35.61085,139.555727],[35.610484,139.55559],[35.610073,139.55541],[35.609502,139.555189],[35.609207,139.555051],[35.608993,139.554983],[35.608772,139.554937],[35.608707,139.554854],[35.608668,139.55471],[35.608646,139.554575],[35.608546,139.554174],[35.608529,139.554105],[35.608511,139.554047]]},
 {"id":"V10","hid":1,"n":"北側の道路（10号館北・国際交流会館方面）","k":"edge","L":199,"osm":960026536,"w":6.0,"p":[[35.611821,139.55337],[35.6118,139.553384],[35.611885,139.553632],[35.611877,139.55379],[35.611829,139.553957],[35.611954,139.554266],[35.612283,139.555078],[35.612316,139.555171],[35.612384,139.555364]]},
 {"id":"V11","hid":1,"n":"東側の道路（グリーントップ〜1号館）","k":"edge","L":191,"osm":98891372,"w":6.0,"p":[[35.609027,139.556191],[35.608905,139.55606],[35.608659,139.555807],[35.608513,139.555659],[35.608457,139.555614],[35.608219,139.555512],[35.608053,139.555513],[35.607993,139.555485],[35.60793,139.555448],[35.607659,139.555193],[35.607595,139.55512]]},
 {"id":"V12","hid":1,"n":"南側の道路（1号館〜図書館前）","k":"edge","L":133,"osm":98891373,"w":13.1,"p":[[35.607595,139.55512],[35.607595,139.554922],[35.607624,139.554848],[35.607673,139.554721],[35.607801,139.554485],[35.607886,139.554407],[35.60812,139.554349],[35.608189,139.554291],[35.608333,139.554128]]},
 {"id":"V13","n":"北東の道路（第3学生自治会館の分岐〜向ヶ丘遊園4号踏切〜府中街道）","k":"thru","ext":1,"L":761,"osm":960617461,"w":4.0,"r":"構内を通る道路の延長として強調（本祭の車両の通り道）。分岐から北東へ、セブン-イレブン川崎枡形6丁目店の近くの向ヶ丘遊園4号踏切を越えて府中街道の交差点まで（OpenStreetMap）","p":[[35.611388,139.556057],[35.611419,139.556109],[35.611477,139.556149],[35.611553,139.556155],[35.611599,139.55614],[35.61172,139.556065],[35.611843,139.556025],[35.611885,139.556035],[35.611984,139.556207],[35.612088,139.55635],[35.61214,139.556385],[35.61234,139.556467],[35.61257,139.556561],[35.612757,139.556639],[35.612816,139.55668],[35.612838,139.556695],[35.612942,139.556774],[35.6131,139.556885],[35.613182,139.556944],[35.613323,139.557098],[35.613469,139.557219],[35.613648,139.557367],[35.613737,139.557411],[35.613813,139.557444],[35.613923,139.55747],[35.614015,139.557513],[35.61406,139.557544],[35.614109,139.557605],[35.614219,139.557813],[35.614282,139.557918],[35.614316,139.557973],[35.614381,139.558082],[35.614416,139.558133],[35.614614,139.558279],[35.614736,139.558367],[35.614806,139.558406],[35.614845,139.558441],[35.614858,139.558452],[35.615137,139.558633],[35.615203,139.55867],[35.615317,139.558712],[35.61542,139.558716],[35.615464,139.558754],[35.61549,139.558787],[35.615516,139.558847],[35.615526,139.558912],[35.61553,139.559066],[35.615573,139.559068],[35.615618,139.559067],[35.615682,139.55906],[35.615817,139.559026],[35.615892,139.559018],[35.615973,139.559012],[35.616043,139.559036],[35.616116,139.559106],[35.616169,139.559157],[35.616179,139.559169],[35.616258,139.559219],[35.616275,139.559233],[35.616503,139.559342],[35.616579,139.559351],[35.616748,139.559344],[35.616888,139.559325],[35.616916,139.559325],[35.617058,139.559419],[35.617138,139.559472]]},
 {"id":"V14","n":"正門から西へ（5号館南側〜G倉庫）","k":"edge","L":257,"osm":454478092,"w":4.0,"r":"正門の門（OSM：access=destination）につながる。セブン-イレブンの先はG倉庫まで最短の道（国土地理院の道路中心線）","p":[[35.609207,139.555051],[35.609364,139.554493],[35.609379,139.554106],[35.609617,139.552909],[35.609796,139.552963],[35.60982,139.552953],[35.609836,139.552927],[35.609884,139.552685],[35.609962,139.552705]]},
 {"id":"V15","hid":1,"n":"9号館南の住宅地の道路","k":"edge","L":75,"osm":685098085,"w":4.0,"p":[[35.609831,139.552966],[35.609886,139.552682],[35.609987,139.552159]]},
 {"id":"V16","hid":1,"n":"専修大学前バス乗り場（図書館前）","k":"edge","L":33,"osm":255641005,"w":19.7,"p":[[35.608333,139.554128],[35.608428,139.55378]]},
 {"id":"V17","hid":1,"n":"第1体育寮北側の通路","k":"edge","L":31,"osm":960026469,"w":3.0,"p":[[35.611544,139.552375],[35.61169,139.552386],[35.611711,139.552405],[35.611821,139.552414]]},
 {"id":"V18","hid":1,"n":"1号館南の一方通行路","k":"edge","L":30,"osm":454470395,"o":1,"p":[[35.607815,139.555425],[35.607851,139.555551],[35.607849,139.555569],[35.607842,139.555582],[35.607828,139.555591],[35.607813,139.555592],[35.607736,139.555504]]},
 {"id":"V19","hid":1,"n":"1号館南の一方通行路","k":"edge","L":29,"osm":454470385,"o":1,"p":[[35.607736,139.555504],[35.607677,139.555362],[35.607622,139.555218]]},
 {"id":"V20","hid":1,"n":"1号館南の一方通行路","k":"edge","L":28,"osm":454470384,"o":1,"p":[[35.607622,139.555218],[35.607815,139.555425]]},
 {"id":"V21","hid":1,"n":"専修大学前バス乗り場（図書館前）","k":"edge","L":26,"osm":98892790,"w":17.4,"p":[[35.608428,139.55378],[35.608511,139.554047]]},
 {"id":"V22","hid":1,"n":"専修大学前バス乗り場（図書館前）","k":"edge","L":21,"osm":98892786,"w":23.0,"p":[[35.608511,139.554047],[35.608333,139.554128]]},
 {"id":"V23","hid":1,"n":"9号館南の住宅地の道路（枝）","k":"edge","L":20,"osm":685098086,"w":4.0,"p":[[35.609831,139.552966],[35.609853,139.553007],[35.609904,139.552969],[35.609937,139.552947],[35.609981,139.55294]]},
 {"id":"V24","n":"構内を通る道路の延長（1号館側・専修大学入口の交差点まで）","k":"thru","ext":1,"L":296,"r":"構内を通る道路の延長として強調。図書館前から専修大学入口の交差点（浄水場通り）まで（OpenStreetMap）","p":[[35.608511,139.554047],[35.608428,139.55378],[35.608413,139.553606],[35.608381,139.553469],[35.608328,139.553361],[35.608241,139.55324],[35.608063,139.55302],[35.608037,139.552986],[35.607737,139.552585],[35.607657,139.552474],[35.607578,139.552382],[35.607512,139.552337],[35.607368,139.552252],[35.607252,139.552179],[35.607066,139.552063],[35.607033,139.552026],[35.607008,139.551979],[35.606999,139.551922],[35.607004,139.551865],[35.607033,139.551819],[35.607065,139.55178],[35.607087,139.551759],[35.607166,139.551685]]},
 {"id":"V25","n":"構内を通る道路の延長（10号館側・向ヶ丘遊園6号踏切まで）","k":"thru","ext":1,"L":396,"r":"構内を通る道路の延長として強調。北の端から小田急線の向ヶ丘遊園6号踏切まで（OpenStreetMap）","p":[[35.612325,139.555382],[35.612384,139.555364],[35.612728,139.555336],[35.612902,139.555322],[35.613045,139.555312],[35.613472,139.555285],[35.613689,139.555271],[35.613795,139.555267],[35.613948,139.555255],[35.614066,139.555273],[35.614073,139.555274],[35.614346,139.555345],[35.614369,139.555349],[35.614399,139.555354],[35.614503,139.555387],[35.614533,139.5554],[35.61469,139.555495],[35.614878,139.555631],[35.615094,139.555829],[35.615212,139.555991],[35.615396,139.556257],[35.615463,139.556363],[35.615502,139.5564],[35.615531,139.556417],[35.615558,139.556432]]},
 {"id":"V26","n":"4号館と生田会館の間の道路（ごみ収集場所の手前まで）","k":"thru","L":102,"w":4.0,"r":"構内を南北に通る道路から東へ入り、4号館の裏（東側）を南へ。本祭期間のごみ収集場所の手前まで（国土地理院の道路中心線）","p":[[35.610073,139.55541],[35.609921,139.555971],[35.60989,139.556017],[35.609843,139.556021],[35.609699,139.555966],[35.609627,139.555965],[35.609561,139.555982],[35.60952,139.556012]]}
];
// 車両の出入り地点（候補）：車両道路とキャンパス外周の交点・構内道路の接続点。学園祭期間の通行可否は未設定
const FEST_VENT=[{"id":"E2","n":"総合体育館南西の出入口","c":[35.610089,139.552152],"v":["V04"]},{"id":"E3","n":"西口（120年記念館前・路線バスが入る）","c":[35.610992,139.551548],"v":["V06"]},{"id":"E5","n":"正門（守衛場前）","c":[35.6091,139.555017],"v":["V09","V14"],"r":"OSMに門（車両は目的地への出入りのみ＝access=destination）の登録あり"},{"id":"E7","n":"構内道路の東口（第1体育館前）","c":[35.610073,139.55541],"v":["V01","V09"]}];
// 駐車場（OSM）。fee:1＝有料（黄色で塗る）。6号館の駐車場利用は FEST_BLD の fp で表示
const FEST_PARK=[{"id":"P1","n":"10・9号館前の駐車場（9号館駐車場）","r":"OSM：access=destination（関係者用とみられる）。本祭期間は車椅子利用者・ベビーマーク掲示車両が利用可。10号館芝生へつながる坂道入口の車止めを開放（消防車の誘導経路と重なる）","a":3094,"c":[35.611282,139.553644],"p":[[35.611129,139.553398],[35.611124,139.553559],[35.611165,139.553588],[35.611187,139.553624],[35.611192,139.553676],[35.611188,139.553741],[35.61117,139.553766],[35.61118,139.553923],[35.611767,139.553844],[35.611721,139.553323]]},{"id":"P2","n":"第一体育館前の駐車スペース","r":"車十数台分（狭いので注意）。G倉庫からの搬出先として頻繁に使用。本祭期間は車止めを開放し車両通行可（第一体育館駐車場・第一体育館裏〜5号館の間も同様）","a":241,"c":[35.610137,139.555053],"p":[[35.610042,139.555295],[35.610189,139.554793],[35.610232,139.554812],[35.610085,139.555314]]},{"id":"P3","n":"ゴルフ場駐車場","fee":1,"r":"学生課の避難経路図の表記。東側の舗装部分（遊園側の向きでは左）とあわせて一つの駐車場として運用（航空写真で範囲を確認）","a":5663,"c":[35.60895,139.55272],"p":[[35.609143,139.55258],[35.608874,139.55394],[35.60883,139.554163],[35.608754,139.554537],[35.608666,139.554524],[35.608578,139.554163],[35.608578,139.55391],[35.608563,139.553849],[35.608817,139.55259],[35.608905,139.552582]]},{"id":"P4","n":"生田緑地西口駐車場","fee":1,"r":"有料・一般（川崎市）","a":1378,"c":[35.609195,139.556534],"p":[[35.609183,139.55627],[35.609318,139.556277],[35.609322,139.556909],[35.609251,139.557052],[35.609114,139.556921],[35.609112,139.556459],[35.609173,139.556458],[35.609172,139.556362],[35.609144,139.556334],[35.609163,139.556302]]},{"id":"P6","n":"教員用駐車スペース（守衛場の隣）","src":"航空写真（国土地理院）で範囲を確認","r":"守衛場の西隣（遊園側の向きでは右）の正方形の駐車スペース。普段は教員用、本祭期間は駐車場として利用（航空写真で範囲を確認）","a":558,"c":[35.609102,139.554979],"p":[[35.609259,139.554773],[35.609221,139.555033],[35.609065,139.554991],[35.608997,139.554966],[35.60902,139.554761]]},{"id":"P7","n":"第1体育館と5号館の間の駐車スペース","src":"航空写真（国土地理院）で範囲を確認","r":"第1体育館の南側（5号館との間）の細長い駐車スペース。第1体育館の北側（6号館との間）の駐車スペースと同様（航空写真で範囲を確認）","a":252,"c":[35.609679,139.554868],"p":[[35.609773,139.554643],[35.609629,139.555124],[35.609591,139.555097],[35.609725,139.554609]]},{"id":"P8","n":"一般の有料駐車場（第3学生自治会館の北東）","fee":1,"r":"構内を通る道路の北口から北東の道路に入ってすぐの、道路沿いの一般の有料駐車場（航空写真で範囲を確認）","a":552,"c":[35.612021,139.556525],"p":[[35.611999,139.556312],[35.612096,139.556395],[35.612111,139.556572],[35.612087,139.556699],[35.612015,139.556729],[35.611951,139.556699],[35.611951,139.556474],[35.611959,139.556322]]},{"id":"P9","n":"バイク置き場（第3学生自治会館の北側）","bk":1,"src":"航空写真（国土地理院）から推定","src":"航空写真（国土地理院）で範囲を確認","r":"第3学生自治会館の北側の壁沿い（遊園側の向きでは建物のすぐ手前）。二輪車用","a":25,"c":[35.611802,139.555679],"p":[[35.611782,139.555632],[35.611798,139.555731],[35.611822,139.555726],[35.611806,139.555627]]}];
// 構内の区画（芝生・テニスコートなど）。flat:1＝高低差3Dで地面を平らにする（実際に有意な高低差がない）。k で種類を識別（今後の色分け用）
const FEST_AREAS=[{"id":"A1","n":"10号館の芝生（10号館前広場）","k":"lawn","flat":1,"r":"10号館の北、テニスコートの南の芝生（航空写真で範囲を確認）。本祭期間は出店が立ち並ぶ区画","a":2099,"c":[35.61171,139.554749],"p":[[35.611771,139.554497],[35.612041,139.555176],[35.611855,139.554947],[35.61146,139.554966],[35.611451,139.554455],[35.611684,139.554451]],"sh":1},{"id":"A2","n":"テニスコート（10号館の北）","k":"tennis","flat":1,"r":"コート2面と周りの囲い（OpenStreetMap）","a":1222,"c":[35.611987,139.554793],"p":[[35.611922,139.554418],[35.612197,139.55508],[35.612055,139.555171],[35.611772,139.554504]]},{"id":"A3","n":"ごみ収集場所（本祭期間）","k":"garbage","r":"4号館の裏（東側）、グリーントップの北。ここに施設はなく、普段は車椅子用の駐車枠（2台分）。本祭期間はごみの収集場所になる（航空写真で確認）","a":50,"c":[35.60944,139.556016],"p":[[35.609474,139.555978],[35.609466,139.556057],[35.609405,139.556055],[35.609413,139.555974]]},{"id":"A4","n":"4号館の中庭","k":"yard","sh":1,"r":"4号館の西側の中庭（中央に丸い植え込み）。本祭期間は出店が立ち並ぶ区画（航空写真で範囲を確認）","a":656,"c":[35.609648,139.555544],"p":[[35.609572,139.555396],[35.6098,139.55541],[35.609707,139.555725],[35.609497,139.55564]]}];
// 路線バス：向10 専明線（向ヶ丘遊園駅→専修大学9号館＝構内まで入る／専修大学前）ほか周辺の系統（OSMの路線データ）。m=向10 9号館行きの経路
const FEST_BUS=[{"p":[[35.614608,139.552791],[35.614931,139.552853],[35.61536,139.552983],[35.615642,139.553047],[35.616118,139.55322]],"m":1},{"p":[[35.616105,139.553332],[35.616078,139.553575],[35.616066,139.553803],[35.616067,139.5541],[35.616087,139.554391],[35.616122,139.554685],[35.616169,139.554974]],"m":1},{"p":[[35.616105,139.553332],[35.615579,139.553142],[35.614912,139.552938],[35.614608,139.552791]],"m":1},{"p":[[35.616169,139.554974],[35.616209,139.555169],[35.616252,139.555346],[35.616344,139.55566]],"m":1},{"p":[[35.62037,139.562017],[35.620296,139.561908],[35.619856,139.561263],[35.619819,139.561209],[35.619768,139.561133],[35.619267,139.560389],[35.619249,139.560362],[35.619182,139.560262],[35.619093,139.560147],[35.619059,139.560097],[35.619019,139.560045],[35.618954,139.559962],[35.618889,139.559879],[35.61867,139.559605],[35.618474,139.559331],[35.618174,139.558883],[35.618113,139.558792],[35.618099,139.55877]],"m":1},{"p":[[35.618859,139.562419],[35.619027,139.562658],[35.619226,139.562942],[35.61927,139.563005]],"m":1},{"p":[[35.616344,139.55566],[35.616482,139.555931],[35.616596,139.556106]],"m":1},{"p":[[35.619878,139.561134],[35.619819,139.561209],[35.619794,139.56124],[35.619428,139.561702],[35.619101,139.562114],[35.619011,139.562226],[35.618899,139.562368],[35.618859,139.562419]],"m":1},{"p":[[35.61102,139.551444],[35.610988,139.551561],[35.610951,139.551763],[35.610947,139.551814],[35.610959,139.551911],[35.610992,139.552014],[35.61103,139.552104]],"m":1},{"p":[[35.61927,139.563005],[35.619224,139.563079],[35.618845,139.563686],[35.618596,139.564086],[35.618535,139.564184],[35.618501,139.56424],[35.618442,139.564334],[35.618361,139.564472],[35.618306,139.564576],[35.618262,139.564663]],"m":1},{"p":[[35.616118,139.55322],[35.616105,139.553332]],"m":1},{"p":[[35.616568,139.556456],[35.616419,139.555967],[35.616344,139.55566]],"m":1},{"p":[[35.616596,139.556106],[35.616739,139.556367],[35.616787,139.556447],[35.616864,139.556562],[35.61708,139.556888],[35.617237,139.557129],[35.617277,139.557183],[35.617402,139.557369],[35.617482,139.557488]],"m":1},{"p":[[35.617879,139.558071],[35.617971,139.558208],[35.618161,139.558488],[35.618173,139.558504]],"m":1},{"p":[[35.611079,139.553558],[35.611119,139.553594],[35.611142,139.553637],[35.611148,139.553694],[35.611136,139.553741],[35.611108,139.553775],[35.611026,139.553794],[35.610937,139.553787],[35.610907,139.553753],[35.610898,139.553714],[35.610898,139.553685],[35.610897,139.553648],[35.610903,139.55363],[35.610913,139.5536],[35.61094,139.553579],[35.611003,139.553557],[35.611079,139.553558]],"m":1},{"p":[[35.611087,139.553307],[35.611079,139.553558]],"m":1},{"p":[[35.61103,139.552104],[35.611087,139.553307]],"m":1},{"p":[[35.618099,139.55877],[35.618036,139.558677]],"m":1},{"p":[[35.618036,139.558677],[35.6179,139.558474],[35.617861,139.558417],[35.617772,139.558283]],"m":1},{"p":[[35.618173,139.558504],[35.618237,139.558598]],"m":1},{"p":[[35.618237,139.558598],[35.618254,139.558624],[35.618282,139.558665],[35.618327,139.558733],[35.618502,139.558993],[35.618741,139.55936],[35.618935,139.55968],[35.618998,139.559796],[35.619031,139.559854],[35.619099,139.559979],[35.619246,139.560213],[35.619299,139.560286],[35.61932,139.560316],[35.61952,139.560607]],"m":1},{"p":[[35.614608,139.552791],[35.613945,139.552597],[35.613706,139.552515],[35.613502,139.552436],[35.613201,139.552344],[35.613079,139.552293],[35.612947,139.552236],[35.612707,139.552083],[35.612247,139.551712],[35.612081,139.551562],[35.611948,139.551496],[35.611794,139.551457],[35.611526,139.551465],[35.61102,139.551444]],"m":1},{"p":[[35.617772,139.558283],[35.617654,139.558107],[35.617634,139.558076],[35.617519,139.557896],[35.617318,139.557603],[35.617287,139.557559],[35.617238,139.557486],[35.616741,139.556743],[35.616711,139.556697],[35.616631,139.556578],[35.616568,139.556456]],"m":1},{"p":[[35.618262,139.564663],[35.618238,139.564715],[35.618189,139.564844],[35.618163,139.564918]],"m":1},{"p":[[35.618163,139.564918],[35.618107,139.565076],[35.618092,139.5651],[35.618075,139.565113],[35.618033,139.565136],[35.617901,139.565208],[35.617882,139.565206],[35.617866,139.565198],[35.617855,139.565186],[35.617814,139.565083],[35.617803,139.565055]],"m":1},{"p":[[35.617688,139.564766],[35.617686,139.564744],[35.617694,139.564722],[35.617712,139.564699],[35.61777,139.564642],[35.6178,139.564613],[35.617841,139.564591],[35.617923,139.564548],[35.61798,139.564564],[35.618071,139.564577],[35.618091,139.564578]],"m":1},{"p":[[35.618091,139.564578],[35.618114,139.564613],[35.618113,139.564673],[35.618076,139.564764],[35.618025,139.564809],[35.618004,139.56489],[35.618006,139.56492],[35.618019,139.56496]],"m":1},{"p":[[35.617482,139.557488],[35.617551,139.557585],[35.61773,139.557843],[35.617767,139.557899],[35.617879,139.558071]],"m":1},{"p":[[35.617803,139.565055],[35.617688,139.564766]],"m":1},{"p":[[35.618019,139.56496],[35.618058,139.56497],[35.618095,139.564968],[35.618134,139.564949],[35.618163,139.564918]],"m":1},{"p":[[35.607166,139.551685],[35.607085,139.55153],[35.606912,139.551239],[35.606839,139.551146],[35.606772,139.55107],[35.606689,139.551004],[35.60658,139.550944],[35.606488,139.550909],[35.606397,139.550889],[35.605887,139.550815],[35.605572,139.550781],[35.60535,139.550793],[35.605175,139.550834],[35.604938,139.550929],[35.604534,139.551113],[35.604363,139.551191],[35.604228,139.551302],[35.604115,139.551432],[35.604013,139.551575],[35.60397,139.551645],[35.603759,139.552046],[35.60366,139.552201],[35.603543,139.552328],[35.603462,139.552405],[35.603361,139.55246],[35.603297,139.552496],[35.603198,139.552529],[35.603119,139.552555],[35.603025,139.552562],[35.602675,139.552558],[35.602322,139.552557],[35.602125,139.552558],[35.601938,139.552568],[35.601663,139.552587],[35.601554,139.552595]],"m":0},{"p":[[35.608511,139.554047],[35.608333,139.554128]],"m":0},{"p":[[35.608428,139.55378],[35.608511,139.554047]],"m":0},{"p":[[35.608428,139.55378],[35.608413,139.553606],[35.608381,139.553469],[35.608328,139.553361],[35.608241,139.55324],[35.608063,139.55302],[35.608037,139.552986],[35.607737,139.552585],[35.607657,139.552474],[35.607578,139.552382],[35.607512,139.552337],[35.607368,139.552252],[35.607252,139.552179],[35.607066,139.552063],[35.607033,139.552026],[35.607008,139.551979],[35.606999,139.551922],[35.607004,139.551865],[35.607033,139.551819],[35.607065,139.55178],[35.607087,139.551759],[35.607166,139.551685]],"m":0},{"p":[[35.608333,139.554128],[35.608428,139.55378]],"m":0},{"p":[[35.61102,139.551444],[35.610942,139.551416],[35.610824,139.551347],[35.610766,139.551304],[35.6106,139.551192],[35.610451,139.551079],[35.610323,139.550993],[35.610218,139.550936],[35.610117,139.550897],[35.610005,139.550868],[35.609919,139.550862],[35.609775,139.550877],[35.609622,139.550924],[35.609478,139.550996],[35.609406,139.55106],[35.609176,139.551238],[35.609001,139.55146],[35.60891,139.551622],[35.608815,139.551767],[35.60865,139.55194],[35.608567,139.552008],[35.608478,139.552063],[35.608308,139.552152],[35.608116,139.552189],[35.607904,139.552177],[35.60765,139.552107],[35.607523,139.55203],[35.607402,139.551934],[35.607259,139.551799],[35.607166,139.551685]],"m":0}];
// 避難場所（学生課の避難経路図）。建物ごとの割り当ては FEST_BLD の ev
const FEST_EVAC=[{"k":"A","n":"生田緑地","c":[35.60935,139.557]},{"k":"B","n":"10号館前広場","c":[35.611785,139.554456]},{"k":"C","n":"北グラウンド","c":[35.613205,139.553679]},{"k":"D","n":"西グラウンド","c":[35.6101,139.55173]}];
const FEST_BSTOP=[{"n":"専修大学9号館","c":[35.610913,139.5536],"r":"向10（構内の終点）"},{"n":"専修大学前","c":[35.60843,139.554133],"r":"向10"},{"n":"専修大学120年記念館前","c":[35.611203,139.551415],"r":"向10"},{"n":"専修大学入口・川崎ゴルフ場入口","c":[35.607565,139.551958],"r":"向11・向12"},{"n":"明大入口","c":[35.613861,139.552529],"r":"向10"},{"n":"向ヶ丘遊園駅","c":[35.617914,139.564486],"r":"各系統の起点"}];
const FEST_FAC=[{"k":"convenience","n":"セブン","c":[35.609369,139.554316]},{"k":"cafe","n":"スエヒロ","c":[35.609053,139.556042]},{"k":"gate","n":"","c":[35.609207,139.555051]},{"k":"atm","n":"","c":[35.60986,139.55454]},{"k":"bicycle_rental","n":"専修大学10号館前","c":[35.611695,139.55546]},{"k":"fast_food","n":"モスバーガー","c":[35.61124,139.554557]},{"k":"post_box","n":"","c":[35.609656,139.555146]},{"k":"telephone","n":"","c":[35.609678,139.55515]},{"k":"vending_machine","n":"","c":[35.610141,139.554978]},{"k":"vending_machine","n":"コカ・コーラ","c":[35.610146,139.554962]},{"k":"vending_machine","n":"コカ・コーラ","c":[35.610151,139.554949]},{"k":"vending_machine","n":"セブンティーンアイス","c":[35.610156,139.554932]},{"k":"atm","n":"","c":[35.610363,139.554543]},{"k":"waste_basket","n":"","c":[35.608557,139.555331]},{"k":"recycling","n":"","c":[35.608564,139.555335]},{"k":"recycling","n":"","c":[35.608569,139.555338]}];

