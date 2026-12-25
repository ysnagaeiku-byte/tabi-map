// Google を呼ばずに、アプリを裏側の Chrome で動かすテスト（利用料はかからない）。地図・検索は gmock.js、経路は下の模擬の応答で、ほかの通信もすべて止める。
// 使い方: SC=./シナリオ.mjs node tools/offline-test.mjs 出力先   （シナリオ＝ export async function run({page,png,shot,NET}) ）
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const OUT=path.resolve(process.argv[2]||'help-img'),ONLY=(process.argv[3]||'').split(',').filter(Boolean);
const ROOT=process.env.ROOT||path.join(path.dirname(new URL(import.meta.url).pathname),'..')+'/';
const APP='https://ysnagaeiku-byte.github.io/tabi-map/index-google.html';
const CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(OUT,{recursive:true});
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'tabi-shots-')),port=9400+Math.floor(Math.random()*400);
const cp=spawn(CH,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+prof,'--no-first-run','--hide-scrollbars','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling','--mute-audio','--lang=ja','--accept-lang=ja','--window-size=1200,780',...(process.env.NET?[]:['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']),'--disable-background-networking','--disable-component-update','about:blank'],{stdio:'ignore'});
const dog=setTimeout(()=>{console.error('全体の時間切れ');cp.kill('SIGKILL');process.exit(2);},+(process.env.LIMIT||75)*1000);dog.unref();
let ws,id=0;const wait=new Map();
const send=(method,params={},s)=>new Promise((ok,ng)=>{const n=++id;wait.set(n,{ok,ng});ws.send(JSON.stringify({id:n,method,params,...(s?{sessionId:s}:{})}));setTimeout(()=>{if(wait.has(n)){wait.delete(n);ng(new Error('時間切れ '+method));}},30000);});
const DBM={head:null,doc:{}};export const LOG=[];
// オフライン版：Google・中継・そのほか外の通信はすべて止める（地図・検索・経路は gmock.js と下の模擬の応答）。本物のキーは使わない
const keyLine='<script>window.__TABI_KEYS__={gmap:"OFFLINE-TEST"};</script>',GM=fs.readFileSync(new URL('./gmock.js',import.meta.url),'utf8');
export const NET={};const net=k=>{NET[k]=(NET[k]||0)+1;},ALLOW=(process.env.NET||'').split(',').filter(Boolean);
const encP=p=>{let s='',a=0,b=0;const f=v=>{v=v<0?~(v<<1):v<<1;let r='';while(v>=32){r+=String.fromCharCode((32|(v&31))+63);v>>=5;}return r+String.fromCharCode(v+63);};p.forEach(q=>{const x=Math.round(q[0]*1e5),y=Math.round(q[1]*1e5);s+=f(x-a)+f(y-b);a=x;b=y;});return s;};
const hav=(p,q)=>{const t=Math.PI/180,a=Math.sin((q[0]-p[0])*t/2)**2+Math.cos(p[0]*t)*Math.cos(q[0]*t)*Math.sin((q[1]-p[1])*t/2)**2;return 2*6378137*Math.asin(Math.sqrt(a));};
// 東京〜名古屋は東名に沿わせる（SA/PAの判定を確かめるため）。ほかはまっすぐ
const TOMEI=[[35.6812,139.7671],[35.6290,139.6480],[35.5260,139.5392],[35.4324,139.4005],[35.3450,139.2163],[35.3140,138.9627],[35.1561,138.6204],[35.0100,138.4200],[34.7722,138.1802],[34.7828,137.6137],[34.9500,137.1500],[35.1709,136.8815]];
function fakeRoute(b){const c=x=>[x.location.latLng.latitude,x.location.latLng.longitude],P=[c(b.origin),...(b.intermediates||[]).map(c),c(b.destination)],av=b.routeModifiers&&b.routeModifiers.avoidHighways;const all=[],legs=[];let D=0,T=0;
  for(let i=1;i<P.length;i++){let A=P[i-1],B=P[i],w=[A,B];if(!av&&hav(A,TOMEI[0])<6e4&&hav(B,TOMEI[11])<6e4)w=[A,...TOMEI.slice(1,11),B];else if(!av&&hav(B,TOMEI[0])<6e4&&hav(A,TOMEI[11])<6e4)w=[A,...TOMEI.slice(1,11).reverse(),B];
    const pts=[];for(let k=1;k<w.length;k++){const n=Math.max(2,Math.ceil(hav(w[k-1],w[k])/2000));for(let j=0;j<n;j++)pts.push([w[k-1][0]+(w[k][0]-w[k-1][0])*j/n,w[k-1][1]+(w[k][1]-w[k-1][1])*j/n]);}pts.push(B);
    let d=0;for(let k=1;k<pts.length;k++)d+=hav(pts[k-1],pts[k]);d=Math.round(d*1.05);const hw=!av&&d>4e4,t=Math.round(d/(hw?22:9));const cut=hw?[0,.05,.95,1]:[0,1],nm=hw?['国道1号 を進む','東名高速道路 に入る（有料区間）','出口 を進む 県道 に入る']:['国道1号 を進む'];
    const steps=nm.map((x,k)=>{const a=Math.floor(cut[k]*(pts.length-1)),e=Math.max(a+1,Math.floor(cut[k+1]*(pts.length-1)));return{navigationInstruction:{maneuver:'STRAIGHT',instructions:x},distanceMeters:Math.round(d*(cut[k+1]-cut[k])),staticDuration:Math.round(t*(cut[k+1]-cut[k]))+'s',polyline:{encodedPolyline:encP(pts.slice(a,e+1))}};});
    legs.push({distanceMeters:d,duration:Math.round(t*1.08)+'s',staticDuration:t+'s',steps});all.push(...(all.length?pts.slice(1):pts));D+=d;T+=t;}
  const r={duration:Math.round(T*1.08)+'s',staticDuration:T+'s',distanceMeters:D,polyline:{encodedPolyline:encP(all)},legs,travelAdvisory:{speedReadingIntervals:[{startPolylinePointIndex:0,endPolylinePointIndex:all.length-1,speed:'NORMAL'}]}};if(b.optimizeWaypointOrder)r.optimizedIntermediateWaypointIndex=(b.intermediates||[]).map((_,i)=>i);return {routes:[r]};}
const localHtml=fs.readFileSync(process.env.HTML||(ROOT+'index-google.html'),'utf8').replace(/<script>window\.__TABI_KEYS__=\{.*?\};<\/script>/,()=>keyLine.replace(/,gclient:.*?(?=\};)/,'').replace(/\};<\/script>$/,',gclient:"test-client",fbkey:"test-key"};</script>'));
async function mock(m){const {request:q,requestId}=m.params,u=new URL(q.url),s=m.sessionId,ful=(body,type='application/json',code=200)=>send('Fetch.fulfillRequest',{requestId,responseCode:code,responseHeaders:[{name:'Content-Type',value:type},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Access-Control-Allow-Methods',value:'*'},{name:'Access-Control-Allow-Headers',value:'*'}],body:Buffer.from(typeof body==='string'?body:JSON.stringify(body)).toString('base64')},s);
  if(q.method==='OPTIONS')return ful('');
  if(u.host==='accounts.google.com')return ful("window.google=window.google||{};google.accounts={id:{initialize(o){this.o=o},renderButton(e){e.innerHTML='<button type=button style=\"height:40px;border-radius:20px;border:1px solid #747775;background:#fff;color:#1f1f1f;padding:0 16px;font:500 14px Roboto,sans-serif\">Google でログイン</button>';e.firstChild.onclick=()=>this.o.callback({credential:'fake'})},disableAutoSelect(){}}};",'application/javascript');
  if(u.host.startsWith('identitytoolkit')){LOG.push(u.pathname);return ful(u.pathname.includes('delete')?{}:{localId:'U1',displayName:'テスト 太郎',email:'test@example.com',idToken:'T',refreshToken:'R',expiresIn:'3600'});}
  if(u.host.startsWith('securetoken'))return ful({id_token:'T',refresh_token:'R',expires_in:'3600',user_id:'U1'});
  if(u.host.endsWith('firebaseio.com')){if(!u.pathname.startsWith('/users/'))return ful({error:'not mocked'},undefined,500);if(DBM.deny||u.searchParams.get('auth')!=='T'||!u.pathname.startsWith('/users/U1'))return ful({error:'Permission denied'},undefined,401);
    const p=u.pathname.replace('/users/U1','').replace('/v1','').replace(/\.json$/,'');LOG.push(q.method+' '+p.slice(0,6));let b=q.postData;if(q.hasPostData&&b==null)b=(await send('Fetch.getRequestPostData',{requestId},s).catch(()=>({}))).postData;
    if(q.method==='DELETE'){if(!p){DBM.head=null;DBM.doc={};}else delete DBM.doc[p.slice(5)];return ful('null');}
    if(p==='/head'){if(q.method==='PUT'){const v=JSON.parse(b);if(v.r!==(DBM.head?DBM.head.r:0)+1)return ful({error:'Permission denied'},undefined,401);v.at=Date.now();DBM.head=v;return ful(v);}return ful(DBM.head);}
    const h=p.slice(5);if(q.method==='PUT'){DBM.doc[h]=JSON.parse(b);return ful('""');}return ful(DBM.doc[h]===undefined?null:JSON.stringify(DBM.doc[h]));}
  if(u.host==='maps.googleapis.com'&&u.pathname==='/maps/api/js'){net('mapsjs');return ful(GM+';setTimeout(()=>window.initGMap&&window.initGMap(),0);','application/javascript');}
  if(u.host==='routes.googleapis.com'){net(u.pathname.split(':').pop());let b=q.postData;if(q.hasPostData&&b==null)b=(await send('Fetch.getRequestPostData',{requestId},s).catch(()=>({}))).postData;b=JSON.parse(b||'{}');if(u.pathname.includes('Matrix')){const o=[];(b.origins||[]).forEach((_,i)=>(b.destinations||[]).forEach((_,j)=>o.push({originIndex:i,destinationIndex:j,duration:'3600s',distanceMeters:50000,condition:'ROUTE_EXISTS'})));return ful(o);}(globalThis.__ROUTES||(globalThis.__ROUTES=[])).push(b);return ful(fakeRoute(b));}
  if(u.host!=='ysnagaeiku-byte.github.io'){const h=globalThis.__HOOK&&await globalThis.__HOOK(u,q);if(h)return ful(h);if(ALLOW.some(a=>u.host.endsWith(a))){net('許可 '+u.host);return send('Fetch.continueRequest',{requestId},s);}net('止めた '+u.host);return send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'},s);}
  if(u.pathname.endsWith('/index-google.html'))return ful(localHtml,'text/html; charset=utf-8');
  const f=ROOT+u.pathname.split('/tabi-map/')[1];if(!fs.existsSync(f)||!fs.statSync(f).isFile())return ful('not found','text/plain',404);
  const T={js:'application/javascript',json:'application/json',css:'text/css',html:'text/html; charset=utf-8',svg:'image/svg+xml',png:'image/png',webp:'image/webp',webmanifest:'application/manifest+json'};let bd=fs.readFileSync(f);if(f.endsWith('/quake-live.js'))bd=Buffer.from(bd.toString('utf8').replace("if (/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname)) window","if (true) window"));
  return send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:T[f.split('.').pop()]||'application/octet-stream'}],body:bd.toString('base64')},s);}
async function connect(){for(let i=0;i<60;i++){try{const v=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();ws=new WebSocket(v.webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b;});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Fetch.requestPaused'){mock(m).catch(e=>console.error('mock',e.message));return;}if(m.method&&globalThis.__onEv)globalThis.__onEv(m);if(m.id&&wait.has(m.id)){const w=wait.get(m.id);wait.delete(m.id);m.error?w.ng(new Error(m.error.message)):w.ok(m.result);}};return;}catch(e){await sleep(250);}}throw new Error('Chrome に接続できません');}
async function page(sp){
  const {browserContextId}=await send('Target.createBrowserContext',{});   // 場面ごとに保存データを分ける
  const {targetId}=await send('Target.createTarget',{url:'about:blank',newWindow:true,browserContextId}),{sessionId:s}=await send('Target.attachToTarget',{targetId,flatten:true});
  await send('Page.enable',{},s);await send('Runtime.enable',{},s);
  await send('Emulation.setDeviceMetricsOverride',sp?{width:390,height:800,deviceScaleFactor:2,mobile:true}:{width:1180,height:760,deviceScaleFactor:2,mobile:false},s);
  if(sp){await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5},s);await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'},s);}
  await send('Browser.grantPermissions',{origin:'https://ysnagaeiku-byte.github.io',permissions:['geolocation'],browserContextId});
  await send('Emulation.setGeolocationOverride',{latitude:35.6812,longitude:139.7671,accuracy:15},s);
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.setItem('tabi_help_hint','1');localStorage.setItem('tabi_theme','light');${process.env.NOTERMS?'':`localStorage.setItem('tabi_terms','{"v":"2026-12-26c","t":"2026-12-25"}');`}}catch(e){}`},s);
  await send('Network.enable',{},s);await send('Network.setBypassServiceWorker',{bypass:true},s);await send('Fetch.enable',{patterns:[{urlPattern:'http*'}]},s);await send('Page.navigate',{url:APP},s);
  const ev=async js=>{const r=await send('Runtime.evaluate',{expression:'(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));const $=id=>document.getElementById(id);'+js+'})()',awaitPromise:true,returnByValue:true,userGesture:true},s);if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  for(let i=0;i<80;i++){await sleep(400);if(i===40)console.log('…地図待ち',await ev("return document.title+' '+document.readyState+' '+typeof map+' '+(document.body?document.body.innerText.slice(0,200):'')").catch(e=>e.message));try{if(await ev("return typeof map!=='undefined'&&!!map&&!!map.getBounds&&!!map.getBounds()"))break;}catch(e){}}
  await ev("window.confirm=()=>true;window.alert=()=>{};window.prompt=(m,d)=>d||'';window.open=()=>{const f=document.createElement('iframe');f.id='__sf';f.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:99999;border:0;background:#fff';document.body.appendChild(f);return f.contentWindow;};window.__quiet=()=>{const s=document.getElementById('status');s.classList.remove('show');};await w(1500);");
  return {s,ev,click:async(x,y)=>{for(const type of ['mouseMoved','mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',clickCount:type==='mouseMoved'?0:1},s);},reload:async()=>{await send('Page.reload',{},s);await sleep(1500);for(let i=0;i<60;i++){await sleep(400);try{if(await ev("return typeof map!=='undefined'&&!!map&&!!map.getBounds&&!!map.getBounds()"))break;}catch(e){}}await ev("window.__quiet=()=>$('status').classList.remove('show');window.confirm=()=>true;await w(1200)");},move:(latitude,longitude)=>send('Emulation.setGeolocationOverride',{latitude,longitude,accuracy:10},s),close:()=>send('Target.disposeBrowserContext',{browserContextId})};
}
const marks=fs.existsSync(path.join(OUT,'marks.json'))?JSON.parse(fs.readFileSync(path.join(OUT,'marks.json'),'utf8')):{};
// clip：[x,y,w,h] か、要素の選択子（まわりに pad）。m：枠と番号を付ける要素の選択子。「A + B」は両方を囲む枠、「選択子::文字」はその文字を含むもの、末尾の @t @r @b @l は番号を置く辺
async function shot(P,name,{clip,pad=0,m=[],w=900,frame}={}){
  const r=await P.ev(`if(${!frame})__quiet();const D=${frame?"$('__sf').contentDocument":'document'};const q=s=>{const hit=/^(.*?)::(.+)$/.exec(s);if(hit)return [...D.querySelectorAll(hit[1])].filter(e=>e.checkVisibility()&&e.innerText.replace(/\\s+/g,'').includes(hit[2]))[0];return [...D.querySelectorAll(s)].filter(e=>e.checkVisibility())[0]||D.querySelector(s);};
    let c=${JSON.stringify(clip||null)};if(typeof c==='string'){const b=q(c).getBoundingClientRect();c=[b.x-${pad},b.y-${pad},b.width+${2*pad},b.height+${2*pad}];}if(!c)c=[0,0,innerWidth,innerHeight];
    const x0=Math.max(0,c[0]),y0=Math.max(0,c[1]),x1=Math.min(innerWidth,c[0]+c[2]),y1=Math.min(innerHeight,c[1]+c[3]);c=[x0,y0,x1-x0,y1-y0];
    const pos=${JSON.stringify(m)}.map(k=>{const [a,side]=k.split('@'),bs=a.split(' + ').map(q).filter(Boolean).map(e=>e.getBoundingClientRect());if(!bs.length)return null;const l=Math.min(...bs.map(b=>b.left)),t=Math.min(...bs.map(b=>b.top)),r=Math.max(...bs.map(b=>b.right)),b=Math.max(...bs.map(b=>b.bottom));const p=(v,o,n)=>+((v-o)/n*100).toFixed(1);const X0=Math.max(l-3,c[0]+1),Y0=Math.max(t-3,c[1]+1),X1=Math.min(r+3,c[0]+c[2]-1),Y1=Math.min(b+3,c[1]+c[3]-1);return [p(X0,c[0],c[2]),p(Y0,c[1],c[3]),p(X1-X0,0,c[2]),p(Y1-Y0,0,c[3]),side||''];});return {c,pos};`);
  const {data}=await send('Page.captureScreenshot',{format:'png',clip:{x:r.c[0],y:r.c[1],width:r.c[2],height:r.c[3],scale:1}},P.s);
  const png=path.join(prof,name+'.png');fs.writeFileSync(png,Buffer.from(data,'base64'));
  const pw=Math.min(Math.round(r.c[2]*2),w);execFileSync('cwebp',['-quiet','-q','80','-resize',String(pw),'0',png,'-o',path.join(OUT,name+'.webp')]);
  marks[name]={w:pw,h:Math.round(pw*r.c[3]/r.c[2]),m:r.pos};
  console.log(name,pw+'x'+marks[name].h,Math.round(fs.statSync(path.join(OUT,name+'.webp')).size/1024)+'KB',r.pos.some(p=>!p)?'★番号の相手が見つからない: '+m.filter((_,i)=>!r.pos[i]).join(' / '):'');
}

const png=async(P,n,full)=>{const {data}=await send('Page.captureScreenshot',{format:'png'},P.s);fs.writeFileSync(OUT+'/'+n+'.png',Buffer.from(data,'base64'));};
const scen=await import(new URL(process.env.SC,'file://'+process.cwd()+'/').href);
try{await connect();await scen.run({page,png,send,LOG,DBM,shot,NET});}catch(e){console.error('失敗:',e.message);}finally{console.log('通信：',JSON.stringify(NET));fs.writeFileSync(path.join(OUT,'marks.json'),JSON.stringify(marks));try{await send('Browser.close');}catch(e){}cp.kill();await sleep(300);fs.rmSync(prof,{recursive:true,force:true});process.exit();}
