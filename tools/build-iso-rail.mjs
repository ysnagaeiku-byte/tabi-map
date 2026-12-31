// アイソクロンマップの「電車」で使う、全国の駅と運行パターンの表（rail/iso-rail.json）を作る。
// 使い方: node tools/build-iso-rail.mjs 取り寄せたデータのフォルダ
//   JR ＝ 内蔵の運行パターン（rail/rail-svc.js・各社の公開情報をもとにした所要時間と本数）
//   私鉄・地下鉄・路面電車など ＝ OpenStreetMap の路線（route リレーション）の停車駅。所要時間は、駅の間の距離と停車の数から出した目安
//   フォルダには kanto.json などを置く（Overpass API：route が train/subway/light_rail/monorail/tram のリレーションと停車位置）
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import vm from 'node:vm';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..')+'/',SRC=path.resolve(process.argv[2]||'.')+'/';
const RAD=Math.PI/180,km=(a,b)=>Math.hypot((a[0]-b[0])*110.95,(a[1]-b[1])*111.32*Math.cos((a[0]+b[0])/2*RAD));
/* ---------- 駅：同じ名前で500m以内なら1つの駅とみなす ---------- */
const ST=[],BY=new Map(),norm=n=>n.normalize('NFKC').replace(/[（(].*?[）)]/g,'').replace(/ヶ/g,'ケ').replace(/\s+/g,'').replace(/駅$/,'');
function sid(name,p,r=.5){const k=norm(name);let l=BY.get(k);if(!l)BY.set(k,l=[]);let b=-1,bd=r;for(const i of l){const d=km(ST[i].p,p);if(d<bd){bd=d;b=i;}}
  if(b>=0)return b;ST.push({n:name.replace(/駅$/,''),p});l.push(ST.length-1);return ST.length-1;}
const R=[];   // {k:0ふつう|1新幹線・特急, h:何分おき, s:[駅], t:[起点からの分]}
/* ---------- JR ---------- */
const ctx={window:{},console};ctx.window.window=ctx.window;vm.createContext(ctx);
for(const f of ['rail/rail-svc.js','rail-fare.js','rail-dia.js'])vm.runInContext(fs.readFileSync(ROOT+f,'utf8'),ctx);
const G=JSON.parse(fs.readFileSync(ROOT+'rail/rail-graph.json')),RF=ctx.window.RailFare||{mergeLegs:x=>x},errs=ctx.window.RailDia.init(G,RF.mergeLegs?RF:{mergeLegs:x=>x});
if(errs.length)console.log('JRの注意',errs.slice(0,5));
const head=(tr)=>{const d=tr.filter(t=>t>=0&&t<1560),m=d.filter(t=>t>=600&&t<960).length;return m>=2?360/m:d.length?Math.max(60,1080/d.length):999;};
const JRV=[[/上野東京|湘南新宿|^東海道線|宇都宮線|高崎線/,58],[/総武快速/,55],[/^常磐線(快速|$)/,58],[/^京葉線/,48]];   // 首都圏の中距離電車：区間全体の平均の速さ（km/h）
const jr=ctx.window.RailDia.ROUTES,bySi=new Map();jr.forEach(r=>{const o=bySi.get(r.si);if(!o)bySi.set(r.si,{r,h:head(r.trips)});else o.h=Math.min(o.h,head(r.trips));});
for(const {r,h} of bySi.values()){if(r.svc.k==='F'&&!/フェリー/.test(r.svc.n))continue;if(h>400)continue;
  let T=r.off[r.off.length-1];const kmT=r.km[r.km.length-1],fx=JRV.find(x=>x[0].test(r.svc.n));if(fx&&!'SMX'.includes(r.svc.k))T=kmT/fx[1]*60;
  const n=r.off.length-1,per=Math.min(r.svc.k==='S'?3:1,T*.45/n),run=T-per*n;   // 停車1回ぶんの時間（新幹線は約3分）を先に取り、残りを距離で分ける
  R.push({k:'SMX'.includes(r.svc.k)?1:0,h:Math.round(h),s:r.stops.map(i=>sid(G.s[i][0],[G.s[i][1],G.s[i][2]])),t:r.km.map((x,i)=>x/kmT*run+per*i),src:'JR',n:r.svc.n,shin:r.svc.k==='S'});}
const nJR=ST.length;
/* ---------- 私鉄・地下鉄など ---------- */
const JROP=/旅客鉄道|^JR|East Japan Railway|JR East|JR Central|JR West|日本貨物/;
const SKIP=/新幹線|貨物|臨港|リフト|ケーブル|ロープウ|ウエスタンリバー|スカイレール|嵯峨野観光|トロッコ|専用線|遊覧|立山(黒部|トンネル|ロープ|ケーブル|鋼索)|黒部峡谷|日光列車|なすの列車|^(はやて|はやぶさ|こまち|やまびこ|つばさ|なすの|とき|たにがわ|あさま|かがやき|はくたか|つるぎ|のぞみ|ひかり|こだま|みずほ|さくら|つばめ|かもめ)|成田エクスプレス|ひたち|ときわ|あずさ|かいじ|富士回遊|湘南新宿|踊り子|サフィール|Narita Express/;
const PAID=/はこね|さがみ|えのしま|もみじ|ふじさん|ロマンスカー|ライナー|ひのとり|しまかぜ|アーバン|ビスタ|青の交響曲|さくらライナー|ラピート|サザン|こうや|りんかん|小江戸|ちちぶ|むさし|S-?Train|スペーシア|けごん|きぬ|リバティ|りょうもう|ミュースカイ|μSKY|近鉄特急|京都特急|イブニング|モーニング|ウィング|ウイング/i;
const FAST=/特急|急行|快速|快特|準急|区間|Express|Rapid/i;
// [会社, 走っているときの速さ km/h, 各停の間隔（分）]。停車1回ごとに約1分を足すので、各停と急行の差も出る
const OPS=[[/京浜急行|京急/,85,10],[/阪急/,86,10],[/阪神/,78,10],[/名古屋鉄道|Meitetsu|名鉄/,82,15],[/近畿日本|近鉄|Kintetsu/,82,15],[/南海/,78,15],[/京成|北総|新京成/,74,12],[/首都圏新都市|つくばエク/,96,12],
  [/小田急箱根|箱根登山/,30,15],[/小田急/,66,10],[/京王/,70,10],[/西武/,72,10],[/東武/,74,12],[/東急/,64,8],[/相模鉄道|相鉄|Sotetsu/,72,10],[/京阪/,74,10],[/西日本鉄道|西鉄/,80,15],[/東京臨海|りんかい/,72,10],[/東葉/,85,15],[/埼玉高速/,72,12],[/横浜高速/,60,6],
  [/東京モノレール/,75,8],[/山陽電気/,80,15],[/神戸電鉄/,58,15],[/泉北/,80,10],[/北大阪急行/,70,8],[/名古屋臨海|愛知環状/,70,16],[/遠州鉄道|静岡鉄道/,62,10],[/江ノ島/,38,14],[/伊豆箱根|富士急|秩父/,60,25],[/横浜市/,62,9]];
const seen=new Set(),rel=[];
for(const f of ['kanto','kansai','chubu','tohoku','hokkaido','chugoku','kyushu','okinawa']){
  const d=JSON.parse(fs.readFileSync(SRC+f+'.json','utf8')),N=new Map(),W=new Map();d.elements.forEach(e=>{if(e.type==='node')N.set(e.id,e);else if(e.type==='way')W.set(e.id,e);});
  for(const e of d.elements){if(e.type!=='relation'||seen.has(e.id))continue;
    const t=e.tags||{},op=t.operator||'',name=t.name||'',ops=op.split(/[;；]/).map(x=>x.trim()).filter(Boolean),priv=ops.filter(o=>!JROP.test(o));
    if(SKIP.test(name)||t.service==='tourism'||ops.length&&!priv.length){seen.add(e.id);continue;}
    let st=[];const get=(role,m)=>{const x=m.type==='node'?N.get(m.ref):m.type==='way'?W.get(m.ref):null;if(!x)return;const nm=(x.tags||{}).name;const p=x.lat!=null?[x.lat,x.lon]:x.center?[x.center.lat,x.center.lon]:null;if(nm&&p)st.push([nm,p]);};
    e.members.forEach(m=>{if(/^stop/.test(m.role))get('stop',m);});if(st.length<2){st=[];e.members.forEach(m=>{if(/^platform/.test(m.role))get('platform',m);});}
    st=st.map(([n,p])=>[n.trim().replace(/\s*\d+番線.*$|\s*(ホーム|のりば|乗り場).*$/,'').replace(/駅$/,''),p]).filter(x=>x[0]&&!/^\d+$/.test(x[0]));
    if(st.length<2){continue;}seen.add(e.id);
    rel.push({name,op:priv.join(';')||'?',jr:ops.length>priv.length,route:t.route,iv:t.interval,st,net:t.network||''});}}
// 会社名のない路線のうち、ほとんどが JR の駅のものは、JR の列車とみなして除く
const isJR=(n,p)=>(BY.get(norm(n))||[]).some(i=>i<nJR&&km(ST[i].p,p)<.7);
const use=rel.filter(r=>r.op!=='?'||r.route!=='train'||r.st.filter(x=>isJR(x[0],x[1])).length/r.st.length<=.6);
// 駅と駅の間の道のり：停車駅の多い列車がたどる駅をつないだ長さ（急行が通過する区間も、曲がりに沿った長さになる）
use.forEach(r=>{r.s=[];r.st.forEach(([n,p])=>{const i=sid(n,p);if(r.s[r.s.length-1]!==i)r.s.push(i);});});
const E=new Map(),ek=(a,b)=>a<b?a+'_'+b:b+'_'+a,ADJ=new Map();
use.forEach(r=>{for(let i=1;i<r.s.length;i++){const a=r.s[i-1],b=r.s[i],k=ek(a,b);if(!E.has(k)){const d=km(ST[a].p,ST[b].p);E.set(k,d);for(const [x,y] of [[a,b],[b,a]]){if(!ADJ.has(x))ADJ.set(x,[]);ADJ.get(x).push([y,d]);}}}});
function along(a,b){const d0=E.get(ek(a,b));if(d0<1.2)return d0;const D=new Map([[a,0]]),q=[[0,a]];   // この区間そのものは使わずに、短い区間をつないで行けるか
  while(q.length){q.sort((x,y)=>x[0]-y[0]);const [d,u]=q.shift();if(d>D.get(u))continue;if(u===b)return Math.min(d,d0*1.6);for(const [v,w] of ADJ.get(u)){if(w>=d0*.97)continue;const n=d+w;if(n<=d0*1.6&&n<(D.get(v)??1e9)){D.set(v,n);q.push([n,v]);}}}
  return d0;}
const memo=new Map(),len=(a,b)=>{const k=ek(a,b);if(!memo.has(k))memo.set(k,along(a,b));return memo.get(k);};
const uniq=new Map();let bad=0;
for(const r of use){if(r.s.length<2)continue;const all=r.op+' '+r.name+' '+r.net,o=OPS.find(x=>x[0].test(all)),tram=r.route==='tram',sub=r.route==='subway';
  let V=o?o[1]:tram?28:sub?60:r.route==='monorail'||r.route==='light_rail'?52:62,H=o?o[2]:tram?9:sub?7:r.route==='monorail'||r.route==='light_rail'?9:40;
  if(sub&&!o)H=/札幌|仙台|京都|神戸|福岡|Hiroshima|広島/.test(all)?8:6;const paid=PAID.test(r.name)&&!tram,fast=FAST.test(r.name);if(paid)H=40;else if(fast)H=Math.max(H,15);
  const m=/^(\d+):?(\d+)?/.exec(r.iv||'');if(m){const v=m[2]!=null?+m[1]*60+ +m[2]:+m[1];if(v>=2&&v<=180)H=v;}
  const t=[0];let ok=true;for(let i=1;i<r.s.length;i++){const d=len(r.s[i-1],r.s[i]);if(d>75)ok=false;t.push(t[i-1]+d*1.04/V*60+(tram?.55:1));}
  if(!ok){bad++;continue;}
  const key=[r.s.join(','),r.s.slice().reverse().join(',')].sort()[0]+(paid?'p':''),q=uniq.get(key);if(q){q.h=Math.min(q.h,H);continue;}
  const x={k:paid?1:0,h:H,s:r.s,t,src:r.op,n:r.name};uniq.set(key,x);R.push(x);}
// 関東・関西で、停車駅の情報が足りない路線は、路線図の駅の並び（rail/rail-private.json）で補う
const PV=JSON.parse(fs.readFileSync(ROOT+'rail/rail-private.json'));let sup=[];
for(const [ln,,,op,segs] of PV.l)for(const g of segs){const s=g.map(i=>sid(PV.s[i][0],[PV.s[i][1],PV.s[i][2]],.6));const miss=s.slice(1).filter((b,i)=>b!==s[i]&&!E.has(ek(s[i],b))).length;
  if(miss/(s.length-1)<.34||miss<1||/観光|ウイングシャトル/.test(op+ln))continue;const o=OPS.find(x=>x[0].test(op+' '+ln)),V=o?o[1]:55,H=o?o[2]:30,t=[0],ss=[s[0]];
  for(let i=1;i<s.length;i++){if(s[i]===ss[ss.length-1])continue;t.push(t[t.length-1]+km(ST[ss[ss.length-1]].p,ST[s[i]].p)*1.05/V*60+1);ss.push(s[i]);}
  if(ss.length<2)continue;sup.push(op+ln);R.push({k:0,h:H,s:ss,t,src:op,n:ln});}
// 路線（route）の登録がない私鉄・三セク：線路（w-地域名.json）の名前ごとに端から端までたどり、線路のそばの駅を並べる
let sup2=[];for(const f of ['chubu','fukui','tohoku','chugoku','kyushu','kansai','kanto','hokkaido']){if(!fs.existsSync(SRC+'w-'+f+'.json'))continue;
  const d=JSON.parse(fs.readFileSync(SRC+'w-'+f+'.json','utf8')),GR=new Map(),stn=d.elements.filter(e=>e.type==='node').map(e=>({n:e.tags.name,p:[e.lat,e.lon],op:e.tags.operator||'',tram:e.tags.railway==='tram_stop'}));
  for(const e of d.elements){if(e.type!=='way'||!e.geometry)continue;const t=e.tags||{},op=t.operator||'',nm=(t.name||'').replace(/[（(].*$/,'').replace(/\s+/g,'');if(!nm||JROP.test(op)||SKIP.test(nm)||/^JR|本線貨物|貨物線|森林|公園|博物館|保存|体験/.test(nm+op)||/tourism|industrial|military|test/.test(t.usage||'')||/funicular|miniature|preserved/.test(t.railway))continue;
    const k=nm;if(!GR.has(k))GR.set(k,{op:'',tram:t.railway==='tram',w:[]});const g=GR.get(k);g.op=g.op||op;g.w.push(e.geometry.map(q=>[q.lat,q.lon]));}
  for(const [nm,g] of GR){const A=new Map(),K=p=>p[0].toFixed(6)+','+p[1].toFixed(6),P=new Map();
    for(const w of g.w)for(let i=1;i<w.length;i++){const a=K(w[i-1]),b=K(w[i]),l=km(w[i-1],w[i]);P.set(a,w[i-1]);P.set(b,w[i]);if(!A.has(a))A.set(a,[]);if(!A.has(b))A.set(b,[]);A.get(a).push([b,l]);A.get(b).push([a,l]);}
    // すき間（線路の名前が途中で切れている所）を60mまでつなぐ
    const ends=[...A.keys()].filter(k=>A.get(k).length===1);for(let i=0;i<ends.length;i++)for(let j=i+1;j<ends.length;j++){const l=km(P.get(ends[i]),P.get(ends[j]));if(l<.06){A.get(ends[i]).push([ends[j],l]);A.get(ends[j]).push([ends[i],l]);}}
    const vis=new Set();for(const s0 of A.keys()){if(vis.has(s0))continue;
      const far=src=>{const D=new Map([[src,0]]),pv=new Map(),b=[[src]];let q=[[0,src]];const H={a:q,push(x){const a=this.a;a.push(x);let i=a.length-1;while(i&&a[(i-1)>>1][0]>a[i][0]){const j=(i-1)>>1;[a[i],a[j]]=[a[j],a[i]];i=j;}},pop(){const a=this.a,r=a[0],x=a.pop();if(a.length){a[0]=x;let i=0;for(;;){let l=2*i+1,m=i;if(l<a.length&&a[l][0]<a[m][0])m=l;if(l+1<a.length&&a[l+1][0]<a[m][0])m=l+1;if(m===i)break;[a[i],a[m]]=[a[m],a[i]];i=m;}}return r;}};let e=src;
        while(H.a.length){const [d,u]=H.pop();if(d>D.get(u))continue;if(d>D.get(e))e=u;for(const [v,l] of A.get(u))if(d+l<(D.get(v)??1e9)){D.set(v,d+l);pv.set(v,u);H.push([d+l,v]);}}return {e,D,pv};};
      const a=far(s0);for(const k of a.D.keys())vis.add(k);const z=far(a.e),L=z.D.get(z.e);if(L<1)continue;const path=[];for(let k=z.e;k;k=z.pv.get(k))path.push([P.get(k),z.D.get(k)]);
      const la=path.map(x=>x[0][0]),lo=path.map(x=>x[0][1]),bb=[Math.min(...la)-.003,Math.max(...la)+.003,Math.min(...lo)-.003,Math.max(...lo)+.003],hit=new Map();
      for(const s of stn){if(s.p[0]<bb[0]||s.p[0]>bb[1]||s.p[1]<bb[2]||s.p[1]>bb[3]||g.tram!==s.tram&&g.tram)continue;let bd=.13,at=0;for(let i=1;i<path.length;i++){const [p,dp]=path[i-1],[q,dq]=path[i],kx=Math.cos(p[0]*RAD),vx=(q[1]-p[1])*kx,vy=q[0]-p[0],wx=(s.p[1]-p[1])*kx,wy=s.p[0]-p[0],l2=vx*vx+vy*vy||1e-15,u=Math.max(0,Math.min(1,(wx*vx+wy*vy)/l2)),dd=Math.hypot(wx-u*vx,wy-u*vy)*111;if(dd<bd){bd=dd;at=dp+(dq-dp)*u;}}
        if(bd<.13){const k=norm(s.n);if(!hit.has(k)||hit.get(k).bd>bd)hit.set(k,{s,at,bd});}}
      const line=[...hit.values()].sort((x,y)=>x.at-y.at);if(line.length<2)continue;const ss=[],tt=[],o=OPS.find(x=>x[0].test(g.op+nm)),V=o?o[1]:g.tram?28:/あいの風|IR|智頭/.test(g.op)?68:56,H=o?o[2]:g.tram?12:40;
      for(const x of line){const i=sid(x.s.n,x.s.p);if(ss[ss.length-1]===i)continue;tt.push(ss.length?tt[tt.length-1]+(x.at-line.last)/V*60+(g.tram?.55:1):0);ss.push(i);line.last=x.at;}
      const miss=ss.slice(1).filter((b,i)=>!E.has(ek(ss[i],b))&&!R.some(r=>r.s.includes(ss[i])&&r.s.includes(b)&&Math.abs(r.s.indexOf(ss[i])-r.s.indexOf(b))<=2)).length;if(ss.length<2||miss/(ss.length-1)<.34)continue;
      for(let i=1;i<ss.length;i++)E.set(ek(ss[i-1],ss[i]),km(ST[ss[i-1]].p,ST[ss[i]].p));
      sup2.push(nm+ss.length);R.push({k:0,h:H,s:ss,t:tt,src:g.op||'?',n:nm});}}}
// 急行・特急（特急券のいらない列車）の停車駅。OpenStreetMap に列車ごとの登録がない路線のために、日中のおもな列車を書いておく
const EXP=`東急|15|渋谷,中目黒,自由が丘,武蔵小杉,菊名,横浜,みなとみらい,元町・中華街
東急|15|渋谷,中目黒,学芸大学,自由が丘,田園調布,多摩川,武蔵小杉,日吉,綱島,菊名,横浜,みなとみらい,日本大通り,元町・中華街
東急|15|渋谷,三軒茶屋,二子玉川,溝の口,鷺沼,たまプラーザ,あざみ野,青葉台,長津田,南町田グランベリーパーク,中央林間
東急|15|目黒,武蔵小山,大岡山,田園調布,武蔵小杉,日吉,新綱島,新横浜
東急|15|渋谷,中目黒,自由が丘,武蔵小杉,日吉,新綱島,新横浜
東急|12|大井町,旗の台,大岡山,自由が丘,二子玉川,溝の口
小田急|20|新宿,代々木上原,下北沢,登戸,新百合ヶ丘,町田,相模大野,海老名,本厚木,伊勢原,東海大学前,秦野,渋沢,新松田,開成,小田原
小田急|20|新宿,代々木上原,下北沢,登戸,新百合ヶ丘,町田,相模大野,中央林間,大和,湘南台,藤沢
京王|15|新宿,笹塚,明大前,千歳烏山,調布,府中,分倍河原,聖蹟桜ヶ丘,高幡不動,北野,京王八王子
京王|20|新宿,笹塚,明大前,千歳烏山,調布,府中,分倍河原,聖蹟桜ヶ丘,高幡不動,北野,めじろ台,高尾,高尾山口
京王|15|新宿,笹塚,明大前,千歳烏山,調布,京王稲田堤,京王永山,京王多摩センター,南大沢,橋本
京王|8|渋谷,下北沢,明大前,永福町,久我山,吉祥寺
京急|10|泉岳寺,品川,京急蒲田,京急川崎,横浜,上大岡,金沢文庫,金沢八景,横須賀中央,堀ノ内,京急久里浜,YRP野比,京急長沢,津久井浜,三浦海岸,三崎口
京急|10|泉岳寺,品川,京急蒲田,羽田空港第3ターミナル,羽田空港第1・第2ターミナル
西武|15|池袋,石神井公園,ひばりヶ丘,所沢,西所沢,小手指,狭山ヶ丘,武蔵藤沢,稲荷山公園,入間市,仏子,元加治,飯能
西武|12|西武新宿,高田馬場,鷺ノ宮,上石神井,田無,花小金井,小平,久米川,東村山,所沢,航空公園,新所沢,入曽,狭山市,新狭山,南大塚,本川越
東武|10|池袋,成増,和光市,朝霞台,志木,ふじみ野,川越,川越市,霞ヶ関,鶴ヶ島,若葉,坂戸,北坂戸,高坂,東松山,森林公園,つきのわ,武蔵嵐山,小川町
東武|10|押上,曳舟,北千住,西新井,草加,新越谷,越谷,せんげん台,春日部,東武動物公園,和戸,久喜
東武|30|浅草,とうきょうスカイツリー,曳舟,北千住,西新井,草加,新越谷,越谷,せんげん台,春日部,東武動物公園,杉戸高野台,幸手,南栗橋
京成|20|京成上野,日暮里,青砥,京成高砂,京成八幡,京成船橋,京成津田沼,八千代台,勝田台,京成佐倉,京成酒々井,京成成田,空港第2ビル,成田空港
京成|40|日本橋,東日本橋,浅草,押上,青砥,京成高砂,東松戸,新鎌ヶ谷,千葉ニュータウン中央,印旛日本医大,成田湯川,空港第2ビル,成田空港
相鉄|20|横浜,西谷,二俣川,大和,海老名
つくばエク|30|秋葉原,新御徒町,浅草,北千住,南流山,流山おおたかの森,守谷,つくば
東西線|15|大手町,日本橋,茅場町,門前仲町,木場,東陽町,浦安,西船橋
東西線|15|和光市,小竹向原,池袋,新宿三丁目,渋谷
名鉄|15|豊橋,国府,東岡崎,新安城,知立,神宮前,金山,名鉄名古屋,国府宮,名鉄一宮,新木曽川,笠松,名鉄岐阜
名鉄|15|神宮前,金山,名鉄名古屋,上小田井,西春,岩倉,江南,柏森,犬山,犬山遊園,新鵜沼
名鉄|15|名鉄名古屋,金山,神宮前,太田川,朝倉,新舞子,常滑,中部国際空港
名鉄|30|名鉄名古屋,金山,神宮前,太田川,尾張横須賀,阿久比,知多半田,青山,知多武豊,富貴,河和
近鉄|20|近鉄名古屋,近鉄蟹江,近鉄弥富,桑名,近鉄富田,近鉄四日市,塩浜,伊勢若松,白子,江戸橋,津,津新町,久居,榊原温泉口,伊勢中川
近鉄|20|大阪上本町,鶴橋,布施,河内国分,五位堂,大和高田,大和八木,桜井,朝倉,長谷寺,榛原
近鉄|15|京都,東寺,竹田,桃山御陵前,近鉄丹波橋,大久保,新田辺,新祝園,高の原,大和西大寺,新大宮,近鉄奈良
近鉄|20|京都,東寺,竹田,桃山御陵前,近鉄丹波橋,大久保,新田辺,新祝園,高の原,大和西大寺,西ノ京,近鉄郡山,平端,田原本,大和八木,橿原神宮前
近鉄|20|大阪難波,近鉄日本橋,大阪上本町,鶴橋,生駒,学園前,大和西大寺,新大宮,近鉄奈良
近鉄|30|大阪阿部野橋,古市,尺土,高田市,橿原神宮前
近鉄|15|大阪阿部野橋,藤井寺,古市,駒ヶ谷,上ノ太子,二上山,二上神社口,当麻寺,磐城,尺土,高田市,橿原神宮前
阪急|10|大阪梅田,十三,西宮北口,夙川,岡本,神戸三宮
阪急|10|大阪梅田,十三,淡路,茨木市,高槻市,長岡天神,桂,烏丸,京都河原町
阪急|10|大阪梅田,十三,豊中,蛍池,石橋阪大前,川西能勢口,雲雀丘花屋敷,山本,中山観音,売布神社,清荒神,宝塚
阪神|15|大阪梅田,尼崎,甲子園,西宮,芦屋,御影,神戸三宮,元町,高速神戸,新開地,高速長田,板宿,月見山,山陽須磨,滝の茶屋,山陽垂水,舞子公園,山陽明石,東二見,高砂,大塩,飾磨,山陽姫路
京阪|10|淀屋橋,北浜,天満橋,京橋,枚方市,樟葉,中書島,丹波橋,七条,祇園四条,三条,出町柳
南海|15|なんば,新今宮,天下茶屋,堺,羽衣,泉大津,岸和田,貝塚,泉佐野,りんくうタウン,関西空港
南海|30|なんば,新今宮,天下茶屋,堺,羽衣,泉大津,岸和田,貝塚,泉佐野,尾崎,みさき公園,和歌山市
南海|15|なんば,新今宮,天下茶屋,堺東,北野田,金剛,河内長野,三日市町,林間田園都市,橋本
西鉄|30|西鉄福岡,薬院,大橋,西鉄二日市,西鉄久留米,花畑,大善寺,西鉄柳川,新栄町,大牟田
西鉄|20|西鉄福岡,薬院,大橋,春日原,下大利,西鉄二日市,朝倉街道,西鉄小郡,西鉄久留米`;
const find=(n,near)=>{let b=-1,bd=60;for(const i of BY.get(norm(n))||[]){const d=km(ST[i].p,near);if(d<bd){bd=d;b=i;}}return b;};
for(const l of EXP.split('\n')){const [co,h,ss]=l.split('|'),names=ss.split(','),o=OPS.find(x=>x[0].test(co))||[0,66,15];let best=null;
  for(const a of BY.get(norm(names[0]))||[]){const s=[a];let L=0,miss=[];for(const n of names.slice(1)){const i=find(n,ST[s[s.length-1]].p);if(i<0){miss.push(n);continue;}if(i!==s[s.length-1]){L+=km(ST[s[s.length-1]].p,ST[i].p);s.push(i);}}if(!best||miss.length<best.miss.length||miss.length===best.miss.length&&L<best.L)best={s,L,miss};}
  if(!best){console.log('急行の始発駅なし',names[0]);continue;}if(best.miss.length)console.log('急行の停車駅が見つからない',co,names[0],best.miss.join('、'));
  const t=[0];for(let i=1;i<best.s.length;i++){const a=best.s[i-1],b=best.s[i];if(!E.has(ek(a,b)))E.set(ek(a,b),km(ST[a].p,ST[b].p));if(!ADJ.has(a))ADJ.set(a,[]);if(!ADJ.has(b))ADJ.set(b,[]);t.push(t[i-1]+len(a,b)*1.04/o[1]*60+1);}
  R.push({k:0,h:+h,s:best.s,t,src:co,n:co+'の急行など'});}
/* ---------- 書き出し ---------- */
const used=new Set();R.forEach(r=>r.s.forEach(i=>used.add(i)));const ord=[...used].sort((a,b)=>ST[a].p[0]-ST[b].p[0]),ix=new Map(ord.map((i,k)=>[i,k]));
let la=0,ln=0;const pos=[];ord.forEach(i=>{const a=Math.round(ST[i].p[0]*1e4),b=Math.round(ST[i].p[1]*1e4);pos.push(a-la,b-ln);la=a;ln=b;});
const out={v:1,src:'駅・路線（JR以外）: © OpenStreetMap contributors (ODbL)／JR: 各社の公開情報をもとにした運行パターン',n:ord.map(i=>ST[i].n).join('|'),p:pos,
  r:R.map(r=>[r.k+(r.shin?2:0),r.h,r.s.map(i=>ix.get(i)),r.t.slice(1).map((x,i)=>Math.max(1,Math.round((x-r.t[i])*10)))])};
fs.writeFileSync(ROOT+'rail/iso-rail.json',JSON.stringify(out));
console.log('駅',ord.length,'運行パターン',R.length,'JR',R.filter(r=>r.src==='JR').length,'補い',sup.length,'線路から',sup2.length,'長すぎて除外',bad,'大きさKB',Math.round(fs.statSync(ROOT+'rail/iso-rail.json').size/1024));
if(process.argv[3])console.log(sup2.join('、'));
