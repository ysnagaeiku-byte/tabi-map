/* たびマップ 鉄道マップ：運転系統とパターンダイヤによる経路探索（window.RailDia）
   - 系統データは rail/rail-svc.js（window.RAIL_SVC）。各社の2026年3月ダイヤ改正の公開情報をもとにした運行パターン（毎時○本・始発・終発）で、
     実際の時刻表と分単位で一致するものではない。
   - 探索は RAPTOR（乗換回数ごとの最早着）。
*/
(function(){
'use strict';
let G=null,RF=null,ADJ=null,NAMEIDX=null;
let ROUTES=[];          // 系統の片方向ごと {svc,dir,stops:[st],off:[分],legs:[[leg...] 区間ごと],trips:[発分(起点)],km:[累計km]}
let BYST=null;          // 駅→[[route,pos]...]
const DAY=1440;

/* ---------- 経路（線路）の解決 ---------- */
function buildAdj(){ADJ=G.s.map(()=>[]);G.l.forEach((L,li)=>{const p=L[3],km=L[4];for(let j=0;j+1<p.length;j++){const d=Math.abs(km[j+1]-km[j])/10;
  ADJ[p[j]].push({to:p[j+1],li,a:j,b:j+1,d,k:L[2]});ADJ[p[j+1]].push({to:p[j],li,a:j+1,b:j,d,k:L[2]});}});
  NAMEIDX=new Map();G.s.forEach((s,i)=>{const n=s[0];if(!NAMEIDX.has(n))NAMEIDX.set(n,[]);NAMEIDX.get(n).push(i);});}
function idsOf(name){return NAMEIDX.get(name)||[];}
// a（駅idの集合）→ 名前bの駅 への最短（km＋路線変更の小さな罰則）。kinds: 使ってよい路線種別
function shortest(srcIds,dstName,kinds,hintLi){const dst=new Set(idsOf(dstName));if(!dst.size)return null;
  if(hintLi!=null){const p=G.l[hintLi][3];for(const s of srcIds){const a=p.indexOf(s);if(a<0)continue;for(const t of dst){
      // 同じ駅が2回出る環状線は近い方へ（出発駅そのものは除く）
      let b=-1;p.forEach((x,i)=>{if(x===t&&i!==a&&(b<0||Math.abs(i-a)<Math.abs(b-a)))b=i;});if(b<0)continue;
      const steps=[];const d=b>=a?1:-1;for(let j=a;j!==b;j+=d)steps.push({li:hintLi,a:j,b:j+d,to:p[j+d]});return {end:t,steps};}}
    return null;}
  const dist=new Map(),prev=new Map(),pq=[];const key=(s,li)=>s*1024+(li+1);
  const push=(c,k)=>{pq.push([c,k]);pq.sort((x,y)=>x[0]-y[0]);};
  srcIds.forEach(s=>{dist.set(key(s,-1),0);push(0,key(s,-1));});
  let best=null;let guard=0;
  while(pq.length&&guard++<200000){const [c,k]=pq.shift();if(c>(dist.get(k)??Infinity))continue;const s=Math.floor(k/1024),li=k%1024-1;
    if(dst.has(s)){best=k;break;}
    for(const e of ADJ[s]){if(!kinds.includes(e.k))continue;const nc=c+e.d+(li>=0&&e.li!==li?2:0);const nk=key(e.to,e.li);
      if(nc<(dist.get(nk)??Infinity)){dist.set(nk,nc);prev.set(nk,{k,e});push(nc,nk);}}}
  if(best==null)return null;const steps=[];for(let k=best;prev.has(k);){const p=prev.get(k);steps.push({li:p.e.li,a:p.e.a,b:p.e.b,to:p.e.to});k=p.k;}steps.reverse();
  return {end:Math.floor(best/1024),steps};}

/* ---------- ダイヤ文字列 ---------- */
// "5:00-9:00/6 9:00-17:00/10 6:12 23:40" → [分...]（起点発）
function tmin(s){const m=/^(\d{1,2}):(\d{2})$/.exec(s);return m?(+m[1])*60+(+m[2]):null;}
function parseDia(str){const out=[];if(!str)return out;String(str).trim().split(/\s+/).forEach(tok=>{
    let m=/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})\/(\d+(?:\.\d+)?)$/.exec(tok);
    if(m){const a=tmin(m[1]),b=tmin(m[2]),h=+m[3];for(let t=a;t<b+0.01;t+=h)out.push(Math.round(t));return;}
    const t=tmin(tok);if(t!=null)out.push(t);});
  return [...new Set(out)].sort((a,b)=>a-b);}

/* ---------- 系統の構築 ---------- */
const KIND_LINES={L:[0,1],R:[0,1],X:[0,1],S:[2],M:[2,0,1],F:[3]};
function buildService(svc,errs){
  const kinds=KIND_LINES[svc.k]||[0,1];
  // 経由点 "駅" または "駅|線番号"
  const wps=svc.p.map(w=>{const [n,h]=String(w).split('|');return {n,h:h!=null?+h:null};});
  let cur=idsOf(wps[0].n);if(!cur.length){errs.push(svc.n+': 駅なし '+wps[0].n);return null;}
  const steps=[];let start=null;
  for(let i=1;i<wps.length;i++){const r=shortest(cur,wps[i].n,kinds,wps[i].h);if(!r){errs.push(svc.n+': 経路なし '+wps[i-1].n+'→'+wps[i].n);return null;}
    if(start==null)start=r.steps.length?G.l[r.steps[0].li][3][r.steps[0].a]:r.end;steps.push(...r.steps);cur=[r.end];}
  const seq=[start];steps.forEach(x=>seq.push(x.to));
  // 停車駅
  let stopSet=null;if(svc.st){stopSet=new Set(svc.st);}
  const skip=svc.x?new Set(svc.x):null;
  const isStop=(i,k)=>k===0||k===seq.length-1||((!stopSet||stopSet.has(G.s[i][0]))&&!(skip&&skip.has(G.s[i][0])));
  const stops=[],legs=[],kmAt=[];let km=0,curLegs=[];
  seq.forEach((s,k)=>{if(k>0){const x=steps[k-1];const L=G.l[x.li];km+=Math.abs(L[4][x.b]-L[4][x.a])/10;curLegs.push({li:x.li,a:x.a,b:x.b});}
    if(isStop(s,k)){if(k>0)legs.push(RF.mergeLegs(curLegs));curLegs=[];stops.push(s);kmAt.push(km);}});
  if(stopSet){const miss=[...stopSet].filter(n=>!seq.some(i=>G.s[i][0]===n));if(miss.length)errs.push(svc.n+': 経路上にない停車駅 '+miss.join(','));}
  const total=svc.t||(km/(svc.v||45)*60);
  const off=kmAt.map(x=>Math.round(km?x/km*total:0));
  // 停車駅が多いのに所要が短すぎる等は区間比例で十分とする
  return {stops,legs,off,km:kmAt,totalKm:km};}
function init(graph,rf,data){G=graph;RF=rf;buildAdj();ROUTES=[];const errs=[];
  (data||window.RAIL_SVC||[]).forEach((svc,si)=>{const b=buildService(svc,errs);if(!b)return;
    const mk=(dir)=>{const stops=dir?b.stops.slice().reverse():b.stops;const T=b.off[b.off.length-1];
      const off=dir?b.off.slice().reverse().map(x=>T-x):b.off;const km=dir?b.km.slice().reverse().map(x=>b.totalKm-x):b.km;
      const legs=dir?b.legs.slice().reverse().map(ls=>ls.slice().reverse().map(l=>({li:l.li,a:l.b,b:l.a}))):b.legs;
      const base=parseDia(dir?(svc.d2||svc.d):svc.d);const trips=[];for(const day of [-1,0,1,2])base.forEach(t=>trips.push(t+day*DAY));
      ROUTES.push({svc,si,dir,stops,off,km,legs,trips});};
    mk(0);if(!svc.one)mk(1);});
  BYST=G.s.map(()=>[]);ROUTES.forEach((r,ri)=>r.stops.forEach((s,p)=>{if(p<r.stops.length-1)BYST[s].push([ri,p]);}));
  return errs;}

/* ---------- 探索（RAPTOR） ---------- */
const KORD={L:0,R:1,F:2,X:3,M:4,S:5};
function xferMin(prevK,k){if(prevK==null)return 0;if(prevK==='S'||k==='S'||k==='M'||prevK==='M')return(prevK===k?6:8);if(k==='X'||prevK==='X')return 5;return 3;}
function lowerBound(arr,v){let lo=0,hi=arr.length;while(lo<hi){const m=(lo+hi)>>1;if(arr[m]<v)lo=m+1;else hi=m;}return lo;}
// from,to: 駅id, t0: 分（出発日0時基準）, opt: {allow:{L,R,X,S,M,F}, maxRounds}
function search(from,to,t0,opt){opt=opt||{};const allow=opt.allow||{L:1,R:1,X:1,S:1,M:1,F:1};const K=opt.maxRounds||7;
  const N=G.s.length;const best=new Float64Array(N).fill(Infinity);const lab=[];const res=[];
  let prevArr=new Map([[from,{t:t0,k:opt.k0||null,ri:opt.ri0}]]);const tau=new Map(prevArr);best[from]=t0;
  let bestTo=Infinity;
  for(let round=1;round<=K;round++){
    const cur=new Map();const par=new Map();
    // 対象の系統と乗り始め位置
    const q=new Map();prevArr.forEach((v,s)=>{for(const [ri,p] of BYST[s]){const r=ROUTES[ri];if(!allow[r.svc.k])continue;const o=q.get(ri);if(o==null||p<o)q.set(ri,p);}});
    // 同着なら普通・快速を先に（特急・新幹線は後から上書きしない）
    [...q].sort((x,y)=>KORD[ROUTES[x[0]].svc.k]-KORD[ROUTES[y[0]].svc.k]).forEach(([ri,p0])=>{const r=ROUTES[ri];let trip=-1,bpos=-1,bk=null;
      for(let p=p0;p<r.stops.length;p++){const s=r.stops[p];
        if(trip>=0&&p>bpos){const arr=r.trips[trip]+r.off[p];
          // 短い区間の特急・新幹線は遅い扱い（普通で同じくらいに着くなら普通を選ぶ）
          const rk=r.km[p]-r.km[bpos],fast=r.svc.k==='X'||r.svc.k==='S'||r.svc.k==='M';
          const eff=arr+(fast?(rk<15?20:rk<30?5:0):0);
          if(eff<best[s]&&eff<bestTo){best[s]=eff;cur.set(s,{t:arr,k:r.svc.k,ri});par.set(s,{ri,trip,from:bpos,to:p,prev:bk});if(s===to)bestTo=eff;}}
        const pv=tau.get(s);if(pv&&p<r.stops.length-1){const need=pv.t+(pv.ri===ri?0:xferMin(pv.k,r.svc.k))-r.off[p];
          if(trip<0||r.trips[trip]>need){const x=lowerBound(r.trips,need);if(x<r.trips.length&&(trip<0||x<trip)){trip=x;bpos=p;bk=s;}}}}});
    lab.push(par);
    if(cur.has(to))res.push({round,arr:cur.get(to).t,legs:reconstruct(lab,round,from,to)});
    if(!cur.size)break;
    cur.forEach((v,s)=>tau.set(s,v));prevArr=cur;}
  return res;}
// lab[k] は k+1 回目の乗車で改善した駅の親。同じ駅が前の周回で改善していることもあるので後ろから辿る
function reconstruct(lab,round,from,to){const out=[];let s=to;let k=round-1;
  while(k>=0&&s!==from){let pr=null;for(let j=k;j>=0;j--){if(lab[j].has(s)){pr=lab[j].get(s);k=j;break;}}if(!pr)return null;
    const r=ROUTES[pr.ri];out.unshift({ri:pr.ri,svc:r.svc,dir:r.dir,from:r.stops[pr.from],to:r.stops[pr.to],dep:r.trips[pr.trip]+r.off[pr.from],arr:r.trips[pr.trip]+r.off[pr.to],
      legs:RF.mergeLegs([].concat(...r.legs.slice(pr.from,pr.to))),km:r.km[pr.to]-r.km[pr.from],stops:r.stops.slice(pr.from,pr.to+1),stopOff:r.off.slice(pr.from,pr.to+1).map(o=>r.trips[pr.trip]+o)});
    s=pr.prev;k--;}
  return s===from?out:null;}
// 最も遅い出発で着時刻に間に合う経路（到着指定）
function searchArrive(from,to,tArr,opt){let t=tArr-180,bestR=null;
  for(let it=0;it<10;it++){const rs=search(from,to,t,opt).filter(x=>x.legs);const ok=rs.filter(x=>x.arr<=tArr);
    if(ok.length){const b=ok[ok.length-1];if(!bestR||b.legs[0].dep>bestR.legs[0].dep)bestR=b;t=b.legs[0].dep+1;}
    else{if(bestR)break;const a=rs.length?rs[rs.length-1].arr:tArr+600;t-=Math.max(30,a-tArr+30);}}
  return bestR;}
function services(){return (window.RAIL_SVC||[]);}
function routesAt(s){return BYST?BYST[s].map(([ri,p])=>ROUTES[ri]):[];}
window.RailDia={init,search,searchArrive,parseDia,routesAt,services,get ROUTES(){return ROUTES;}};
if(typeof module!=='undefined')module.exports=window.RailDia;
})();
