// ヘルプの図（help-img/*.webp と help-img/marks.json）を、公開中のアプリから撮り直す道具。
// 使い方: node tools/help-shots.mjs [出力先] [撮る図の名前,…]
// 空のプロファイルの Chrome を裏側で動かす（ふだんの Chrome の履歴・ログインには触れない）。位置情報は東京駅に固定。
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
if(process.env.REAL_GOOGLE_OK!=='1'){console.error('この道具は、本物のGoogleの地図・検索・経路を呼びます（利用料の対象。1回で数十回）。動かすときは REAL_GOOGLE_OK=1 を付けてください。画面の確認だけなら tools/offline-test.mjs を使います');process.exit(9);}
const OUT=path.resolve(process.argv[2]||'help-img'),ONLY=(process.argv[3]||'').split(',').filter(Boolean);
const APP='https://ysnagaeiku-byte.github.io/tabi-map/index-google.html';
const TERMS=(/const TERMS_VER='([\d-]+)'/.exec(fs.readFileSync(new URL('../index-google.html',import.meta.url),'utf8'))||[])[1];   // 利用規約は同意済みとして開く
const CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(OUT,{recursive:true});
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'tabi-shots-')),port=9400+Math.floor(Math.random()*400);
const cp=spawn(CH,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+prof,'--no-first-run','--hide-scrollbars','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling','--mute-audio','--lang=ja','--accept-lang=ja','--window-size=1200,780','about:blank'],{stdio:'ignore'});
const dog=setTimeout(()=>{console.error('全体の時間切れ');cp.kill('SIGKILL');process.exit(2);},+(process.env.LIMIT||75)*1000);dog.unref();
let ws,id=0;const wait=new Map();
const send=(method,params={},s)=>new Promise((ok,ng)=>{const n=++id;wait.set(n,{ok,ng});ws.send(JSON.stringify({id:n,method,params,...(s?{sessionId:s}:{})}));setTimeout(()=>{if(wait.has(n)){wait.delete(n);ng(new Error('時間切れ '+method));}},30000);});
async function connect(){for(let i=0;i<60;i++){try{const v=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();ws=new WebSocket(v.webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b;});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&wait.has(m.id)){const w=wait.get(m.id);wait.delete(m.id);m.error?w.ng(new Error(m.error.message)):w.ok(m.result);}};return;}catch(e){await sleep(250);}}throw new Error('Chrome に接続できません');}
async function page(sp){
  const {browserContextId}=await send('Target.createBrowserContext',{});   // 場面ごとに保存データを分ける
  const {targetId}=await send('Target.createTarget',{url:'about:blank',newWindow:true,browserContextId}),{sessionId:s}=await send('Target.attachToTarget',{targetId,flatten:true});
  await send('Page.enable',{},s);await send('Runtime.enable',{},s);
  await send('Emulation.setDeviceMetricsOverride',sp?{width:390,height:800,deviceScaleFactor:2,mobile:true}:{width:1180,height:760,deviceScaleFactor:2,mobile:false},s);
  if(sp){await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5},s);await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'},s);}
  await send('Browser.grantPermissions',{origin:'https://ysnagaeiku-byte.github.io',permissions:['geolocation'],browserContextId});
  await send('Emulation.setGeolocationOverride',{latitude:35.6812,longitude:139.7671,accuracy:15},s);
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.setItem('tabi_help_hint','1');localStorage.setItem('tabi_sp_notice','1');localStorage.setItem('tabi_terms','{"v":"${TERMS}"}');localStorage.setItem('tabi_theme','light');}catch(e){}`},s);
  await send('Page.navigate',{url:APP},s);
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
const want=n=>!ONLY.length||ONLY.includes(n);
export {page,shot,want,sleep};
const finish=async()=>{fs.writeFileSync(path.join(OUT,'marks.json'),JSON.stringify(marks));if(path.basename(OUT)==='help-img'){const h=path.join(OUT,'..','help.js'),t=fs.readFileSync(h,'utf8');fs.writeFileSync(h,t.replace(/\/\*MARKS\*\/.*?\/\*END\*\//s,()=>'/*MARKS*/'+JSON.stringify(marks)+'/*END*/'));}try{await send('Browser.close');}catch(e){}cp.kill();await sleep(500);fs.rmSync(prof,{recursive:true,force:true});};
try{await connect();const {run}=await import('./help-scenes.mjs');await run({page,shot,want,sleep});}catch(e){console.error('失敗:',e.message);process.exitCode=1;}finally{await finish();process.exit();}
