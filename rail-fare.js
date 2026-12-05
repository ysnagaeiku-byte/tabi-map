/* たびマップ 鉄道マップ：JR 運賃・料金計算エンジン（rail-fare.js）
   データ: rail/rail-graph.json（駅・路線・営業キロ・特定都区市内）、rail/rail-fare-data.json（運賃表・料金表）
   出典: JR各社の旅客営業規則・きっぷのルール・運賃表（jr-group.jp 集約）、JR九州 運賃改定ガイドブック(2025)、
         JR東海「LINEからEXサービス」特定額表(2025-07)から逆算した新幹線特急料金、Wikipedia（路線の駅とキロ程）。
   ブラウザ（window.RailFare）と node（module.exports）の両方で動く。 */
(function(root){
'use strict';
const CO_NAME={H:'JR北海道',E:'JR東日本',C:'JR東海',W:'JR西日本',S:'JR四国',K:'JR九州'};
const ISLAND={H:1,S:1,K:1};
let G=null,T=null,ADJ=null,BYNAME=null,LINEPOS=null;

/* ---------- 初期化 ---------- */
function init(graph,tables){
  G=graph;T=tables;ADJ=[];BYNAME=new Map();LINEPOS=[];
  G.s.forEach((s,i)=>{ADJ.push([]);const k=s[0];if(!BYNAME.has(k))BYNAME.set(k,[]);BYNAME.get(k).push(i);});
  G.l.forEach((l,li)=>{const p=l[3],km=l[4],m=new Map();p.forEach((s,i)=>m.set(s,i));LINEPOS.push(m);
    for(let i=0;i+1<p.length;i++){const d=km[i+1]-km[i];ADJ[p[i]].push({to:p[i+1],li,a:i,b:i+1,d});ADJ[p[i+1]].push({to:p[i],li,a:i+1,b:i,d});}});
  G.zoneOf=[];G.z.forEach((z,zi)=>{z.set=new Set(z.s);});
  return api;
}
function stName(i){const s=G.s[i];return s[0];}
function stLabel(i){const s=G.s[i];return s[3]?s[0]+'（'+s[3]+'）':s[0];}
function lineName(li){return G.l[li][0];}
function findStation(name){const raw=String(name||'').trim();const q=(raw.match(/[（(]([^)）]+)[)）]/)||[])[1]||'';const n=raw.replace(/[（(].*$/,'').replace(/駅$/,'').trim();
  const r=(BYNAME.get(n)||[]).slice();r.sort((a,b)=>(q?((G.s[b][3]===q)-(G.s[a][3]===q)):0)||(ADJ[b].length-ADJ[a].length));return r;}
function nearestStation(lat,lng,maxKm){let bi=-1,bd=Infinity;const c=Math.cos(lat*Math.PI/180);
  G.s.forEach((s,i)=>{const dy=(s[1]-lat)*111.2,dx=(s[2]-lng)*111.2*c,d=dx*dx+dy*dy;if(d<bd){bd=d;bi=i;}});
  bd=Math.sqrt(bd);return (maxKm==null||bd<=maxKm)?{i:bi,km:bd}:null;}

/* ---------- 経路探索 ---------- */
// 速度（営業キロ/時）の目安。新幹線の営業キロは在来線と同じ（実キロより長い）ため、営業キロ基準の速度で見積もる
function lineSpeed(li){const l=G.l[li],n=l[0];if(l[2]===3)return 11;
  if(l[2]===2){if(/東海道|山陽/.test(n))return 215;if(/東北/.test(n))return 195;if(/九州|北海道/.test(n))return 175;return 170;}
  if(l[2]===1)return 38;return 52;}
// 特急の表定速度（目安・km/h）。表にない路線は75km/h
const EXP_SPEED={'東海道本線':90,'中央本線':90,'常磐線':90,'北陸本線':100,'湖西線':115,'千歳線':90,'函館本線':85,'室蘭本線':85,'石勝線':85,'鹿児島本線':85,'日豊本線':80,'長崎本線':85,'篠ノ井線':80,'予讃線':80,'本四備讃線':80,'宇野線':80,'智頭急行線':95,'山陰本線':75,'土讃線':70,'紀勢本線':70,'高山本線':65,'宗谷本線':70,'石北本線':65,'根室本線':70,'久大本線':60,'豊肥本線':60,'因美線':70};
function expSpeed(li){const n=G.l[li][0];return EXP_SPEED[n]||75;}
function legTimeMin(li,km,express){const sp=(express&&G.l[li][2]!==2)?expSpeed(li):lineSpeed(li);return km/sp*60+1;}
const XFER_MIN=15;
// 定期の特急が走る在来線（速さ優先の経路探索では特急の速さで見積もる）
const EXP_LINES=new Set(['東海道本線','中央本線','篠ノ井線','常磐線','奥羽本線','羽越本線','白新線','信越本線','北陸本線','湖西線','山陰本線','伯備線','予讃線','土讃線','高徳線','徳島線','牟岐線','本四備讃線','宇野線','鹿児島本線','日豊本線','長崎本線','佐世保線','久大本線','豊肥本線','函館本線','千歳線','室蘭本線','石勝線','根室本線','宗谷本線','石北本線','紀勢本線','阪和線','関西空港線','大阪環状線','福知山線','外房線','総武本線','成田線','伊東線','高崎線','上越線','高山本線','因美線','智頭急行線','播但線','田沢湖線','釧網本線','特急']);
function isExpLine(li){const L=G.l[li];return L[2]!==2&&EXP_LINES.has(L[0]);}
// 特急の走らない区間（同じ路線名でも）：函館本線の長万部〜小樽（山線）、大沼〜森（砂原支線）
const NO_EXP_ST=new Set(['黒松内','熱郛','目名','蘭越','昆布','ニセコ','比羅夫','倶知安','小沢','銀山','然別','仁木','余市','蘭島','塩谷','鹿部','渡島沼尻','渡島砂原','掛澗','尾白内','東森']);
// 特急が走る区間（路線の一部だけ走るもの）
const EXP_SECT={'東海道本線C':[['静岡','富士'],['名古屋','米原']],'山陰本線':[['京都','益田']],'鹿児島本線':[['門司港','熊本']],
  '奥羽本線':[['福島','新庄'],['大曲','青森']],'信越本線':[['直江津','新潟'],['篠ノ井','長野']],'上越線':[['高崎','渋川']],'紀勢本線C':[['多気','新宮']],
  '長崎本線':[['鳥栖','江北']],'根室本線':[['新得','釧路']],'宇野線':[['岡山','茶屋町']],'因美線':[['鳥取','智頭']]};
const sectCache={};
function sectOf(li){if(li in sectCache)return sectCache[li];const L=G.l[li],R=EXP_SECT[L[0]+L[1]]||EXP_SECT[L[0]];if(!R)return sectCache[li]=null;
  const pos=n=>L[3].findIndex(i=>G.s[i][0]===n);sectCache[li]=R.map(([x,y])=>{const p=pos(x),q=pos(y);return p<0||q<0?null:[Math.min(p,q),Math.max(p,q)];}).filter(Boolean);return sectCache[li];}
function isExpEdge(li,a,b){if(!isExpLine(li))return false;if(G.l[li][0]==='函館本線'&&(NO_EXP_ST.has(G.s[a][0])||NO_EXP_ST.has(G.s[b][0])))return false;
  const R=sectOf(li);if(!R)return true;const pm=R.pm||(R.pm=new Map(G.l[li][3].map((x,i)=>[x,i])));const pa=pm.get(a),pb=pm.get(b);return R.some(([x,y])=>pa>=x&&pa<=y&&pb>=x&&pb<=y);}
// 停車する列車が少ない新幹線駅：ここでの乗換は待ち時間を多めに見る
const RARE_XFER=new Set(['新倉敷','新尾道','東広島','新岩国','厚狭','三河安城','岐阜羽島','新富士','掛川','相生','新下関','安中榛名','本庄早稲田','上毛高原','燕三条','浦佐','白石蔵王','くりこま高原','水沢江刺','新花巻','いわて沼宮内','二戸','七戸十和田','奥津軽いまべつ','木古内','飯山','糸魚川','黒部宇奈月温泉','新高岡','芦原温泉','越前たけふ','新大牟田','新玉名','新水俣','出水','川内','筑後船小屋','新鳥栖','嬉野温泉','新大村']);
/* mode: 'time'（速さ優先） / 'km'（営業キロ最短） / 'local'（新幹線・特急を使わない）
   opt: noShk 新幹線を使わない / noExp 特急の速さを使わない / ferry 航路を使う / xfer 乗換の重み（分） / shkBias 新幹線の重み倍率 / convPen 特急の走らない在来線の重み倍率 */
function route(fromI,toI,opt){
  opt=opt||{};const mode=opt.mode||'time';const N=G.s.length;
  const noShk=opt.noShk||mode==='local',noExp=opt.noExp||mode==='local',XF=opt.xfer!=null?opt.xfer:XFER_MIN,sb=opt.shkBias||1,cp=opt.convPen||1;
  // 状態=(駅,路線)。路線の乗換に乗換時間を加える
  const key=(s,li)=>s*1024+(li+1);const dist=new Map(),prev=new Map();const pq=[];
  const push=(c,k)=>{pq.push([c,k]);let i=pq.length-1;while(i>0){const p=(i-1)>>1;if(pq[p][0]<=pq[i][0])break;[pq[p],pq[i]]=[pq[i],pq[p]];i=p;}};
  const pop=()=>{const t=pq[0],l=pq.pop();if(pq.length){pq[0]=l;let i=0;for(;;){let a=2*i+1,b=a+1,m=i;if(a<pq.length&&pq[a][0]<pq[m][0])m=a;if(b<pq.length&&pq[b][0]<pq[m][0])m=b;if(m===i)break;[pq[m],pq[i]]=[pq[i],pq[m]];i=m;}}return t;};
  const k0=key(fromI,-1);dist.set(k0,0);push(0,k0);let best=null;
  while(pq.length){const [c,k]=pop();if(c>(dist.get(k)??Infinity))continue;const s=Math.floor(k/1024),li=(k%1024)-1;
    if(s===toI){best=k;break;}
    const pv=prev.get(k),back=pv?Math.floor(pv.k/1024):-1;
    for(const e of ADJ[s]){const L=G.l[e.li];if(noShk&&L[2]===2)continue;if(L[2]===3&&!opt.ferry)continue;if(e.li===li&&e.to===back)continue;
      let w;const chg=li>=0&&e.li!==li;
      if(mode==='km')w=e.d/10+(chg?(opt.xfer!=null?opt.xfer/4:0.05):0);
      else{const ex=!noExp&&isExpEdge(e.li,s,e.to);
        w=e.d/10/(ex?expSpeed(e.li):lineSpeed(e.li))*60+(L[2]===2?0.5:(ex?0.1:0.6));
        if(L[2]===2)w*=sb;else if(L[2]!==3&&!ex)w*=cp;
        if(chg&&!sameTrainLine(li,e.li,s))w+=XF+((G.l[li][2]===2||L[2]===2)&&RARE_XFER.has(G.s[s][0])?25:0);}
  const nk=key(e.to,e.li),nc=c+w;if(nc<(dist.get(nk)??Infinity)-1e-9){dist.set(nk,nc);prev.set(nk,{k,e});push(nc,nk);}}
  }
  if(best==null)return null;
  const edges=[];for(let k=best;prev.has(k);){const p=prev.get(k);edges.push(p.e);k=p.k;}edges.reverse();
  return legsFromEdges(edges);
}
// 同じ列車で直通できる路線の継ぎ目（乗換時間を加えない）。同名の路線（会社境界・区間分割）は直通扱い
// 直通運転が日常的な在来線の組み合わせ
const THRU=new Set(['山陽本線|東海道本線','東北本線|東海道本線','東海道本線|高崎線','横須賀線|総武本線','東海道本線|常磐線','宇野線|本四備讃線','本四備讃線|予讃線','函館本線|千歳線','鹿児島本線|長崎本線','久大本線|鹿児島本線','大阪環状線|関西本線','大阪環状線|阪和線','大阪環状線|関西空港線','関西空港線|阪和線','東北本線|常磐線'].map(x=>x.split('|').sort().join('|')));
// 会社をまたいで直通する組み合わせ（路線名+会社）
const THRU_X=new Set(['東海道本線E|東海道本線C','中央本線C|篠ノ井線E','東海道本線C|北陸本線W','本四備讃線W|本四備讃線S','山陽本線W|山陽本線K'].map(x=>x.split('|').sort().join('|')));
function sameTrainLine(a,b,s){const A=G.l[a],B=G.l[b];if(A[0]===B[0]&&(A[1]===B[1]||A[2]===2))return true;
  if(A[2]!==2&&B[2]!==2){if(A[1]!==B[1])return THRU_X.has([A[0]+A[1],B[0]+B[1]].sort().join('|'));
    if(THRU.has([A[0],B[0]].sort().join('|')))return true;if(EXP_LINES.has(A[0])&&EXP_LINES.has(B[0]))return true;}
  if(A[2]===2&&B[2]===2){const pair=[A[0],B[0]].sort().join('|');return /^(山陽新幹線\|東海道新幹線|九州新幹線\|山陽新幹線|東北新幹線\|北海道新幹線)$/.test(pair);}
  return false;}
function legsFromEdges(edges){
  const legs=[];
  for(const e of edges){const last=legs[legs.length-1];
    if(last&&last.li===e.li&&last.b===e.a&&Math.sign(e.b-e.a)===Math.sign(last.b-last.a))last.b=e.b;
    else legs.push({li:e.li,a:e.a,b:e.b});}
  return legs;
}
/* 経由地を順に通る経路（各区間を route で求めて連結） */
function routeVia(stops,opt){let legs=[];const parts=[];
  for(let i=0;i+1<stops.length;i++){if(stops[i]===stops[i+1]){parts.push([]);continue;}const r=route(stops[i],stops[i+1],opt);if(!r)return null;parts.push(r);legs=legs.concat(r);}
  return {legs:mergeLegs(legs),parts};}
function mergeLegs(legs){const out=[];for(const l of legs){const p=out[out.length-1];if(p&&p.li===l.li&&p.b===l.a&&Math.sign(l.b-l.a)===Math.sign(p.b-p.a))p.b=l.b;else out.push(Object.assign({},l));}return out;}
function legInfo(l){const L=G.l[l.li],p=L[3],km=L[4];const lo=Math.min(l.a,l.b),hi=Math.max(l.a,l.b);
  const stations=[];if(l.a<=l.b)for(let i=l.a;i<=l.b;i++)stations.push(p[i]);else for(let i=l.a;i>=l.b;i--)stations.push(p[i]);
  return {li:l.li,line:L[0],co:L[1],kind:L[2],from:p[l.a],to:p[l.b],km:(km[hi]-km[lo])/10,stations};}

/* ---------- 運賃 ---------- */
const ceilKm=x=>Math.ceil(Math.round(x*10)/10-1e-9);
function band(tb,km){const k=Math.max(1,ceilKm(km));for(const [hi,v] of tb)if(k<=hi)return v;return tb[tb.length-1][1];}
// 地方交通線の換算キロ（擬制キロ）：線区の起点からの累計×1.1 の差（0.1km単位で四捨五入）
function convKm(li,a,b){const km=G.l[li][4];const x=Math.round(km[a]*1.1),y=Math.round(km[b]*1.1);return Math.abs(y-x)/10;}
// 特定区間（どちらの経路でも短い方で計算）
const GANTOKU=new Set(['新岩国','徳山']);
const TOKUTEI=[['岩国','櫛ケ浜',43.7,48.1],['大沼','森',22.5],['赤羽','大宮',17.1],['日暮里','赤羽',7.4],['品川','鶴見',14.9],['山科','近江塩津',74.1],['大阪','天王寺',10.7],['三原','海田市',65.0]];
// 分岐駅通過特例（P=分岐駅, Q=その先の駅）。列車がPを通過してQで乗り換える場合 P-Q 間の往復を算入しない
const BUNKI=[['東釧路','釧路'],['新旭川','旭川'],['白石','札幌'],['桑園','札幌'],['沼ノ端','苫小牧'],['川部','弘前'],['追分','秋田'],['羽前千歳','山形'],['北山形','山形'],['安積永盛','郡山'],['余目','酒田'],['宮内','長岡'],['宝積寺','宇都宮'],['神田','東京'],['代々木','新宿'],['新前橋','高崎'],['倉賀野','高崎'],['東神奈川','横浜'],['塩尻','松本'],['金山','名古屋'],['近江塩津','敦賀'],['山科','京都'],['新大阪','大阪'],['尼崎','大阪'],['東岡山','岡山'],['倉敷','岡山'],['備中神代','新見'],['伯耆大山','米子'],['宇多津','丸亀'],['多度津','丸亀'],['池谷','勝瑞'],['佐古','徳島'],['佃','阿波池田'],['向井原','伊予市'],['北宇和島','宇和島'],['海田市','広島'],['横川','広島'],['幡生','下関'],['西小倉','小倉'],['吉塚','博多'],['久保田','佐賀'],['城野','小倉'],['浦上','長崎'],['宇土','熊本'],['田吉','南宮崎']];
// 経路を「駅の並び＋各区間（会社・幹線/地方・営業キロ・換算キロ）」に展開
function expand(legs){
  const seq=[],parts=[];
  legs.forEach((l,i)=>{const L=G.l[l.li],p=L[3],km=L[4],dir=l.b>=l.a?1:-1;
    if(!seq.length)seq.push(p[l.a]);
    for(let j=l.a;j!==l.b;j+=dir){const d=Math.abs(km[j+dir]-km[j])/10;const c=L[2]===1?convKm(l.li,j,j+dir):d;
      const pt={li:l.li,co:L[1],kind:L[2],km:d,ck:c,from:p[j],to:p[j+dir],leg:i};
      if(L[0]==='山陽新幹線'&&GANTOKU.has(stName(p[j]))&&GANTOKU.has(stName(p[j+dir])))pt.ck=d*51.5/47.1;
      parts.push(pt);seq.push(p[j+dir]);}
  });
  return {seq,parts};
}
function kmBetween(parts,i0,i1){let s=0;for(let i=i0;i<i1;i++)s+=parts[i].km;return Math.round(s*10)/10;}
// 区間の最短営業キロ（運賃計算用の簡易ダイクストラ。新幹線も在来線と同じキロ）
function shortestKm(a,b,limit){if(a===b)return {km:0,legs:[]};const r=route(a,b,{mode:'km'});if(!r)return null;let km=0;r.forEach(l=>km+=legInfo(l).km);return {km:Math.round(km*10)/10,legs:r};}
function applyTokutei(ex,notes){
  const {seq,parts}=ex;
  for(const [A,B,short,conv] of TOKUTEI){
    const ia=seq.findIndex(s=>stName(s)===A),ib=seq.findIndex(s=>stName(s)===B);
    if(ia<0||ib<0)continue;const i0=Math.min(ia,ib),i1=Math.max(ia,ib);const k=kmBetween(parts,i0,i1);
    if(k>short+0.05&&k<short*1.6+2){const ratio=short/k;for(let i=i0;i<i1;i++){const nk=parts[i].km*ratio;parts[i].ck=conv?nk/short*conv:(parts[i].kind===1?parts[i].ck*ratio:nk);parts[i].km=nk;}notes.push('特定区間 '+A+'〜'+B+'：短い経路の営業キロ（'+short.toFixed(1)+'km）で計算');}
  }
}
function applyBunki(ex,notes){
  const {seq,parts}=ex;
  for(const [P,Q] of BUNKI){
    for(let i=1;i<seq.length-1;i++){if(stName(seq[i])!==Q)continue;
      const L0=parts[i-1],L1=parts[i];if(!L0||!L1||L0.leg===L1.leg)continue;
      // 前後の区間の駅の並びで P→Q→P となっている（P を通過して Q で折り返す）場合
      if(stName(seq[i+1])===P&&i>=1){
        // Q の手前の区間（前の乗車）が P を通っていた：前の路線上で P が Q の直前側にあるか
        const prevLeg=parts.filter(x=>x.leg===L0.leg);const passed=prevLeg.some(x=>stName(x.from)===P)||viaPassesP(prevLeg,P,Q);
        if(passed){const d=L1.km;cutRound(ex,i,P,Q,notes);return applyBunki(ex,notes);}
      }
    }
  }
}
// 新幹線の区間が在来線の P を（営業キロの上で）通過しているか：前の乗車の始点から P までの最短キロ＋P-Q が乗車キロと一致
function viaPassesP(prevLeg,P,Q){const a=prevLeg[0].from;const Ps=findStation(P),Qs=findStation(Q);if(!Ps.length||!Qs.length)return false;
  let tot=0;prevLeg.forEach(x=>tot+=x.km);const r1=shortestKm(a,Ps[0]),r2=shortestKm(Ps[0],Qs[0]);if(!r1||!r2)return false;
  return Math.abs(r1.km+r2.km-tot)<0.15;}
function cutRound(ex,i,P,Q,notes){const {seq,parts}=ex;const dq=parts[i].km;
  // 前の乗車の最後から P-Q 分を差し引き、Q→P の区間を取り除く
  let rem=dq;for(let k=i-1;k>=0&&rem>0.001;k--){const t=Math.min(parts[k].km,rem);const r=parts[k].km>0?t/parts[k].km:0;parts[k].ck-=parts[k].ck*r;parts[k].km-=t;rem-=t;}
  parts.splice(i,1);seq.splice(i,1);
  notes.push('分岐駅通過の特例：'+P+'〜'+Q+'間の往復を営業キロに含めない');}
function zoneOfStation(s,name){const z=G.z.find(z=>z.n===name);return z&&z.set.has(s)?z:null;}
// 特定都区市内・山手線内：中心駅からのキロで計算できるか判定し、適用した計算用の区間に置き換える
function applyZones(ex,legs,notes){
  const res={from:null,to:null};
  const tryEnd=(isStart)=>{
    const seq=ex.seq;const s0=isStart?seq[0]:seq[seq.length-1];
    for(const zn of ['東京都区内','横浜市内','名古屋市内','京都市内','大阪市内','神戸市内','広島市内','北九州市内','福岡市内','仙台市内','札幌市内','山手線内']){
      const z=G.z.find(z=>z.n===zn);if(!z||!z.set.has(s0)||z.c==null)continue;
      // ゾーンを出る駅（ゾーン内の最後の駅）
      let e;if(isStart){e=0;while(e+1<seq.length&&z.set.has(seq[e+1]))e++;}else{e=seq.length-1;while(e-1>=0&&z.set.has(seq[e-1]))e--;}
      // 一度出て再び入る経路は対象外
      const outside=isStart?seq.slice(e+1):seq.slice(0,e);if(outside.some(x=>z.set.has(x)))continue;
      let center=z.c;
      if(zn==='横浜市内'&&stName(seq[e])==='新横浜'){const p=isStart?ex.parts[e]:ex.parts[e-1];if(p&&/東海道新幹線/.test(lineName(p.li)))center=seq[e];}
      const exitS=seq[e];let ck;const ci=seq.indexOf(center);
      if(stName(exitS)==='新神戸'&&stName(center)==='神戸')ck={km:0,legs:[]};
      else if(stName(exitS)==='新大阪'&&stName(center)==='大阪'&&seq.some(x=>stName(x)==='姫路'))ck={km:0,legs:[]};/*新大阪の特例で大阪起点に換算済み*/
      else if(ci>=0&&(isStart?ci<=e:ci>=e))ck={km:isStart?kmBetween(ex.parts,ci,e):kmBetween(ex.parts,e,ci),legs:[]};
      else ck=shortestKm(center,exitS);
      if(!ck)continue;
      const inner=isStart?kmBetween(ex.parts,0,e):kmBetween(ex.parts,e,seq.length-1);
      let tot=0;ex.parts.forEach(p=>tot+=p.km);const viaCenter=tot-inner+ck.km;
      const yam=zn==='山手線内';
      if(yam?(viaCenter>100&&viaCenter<=200):(viaCenter>200)){
        return {zone:z,exit:e,center,ck,inner,viaCenter};}
    }
    return null;};
  const a=tryEnd(true),b=tryEnd(false);
  const rebuild=(r,isStart)=>{const seq=ex.seq,n=seq.length-1;
    const ci=seq.indexOf(r.center);
    if(isStart){
      if(ci>=0&&ci<=r.exit){ex.parts.splice(0,ci);ex.seq.splice(0,ci);}
      else{const sb=expand(r.ck.legs||[]);ex.parts.splice(0,r.exit,...sb.parts);ex.seq.splice(0,r.exit+1,...(sb.seq.length?sb.seq:[r.center]));}
    }else{
      if(ci>=r.exit){ex.parts.splice(ci,n-ci);ex.seq.splice(ci+1,n-ci);}
      else{const sb=expand(r.ck.legs.length?reverseLegs(r.ck.legs):[]);ex.parts.splice(r.exit,n-r.exit,...sb.parts);ex.seq.splice(r.exit,n-r.exit+1,...(sb.seq.length?sb.seq:[r.center]));}
    }
    notes.push((r.zone.n==='山手線内'?'山手線内':r.zone.n)+'の駅：中心駅（'+stName(r.center)+'）からのキロで計算');};
  if(a){res.from=a.zone;rebuild(a,true);}
  if(b){const b2=tryEnd(false);if(b2){res.to=b2.zone;rebuild(b2,false);}}
  return res;
}
function reverseLegs(legs){return legs.slice().reverse().map(l=>({li:l.li,a:l.b,b:l.a}));}

const FERRY_FARE={'JR宮島フェリー':[200,100]};
function fareOf(legs,opt){
  opt=opt||{};const notes=[];
  if(!legs||!legs.length)return null;
  if(legs.every(l=>G.l[l.li][2]===3)){   // 航路：乗船券（定額）
    const infos=legs.map(legInfo);const km=Math.round(infos.reduce((a,x)=>a+x.km,0)*10)/10;const n=G.l[legs[0].li][0];const [fa,ch]=FERRY_FARE[n]||[200,100];
    return {fare:fa,child:ch,eig:km,calc:km,realKm:km,by:{},breakdown:[{k:n,v:fa}],notes:[],zones:null,seq:[infos[0].from,infos[infos.length-1].to],from:infos[0].from,to:infos[infos.length-1].to,validDays:1,stopover:false,cos:[G.l[legs[0].li][1]],ferry:true};}
  const ex=expand(legs);const origFrom=ex.seq[0],origTo=ex.seq[ex.seq.length-1];
  let realKm=0;ex.parts.forEach(p=>realKm+=p.km);realKm=Math.round(realKm*10)/10;
  applyTokutei(ex,notes);applyBunki(ex,notes);
  // 新大阪・大阪発着で姫路以遠（山陽方面）：大阪からのキロで計算
  {const n0=stName(ex.seq[0]),n1=stName(ex.seq[ex.seq.length-1]);const hm=ex.seq.findIndex(s=>stName(s)==='姫路');
   const endS=n0==='新大阪'?0:(n1==='新大阪'?ex.seq.length-1:-1);
   if(endS>=0&&hm>=0&&!ex.seq.some(s=>stName(s)==='大阪')){const tot=ex.parts.reduce((a,p)=>a+p.km,0);
     {const i=endS===0?0:ex.parts.length-1;ex.parts[i].km=Math.max(0,ex.parts[i].km-3.8);ex.parts[i].ck=Math.max(0,ex.parts[i].ck-3.8);notes.push('新大阪発着で姫路以遠：大阪からのキロで計算');}}}
  const zones=applyZones(ex,legs,notes);
  // 会社別の集計
  const by={};let eig=0,calc=0,allChiho=true,anyChiho=false;
  for(const p of ex.parts){const o=by[p.co]||(by[p.co]={eig:0,calc:0,chiho:true,kansen:false});
    o.eig+=p.km;o.calc+=p.ck;if(p.kind!==1){o.chiho=false;o.kansen=true;allChiho=false;}else anyChiho=true;
    eig+=p.km;calc+=p.ck;}
  const r1=x=>Math.round(x*10)/10;eig=r1(eig);calc=r1(calc);Object.values(by).forEach(o=>{o.eig=r1(o.eig);o.calc=r1(o.calc);});
  const cos=Object.keys(by);let fare=0;const breakdown=[];
  if(cos.length===1){const co=cos[0];fare=singleCompany(co,by[co],ex,notes,breakdown);}
  else{
    let base;if(allChiho)base=band(T.C.c,eig);else if(eig<=10)base=band(T.C.c,eig);else base=band(T.C.k,calc);
    breakdown.push({k:'基準額（JR東海・西日本の'+(allChiho||eig<=10?'地方交通線':'幹線')+'の運賃表・'+ceilKm(allChiho||eig<=10?eig:calc)+'km）',v:base});fare=base;
    for(const co of cos){const o=by[co];let add=0;
      if(co==='E'){add=o.chiho&&T.E.ac?band(T.E.ac,o.eig):band(T.E.ak,o.calc);}
      else if(co==='H')add=band(T.H.a,o.calc);else if(co==='S')add=band(T.S.a,o.calc);else if(co==='K')add=band(T.K.a,o.calc);
      if(add){breakdown.push({k:CO_NAME[co]+'の加算額（'+ceilKm(o.calc)+'km）',v:add});fare+=add;}}
    notes.push('会社をまたがる運賃：基準額＋各社の加算額');
  }
  // 空港・関空の加算運賃
  const has=(a,b)=>{for(let i=0;i+1<ex.seq.length;i++){const x=stName(ex.seq[i]),y=stName(ex.seq[i+1]);if((x===a&&y===b)||(x===b&&y===a))return true;}return false;};
  const visits=n=>ex.seq.some(s=>stName(s)===n);
  if(has('南千歳','新千歳空港')){fare+=20;breakdown.push({k:'新千歳空港の加算運賃',v:20});}
  if(has('田吉','宮崎空港')){fare+=130;breakdown.push({k:'宮崎空港線の加算運賃',v:130});}
  if(visits('関西空港')||visits('りんくうタウン')){const a=visits('日根野')||ex.seq.length&&!(stName(ex.seq[0])==='りんくうタウン'||stName(ex.seq[ex.seq.length-1])==='りんくうタウン');
    let k=0;if(visits('関西空港')&&visits('日根野'))k=T.kanku['日根野-関西空港'];else if(visits('関西空港')&&visits('りんくうタウン'))k=T.kanku['りんくうタウン-関西空港'];else if(visits('りんくうタウン')&&visits('日根野'))k=T.kanku['日根野-りんくうタウン'];
    if(k){fare+=k;breakdown.push({k:'関西空港線の加算運賃',v:k});}}
  if(cos.length===1&&cos[0]==='S'&&visits('児島')&&visits('宇多津')){fare+=110;breakdown.push({k:'瀬戸大橋線の加算運賃',v:110});}
  const child=Math.floor(fare/2/10)*10;
  // 有効期間・途中下車（営業キロ）
  const kinko=false;
  const vdays=eig<=100?1:Math.ceil(eig/200)+1;
  const stopover=eig>100;
  return {fare,child,eig,calc,realKm,by,breakdown,notes,zones,seq:ex.seq,from:origFrom,to:origTo,validDays:vdays,stopover,cos};
}
function singleCompany(co,o,ex,notes,bd){
  let v,lab;const e=o.eig,c=o.calc;
  if(co==='E'||co==='C'||co==='W'||co==='H'){const t=co==='E'?T.E:co==='H'?T.H:T.C;
    if(o.chiho){v=band(t.c,e);lab='地方交通線の運賃表（'+ceilKm(e)+'km）';}
    else if(!o.chiho&&c!==e&&e<=10){v=band(t.c,e);lab='地方交通線の運賃表（営業キロ'+ceilKm(e)+'km）';}
    else{v=band(t.k,c);lab='幹線の運賃表（'+(c!==e?'運賃計算キロ':'営業キロ')+ceilKm(c)+'km）';}
    if(co==='W'&&inOsakaDentoku(ex)){const o2=band(T.osaka,e);if(o2<v||true){v=o2;lab='大阪の電車特定区間の運賃表（'+ceilKm(e)+'km）';}}
  }else if(co==='S'){v=band(T.S.k,c);lab='運賃表（'+(c!==e?'擬制キロ':'営業キロ')+ceilKm(c)+'km）';}
  else if(co==='K'){
    if(o.chiho){const gk=ceilKm(c),ek=ceilKm(e);const hit=T.K.ct.find(x=>x[0]===gk&&(x[1]==null||ek<=x[1]));
      if(hit){v=hit[2];lab='地方交通線の特定運賃（擬制'+gk+'km・営業'+ek+'km）';}else{v=band(T.K.k,c);lab='運賃表（擬制キロ'+gk+'km）';}}
    else{const gk=ceilKm(c),ek=ceilKm(e);const hit=c!==e?T.K.rt.find(x=>x[0]===gk&&ek<=x[1]):null;
      if(hit){v=hit[2];lab='幹線と地方交通線を連続する場合の特定運賃';}else{v=band(T.K.k,c);lab='運賃表（'+(c!==e?'運賃計算キロ':'営業キロ')+gk+'km）';}}
  }
  bd.push({k:CO_NAME[co]+' '+lab,v});return v;
}
// 大阪の電車特定区間（JR西日本の範囲）：経路の全駅がこの範囲の駅
const OSAKA_DT_LINES={'大阪環状線':1,'桜島線':1,'JR東西線':1,'おおさか東線':1};
const OSAKA_DT_SPANS=[['東海道本線','京都','神戸'],['山陽本線','神戸','西明石'],['山陽本線','兵庫','和田岬'],['福知山線','尼崎','新三田'],['片町線','木津','京橋'],['関西本線','加茂','JR難波'],['阪和線','天王寺','日根野'],['阪和線','鳳','東羽衣'],['関西空港線','日根野','関西空港'],['奈良線','木津','京都'],['桜井線','奈良','高田'],['和歌山線','王寺','高田']];
let _odt=null;
function osakaSet(){if(_odt)return _odt;_odt=new Set();G.l.forEach((l)=>{if(l[1]!=='W')return;const nm=l[3].map(stName);
  if(OSAKA_DT_LINES[l[0]])l[3].forEach(s=>_odt.add(s));
  OSAKA_DT_SPANS.forEach(([ln,a,b])=>{if(l[0]!==ln)return;const i=nm.indexOf(a),j=nm.indexOf(b);if(i<0||j<0)return;for(let k=Math.min(i,j);k<=Math.max(i,j);k++)_odt.add(l[3][k]);});});return _odt;}
function inOsakaDentoku(ex){const S=osakaSet();return ex.seq.every(s=>S.has(s));}

/* ---------- 料金（特急券等） ---------- */
// 新幹線の駅間料金（通常期の指定席）。kind: 'n'=のぞみ・みずほ・はやぶさ等, 'h'=その他
function shkFee(a,b,kind){if(a===b)return null;const k=[a,b].sort().join('|');const o=T.shk[k];if(!o)return null;
  let h=o.h||o.n,n=o.n||o.h;
  // 東日本の特定特急券区間（自由席のみの特定額）で指定席を使う場合：100km以下の指定席料金（東京発着は+210）
  if(o.tf&&o.tf>=880&&!isCWK(a)&&!isCWK(b)){h=n=2400+((a==='東京'||b==='東京')?210:0);}
  const d=kind==='n'?n:h;const free=o.tf||(h-530);return {d,free,tf:o.tf||null};}
let _cwk=null;function isCWK(n){if(!_cwk){_cwk=new Set();G.l.forEach(l=>{if(/^(東海道|山陽|九州|西九州)新幹線$/.test(l[0]))l[3].forEach(i=>{if(stName(i)!=='東京')_cwk.add(stName(i));});});}return _cwk.has(n);}
const bandv=(tb,km)=>{const k=ceilKm(km);for(const [hi,v] of tb)if(k<=hi)return v;return tb[tb.length-1][1];};
/* 表にない駅間：会社境界をまたぐ通し料金のルールで求める（est=true は目安） */
function shkFeeAny(infos,kind){
  const names=[];infos.forEach(x=>x.stations.forEach(s=>{const n=stName(s);if(names[names.length-1]!==n)names.push(n);}));
  const a=names[0],b=names[names.length-1];let f=shkFee(a,b,kind);if(f)return f;
  const via=(m)=>names.includes(m)&&a!==m&&b!==m;
  // 東北・北海道新幹線（新青森で通算）：両区間の和−530（奥津軽いまべつ発着は−1230）
  if(via('新青森')){const f1=shkFee(a,'新青森',kind),f2=shkFee('新青森',b,kind);if(f1&&f2){const d=f1.d+f2.d-((a==='奥津軽いまべつ'||b==='奥津軽いまべつ')?1230:530);return {d,free:d-530};}}
  // 山陽・九州新幹線（博多で通算）：和−530（新鳥栖・久留米は−1050、小倉は山陽側を−770相当）
  if(via('博多')){const f1=shkFee(a,'博多',kind),f2=shkFee('博多',b,kind);if(f1&&f2){const x=[a,b].some(n=>n==='新鳥栖'||n==='久留米')?1050:530;const d=f1.d+f2.d-x;return {d,free:d-530,est:true};}}
  // 北陸新幹線：東日本区間（上越妙高まで）＋西日本区間（通算用の料金）−530
  const hk=infos.filter(x=>/北陸新幹線/.test(x.line));
  if(hk.length){let eKm=0,wKm=0;infos.forEach(x=>{if(x.co==='W'&&/北陸新幹線/.test(x.line))wKm+=x.km;else eKm+=x.km;});
    const tky=(a==='東京'||b==='東京')?210:0;
    const EB=[[100,2400],[200,3170],[300,4060]],WB=[[100,2400],[200,3170],[400,4060]],WT=[[50,1960],[80,2290],[120,2620],[220,3160],[400,3490]];
    let d;if(!wKm)d=bandv(EB,eKm)+tky;else if(!eKm)d=bandv(WB,wKm);
    else{const fe=shkFee(names.includes('上越妙高')?a:a,'上越妙高',kind);const e=fe?fe.d:bandv(EB,eKm)+tky;d=e+bandv(WT,wKm)-530;}
    const tf=(!eKm||!wKm)&&(eKm+wKm)<=50?880:null;return {d,free:tf||d-530,tf,est:true};}
  // その他：営業キロの近い駅間の料金を当てる
  return estimateShk(infos,kind);}
// ミニ新幹線（在来線区間）：新幹線直通は自由席特急料金相当を加算、在来線内のみは指定席料金
const MINI_ADD=[[50,760],[100,1130],[9999,1580]],MINI_ONLY=[[50,1290],[100,1660],[9999,2110]];
function ltdFee(table,km,seat){const t=T.ltd[table];if(!t)return null;const k=ceilKm(km);
  for(const r of t){if(k<=r[0])return seat==='free'?(r[2]!=null?r[2]:r[1]-530):r[1];}const r=t[t.length-1];return seat==='free'?(r[2]!=null?r[2]:r[1]-530):r[1];}
const GREEN_LTD=[[100,1300],[200,2800],[400,4190],[600,5400],[800,6600],[99999,7790]];
const GREEN_E_SHK=[[100,1300],[200,2800],[400,4190],[600,5400],[700,5600],[800,6600],[99999,7790]];
// グリーン料金は会社ごとの乗車キロで計算（東海道・山陽新幹線は JR東海・西日本を通算）
function greenByCompany(infos){const g={};infos.forEach(x=>{const k=(x.co==='C'||x.co==='W')?'CW':x.co;g[k]=(g[k]||0)+x.km;});
  let v=0;for(const k in g)v+=greenFee(g[k],k==='E'?GREEN_E_SHK:GREEN_LTD);return v;}
function greenFee(km,tb){const k=ceilKm(km);for(const [hi,v] of tb)if(k<=hi)return v;return tb[tb.length-1][1];}
// 季節：最繁忙+400 繁忙+200 閑散-200（2026年度の閑散期の日付表）
const OFFPEAK=new Set(('2026-04-06,2026-04-07,2026-04-08,2026-04-09,2026-04-13,2026-04-14,2026-04-15,2026-04-16,2026-04-20,2026-04-21,2026-04-22,2026-04-23,2026-05-07,2026-06-01,2026-06-02,2026-06-03,2026-06-04,2026-06-08,2026-06-09,2026-06-10,2026-06-11,2026-06-15,2026-06-16,2026-06-17,2026-06-18,2026-06-22,2026-06-23,2026-06-24,2026-06-25,2026-06-29,2026-06-30,2026-07-01,2026-07-02,2026-07-06,2026-07-07,2026-07-08,2026-07-09,2026-07-13,2026-07-14,2026-07-15,2026-07-16,2026-08-24,2026-08-25,2026-08-26,2026-08-27,2026-08-31,2026-09-01,2026-09-02,2026-09-03,2026-09-07,2026-09-08,2026-09-09,2026-09-10,2026-09-14,2026-09-15,2026-09-16,2026-09-17,2026-09-24,2026-09-28,2026-09-29,2026-09-30,2026-10-01,2026-11-30,2026-12-01,2026-12-02,2026-12-03,2026-12-07,2026-12-08,2026-12-09,2026-12-10,2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-21,2026-12-22,2026-12-23,2026-12-24,2027-01-06,2027-01-07,2027-01-12,2027-01-13,2027-01-14,2027-01-18,2027-01-19,2027-01-20,2027-01-21,2027-01-25,2027-01-26,2027-01-27,2027-01-28,2027-02-01,2027-02-02,2027-02-03,2027-02-04,2027-02-08,2027-02-09,2027-02-15,2027-02-16,2027-02-17,2027-02-18,2027-02-24,2027-02-25,2027-03-01,2027-03-02,2027-03-03,2027-03-04').split(','));
function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function season(date){if(!date)return {k:'通常期',adj:0};const d=new Date(date);const m=d.getMonth()+1,dd=d.getDate(),s=ymd(d);
  if((m===12&&dd>=25)||(m===1&&dd<=5)||(m===4&&dd>=27)||(m===5&&dd<=6)||(m===8&&dd>=7&&dd<=17)||(m===3&&dd>=21&&dd<=31&&false))return {k:'最繁忙期',adj:400};
  if((m===3&&dd>=21)||(m===4&&dd<=5)||(m===7&&dd>=21)||(m===8)||(m===12&&dd>=20))return {k:'繁忙期',adj:200};
  if(OFFPEAK.has(s))return {k:'閑散期',adj:-200};return {k:'通常期',adj:0};}
// 在来線特急の料金表の種別（会社・線区）
function ltdTable(info){const co=info.co,n=info.line;
  if(co==='H')return info.km<=150?'HOKKAIDO_A':'A';
  if(co==='K')return 'KYUSHU';
  if(co==='E'){if(/常磐|中央本線|東海道本線|総武本線|外房|内房|伊東|成田/.test(n))return 'EAST11';return /奥羽|羽越|信越|上越|東北|白新|高崎|両毛|吾妻|日光/.test(n)?'B_EAST':'B_EAST';}
  if(co==='C')return /東海道本線|中央本線|関西本線|紀勢|高山|飯田|身延/.test(n)?'B_CENTRAL':'B_CENTRAL';
  if(co==='W')return /山陰|紀勢|北陸|湖西|福知山|山陽本線|東海道本線|阪和|関西空港|伯備|智頭|因美|播但|姫新|舞鶴|小浜|七尾|高山/.test(n)?'A':'A';
  if(co==='S')return 'A';return 'A';}
/* 料金の計算。segs: [{legs:[...], type:'none'|'shk'|'ltd'|'local', seat:'reserved'|'free'|'green', shkKind:'n'|'h'}]
   区間（列車ごと）の指定に従って特急券・グリーン券などを積み上げる */
function feesOf(trains,date){
  const se=season(date);const items=[];let total=0;
  for(const t of trains){if(!t||t.type==='none')continue;
    const infos=t.legs.map(legInfo);const km=infos.reduce((a,x)=>a+x.km,0);const from=infos[0].from,to=infos[infos.length-1].to;
    const lab=stName(from)+'→'+stName(to);
    if(t.type==='shk'||t.type==='mini'){
      const sInf=infos.filter(x=>x.kind===2),mInf=infos.filter(x=>x.kind!==2);const mKm=mInf.reduce((a,x)=>a+x.km,0);
      let f=null,estimated=false;
      if(sInf.length){f=shkFeeAny(sInf,t.shkKind||'n');if(f&&f.est)estimated=true;}
      if(t.type==='mini'&&mKm>0){if(f){f={d:f.d+bandv(MINI_ADD,mKm),free:f.free+bandv(MINI_ADD,mKm)};}else{const d=bandv(MINI_ONLY,mKm);f={d,free:d-530};}}
      if(!f){items.push({k:lab+' 新幹線特急券',v:null,note:'料金データなし'});continue;}
      let v;const sea=(t.seat==='free')?0:se.adj;
      if(t.seat==='free')v=f.free;else if(t.seat==='green'){v=f.d-530+greenByCompany(infos);}
      else v=f.d+sea;
      items.push({k:lab+' '+trainLabel(infos,t)+(t.seat==='green'?' グリーン':t.seat==='free'?' 自由席':' 指定席')+(t.seat!=='free'&&sea?'（'+se.k+'）':''),v,est:estimated});total+=v;
    }else if(t.type==='ltd'){
      const tb=ltdTable(infos[0]);let v=ltdFee(tb,km,t.seat==='free'?'free':'reserved');
      if(tb==='EAST11'){v=ltdFee('EAST11',km,'reserved');if(t.seat==='green')v=v-530+greenFee(km,GREEN_LTD);}
      else if(t.seat==='green'){v=v-530+greenFee(km,GREEN_LTD);}
      else if(t.seat==='reserved'&&infos[0].co!=='H'&&!(infos[0].co==='K'&&se.adj<0))v+=se.adj;
      items.push({k:lab+' 特急券'+(t.seat==='green'?'・グリーン券':t.seat==='free'?'（自由席）':'（指定席）'),v,tb});total+=v;
    }else if(t.type==='local'&&t.seat==='green'){const v=km<=50?(infos[0].co==='E'?1010:780):km<=100?(infos[0].co==='E'?1260:1000):(infos[0].co==='E'?1810:1700);
      items.push({k:lab+' 普通列車グリーン券',v});total+=v;}
    else if(t.type==='local'&&t.seat==='reserved'){const v=infos[0].co==='H'?1000:(infos[0].co==='K'?530:530);items.push({k:lab+' 指定席券',v});total+=v;}
  }
  return {items,total,season:se};
}
function trainLabel(infos,t){const n=infos.map(x=>x.line).join('・');
  if(/東海道新幹線|山陽新幹線/.test(n))return t.shkKind==='h'?'新幹線特急券（ひかり等）':'新幹線特急券（のぞみ）';
  if(/九州新幹線/.test(n))return t.shkKind==='h'?'新幹線特急券（さくら等）':'新幹線特急券（みずほ等）';
  if(/北陸新幹線/.test(n))return '新幹線特急券（かがやき・はくたか等）';
  if(/上越新幹線/.test(n))return '新幹線特急券（とき・たにがわ）';
  if(t.type==='mini')return /田沢湖|奥羽本線\(大曲/.test(n)||/田沢湖線/.test(n)?'新幹線特急券（こまち）':'新幹線特急券（つばさ）';
  if(/東北新幹線/.test(n))return t.shkKind==='h'?'新幹線特急券（やまびこ等）':'新幹線特急券（はやぶさ）';
  return '新幹線特急券';}
// 表にない駅間（主に北陸新幹線の上越妙高以西・北海道新幹線）の目安：営業キロから近い駅間の料金を当てる
function estimateShk(infos,kind){const km=infos.reduce((a,x)=>a+x.km,0);
  const line=infos[0].line;let best=null,bd=Infinity;
  for(const k in T.shk){const [a,b]=k.split('|');const A=findStation(a),B=findStation(b);if(!A.length||!B.length)continue;
    if(!G.l.some(l=>l[0]===line&&l[3].includes(A[0])&&l[3].includes(B[0])))continue;
    const p=G.l.find(l=>l[0]===line&&l[3].includes(A[0])&&l[3].includes(B[0]));const ia=p[3].indexOf(A[0]),ib=p[3].indexOf(B[0]);const d=Math.abs(p[4][ib]-p[4][ia])/10;
    if(Math.abs(d-km)<bd){bd=Math.abs(d-km);best=T.shk[k];}}
  if(!best)return null;const d=(kind==='n'&&best.n)?best.n:(best.h||best.n);if(!d)return null;return {d,free:best.tf||(d-530),est:true};}

/* ---------- 乗車券の券面（マルス券の配列に合わせた表示用） ---------- */
const VIA_ABBR={'東海道本線':'東海道','山陽本線':'山陽','東北本線':'東北','中央本線':'中央','総武本線':'総武','常磐線':'常磐','高崎線':'高崎','上越線':'上越','信越本線':'信越','奥羽本線':'奥羽','羽越本線':'羽越','鹿児島本線':'鹿児島','日豊本線':'日豊','長崎本線':'長崎','山陰本線':'山陰','北陸本線':'北陸','函館本線':'函館','室蘭本線':'室蘭','根室本線':'根室','宗谷本線':'宗谷','石北本線':'石北','予讃線':'予讃','土讃線':'土讃','高徳線':'高徳','本四備讃線':'瀬戸大橋','東海道新幹線':'新幹線','山陽新幹線':'新幹線','東北新幹線':'東北新幹線','上越新幹線':'上越新幹線','北陸新幹線':'北陸新幹線','九州新幹線':'九州新幹線','北海道新幹線':'北海道新幹線','西九州新幹線':'西九州新幹線','山手線':'山手','京葉線':'京葉','武蔵野線':'武蔵野','横須賀線':'横須賀','南武線':'南武','横浜線':'横浜','根岸線':'根岸','湖西線':'湖西','大阪環状線':'環状','JR東西線':'JR東西','おおさか東線':'おおさか東'};
function viaAbbr(n){if(VIA_ABBR[n])return VIA_ABBR[n];return n.replace(/本線$|線$/,'');}
function ticketFace(legs,fare,opt){opt=opt||{};
  const infos=legs.map(legInfo);const via=[];
  infos.forEach(x=>{const a=viaAbbr(x.line);if(via[via.length-1]!==a)via.push(a);});
  // 大宮・高崎で分かれる新幹線は、続く側の名前だけを経由に出す（例：東北新幹線・上越新幹線・北陸新幹線→北陸新幹線）
  for(let i=via.length-1;i>0;i--){const p=via[i-1],c=via[i];if((p==='東北新幹線'&&c==='上越新幹線')||(p==='上越新幹線'&&c==='北陸新幹線')||(p==='東北新幹線'&&c==='北陸新幹線'))via.splice(i-1,1);}
  // 中心駅で計算した場合は「東京都区内」のように表示
  const zf=fare.zones&&fare.zones.from,zt=fare.zones&&fare.zones.to;
  // 特定都区市内の駅だが、200kmを超えるのに制度を適用しない（再入場・同一市内発着・一周など）券は「（単駅）」と表示
  const inZone=i=>G.z.some(z=>z.n!=='山手線内'&&z.set.has(i));const tan=i=>fare.eig>200&&inZone(i)?'（単駅）':'';
  const fromName=zf?zf.n:stName(fare.from)+tan(fare.from),toName=zt?zt.n:stName(fare.to)+tan(fare.to);
  const marks=[zf&&zf.m,zt&&zt.m].filter(Boolean);
  let gezen='';if(!fare.stopover)gezen='下車前途無効';else if(marks.length)gezen='['+marks.join('][')+']内下車前途無効';
  return {kind:'乗車券',loop:fare.from===fare.to,from:fromName,to:toName,via:via,validDays:fare.validDays,price:fare.fare,child:fare.child,gezen,marks};
}

/* ---------- 列車ごとの区間を1駅間ずつに分解 ---------- */
function stepsOf(trains){const out=[];trains.forEach((t,ti)=>{(t.legs||[]).forEach(l=>{const L=G.l[l.li],p=L[3],km=L[4],dir=l.b>=l.a?1:-1;
  for(let j=l.a;j!==l.b;j+=dir)out.push({li:l.li,a:j,b:j+dir,from:p[j],to:p[j+dir],co:L[1],kind:L[2],km:Math.abs(km[j+dir]-km[j])/10,ti});});});return out;}
function legsOfSteps(st){return mergeLegs(st.map(x=>({li:x.li,a:x.a,b:x.b})));}
function runsOf(st,pred){const runs=[];let cur=null;st.forEach(x=>{const v=pred(x);if(!cur||cur.v!==v){cur={v,steps:[]};runs.push(cur);}cur.steps.push(x);});return runs;}
const floor10=x=>Math.floor(x/10)*10;
// 同じ駅を2回通るところで乗車券を分ける（折り返し・周回は1枚にできない）
function chunksNoRepeat(steps){const out=[];let cur=[],seen=null;steps.forEach((x,ix)=>{if(!cur.length)seen=new Set([x.from]);const loopEnd=ix===steps.length-1&&cur.length>2&&x.to===cur[0].from&&![...cur.slice(1).map(y=>y.from)].includes(x.to);if((seen.has(x.to)&&!loopEnd)||(cur.length&&(cur[cur.length-1].kind===3)!==(x.kind===3))){out.push(cur);cur=[];seen=new Set([x.from]);}cur.push(x);seen.add(x.to);});if(cur.length)out.push(cur);return out;}

/* ---------- フリーきっぷ ---------- */
const _area=new Map();
function inSpans(x,spans){if(!spans)return false;const L=G.l[x.li];
  for(const [ln,a,b] of spans){if(L[0]!==ln)continue;const nm=L[3].map(stName);const i=nm.indexOf(a),j=nm.indexOf(b);if(i<0||j<0)continue;
    const lo=Math.min(i,j),hi=Math.max(i,j);if(Math.min(x.a,x.b)>=lo&&Math.max(x.a,x.b)<=hi)return true;}return false;}
function netSet(net){const S=new Set(),stop=new Set(net.stop||[]),block=new Set(net.block||[]);const q=findStation(net.from).slice(0,1);q.forEach(i=>S.add(i));
  while(q.length){const s=q.shift();if(stop.has(stName(s))&&stName(s)!==net.from)continue;
    for(const e of ADJ[s]){const L=G.l[e.li];if(L[1]!=='E'||L[2]===2)continue;if(block.has(stName(e.to))||S.has(e.to))continue;S.add(e.to);q.push(e.to);}}
  return S;}
function passArea(ps){if(_area.has(ps.id))return _area.get(ps.id);const A=ps.area||{};const r={net:A.net?netSet(A.net):null,zone:A.zone?G.z.find(z=>z.n===A.zone):null,osaka:A.osaka?osakaSet():null};_area.set(ps.id,r);return r;}
function passCovers(ps,x,train){const A=ps.area||{},R=passArea(ps);if(x.kind===3)return /青春18/.test(ps.name);
  let ok=false;const pf=i=>G.s[i][4];
  if(A.pref)ok=(!A.co||A.co.includes(x.co))&&A.pref.includes(pf(x.from))&&A.pref.includes(pf(x.to));
  else if(A.co)ok=A.co.includes(x.co);
  if(!ok&&A.spans)ok=inSpans(x,A.spans);
  if(!ok&&R.net)ok=R.net.has(x.from)&&R.net.has(x.to);
  if(!ok&&R.zone)ok=R.zone.set.has(x.from)&&R.zone.set.has(x.to);
  if(!ok&&R.osaka)ok=R.osaka.has(x.from)&&R.osaka.has(x.to);
  if(ok&&A.ex&&inSpans(x,A.ex))ok=false;
  if(x.kind===2){const ln=lineName(x.li);
    if(ps.shkFee&&ps.shkFee.line===ln)return true;
    if(ps.ride==='local')return false;
    if(ps.shkOnly)return inSpans(x,ps.shkOnly);
    if(ps.noShk==='all'||(Array.isArray(ps.noShk)&&ps.noShk.includes(ln)))return false;}
  if(ps.ride==='local'&&train&&train.type!=='local'&&train.type!=='none'&&train.type!==undefined)return false;
  return ok;}
function feeHalf(v){return floor10(v/2);}
/* trains: [{legs,type,seat,shkKind}]（経路順）。pass を使った場合の総額 */
// 祝日（2026年12月〜2027年12月）
const JP_HOL=new Set('2026-12-31,2027-01-01,2027-01-11,2027-02-11,2027-02-23,2027-03-21,2027-03-22,2027-04-29,2027-05-03,2027-05-04,2027-05-05,2027-07-19,2027-08-11,2027-09-20,2027-09-23,2027-10-11,2027-11-03,2027-11-23'.split(',').filter(x=>x!=='2026-12-31'));
function isHoliday(d){const w=d.getDay();return w===0||w===6||JP_HOL.has(ymd(d));}
function inMD(d,rng){const md=String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const [a,b]=rng.split('~');return a<=b?(md>=a&&md<=b):(md>=a||md<=b);}
function passDateOk(ps,date){if(!date)return {ok:true};const d=new Date(date),s=ymd(d);
  if(ps.periods){if(!ps.periods.some(([a,b])=>s>=a&&s<=b))return {ok:false,why:'利用期間外'};}
  if(ps.holiday){const ok=isHoliday(d)||(ps.fri&&d.getDay()===5)||(ps.plus||[]).some(r=>inMD(d,r));if(!ok)return {ok:false,why:'この日は利用できない日（土休日など限定）'};}
  if(ps.startHoliday&&!isHoliday(d))return {ok:false,why:'土休日に利用開始のきっぷ'};
  return {ok:true};}
function simulatePass(trains,ps,date,opt){opt=opt||{};const child=!!opt.child;const dk=passDateOk(ps,date);
  const st=stepsOf(trains);if(!st.length)return null;
  const cov=st.map(x=>passCovers(ps,x,trains[x.ti]));
  const totalKm=st.reduce((a,x)=>a+x.km,0),coveredKm=st.reduce((a,x,i)=>a+(cov[i]?x.km:0),0);
  if(coveredKm<0.05)return {ps,usable:false,totalKm,coveredKm:0};
  const tickets=[];let fares=0;
  runsOf(st.map((x,i)=>Object.assign({},x,{c:cov[i]})),x=>x.c).forEach(r=>{if(r.v)return;chunksNoRepeat(r.steps).forEach(ch=>{const f=fareOf(legsOfSteps(ch));if(!f)return;const v=child?f.child:f.fare;fares+=v;
    tickets.push({k:'乗車券 '+stName(ch[0].from)+'→'+stName(ch[ch.length-1].to),v});});});
  let fees=0;const feeItems=[];
  trains.forEach((t,ti)=>{if(!t||t.type==='none'||t.type==='local'&&t.seat!=='green'&&t.seat!=='reserved')return;
    const idx=st.map((x,i)=>x.ti===ti?i:-1).filter(i=>i>=0);const all=idx.length&&idx.every(i=>cov[i]);
    const norm=feesOf([t],date);let v=norm.total;let lab=norm.items.map(x=>x.k).join('／');
    if(all&&ps.shkFee&&t.legs.every(l=>lineName(l.li)===ps.shkFee.line)){v=ps.shkFee.fee;lab=stName(st[idx[0]].from)+'→'+stName(st[idx[idx.length-1]].to)+' 特定特急券';}
    else if(all&&(ps.ride==='free'||ps.ride==='reserved'||ps.ride==='green')){
      if(ps.ride==='green')v=0;
      else if(t.seat==='green'){const infos=t.legs.map(legInfo);v=greenByCompany(infos);lab+='（グリーン料金のみ）';}
      else if(t.seat==='reserved'&&ps.ride==='free'){v=530;lab+='（指定席券）';}else v=0;}
    if(child&&v)v=feeHalf(v);
    if(v){fees+=v;feeItems.push({k:lab,v});}});
  const price=child?(ps.child!=null?ps.child:null):ps.price;if(price==null)return {ps,usable:false,reason:'こども用の設定なし',totalKm,coveredKm};
  return {ps,usable:true,dateOk:dk.ok,dateWhy:dk.why||'',price,fares,fees,total:price+fares+fees,tickets,feeItems,totalKm:Math.round(totalKm*10)/10,coveredKm:Math.round(coveredKm*10)/10};}
function normalTotal(trains,date,opt){if(opt&&opt.base)return opt.base;const fs=chunksNoRepeat(stepsOf(trains)).map(ch=>fareOf(legsOfSteps(ch))).filter(Boolean);const fe=feesOf(trains,date);
  const child=opt&&opt.child;let fees=fe.total;if(child)fees=fe.items.reduce((a,x)=>a+(x.v?feeHalf(x.v):0),0);
  const fare=fs.reduce((a,f)=>a+(child?f.child:f.fare),0);
  return {fare,fees,total:fare+fees,fareObj:fs[0],feeObj:fe};}
function passesFor(trains,date,opt){const base=normalTotal(trains,date,opt);const list=(T.passes||[]).map(ps=>simulatePass(trains,ps,date,opt)).filter(r=>r&&r.usable);
  list.forEach(r=>r.saving=base.total-r.total);list.sort((a,b)=>a.total-b.total);return {base,list};}

/* ---------- JR東日本 株主優待割引券（1枚で4割引・1人1回） ---------- */
// JR東日本区間とそれ以外を別々の乗車券・料金券に分けて買う。優待は JR東日本区間の乗車券1枚＋その区間内の料金券（1列車）に適用
const CO_BORDER={'北海道新幹線':'新青森','北陸新幹線':'上越妙高'};
function splitTrainByCo(t){const st=stepsOf([t]);const runs=runsOf(st,x=>x.co==='E');return runs.map(r=>({t:Object.assign({},t,{legs:legsOfSteps(r.steps)}),e:r.v}));}
function yutaiSim(trains,date,opt){opt=opt||{};const st=stepsOf(trains);if(!st.length)return null;
  const hasE=st.some(x=>x.co==='E');if(!hasE)return {usable:false,reason:'JR東日本の区間がありません'};
  const runs=runsOf(st,x=>x.co==='E');const tickets=[];runs.forEach(r=>chunksNoRepeat(r.steps).forEach(ch=>{const f=fareOf(legsOfSteps(ch));tickets.push({e:r.v,from:stName(ch[0].from),to:stName(ch[ch.length-1].to),fare:f.fare,f});}));
  // 料金券：会社境界で分けて購入
  const fees=[];trains.forEach(t=>{if(!t||t.type==='none'||(t.type==='local'&&t.seat!=='green'&&t.seat!=='reserved'))return;
    const parts=splitTrainByCo(t);parts.forEach(p=>{const fe=feesOf([p.t],date);if(fe.total)fees.push({e:p.e,v:fe.total,k:fe.items.map(x=>x.k).join('／')});});});
  // 優待は1枚：割引額が最大になる「JR東日本区間の乗車券＋その区間内の1列車の料金券」の組
  let best=null;tickets.forEach((tk,i)=>{if(!tk.e)return;const inFees=fees.filter(f=>f.e);let fmax=null;inFees.forEach(f=>{if(!fmax||f.v>fmax.v)fmax=f;});
    const disc=(tk.fare-floor10(tk.fare*0.6))+(fmax?fmax.v-floor10(fmax.v*0.6):0);if(!best||disc>best.disc)best={i,fee:fmax,disc};});
  let total=0;const items=[];
  tickets.forEach((tk,i)=>{const d=best&&best.i===i;const v=d?floor10(tk.fare*0.6):tk.fare;total+=v;items.push({k:'乗車券 '+tk.from+'→'+tk.to+(d?'（株主優待 4割引）':tk.e?'':'（他社区間・割引なし）'),v,orig:tk.fare});});
  fees.forEach(f=>{const d=best&&best.fee===f;const v=d?floor10(f.v*0.6):f.v;total+=v;items.push({k:f.k+(d?'（株主優待 4割引）':''),v,orig:f.v});});
  const base=normalTotal(trains,date,opt);return {usable:true,total,items,base:base.total,saving:base.total-total,split:tickets.length>1};}
const api={chunksNoRepeat,isExpLine,isExpEdge,lineSpeed,legTimeMin,sameTrainLine,init,passDateOk,isHoliday,stepsOf,simulatePass,passesFor,normalTotal,yutaiSim,passCovers,route,routeVia,legInfo,fareOf,feesOf,ticketFace,season,findStation,nearestStation,stName,stLabel,lineName,shkFee,ltdFee,expand,mergeLegs,CO_NAME,
  get graph(){return G;},get tables(){return T;}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RailFare=api;
})(typeof window!=='undefined'?window:globalThis);
