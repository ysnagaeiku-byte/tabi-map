/* ===== アカウント連携（Googleログインで、端末どうしの保存内容を自動でそろえる） =====
   準備中：設定値（Google のクライアントID と Firebase のウェブ用キー）が入るまで、画面には何も出ない。
   考え方と、使い始めるまでの手順は docs/google-login-plan.md。

   ・ログイン＝Google の公式ボタン（Google Identity Services）→ 受け取った ID トークンを Firebase Authentication に渡す（REST。SDK は使わない）
   ・保存先＝いまの「端末間で共有」と同じ Realtime Database の /users/<自分のID>/v1（招待した本人だけが読み書きできる。docs/database.rules.json）
   ・中身は「内容のハッシュ」を名前にして置き、最後に目次（head）を1つ書き換える。目次は番号が1つ進むときだけ書ける（同時に書いても上書きし合わない）
   ・前回そろえたときの控え（base）と、この端末・クラウドの3つを見くらべて合わせる。消したものは消え、両方で変えたものは失わない
   ・送るもの：保存ピン・ピン集合・お気に入り・検索履歴・保存したレイヤー（写真も）・いまの地図の控え
     送らないもの：APIキー・アクセスキー・管理者の印・現在地・この端末だけの表示設定・本祭支援ツールと鉄道マップの中身 */
(function(root){
'use strict';
class Retry extends Error{}
const QUOTA=50*1024*1024,HIST=30,TRASH=3600000;   // 1人あたりの上限（無料枠は全体で1GB）

/* ---------- 合わせ方（画面に関係しない部分。tools/account-sync.test.mjs で確かめる） ---------- */
const canon=o=>Array.isArray(o)?'['+o.map(v=>canon(v===undefined?null:v)).join(',')+']':o&&typeof o==='object'?'{'+Object.keys(o).filter(k=>o[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(o[k])).join(',')+'}':JSON.stringify(o===undefined?null:o);
async function hash(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('');}
const ll=o=>(+o.lat).toFixed(5)+','+(+o.lng).toFixed(5);
const KEY={pins:ll,groups:o=>String(o.name),favs:o=>o.name+'|'+ll(o),hist:o=>String(o.name)};   // 同じものとみなす目印（ピンは場所）
const same=(k,a,b)=>canon(k==='pins'?Object.assign({},a,{id:0}):a)===canon(k==='pins'?Object.assign({},b,{id:0}):b);   // ピンの id は端末ごとの番号なので見ない
const bag=(k,a)=>(a||[]).map(o=>canon(k==='pins'?Object.assign({},o,{id:0}):o)).sort().join('\n');
// base＝前回そろえた内容、mine＝この端末、theirs＝クラウド。並びは、この端末の順→新しく来たもの
function merge3(kind,base,mine,theirs){
  const f=KEY[kind],mk=a=>{const m=new Map();for(const o of a||[])if(o){const k=f(o);if(!m.has(k))m.set(k,o);}return m;},B=mk(base),A=mk(mine),T=mk(theirs),out=[];
  for(const k of new Set([...A.keys(),...T.keys()])){const a=A.get(k),t=T.get(k),b=B.get(k);
    if(a&&t){out.push(b&&same(kind,a,b)?t:a);continue;}         // 片方だけ変えた→変えたほう／両方で変えた→この端末
    const one=a||t;if(!b||!same(kind,one,b))out.push(one);}      // 片方にしか無い：新しく足した・消したあとに変えた→残す／変えていない→もう片方で消された
  if(kind==='pins'){const used=new Set();let n=Date.now();return out.map(p=>{let id=p.id;while(id==null||used.has(id))id=n++;used.add(id);return id===p.id?p:Object.assign({},p,{id});});}
  return kind==='hist'?out.slice(0,HIST):out;
}
// 保存したレイヤー：id ごとに。両方で中身が変わったら、クラウド側を別名で残す
function mergeSets(base,mine,theirs){   // どれも {id:{h,name}}
  const put={},del=[],keep={},dup=[];
  for(const id of new Set([...Object.keys(mine),...Object.keys(theirs)])){const a=mine[id],t=theirs[id],b=base[id];
    if(a&&t){if(a.h===t.h)keep[id]=a;else if(b&&a.h===b.h){put[id]=t;keep[id]=t;}else{keep[id]=a;if(!b||t.h!==b.h)dup.push([id,t]);}}
    else if(a){if(!b||a.h!==b.h)keep[id]=a;else del.push(id);}
    else if(!b||t.h!==b.h){put[id]=t;keep[id]=t;}}
  return {put,del,keep,dup};
}
const COLS=['pins','groups','favs','hist'];
/* remote＝{head(),doc(h),putDoc(h,s),putHead(r,d)→true/false,delDoc(h)}　local＝{cols()→{pins…},setCols(c),sets()→[{id,name,at,load()→中身（写真は edits.imgs[].url）}],putSet(s),delSet(id),base()→控え,setBase(b),cur()→いまの地図,dev,ask(文)} */
const packed=new Map();   // 保存レイヤーの計算結果の控え（保存レイヤーは作ったあと名前しか変わらない）
const refs=x=>{const r=new Map();for(const k in x.c)r.set(x.c[k],0);for(const g of [x.s||{},x.cur||{}])for(const id in g){r.set(g[id].h,g[id].n||0);for(const h in g[id].b||{})r.set(h,g[id].b[h]);}return r;};   // 目次が指している中身の一覧
async function syncOnce(remote,local){
  for(let tryN=0;tryN<5;tryN++){
    const H=await remote.head(),base=await local.base()||{r:0,cols:{},sets:{}};
    if(!H&&base.r>0)return {erased:true};   // クラウドが空になっている：この端末の内容まで消さないよう、ここで止める
    const head=H?H.d:{c:{},s:{},cur:{}},docs=new Map(),need=async h=>{if(!h)return null;if(docs.has(h))return docs.get(h);const d=await remote.doc(h);if(d==null)throw new Retry(h);docs.set(h,d);return d;},gone=tryN>=3;   // 何度読み直しても中身が無いものは、無いものとして進む（この端末の内容は消さない）
    try{
      const add=async s=>{const h=await hash(s);docs.set(h,s);return h;};
      // 1) 小さい一覧
      const mine=await local.cols(),out={},nh={c:{},s:{},cur:Object.assign({},head.cur)};let lost=0;
      for(const k of COLS){let t=[];if(head.c[k])try{t=JSON.parse(await need(head.c[k]));}catch(e){if(!gone||!(e instanceof Retry))throw e;t=base.cols[k]||[];}out[k]=merge3(k,base.cols[k]||[],mine[k]||[],t);lost+=Math.max(0,(mine[k]||[]).length-out[k].length);nh.c[k]=head.c[k]&&bag(k,out[k])===bag(k,t)?head.c[k]:await add(canon(out[k]));}   // 並びやピンの番号が違うだけなら書き換えない（端末どうしで書き換え合わないように）
      // 2) 保存したレイヤー（写真は1枚ずつ別に置く）
      const pack=async s=>{const o=JSON.parse(JSON.stringify(s)),b={};if(o.edits&&o.edits.imgs)for(const g of o.edits.imgs){const url=g.url;delete g.url;delete g.blob;if(url){g.h=await add(url);b[g.h]=url.length;}}const c=canon(o);return {h:await add(c),n:c.length,name:s.name||'',b};};
      const unpack=async e=>{const o=JSON.parse(await need(e.h));if(o.edits&&o.edits.imgs)for(const g of o.edits.imgs)if(g.h){g.url=await need(g.h);delete g.h;}return o;};
      const oldR=refs(head),L={};for(const s of await local.sets()){const g=s.name+'|'+s.at,c=packed.get(local.dev+s.id);if(c&&c.g===g&&oldR.has(c.p.h))L[s.id]=c.p;else{const p=await pack(await s.load());packed.set(local.dev+s.id,{g,p});L[s.id]=p;}}
      const m=mergeSets(base.sets,L,head.s||{});nh.s=m.keep;lost+=m.del.length;
      if(lost>=5&&!await local.ask('別の端末で消した '+lost+'件を、この端末からも消します。よろしいですか？'))return {stopped:true};
      const got=[];for(const id in m.put)try{got.push(await unpack(m.put[id]));}catch(e){if(!gone||!(e instanceof Retry))throw e;delete nh.s[id];}
      for(const [,t] of m.dup){let s;try{s=await unpack(t);}catch(e){if(!gone||!(e instanceof Retry))throw e;continue;}s.id=Date.now()+Math.floor(Math.random()*1e6);s.name=(s.name||'')+'（別の端末）';got.push(s);nh.s[s.id]=await pack(s);}
      // 3) いまの地図の控え（端末ごとに1つ。ほかの端末で「続きを開く」に使う）
      const cur=await local.cur();if(cur){const p=await pack(cur),o=nh.cur[local.dev];if(!o||o.h!==p.h)nh.cur[local.dev]=Object.assign(p,{at:Date.now()});}else delete nh.cur[local.dev];
      // 4) 送る：中身→目次の順。目次が書けなければ、読み直して初めから
      const newR=refs(nh);let size=0;for(const n of newR.values())size+=n;if(size>QUOTA)return {full:true,size};
      const changed=canon(nh)!==canon({c:head.c,s:head.s||{},cur:head.cur||{}});
      const old=[];if(changed){
        // 使わなくなった中身は、1時間おいてから片づける（ほかの端末が読んでいる途中かもしれない）
        nh.g={};const now=Date.now();for(const h of oldR.keys())if(!newR.has(h))nh.g[h]=now;for(const h in head.g||{})if(!newR.has(h)){if(now-head.g[h]>TRASH)old.push(h);else nh.g[h]=head.g[h];}
        await Promise.all([...newR.keys()].filter(h=>!oldR.has(h)&&docs.has(h)).map(h=>remote.putDoc(h,docs.get(h))));
        if(!await remote.putHead((H?H.r:0)+1,nh))throw new Retry();}
      // 5) この端末に反映
      for(const s of got)await local.putSet(s);for(const id of m.del)await local.delSet(id);
      const now=await local.cols(),fin={};for(const k of COLS)fin[k]=merge3(k,mine[k]||[],now[k]||[],out[k]);   // 合わせている間にこの端末で変えた分も残す
      const colsChanged=COLS.filter(k=>canon(fin[k])!==canon(now[k]||[]));if(colsChanged.length)await local.setCols(fin,colsChanged);
      await local.setBase({r:(H?H.r:0)+(changed?1:0),cols:out,sets:nh.s});
      await Promise.all(old.map(h=>remote.delDoc(h).catch(()=>{})));
      const others=Object.entries(nh.cur).filter(([d])=>d!==local.dev).map(([d,e])=>({d,name:e.name,at:e.at,open:()=>unpack(e)})).sort((a,b)=>b.at-a.at);
      return {ok:true,changed,got:got.length,del:m.del.length,cols:colsChanged,others,size};
    }catch(e){if(!(e instanceof Retry))throw e;await new Promise(r=>setTimeout(r,150+Math.random()*350));}
  }
  throw new Error('ほかの端末と同時に書き込んでいます。少し待ってから、もう一度お試しください。');
}
if(typeof module!=='undefined'&&module.exports){module.exports={canon,hash,merge3,mergeSets,syncOnce};return;}

/* ---------- ここから画面側 ---------- */
const CFG=root.__TABI_KEYS__||{},ok=v=>!!v&&!/^__.*__$/.test(v);
if(!ok(CFG.gclient)||!ok(CFG.fbkey)||FEST||RAIL)return;   // 設定値が無い・別モードでは動かさない
const $=id=>document.getElementById(id),A='tabi_acct',DB=()=>shareDbUrl();
let acct=null,tok='',tokEnd=0,busy=null,last=null,note='',others=[];
try{acct=JSON.parse(localStorage.getItem(A)||'null');}catch(e){}
const saveAcct=()=>{try{acct?localStorage.setItem(A,JSON.stringify(acct)):localStorage.removeItem(A);}catch(e){}};
const dev=(()=>{let d='';try{d=localStorage.getItem('tabi_dev')||'';if(!d){d='d'+[...crypto.getRandomValues(new Uint8Array(6))].map(x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem('tabi_dev',d);}}catch(e){}return d||'d0';})();
// 控えは IndexedDB に（localStorage の容量を使わない）
const db=()=>new Promise((y,n)=>{const r=indexedDB.open('tabi_sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error);});
const kv=async(m,k,v)=>{const d=await db();return new Promise((y,n)=>{const t=d.transaction('kv',m==='get'?'readonly':'readwrite'),s=t.objectStore('kv'),q=m==='get'?s.get(k):m==='del'?s.delete(k):s.put(v,k);t.oncomplete=()=>{d.close();y(q.result);};t.onerror=t.onabort=()=>{d.close();n(t.error);};});};

async function idp(path,body,form){const r=await fetch(path+'?key='+encodeURIComponent(CFG.fbkey),{method:'POST',headers:{'Content-Type':form?'application/x-www-form-urlencoded':'application/json'},body:form?new URLSearchParams(body):JSON.stringify(body)}),j=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error((j.error&&j.error.message)||'HTTP '+r.status);e.auth=r.status===400||r.status===401||r.status===403;throw e;}return j;}
async function token(){if(tok&&Date.now()<tokEnd-60000)return tok;if(!acct)throw new Error('ログインしていません');
  try{const j=await idp('https://securetoken.googleapis.com/v1/token',{grant_type:'refresh_token',refresh_token:acct.rt},true);tok=j.id_token;tokEnd=Date.now()+j.expires_in*1000;if(j.refresh_token!==acct.rt){acct.rt=j.refresh_token;saveAcct();}return tok;}
  catch(e){if(e.auth){acct=null;saveAcct();draw();throw new Error('ログインの期限が切れました。もう一度ログインしてください。');}throw e;}}
const url=async p=>DB()+'/users/'+acct.uid+'/v1'+p+'.json?auth='+encodeURIComponent(await token());
const req=async(p,o)=>{const r=await fetch(await url(p),Object.assign({cache:'no-store'},o));if(!r.ok){const e=new Error('保存先につながりません（'+r.status+'）');e.status=r.status;throw e;}return r.json();};
const remote={async head(){let h;try{h=await req('/head');}catch(e){if(e.status===401||e.status===403)e.deny=true;throw e;}   // 名簿（/allow）に無い人は、読むところで断られる
    return h?{r:h.r,d:JSON.parse(h.d)}:null;},doc:h=>req('/doc/'+h),putDoc:(h,s)=>req('/doc/'+h,{method:'PUT',body:JSON.stringify(s)}),delDoc:h=>req('/doc/'+h,{method:'DELETE'}),
  async putHead(r,d){try{await req('/head',{method:'PUT',body:JSON.stringify({r,at:{'.sv':'timestamp'},d:JSON.stringify(d)})});return true;}catch(e){if(e.status===401||e.status===403)return false;throw e;}}};   // 番号が合わないと断られる
const local={dev,ask:async t=>confirm(t),base:()=>kv('get','base:'+acct.uid),setBase:b=>kv('put','base:'+acct.uid,b),
  async cols(){return {pins:savedPins.map(p=>Object.assign(JSON.parse(JSON.stringify(pinPlain(p))),{id:p.id,visible:p.visible!==false})),groups:getPinGroups(),favs:getFavs(),hist:getSearchHist()};},
  async setCols(c,ch){if(ch.includes('pins')){localStorage.setItem('tabi_pins',JSON.stringify(c.pins));restorePins();}if(ch.includes('groups'))savePinGroups(c.groups);if(ch.includes('favs')){saveFavs(c.favs);renderFavs();}if(ch.includes('hist'))localStorage.setItem('tabi_search_hist',JSON.stringify(c.hist));},
  async sets(){return (await getLayerSets()).map(s=>({id:s.id,name:s.name,at:s.at||'',load:async()=>Object.assign(await setOut(s),{id:s.id})}));},
  async putSet(s){const o=Object.assign({},s);const e=await editsIn(s.edits);if(e)o.edits=e;await idbPut(o);},delSet:id=>idbDel(+id),
  async cur(){const c=await currentOut();return c?Object.assign(c,{at:null,name:devName()}):null;}};
const devName=()=>{const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad|Macintosh(?=.*Mobile)/.test(u)?'iPad':/Android/.test(u)?'Android':/Windows/.test(u)?'Windows PC':/Mac/.test(u)?'Mac':'別の端末';};
let sig='';
function sync(quiet){if(!acct)return Promise.resolve();if(busy)return busy;note='そろえています…';draw();
  return busy=syncOnce(remote,local).then(async r=>{   // クラウドが空：自分で押したときだけ、この端末の内容で始め直せる
    if(r.erased&&!quiet&&confirm('クラウドの内容が消去されています。\nこの端末の内容で、もう一度始めますか？')){await kv('del','base:'+acct.uid);r=await syncOnce(remote,local);}
    if(r.erased)note='クラウドの内容が消去されています。この端末の内容はそのままです。';else if(r.stopped)note='止めました。この端末の内容はそのままです。';else if(r.full)note='容量の上限（50MB）をこえました。写真の多い保存レイヤーを減らしてください。';
    else{last=Date.now();others=r.others;note='';if(r.cols.length||r.got||r.del){renderLayerPanel();if(activeTab==='custom')buildCustomPanel();if(typeof renderLayerSets==='function')renderLayerSets();if(!quiet){showStatus('ほかの端末の内容とそろえました',false);hideStatusLater();}}}
  },e=>{if(e.deny){logout();note='このアカウントは、まだ招待されていません。この端末の内容はそのままです。';return;}note=navigator.onLine===false?'オフラインです。つながったときにそろえます。':e.message;}).finally(async()=>{busy=null;sig=await stamp().catch(()=>'');draw();});}
const stamp=async()=>hash(['tabi_pins','tabi_pin_groups','tabi_favs','tabi_search_hist'].map(k=>localStorage.getItem(k)||'').join('|')+(await getLayerSets()).map(s=>s.id+s.name+(s.at||'')).join('|'));

async function onGoogle(res){
  try{note='ログインしています…';draw();
    const j=await idp('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp',{postBody:'id_token='+encodeURIComponent(res.credential)+'&providerId=google.com',requestUri:location.origin,returnSecureToken:true,returnIdpCredential:false});
    let prev='';try{prev=localStorage.getItem('tabi_acct_last')||'';}catch(e){}
    const who=await hash(String(j.email||j.localId).toLowerCase());
    if(prev&&prev!==who&&!confirm('この端末には、前に別のアカウントでそろえた内容があります。\nいまの内容を「'+(j.displayName||j.email||'')+'」のアカウントに加えますか？')){note='ログインをやめました。';draw();return;}
    acct={uid:j.localId,name:j.displayName||'',mail:j.email||'',rt:j.refreshToken};tok=j.idToken;tokEnd=Date.now()+j.expiresIn*1000;saveAcct();try{localStorage.setItem('tabi_acct_last',who);}catch(e){}
    await sync();
  }catch(e){note='ログインできませんでした（'+e.message+'）';draw();}
}
let gsi=null;
function loadGsi(){return gsi||(gsi=new Promise((y,n)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=()=>{google.accounts.id.initialize({client_id:CFG.gclient,callback:onGoogle,ux_mode:'popup',auto_select:false});y();};s.onerror=()=>{gsi=null;n(new Error('Googleのログインを読み込めませんでした'));};document.head.appendChild(s);}));}
function logout(){acct=null;tok='';others=[];last=null;note='ログアウトしました。この端末の内容は残っています。';saveAcct();try{google.accounts.id.disableAutoSelect();}catch(e){}draw();}
async function wipe(){if(!confirm('クラウドに置いた内容と、このアプリへのログイン登録を消します。\nこの端末の内容は残ります。元には戻せません。よろしいですか？'))return;
  try{const u=acct.uid;const r=await fetch(DB()+'/users/'+u+'.json?auth='+encodeURIComponent(await token()),{method:'DELETE'});if(!r.ok)throw new Error('HTTP '+r.status);await kv('del','base:'+u);await idp('https://identitytoolkit.googleapis.com/v1/accounts:delete',{idToken:await token()});logout();note='クラウドの内容を消しました。この端末の内容は残っています。';}
  catch(e){note='消せませんでした（'+e.message+'）';}draw();}
function draw(){const s=$('acctSec');if(!s)return;const t=d=>{const m=Math.round((Date.now()-d)/60000);return m<1?'たった今':m<60?m+'分前':new Date(d).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});};
  s.style.display='';
  if(!acct){s.innerHTML='<div class="set-label">アカウント</div><div class="set-help" style="margin:0 0 10px">Googleでログインすると、PCとスマホの保存ピン・お気に入り・保存したレイヤーが自動でそろいます。</div><div id="acctBtn" style="min-height:40px"></div><div class="set-msg"></div><div class="set-help"><a href="privacy.html" target="_blank" rel="noopener">データの扱い</a></div>';
    loadGsi().then(()=>{const b=$('acctBtn');if(b&&!b.firstChild)google.accounts.id.renderButton(b,{type:'standard',size:'large',shape:'pill',text:'signin_with',locale:'ja',theme:document.documentElement.dataset.theme==='dark'?'filled_black':'outline'});}).catch(e=>{note=e.message;s.querySelector('.set-msg').textContent=note;});}
  else{s.innerHTML='<div class="set-label">アカウント</div><div class="acct-me"><b></b><span></span></div><button class="set-save" data-k="sync">今すぐそろえる</button><div class="set-msg"></div><div class="acct-cur"></div><div class="acct-ft"><button data-k="out">ログアウト</button><button data-k="wipe">クラウドの内容を消す</button></div>';
    s.querySelector('b').textContent=acct.name||acct.mail;s.querySelector('.acct-me span').textContent=acct.name?acct.mail:'';
    const c=s.querySelector('.acct-cur');others.slice(0,3).forEach(o=>{const b=document.createElement('button');b.className='set-save ghost';b.textContent=o.name+' の続きを開く（'+t(o.at)+'）';b.onclick=async()=>{b.disabled=true;try{const x=await o.open();x.id=Date.now();x.name=o.name+'の地図（'+t(o.at)+'）';x.at=new Date(o.at).toISOString();await local.putSet(x);await loadLayerSet(x.id);document.querySelectorAll('.overlay.open').forEach(v=>v.classList.remove('open'));}catch(e){note='開けませんでした。今すぐそろえてから、もう一度お試しください。';draw();}};c.appendChild(b);});
    s.querySelector('[data-k=sync]').onclick=()=>sync();s.querySelector('[data-k=out]').onclick=logout;s.querySelector('[data-k=wipe]').onclick=wipe;s.querySelector('[data-k=sync]').disabled=!!busy;}
  s.querySelector('.set-msg').textContent=note||(acct&&last?'最後にそろえた時刻：'+t(last):'');}
const css=document.createElement('style');css.textContent='#acctSec .acct-me{display:flex;flex-direction:column;gap:1px;margin:0 0 10px;font-size:14px;}#acctSec .acct-me span{font-size:12px;color:var(--muted);}#acctSec .acct-ft{display:flex;gap:16px;margin-top:10px;}#acctSec .acct-ft button{border:none;background:none;color:var(--muted);font-size:12px;font-weight:600;padding:6px 0;cursor:pointer;text-decoration:underline;text-underline-offset:3px;font-family:inherit;}#acctSec .acct-cur{display:grid;gap:6px;margin-top:8px;}';document.head.appendChild(css);
const sb=$('setBtn');if(sb)sb.addEventListener('click',()=>draw());
if(acct)setTimeout(()=>sync(true),3500);
document.addEventListener('visibilitychange',()=>{if(acct&&(document.visibilityState==='hidden'||Date.now()-(last||0)>60000))sync(true);});
setInterval(async()=>{if(!acct||busy||document.visibilityState!=='visible')return;const s=await stamp().catch(()=>sig);if(s!==sig)sync(true);},45000);   // この端末で保存・変更があれば送る
root.tabiSync={sync,logout,state:()=>({in:!!acct,last,note})};
})(typeof window!=='undefined'?window:globalThis);
