/* たびマップ 鉄道マップ：路線図（デフォルメ地図）
   駅の位置を「大都市を拡大する歪み」→「分岐駅を格子に合わせる」→「分岐駅の間を水平・垂直・45度の線でつなぐ」の順に変形して描く。
   描画は canvas（拡大縮小・移動は自前）。rail-mode.js の window.__rail を使う。 */
(function(){
'use strict';
if(typeof RAIL==='undefined'||!RAIL)return;
const A=()=>window.__rail;
const $=id=>document.getElementById(id);
const SK='tabi_rail_schem';

/* ---------- 投影と歪み ---------- */
const C36=Math.cos(36*Math.PI/180);
function proj(lat,lng){return [(lng-137.5)*C36*111,-(lat-37)*111];}
// [緯度, 経度, [[半径km, 倍率係数], ...]]（内側から順にかける）
// 倍率は中心で 1+係数、離れるほどゆっくり 1 に戻る形（どこも縮まない：海岸線や県境が輪のように潰れない）。遠くは一定量だけ外へずれる。
const HUBS=[[35.690,139.735,[[18,2.6],[65,2.0]]],[34.715,135.470,[[16,2.5],[55,1.6]]],[35.170,136.890,[[22,2.0]]],[33.590,130.420,[[22,2.0]]],
  [43.065,141.350,[[22,2.0]]],[38.260,140.880,[[14,1.5]]],[34.395,132.475,[[14,1.5]]],[34.340,134.050,[[10,1.2]]],[32.790,130.690,[[10,1.2]]]];
const LAYERS=[];
function warp(p){let x=p[0],y=p[1];
  for(const h of LAYERS){const dx=x-h.c[0],dy=y-h.c[1];const f=1+h.B/Math.sqrt(1+(dx*dx+dy*dy)/h.R2);x=h.c[0]+dx*f;y=h.c[1]+dy*f;}
  return [x,y];}
// 中心は、先にかけた歪みで動いた位置に置く（ほかの都市の歪みで中心がずれないように）
HUBS.forEach(h=>{const c=warp(proj(h[0],h[1]));h[2].forEach(([R,B])=>{const r=R/2.53;LAYERS.push({c,B,R2:r*r});});});
function W(lat,lng){return warp(proj(lat,lng));}

/* ---------- 路線図の組み立て ---------- */
const RANK_NAMES=['札幌 函館 旭川 仙台 東京 新潟 金沢 名古屋 新大阪 岡山 広島 博多 鹿児島中央',
  '稚内 網走 釧路 帯広 新函館北斗 青森 新青森 八戸 盛岡 秋田 山形 新庄 酒田 福島 郡山 いわき 宇都宮 大宮 高崎 水戸 千葉 新宿 上野 品川 横浜 長野 松本 甲府 富山 福井 敦賀 静岡 浜松 岐阜 津 京都 大阪 三ノ宮 姫路 奈良 和歌山 白浜 新宮 鳥取 米子 松江 福山 下関 小倉 高松 徳島 松山 高知 佐賀 長崎 熊本 大分 宮崎'];
// 段階ごとの表示を始める縮尺（日本全体がPC画面に収まる縮尺がおよそ0.4〜0.5）
const LAB_Z=[0,0.7,1.3,2.2,4],DOT_Z=[0,0.5,0.95,1.6,3.2];
const FS=[15,13.5,12.5,12,11.5],FW=[900,800,700,700,600];
let L=null;   // {pos:[[x,y]], lines:[{li, v:[{x,y,k}], at:[vertexIndex by position k in l[3]]}], bbox, imp:[]}
function build(){const G=A().G;if(!G)return null;const N=G.s.length;
  const geo=G.s.map(s=>W(s[1],s[2]));
  // 隣の駅（全路線）と所属路線数
  const nb=Array.from({length:N},()=>new Set()),nl=new Array(N).fill(0),shk=new Array(N).fill(false);
  G.l.forEach(l=>{const seen=new Set();l[3].forEach((s,k)=>{if(!seen.has(s)){nl[s]++;seen.add(s);}if(l[2]===2)shk[s]=true;if(k>0)nb[s].add(l[3][k-1]);if(k+1<l[3].length)nb[s].add(l[3][k+1]);});});
  const key=new Uint8Array(N);
  for(let i=0;i<N;i++)if(nb[i].size!==2||nl[i]>=2)key[i]=1;
  G.l.forEach(l=>{key[l[3][0]]=1;key[l[3][l[3].length-1]]=1;});
  // 形を残すための追加の節（Douglas-Peucker）
  const TOL=7;
  const dp=(ids,a,b)=>{if(b-a<2)return;const P=geo[ids[a]],Q=geo[ids[b]];const dx=Q[0]-P[0],dy=Q[1]-P[1],len=Math.hypot(dx,dy)||1;let mx=-1,mi=-1;
    for(let i=a+1;i<b;i++){const R=geo[ids[i]];const d=Math.abs((R[0]-P[0])*dy-(R[1]-P[1])*dx)/len;if(d>mx){mx=d;mi=i;}}
    if(mx>TOL){key[ids[mi]]=1;dp(ids,a,mi);dp(ids,mi,b);}};
  G.l.forEach(l=>{const ids=l[3];let a=0;for(let k=1;k<ids.length;k++)if(key[ids[k]]){dp(ids,a,k);a=k;}});
  // 節を格子に合わせる（重要な駅から）
  const GS=6;const pos=geo.map(p=>p.slice());const occ=new Map();
  const imp=new Array(N).fill(0);for(let i=0;i<N;i++)imp[i]=(shk[i]?60:0)+nl[i]*12+nb[i].size*3;
  const order=[];for(let i=0;i<N;i++)if(key[i])order.push(i);order.sort((a,b)=>imp[b]-imp[a]);
  for(const i of order){const gx=Math.round(geo[i][0]/GS),gy=Math.round(geo[i][1]/GS);let done=false;
    for(let r=0;r<=4&&!done;r++){for(let ox=-r;ox<=r&&!done;ox++)for(let oy=-r;oy<=r&&!done;oy++){if(Math.max(Math.abs(ox),Math.abs(oy))!==r)continue;const k=(gx+ox)+','+(gy+oy);if(occ.has(k))continue;occ.set(k,i);pos[i]=[(gx+ox)*GS,(gy+oy)*GS];done=true;}}
    if(!done)pos[i]=[gx*GS,gy*GS];}
  // 節と節の間：水平・垂直・45度の折れ線
  const chains=[];
  G.l.forEach((l,li)=>{const ids=l[3];let a=0;for(let k=1;k<ids.length;k++)if(key[ids[k]]){chains.push({li,a,b:k});a=k;}});
  const chainGeom=ch=>{const ids=G.l[ch.li][3];const S=pos[ids[ch.a]],E=pos[ids[ch.b]];const dx=E[0]-S[0],dy=E[1]-S[1];const adx=Math.abs(dx),ady=Math.abs(dy);
    let pts=[S,E];
    if(adx>0.01&&ady>0.01&&Math.abs(adx-ady)>0.01){const m=Math.min(adx,ady);const dg=[Math.sign(dx)*m,Math.sign(dy)*m];
      const c1=[S[0]+dg[0],S[1]+dg[1]],c2=[E[0]-dg[0],E[1]-dg[1]];
      let M;if(ch.b-ch.a>=2){M=geo[ids[Math.floor((ch.a+ch.b)/2)]];}else{M=[(geo[ids[ch.a]][0]+geo[ids[ch.b]][0])/2,(geo[ids[ch.a]][1]+geo[ids[ch.b]][1])/2];}
      const d1=Math.hypot(c1[0]-M[0],c1[1]-M[1]),d2=Math.hypot(c2[0]-M[0],c2[1]-M[1]);pts=[S,d1<=d2?c1:c2,E];}
    return pts;};
  chains.forEach(ch=>{ch.g=chainGeom(ch);const ids=G.l[ch.li][3];const a=ids[ch.a],b=ids[ch.b];ch.gk=(a<b?a+'_'+b:b+'_'+a)+'|'+ch.g.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).sort().join(';');});
  // 同じ形の区間が重なるときは平行にずらす（新幹線を外側に）
  const grp=new Map();chains.forEach(ch=>{const g=grp.get(ch.gk)||[];g.push(ch);grp.set(ch.gk,g);});
  const OFF=2.4;
  grp.forEach(g=>{if(g.length<2){g[0].off=0;return;}g.sort((x,y)=>(G.l[x.li][2]===2)-(G.l[y.li][2]===2)||x.li-y.li);
    const ref=G.l[g[0].li][3][g[0].a];g.forEach((ch,j)=>{let o=(j-(g.length-1)/2)*OFF;const s0=G.l[ch.li][3][ch.a];if(s0!==ref)o=-o;ch.off=o;});});
  // 区間の折れ線に途中駅を等間隔に置き、平行ずらしを適用
  const offsetPts=(pts,o)=>{if(!o)return pts;const out=[];for(let i=0;i<pts.length;i++){const p=pts[i];const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
      let n1=null,n2=null;if(i>0){const dx=p[0]-a[0],dy=p[1]-a[1],l=Math.hypot(dx,dy)||1;n1=[-dy/l,dx/l];}if(i<pts.length-1){const dx=b[0]-p[0],dy=b[1]-p[1],l=Math.hypot(dx,dy)||1;n2=[-dy/l,dx/l];}
      let n=n1&&n2?[n1[0]+n2[0],n1[1]+n2[1]]:(n1||n2);const nl2=Math.hypot(n[0],n[1])||1;n=[n[0]/nl2,n[1]/nl2];const cs=n1&&n2?Math.max(0.5,n[0]*n1[0]+n[1]*n1[1]):1;
      out.push([p[0]+n[0]*o/cs,p[1]+n[1]*o/cs]);}return out;};
  const stPos=pos.map(p=>p.slice());const stSet=new Uint8Array(N);for(let i=0;i<N;i++)if(key[i])stSet[i]=1;
  const lines=G.l.map((l,li)=>({li,v:[],at:new Array(l[3].length).fill(-1)}));
  chains.forEach(ch=>{const ids=G.l[ch.li][3];const g=offsetPts(ch.g,ch.off||0);
    const segL=[];let tot=0;for(let i=0;i+1<g.length;i++){const d=Math.hypot(g[i+1][0]-g[i][0],g[i+1][1]-g[i][1]);segL.push(d);tot+=d;}
    const n=ch.b-ch.a;const LN=lines[ch.li];
    const pushV=(x,y,k)=>{const last=LN.v[LN.v.length-1];if(last&&Math.abs(last.x-x)<1e-6&&Math.abs(last.y-y)<1e-6){if(k>=0&&last.k<0)last.k=k;if(k>=0)LN.at[k]=LN.v.length-1;return;}LN.v.push({x,y,k});if(k>=0)LN.at[k]=LN.v.length-1;};
    if(LN.v.length&&LN.at[ch.a]<0)pushV(NaN,NaN,-2);   // 途切れ
    pushV(g[0][0],g[0][1],ch.a);
    let segI=0,acc=0;
    for(let j=1;j<n;j++){const target=tot*j/n;
      while(segI<segL.length-1&&acc+segL[segI]<target){acc+=segL[segI];segI++;pushV(g[segI][0],g[segI][1],-1);}
      const t=segL[segI]?(target-acc)/segL[segI]:0;const x=g[segI][0]+(g[segI+1][0]-g[segI][0])*t,y=g[segI][1]+(g[segI+1][1]-g[segI][1])*t;
      const s=ids[ch.a+j];if(!stSet[s]){stPos[s]=[x,y];stSet[s]=1;}pushV(x,y,ch.a+j);}
    while(segI<segL.length-1){segI++;pushV(g[segI][0],g[segI][1],-1);}
    pushV(g[g.length-1][0],g[g.length-1][1],ch.b);});
  let bb=[Infinity,Infinity,-Infinity,-Infinity];stPos.forEach(p=>{bb[0]=Math.min(bb[0],p[0]);bb[1]=Math.min(bb[1],p[1]);bb[2]=Math.max(bb[2],p[0]);bb[3]=Math.max(bb[3],p[1]);});
  // 表示の段階（0=広域でも出す大都市 1=主要駅 2=新幹線駅・分岐の多い駅 3=乗換駅 4=その他）
  const rk=new Uint8Array(N);for(let i=0;i<N;i++)rk[i]=shk[i]||nl[i]>=3?2:nl[i]>=2?3:4;
  const byName=new Map();G.s.forEach((s,i)=>{const a=byName.get(s[0]);if(a==null||imp[i]>imp[a])byName.set(s[0],i);});
  RANK_NAMES.forEach((ns,r)=>ns.split(' ').forEach(n=>{const i=byName.get(n);if(i!=null)rk[i]=Math.min(rk[i],r);}));
  // 駅ごとに、どの種別の線が通るか（表示の切替用）1=新幹線 2=JR在来線・航路
  const kinds=new Uint8Array(N);G.l.forEach(l=>{const f=l[2]===2?1:2;l[3].forEach(s=>kinds[s]|=f);});
  return {pos:stPos,geo,lines,bbox:bb,imp,nl,shk,key,rk,kinds};
}

/* ---------- 表示する線の種類（新幹線・JR在来線・私鉄：関東／関西） ---------- */
const LK='tabi_rail_schem_lay';
let LAY={shk:true,jr:true,pvt:false,kanto:false,kansai:false};
try{const o=JSON.parse(localStorage.getItem(LK)||'null');if(o&&typeof o==='object')LAY=Object.assign(LAY,o);}catch(e){}
function saveLay(){try{localStorage.setItem(LK,JSON.stringify(LAY));}catch(e){}}
const lineOn=li=>{const kd=A().G.l[li][2];return kd===2?LAY.shk:LAY.jr;};
const stOn=i=>{const f=L.kinds[i];return (LAY.shk&&(f&1))||(LAY.jr&&(f&2));};
const pvtRegOn=r=>LAY.pvt&&LAY[r];

/* ---------- 私鉄（関東・関西）：rail/rail-private.json（OpenStreetMap から作成） ----------
   {s:[[駅名,緯度,経度]], l:[[路線名,色,地域,会社,[[駅番号…],…]]]}。運賃の計算には使わない（表示だけ） */
let PV=null,PVL=null,pvLoading=false;
function loadPvt(){if(PV||pvLoading)return;pvLoading=true;
  fetch('rail/rail-private.json?v=2').then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}).then(d=>{PV=d;pvLoading=false;if(L)PVL=buildPvt();req();}).catch(e=>{pvLoading=false;console.warn('rail-private',e);});}
function buildPvt(){if(!PV||!L)return null;const G=A().G;
  // JR駅の「変形前→変形後」のずれを近くの私鉄駅にも当てる（同じ場所の線がずれないように）
  const CELL=30,grid=new Map();
  G.s.forEach((s,i)=>{if(!L.key[i])return;const g=L.geo[i];const k=Math.floor(g[0]/CELL)+','+Math.floor(g[1]/CELL);let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(i);});
  const byName=new Map();G.s.forEach((s,i)=>{const a=byName.get(s[0])||[];a.push(i);byName.set(s[0],a);});
  const pos=PV.s.map(s=>{const g=W(s[1],s[2]);
    // 同じ名前のJR駅が近ければ、その位置に合わせる
    const jr=(byName.get(s[0])||[]).find(i=>{const q=L.geo[i];return Math.hypot(q[0]-g[0],q[1]-g[1])<2.5;});
    if(jr!=null)return {p:L.pos[jr].slice(),jr};
    const cx=Math.floor(g[0]/CELL),cy=Math.floor(g[1]/CELL);let sw=0,dx=0,dy=0;
    for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++){const a=grid.get((cx+ox)+','+(cy+oy));if(!a)continue;
      a.forEach(i=>{const q=L.geo[i];const d2=(q[0]-g[0])**2+(q[1]-g[1])**2;const w=1/(d2+4);sw+=w;dx+=(L.pos[i][0]-q[0])*w;dy+=(L.pos[i][1]-q[1])*w;});}
    return {p:sw?[g[0]+dx/sw,g[1]+dy/sw]:g,jr:null};});
  const nl=new Uint8Array(PV.s.length);PV.l.forEach(l=>{const seen=new Set();l[4].forEach(ch=>ch.forEach(i=>{if(!seen.has(i)){seen.add(i);nl[i]++;}}));});
  const reg=PV.s.map(()=>0);PV.l.forEach(l=>{const f=l[2]==='kanto'?1:2;l[4].forEach(ch=>ch.forEach(i=>reg[i]|=f));});
  return {pos:pos.map(x=>x.p),jr:pos.map(x=>x.jr),nl,reg};}
const PV_DOT=[0,0.5,1.2,2.2,4.6];   // 私鉄の駅の点を出し始める縮尺（JRより遅め：都市部で点が詰まりすぎないように）
const pvStOn=i=>(PVL.reg[i]&1&&pvtRegOn('kanto'))||(PVL.reg[i]&2&&pvtRegOn('kansai'));

/* ---------- 陸地（都道府県）の形 ---------- */
let landGeo=null,land=null;
function buildLand(){if(!landGeo)return;land=[];
  landGeo.features.forEach(f=>{f.geometry.coordinates.forEach(poly=>{poly.forEach(ring=>{const out=[];let lx=1e9,ly=1e9;
    ring.forEach(c=>{const p=W(c[1],c[0]);if(Math.abs(p[0]-lx)+Math.abs(p[1]-ly)<1.6)return;out.push(p);lx=p[0];ly=p[1];});if(out.length>=3)land.push(out);});});});}

/* ---------- 描画 ---------- */
let on=false,cv=null,ctx=null,dpr=1,vw=0,vh=0;let tx=0,ty=0,k=0.2;let need=false;
let routeR=null,hlSet=null,pop=null,visSet=null,pvVisSet=null;
function dark(){return document.documentElement.getAttribute('data-theme')==='dark';}
function S2(x,y){return [x*k+tx,y*k+ty];}
function draw(){need=false;if(!on||!ctx||!L)return;const G=A().G;const dk=dark();
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=dk?'#0d1219':'#dfe8f0';ctx.fillRect(0,0,vw,vh);
  // 陸地
  if(land){ctx.fillStyle=dk?'#1b222c':'#f7f5f0';ctx.strokeStyle=dk?'#2a3340':'#e3ddd2';ctx.lineWidth=0.8;
    ctx.beginPath();land.forEach(r=>{r.forEach((p,i)=>{const x=p[0]*k+tx,y=p[1]*k+ty;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.closePath();});ctx.fill();ctx.stroke();}
  const z=k;const routeOn=!!routeR;const dim=li=>(hlSet&&!hlSet.has(li))||(routeOn&&!hlSet);
  const lw=(li)=>{const kd=G.l[li][2];const base=kd===2?5.5:kd===0?3.4:kd===3?2:2.4;return base*Math.max(0.55,Math.min(1.5,0.7+z*0.35));};
  const pathLine=(LN,from,to)=>{let pen=false;for(let i=from;i<=to;i++){const v=LN.v[i];if(isNaN(v.x)){pen=false;continue;}const x=v.x*k+tx,y=v.y*k+ty;if(pen)ctx.lineTo(x,y);else{ctx.moveTo(x,y);pen=true;}}};
  ctx.lineJoin='round';ctx.lineCap='round';
  const drawLine=(LN,alpha,wmul)=>{const l=G.l[LN.li];const sty=A().lineStyle(LN.li);ctx.globalAlpha=alpha;
    ctx.beginPath();pathLine(LN,0,LN.v.length-1);ctx.lineWidth=lw(LN.li)*wmul;
    if(l[2]===3){ctx.setLineDash([5,5]);ctx.strokeStyle=sty.c;ctx.stroke();ctx.setLineDash([]);}
    else{ctx.strokeStyle=sty.c;ctx.stroke();if(l[2]===2){ctx.lineWidth=lw(LN.li)*wmul*0.3;ctx.strokeStyle='#fff';ctx.stroke();}}};
  // 私鉄（JRの下に描く）
  const pvOn=PVL&&(pvtRegOn('kanto')||pvtRegOn('kansai'));
  if(pvOn){const pw=1.7*Math.max(0.55,Math.min(1.5,0.7+z*0.35));ctx.lineWidth=pw;ctx.globalAlpha=routeOn||hlSet?0.3:1;
    PV.l.forEach(l=>{if(!pvtRegOn(l[2]))return;ctx.strokeStyle=l[1];ctx.beginPath();
      l[4].forEach(ch=>ch.forEach((i,j)=>{const p=PVL.pos[i];const x=p[0]*k+tx,y=p[1]*k+ty;if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);}));ctx.stroke();});
    ctx.globalAlpha=1;}
  // 地方交通線→幹線→新幹線の順に
  [1,0,3,2].forEach(kd=>L.lines.forEach(LN=>{if(G.l[LN.li][2]!==kd||LN.v.length<2||!lineOn(LN.li))return;drawLine(LN,dim(LN.li)?0.22:1,hlSet&&hlSet.has(LN.li)?1.5:1);}));
  ctx.globalAlpha=1;
  // 経路
  const routeSt=new Set();
  if(routeR){routeR.trains.forEach(t=>t.legs.forEach(l=>{const LN=L.lines[l.li];let a=LN.at[l.a],b=LN.at[l.b];if(a<0||b<0)return;if(a>b){const q=a;a=b;b=q;}
      ctx.beginPath();pathLine(LN,a,b);ctx.lineWidth=lw(l.li)*1.9+5;ctx.strokeStyle=dk?'rgba(255,255,255,.85)':'rgba(20,30,45,.85)';ctx.stroke();
      ctx.beginPath();pathLine(LN,a,b);ctx.lineWidth=lw(l.li)*1.9;ctx.strokeStyle=A().lineStyle(l.li).c;ctx.stroke();
      const ids=G.l[l.li][3];for(let q=Math.min(l.a,l.b);q<=Math.max(l.a,l.b);q++)routeSt.add(ids[q]);}));}
  // 駅
  const vis=[];const N=G.s.length;const rs=Math.max(0.75,Math.min(1.5,0.65+z*0.22));
  for(let i=0;i<N;i++){const p=L.pos[i];const x=p[0]*k+tx,y=p[1]*k+ty;if(x<-40||y<-20||x>vw+40||y>vh+20)continue;
    const R=L.rk[i];const major=R<=2;const inR=routeSt.has(i);
    if(!(inR||(z>=DOT_Z[R]&&stOn(i))))continue;vis.push(i);
    const r=[4.6,3.8,3.3,2.8,2.2][R]*rs;
    const dimSt=(hlSet&&!routeOn&&!A().stationLines(i).some(x=>hlSet.has(x.li)))||(routeOn&&!inR);ctx.globalAlpha=dimSt?0.3:1;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=major?1.8:1.2;ctx.strokeStyle=inR?'#111':(major?'#333':'#666');
    ctx.stroke();ctx.globalAlpha=1;}
  // 私鉄の駅（JRと同じ駅は、JRの駅が出ていればそちらで表す）
  const pvVis=[];
  if(pvOn){const visJ=new Set(vis);
    for(let i=0;i<PV.s.length;i++){if(!pvStOn(i))continue;const j=PVL.jr[i];if(j!=null&&visJ.has(j))continue;
      const p=PVL.pos[i];const x=p[0]*k+tx,y=p[1]*k+ty;if(x<-40||y<-20||x>vw+40||y>vh+20)continue;
      const R=j!=null?Math.max(2,L.rk[j]):(PVL.nl[i]>=2?3:4);if(z<PV_DOT[R])continue;pvVis.push(i);
      ctx.globalAlpha=routeOn||hlSet?0.3:1;ctx.beginPath();ctx.arc(x,y,(R<=3?2.8:2.1)*rs,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=1.1;ctx.strokeStyle='#666';ctx.stroke();}
    ctx.globalAlpha=1;}
  // 駅名（重なるものは省く）
  // 発着・経由駅は常に、経路上の駅は一段早く出す
  const ends=new Set();points.forEach(p=>{if(p._st!=null&&routeSt.has(p._st))ends.add(p._st);});
  const tier=i=>ends.has(i)?-1:L.rk[i];
  const labOk=i=>{const t=tier(i);if(t<0)return true;return z>=(routeSt.has(i)?LAB_Z[t]*0.6:LAB_Z[t]);};
  const cand=vis.filter(labOk).map(i=>{const p=L.pos[i];const t=tier(i);return {x:p[0]*k+tx,y:p[1]*k+ty,name:G.s[i][0],t,imp:L.imp[i],
      fade:(routeOn&&!routeSt.has(i))||(hlSet&&!routeOn&&!A().stationLines(i).some(x=>hlSet.has(x.li)))};});
  pvVis.forEach(i=>{const j=PVL.jr[i];const t=j!=null?Math.max(2,L.rk[j]):(PVL.nl[i]>=2?3:4);if(z<Math.max(LAB_Z[t],PV_DOT[t]))return;const p=PVL.pos[i];
    cand.push({x:p[0]*k+tx,y:p[1]*k+ty,name:PV.s[i][0],t,imp:PVL.nl[i]*12,fade:routeOn||!!hlSet});});
  cand.sort((a,b)=>a.t-b.t||b.imp-a.imp);
  const boxes=[];ctx.textBaseline='middle';
  const fsOf=t=>{const T=Math.max(0,t);const g=z/Math.max(0.35,LAB_Z[T]);const f=z<0.35?0.88:Math.max(1,Math.min(1.35,1+0.18*Math.log2(g)));return Math.round(FS[T]*f*2)/2;};
  // 駅名は、名前を出す駅の点と先に置いた駅名には重ねない
  cand.forEach(c=>boxes.push([c.x-3,c.y-3,c.x+3,c.y+3]));
  for(const c of cand){const {x,y,name,t}=c;const fs=fsOf(t);
    ctx.font=`${FW[Math.max(0,t)]} ${fs}px "Hiragino Sans","Noto Sans JP",sans-serif`;const w=ctx.measureText(name).width,h=fs+2;
    const o=t<0?11:t<=1?8:6;const tries=[[x+o,y-h/2],[x-o-w,y-h/2],[x-w/2,y-h-o+1],[x-w/2,y+o-1]];let ok=null;
    for(const [bx,by] of tries){const b=[bx-1,by-1,bx+w+1,by+h+1];if(boxes.some(o=>!(b[2]<o[0]||b[0]>o[2]||b[3]<o[1]||b[1]>o[3])))continue;ok=b;break;}
    if(!ok)continue;boxes.push(ok);ctx.globalAlpha=c.fade?0.45:1;
    ctx.lineWidth=Math.max(3,fs*0.26);ctx.strokeStyle=dk?'rgba(13,18,25,.95)':'rgba(255,255,255,.95)';ctx.strokeText(name,ok[0]+1,ok[1]+1+h/2);
    ctx.fillStyle=t>=3?(dk?'#c3ccd6':'#3a3f48'):(dk?'#eef2f6':'#111318');ctx.fillText(name,ok[0]+1,ok[1]+1+h/2);}
  visSet=new Set(vis);pvVisSet=new Set(pvVis);
  ctx.globalAlpha=1;
  // 経路の発着
  if(routeR&&points.length){points.forEach((pt,j)=>{if(pt._st==null)return;const p=L.pos[pt._st];const x=p[0]*k+tx,y=p[1]*k+ty;
    ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fillStyle=j===0?'#34c759':(j===points.length-1?'#ff3b30':'#0a84ff');ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();});}
}
function req(){if(need)return;need=true;requestAnimationFrame(draw);}
function resize(){if(!cv)return;dpr=window.devicePixelRatio||1;vw=window.innerWidth;vh=window.innerHeight;cv.width=Math.round(vw*dpr);cv.height=Math.round(vh*dpr);cv.style.width=vw+'px';cv.style.height=vh+'px';req();}
function viewRect(){let top=110,bot=vh;const rs=$('routeSheet');if(rs&&rs.classList.contains('open')){const r=rs.getBoundingClientRect();if(r.top>top+120)bot=r.top;}return [12,top,vw-12,bot-12];}
function fitBox(b,maxK){const [l,t,r,bt]=viewRect();const w=Math.max(1,b[2]-b[0]),h=Math.max(1,b[3]-b[1]);k=Math.min((r-l)/w,(bt-t)/h);if(maxK)k=Math.min(k,maxK);k=Math.max(0.05,Math.min(14,k));
  tx=(l+r)/2-(b[0]+b[2])/2*k;ty=(t+bt)/2-(b[1]+b[3])/2*k;req();}
function bboxOf(pts){const b=[Infinity,Infinity,-Infinity,-Infinity];pts.forEach(p=>{b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1]);});return b;}

/* ---------- 操作 ---------- */
const ptrs=new Map();let pinch=null,moved=0,downT=0,downP=null;
function zoomAt(f,x,y){const nk=Math.max(0.05,Math.min(14,k*f));f=nk/k;tx=x-(x-tx)*f;ty=y-(y-ty)*f;k=nk;req();}
function onDown(e){cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,[e.clientX,e.clientY]);moved=0;downT=Date.now();downP=[e.clientX,e.clientY];
  if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),m:[(a[0]+b[0])/2,(a[1]+b[1])/2]};}}
function onMove(e){if(!ptrs.has(e.pointerId))return;const prev=ptrs.get(e.pointerId);ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptrs.size===2&&pinch){const [a,b]=[...ptrs.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    tx+=m[0]-pinch.m[0];ty+=m[1]-pinch.m[1];zoomAt(d/pinch.d,m[0],m[1]);pinch={d,m};moved+=10;return;}
  const dx=e.clientX-prev[0],dy=e.clientY-prev[1];moved+=Math.abs(dx)+Math.abs(dy);if(moved>4){tx+=dx;ty+=dy;req();if(pop)closePop();}}
function onUp(e){ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;
  if(ptrs.size===0&&moved<6&&Date.now()-downT<500&&downP)tap(downP[0],downP[1]);}
function onWheel(e){e.preventDefault();zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?0.01:0.0018)),e.clientX,e.clientY);if(pop)closePop();}
function tap(x,y){const G=A().G;let best=-1,bd=16;
  for(let i=0;i<G.s.length;i++){const p=L.pos[i];const sx=p[0]*k+tx,sy=p[1]*k+ty;const d=Math.hypot(sx-x,sy-y);if(d<bd){if(visSet&&!visSet.has(i))continue;bd=d;best=i;}}
  if(best>=0){stationPop(best,x,y);return;}
  if(PVL&&pvVisSet){let pb=-1,pd=14;pvVisSet.forEach(i=>{const p=PVL.pos[i];const d=Math.hypot(p[0]*k+tx-x,p[1]*k+ty-y);if(d<pd){pd=d;pb=i;}});if(pb>=0){pvStationPop(pb,x,y);return;}}
  // 線
  let bl=-1;bd=9;L.lines.forEach(LN=>{if(!lineOn(LN.li))return;for(let i=0;i+1<LN.v.length;i++){const a=LN.v[i],b=LN.v[i+1];if(isNaN(a.x)||isNaN(b.x))continue;
    const ax=a.x*k+tx,ay=a.y*k+ty,bx=b.x*k+tx,by=b.y*k+ty;const dx=bx-ax,dy=by-ay;const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/((dx*dx+dy*dy)||1)));
    const d=Math.hypot(ax+dx*t-x,ay+dy*t-y);if(d<bd){bd=d;bl=LN.li;}}});
  if(bl>=0){linePop(A().G.l[bl][0],x,y);return;}
  if(PVL&&(pvtRegOn('kanto')||pvtRegOn('kansai'))){let pl=-1;bd=9;PV.l.forEach((l,li)=>{if(!pvtRegOn(l[2]))return;l[4].forEach(ch=>{for(let i=0;i+1<ch.length;i++){const a=PVL.pos[ch[i]],b=PVL.pos[ch[i+1]];
      const ax=a[0]*k+tx,ay=a[1]*k+ty,dx=b[0]*k+tx-ax,dy=b[1]*k+ty-ay;const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/((dx*dx+dy*dy)||1)));const d=Math.hypot(ax+dx*t-x,ay+dy*t-y);if(d<bd){bd=d;pl=li;}}});});
    if(pl>=0){pvLinePop(pl,x,y);return;}}
  closePop();}
// JRの駅に乗り入れる私鉄（表示中のものだけ）
function pvAt(j){if(!PVL||!(pvtRegOn('kanto')||pvtRegOn('kansai')))return '';const set=new Set();
  PVL.jr.forEach((x,i)=>{if(x===j&&pvStOn(i))pvLinesOf(i).forEach(li=>{if(pvtRegOn(PV.l[li][2]))set.add(li);});});
  return set.size?`<div class="sp-m">私鉄</div><div class="sp-ls">${[...set].map(li=>`<button class="sp-l" data-li="${li}">${pvLineHtml(li)}</button>`).join('')}</div>`:'';}
function pvLinesOf(i){return PV.l.map((l,li)=>l[4].some(ch=>ch.includes(i))?li:-1).filter(li=>li>=0);}
function pvLineHtml(li){const r=A(),l=PV.l[li];return `<span class="pv-dot" style="background:${r.esc(l[1])}"></span>${r.esc(l[0])}<small>${r.esc(l[3])}</small>`;}
function pvStationPop(i,x,y){const r=A();const ls=pvLinesOf(i);const j=PVL.jr[i];
  openPop(`<div class="sp-h">${r.esc(PV.s[i][0])}駅<button class="sp-x">✕</button></div><div class="sp-ls">${ls.map(li=>`<button class="sp-l" data-li="${li}">${pvLineHtml(li)}</button>`).join('')}</div>`
    +(j!=null?`<div class="sp-b"><button class="mx-k" data-jr="1">JR ${r.esc(r.stDisplay(j))}</button></div>`:''),x,y);
  pop.querySelectorAll('.sp-l').forEach(b=>b.onclick=()=>{const li=+b.dataset.li;pvFit(li);pvLinePop(li,vw/2,140);});
  const jb=pop.querySelector('[data-jr]');if(jb)jb.onclick=()=>stationPop(j,x,y);}
function pvLinePop(li,x,y){const r=A(),l=PV.l[li];const ids=[];l[4].forEach(ch=>ch.forEach(i=>{if(!ids.includes(i))ids.push(i);}));
  openPop(`<div class="sp-h"><span>${r.esc(l[0])}</span><button class="sp-x">✕</button></div><div class="sp-m">${r.esc(l[3])}・${ids.length}駅</div><div class="popup rl-pop"><div class="rl-sts">${ids.map(i=>`<span>${r.esc(PV.s[i][0])}</span>`).join('')}</div></div>`,x,y);}
function pvFit(li){const pts=[];PV.l[li][4].forEach(ch=>ch.forEach(i=>pts.push(PVL.pos[i])));if(pts.length)fitBox(bboxOf(pts),6);}
function placePop(x,y){pop.style.left=Math.max(8,Math.min(vw-pop.offsetWidth-8,x+12))+'px';pop.style.top=Math.max(110,Math.min(viewRect()[3]-pop.offsetHeight,y+12))+'px';}
function stationPop(i,x,y){const r=A(),G=r.G,s=G.s[i];const ls=r.stationLines(i);
  openPop(`<div class="sp-h">${r.esc(r.stDisplay(i))}<button class="sp-x">✕</button></div><div class="sp-m">${r.esc(r.PREF_NAMES[s[4]]||'')}</div>
    <div class="sp-ls">${ls.map(x=>{const st=r.lineStyle(x.li);return `<button class="sp-l" data-n="${r.esc(x.n)}"><span class="mx-code${x.k===2?' shk':''}" style="--lc:${st.c}">${r.esc(st.code)}</span>${r.esc(x.n)}</button>`;}).join('')}</div>
    ${pvAt(i)}<div class="sp-b"><button class="mx-k" data-a="from">出発</button><button class="mx-k" data-a="to">着・経由に追加</button></div>`,x,y);
  pop.querySelectorAll('.sp-l[data-n]').forEach(b=>b.onclick=()=>{closePop();window.railLine(b.dataset.n);});
  pop.querySelectorAll('.sp-l[data-li]').forEach(b=>b.onclick=()=>{const li=+b.dataset.li;pvFit(li);pvLinePop(li,vw/2,140);});
  pop.querySelector('[data-a="from"]').onclick=()=>{closePop();r.addStation(i,'from');};
  pop.querySelector('[data-a="to"]').onclick=()=>{closePop();r.addStation(i);};}
function linePop(name,x,y){const html=A().lineInfoHtml(name);if(!html)return;openPop(`<div class="sp-h"><span></span><button class="sp-x">✕</button></div>`+html,x,y);}
function openPop(html,x,y){if(!pop){pop=document.createElement('div');pop.id='schemPop';document.body.appendChild(pop);}pop.innerHTML=html;pop.style.display='block';
  const xb=pop.querySelector('.sp-x');if(xb)xb.onclick=closePop;placePop(x,y);}
function closePop(){if(pop)pop.style.display='none';}

/* ---------- 表示の切替 ---------- */
const css=document.createElement('style');css.textContent=`
#railSchem{position:fixed;left:0;top:0;z-index:3;display:none;touch-action:none;cursor:grab;}
#railSchem.show{display:block;} #railSchem:active{cursor:grabbing;}
#schemPop{position:fixed;z-index:40;display:none;width:min(300px,calc(100vw - 16px));max-height:56vh;overflow:auto;background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:6px;box-shadow:0 8px 26px rgba(0,0,0,.25);font-size:12.5px;}
#schemPop .sp-h{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--mx-h);color:var(--mx-h-fg);font-weight:900;font-size:14px;padding:5px 6px 5px 10px;}
#schemPop .sp-x{border:none;background:none;color:inherit;font-size:15px;cursor:pointer;min-width:28px;min-height:26px;}
#schemPop .sp-m{color:var(--muted);font-size:11px;font-weight:700;padding:4px 10px 0;}
#schemPop .sp-ls{display:flex;flex-direction:column;padding:4px 6px;}
#schemPop .sp-l{display:flex;align-items:center;gap:7px;border:none;border-bottom:1px dotted var(--line);background:none;color:var(--fg);font-weight:800;font-size:12.5px;padding:5px 4px;cursor:pointer;text-align:left;}
#schemPop .sp-b{display:flex;gap:4px;padding:6px;border-top:1px solid var(--line);} #schemPop .sp-b .mx-k{flex:1;}
#schemPop .popup{padding:6px 10px 10px;} #schemPop .popup h3{font-size:14px;margin:2px 0 4px;}
#schemPop .sp-l small{margin-left:auto;color:var(--muted);font-size:10.5px;font-weight:700;}
#schemPop .pv-dot{display:inline-block;width:10px;height:4px;border-radius:1px;flex:none;}
#schemLay{position:fixed;left:10px;top:calc(112px + env(safe-area-inset-top));z-index:5;display:none;flex-direction:column;gap:1px;padding:3px 4px;
  background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.15);font-size:10px;font-weight:800;line-height:1.15;opacity:.94;user-select:none;}
html.schem #schemLay{display:flex;}
#schemLay label{display:flex;align-items:center;gap:3px;cursor:pointer;padding:0 2px;white-space:nowrap;}
#schemLay label.sub{padding-left:13px;}
#schemLay label.off{opacity:.4;}
#schemLay input{width:11px;height:11px;margin:0;accent-color:var(--mx-on,#16447a);}
#schemLay i{display:inline-block;width:9px;height:3px;border-radius:1px;}
#schemLay .lic{font-size:8px;font-weight:600;color:var(--muted);padding:1px 2px 0;display:none;}
#schemLay.pv .lic{display:block;}
`;document.head.appendChild(css);
function ensure(){if(!cv){cv=document.createElement('canvas');cv.id='railSchem';document.body.appendChild(cv);ctx=cv.getContext('2d');
    cv.addEventListener('pointerdown',onDown);cv.addEventListener('pointermove',onMove);cv.addEventListener('pointerup',onUp);cv.addEventListener('pointercancel',onUp);
    cv.addEventListener('wheel',onWheel,{passive:false});cv.addEventListener('dblclick',e=>zoomAt(2,e.clientX,e.clientY));
    window.addEventListener('resize',resize);
    new MutationObserver(req).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});}
  if(!L){L=build();buildLand();if(PV)PVL=buildPvt();}
  layUi();}
function layUi(){let p=$('schemLay');
  if(!p){p=document.createElement('div');p.id='schemLay';p.setAttribute('role','group');p.setAttribute('aria-label','表示する路線');
    const row=(k,t,c,sub)=>`<label class="${sub?'sub':''}" data-k="${k}"><input type="checkbox" data-k="${k}">${c?`<i style="background:${c}"></i>`:''}${t}</label>`;
    p.innerHTML=row('shk','新幹線','#1d5fb4')+row('jr','JR在来線','#2fa84f')+row('pvt','私鉄','#8a8f98')+row('kanto','関東圏','',1)+row('kansai','関西圏','',1)+'<div class="lic">私鉄 © OpenStreetMap contributors</div>';
    document.body.appendChild(p);
    p.querySelectorAll('input').forEach(inp=>inp.onchange=()=>{const k=inp.dataset.k;LAY[k]=inp.checked;
      if(k==='pvt'&&LAY.pvt&&!LAY.kanto&&!LAY.kansai){LAY.kanto=LAY.kansai=true;}
      if((k==='kanto'||k==='kansai')&&inp.checked)LAY.pvt=true;
      saveLay();layUi();req();});}
  p.querySelectorAll('input').forEach(inp=>{inp.checked=!!LAY[inp.dataset.k];});
  p.querySelectorAll('label.sub').forEach(l=>l.classList.toggle('off',!LAY.pvt));
  const pv=LAY.pvt&&(LAY.kanto||LAY.kansai);p.classList.toggle('pv',pv);if(pv)loadPvt();}
function show(v,quiet){on=!!v;try{localStorage.setItem(SK,on?'1':'0');}catch(e){}
  if(on){ensure();resize();cv.classList.add('show');document.documentElement.classList.add('schem');if(!quiet||!tx)fitBox(routeR?routeBox():L.bbox);}
  else{if(cv)cv.classList.remove('show');document.documentElement.classList.remove('schem');closePop();}
  segUi();}
function routeBox(){const G=A().G;const pts=[];routeR.trains.forEach(t=>t.legs.forEach(l=>{const ids=G.l[l.li][3];for(let q=Math.min(l.a,l.b);q<=Math.max(l.a,l.b);q++)pts.push(L.pos[ids[q]]);}));return bboxOf(pts);}
function segUi(){const seg=$('baseSeg');if(!seg)return;const b=$('schemBtn');if(b)b.classList.toggle('on',on);
  if(on)seg.querySelectorAll('button:not(#schemBtn)').forEach(x=>x.classList.remove('on'));
  else if(typeof baseType!=='undefined')seg.querySelectorAll('button:not(#schemBtn)').forEach(x=>x.classList.toggle('on',x.dataset.b===baseType));}
function boot(){const seg=$('baseSeg');if(seg&&!$('schemBtn')){const b=document.createElement('button');b.type='button';b.id='schemBtn';b.textContent='路線図';seg.appendChild(b);
    b.onclick=()=>show(!on);
    seg.querySelectorAll('button:not(#schemBtn)').forEach(x=>x.addEventListener('click',()=>{if(on)show(false);}));}
  if(window.railPrefGeo)landGeo=window.railPrefGeo;
  let saved='0';try{saved=localStorage.getItem(SK)||'0';}catch(e){}
  if(saved==='1')show(true);}
window.railSchem={boot,on:()=>on,
  route(r){routeR=r||null;if(on&&L){if(routeR)fitBox(routeBox(),3);req();}},
  hl(set){hlSet=set||null;req();},
  showLine(name){const r=A();const lis=r.lisOf(name);this.fitLines(lis);linePop(name,vw/2,140);},
  fitLines(lis){if(!on||!L)return;const pts=[];lis.forEach(li=>L.lines[li].v.forEach(v=>{if(!isNaN(v.x))pts.push([v.x,v.y]);}));if(pts.length)fitBox(bboxOf(pts),6);},
  fitStations(arr){if(!on||!L||!arr.length)return;fitBox(bboxOf(arr.map(i=>L.pos[i])),6);},
  focusStation(i){if(!on||!L)return;const p=L.pos[i];const [l,t,r2,b]=viewRect();k=Math.max(k,2.5);tx=(l+r2)/2-p[0]*k;ty=(t+b)/2-p[1]*k;req();setTimeout(()=>stationPop(i,(l+r2)/2,(t+b)/2),30);},
  setLand(geo){landGeo=geo;if(L){buildLand();req();}}};
if(window.__railBooted)boot();
})();
