/* ===== 行程表への書き込み（ドライブ版の行程表の画面で使う） =====
   用紙の上に、手書き（細いペン・太いペン・マーカー）・消しゴム・テキスト・付箋・写真を重ねる。印刷・PDFにもそのまま出る。
   ・位置はmm（用紙の左上から）で持つので、用紙をA4/B5に変えても同じページの同じあたりに残る
   ・書いたものはこの画面の中だけ（閉じると消える）。どこにも送らない
   ・写真は長辺1200pxに縮めて描き直す（撮影場所などの付加情報は残らない） */
(function(){
'use strict';
const PENS={thin:{l:'細いペン',w:.45,o:1},thick:{l:'太いペン',w:1.3,o:1},marker:{l:'マーカー',w:5,o:.35}},ER=3.2;
const COLS=['#1d1d1f','#e03131','#1971c2','#2b8a3e','#f08c00','#ffd43b','#e64980','#a3d8ea','#00a9bc'];   // 末尾の青2色＝ホリゾンブルー・ブルードゥコートダジュール
const COL_NAME={'#a3d8ea':'ホリゾンブルー','#00a9bc':'ブルードゥコートダジュール'};
/* 書体（Google Fonts の日本語フォントはいずれも SIL Open Font License 1.1＝商用利用・埋め込み可） */
const FONTS={sans:['ゴシック','"Hiragino Sans","Noto Sans JP",sans-serif'],serif:['明朝','"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif'],
  maru:['丸ゴシック','"Zen Maru Gothic",sans-serif','Zen+Maru+Gothic:wght@500;700'],klee:['手書き風（鉛筆）','"Klee One",cursive','Klee+One:wght@400;600'],
  yomogi:['手書き風（ペン）','"Yomogi",cursive','Yomogi'],kure:['手書き風（筆ペン）','"Zen Kurenaido",cursive','Zen+Kurenaido'],pop:['手書き風（丸文字）','"Hachi Maru Pop",cursive','Hachi+Maru+Pop']};
const fontLd={};function useFont(k){const f=FONTS[k];if(!f||!f[2]||fontLd[k])return;fontLd[k]=1;const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+f[2]+'&display=swap';document.head.appendChild(l);}
const NOTE_COLS=['#fff3a3','#ffd8b8','#ffc9d6','#d6ccff','#c5e4ff','#c9f2d3'];
const sv=d=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';
const IC={
  hand:sv('<path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V13c0 4-2.5 7-6.5 7-2.6 0-4-1.3-5.4-3.5L3.3 13a1.5 1.5 0 0 1 2.5-1.6L8 14"/>'),
  thin:sv('<path d="M5 19 16.5 7.5"/><path d="m15 6 3-3 3 3-3 3z"/>'),thick:sv('<path d="M5.5 18.5 15 9" stroke-width="3.6"/><path d="m14.5 6.5 3-3 3 3-3 3z"/>'),
  marker:sv('<path d="M4 20h7" stroke-width="3.2" opacity=".5"/><path d="m9.5 14.5 7.8-9.3a1.6 1.6 0 0 1 2.3-.2l.4.4a1.6 1.6 0 0 1-.1 2.3l-9.3 7.8z"/><path d="m9.5 14.5-1.8 3.2 3.2-1.8"/>'),
  eraser:sv('<path d="m9.5 19.5-5-5a1.8 1.8 0 0 1 0-2.5l7.5-7.5a1.8 1.8 0 0 1 2.5 0l5 5a1.8 1.8 0 0 1 0 2.5l-7.5 7.5z"/><path d="m7.5 9.5 7 7M9.5 19.5H20"/>'),
  text:sv('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'),note:sv('<path d="M5 4.5h14v9.5l-5.5 5.5H5z"/><path d="M19 14h-5.5v5.5"/>'),
  photo:sv('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="m4 17.5 5-5 4 4 3-3 4.5 4.5"/>'),
  undo:sv('<path d="M8.5 5 4 9.5 8.5 14"/><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-3"/>'),
  trash:sv('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/>')};
let mode=null,col=COLS[0],mkCol=COLS[5];
let strokes=[],objs=[];const IMG={};   // 手書きの線／テキスト・付箋・写真（写真の中身は IMG に id で持つ）
let hist=[],sel=null,nAdd=0;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const r1=v=>Math.round(v*100)/100;
const P=()=>{const s=document.querySelector('.sheet');return s?{w:parseFloat(s.style.width)||210,h:(parseFloat((s.style.height.match(/[\d.]+mm/)||['297'])[0]))}:{w:210,h:297};};
const sheets=()=>[].slice.call(document.querySelectorAll('#doc .sheet'));
const snap=()=>JSON.stringify({strokes,objs});
function save(){const s=snap();if(hist[hist.length-1]===s)return;hist.push(s);if(hist.length>80)hist.shift();bar();}
function undo(){if(hist.length<2)return;hist.pop();const o=JSON.parse(hist[hist.length-1]);strokes=o.strokes;objs=o.objs;sel=null;render();bar();}

/* ---------- 線 ---------- */
function penPath(p){const n=p.length,f=v=>Math.round(v*100)/100;if(n<4)return 'M'+f(p[0])+' '+f(p[1])+'l0 .01';
  let d='M'+f(p[0])+' '+f(p[1]);for(let i=2;i<n-2;i+=2)d+='Q'+f(p[i])+' '+f(p[i+1])+' '+f((p[i]+p[i+2])/2)+' '+f((p[i+1]+p[i+3])/2);return d+'L'+f(p[n-2])+' '+f(p[n-1]);}
const strokeEl=s=>'<path d="'+penPath(s.p)+'" fill="none" stroke="'+s.c+'" stroke-width="'+s.w+'"'+(s.o<1?' stroke-opacity="'+s.o+'"':'')+' stroke-linecap="round" stroke-linejoin="round"/>';
function eraseAt(pg,x,y){   // (x,y)mm から半径ERにかかった線を消す。線は途中で切れる
  let any=false;const out=[];
  strokes.forEach(s=>{
    if(s.pg!==pg){out.push(s);return;}const rq=ER+s.w/2,r2=rq*rq,a=s.p;
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<a.length;i+=2){x0=Math.min(x0,a[i]);x1=Math.max(x1,a[i]);y0=Math.min(y0,a[i+1]);y1=Math.max(y1,a[i+1]);}
    if(x<x0-rq||x>x1+rq||y<y0-rq||y>y1+rq){out.push(s);return;}
    const p=[],step=rq*.45;for(let i=0;i<a.length;i+=2){if(i){const dx=a[i]-a[i-2],dy=a[i+1]-a[i-1],d=Math.hypot(dx,dy);if(d>step){const n=Math.ceil(d/step);for(let j=1;j<n;j++)p.push(a[i-2]+dx*j/n,a[i-1]+dy*j/n);}}p.push(a[i],a[i+1]);}
    let run=[],hit=false;const put=()=>{if(run.length>=4)out.push({pg:s.pg,c:s.c,w:s.w,o:s.o,p:run.map(r1)});run=[];};
    for(let i=0;i<p.length;i+=2){if((p[i]-x)*(p[i]-x)+(p[i+1]-y)*(p[i+1]-y)<=r2){hit=true;put();}else run.push(p[i],p[i+1]);}
    if(!hit){out.push(s);return;}any=true;put();});
  if(any)strokes=out;return any;
}

/* ---------- 描く ---------- */
function render(){
  const sh=sheets();if(!sh.length)return;const pp=P(),last=sh.length-1;
  strokes.forEach(t=>{if(t.pg>last)t.pg=last;});objs.forEach(o=>{if(o.pg>last)o.pg=last;});   // ページが減ったら最後のページへ
  sh.forEach((s,i)=>{
    let a=s.querySelector(':scope>.an');if(!a){a=document.createElement('div');a.className='an';s.appendChild(a);bindLayer(a);}
    a.dataset.pg=i;a.classList.toggle('drawing',!!mode);
    a.innerHTML='<svg class="an-svg" viewBox="0 0 '+pp.w+' '+pp.h+'" preserveAspectRatio="none">'+strokes.filter(t=>t.pg===i).map(strokeEl).join('')+'<path class="an-live"/></svg><i class="an-er"></i>';
    objs.filter(o=>o.pg===i).forEach(o=>a.appendChild(objEl(o)));
  });
}
window.annoRender=render;   // 用紙を変えて作り直したときに呼ばれる
function objEl(o){
  const e=document.createElement('div');e.className='an-obj an-'+o.t+(sel===o.id?' sel':'');e.dataset.id=o.id;
  e.style.left=o.x+'mm';e.style.top=o.y+'mm';e.style.width=o.w+'mm';if(o.t!=='text')e.style.minHeight=o.h+'mm';
  if(o.t==='photo'){const im=document.createElement('img');im.src=IMG[o.img]||'';im.alt='';im.draggable=false;e.appendChild(im);e.style.height=o.h+'mm';}
  else{const t=document.createElement('div');t.className='an-tx';t.textContent=o.text||'';t.setAttribute('contenteditable','plaintext-only');if(t.contentEditable!=='plaintext-only')t.setAttribute('contenteditable','true');
    t.setAttribute('spellcheck','false');t.dataset.ph=o.t==='note'?'メモを入力':'文字を入力';if(o.t==='note')e.style.background=o.bg;else t.style.color=o.c;t.style.fontSize=o.fs+'px';useFont(o.ff);t.style.fontFamily=(FONTS[o.ff]||FONTS.sans)[1];
    t.addEventListener('input',()=>{o.text=t.innerText.replace(/\n+$/,'');});t.addEventListener('blur',()=>{if(o.t==='text'&&!o.text.trim()){objs=objs.filter(x=>x!==o);if(sel===o.id)sel=null;render();}save();});
    t.addEventListener('focus',()=>pick(o.id));t.addEventListener('keydown',ev=>{if(ev.key==='Escape')t.blur();});
    t.addEventListener('paste',ev=>{if(t.contentEditable==='plaintext-only')return;ev.preventDefault();document.execCommand('insertText',false,(ev.clipboardData||window.clipboardData).getData('text'));});
    e.appendChild(t);}
  const ui=document.createElement('div');ui.className='an-ui';
  ui.innerHTML='<b class="an-mv" title="ドラッグで移動">'+sv('<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>')+'</b>'
    +(o.t==='note'?'<span class="an-nc">'+NOTE_COLS.map(c=>'<i data-bg="'+c+'" style="background:'+c+'"></i>').join('')+'<select class="an-ff" title="書体">'+Object.keys(FONTS).map(k=>'<option value="'+k+'"'+((o.ff||'sans')===k?' selected':'')+'>'+FONTS[k][0]+'</option>').join('')+'</select>'+'</span>':'')
    +(o.t==='text'?'<span class="an-nc">'+COLS.filter((c,i)=>i<5||i>6).map(c=>'<i data-tc="'+c+'" style="background:'+c+'"></i>').join('')+'<button type="button" class="an-fs" data-d="-1" title="文字を小さく">A−</button><button type="button" class="an-fs" data-d="1" title="文字を大きく">A＋</button>'+'<select class="an-ff" title="書体">'+Object.keys(FONTS).map(k=>'<option value="'+k+'"'+((o.ff||'sans')===k?' selected':'')+'>'+FONTS[k][0]+'</option>').join('')+'</select>'+'</span>':'')
    +'<button type="button" class="an-x" title="削除">✕</button><b class="an-rs" title="ドラッグで大きさを変える"></b>';
  e.appendChild(ui);bindObj(e,o);return e;
}
function pick(id){if(sel===id)return;sel=id;document.querySelectorAll('.an-obj').forEach(x=>x.classList.toggle('sel',x.dataset.id===id));}

/* ---------- 指・マウス ---------- */
function mmOf(a,e){const r=a.getBoundingClientRect(),pp=P();return [r1((e.clientX-r.left)/r.width*pp.w),r1((e.clientY-r.top)/r.height*pp.h)];}
function bindLayer(a){
  let live=null,er=false,ch=false,lastE=null;
  a.addEventListener('pointerdown',e=>{
    if(!mode||e.target.closest('.an-obj')||e.button>0)return;if(!e.isPrimary){live=null;return;}e.preventDefault();try{a.setPointerCapture(e.pointerId);}catch(_){}
    const p=mmOf(a,e),pg=+a.dataset.pg;
    if(mode==='eraser'){er=true;ch=eraseAt(pg,p[0],p[1]);lastE=p;if(ch)redrawPage(a);}
    else{const pen=PENS[mode];live={pg,c:mode==='marker'?mkCol:col,w:pen.w,o:pen.o,p:[p[0],p[1]]};drawLive(a,live);}
  });
  a.addEventListener('pointermove',e=>{
    const ee=a.querySelector('.an-er');if(ee&&mode==='eraser'){const r=a.getBoundingClientRect();ee.style.left=(e.clientX-r.left)+'px';ee.style.top=(e.clientY-r.top)+'px';}
    if(er){const p=mmOf(a,e),pg=+a.dataset.pg,d=Math.hypot(p[0]-lastE[0],p[1]-lastE[1]),n=Math.ceil(d/(ER*.5));let hit=false;
      for(let i=1;i<=n;i++)if(eraseAt(pg,lastE[0]+(p[0]-lastE[0])*i/n,lastE[1]+(p[1]-lastE[1])*i/n))hit=true;lastE=p;if(hit){ch=true;redrawPage(a);}return;}
    if(!live||!e.isPrimary)return;e.preventDefault();
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[];(evs.length?evs:[e]).forEach(v=>{const q=mmOf(a,v),n=live.p.length;if(Math.hypot(q[0]-live.p[n-2],q[1]-live.p[n-1])>=.25)live.p.push(q[0],q[1]);});drawLive(a,live);
  });
  const end=e=>{if(e&&!e.isPrimary)return;if(er){er=false;if(ch){ch=false;save();}}if(live){strokes.push(live);live=null;redrawPage(a);save();}};
  a.addEventListener('pointerup',end);a.addEventListener('pointercancel',end);
  a.addEventListener('pointerleave',()=>{const ee=a.querySelector('.an-er');if(ee)ee.style.left='-99px';});
}
function drawLive(a,s){const l=a.querySelector('.an-live');l.setAttribute('d',penPath(s.p));l.setAttribute('stroke',s.c);l.setAttribute('stroke-width',s.w);l.setAttribute('stroke-opacity',s.o);l.setAttribute('fill','none');l.setAttribute('stroke-linecap','round');l.setAttribute('stroke-linejoin','round');}
function redrawPage(a){const pg=+a.dataset.pg,svg=a.querySelector('.an-svg');svg.innerHTML=strokes.filter(t=>t.pg===pg).map(strokeEl).join('')+'<path class="an-live"/>';}
function bindObj(e,o){
  const drag=(ev,fn)=>{ev.preventDefault();ev.stopPropagation();const x0=ev.clientX,y0=ev.clientY,a=e.parentNode,r=a.getBoundingClientRect(),k=P().w/r.width,pid=ev.pointerId;let moved=false;
    const tg=ev.currentTarget;try{tg.setPointerCapture(pid);}catch(_){}
    const mv=v=>{if(v.pointerId!==pid)return;const dx=(v.clientX-x0)*k,dy=(v.clientY-y0)*k;if(!moved&&Math.hypot(dx,dy)<.8)return;moved=true;fn(dx,dy);};
    const up=v=>{if(v.pointerId!==pid)return;tg.removeEventListener('pointermove',mv);tg.removeEventListener('pointerup',up);tg.removeEventListener('pointercancel',up);if(moved)save();};
    tg.addEventListener('pointermove',mv);tg.addEventListener('pointerup',up);tg.addEventListener('pointercancel',up);};
  const pp=P(),fit=()=>{o.x=Math.max(-o.w+8,Math.min(pp.w-8,o.x));o.y=Math.max(-4,Math.min(pp.h-8,o.y));e.style.left=o.x+'mm';e.style.top=o.y+'mm';};
  const move=ev=>{pick(o.id);const x=o.x,y=o.y;drag(ev,(dx,dy)=>{o.x=r1(x+dx);o.y=r1(y+dy);fit();});};
  e.querySelector('.an-mv').addEventListener('pointerdown',move);
  if(o.t==='photo')e.querySelector('img').addEventListener('pointerdown',move);
  e.addEventListener('pointerdown',()=>pick(o.id));
  e.querySelector('.an-rs').addEventListener('pointerdown',ev=>{pick(o.id);const w=o.w,h=o.h,ar=h/w;drag(ev,(dx,dy)=>{
    o.w=r1(Math.max(10,w+dx));if(o.t==='photo'){o.h=r1(o.w*ar);e.style.height=o.h+'mm';}else if(o.t==='note'){o.h=r1(Math.max(10,h+dy));e.style.minHeight=o.h+'mm';}e.style.width=o.w+'mm';});});
  e.querySelector('.an-x').addEventListener('click',ev=>{ev.stopPropagation();objs=objs.filter(x=>x!==o);sel=null;e.remove();save();});
  e.querySelectorAll('[data-bg]').forEach(b=>b.addEventListener('click',()=>{o.bg=b.dataset.bg;e.style.background=o.bg;save();}));
  e.querySelectorAll('[data-tc]').forEach(b=>b.addEventListener('click',()=>{o.c=b.dataset.tc;e.querySelector('.an-tx').style.color=o.c;save();}));
  const fs=e.querySelector('.an-ff');if(fs){fs.addEventListener('pointerdown',ev=>ev.stopPropagation());fs.addEventListener('change',()=>{o.ff=fs.value;useFont(o.ff);e.querySelector('.an-tx').style.fontFamily=(FONTS[o.ff]||FONTS.sans)[1];save();});}
  e.querySelectorAll('.an-fs').forEach(b=>b.addEventListener('click',()=>{o.fs=Math.max(8,Math.min(60,o.fs+(+b.dataset.d)*2));e.querySelector('.an-tx').style.fontSize=o.fs+'px';save();}));
}

/* ---------- 置く ---------- */
function spot(){   // 画面の真ん中あたりに見えているページの、見えている所に置く
  const sh=sheets();let best=0,bd=1e9;const cy=innerHeight/2;sh.forEach((s,i)=>{const r=s.getBoundingClientRect(),d=Math.abs((r.top+r.bottom)/2-cy);if(r.bottom>0&&r.top<innerHeight&&d<bd){bd=d;best=i;}});
  const r=sh[best].getBoundingClientRect(),pp=P(),k=pp.w/r.width,k2=(nAdd++%5)*6;
  const y=Math.max(10,Math.min(pp.h-60,(Math.max(r.top,70)+Math.min(r.bottom,innerHeight))/2*k-r.top*k-20));
  return {pg:best,x:pp.w*.38+k2,y:r1(y+k2)};
}
function addObj(o){setMode(null);const s=spot();Object.assign(o,{id:uid(),pg:s.pg,x:s.x,y:s.y});objs.push(o);sel=o.id;render();save();
  const t=document.querySelector('.an-obj[data-id="'+o.id+'"] .an-tx');if(t){t.focus();const g=getSelection(),rg=document.createRange();rg.selectNodeContents(t);g.removeAllRanges();g.addRange(rg);}}
function pickPhoto(){const i=document.createElement('input');i.type='file';i.accept='image/*';i.multiple=true;i.style.display='none';document.body.appendChild(i);
  i.onchange=async()=>{const fs=[].slice.call(i.files,0,6);i.remove();for(const f of fs){try{const p=await shrink(f),id=uid();IMG[id]=p.url;const w=55,h=r1(w*p.h/p.w);addObj({t:'photo',img:id,w,h});}catch(e){alert('写真を読み込めませんでした（対応していない形式の可能性があります）');}}};i.click();}
async function shrink(file){const u=URL.createObjectURL(file);try{const im=new Image();await new Promise((ok,ng)=>{im.onload=ok;im.onerror=ng;im.src=u;});
  const k=Math.min(1,1200/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(1,Math.round(im.naturalWidth*k)),h=Math.max(1,Math.round(im.naturalHeight*k));
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);return {url:c.toDataURL(/png|webp|gif/.test(file.type)?'image/png':'image/jpeg',.86),w,h};}finally{URL.revokeObjectURL(u);}}

/* ---------- 道具の帯 ---------- */
let barEl=null;
function setMode(m){if(m&&m===mode)m=null;mode=m;if(m){sel=null;if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();}
  document.querySelectorAll('.an').forEach(a=>{a.classList.toggle('drawing',!!mode);a.classList.toggle('er',mode==='eraser');});document.querySelectorAll('.an-obj.sel').forEach(x=>x.classList.remove('sel'));bar();}
function bar(){
  if(!barEl)return;const b=(k,l,on)=>'<button type="button" class="ab-b'+(on?' on':'')+'" data-k="'+k+'" title="'+l+'">'+IC[k]+'<span>'+l+'</span></button>';
  const cur=mode==='marker'?mkCol:col,cs=mode==='eraser'?'':'<span class="ab-cols">'+COLS.map(c=>'<i data-c="'+c+'" class="'+(cur===c?'on':'')+'" style="background:'+c+(mode==='marker'?';opacity:.65':'')+'"'+(COL_NAME[c]?' title="'+COL_NAME[c]+'"':'')+'></i>').join('')+'</span>';
  barEl.innerHTML='<span class="ab-t">書き込み</span>'+b('thin','細いペン',mode==='thin')+b('thick','太いペン',mode==='thick')+b('marker','マーカー',mode==='marker')+b('eraser','消しゴム',mode==='eraser')+cs
    +'<span class="ab-sep"></span>'+b('text','テキスト')+b('note','付箋')+b('photo','写真')+'<span class="ab-sep"></span>'
    +'<button type="button" class="ab-i" data-k="undo" title="元に戻す"'+(hist.length<2?' disabled':'')+'>'+IC.undo+'</button><button type="button" class="ab-i" data-k="clear" title="書き込みをすべて消す"'+(strokes.length||objs.length?'':' disabled')+'>'+IC.trash+'</button>'
    +(mode?'<span class="ab-msg">'+(mode==='eraser'?'なぞった線を消します':'用紙の上に書けます')+'。もう一度押すと終了</span>':'');
}
function init(){
  const css=document.createElement('style');css.textContent=`
.an{position:absolute;inset:0;z-index:5;pointer-events:none;}
.an.drawing{pointer-events:auto;cursor:crosshair;touch-action:none;}.an.drawing.er{cursor:none;}
.an-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;}
.an-er{position:absolute;left:-99px;top:0;width:${ER*2}mm;height:${ER*2}mm;margin:-${ER}mm 0 0 -${ER}mm;border-radius:50%;border:1.5px solid #555;background:rgba(255,255,255,.4);pointer-events:none;display:none;}.an.er .an-er{display:block;}
.an-obj{position:absolute;pointer-events:auto;box-sizing:border-box;}
.an-tx{outline:none;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.4;min-height:1.4em;cursor:text;}
.an-tx:empty::before{content:attr(data-ph);color:rgba(0,0,0,.35);}
.an-text .an-tx{font-weight:700;padding:1px 3px;}
.an-note{padding:3mm;box-shadow:0 1px 2px rgba(0,0,0,.15),0 4px 10px rgba(0,0,0,.12);border-radius:1px;}.an-note .an-tx{color:#1d1d1f;}
.an-photo{background:#fff;padding:1.6mm;box-shadow:0 1px 4px rgba(0,0,0,.25);}.an-photo img{display:block;width:100%;height:100%;object-fit:cover;cursor:move;touch-action:none;}
.an-ui{display:none;position:absolute;inset:0;pointer-events:none;}
.an-obj.sel{outline:1.5px solid #007aff;outline-offset:2px;}.an-obj.sel .an-ui{display:block;}
.an-ui>*{pointer-events:auto;}
.an-mv{position:absolute;left:-13px;top:-13px;width:24px;height:24px;border-radius:50%;background:#007aff;color:#fff;display:flex;align-items:center;justify-content:center;cursor:move;touch-action:none;box-shadow:0 1px 4px rgba(0,0,0,.3);}
.an-mv svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;}
.an-x{position:absolute;right:-12px;top:-12px;width:24px;height:24px;border-radius:50%;border:none;background:#1d1d1f;color:#fff;font-size:11px;cursor:pointer;padding:0;box-shadow:0 1px 4px rgba(0,0,0,.3);}
.an-rs{position:absolute;right:-9px;bottom:-9px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #007aff,0 1px 4px rgba(0,0,0,.3);cursor:nwse-resize;touch-action:none;}
.an-nc{position:absolute;left:16px;top:-30px;display:flex;gap:4px;align-items:center;background:#fff;border-radius:99px;padding:3px 6px;box-shadow:0 2px 8px rgba(0,0,0,.2);white-space:nowrap;}
.an-nc i{width:15px;height:15px;border-radius:50%;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2);}
.an-ff{border:1px solid #d7d7de;border-radius:99px;background:#fff;font:600 10.5px/1 sans-serif;padding:2px 4px;color:#1d1d1f;max-width:118px;}
.an-fs{border:none;border-radius:99px;background:#f1f1f4;font:700 10.5px/1 sans-serif;padding:3px 6px;cursor:pointer;color:#1d1d1f;}
#annoBar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:4px;max-width:calc(100vw - 16px);overflow-x:auto;scrollbar-width:none;padding:6px 8px;border-radius:16px;white-space:nowrap;background:rgba(255,255,255,.88);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);box-shadow:0 0 0 .5px rgba(0,0,0,.08),0 8px 28px rgba(20,30,50,.18);font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;}
#annoBar::-webkit-scrollbar{display:none;}#annoBar>*{flex:none;}
#annoBar svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block;}
#annoBar .ab-t{font-size:11px;font-weight:700;color:#6e6e73;padding:0 4px 0 2px;}
#annoBar button{font:inherit;border:none;background:none;color:#1d1d1f;cursor:pointer;}
#annoBar .ab-b{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:46px;padding:4px 4px 3px;border-radius:10px;font-size:10px;font-weight:600;}
#annoBar .ab-b:hover,#annoBar .ab-i:hover{background:rgba(118,118,128,.12);}#annoBar .ab-b.on{background:#007aff;color:#fff;}
#annoBar .ab-i{width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:10px;}#annoBar .ab-i:disabled{opacity:.3;cursor:default;background:none;}
#annoBar .ab-sep{width:1px;height:26px;background:rgba(0,0,0,.12);margin:0 3px;}
#annoBar .ab-cols{display:flex;gap:5px;padding:0 4px;}#annoBar .ab-cols i{width:20px;height:20px;border-radius:50%;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2);}#annoBar .ab-cols i.on{outline:2.5px solid #007aff;outline-offset:1.5px;}
#annoBar .ab-msg{font-size:11px;color:#6e6e73;padding:0 4px;}
body{padding-bottom:90px !important;}
@media print{#annoBar,.an-ui,.an-er,.an-live{display:none !important;}.an-obj.sel{outline:none;}.an-tx:empty::before{content:"";}body{padding-bottom:0 !important;}}
`;document.head.appendChild(css);
  barEl=document.createElement('div');barEl.id='annoBar';document.body.appendChild(barEl);
  barEl.addEventListener('mousedown',e=>{if(e.target.closest('button,i'))e.preventDefault();});
  barEl.addEventListener('click',e=>{const c=e.target.closest('[data-c]');if(c){const m=mode&&mode!=='eraser'?mode:'thin';if(m==='marker')mkCol=c.dataset.c;else col=c.dataset.c;if(mode!==m)setMode(m);else bar();return;}
    const b=e.target.closest('button');if(!b||b.disabled)return;const k=b.dataset.k;
    if(PENS[k]||k==='eraser')setMode(k);else if(k==='text')addObj({t:'text',w:60,h:8,text:'',c:'#1d1d1f',fs:16});else if(k==='note')addObj({t:'note',w:42,h:34,text:'',bg:NOTE_COLS[0],fs:13});
    else if(k==='photo'){setMode(null);pickPhoto();}else if(k==='undo')undo();
    else if(k==='clear'){if(confirm('この用紙への書き込み（手書き・テキスト・付箋・写真）をすべて消します。よろしいですか？')){strokes=[];objs=[];sel=null;render();save();}}});
  document.addEventListener('pointerdown',e=>{if(sel&&!e.target.closest('.an-obj')&&!e.target.closest('#annoBar')){sel=null;document.querySelectorAll('.an-obj.sel').forEach(x=>x.classList.remove('sel'));}},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode){setMode(null);return;}const t=e.target;if(t&&t.closest&&t.closest('[contenteditable],input,textarea'))return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}
    else if(sel&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();objs=objs.filter(x=>x.id!==sel);sel=null;render();save();}});
  hist=[snap()];bar();render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
