// ヘルプの図の場面（help-shots.mjs から呼ばれる）。環境変数 G=home,route のように場面の組を選べる
const DEP=`{const d=$('depTime');d.value='2026-12-26T09:00';d.dispatchEvent(new Event('input',{bubbles:true}));d.dispatchEvent(new Event('change',{bubbles:true}));}`;
const go=(pts,wait=4500)=>`selectTab('route');await w(500);points=${JSON.stringify(pts)};${DEP}renderPoints();computeRoute();for(let i=0;i<40&&lastDistanceKm==null;i++)await w(400);await w(${wait});`;
const TRIP=[{lat:35.6896,lng:139.7006,label:'新宿駅',stay:0},{lat:35.5199,lng:138.7520,label:'河口湖 大石公園',stay:60},{lat:35.2333,lng:139.1036,label:'箱根湯本駅',stay:0}];
const LONG=[{lat:35.6896,lng:139.7006,label:'新宿駅',stay:0},{lat:36.2387,lng:137.9690,label:'松本城',stay:0}];
const FIND=(q)=>`$('topSearch').focus();$('topSearch').value='${q}';$('topSearch').dispatchEvent(new Event('input'));await w(2500);`;
const BTN=(t)=>`{const b=[...document.querySelectorAll('.gm-style-iw button')].find(b=>b.textContent.includes('${t}'));b.click();}`;
const JP=(z,lat,lng)=>`map.setZoom(${z});map.setCenter({lat:${lat},lng:${lng}});`;
const SETM=['#sxLs@l','.sx-half::渡す@l','.sx-half::受け取る@r','#sxAb@l','#sxUse@l','#sxInst@l','#sxTerms@l','#sxReset@l'];   // 無料版の図 set-free は、#sxAb と #sxUse を除く
const groups={
 async home({page,shot}){const P=await page(false);
  await P.ev(JP(10,35.36,138.95)+`await w(3500);`);
  await shot(P,'home',{w:1500,m:['#topSearch','#aiBtn@b','.tab::カスタム + .tab::マップの編集@b','#lblSeg@b','#helpBtn + #setBtn@r','#baseBar@l','#liveClock@l','#imgBtn + #myLocFab@l']});
  await P.ev(FIND('河口湖'));
  await shot(P,'search',{clip:[0,0,664,288],w:1000,m:['#topSearch@b','#topResults .tr-item@l','#topResults .tr-star@r']});
  await P.ev(`document.querySelector('#topResults .tr-item').click();await w(3500);document.activeElement&&document.activeElement.blur();`);
  await shot(P,'popup',{clip:'.gm-style-iw-c',pad:26,m:['.route-act','.links button::ピンを残す@b','.links button::距離円@b','.links button::アイソクロン@b','.links button::保存@b']});
  await P.ev(`${BTN('距離円')}await w(1200);map.setZoom(10);await w(3000);`);
  await shot(P,'rings',{clip:[240,150,700,470]});
  await P.ev(FIND('箱根湯本駅')+`document.querySelector('#topResults .tr-item').click();await w(1500);`+FIND('松本城')+`document.querySelector('#topResults .tr-item').click();await w(1500);clearAllObjects();await w(500);${JP(10,35.36,138.95)}$('topSearch').blur();await w(300);$('topSearch').value='';$('topSearch').focus();$('topSearch').click();await w(2500);`);
  await shot(P,'hist',{clip:[0,0,664,299],w:1000,m:[]});
  await P.close();},
 async road({page,shot}){const P=await page(false);
  await P.ev(FIND('東名')+`document.querySelector('#topResults .tr-road').click();await w(5000);$('topSearch').blur();await w(500);`);
  await shot(P,'road',{w:1300,m:['#topSearch@b','.popup h3@r','.rd-pop button::地図に残す@b','.rd-pop button::色 + .rd-pop button::消@b']});
  await P.close();},
 async lbl({page,shot}){const P=await page(false);
  await P.ev(JP(12,35.36,139.05)+`await w(3500);`);await shot(P,'lbl-on',{clip:[330,0,850,500],w:800});
  await P.ev(`document.querySelectorAll('#lblSeg button').forEach(b=>b.click());await w(4000);`);await shot(P,'lbl-off',{clip:[330,0,850,500],w:800});
  await P.ev(`document.querySelector('#baseSeg [data-b="white"]').click();await w(4500);`);await shot(P,'lbl-white',{clip:[330,0,850,500],w:800});
  await P.close();},
 async alt({page,shot}){const P=await page(false);
  await P.ev(go([{lat:35.6896,lng:139.7006,label:'新宿駅',stay:0},{lat:35.2333,lng:139.1036,label:'箱根湯本駅',stay:0}]));
  await shot(P,'route-alt',{w:1300});
  await P.close();},
 async route({page,shot}){const P=await page(false);
  await P.ev(go(TRIP));
  await shot(P,'route-all',{w:1500,m:['#routeSheet','#map']});
  await shot(P,'route-pts',{clip:'#routeSheet',pad:6,w:840,m:['#geoInput + #ptList','#ptList button::経由@t','#locPtBtn + #reverse + #optBtn@r','#prefSeg@l','#depTime@l','.rs-card:has(#rGrand)@l','#saveRouteBtn@l','#schedBtn@r','#gmapsBtn@l']});
  await P.ev(`const sh=$('routeSheet'),hd=document.querySelector('.cd-header');sh.scrollTop+=hd.getBoundingClientRect().top-sh.getBoundingClientRect().top-14;await w(700);`);
  await shot(P,'route-itin',{clip:'#routeSheet',pad:6,w:840,m:['.cd-header@l','#restSec@l','#rwxSec','.seg-rail@l','.dep-in@r']});
  await P.ev(`$('saveRouteBtn').click();await w(1200);$('settleBtn').click();await w(700);for(let i=0;i<3;i++){document.querySelector('.stl-pm[data-d="1"]').click();await w(200);}await w(400);`);
  await shot(P,'settle',{clip:'#settlePanel',pad:10,w:680,m:['.stl-pm + .stl-pm[data-d="1"]@t','.stl-item input@l','#stlAdd@l']});
  await P.ev(`$('settleClose').click();$('layerBtn').click();await w(700);`);
  await shot(P,'layer',{clip:'#layerPanel',pad:10,w:680,m:['.ly-sw@l','.rt-color@t','.ly-del@t','#lySaveSetBtn@t','#layerList button::行程@b']});
  await P.ev(`$('layerClose').click();$('schedBtn').click();await w(3000);`);
  await shot(P,'sheet',{frame:true,clip:[60,0,1060,760],w:1200});
  await P.close();},
 async flight({page,shot}){const P=await page(false);   // 本物の運賃をさがす（検索1・カレンダー1・予約先1の計3回）
  const D=new Date(Date.now()+45*864e5);D.setDate(D.getDate()+(6-D.getDay()));const d=D.toISOString().slice(0,10),W=`for(let i=0;i<60&&(!flightSearch._s().R||flightSearch._s().R.busy);i++)await w(400);await w(900);`;
  await P.ev(`await flightSearch.ready();Object.assign(flightSearch._s().S,{trip:'ow',from:'HND',to:'CTS',date:'${d}',near:false,direct:false});selectTab('flight');await w(3000);`);
  await shot(P,'fl-in',{clip:'#flightPanel',pad:8,w:760,m:['#flightPanel .fl-seg@l','#flightPanel .fl-od@l','#flightPanel .fl-cd@l','#flightPanel .fl-ch.wrap [data-a=direct] + #flightPanel .fl-ch.wrap [data-a=near]@r','#flightPanel .fl-bt.go@l']});
  await P.ev(`document.querySelector('#flightPanel [data-a=go]').click();await w(500);${W}await w(2500);`);
  await shot(P,'fl-list',{w:1500,m:['#flightPanel .fl-od + #flightPanel .fl-cd@r','#flSort@l','#flFilt@l','#flightPanel .fl-rw@r','#flightPanel .fl-ft [data-a=add]@b','#flightPanel .fl-ft [data-a=open]@b']});
  await P.ev(`document.querySelector('#flightPanel [data-a=cal]').click();await w(6000);`);
  await shot(P,'fl-cal',{clip:'#flightPanel',pad:8,w:760});
  await P.ev(`document.querySelector('#flightPanel [data-a=cal]').click();await w(300);document.querySelector('#flightPanel [data-a=open]').click();for(let i=0;i<50&&document.querySelector('#flightPanel .fl-sk');i++)await w(400);await w(500);`);
  await shot(P,'fl-det',{clip:'#flightPanel',pad:8,w:760});
  await P.close();},
 async transit({page,shot}){const P=await page(false);   // 本物のバスをさがす（1回）。列車はデータの規約で画面の写しを載せられないので使わない
  const D=new Date(Date.now()+14*864e5);D.setDate(D.getDate()+(6-D.getDay()));const d=D.toISOString().slice(0,10);
  await P.ev(`selectTab('transit');await w(1500);const s=transitSearch._s().S;Object.assign(s,{kind:'bus',by:'dep',date:'${d}',time:'09:00',from:{n:'那覇空港',lat:26.2065,lng:127.6465,s:'沖縄県'},to:{n:'沖縄美ら海水族館',lat:26.6943,lng:127.8780,s:'沖縄県'}});transitSearch.tone();document.querySelector('#transitPanel [data-a=by][data-v=dep]').click();await w(1500);`);
  await shot(P,'tr-in',{clip:'#transitPanel',pad:8,w:760,m:['#transitPanel .tr-seg.k@l','#transitPanel .tr-od@l','#transitPanel [data-a=by] + #transitPanel [data-a=by][data-v=arr]@l','#transitPanel [data-a=off][data-v=route] + #transitPanel [data-a=off][data-v=night] + #transitPanel [data-a=off][data-v=airport]@r','#transitPanel .tr-bt.go@l']});
  await P.ev(`document.querySelector('#transitPanel [data-a=search]').click();for(let i=0;i<60;i++){await w(400);const r=transitSearch._s().R;if(r&&!r.busy)break;}await w(3500);`);
  await shot(P,'tr-list',{w:1500,m:['#transitPanel .tr-seg.s@r','#transitPanel .tr-rw@r','#transitPanel .tr-ft [data-a=detail]@r']});
  await P.ev(`document.querySelector('#transitPanel [data-a=detail]').click();await w(1200);`);
  await shot(P,'tr-det',{clip:'#transitPanel',pad:8,w:760});
  await P.close();},
 async rest({page,shot}){const P=await page(false);
  await P.ev(go(LONG,6000)+`document.querySelector('.cd-header').click();await w(500);document.querySelector('.cd-header').scrollIntoView({block:'start'});await w(600);`);
  await shot(P,'cost',{clip:'#routeSheet',pad:6,w:840});
  await P.ev(`document.querySelector('.cd-header').click();const r=$('restSec');r.classList.contains('fold')&&r.querySelector('[role=button],.rs-h,h4,h3,b').click();await w(600);r.scrollIntoView({block:'start'});await w(600);`);
  await shot(P,'rest',{clip:'#routeSheet',pad:6,w:840,m:['#restSec@t','.sch-row.rst@l','.rest-lodge@r']});
  await P.close();},
 async flink({page,shot}){const P=await page(false);   // 便と車のルートをつないだところ（例の便。運賃の検索はしない）
  await P.ev(`await flightSearch.ready();const d=new Date(Date.now()+45*864e5);d.setDate(d.getDate()+(6-d.getDay()));const e=new Date(+d+2*864e5),D=x=>x.toISOString().slice(0,10),s=(n,f,t,a,b,m)=>({m,s:[{c:'NH',cn:null,n,f,t,d:a,a:b,m}]});
   flightSearch._add({p:54800,out:s('461','HND','OKA',D(d)+'T10:30',D(d)+'T13:20',170),in:s('478','OKA','HND',D(e)+'T18:00',D(e)+'T20:15',135)});selectTab('route');
   points=[{lat:35.6896,lng:139.7006,label:'新宿駅',stay:0},{lat:35.55275,lng:139.78847,label:'羽田空港',stay:0},{lat:26.6943,lng:127.8780,label:'美ら海水族館',stay:120},{lat:26.3166,lng:127.7576,label:'北谷のホテル',stay:0,role:'lodge'},{lat:35.6896,lng:139.7006,label:'新宿駅',stay:0}];renderPoints();computeRoute();for(let i=0;i<50&&lastLegs.length<7;i++)await w(300);await w(2500);`);
  await shot(P,'fl-link',{clip:'#routeSheet',pad:8,w:760,m:['.pt-buf@l','.pt-fly@l','#ptList .pt-row:nth-of-type(4)@l','#ptList .pt-row:nth-of-type(9)@l']});},
 async custom({page,shot}){const P=await page(false);
  await P.ev(JP(8,36.2,138.6)+`selectTab('custom');await w(1500);`);
  await shot(P,'custom',{clip:'#customPanel',pad:8,w:900,m:['#cSearch + #cSearchBtn','.chk::温泉街 + .chk::空港 + .chk::アウトレット@l','.chk::温泉・銭湯 + .chk::ガソリン@l','.chk::高速道路 + .chk::航路@l','#cIsoBtn@l']});
  await P.ev(`$('cSki').closest('.chk').click();$('cOnsenGo').closest('.chk').click();await w(2500);selectTab('custom');${JP(8,36.4,138.4)}await w(4000);`);
  await shot(P,'onsen',{clip:[150,120,860,560]});
  await P.ev(`clearAllObjects();selectTab('custom');await w(400);const c=t=>[...document.querySelectorAll('#customPanel .chk')].find(x=>x.innerText.includes(t)).click();c('高速道路');await w(3500);selectTab('custom');await w(2500);`);
  await shot(P,'hwy',{clip:[150,120,860,560]});
  await P.close();},
 async iso({page,shot}){const P=await page(false);
  await P.ev(FIND('河口湖駅')+`document.querySelector('#topResults .tr-item').click();await w(3000);selectTab('custom');await w(500);$('cIsoBtn').click();await w(1500);`);
  await shot(P,'iso-panel',{clip:'#isoPanel',pad:8,w:760});
  await P.ev(`selectTab(activeTab);await w(300);`);
  await P.ev(FIND('河口湖駅')+`document.querySelector('#topResults .tr-item').click();await w(2500);${BTN('アイソクロン')}for(let i=0;i<60&&!isoShapes.length;i++)await w(400);await w(2500);document.querySelector('.gm-style-iw button[aria-label]')&&0;map.setZoom(map.getZoom()+1);await w(3500);`);
  await P.ev(`const b=$('isoClearFab');if(b)b.style.visibility='hidden';`);
  await shot(P,'iso',{clip:[150,120,860,600]});
  await P.close();},
 async tour({page,shot}){const P=await page(false);
  await P.ev(JP(9,36.2,138)+`selectTab('tour');for(let i=0;i<30&&!$('tgPref');i++)await w(400);await w(600);const p=$('tgPref');p.value=[...p.options].find(o=>o.textContent.includes('新潟')).value;p.dispatchEvent(new Event('change',{bubbles:true}));await w(3500);`);
  console.log('観光特集の写真',await P.ev(`return document.querySelectorAll('#tourPanel img').length`),'枚（0 の県を選ぶ）');
  await shot(P,'tour',{w:1100,clip:[0,0,860,640],m:['#tgPref@l','.tg-cats@l','#tgMin@r']});
  await P.close();},
 async edit({page,shot}){const P=await page(false);
  await P.ev(JP(13,35.515,138.76)+`selectTab('edit');await w(2500);const tap=async q=>{const b=[...document.querySelectorAll('#editPanel '+q)].find(b=>b.checkVisibility());if(b)b.click();await w(450);return !!b;};window.__tap=tap;
   for(const q of ['[data-a="note"]','[data-a="text"]']){await tap(q);await tap('[data-a="edit"]');await tap('[data-a="unsel"]');}
   for(const k of ['star','arrow','camp','circle']){await tap('[data-a="shape"]');await tap('[data-sh="'+k+'"]');await tap('[data-a="unsel"]');}await w(800);`);
  console.log('置いたもの',await P.ev(`const a=JSON.parse(localStorage.getItem('tabi_edit_items')||'[]'),by=k=>a.find(i=>i.t===k||i.sh===k);const set=(k,o)=>{const i=by(k);if(i)Object.assign(i,o);};
   set('note',{lat:35.534,lng:138.806,text:'10時に集合！\\n富士山がよく見える',w:190,h:96,fs:17});set('text',{lat:35.4955,lng:138.80,text:'おひるはここで',fs:26,b:true,col:'#c92a2a',w:230});
   set('star',{lat:35.5205,lng:138.749,w:46,h:46});set('arrow',{lat:35.5065,lng:138.776,r:35,w:90});set('camp',{lat:35.4945,lng:138.713,w:54,h:54});set('circle',{lat:35.498,lng:138.765,w:80,h:52});
   localStorage.setItem('tabi_edit_items',JSON.stringify(a));window.__stop=1;return a.map(i=>i.t+(i.sh?':'+i.sh:'')).join(',');`));
  await P.reload();
  await P.ev(JP(13,35.515,138.76)+`selectTab('edit');await w(3000);window.__tap=async q=>{const b=[...document.querySelectorAll('#editPanel '+q)].find(b=>b.checkVisibility());if(b)b.click();await w(450);return !!b;};`);
  await shot(P,'edit',{w:1100,m:['[data-a="text"] + [data-a="note"]@b','[data-a="shape"]@b','[data-a="photo"]@b','[data-a="draw"]@b','[data-a="undo"] + [data-a="redo"]@b']});
  await P.ev(`await __tap('[data-a="unsel"]');await __tap('[data-a="shape"]');`);
  await shot(P,'shapes',{clip:'#editPanel',pad:8,w:900});
  await P.ev(`await __tap('[data-a="shape"]');await __tap('[data-a="draw"]');await __tap('[data-pen="marker"]');`);
  await shot(P,'pen',{clip:'#editPanel',pad:8,w:900});
  await P.ev(`await __tap('[data-pen="marker"]');await __tap('[data-a="draw"]');selectTab('edit');$('imgBtn').click();await w(6500);`);
  await shot(P,'imgout',{clip:'#ixOverlay .modal',pad:14,w:900,m:['#ixPv@l','[data-m="view"] + [data-m="base"]@l','#ixDpi@r','[data-fmt="png"] + [data-fmt="pdf"]@l','#ixGo@l']});
  await P.close();},
 async base({page,shot}){const P=await page(false);
  await P.ev(JP(13,35.505,138.77)+`await w(1500);`);
  for(const k of ['map','white','sat']){await P.ev(`document.querySelector('#baseSeg [data-b="${k}"]').click();await w(3800);`);await shot(P,'base-'+k,{clip:[330,230,480,300],w:520});}
  await P.ev(`document.querySelector('#baseSeg [data-b="map"]').click();$('themeBtn').click();await w(4500);`);
  await shot(P,'dark',{w:1000});
  await P.close();},
 async tools({page,shot}){const P=await page(false);
  await P.ev(JP(8,36.6,138.6)+`$('toolBtn').click();await w(900);`);
  await shot(P,'tools',{clip:'#toolMenu',pad:8,w:700});
  await P.ev(`$('tmSnow').click();await w(5500);toggleToolMenu(false);await w(400);`);
  await shot(P,'snow',{clip:[150,120,860,560]});
  await P.ev(`$('tmSnow').click();await w(300);$('tmLP').click();await w(4500);toggleToolMenu(false);await w(300);`);
  await shot(P,'light',{clip:[0,200,860,560]});
  await P.ev(`$('tmLP').click();await w(300);${JP(8,36.2,138.9)}$('tmRain').click();await w(5000);toggleToolMenu(false);await w(400);`);
  await shot(P,'rain',{clip:[150,120,860,560]});
  await P.close();},
 async tools2({page,shot}){const P=await page(false);
  await P.ev(JP(12,35.67,139.74)+`$('tmTraffic').click();await w(4500);toggleToolMenu(false);await w(300);`);
  await shot(P,'traffic',{clip:[150,120,860,560]});
  await P.ev(`$('tmTraffic').click();await w(300);$('tmSapa').click();await w(2500);toggleToolMenu(false);await w(500);`);
  await shot(P,'sapa',{clip:'#sapaOverlay .modal,.overlay.open .modal',pad:14,w:760});
  await P.ev(`$('sapaClose').click();$('setBtn').click();await w(900);`);
  await P.ev(`{const m=document.querySelector('.overlay.open .modal');m.style.maxHeight='none';m.style.zoom='.9';}await w(400);`);await shot(P,'set',{clip:'.overlay.open .modal',pad:14,w:760,m:SETM});
  await P.ev(`$('setClose').click();await w(400);${JP(9,35.6,138.6)}await w(2500);`);await P.ev(`if(!wxOn)toggleWeatherMode();for(let i=0;i<20&&!wxOn;i++)await w(300);await w(3500);`);await P.click(600,330);await P.ev(`for(let i=0;i<20&&!$('wxOverlay').classList.contains('open');i++)await w(400);await w(3500);`);
  await shot(P,'weather',{clip:'#wxOverlay .modal',pad:14,w:760});
  await P.close();},
 async ai({page,shot}){const P=await page(false);
  await P.ev(`$('aiBtn').click();await w(2500);const c=(q)=>{const b=document.querySelector(q);b&&b.click();};c('[data-ct="easy"]');await w(200);c('[data-cg="車"]');await w(400);$('aiLog').scrollTop=0;await w(300);`);
  await shot(P,'ai-form',{clip:'#aiLog',pad:60,w:760,m:['.ai-cp-opt.on@l','[data-cg="車"] + [data-cg="フェリー"] + [data-cg="夜行バス"]@l']});
  await P.ev(`const c=(q)=>{const b=document.querySelector(q);b&&b.click();};c('[data-cl="温泉"]');await w(200);c('[data-cl="景勝地"]');await w(300);`);
  await P.ev(`$('aiCpGo').click();await w(700);const t=$('aiText');t.value='箱根で日帰り旅行を組んで。新宿駅から車で、9時ごろ出発します。';t.dispatchEvent(new Event('input',{bubbles:true}));$('aiSend').click();await w(1500);`);
  for(let i=0;i<14;i++){if(await P.ev(`for(let i=0;i<12;i++){if(!$('aiBusy')&&!$('aiSend').disabled)return true;await w(400);}return false;`))break;}
  await P.ev(`const st=document.createElement('style');st.textContent='.ai-cards{display:none!important}';document.head.append(st);await w(3000);`);
  await shot(P,'ai-res',{w:1300});
  await P.close();},
 async sp({page,shot}){const P=await page(true);
  await P.ev(`const n=$('spNotice');if(n)n.querySelector('.set-save').click();`+JP(9,35.36,138.95)+`await w(3500);`);
  await shot(P,'sp-home',{w:660,m:['#topSearch@b','#menuBtn@b','.tab::カスタム + .tab::ルート@l','#toolFab@t','#settleBtn@t','#myLocFab@t','#layerBtn@t','#trackFab@t']});
  await P.ev(`$('menuBtn').click();await w(700);`);
  await shot(P,'sp-menu',{w:660,clip:[0,0,390,420]});
  await P.ev(`$('menuBtn').click();await w(300);selectTab('custom');await w(900);`);await shot(P,'sp-custom',{w:660});await P.ev(`selectTab('custom');await w(300);`);
  await P.ev(JP(11,35.36,138.95)+`await w(3000);$('toolFab').click();await w(600);`);await shot(P,'sp-tool',{w:660});
  await P.ev(`$('tmClean').click();await w(3200);`);await shot(P,'sp-clean',{w:660});
  await P.ev(`mapClean(false);await w(300);`+go(TRIP));
  await P.ev(`const rs=$('routeSheet');if(rs.classList.contains('collapsed'))toggleRouteSheet();await w(1500);`);
  await shot(P,'sp-route',{w:660});
  await P.ev(`clearAllObjects();await w(600);selectTab(activeTab);await w(400);$('trackFab').click();await w(2500);`);
  for(let i=1;i<=7;i++){await P.move(35.6812-i*.0011,139.7671-i*.0004);await P.ev(`const t0=performance.now();while(performance.now()-t0<1100){const t=(performance.now()-t0)/1000,v=.18,a={x:.7+v*Math.sin(t*31),y:v*Math.sin(t*47),z:.9+v*Math.sin(t*23)};dispatchEvent(new DeviceMotionEvent('devicemotion',{acceleration:a,accelerationIncludingGravity:{x:a.x,y:a.y+9.81,z:a.z},interval:16}));await new Promise(r=>setTimeout(r,16));}`);}
  await shot(P,'taxi',{w:660,m:['#txmStart@t','#txmPay@t','#txmTblBtn@t']});
  await P.ev(`$('txmPay').click();await w(1500);`);
  await shot(P,'receipt',{w:660});
  await P.close();},
};
export async function run(c){const sel=(process.env.G||'').split(',').filter(Boolean),q=Object.keys(groups).filter(k=>!sel.length||sel.includes(k));
  await Promise.all(Array.from({length:4},async()=>{for(;;){const k=q.shift();if(!k)return;const t=Date.now();try{await groups[k](c);}catch(e){console.error(k,'失敗:',e.message);}console.log('['+k+'] '+Math.round((Date.now()-t)/1000)+'秒');}}));}
