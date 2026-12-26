/* ===== 雪と気温（気象庁の予報）：ドライブ版のルート・費用タブ =====
   気象庁の発表の値（段階）を、ルートの地点と通過予定の時刻に合わせて抜き出すだけ。アプリの中で予想の計算・補間・補正はしない
   （独自の予想を続けて発表するには、気象業務法の予報業務の許可が要る。路面の凍結の判定も「地象」の予報になるので出さない）。
   ・3時間の降雪量・気温：天気分布予報（約5km四方・発表の段階のまま。気象庁の配信の終わりの時刻まで）
   ・積雪深：解析積雪深（今）と 降雪短時間予報（6時間先まで）
   ・警報・注意報：雪に関わるものだけ、通る市町村に出ているもの（24時間以内に通る所）。市町村は国土地理院の住所検索で調べる
   ・その先の日：週間天気予報（県・地方ごと、1日ごと）と 早期注意情報の「大雪」（5日先まで）
   ・その先の日の、通る所ごとの予報：Google Weather API（日本はウェザーニューズの予報。中継は iso-worker）。1日ごとは10日先まで、
     1時間ごとは3日先まで（押した地点だけ取る）。取れないときは、上の週間天気予報だけを出す
   警報・注意報と早期注意情報は r8 の付いた配信先を使う（付かない方は 2026-05 で更新が止まっている）。 */
(function(){
  'use strict';
  const KEY='tabi_roadwx',STEP_KM=5,MAX_PTS=160,TZ=8,JMA='https://www.jma.go.jp/bosai/';
  let on=(function(){try{return localStorage.getItem(KEY)!=='0';}catch(e){return true;}})();
  let shapes=[],cache=null,busy=false,timer=null,lastSig='',sections=[],status='',gen=0,pending=false;   // gen：古い取得結果を捨てる番号　status: ''|'loading'|'error'

  // 気象庁の凡例：[赤,緑,青,下限,上限（または段階, 表示）]
  const S3=[[160,210,255,1,'1〜2cm'],[33,140,255,2,'3〜5cm'],[0,65,255,3,'6cm以上']];
  const TEMP=[[180,0,104,35,40],[255,40,0,30,35],[255,153,0,25,30],[250,245,0,20,25],[255,255,150,15,20],[255,255,240,10,15],[185,235,255,5,10],[0,150,255,0,5],[0,65,255,-5,0],[0,32,128,-10,-5],[77,68,113,-15,-10],[119,111,164,-20,-15]];
  const SNOW=[[160,210,255,0,5],[33,140,255,5,20],[0,65,255,20,50],[250,245,0,50,100],[255,153,0,100,150],[255,40,0,150,200],[180,0,104,200,300]];
  const WN={36:['大雪特別警報',3],32:['暴風雪特別警報',3],'06':['大雪警報',2],'02':['暴風雪警報',2],12:['大雪注意報',1],13:['風雪注意報',1],22:['なだれ注意報',1],26:['着雪注意報',1],25:['着氷注意報',1]};
  const TEL={};'100晴,101晴時々曇,102晴一時雨,103晴時々雨,104晴一時雪,105晴時々雪,106晴一時雨か雪,107晴時々雨か雪,108晴一時雨か雷雨,110晴後時々曇,111晴後曇,112晴後一時雨,113晴後時々雨,114晴後雨,115晴後一時雪,116晴後時々雪,117晴後雪,118晴後雨か雪,119晴後雨か雷雨,120晴朝夕一時雨,121晴朝の内一時雨,122晴夕方一時雨,123晴山沿い雷雨,124晴山沿い雪,125晴午後は雷雨,126晴昼頃から雨,127晴夕方から雨,128晴夜は雨,130朝の内霧後晴,131晴明け方霧,132晴朝夕曇,140晴時々雨で雷を伴う,160晴一時雪か雨,170晴時々雪か雨,181晴後雪か雨,200曇,201曇時々晴,202曇一時雨,203曇時々雨,204曇一時雪,205曇時々雪,206曇一時雨か雪,207曇時々雨か雪,208曇一時雨か雷雨,209霧,210曇後時々晴,211曇後晴,212曇後一時雨,213曇後時々雨,214曇後雨,215曇後一時雪,216曇後時々雪,217曇後雪,218曇後雨か雪,219曇後雨か雷雨,220曇朝夕一時雨,221曇朝の内一時雨,222曇夕方一時雨,223曇日中時々晴,224曇昼頃から雨,225曇夕方から雨,226曇夜は雨,228曇昼頃から雪,229曇夕方から雪,230曇夜は雪,231曇海上海岸は霧か霧雨,240曇時々雨で雷を伴う,250曇時々雪で雷を伴う,260曇一時雪か雨,270曇時々雪か雨,281曇後雪か雨,300雨,301雨時々晴,302雨時々止む,303雨時々雪,304雨か雪,306大雨,308雨で暴風を伴う,309雨一時雪,311雨後晴,313雨後曇,314雨後時々雪,315雨後雪,316雨か雪後晴,317雨か雪後曇,320朝の内雨後晴,321朝の内雨後曇,322雨朝晩一時雪,323雨昼頃から晴,324雨夕方から晴,325雨夜は晴,326雨夕方から雪,327雨夜は雪,328雨一時強く降る,329雨一時みぞれ,340雪か雨,350雨で雷を伴う,361雪か雨後晴,371雪か雨後曇,400雪,401雪時々晴,402雪時々止む,403雪時々雨,405大雪,406風雪強い,407暴風雪,409雪一時雨,411雪後晴,413雪後曇,414雪後雨,420朝の内雪後晴,421朝の内雪後曇,422雪昼頃から雨,423雪夕方から雨,425雪一時強く降る,426雪後みぞれ,427雪一時みぞれ,450雪で雷を伴う'.split(',').forEach(x=>{TEL[x.slice(0,3)]=x.slice(3);});   // 天気の番号 → 気象庁の用語
  const C={s1:'#b4a5f8',s2:'#8a6cf0',s3:'#5b34c9',dep:'#a7b0cf',cold:'#58b4e6',none:'#aab1bd'};
  const FL='<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',TH='<path d="M12 4a2 2 0 0 1 2 2v7.5a4 4 0 1 1-4 0V6a2 2 0 0 1 2-2z"/><path d="M12 10v6"/>';
  function icon(k){const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="0 0 26 26"><circle cx="13" cy="13" r="11.5" fill="${C[k]}" stroke="#fff" stroke-width="2"/><g transform="translate(3.4 3.4) scale(.8)" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${k==='cold'||k==='none'?TH:FL}</g></svg>`;
    return {url:'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg),scaledSize:new google.maps.Size(24,24),anchor:new google.maps.Point(12,12)};}

  function km(a,b){const R=6371,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lng-a.lng)*r,x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x));}
  const z2=n=>String(n).padStart(2,'0');
  const hm=d=>z2(d.getHours())+':'+z2(d.getMinutes());
  const esc=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

  // ルートの各頂点に「出発からの走行秒」を付ける（区切りの頂点＝タイムラインの点で合わせ、間は距離で按分）
  function pathWithTime(){
    const P=(typeof lastFullPath!=='undefined'&&lastFullPath)||[],TL=(typeof lastRouteTimeline!=='undefined'&&lastRouteTimeline)||[];
    if(P.length<2)return null;
    const cum=[0];for(let i=1;i<P.length;i++)cum.push(cum[i-1]+(P[i].gap?0:km(P[i-1],P[i])));
    const tt=new Array(P.length).fill(null);tt[0]=0;let j=0;
    for(let i=1;i<P.length&&j<TL.length;i++){if(Math.abs(P[i].lat-TL[j].lat)<2e-5&&Math.abs(P[i].lng-TL[j].lng)<2e-5){tt[i]=TL[j].t;j++;}}
    const total=(typeof lastDurationSec!=='undefined'&&lastDurationSec)||(TL.length?TL[TL.length-1].t:0);
    if(j<TL.length*0.6||!total){const D=cum[cum.length-1]||1;return P.map((p,i)=>({lat:p.lat,lng:p.lng,d:cum[i],t:total*cum[i]/D,gap:p.gap}));}   // 合わせられないときは距離に比例
    if(tt[P.length-1]==null)tt[P.length-1]=TL[TL.length-1].t;
    let a=0;for(let i=1;i<P.length;i++){if(tt[i]==null)continue;for(let k=a+1;k<i;k++){const f=(cum[i]-cum[a])>0?(cum[k]-cum[a])/(cum[i]-cum[a]):0;tt[k]=tt[a]+(tt[i]-tt[a])*f;}a=i;}
    return P.map((p,i)=>({lat:p.lat,lng:p.lng,d:cum[i],t:tt[i],gap:p.gap}));   // gap：飛行機の便の後の、走り始めの頂点（手前とは線をつながない）
  }
  function samples(pt){
    const D=pt[pt.length-1].d,step=Math.max(STEP_KM,D/MAX_PTS),out=[];let next=0;
    for(let i=0;i<pt.length;i++){if(pt[i].gap&&i&&out[out.length-1]!==i-1)out.push(i-1);if(pt[i].d>=next||pt[i].gap){out.push(i);next=pt[i].d+step;}}   // 飛行機の便の前後は、必ず調べる
    if(out[out.length-1]!==pt.length-1)out.push(pt.length-1);
    return out;
  }
  function tileOf(lat,lng){const n=1<<TZ,x=(lng+180)/360*n,sn=Math.sin(lat*Math.PI/180),y=(0.5-Math.log((1+sn)/(1-sn))/(4*Math.PI))*n;
    return {k:Math.floor(x)+'/'+Math.floor(y),px:Math.min(255,Math.floor((x%1)*256)),py:Math.min(255,Math.floor((y%1)*256))};}

  // ---- 取得（同じものは、しばらく使い回す） ----
  const utc=s=>new Date(Date.UTC(+s.slice(0,4),s.slice(4,6)-1,+s.slice(6,8),+s.slice(8,10),+s.slice(10,12)));
  const jc=new Map();
  function J(u,min){const c=jc.get(u);if(c&&Date.now()-c.at<min*60000)return c.p;const p=fetch(JMA+u,{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();});jc.set(u,{at:Date.now(),p});p.catch(()=>{if((jc.get(u)||{}).p===p)jc.delete(u);});return p;}
  const tiles=new Map();let tileKey='';
  function px(url){if(!tiles.has(url))tiles.set(url,new Promise(res=>{const im=new Image();im.crossOrigin='anonymous';
    im.onload=()=>{try{const cv=document.createElement('canvas');cv.width=cv.height=256;const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(im,0,0);res(cx.getImageData(0,0,256,256).data);}catch(e){res(null);}};
    im.onerror=()=>{tiles.delete(url);res(null);};im.src=url;}));return tiles.get(url);}
  // 1地点の段階：null＝読めない、0＝色なし（降雪・積雪なし）、それ以外＝凡例の行
  async function cls(base,el,p,tab){
    const t=tileOf(p.lat,p.lng),d=await px(base+el+'/'+TZ+'/'+t.k+'.png');if(!d)return null;
    const i=(t.py*256+t.px)*4;if(d[i+3]<128)return 0;let b=null,m=1e9;for(const c of tab){const e=Math.abs(d[i]-c[0])+Math.abs(d[i+1]-c[1])+Math.abs(d[i+2]-c[2]);if(e<m){m=e;b=c;}}
    return m<60?b:null;}
  async function load(){
    const [w,s]=await Promise.all([J('jmatile/data/wdist/targetTimes.json',10),J('jmatile/data/snow/targetTimes.json',10)]);
    const last=a=>a.reduce((m,x)=>x.basetime>m?x.basetime:m,''),wb=last(w),sb=last(s),of=(a,b,el)=>a.filter(x=>x.basetime===b&&(x.elements||[]).includes(el)).map(x=>({t:utc(x.validtime),u:x.validtime})).sort((x,y)=>x.t-y.t);
    const o={wb,sb,wAt:utc(wb),sAt:utc(sb),s3:of(w,wb,'s3'),temp:of(w,wb,'temp'),sd:of(s,sb,'snowd')};if(!o.s3.length||!o.temp.length||!o.sd.length)throw new Error('予報なし');
    if(tileKey!==wb+sb){tileKey=wb+sb;tiles.clear();}   // 新しい発表になったら、前の画像は捨てる
    o.end=o.s3[o.s3.length-1].t;return o;
  }
  // ---- その先の日の、通る所ごとの予報（Google Weather API・中継は iso-worker） ----
  // 問い合わせを減らす：約5kmのます目にそろえる／約20kmごとに1地点・1ルート8地点まで（雪の予報が無く、冷え込むだけの所は4地点まで）／週間予報で雪や冷え込みの無い地方は聞かない／同じ所は30分使い回す（中継の側でも6時間）
  const WX_MAX=8,WX_COLD=4,wxDay=new Map(),wxHour=new Map();let wxOff=0,wxMsg='';
  const wxKey=p=>(Math.round(p.lat*20)/20).toFixed(2)+','+(Math.round(p.lng*20)/20).toFixed(2),ll=k=>k.split(',').map(Number);
  async function wxPost(b){const r=await fetch(ISO_API.replace('isochrones','weather'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),referrerPolicy:'no-referrer'}),j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'HTTP '+r.status),{code:j.error||''});useAdd('wx',b.points?b.points.length:1);return j;}
  async function spotsOf(far,locs){
    const gs=[],mid=v=>Math.abs(v/.2-Math.round(v/.2));
    far.forEach(x=>{const p=locs[x.i],c=Math.round(p.lat/.2)+','+Math.round(p.lng/.2)+dayOf(x.t),l=gs[gs.length-1];if(l&&l.c===c)l.a.push(x);else gs.push({c,a:[x]});});
    const far1=x=>mid(locs[x.i].lat)+mid(locs[x.i].lng),even=(a,n)=>a.length<=n?a:a.filter((x,i)=>Math.floor(i*n/a.length)!==Math.floor((i-1)*n/a.length));
    let L=gs.map(g=>g.a.reduce((m,x)=>far1(x)<far1(m)?x:m)).filter(x=>x.ask&&x.t-Date.now()<864e6);   // ます目の真ん中にいちばん近い所（人や出発地が違っても、同じ所になりやすい）
    {const sn=even(L.filter(x=>x.ask>1),WX_MAX),n=Math.min(WX_COLD,WX_MAX-sn.length),ot=n>0?even(L.filter(x=>x.ask===1),n):[];L=L.filter(x=>sn.includes(x)||ot.includes(x));}
    wxMsg='';if(!L.length||Date.now()<wxOff||FREE)return [];
    L.forEach(x=>{x.k=wxKey(locs[x.i]);});
    const need=[...new Set(L.map(x=>x.k))].filter(k=>!(wxDay.has(k)&&Date.now()-wxDay.get(k).at<18e5));
    if(need.length)try{const j=await wxPost({points:need.map(ll)});j.items.forEach((v,i)=>{if(v)wxDay.set(need[i],{at:Date.now(),days:v.days});});}
      catch(e){if(/limit|total/.test(e.code))wxMsg='通る所ごとの予報は、いまは上限に達しています';wxOff=Date.now()+(/auth|configured/.test(e.code)?6e5:12e4);}
    return L.map(x=>{const c=wxDay.get(x.k),d=c&&c.days.find(q=>q.d===dayOf(x.t));return d?{t:x.t,k:x.k,name:x.name,ak:x.ak,p:locs[x.i],d}:null;}).filter(Boolean);
  }
  const cmS=(v,h)=>v==null||v<=0?'':h?(v<1?'0.1cm未満':(Math.round(v)/10)+'cm'):v<10?'1cm未満':Math.round(v/10)+'cm';   // ミリ → センチ（値は変えずに、単位だけ）
  // 日本の1日ごとの予報は、雪の日でも降雪量が0で返る（2026-12-26 に確認）。雪の天気で量が無いときは「なし」と書かず、欄ごと出さない
  const isSnow=d=>d.s>0||/SNOW/.test(d.k),spG=d=>isSnow(d)?'s':d.lo!=null&&d.lo<=0?'cold':'',spT=d=>(d.t||'予報なし')+(d.s>0?'　1日に'+cmS(d.s):''),deg=(a,b)=>a==null||b==null?'':(Math.round(a)+'〜'+Math.round(b)+'℃').replace(/-/g,'−');
  const near=(a,t)=>a.reduce((m,x)=>!m||Math.abs(x.t-t)<Math.abs(m.t-t)?x:m,null);
  // 1地点・1時刻：降雪量はその時刻を含む3時間、気温と積雪深はいちばん近い時刻の発表値
  async function readAt(o,p,clock){
    const wu=x=>JMA+'jmatile/data/wdist/'+o.wb+'/none/'+x.u+'/surf/',soon=clock-Date.now()<2592e5,su=x=>JMA+'jmatile/data/snow/'+o.sb+'/none/'+x.u+'/surf/';
    const s3=o.s3.find(x=>x.t>=clock&&x.t-clock<=108e5),tp=near(o.temp,clock),sd=near(o.sd,clock);
    const [a,b,c,d]=await Promise.all([s3?cls(wu(s3),'s3',p,S3):null,tp&&Math.abs(tp.t-clock)<=54e5?cls(wu(tp),'temp',p,TEMP):null,soon?cls(su(o.sd[0]),'snowd',p,SNOW):null,
      sd!==o.sd[0]&&Math.abs(sd.t-clock)<=18e5?cls(su(sd),'snowd',p,SNOW):null]);
    return {s3:a===null?null:a?a[3]:0,temp:b||null,now:c,dep:d,out:clock>o.end,wk:clock-Date.now()<5184e5};
  }
  // ---- 市町村（国土地理院の住所検索）と、警報・注意報／週間予報／早期注意情報 ----
  const muni=new Map();
  function muniOf(p){const k=p.lat.toFixed(2)+','+p.lng.toFixed(2);if(!muni.has(k))muni.set(k,fetch('https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat='+p.lat.toFixed(4)+'&lon='+p.lng.toFixed(4),{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}).then(j=>(j.results||{}).muniCd||'').catch(()=>{muni.delete(k);return '';}));return muni.get(k);}
  // 市区町村の番号 → 気象庁の市町村等の番号（政令市の区は市に、分かれている市町村は全部に）
  function codes(A,c){if(!c)return [];c=String(c).padStart(5,'0');if(A[c+'00'])return [c+'00'];const f=s=>Object.keys(A).filter(k=>k.startsWith(s)),a=f(c);return a.length?a:f(c.slice(0,4)+'0');}
  const live=k=>k.code&&!/解除|なし/.test(String(k.status||''));
  const dayOf=d=>d.getFullYear()+'-'+z2(d.getMonth()+1)+'-'+z2(d.getDate());
  async function extra(locs,clocks,o){
    const by={},soon=c=>c-Date.now()<864e5;let any=false,noW=false;   // noW：警報・注意報を調べられなかった
    if(clocks.some(soon))try{(await J('warning/data/r8/map.json',5)).forEach(r=>{if(r.infoType==='取消')return;(((r.warning||{}).class20Items)||[]).forEach(a=>(a.kinds||[]).forEach(k=>{if(WN[k.code]&&live(k)){any=true;(by[a.areaCode]=by[a.areaCode]||new Set()).add(k.code);}}));});}catch(e){noW=true;}
    const pick=locs.map((p,i)=>i).filter(i=>(i%3===0||i===locs.length-1)&&(clocks[i]>o.end||any&&soon(clocks[i])));   // 要る所だけ、およそ15kmごとに調べる
    if(!pick.length)return {warns:[],early:[],days:[],spots:[],noW};
    const area=await J('common/const/area.json',1440),A=area.class20s,cs=[];
    for(let i=0;i<pick.length;i+=6)(await Promise.all(pick.slice(i,i+6).map(n=>muniOf(locs[n])))).forEach(c=>cs.push(codes(A,c)));
    if(any&&cs.every((l,i)=>!l.length||!soon(clocks[pick[i]]))&&pick.some(n=>soon(clocks[n])))noW=true;
    const g={};cs.forEach((l,i)=>{if(soon(clocks[pick[i]]))l.forEach(c=>(by[c]||[]).forEach(k=>{const a=g[k]=g[k]||[];if(!a.includes(A[c].name))a.push(A[c].name);}));});
    const warns=Object.keys(g).map(k=>({lab:WN[k][0],lv:WN[k][1],names:g[k]})).sort((a,b)=>b.lv-a.lv||b.names.length-a.names.length);
    // 天気分布予報より先の日
    const far=[];cs.forEach((l,i)=>{const t=clocks[pick[i]];if(!(t>o.end)||!l.length)return;const c10=area.class15s[A[l[0]].parent].parent;far.push({t,c10,of:area.class10s[c10].parent,i:pick[i],name:A[l[0]].name,ask:/^(10|11|0|1|2|3)$/.test(t.getMonth())?1.5:0});});   // ask：Google に聞くか（0=聞かない 1=冷え込む 1.5=週間予報が無く分からない・11〜4月 2=雪）。週間予報があればそれで決める
    const early=[],days=[];let spots=[];
    if(far.length){
      const ofs=[...new Set(far.map(x=>x.of))],get=async u=>Object.fromEntries(await Promise.all(ofs.map(async f=>[f,await J(u(f),30).catch(()=>null)])));
      const [wk,pr,w5,wa]=await Promise.all([get(f=>'forecast/data/forecast/'+f+'.json'),get(f=>'probability/data/probability/r8/'+f+'.json'),J('forecast/const/week_area05.json',1440).catch(()=>({})),J('forecast/const/week_area.json',1440).catch(()=>({}))]);
      const pn=(f,n)=>{const p=area.offices[f].name;return !n||n===p?p:p+' '+n;};
      far.forEach(x=>{
        const d=dayOf(x.t),W=wk[x.of]&&wk[x.of][1];
        if(W){const ts=W.timeSeries,i=ts[0].timeDefines.findIndex(q=>q.slice(0,10)===d),cand=[].concat(w5[x.c10]||[],x.of);
          const ar=cand.map(c=>ts[0].areas.find(a=>a.area.code===c)).find(Boolean)||(ts[0].areas.length===1?ts[0].areas[0]:null);
          if(i>=0&&ar&&ar.weatherCodes[i]){const k=x.ak=d+ar.area.code,was=days.find(q=>q.k===k);if(was)x.ask=was.ask;else{
            const am=((wa[x.of]||[]).find(q=>q.week===ar.area.code)||{}).amedas,ta=ts[1]&&(ts[1].areas.find(a=>a.area.code===am)||(ts[1].areas.length===1?ts[1].areas[0]:null)),j=ts[1]?ts[1].timeDefines.findIndex(q=>q.slice(0,10)===d):-1;
            const w=TEL[ar.weatherCodes[i]]||'',lo=ta&&j>=0?ta.tempsMin[j]:'';x.ask=/雪/.test(w)?2:lo===''?x.ask:+lo<=3?1:0;
            days.push({k,d:x.t,n:pn(x.of,ar.area.name),w,lo,hi:ta&&j>=0?ta.tempsMax[j]:'',ask:x.ask});}}
        }
        (pr[x.of]||[]).forEach(q=>(q.timeSeries||[]).forEach(ts=>{const ar=ts.areas.find(a=>a.code===x.c10)||ts.areas.find(a=>a.code===x.of);if(!ar)return;
          const pp=((ar.properties||[]).find(y=>/^雪/.test(y.type))||{}).probabilities;if(!pp)return;
          (ts.timeDefineArray||ts.timeDefines.map(y=>({dateTime:y}))).forEach((y,i)=>{const h=+((/PT(\d+)H/.exec(y.duration)||[])[1]||24),a=new Date(y.dateTime);if(!(x.t>=a&&x.t-a<h*36e5)||!/高|中/.test(pp[i]||''))return;
            const n=pn(x.of,ts.areas.some(z=>z.code===x.c10)?area.class10s[x.c10].name:''),e=early.find(z=>z.n===n&&z.d===md(x.t));if(!e)early.push({n,d:md(x.t),v:pp[i]});else if(pp[i]==='高')e.v='高';});}));
      });
      spots=await spotsOf(far,locs).catch(()=>[]);
    }
    return {warns,early:early.filter(e=>!early.some(z=>z!==e&&z.d===e.d&&z.n.startsWith(e.n+' '))),days,spots,noW};
  }
  // ---- 区間：同じ段階が続く所をまとめる。15km未満の切れ端は、となりの同じ種類の区間に（0℃以下だけの切れ端は雪・積雪の区間にも）含める ----
  const kindOf=v=>v.s3>0?'s'+v.s3:((v.dep!=null?v.dep:v.now)||[])[3]>=5?'dep':v.temp&&v.temp[4]<=0?'cold':null;
  const grp=k=>k[0]==='s'?'s':k;
  function evaluate(){
    sections=[];if(!cache||!cache.val)return;const pt=cache.pt,I=cache.idx,fly=n=>!!(pt[I[n]]||{}).gap;   // fly：この地点の手前が飛行機。区間はそこで分ける
    cache.val.forEach((v,n)=>{const k=kindOf(v);if(!k)return;const i0=n&&!fly(n)?Math.round((I[n-1]+I[n])/2):I[n],i1=n<I.length-1&&!fly(n+1)?Math.round((I[n]+I[n+1])/2):I[n],l=sections[sections.length-1];
      if(l&&l.n1===n-1&&l.kind===k&&!fly(n)){l.n1=n;l.i1=i1;l.vs.push(v);}else sections.push({kind:k,g:grp(k),n0:n,n1:n,i0,i1,vs:[v]});});
    sections=sections.filter(s=>s.i1>s.i0);sections.forEach(s=>{s.parts=[{k:s.kind,i0:s.i0,i1:s.i1}];});
    const len=s=>pt[s.i1].d-pt[s.i0].d;
    for(let again=true;again;){again=false;for(let i=0;i<sections.length;i++){const s=sections[i];if(len(s)>=15)continue;
      const nb=[sections[i-1],sections[i+1]].filter(x=>x&&(x.g===s.g||s.g==='cold')&&(x.n1===s.n0-1&&!fly(s.n0)||x.n0===s.n1+1&&!fly(x.n0))).sort((a,b)=>len(b)-len(a))[0];if(!nb)continue;
      const a=nb.n0<s.n0?nb:s,b=a===nb?s:nb;sections.splice(sections.indexOf(a),2,{kind:nb.g===s.g&&s.kind>nb.kind?s.kind:nb.kind,g:nb.g,n0:a.n0,n1:b.n1,i0:a.i0,i1:b.i1,vs:a.vs.concat(b.vs),parts:a.parts.concat(b.parts)});again=true;break;}}
    for(let i=sections.length-1;i>0;i--){const a=sections[i-1],b=sections[i];if(a.n1!==b.n0-1||a.kind!==b.kind||fly(b.n0))continue;   // 切れ端を含めた後に、同じ種類が並んだらつなぐ
      sections.splice(i-1,2,{...a,n1:b.n1,i1:b.i1,vs:a.vs.concat(b.vs),parts:a.parts.concat(b.parts)});}
    const dep=getEffDep();
    // 区間の中で値が分かれるときは、いちばん大きい段階に「多い所で」を付ける
    const depth=a=>{a=a.filter(x=>x!=null);if(!a.length)return '';const h=a.filter(x=>x);if(!h.length)return 'なし';const m=h.reduce((q,x)=>x[3]>q[3]?x:q),mix=h.length<a.length||h.some(x=>x!==m);return (mix?'多い所で':'')+(m[4]>=300?'2m以上':m[3]?m[3]+'〜'+m[4]+'cm':m[4]+'cm未満');};
    sections.forEach(s=>{s.d0=pt[s.i0].d;s.d1=pt[s.i1].d;s.t0=pt[s.i0].t;s.t1=pt[s.i1].t;s.c0=clockAt(dep,s.t0);s.c1=clockAt(dep,s.t1);
      const T=s.vs.map(v=>v.temp).filter(Boolean),S=s.vs.map(v=>v.s3).filter(x=>x>0);
      s.temp=T.length?(Math.min(...T.map(x=>x[3]))+'〜'+Math.max(...T.map(x=>x[4]))+'℃').replace(/-/g,'−'):'';
      if(S.length){const b=Math.max(...S);s.snow=(S.length<s.vs.length||Math.min(...S)!==b?'多い所で':'')+S3[b-1][4];}
      s.now=depth(s.vs.map(v=>v.now));s.dep=depth(s.vs.map(v=>v.dep));});
  }
  const title=s=>s.g==='s'?'雪　3時間に'+s.snow:s.g==='dep'?(s.dep?'積雪深　'+s.dep:'今の積雪深　'+s.now):'気温0℃以下';
  function clear(){shapes.forEach(s=>{try{s.setMap(null);}catch(e){}});shapes=[];}
  function draw(){
    clear();if(!on||!cache||!cache.pt||typeof map==='undefined'||!map)return;const pt=cache.pt;
    sections.forEach(s=>{
      s.parts.forEach(q=>{const ps=[[]];pt.slice(q.i0,q.i1+1).forEach(p=>{if(p.gap&&ps[ps.length-1].length)ps.push([]);ps[ps.length-1].push({lat:p.lat,lng:p.lng});});   // 飛行機の区間は線をつながない
        ps.filter(a=>a.length>1).forEach(path=>shapes.push(new google.maps.Polyline({path,strokeColor:C[q.k],strokeOpacity:.55,strokeWeight:15,map,zIndex:2,clickable:false})));});
      const mid=pt[Math.round((s.i0+s.i1)/2)],m=new google.maps.Marker({position:{lat:mid.lat,lng:mid.lng},map,icon:icon(s.kind),title:title(s),zIndex:40});
      m.addListener('click',()=>{try{openInfo(m,popup(s));}catch(e){}});shapes.push(m);s._m=m;
    });
    cache.x.spots.forEach((s,i)=>{const g=spG(s.d),m=new google.maps.Marker({position:{lat:s.p.lat,lng:s.p.lng},map,icon:icon(g==='s'?'s2':g||'none'),title:s.name+'　'+spT(s.d),zIndex:g?39:38});
      m.addListener('click',()=>{try{openInfo(m,spotPop(s,i));}catch(e){}});shapes.push(m);s._m=m;});
  }
  const at=d=>d.getDate()+'日'+d.getHours()+'時',md=d=>(d.getMonth()+1)+'/'+d.getDate()+'('+'日月火水木金土'[d.getDay()]+')';
  const cell=(l,v)=>v?`<div><span>${l}</span><b>${/^多い所で/.test(v)?'<i>多い所</i>'+v.slice(4):v}</b></div>`:'';
  function popup(s){const o=cache.o;
    return `<div class="popup"><h3 class="rwx-c ${s.g}">${title(s)}</h3><div class="meta">通過予定 ${hm(s.c0)}〜${hm(s.c1)}・約${Math.max(1,Math.round(s.d1-s.d0))}km（出発から${Math.round(s.d0)}km）</div>`
      +`<div class="rwx-sd">${cell('気温',s.temp)}${cell('3時間の降雪量',s.snow)}${cell('今の積雪深',s.now)}${cell('通過時の積雪深',s.dep)}</div>`
      +`<div class="meta" style="margin-top:7px;font-size:10.5px;">気象庁の予報（約5km四方ごと）　降雪・気温 ${at(o.wAt)}発表／積雪 ${at(o.sAt)}発表</div></div>`;}
  // 通る所ごとの予報（その先の日）のふき出し。3日先までは、押すと1時間ごとも出す
  const WN_SRC='気象データ提供：<a href="https://jp.weathernews.com/" target="_blank" rel="noopener">株式会社ウェザーニューズ</a>（Google Maps）';
  function spotPop(s,i){const d=s.d;
    return `<div class="popup"><h3 class="rwx-c ${spG(d)}">${esc(spT(d))}</h3><div class="meta">${esc(s.name)}・${md(s.t)} ${hm(s.t)}ごろ通過</div>`
      +`<div class="rwx-sd">${cell('1日の降雪量',d.s>0?cmS(d.s):isSnow(d)||d.s==null?'':'なし')}${cell('最低〜最高気温',deg(d.lo,d.hi))}${cell('降水確率',d.p==null?'':d.p+'%')}</div>`
      +(s.t-Date.now()<72*36e5?`<div class="rwx-hr"><button type="button" onclick="roadWx.hourly(this,${i})">通る前後の1時間ごと</button></div>`:'')
      +`<div class="meta" style="margin-top:7px;font-size:10.5px;">この日1日の予報　${WN_SRC}</div></div>`;}
  async function hourly(btn,i){const s=cache&&cache.x.spots[i],w=btn.parentNode;if(!s)return;btn.disabled=true;btn.textContent='読み込み中…';
    try{let c=wxHour.get(s.k);const lim=+s.t+4*36e5;
      if(!c||Date.now()-c.at>15e5||c.h[c.h.length-1].at<Math.min(lim,c.at+70*36e5)){const j=await wxPost({hourly:ll(s.k),hours:Math.min(72,Math.max(24,Math.ceil((lim-Date.now())/864e5)*24))});c={at:Date.now(),h:j.hours};wxHour.set(s.k,c);}
      const a=c.h.filter(x=>x.at>s.t-3*36e5&&x.at<=+s.t+2*36e5);if(!a.length)throw new Error('範囲外');
      w.innerHTML=a.map(x=>`<div class="${x.at<=s.t&&s.t-x.at<36e5?'on':''}"><b>${new Date(x.at).getHours()}時</b><span class="${isSnow(x)?'rwx-c s':''}">${esc(x.t)}</span><span>${x.c==null?'':(Math.round(x.c)+'℃').replace('-','−')}</span><span>${cmS(x.s,1)}</span></div>`).join('');
      // 伸びた分を測り直してもらい、上のボタンに隠れるときは地図を下げる
      const p=w.closest('.popup');if(p&&p.isConnected){infoWindow.setContent(p);setTimeout(()=>{const c=p.closest('.gm-style-iw-c'),t=document.getElementById('tabs');if(!c||!t)return;const d=t.getBoundingClientRect().bottom+8-c.getBoundingClientRect().top;if(d>0)map.panBy(0,-d);},450);}
    }catch(e){btn.disabled=false;btn.textContent=/limit|total/.test(e.code||'')?'いまは上限に達しています':'取得できませんでした（もう一度）';}}
  function render(){
    const sec=document.getElementById('rwxSec'),box=document.getElementById('rwxBox');if(!sec||!box)return;
    const has=(typeof lastDistanceKm!=='undefined'&&lastDistanceKm!=null&&points.length>=2);sec.style.display=has?'block':'none';if(!has)return;
    const note=t=>'<div class="rwx-note">'+t+'</div>',warn=(lv,b,t)=>`<div class="rwx-warn l${lv}"><b>${b}</b><span>${t}</span></div>`,cut=(a,n)=>esc(a.slice(0,n).join('・'))+(a.length>n?' ほか'+(a.length-n):'');
    let h=`<div class="rwx-head"><span class="rs-label" style="margin:0;">雪と気温<em class="rwx-src">${on&&!status&&cache&&cache.x&&cache.x.spots.length?'気象庁・ウェザーニューズの予報':'気象庁の予報'}</em></span><label class="rwx-sw"><input type="checkbox" id="rwxOn" aria-label="雪と気温"${on?' checked':''}><span></span></label></div>`;
    if(on){
      if(status==='loading')h+=note('気象庁の予報を読み込み中…');
      else if(status==='error')h+=note('気象庁の予報を取得できませんでした（通信を確認してください）');
      else if(cache&&cache.val){
        const o=cache.o,x=cache.x,out=cache.val.some(v=>v.out),all=cache.val.every(v=>v.out),bad=cache.val.every(v=>!v.out&&v.s3==null&&!v.temp);
        h+=x.warns.map(w=>warn(w.lv,w.lab,'発表中　'+cut(w.names,4))).join('');
        if(x.noW)h+=note('警報・注意報を取得できませんでした');
        h+=sections.map((s,i)=>`<button type="button" class="rwx-item" data-i="${i}"><span class="rwx-ic" style="background:${C[s.kind]}"></span><span class="rwx-t">${hm(s.c0)}〜${hm(s.c1)}</span><span class="rwx-l"><b class="rwx-c ${s.g}">${title(s)}</b><small>${Math.round(s.d0)}〜${Math.round(s.d1)}km${s.temp?'・'+s.temp:''}${s.g!=='dep'&&(s.dep||s.now)&&(s.dep||s.now)!=='なし'?'・'+(s.dep?'':'今の')+'積雪深'+(s.dep||s.now):''}</small></span></button>`).join('');
        if(bad)h+=note('この範囲の予報を読み取れませんでした');
        else if(!sections.length&&!all)h+=note((out?at(new Date(o.end-1)).replace('23時','24時')+'までに通る区間に、':'ルート沿いに、')+'雪・0℃以下の予報はありません');
        if(out){
          h+=x.early.map(e=>warn(0,'大雪の可能性 '+e.v,e.d+'　'+esc(e.n))).join('');
          const rest=x.days.filter(d=>!x.spots.some(s=>s.ak===d.k));   // 通る所ごとの予報が取れた地方は、週間予報を省く
          let dy='';h+=x.spots.map((s,i)=>{const d=s.d,t=md(s.t),hd=t!==dy?`<div class="rwx-dh"><b>${t}</b>${dy?'':'<span>通る所ごと・その日1日の予報</span>'}</div>`:'';dy=t;
            return hd+`<button type="button" class="rwx-item" data-s="${i}"><span class="rwx-ic" style="background:${C[spG(d)==='s'?'s2':spG(d)||'none']}"></span><span class="rwx-t">${hm(s.t)}ごろ</span><span class="rwx-l"><b class="rwx-c ${spG(d)}">${esc(spT(d))}</b><small>${[esc(s.name),deg(d.lo,d.hi),d.p==null?'':'降水確率'+d.p+'%'].filter(Boolean).join('・')}</small></span></button>`;}).join('');
          if(x.spots.length)h+=note(WN_SRC);if(wxMsg)h+=note(wxMsg);
          if(rest.length)h+='<div class="rwx-days">'+rest.slice(0,10).map((d,i,l)=>`<div><b>${i&&md(l[i-1].d)===md(d.d)?'':md(d.d)}</b><span>${esc(d.n)}</span><span class="${/雪/.test(d.w)?'rwx-c s':''}">${esc(d.w)}</span><span>${d.lo!==''&&d.hi!==''?(d.lo+'〜'+d.hi+'℃').replace(/-/g,'−'):''}</span></div>`).join('')+'</div>';
          if(rest.length||!x.spots.length)h+=note(rest.length?'県・地方ごとの週間予報です（気温は代表の地点の最低〜最高）。時間ごとの予報は、前日の夕方までに出ます':cache.val.some(v=>v.out&&v.wk)?'週間予報を取得できませんでした':'1週間より先の予報は、まだ出ていません');
        }
        if(sections.length||x.early.length||x.warns.length||x.days.some(d=>/雪/.test(d.w))||x.spots.some(s=>isSnow(s.d)))h+='<div class="rwx-adv">冬用タイヤ・チェーンの準備を</div>';
        h+='<div class="rwx-links"><a href="https://tenki.jp/road/" target="_blank" rel="noopener">道路の予測（tenki.jp）</a><button type="button" id="rwxHw">通行止め・チェーン規制</button></div>';
        h+=note(`出典：<a href="https://www.jma.go.jp/bosai/wdist/" target="_blank" rel="noopener">気象庁ホームページ</a>（${at(o.wAt)}発表）より抜き出し`);
      }
    }
    box.innerHTML=h;
    const cb=document.getElementById('rwxOn');if(cb)cb.onchange=()=>setOn(cb.checked);
    const hw=document.getElementById('rwxHw');if(hw)hw.onclick=()=>{const b=document.getElementById('tmHighway');if(b)b.click();};
    box.querySelectorAll('.rwx-item').forEach(b=>b.onclick=()=>{if(b.dataset.s){const s=cache&&cache.x.spots[+b.dataset.s];if(s&&s._m){map.panTo(s._m.getPosition());if(map.getZoom()<9)map.setZoom(9);try{openInfo(s._m,spotPop(s,+b.dataset.s));}catch(e){}}return;}
      const s=sections[+b.dataset.i];if(!s||!cache)return;const pt=cache.pt,bd=new google.maps.LatLngBounds();for(let k=s.i0;k<=s.i1;k++)bd.extend(pt[k]);map.fitBounds(bd,(typeof routeFitPad==='function')?routeFitPad():60);
      if(s._m)try{openInfo(s._m,popup(s));}catch(e){}});
  }
  function after(){draw();render();const sg=sections.map(s=>s.kind+s.i0+'-'+s.i1).join('|')+status;if(sg!==lastSig){lastSig=sg;try{renderItinerary();}catch(e){}}}
  async function update(){
    const my=++gen;
    if(!on||typeof FEST!=='undefined'&&(FEST||RAIL)||typeof lastDistanceKm==='undefined'||lastDistanceKm==null||points.length<2){clear();sections=[];if(on)cache=null;render();return;}
    const pt=pathWithTime();if(!pt){clear();return;}
    if(busy){pending=true;return;}   // 取得中：終わってから今のルートでやり直す
    const rid=pt.length+':'+pt[0].lat.toFixed(4)+','+pt[0].lng.toFixed(4)+':'+pt[pt.length-1].lat.toFixed(4)+':'+Math.round(pt[pt.length-1].d*10);
    busy=true;if(!cache||cache.rid!==rid){clear();sections=[];cache=null;status='loading';render();}   // ルートが変わったときだけ、前の帯・印をすぐ消す
    try{
      const o=await load(),idx=samples(pt),dep=getEffDep(),L=idx.map(i=>pt[i]),K=L.map(p=>clockAt(dep,p.t));
      const [val,x]=await Promise.all([Promise.all(L.map((p,i)=>readAt(o,p,K[i]))),extra(L,K,o).catch(()=>({warns:[],early:[],days:[],spots:[],noW:K.some(c=>c-Date.now()<864e5)}))]);
      if(my===gen){cache={rid,pt,idx,val,o,x};status='';evaluate();}
    }catch(e){if(my===gen){status='error';sections=[];cache=null;}}
    busy=false;
    if(my!==gen||pending){pending=false;update();return;}   // 取得中にルートや時刻が変わった・消えた：古い結果は描かない
    after();
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(update,700);}
  function setOn(v){on=!!v;try{localStorage.setItem(KEY,on?'1':'0');}catch(e){}if(!on){clear();sections=[];}lastSig='';update();try{renderItinerary();}catch(e){}}
  // 行程の行に付ける印（走行秒 t がどの区間に入るか）。今の積雪だけの区間には付けない
  function tagAt(t){if(!on)return '';for(const s of sections)if((s.g!=='dep'||s.dep)&&t>=s.t0-1&&t<=s.t1+1)return `<span class="rwx-tag ${s.g}">${s.g==='s'?'雪':s.g==='dep'?'積雪':'0℃以下'}</span>`;return '';}
  window.roadWx={schedule,update,clear:()=>{gen++;clearTimeout(timer);clear();sections=[];cache=null;render();},hide:()=>{gen++;clear();schedule();},tagAt,setOn,hourly,limits:()=>fetch(ISO_API.replace('isochrones','weather')+'/limits').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}),get sections(){return sections;},get data(){return cache;}};
})();
