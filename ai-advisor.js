/* たびマップ 旅行アドバイザー（AI相談）
   検索バーの「AI」から開く。Claude（Haiku）への問い合わせは中継の Worker（advisor-worker/）を通し、APIキーは端末に置かない。
   ツール（施設検索・所要時間・ピン・行程の編集）はこの端末で実行する。会話・ピンはページを開いている間だけ持ち、再読み込みすると初期画面（旅のコンセプト選び）に戻る。
   ドライブ版（Google版）だけで動く。本祭支援ツール（?m=senshu）・鉄道マップ（?m=rail）では何もしない。 */
(function(){
'use strict';
if((typeof FEST!=='undefined'&&FEST)||(typeof RAIL!=='undefined'&&RAIL))return;

const API_DEFAULT='https://tabimap-advisor.festival-vehicle-tracking.workers.dev';   // 中継の URL（公開してよい値。アクセスキーは端末ごとに入れる）
// 誰でも使えるようにするとき（Worker の ACCESS_MODE を open にしたとき）は true にする。false の間は、アクセスキーを入れた端末にだけ「AI」を出す
const OPEN_TO_ALL=true;
const LS_KEY='tabi_ai_key',LS_API='tabi_ai_api',LS_CONV='tabi_ai_conv';
const MAX_LOOP=10,MAX_CONV_BYTES=400*1024;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

// 設定用リンク（#ai=<アクセスキー>）で開かれたら、キーを保存してアドレスから消す
if(location.hash.indexOf('#ai=')===0){
  const k=decodeURIComponent(location.hash.slice(4)).trim();
  if(/^[A-Za-z0-9_-]{20,100}$/.test(k))try{localStorage.setItem(LS_KEY,k);}catch(e){}
  history.replaceState(null,'',location.pathname+location.search);
}
const getKey=()=>{try{return localStorage.getItem(LS_KEY)||'';}catch(e){return '';}};
const apiBase=()=>{let a='';try{a=localStorage.getItem(LS_API)||'';}catch(e){}return /^https?:\/\/[^\s]+$/.test(a)?a.replace(/\/+$/,''):API_DEFAULT;};

/* ---------- 状態 ---------- */
// msgs：APIへ送る会話（受け取ったままの形で送り返す）／reg：place_id→場所（ツールで取得したものだけ）／pins：地図のピン／view：画面の表示
let S={msgs:[],reg:{},pins:[],view:[],concept:null};   // concept：最初に選ぶ旅のコンセプト（日帰り/宿泊・重視したいもの）
let busy=false,ctxOrigin=null,undoSeq=0;const undos={};let pinMarkers=[];let pendingCards=null,pendingFl=null;
const PHOTO_KEEP_MS=30*86400000;   // 写真（Googleの施設写真のURL）は30日を過ぎたら出さない
// 会話は端末に保存しない（再読み込み・更新で初期画面に戻す）。長くなりすぎたときだけ、ここから新しい相談として続ける
function save(){try{const t=JSON.stringify(S);if(t.length>MAX_CONV_BYTES){S.msgs=[];S.view.push({k:'note',t:'会話が長くなったため、ここから新しい相談として続けます。'});}}catch(e){}}
function dropOld(){try{localStorage.removeItem(LS_CONV);}catch(e){}}   // 以前の版が残した会話の記録を消す

/* ---------- 見た目 ---------- */
const css=document.createElement('style');css.textContent=`
.searchbar .s-ai{flex:none;display:flex;align-items:center;gap:3px;height:28px;padding:0 10px 0 8px;margin-right:4px;border:none;border-radius:999px;background:linear-gradient(135deg,#8b5cf6 0%,#6366f1 55%,#3b82f6 100%);color:#fff;font-weight:800;font-size:12px;cursor:pointer;box-shadow:0 1px 6px rgba(99,102,241,.38);}
.searchbar .s-ai:active{transform:scale(.96);}
.searchbar .s-ai svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;}
#aiPanel{display:none;position:fixed;z-index:1300;right:12px;top:calc(60px + var(--qk,0px) + env(safe-area-inset-top));width:min(400px,calc(100vw - 24px));height:min(640px,calc(100dvh - 90px));flex-direction:column;background:var(--panel,var(--surface));-webkit-backdrop-filter:var(--mat);backdrop-filter:var(--mat);color:var(--fg);border:1px solid var(--line);border-radius:16px;box-shadow:0 16px 40px var(--shadow);overflow:hidden;}
#aiPanel.show{display:flex;}
@media (max-width:767px){#aiPanel{left:0;right:0;top:auto;bottom:0;width:auto;height:72dvh;border-radius:18px 18px 0 0;padding-bottom:env(safe-area-inset-bottom);}}
#aiPanel .ai-h{display:flex;align-items:center;gap:6px;padding:9px 8px 8px 14px;border-bottom:1px solid var(--line);}
#aiPanel .ai-h b{font-size:15px;margin-right:auto;}
#aiPanel .ai-h button{border:none;background:var(--surface-2);color:var(--fg);border-radius:999px;font-size:12px;font-weight:700;padding:6px 10px;cursor:pointer;}
#aiPanel .ai-h .ai-x{background:none;font-size:15px;padding:4px 8px;color:var(--muted);}
#aiPanel .ai-log{flex:1;overflow-y:auto;padding:12px 12px 6px;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.6;}
#aiPanel .ai-u{align-self:flex-end;max-width:85%;background:var(--accent-btn);color:#fff;border-radius:14px 14px 4px 14px;padding:7px 11px;white-space:pre-wrap;word-break:break-word;}
#aiPanel .ai-a{align-self:flex-start;max-width:96%;word-break:break-word;}
#aiPanel .ai-t{align-self:flex-start;color:var(--muted);font-size:12px;}
#aiPanel .ai-e{align-self:stretch;color:#d33;font-size:13px;}
#aiPanel .ai-n{align-self:center;color:var(--muted);font-size:12px;}
#aiPanel .ai-ed{align-self:stretch;border:1px solid var(--line);border-radius:12px;padding:8px 10px;background:var(--surface-2);font-size:13px;}
#aiPanel .ai-fl{align-self:stretch;flex:none;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);font-size:13px;overflow:hidden;}
#aiPanel .ai-fl>b{display:block;padding:8px 11px 6px;font-size:12.5px;} #aiPanel .ai-fl>b small{font-weight:600;color:var(--muted);margin-left:6px;}
#aiPanel .ai-fl button{display:flex;align-items:center;gap:8px;width:100%;border:none;border-top:1px solid var(--line);background:none;color:var(--fg);font:inherit;text-align:left;padding:8px 11px;cursor:pointer;} #aiPanel .ai-fl button>span{flex:1;min-width:0;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.4;}
#aiPanel .ai-fl button small{display:block;font-weight:600;font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;} #aiPanel .ai-fl button em{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums;text-align:right;} #aiPanel .ai-fl button em small{color:var(--accent);font-weight:700;}
#aiPanel .ai-fl button.on em small{color:var(--muted);} #aiPanel .ai-fl button.all{justify-content:center;color:var(--accent);font-weight:700;font-size:12.5px;} #aiPanel .ai-fl button:active{background:var(--surface);}
#aiPanel .ai-ed ul{margin:4px 0 6px;padding-left:18px;}
#aiPanel .ai-ed .ai-eb{display:flex;gap:6px;}
#aiPanel .ai-ed button{border:1px solid var(--line);background:var(--panel,var(--surface));color:var(--fg);border-radius:999px;padding:5px 11px;font-size:12px;font-weight:700;cursor:pointer;}
#aiPanel .ai-ed button:disabled{opacity:.45;cursor:default;}
#aiPanel .ai-sug{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;}
#aiPanel .ai-sug button{border:1px solid var(--line);background:var(--surface-2);color:var(--fg);border-radius:999px;padding:6px 11px;font-size:12.5px;cursor:pointer;}
#aiPanel .ai-in{display:flex;gap:6px;align-items:flex-end;padding:8px 10px 10px;border-top:1px solid var(--line);}
#aiPanel textarea{flex:1;resize:none;max-height:120px;min-height:38px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--fg);padding:8px 10px;font:inherit;font-size:16px;line-height:1.45;}
#aiPanel .ai-send{flex:none;height:38px;border:none;border-radius:12px;background:var(--accent-btn);color:#fff;font-weight:800;padding:0 14px;cursor:pointer;}
#aiPanel .ai-send:disabled{opacity:.5;cursor:default;}
#aiPanel .ai-set{padding:12px 14px;border-bottom:1px solid var(--line);font-size:13px;display:none;}
#aiPanel .ai-set.show{display:block;}
#aiPanel .ai-set label{display:block;font-weight:700;margin:6px 0 3px;}
#aiPanel .ai-set input{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--fg);padding:7px 9px;font-size:14px;}
#aiPanel .ai-set .ai-row{display:flex;gap:6px;margin-top:8px;align-items:center;}
#aiPanel .ai-set .ai-row button{border:none;border-radius:999px;background:var(--accent-btn);color:#fff;font-weight:700;padding:6px 13px;cursor:pointer;}
#aiPanel .ai-set .ai-row .ai-g{background:var(--surface-2);color:var(--fg);}
#aiPanel .ai-set .ai-msg{color:var(--muted);font-size:12px;}
#aiPanel .ai-dots::after{content:'';display:inline-block;width:1.2em;text-align:left;animation:aiDots 1.2s steps(4) infinite;}
#aiPanel .ai-cards{align-self:stretch;flex:none;display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;margin:-2px -2px 0;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;}
#aiPanel .ai-card{flex:none;width:148px;min-height:150px;scroll-snap-align:start;border:1px solid var(--line);border-radius:14px;background:var(--surface-2);overflow:hidden;cursor:pointer;display:flex;flex-direction:column;}
#aiPanel .ai-card:active{transform:scale(.98);}
#aiPanel .ai-ph{position:relative;display:block;width:100%;height:98px;background:var(--surface);}
#aiPanel .ai-ph img{width:100%;height:100%;object-fit:cover;display:block;}
#aiPanel .ai-ph.none{background:linear-gradient(135deg,rgba(139,92,246,.18),rgba(59,130,246,.18));}
#aiPanel .ai-ph i{position:absolute;left:7px;top:7px;width:22px;height:22px;border-radius:50%;background:#7c3aed;color:#fff;font-style:normal;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.3);}
#aiPanel .ai-cn{padding:7px 9px 2px;font-size:12.5px;font-weight:800;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
#aiPanel .ai-at{padding:0 9px 7px;font-size:9.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#aiPanel .ai-at a{color:var(--muted);}
#aiPanel .ai-cp{align-self:stretch;display:flex;flex-direction:column;gap:10px;font-size:13px;}
#aiPanel .ai-cp-q{font-weight:800;font-size:13px;margin-bottom:5px;}
#aiPanel .ai-cp-q small{font-weight:700;color:var(--muted);font-size:11px;margin-left:4px;}
#aiPanel .ai-cp-opts{display:flex;flex-direction:column;gap:6px;}
#aiPanel .ai-cp-opt{display:block;text-align:left;border:1px solid var(--line);background:var(--surface-2);color:var(--fg);border-radius:12px;padding:8px 11px;font:inherit;font-size:13px;font-weight:800;cursor:pointer;}
#aiPanel .ai-cp-opt span{display:block;font-weight:600;font-size:11px;color:var(--muted);margin-top:1px;line-height:1.45;}
#aiPanel .ai-cp-opt.on,#aiPanel .ai-cp-chips button.on,#aiPanel .ai-cp-seg button.on{background:var(--bt-blue-bg,#dbeafe);color:var(--bt-blue-fg,#1e40af);border-color:transparent;}
#aiPanel .ai-cp-opt.on span{color:inherit;opacity:.8;}
#aiPanel .ai-cp-sub{border-left:3px solid var(--line);margin:2px 0 0 6px;padding:2px 0 2px 10px;display:flex;flex-direction:column;gap:6px;}
#aiPanel .ai-cp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
#aiPanel .ai-cp-row>b{font-size:12px;min-width:44px;}
#aiPanel .ai-cp-seg{display:inline-flex;flex-wrap:wrap;gap:4px;}
#aiPanel .ai-cp-seg button,#aiPanel .ai-cp-chips button{border:1px solid var(--line);background:var(--surface-2);color:var(--fg);border-radius:999px;padding:5px 11px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;}
#aiPanel .ai-cp-chips{display:flex;flex-wrap:wrap;gap:6px;}
#aiPanel .ai-cp-other{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--fg);padding:7px 9px;font-size:16px;margin-top:6px;}
#aiPanel .ai-cp-go{border:none;border-radius:12px;background:var(--accent-btn);color:#fff;font:inherit;font-weight:800;font-size:14px;min-height:40px;cursor:pointer;}
#aiPanel .ai-cp-go:disabled{opacity:.4;cursor:default;}
#aiPanel .ai-cs{align-self:stretch;display:flex;align-items:flex-start;gap:8px;border:1px solid var(--line);border-radius:12px;padding:7px 10px;font-size:12px;line-height:1.5;background:var(--surface-2);}
#aiPanel .ai-cs div{flex:1;min-width:0;}
#aiPanel .ai-cs b{font-size:12px;}
#aiPanel .ai-cs button{flex:none;border:1px solid var(--line);background:var(--panel,var(--surface));color:var(--fg);border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:700;cursor:pointer;}
@keyframes aiDots{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
`;document.head.appendChild(css);

const SPARK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>';
const GEAR='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>';

function makeBtn(){const bar=document.querySelector('#topbar .searchbar');const has=getKey()||OPEN_TO_ALL;const old=$('aiBtn');
  if(!has){if(old)old.remove();return;}if(!bar||old)return;
  const b=document.createElement('button');b.type='button';b.id='aiBtn';b.className='s-ai';b.title='AI旅行プランナー';b.setAttribute('aria-label','AI旅行プランナー');b.innerHTML=SPARK+'AI';bar.appendChild(b);
  b.onclick=()=>{const q=$('topSearch');const t=q&&q.value.trim();open();if(t&&!$('aiText').value)$('aiText').value=t;if(!TOUCH)$('aiText').focus();};}   // スマホは開いただけでキーボードを出さない
function buildUi(){
  const bar=document.querySelector('#topbar .searchbar');
  makeBtn();
  const p=document.createElement('div');p.id='aiPanel';p.setAttribute('role','dialog');p.setAttribute('aria-label','AI旅行プランナー');
  p.innerHTML=`<div class="ai-h"><b>AI旅行プランナー</b><button type="button" id="aiNew">新しい相談</button><button type="button" id="aiSetBtn" title="設定" aria-label="設定">${GEAR}</button><button type="button" class="ai-x" id="aiClose" title="閉じる" aria-label="閉じる">✕</button></div>
  <div class="ai-set" id="aiSet"><label for="aiKeyIn">アクセスキー</label><input id="aiKeyIn" type="password" autocomplete="off" spellcheck="false" placeholder="管理者から受け取ったキー">
    <div class="ai-row"><button type="button" id="aiKeySave">保存</button><button type="button" class="ai-g" id="aiKeyTest">接続を確認</button><span class="ai-msg" id="aiKeyMsg"></span></div></div>
  <div class="ai-log" id="aiLog" aria-live="polite"></div>
  <form class="ai-in" id="aiForm"><textarea id="aiText" rows="1" placeholder="例：雨でも楽しめる日帰りの温泉"></textarea><button type="submit" class="ai-send" id="aiSend">送信</button></form>`;
  document.body.appendChild(p);
  $('aiClose').onclick=close;
  $('aiNew').onclick=()=>{if(busy)return;S={msgs:[],reg:{},pins:[],view:[],concept:null};cDraft=null;clearPins();save();render();};
  $('aiSetBtn').onclick=()=>{const s=$('aiSet');s.classList.toggle('show');if(s.classList.contains('show')){$('aiKeyIn').value=getKey();$('aiKeyMsg').textContent='';}};
  $('aiKeySave').onclick=()=>{const v=$('aiKeyIn').value.trim();try{v?localStorage.setItem(LS_KEY,v):localStorage.removeItem(LS_KEY);}catch(e){}$('aiKeyMsg').textContent=v?'保存しました':'消去しました';render();};
  $('aiKeyTest').onclick=testKey;
  $('aiForm').onsubmit=e=>{e.preventDefault();const t=$('aiText').value.trim();if(!t||busy||freeOff())return;if(cDraft||!S.concept&&!S.view.length){render();return;}$('aiText').value='';autoSize();ask(t);};
  const ta=$('aiText');ta.addEventListener('input',autoSize);
  ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!IS_TOUCH_()){e.preventDefault();$('aiForm').requestSubmit();}});
}
const IS_TOUCH_=()=>typeof IS_TOUCH!=='undefined'&&IS_TOUCH;
function autoSize(){const t=$('aiText');t.style.height='auto';t.style.height=Math.min(120,t.scrollHeight)+'px';}
function open(){$('aiPanel').classList.add('show');fitKb();render();if(typeof toggleToolMenu==='function')try{toggleToolMenu(false);}catch(e){}}
function close(){$('aiPanel').classList.remove('show');}
// スマホ：キーボードが出ても、パネルを見えている範囲（キーボードの上）に収める
const TOUCH=window.matchMedia('(hover:none) and (pointer:coarse)').matches;
function fitKb(){const p=$('aiPanel'),vv=window.visualViewport;if(!p)return;
  if(!vv||innerWidth>767||!p.classList.contains('show')){p.style.bottom='';p.style.height='';return;}
  const kb=Math.max(0,innerHeight-vv.height-vv.offsetTop);
  if(kb<60){p.style.bottom='';p.style.height='';return;}
  p.style.bottom=kb+'px';p.style.height=Math.max(220,Math.min(innerHeight*0.72,vv.height-12))+'px';}
if(window.visualViewport){visualViewport.addEventListener('resize',fitKb);visualViewport.addEventListener('scroll',fitKb);}
async function testKey(){const m=$('aiKeyMsg');m.textContent='確認中…';
  try{const r=await fetch(apiBase()+'/api/v1/me',{headers:{Authorization:'Bearer '+getKey()}});const j=await r.json().catch(()=>({}));
    m.textContent=r.ok?`使えます（今日 ${j.used}/${j.limit} 回）`:(r.status===401?'キーが違います':'接続できません（'+r.status+'）');}
  catch(e){m.textContent='接続できません';}}

/* ---------- 表示 ---------- */
function md(t){return esc(t).replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/\n/g,'<br>');}
const SUGGEST=['近くで雨の日も楽しめる場所','片道1時間以内の日帰り温泉を3つ','今の行程にランチの店を入れて'];
/* ---------- 旅のコンセプト（最初に選ぶ） ----------
   必須：日帰り旅①＝午前0時までに帰宅（最終目的地に到着）／日帰り旅②＝出発翌日の午前5時までに帰宅（同）／その他・未定＝書かなくても進める／
         宿泊を伴う旅行＝泊数を選び、各泊を施設宿泊か車中泊から選ぶ。
   任意：重視したいもの（複数選択）。選んだ内容は依頼ごとに <context> の trip_concept として AI に渡す。 */
const C_TYPES=[['easy','日帰り旅①','当日中の帰宅が目安'],['long','日帰り旅②','翌朝までの帰宅が目安'],['stay','宿泊を伴う旅行','泊数と、各泊の泊まり方を選びます'],['other','その他・未定','旅のかたちを自由に書きます']];   // 注釈は画面用。AI に渡す定義は cContext
const C_LIKES=['温泉','夜景','レジャー','体験','グルメ','景勝地','ウィンタースポーツ','旅館','ホテル','ドライブ','お酒','その他'];
const C_GO=['車','タクシー','路線バス・高速バス','夜行バス','在来線','新幹線','飛行機','フェリー'];   // 使用する交通手段（任意・複数）
const C_MAXN=7;
let cDraft=null;   // 選んでいる途中の内容（決定すると S.concept に入る）
function cNew(){const c=S.concept;return c?JSON.parse(JSON.stringify(c)):{type:null,nights:1,stays:['inn'],likes:[],go:[],other:'',typeText:''};}
const cReady=c=>!!c.type;   // 「その他・未定」は、未定のまま（空欄）でも進める
function cSummary(c){if(!c)return '';
  let s=c.type==='stay'?('宿泊を伴う旅行 '+c.nights+'泊（'+c.stays.map((x,i)=>(i+1)+'泊目'+(x==='car'?'車中泊':'施設宿泊')).join('・')+'）'):c.type==='other'?(c.typeText?'その他（'+c.typeText+'）':'その他・未定'):(C_TYPES.find(x=>x[0]===c.type)||[0,''])[1];
  const lk=c.likes.map(x=>x==='その他'&&c.other?'その他（'+c.other+'）':x);
  return s+((c.go||[]).length?' ／ 交通：'+c.go.join('・'):'')+(lk.length?' ／ 重視：'+lk.join('・'):'');}
function cContext(){const c=S.concept;if(!c||!c.type)return '';
  let d=c.type==='easy'?'日帰り旅①：出発当日の午前0時までに帰宅（最終目的地に到着）できる行程にする'
    :c.type==='long'?'日帰り旅②：出発翌日の午前5時までに帰宅（最終目的地に到着）できる行程にする'
    :c.type==='other'?(c.typeText?'その他（ユーザーの記述）：'+c.typeText:'未定：旅のかたちはまだ決まっていない')
    :'宿泊を伴う旅行 '+c.nights+'泊：'+c.stays.map((x,i)=>(i+1)+'泊目＝'+(x==='car'?'車中泊（道の駅・RVパーク等）':'施設に宿泊')).join('、');
  const lk=c.likes.map(x=>x==='その他'&&c.other?'その他（'+c.other+'）':x);
  return 'trip_concept: '+d+((c.go||[]).length?'／使用する交通手段：'+c.go.join('、'):'')+(lk.length?'／重視したいもの：'+lk.join('、'):'')+'\n';}
function cFormHtml(){const c=cDraft;
  let h='<div class="ai-cp"><div class="ai-a">はじめに旅のコンセプトを選んでください。条件に合わせてご提案します。</div>';
  h+='<div><div class="ai-cp-q">旅のかたち<small>必須</small></div><div class="ai-cp-opts">'+C_TYPES.map(x=>`<button type="button" class="ai-cp-opt${c.type===x[0]?' on':''}" data-ct="${x[0]}">${esc(x[1])}<span>${esc(x[2])}</span></button>`).join('')+'</div>';
  if(c.type==='other')h+=`<input class="ai-cp-other" id="aiCpType" maxlength="60" placeholder="例：家族とキャンプ（未定なら空欄）" value="${esc(c.typeText||'')}">`;
  if(c.type==='stay'){
    h+='<div class="ai-cp-sub" style="margin-top:6px;"><div class="ai-cp-row"><b>泊数</b><span class="ai-cp-seg">'+Array.from({length:C_MAXN},(_,i)=>`<button type="button" data-cn="${i+1}"${c.nights===i+1?' class="on"':''}>${i+1}泊</button>`).join('')+'</span></div>';
    h+=c.stays.map((s,i)=>`<div class="ai-cp-row"><b>${i+1}泊目</b><span class="ai-cp-seg"><button type="button" data-cs="${i}" data-v="inn"${s!=='car'?' class="on"':''}>施設宿泊</button><button type="button" data-cs="${i}" data-v="car"${s==='car'?' class="on"':''}>車中泊</button></span></div>`).join('')+'</div>';}
  h+='</div><div><div class="ai-cp-q">使用する交通手段<small>任意・複数選択可</small></div><div class="ai-cp-chips">'+C_GO.map(x=>`<button type="button" data-cg="${esc(x)}" aria-pressed="${(c.go||[]).includes(x)}"${(c.go||[]).includes(x)?' class="on"':''}>${esc(x)}</button>`).join('')+'</div>';
  h+='</div><div><div class="ai-cp-q">重視したいもの<small>任意・複数選択可</small></div><div class="ai-cp-chips">'+C_LIKES.map(x=>`<button type="button" data-cl="${esc(x)}"${c.likes.includes(x)?' class="on"':''}>${esc(x)}</button>`).join('')+'</div>';
  if(c.likes.includes('その他'))h+=`<input class="ai-cp-other" id="aiCpOther" maxlength="40" placeholder="その他の希望（例：美術館、子ども連れ）" value="${esc(c.other||'')}">`;
  h+=`</div><button type="button" class="ai-cp-go" id="aiCpGo"${cReady(c)?'':' disabled'}>${S.concept?'この内容に変更':'この内容で相談をはじめる'}</button>${S.concept?'<button type="button" class="ai-cp-opt" id="aiCpCancel" style="text-align:center;">変更しない</button>':''}</div>`;
  return h;}
function cBind(log){
  log.querySelectorAll('[data-ct]').forEach(b=>b.onclick=()=>{cDraft.type=b.dataset.ct;render();});
  log.querySelectorAll('[data-cn]').forEach(b=>b.onclick=()=>{const n=+b.dataset.cn;cDraft.nights=n;const s=cDraft.stays.slice(0,n);while(s.length<n)s.push('inn');cDraft.stays=s;render();});
  log.querySelectorAll('[data-cs]').forEach(b=>b.onclick=()=>{cDraft.stays[+b.dataset.cs]=b.dataset.v;render();});
  log.querySelectorAll('[data-cl]').forEach(b=>b.onclick=()=>{const v=b.dataset.cl,i=cDraft.likes.indexOf(v);if(i<0)cDraft.likes.push(v);else cDraft.likes.splice(i,1);render();});
  log.querySelectorAll('[data-cg]').forEach(b=>b.onclick=()=>{const v=b.dataset.cg,a=cDraft.go||(cDraft.go=[]),i=a.indexOf(v);if(i<0)a.push(v);else a.splice(i,1);cDraft.go=C_GO.filter(x=>a.includes(x));render();});
  const o=$('aiCpOther');if(o)o.oninput=()=>{cDraft.other=o.value.trim();};
  const ty=$('aiCpType');if(ty)ty.oninput=()=>{cDraft.typeText=ty.value.trim();const g=$('aiCpGo');if(g)g.disabled=!cReady(cDraft);};
  const g=$('aiCpGo');if(g)g.onclick=()=>{if(!cReady(cDraft))return;if(cDraft.type!=='stay'){cDraft.nights=0;cDraft.stays=[];}if(cDraft.type!=='other')cDraft.typeText='';if(!cDraft.likes.includes('その他'))cDraft.other='';
    const changed=!!S.concept;S.concept=cDraft;cDraft=null;if(changed&&S.view.length)S.view.push({k:'note',t:'旅のコンセプトを変更しました：'+cSummary(S.concept)});save();render();};
  const x=$('aiCpCancel');if(x)x.onclick=()=>{cDraft=null;render();};}
function render(){
  const log=$('aiLog');if(!log)return;
  if(freeOff()){log.dataset.cp='';log.innerHTML='<div class="ai-n">無料版の地図では、AI旅行プランナーは使えません。標準の地図に切り替えると使えます。</div><div class="ai-sug"><button type="button" id="aiToStd">標準の地図に切り替える</button></div>';$('aiToStd').onclick=()=>setBase('map');const sb=$('aiSend');if(sb)sb.disabled=true;return;}
  if(!getKey()&&!OPEN_TO_ALL){log.dataset.cp='';log.innerHTML='<div class="ai-n">使うにはアクセスキーが必要です。管理者から受け取ったリンクを開くか、右上の設定から入力してください。</div>';$('aiSet').classList.add('show');return;}
  if(!busy&&(cDraft||(!S.concept&&!S.view.length))){if(!cDraft)cDraft=cNew();const keep=log.dataset.cp==='1'?log.scrollTop:0;log.innerHTML=cFormHtml();log.dataset.cp='1';cBind(log);log.scrollTop=keep;const sb=$('aiSend');if(sb)sb.disabled=!S.concept;return;}
  log.dataset.cp='';   // 選び直しのたびに上へ戻さない（コンセプトの画面を開いた直後だけ先頭）
  const cs=S.concept?`<div class="ai-cs"><div><b>旅のコンセプト</b>：${esc(cSummary(S.concept))}</div><button type="button" id="aiCpEdit"${busy?' disabled':''}>変更</button></div>`:'';
  if(!S.view.length&&!busy){log.innerHTML=cs+'<div class="ai-a">行き先のご提案から行程づくりまで、お手伝いいたします。「箱根で日帰り旅行を組んで」のようにお送りいただければ、ルートまでお作りします。</div><div class="ai-sug">'+SUGGEST.map(s=>`<button type="button">${esc(s)}</button>`).join('')+'</div>';
    log.querySelectorAll('.ai-sug button').forEach(b=>b.onclick=()=>ask(b.textContent));const e=$('aiCpEdit');if(e)e.onclick=()=>{cDraft=cNew();render();};const sb=$('aiSend');if(sb)sb.disabled=false;return;}
  log.innerHTML=cs+S.view.map(v=>{
    if(v.k==='u')return `<div class="ai-u">${esc(v.t)}</div>`;
    if(v.k==='a')return `<div class="ai-a">${md(v.t)}</div>`;
    if(v.k==='t')return `<div class="ai-t">${esc(v.t)}</div>`;
    if(v.k==='e')return `<div class="ai-e">${esc(v.t)}</div>`;
    if(v.k==='ed')return `<div class="ai-ed"><b>行程を変更しました</b><ul>${v.items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><div class="ai-eb"><button type="button" data-undo="${v.u}"${undos[v.u]?'':' disabled'}>元に戻す</button><button type="button" data-show="1">行程を見る</button></div></div>`;
    if(v.k==='fl')return `<div class="ai-fl"><b>${esc(v.from)} → ${esc(v.to)}<small>${esc(flDay(v.q.date))}${v.q.ret?'〜'+esc(flDay(v.q.ret))+'・往復':'・片道'}・${v.q.adults+v.q.children}人</small></b>${v.items.map(x=>`<button type="button" data-fl="${x.id}"${S.flOn===x.id?' class="on"':''}><span>${x.out[0]} → ${x.out[1]}${x.in?' ／ '+x.in[0]+' → '+x.in[1]:''}<small>${esc(x.al)}${x.in?'':' '+esc(x.no)}・${Math.max(x.out[2],x.in?x.in[2]:0)?'乗継':'直行'}</small></span><em>¥${x.p.toLocaleString('ja-JP')}<small>${S.flOn===x.id?'行程に入れました':'行程に入れる'}</small></em></button>`).join('')}<button type="button" class="all" data-fls="${v.items[0].id}">すべての便を見る（${v.n}便）</button></div>`;
    if(v.k==='cards'){const old=Date.now()-(v.ts||0)>PHOTO_KEEP_MS;
      return '<div class="ai-cards">'+v.items.map(c=>`<div class="ai-card" role="button" tabindex="0" data-n="${c.n}"><span class="ai-ph${(c.photo&&!old)?'':' none'}">${(c.photo&&!old)?`<img loading="lazy" decoding="async" alt="" src="${esc(c.photo)}">`:''}<i>${c.n}</i></span><span class="ai-cn">${esc(c.name)}</span>${(c.attr&&!old)?`<span class="ai-at">写真：${c.attr.href?`<a href="${esc(c.attr.href)}" target="_blank" rel="noopener noreferrer">${esc(c.attr.name)}</a>`:esc(c.attr.name)}</span>`:''}</div>`).join('')+'</div>';}
    return `<div class="ai-n">${esc(v.t)}</div>`;}).join('')+(busy?'<div class="ai-t ai-dots" id="aiBusy">考えています</div>':'');
  log.querySelectorAll('[data-undo]').forEach(b=>b.onclick=()=>undo(b.dataset.undo));
  log.querySelectorAll('[data-fl]').forEach(b=>b.onclick=async()=>{if(busy||S.flOn===b.dataset.fl||!window.flightSearch)return;busy=true;b.disabled=true;try{await addFlight({flight_id:b.dataset.fl});}finally{busy=false;render();}});
  log.querySelectorAll('[data-fls]').forEach(b=>b.onclick=()=>{if(busy)return;close();flightSearch.ai.show(b.dataset.fls);});
  log.querySelectorAll('.ai-card img').forEach(img=>img.onerror=()=>{const ph=img.parentNode;img.remove();if(ph)ph.classList.add('none');});
  log.querySelectorAll('.ai-card').forEach(c=>{const go=e=>{if(e.target.closest('a'))return;const n=+c.dataset.n;if(!S.pins.some(p=>p.number===n))return;if(window.innerWidth<700)close();window.aiAdvisor.focus(n);};c.onclick=go;c.onkeydown=e=>{if(e.key==='Enter')go(e);};});
  log.querySelectorAll('[data-show]').forEach(b=>b.onclick=showRoute);
  {const e=$('aiCpEdit');if(e)e.onclick=()=>{if(busy)return;cDraft=cNew();render();};}
  log.scrollTop=log.scrollHeight;
  const sb=$('aiSend');if(sb)sb.disabled=busy;
}
function add(v){S.view.push(v);if(S.view.length>200)S.view=S.view.slice(-200);render();}
function setBusyText(t){const b=$('aiBusy');if(b)b.textContent=t;}
const flDay=s=>{const d=new Date(s+'T00:00:00');return (d.getMonth()+1)+'/'+d.getDate()+'（'+'日月火水木金土'[d.getDay()]+'）';};
function showRoute(){if(typeof selectTab==='function'&&typeof activeTab!=='undefined'&&activeTab!=='route')selectTab('route');const rs=$('routeSheet');if(rs)rs.classList.remove('collapsed');if(window.matchMedia('(max-width:767px)').matches)close();}

/* ---------- 依頼の前に付ける情報（<context>） ---------- */
function jstIso(d){const z=n=>String(n).padStart(2,'0');const j=new Date(d.getTime()+9*3600e3);return `${j.getUTCFullYear()}-${z(j.getUTCMonth()+1)}-${z(j.getUTCDate())}T${z(j.getUTCHours())}:${z(j.getUTCMinutes())}+09:00（${'日月火水木金土'[j.getUTCDay()]}）`;}
const r4=x=>Math.round(x*1e4)/1e4;
function quickPos(){return new Promise(res=>{
  if(!navigator.geolocation||!navigator.permissions||!navigator.permissions.query)return res(null);
  navigator.permissions.query({name:'geolocation'}).then(p=>{if(p.state!=='granted')return res(null);
    navigator.geolocation.getCurrentPosition(q=>res({lat:q.coords.latitude,lng:q.coords.longitude}),()=>res(null),{enableHighAccuracy:false,maximumAge:600000,timeout:4000});}).catch(()=>res(null));});}
async function originNow(){
  if(points.length&&!(points.length===1&&points[0].role==='dest'))return {name:points[0].label||'行程の出発地',lat:points[0].lat,lng:points[0].lng,src:'行程の出発地'};
  const p=await quickPos();if(p)return {name:'現在地',lat:p.lat,lng:p.lng,src:'現在地'};
  const c=map.getCenter();return {name:'地図の中心',lat:c.lat(),lng:c.lng(),src:'地図の中心'};
}
function itinLines(){
  if(!points.length)return ['なし'];
  const roles=computePointRoles(),dv=($('depTime')||{}).value||'';
  const out=[`出発日時 ${dv||'未設定'}（${timeMode==='arrive'?'最後の目的地への到着時刻を指定':'出発時刻を指定'}）`];
  points.forEach((p,i)=>out.push(`${i} ${roles[i]} ${p.label||(p.lat.toFixed(4)+', '+p.lng.toFixed(4))}${(i>0&&i<points.length-1&&p.stay)?`（滞在${p.stay}分）`:''}${p.fly&&points[i+1]?`（ここから次の地点まで飛行機：${p.fly.n} ${p.fly.d.replace('T',' ')}→${p.fly.a.replace('T',' ')}）`:''}`));
  return out;
}
async function buildContext(){
  ctxOrigin=await originNow();
  const c=map.getCenter(),b=map.getBounds();let rad=10;
  if(b&&google.maps.geometry){rad=Math.max(1,Math.round(google.maps.geometry.spherical.computeDistanceBetween(c,b.getNorthEast())/1000));}
  const it=itinLines();
  const pins=S.pins.length?S.pins.map(p=>`${circ(p.number)} ${p.name}（place_id: ${p.place_id}）`).join('\n  '):'なし';
  const sp=savedPinLines();
  return `<context>\ncurrent_datetime: ${jstIso(new Date())}\n${cContext()}origin: ${ctxOrigin.name}（${r4(ctxOrigin.lat)}, ${r4(ctxOrigin.lng)}）［${ctxOrigin.src}］\nmap_view: 中心（${r4(c.lat())}, ${r4(c.lng())}）半径約${rad}km\nitinerary: ${it.length===1?it[0]:'\n  '+it.join('\n  ')}\nexisting_pins: ${S.pins.length?'\n  '+pins:'なし'}\nsaved_pins: ${sp.length?'\n  '+sp.join('\n  '):'なし'}\n</context>\n`;
}
// ユーザーが地図に保存しているピン（tabi_pins・表示中のものだけ）。place_id「pin_…」で行程・所要時間・ピンにも使えるよう S.reg に入れる
const SAVED_MAX=30;
function savedPinLines(){
  if(typeof savedPins==='undefined'||!Array.isArray(savedPins))return [];
  const vis=savedPins.filter(p=>p&&p.visible!==false&&isFinite(p.lat)&&isFinite(p.lng));
  const cut=(v,n)=>String(v||'').replace(/[\s<>]+/g,' ').trim().slice(0,n);
  const out=vis.slice(0,SAVED_MAX).map(p=>{
    const id='pin_'+String(p.id).replace(/[^\w-]/g,'').slice(0,24),lb=cut(typeof labelText==='function'?labelText(p):p.name,30)||'地点',nm=cut(p.name,30);
    S.reg[id]={place_id:id,name:lb,lat:+p.lat,lng:+p.lng,addr:cut(p.sub,60)};
    return `${lb}${nm&&nm!==lb?'（名称：'+nm+'）':''}｜${cut(p.sub,30)||'住所なし'}｜${r4(+p.lat)}, ${r4(+p.lng)}（place_id: ${id}）`;});
  if(vis.length>SAVED_MAX)out.push(`ほか${vis.length-SAVED_MAX}件（省略）`);
  return out;
}
function circ(n){return n>=1&&n<=20?String.fromCharCode(0x245F+n):'('+n+')';}

/* ---------- 中継の呼び出し ---------- */
class ApiErr extends Error{}
async function callApi(){
  let r;
  try{r=await fetch(apiBase()+'/api/v1/advise',{method:'POST',headers:Object.assign({'Content-Type':'application/json'},getKey()?{Authorization:'Bearer '+getKey()}:{}),body:JSON.stringify({messages:S.msgs})});}
  catch(e){throw new ApiErr('AIに接続できませんでした。通信状態を確かめて、もう一度送ってください。');}
  const j=await r.json().catch(()=>({}));
  if(r.ok)return j;
  const code=j.error||'';
  if(r.status===401)throw new ApiErr(code==='key_required'?'アクセスキーを設定してください（右上の設定）。':'アクセスキーが違うか、取り消されています。');
  if(code==='daily_limit')throw new ApiErr('今日の利用回数の上限に達しました。明日また使えます。');
  if(code==='daily_budget')throw new ApiErr('今日のAIの利用枠を使い切りました。明日また使えます。');
  if(code==='too_large'||code==='bad_request'||code==='upstream_bad_request')throw new ApiErr('会話が長くなりすぎたか、形式が合いませんでした。「新しい相談」から始め直してください。');
  throw new ApiErr('AIが一時的に使えません。少し待ってから、もう一度送ってください。');
}

async function ask(text){
  if(busy)return;if(!getKey()&&!OPEN_TO_ALL){render();return;}
  busy=true;add({k:'u',t:text});
  const mark=S.msgs.length;
  try{
    const ctx=await buildContext();
    S.msgs.push({role:'user',content:ctx+text});
    for(let i=0;i<MAX_LOOP;i++){
      const r=await callApi();
      const content=Array.isArray(r.content)?r.content:[];
      if(r.off_topic){   // 旅行と関係ない相談：決まった返答だけを出し、会話には残さない
        S.msgs.length=mark;const t=content.filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();if(t)add({k:'a',t});break;}
      S.msgs.push({role:'assistant',content});
      const txt=content.filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();
      if(txt)add({k:'a',t:txt});
      if(r.stop_reason==='tool_use'){
        const uses=content.filter(b=>b.type==='tool_use');
        S.msgs.push({role:'user',content:await runTools(uses)});
        continue;
      }
      if(r.stop_reason==='refusal')add({k:'e',t:'この相談にはお答えできません。内容を変えて送ってください。'});
      else if(r.stop_reason==='max_tokens')add({k:'e',t:'回答が長くなったため、途中で止まりました。'});
      break;
    }
  }catch(e){
    S.msgs.length=mark;   // 途中で失敗した依頼は会話から外す（次の依頼を正しい形で送るため）
    add({k:'e',t:e instanceof ApiErr?e.message:'エラーが起きました。もう一度送ってください。'});
    if(!(e instanceof ApiErr))console.warn('ai',e);
  }finally{if(pendingFl){pendingFl.slice(-3).forEach(add);pendingFl=null;}if(pendingCards){add(pendingCards);pendingCards=null;}busy=false;save();render();}
}

/* ---------- ツールの実行 ---------- */
const TOOL_LABEL={search_places:'施設を検索',get_drive_times:'所要時間を確認',place_pins:'地図にピンを立てる',get_itinerary:'行程を確認',edit_itinerary:'行程を編集',search_flights:'飛行機の便を検索',add_flight:'便を行程に入れる',remove_flight:'便を外す'};
async function runTools(uses){
  // 検索と所要時間は同時に、地図・行程を変えるものは順番に実行する
  let chain=Promise.resolve();
  const jobs=uses.map(u=>{
    const run=()=>{setBusyText(TOOL_LABEL[u.name]||'確認');return execTool(u.name,u.input||{}).then(
      out=>({type:'tool_result',tool_use_id:u.id,content:JSON.stringify(out.error?{error:out.error}:out),...(out.error?{is_error:true}:{})}),
      e=>({type:'tool_result',tool_use_id:u.id,content:JSON.stringify({error:String(e&&e.message||e)}),is_error:true}));};
    if(u.name==='search_places'||u.name==='get_drive_times'||u.name==='search_flights')return run();
    const p=chain.then(run);chain=p.catch(()=>{});return p;});
  const res=await Promise.all(jobs);
  const qs=uses.filter(u=>u.name==='search_places').map(u=>String((u.input||{}).query||'')).filter(Boolean);
  if(qs.length)add({k:'t',t:'検索：'+qs.join('、')});
  if(uses.some(u=>u.name==='get_drive_times'))add({k:'t',t:'所要時間を確認しました'});
  if(uses.some(u=>u.name==='search_flights'))add({k:'t',t:'飛行機の便を検索しました'});
  return res;
}
async function execTool(name,inp){
  if(freeOff())return {error:'無料版の地図に切り替わったため、調べられません'};
  if(window.flightSearch&&(/"air_[A-Z]{3}"/.test(JSON.stringify(inp))))await flightSearch.ready().catch(()=>{});   // 空港（air_HND など）の位置
  switch(name){
    case 'search_places':return searchPlaces(inp);
    case 'get_drive_times':return driveTimes(inp);
    case 'place_pins':return placePins(inp);
    case 'get_itinerary':return getItinerary();
    case 'edit_itinerary':return editItinerary(inp);
    case 'search_flights':return searchFlights(inp);
    case 'add_flight':return addFlight(inp);
    case 'remove_flight':return removeFlight(inp);
  }
  return {error:'知らないツールです'};
}
// 無料版の地図では使わない（場所の検索・写真・所要時間がどれも Google の結果のため）。会話とピンは、標準の地図に戻すと元に戻る
const freeOff=()=>typeof freeMap==='function'&&freeMap();
const okLL=p=>p&&isFinite(p.lat)&&isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
function straightKm(a,b){const R=6371,t=Math.PI/180,dl=(b.lat-a.lat)*t,dn=(b.lng-a.lng)*t;const h=Math.sin(dl/2)**2+Math.cos(a.lat*t)*Math.cos(b.lat*t)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
function resolvePlace(id){if(id==='origin'||id==null||id==='')return ctxOrigin?{place_id:'origin',name:ctxOrigin.src==='現在地'?'現在地':ctxOrigin.name,lat:ctxOrigin.lat,lng:ctxOrigin.lng}:null;if(/^air_[A-Z]{3}$/.test(id)&&window.flightSearch)return flightSearch.ai.place(id.slice(4));return S.reg[id]||null;}

function fillPhoto(pid,card){if(typeof placesSvc==='undefined'||!placesSvc||!pid)return;
  try{placesSvc.getDetails({placeId:pid,fields:['photos']},(r,st)=>{const ph=r&&r.photos&&r.photos[0];if(!ph||!ph.getUrl)return;
    const url=ph.getUrl({maxWidth:480}),attr=photoAttr(ph.html_attributions);if(S.reg[pid]){S.reg[pid].photo=url;S.reg[pid].attr=attr;}card.photo=url;card.attr=attr;save();if(!busy)render();});}catch(e){}}
// 写真の撮影者（Googleの html_attributions）を、名前と https のリンクだけ取り出す
function photoAttr(list){const h=Array.isArray(list)&&list[0];if(!h)return null;try{const d=new DOMParser().parseFromString(String(h),'text/html');const a=d.querySelector('a');const name=(d.body.textContent||'').trim().slice(0,60);const href=a&&/^https:\/\//.test(a.getAttribute('href')||'')?a.getAttribute('href'):'';return name?{name,href}:null;}catch(e){return null;}}
function searchPlaces(inp){return new Promise(res=>{
  const q=String(inp.query||'').trim().slice(0,120);if(!q)return res({error:'query が空です'});
  if(typeof placesSvc==='undefined'||!placesSvc)return res({error:'施設検索を使えません（Googleのキーが未設定）'});
  const near=okLL(inp.near)?inp.near:ctxOrigin;const rad=Math.min(50,Math.max(1,+inp.radius_km||50))*1000;
  const req={query:q,language:'ja'};if(near){req.location=new google.maps.LatLng(near.lat,near.lng);req.radius=rad;}
  placesSvc.textSearch(req,(r,s)=>{
    const SS=google.maps.places.PlacesServiceStatus;
    if(s===SS.ZERO_RESULTS)return res({results:[]});
    if(s!==SS.OK||!r)return res({error:'検索に失敗しました（'+s+'）'});
    res({results:r.slice(0,5).map(p=>{const lat=p.geometry.location.lat(),lng=p.geometry.location.lng();
      S.reg[p.place_id]={place_id:p.place_id,name:p.name,lat,lng,addr:p.formatted_address||''};
      const ph=p.photos&&p.photos[0];if(ph&&ph.getUrl)try{S.reg[p.place_id].photo=ph.getUrl({maxWidth:480});S.reg[p.place_id].attr=photoAttr(ph.html_attributions);}catch(e){}   // 写真は画面のカードにだけ使う（AIには渡さない）
      const o={place_id:p.place_id,name:p.name,address:(p.formatted_address||'').replace(/^日本、?〒?[\d-]*\s*/,''),lat:r4(lat),lng:r4(lng),business_status:p.business_status||'UNKNOWN'};
      if(p.rating)o.rating=p.rating;if(p.user_ratings_total)o.ratings_count=p.user_ratings_total;
      if(p.types){const PRI=['lodging','campground','rv_park','spa','tourist_attraction','park','museum','restaurant'],k=t=>{const i=PRI.indexOf(t);return i<0?99:i;};o.types=p.types.filter(t=>t!=='point_of_interest'&&t!=='establishment').sort((a,b)=>k(a)-k(b)).slice(0,5);}   // 宿泊施設などの大事な種類が切り捨てられないよう先に並べる
      if(ctxOrigin)o.straight_km_from_origin=Math.round(straightKm(ctxOrigin,{lat,lng})*10)/10;
      return o;})});
  });});}

async function driveTimes(inp){
  const o=resolvePlace(inp.origin_place_id);if(!o)return {error:'出発地が分かりません（place_id を確かめてください）'};
  const ids=(Array.isArray(inp.destination_place_ids)?inp.destination_place_ids:[]).slice(0,10);
  const dests=[],unknown=[];ids.forEach(id=>{const p=resolvePlace(id);if(p)dests.push(p);else unknown.push(id);});
  if(!dests.length)return {error:'所要時間を調べる場所がありません（search_places で取得した place_id を使ってください）',unknown_place_ids:unknown};
  const key=typeof cfgKey==='function'?cfgKey('gmap'):'';if(!key)return {error:'所要時間を取得できません（Googleのキーが未設定）'};
  const wp=p=>({waypoint:{location:{latLng:{latitude:p.lat,longitude:p.lng}}}});
  const r=await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix',{method:'POST',
    headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':'originIndex,destinationIndex,duration,distanceMeters,condition'},
    body:JSON.stringify({origins:[wp(o)],destinations:dests.map(wp),travelMode:'DRIVE',routingPreference:'TRAFFIC_AWARE',languageCode:'ja'})});
  const j=await r.json().catch(()=>null);
  if(!r.ok||!Array.isArray(j))return {error:'所要時間を取得できませんでした'};
  const out=dests.map(d=>({place_id:d.place_id,name:d.name,minutes:null,km:null}));
  j.forEach(x=>{const k=x.destinationIndex||0;if(!out[k])return;if(x.condition&&x.condition!=='ROUTE_EXISTS'){out[k].note='車で行けるルートが見つかりません';return;}
    out[k].minutes=Math.round(parseDur(x.duration)/60);out[k].km=Math.round((x.distanceMeters||0)/100)/10;});
  const res={from:o.name,departure:'今出発した場合',results:out};if(unknown.length)res.unknown_place_ids=unknown;return res;
}

/* ---------- ピン ---------- */
function pinIcon(){return {path:google.maps.SymbolPath.CIRCLE,scale:13,fillColor:'#7c3aed',fillOpacity:1,strokeColor:'#fff',strokeWeight:2.5};}
function clearPins(){pinMarkers.forEach(m=>m.setMap(null));pinMarkers=[];}
function layerSync(){if(typeof renderLayerPanel==='function')try{renderLayerPanel();}catch(e){}}
function removePin(n){const k=S.pins.length;S.pins=S.pins.filter(p=>p.number!==n);if(S.pins.length===k)return;save();drawPins();if(typeof infoWindow!=='undefined'&&infoWindow)try{infoWindow.close();}catch(e){}}
function clearAllPins(){if(!S.pins.length)return;S.pins=[];save();drawPins();}
// AIのピンを、ふつうの保存ピン（tabi_pins）として残す。AIのピンは地図から外す
function keepPin(n){const p=S.pins.find(x=>x.number===n);if(!p||typeof addSavedPin!=='function')return;
  const kept=addSavedPin({name:p.name,lat:p.lat,lng:p.lng,sub:p.addr||''});if(!kept)return;
  removePin(n);if(typeof showStatus==='function'){showStatus('ピンを残しました（レイヤーの「ピン」に入ります）',false);if(typeof hideStatusLater==='function')hideStatusLater();}}
window.aiAdvisor={limits:async()=>{const r=await fetch(apiBase()+'/api/v1/me',{headers:getKey()?{Authorization:'Bearer '+getKey()}:{}}),j=await r.json();if(!r.ok||!j.limits)throw new Error('limits');return j;},refreshBtn:()=>{makeBtn();render();},pins:()=>freeOff()?[]:S.pins.map(p=>({number:p.number,name:p.name,addr:p.addr||''})),mapChanged:()=>{drawPins();if(!freeOff()){const sb=$('aiSend');if(sb)sb.disabled=busy;}render();},markers:()=>freeOff()?[]:S.pins.map((p,i)=>({name:p.number+'. '+p.name,objs:[pinMarkers[i]]})),remove:removePin,clear:clearAllPins,keep:keepPin,
  focus:n=>{const i=S.pins.findIndex(p=>p.number===n);if(i<0||!pinMarkers[i])return;map.panTo(pinMarkers[i].getPosition());if(map.getZoom()<13)map.setZoom(13);google.maps.event.trigger(pinMarkers[i],'click');}};
function drawPins(){
  clearPins();if(typeof map==='undefined'||!map||!window.google||freeOff())return;
  S.pins.forEach(p=>{const m=new google.maps.Marker({position:{lat:p.lat,lng:p.lng},map,icon:pinIcon(),zIndex:2000+p.number,title:p.name,
      label:{text:String(p.number),color:'#fff',fontWeight:'800',fontSize:'13px'}});
    if(typeof zoomPin==='function')zoomPin(m);   // 引きの縮尺では小さく（本体と共通）
    m.addListener('click',()=>{const e=encodeURIComponent(p.name);
      const html=`<div class="popup"><h3>${circ(p.number)} ${esc(p.name)}</h3>${p.note?`<div class="meta">${esc(p.note)}</div>`:''}${p.addr?`<div class="meta">${esc(p.addr)}</div>`:''}<div class="meta" style="color:var(--muted);font-size:11px;">AI旅行プランナーの提案</div>${typeof routeActionsHtml==='function'?routeActionsHtml(p.lat,p.lng,p.name):''}<div class="links"><button class="dest" onclick="window.aiAdvisor.keep(${p.number})">ピンを残す</button>${typeof circleIsoBtns==='function'?circleIsoBtns(p.lat,p.lng,p.name):''}</div></div>`;
      if(typeof openInfo==='function')openInfo(m,html);});
    pinMarkers.push(m);});
  layerSync();
}
function placePins(inp){
  const pins=Array.isArray(inp.pins)?inp.pins.slice(0,8):[];const bad=[];const next=[];
  pins.forEach(p=>{const r=S.reg[p.place_id];const n=parseInt(p.number,10);if(!r||!(n>=1&&n<=20)){bad.push(p.place_id);return;}
    next.push({number:n,place_id:p.place_id,name:String(p.name||r.name).slice(0,40),note:String(p.note||'').slice(0,60),lat:r.lat,lng:r.lng,addr:(r.addr||'').replace(/^日本、?〒?[\d-]*\s*/,'')});});
  if(!next.length)return Promise.resolve({error:'ピンを立てられる場所がありません（search_places で取得した place_id を使ってください）',unknown_place_ids:bad});
  if(inp.mode==='add'){const nums=new Set(next.map(p=>p.number));S.pins=S.pins.filter(p=>!nums.has(p.number)).concat(next);}else S.pins=next;
  S.pins.sort((a,b)=>a.number-b.number);drawPins();
  const cards=next.map(p=>{const r=S.reg[p.place_id]||{};return {n:p.number,name:p.name,photo:r.photo||'',attr:r.attr||null};});
  pendingCards={k:'cards',ts:Date.now(),items:cards};   // 写真カードは、AIの答えの下に出す
  cards.forEach((c,i)=>{if(c.photo)return;const pid=next[i].place_id;fillPhoto(pid,c);});   // 前の版で検索した場所など、写真の記録がない場所は写真だけ取り直す
  const bb=new google.maps.LatLngBounds();S.pins.forEach(p=>bb.extend(p));if(ctxOrigin&&ctxOrigin.src!=='地図の中心')bb.extend(ctxOrigin);
  map.fitBounds(bb,{top:90,bottom:window.matchMedia('(max-width:767px)').matches?Math.round(window.innerHeight*0.72)-(($('spBar')||{}).offsetHeight||0):40,left:40,right:window.matchMedia('(max-width:767px)').matches?40:430});
  add({k:'t',t:`地図にピンを立てました（${S.pins.length}か所）`});
  const out={ok:true,pins_on_map:S.pins.map(p=>({number:p.number,name:p.name}))};if(bad.length)out.unknown_place_ids=bad;return Promise.resolve(out);
}

/* ---------- 行程 ---------- */
function itinState(){const roles=computePointRoles();
  return points.map((p,i)=>({index:i,role:roles[i],name:p.label||(p.lat.toFixed(4)+', '+p.lng.toFixed(4)),stay_minutes:(i>0&&i<points.length-1)?(p.stay||0):undefined,...(p.fly&&points[i+1]?{flight_to_next:p.fly.n+' '+p.fly.d.replace('T',' ')+'→'+p.fly.a.replace('T',' ')}:{})}));}
const flState=()=>{try{const a=window.flightSearch?flightSearch.ai.state():[];return a.length?{flights:a}:{};}catch(e){return {};}};
function timetable(){
  const box=$('itinerary');if(!box||!lastLegs||!lastLegs.length||points.length<2)return null;
  const rows=[];box.querySelectorAll('.sch-row').forEach(r=>{
    // 発時刻は入力欄なので、値を文字に置き換えてから読む
    const parts=[...r.querySelectorAll('.sch-t,.sch-badge,.sch-label')].map(el=>{const c=el.cloneNode(true),ins=el.querySelectorAll('input');c.querySelectorAll('input').forEach((ci,k)=>ci.replaceWith(document.createTextNode((ins[k]&&ins[k].value)||'')));return c.textContent.replace(/\s+/g,' ').trim();});
    const line=parts.length?parts.join(' '):r.textContent.replace(/\s+/g,' ').trim();if(line)rows.push(line.slice(0,90));});
  return rows.slice(0,80);
}
function routeSummary(){
  if(lastDistanceKm==null||points.length<2)return null;
  const dv=($('depTime')||{}).value||'';const out={distance_km:Math.round(lastDistanceKm*10)/10,timetable:timetable()};
  if(lastDurationSec!=null)out.drive_minutes=Math.round((lastDurationSec-(typeof flySecAll==='function'?flySecAll():0))/60);
  if(typeof getEffDep==='function'){const d=getEffDep();out.departure=jstIso(d).slice(0,16).replace('T',' ');}
  out.time_setting=`${dv}（${timeMode==='arrive'?'到着時刻を指定':'出発時刻を指定'}）`;
  return out;
}
function getItinerary(){return Promise.resolve({points:itinState(),route:routeSummary(),...flState()});}
/* 飛行機：さがす・行程に入れる・外す（中身は flight-search.js の ai） */
const noFly=()=>window.flightSearch&&flightSearch.ai?null:{error:'飛行機の検索を使えません'};
async function searchFlights(inp){const n=noFly();if(n)return n;const r=await flightSearch.ai.search(inp);if(r._ui){if(r._ui.items.length)(pendingFl=pendingFl||[]).push(Object.assign({k:'fl',n:r.found},r._ui,{items:r._ui.items.slice(0,5)}));delete r._ui;}return r;}
function flUndo(before,u,items){const k='u'+(++undoSeq);undos[k]=Object.assign(before,{fl:u});add({k:'ed',items,u:k});}
async function addFlight(inp){const n=noFly();if(n)return n;
  const before=snap(),prevLegs=lastLegs,r=await flightSearch.ai.add(String(inp.flight_id||''));if(r.error)return r;
  S.flOn=String(inp.flight_id);flUndo(before,r.undo,[`航空便（${r.title} ${r.date}）を行程に${r.old?'入れ替え':'追加'}`]);
  const ok=await waitRoute(prevLegs,20000);if(typeof persistState==='function')persistState();
  const st=flState().flights||[],me=st.find(f=>f.flight_key===r.key)||{},lk=me.linked_to_route||{};
  const out={ok:true,added:me,points:itinState(),route:ok?routeSummary():null};
  if(!lk.outbound||lk.inbound===false)out.note='便の一部が行程につながっていません（'+(!lk.outbound?'行き':'帰り')+'）。行程に、着いた先の立ち寄り先と、出発地への戻りが入っているか確かめてください。';
  return out;}
async function removeFlight(inp){const n=noFly();if(n)return n;await flightSearch.ready().catch(()=>{});
  const before=snap(),prevLegs=lastLegs,r=flightSearch.ai.remove(inp.flight_key);if(!r)return {error:'flight_key が分かりません',...flState()};
  S.flOn=null;flUndo(before,r.undo,[`航空便（${r.title}）を外す`]);const ok=points.length>1&&await waitRoute(prevLegs,20000);if(typeof persistState==='function')persistState();
  return {ok:true,points:itinState(),route:ok?routeSummary():null,...flState()};}

function snap(){return {pts:JSON.parse(JSON.stringify(points)),dep:($('depTime')||{}).value||'',man:depTimeManual,mode:timeMode};}
function restore(s){
  if(s.fl&&window.flightSearch&&flightSearch.ai){flightSearch.ai.undo(s.fl);S.flOn=null;}
  points=s.pts;const dt=$('depTime');if(dt)dt.value=s.dep;depTimeManual=s.man;timeMode=s.mode;
  if(typeof updateTimeModeUI==='function')updateTimeModeUI();renderPoints();computeRoute();if(typeof persistState==='function')persistState();
}
function waitRoute(prev,ms){return new Promise(res=>{const t0=Date.now();(function tick(){
  if(points.length<2)return res(false);
  if(lastLegs!==prev&&lastLegs&&lastLegs.length)return setTimeout(()=>res(true),150);
  if(Date.now()-t0>ms)return res(false);setTimeout(tick,200);})();});}

async function editItinerary(inp){
  const ops=Array.isArray(inp.operations)?inp.operations.slice(0,20):[];if(!ops.length)return {error:'operations が空です'};
  const before=snap();const work=JSON.parse(JSON.stringify(points));let dep=before.dep,mode=before.mode,timeSet=false,cleared=false;const items=[];
  const nm=p=>p.label||'地点';
  const fail=(i,msg)=>({error:`operations[${i}]（${ops[i].op}）：${msg}。行程は変えていません。`,itinerary:itinState()});
  for(let i=0;i<ops.length;i++){const o=ops[i]||{};const idx=o.index,pos=o.position;
    const inRange=(k,len)=>Number.isInteger(k)&&k>=0&&k<len;
    switch(o.op){
      case 'add':{const p=resolvePlace(o.place_id);if(!p)return fail(i,'place_id が分かりません（search_places で取得したもの、existing_pins のもの、または "origin" を使ってください）');
        const np={lat:+(+p.lat).toFixed(6),lng:+(+p.lng).toFixed(6),label:p.name,stay:Math.max(0,Math.min(600,parseInt(o.stay_minutes,10)||0))};if(o.role==='via'||o.role==='dest'||o.role==='lodge')np.role=o.role;if(np.role==='lodge')np.stay=0;   // 宿泊地は翌朝9時発（本体の既定）
        const at=Number.isInteger(pos)?Math.max(0,Math.min(work.length,pos)):work.length;work.splice(at,0,np);
        items.push(`${np.label}を${at===0?'出発地':np.role==='lodge'?'宿泊地として行程の'+at+'番目':'行程の'+at+'番目'}に追加`+(np.stay?`（滞在${np.stay}分）`:''));break;}
      case 'remove':{if(!inRange(idx,work.length))return fail(i,'index が行程の範囲外です');const [x]=work.splice(idx,1);items.push(nm(x)+'を外す');break;}
      case 'move':{if(!inRange(idx,work.length)||!Number.isInteger(pos)||pos<0||pos>=work.length)return fail(i,'index か position が範囲外です');const [x]=work.splice(idx,1);work.splice(pos,0,x);items.push(`${nm(x)}を${pos}番目へ移動`);break;}
      case 'set_stay':{if(!inRange(idx,work.length))return fail(i,'index が行程の範囲外です');const m=parseInt(o.stay_minutes,10);if(!(m>=0&&m<=600))return fail(i,'stay_minutes は0〜600');work[idx].stay=m;work[idx].depOv=null;items.push(`${nm(work[idx])}の滞在を${m}分に`);break;}
      case 'set_role':{if(!inRange(idx,work.length))return fail(i,'index が行程の範囲外です');if(o.role!=='via'&&o.role!=='dest'&&o.role!=='lodge')return fail(i,'role は via・dest・lodge のどれか');work[idx].role=o.role;if(o.role==='lodge'){work[idx].stay=0;work[idx].depOv=null;}items.push(`${nm(work[idx])}を${o.role==='via'?'経由地':o.role==='lodge'?'宿泊地':'目的地'}に`);break;}
      case 'set_time':{const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(o.datetime||''));if(!m)return fail(i,'datetime は YYYY-MM-DDTHH:MM');
        if(o.time_mode&&o.time_mode!=='depart'&&o.time_mode!=='arrive')return fail(i,'time_mode は depart か arrive');
        dep=o.datetime;if(o.time_mode)mode=o.time_mode;timeSet=true;items.push(`${mode==='arrive'?'到着':'出発'}を${+m[2]}/${+m[3]} ${m[4]}:${m[5]}に`);break;}
      case 'clear':{work.length=0;cleared=true;items.push('行程を空に');break;}
      default:return fail(i,'知らない op です');
    }
  }
  if(work.length>27)return {error:'地点が多すぎます（27か所まで）。行程は変えていません。',itinerary:itinState()};
  const prevLegs=lastLegs;
  if(cleared&&window.flightSearch&&flightSearch.ai){await flightSearch.ready().catch(()=>{});const r=flightSearch.ai.dropAll();if(r.titles.length){before.fl=r.undo;S.flOn=null;items.push('航空便（'+r.titles.join('・')+'）を外す');}}   // 行程を空にするときは、前に入れた便も外す
  points=work;if(timeSet){const dt=$('depTime');if(dt)dt.value=dep;depTimeManual=true;timeMode=mode;if(typeof updateTimeModeUI==='function')updateTimeModeUI();}
  renderPoints();computeRoute();if(typeof persistState==='function')persistState();
  const u='u'+(++undoSeq);undos[u]=before;add({k:'ed',items,u});
  const ok=await waitRoute(prevLegs,20000);
  if(typeof persistState==='function')persistState();
  const out={ok:true,changes:items,points:itinState(),route:ok?routeSummary():null,...flState()};
  if(points.length>=2&&!ok)out.note='ルートの計算が終わっていないか、失敗しました。到着時刻は画面の行程で確認してください。';
  if(points.length===1)out.note='地点が1つだけなので、ルートはまだありません。';
  return out;
}
function undo(u){const s=undos[u];if(!s||busy)return;delete undos[u];restore(s);add({k:'n',t:'行程を元に戻しました。'});}

/* ---------- 起動 ---------- */
function boot(){
  dropOld();buildUi();
  // 地図ができたらピンを描き直す
  (function wait(n){if(typeof map!=='undefined'&&map&&window.google&&google.maps&&google.maps.Marker){drawPins();return;}if(n<200)setTimeout(()=>wait(n+1),150);})(0);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
