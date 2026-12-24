/* ===== 走行注意（凍結・積雪の目安）：ドライブ版のルート・費用タブ =====
   ルートの線に沿っておよそ10kmごとに地点を取り、その地点を通る予定の時刻の天気予報（Open-Meteo 経由：気象庁の気温・降水・湿度・日射、欧州中期予報センター＝ECMWFの積雪の深さ）から
   「降雪・積雪」「路面凍結に注意」「凍結の恐れ」を判定して、地図の線の上（区間を太い帯で縁取り＋印）と行程・一覧に出す。
   積雪の深さは、予報の値をそのまま使わずに見積もる：今の積雪から始めて、1時間ごとに気象庁の気温・降水から
   雪として降る分（湿度も見て雨・みぞれ・雪を分ける）を足し、気温・雨・日射でとける分と、新しい雪が沈む分を引く。
   今の積雪（出発点）は ①近くのアメダスの観測（10km以内・標高差150m以内、距離で重み付け）→ ②気象庁の解析積雪深（約5km四方・凡例の段階）
   の段階に ECMWF の値が入っていればそれ、外れていれば段階の中ほど → ③ECMWF の値、の順で決める。
   （ECMWFの積雪の予報は格子が粗く、一度積もると何日も残りやすいため。気象庁の予報が無い先の日はECMWFの気温・降水で代用）
   判定は気温と降水からの目安で、実際の路面の状態（橋の上・トンネル出口・日陰など）までは分からない。画面にもそう書く。
   予報はルートが変わったとき・1時間たったときだけ取り直す。出発時刻や滞在を変えたときは、取ってある予報で判定し直すだけ。 */
(function(){
  'use strict';
  const KEY='tabi_roadwx', STEP_KM=10, MAX_PTS=90, TTL=60*60*1000;
  let on=(function(){try{return localStorage.getItem(KEY)!=='0';}catch(e){return true;}})();
  let shapes=[], cache=null, busy=false, timer=null, lastSig='', sections=[], status='', gen=0, pending=false;   // gen：古い取得結果を捨てる番号   // status: ''|'loading'|'error'|'range'

  const C={snow:{c:'#9b87f5',fg:'#5b45b5',lab:'降雪・積雪'},ice:{c:'#3fc1e0',fg:'#167a93',lab:'路面凍結に注意'},cold:{c:'#7fb2e6',fg:'#2f5f93',lab:'凍結の恐れ'}};
  const ICON={snow:'<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
              ice:'<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1"/>',
              cold:'<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1"/>'};
  function icon(kind){const k=C[kind];
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="0 0 26 26"><circle cx="13" cy="13" r="11.5" fill="${k.c}" stroke="#fff" stroke-width="2"/><g transform="translate(3.4 3.4) scale(.8)" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${ICON[kind]}</g></svg>`;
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
    if(j<TL.length*0.6||!total){const D=cum[cum.length-1]||1;return P.map((p,i)=>({lat:p.lat,lng:p.lng,d:cum[i],t:total*cum[i]/D}));}   // 合わせられないときは距離に比例
    if(tt[P.length-1]==null)tt[P.length-1]=TL[TL.length-1].t;
    let a=0;for(let i=1;i<P.length;i++){if(tt[i]==null)continue;for(let k=a+1;k<i;k++){const f=(cum[i]-cum[a])>0?(cum[k]-cum[a])/(cum[i]-cum[a]):0;tt[k]=tt[a]+(tt[i]-tt[a])*f;}a=i;}
    return P.map((p,i)=>({lat:p.lat,lng:p.lng,d:cum[i],t:tt[i],gap:p.gap}));   // gap：飛行機の便の後の、走り始めの頂点（手前とは線をつながない）
  }
  function samples(pt){
    const D=pt[pt.length-1].d,step=Math.max(STEP_KM,D/MAX_PTS),out=[];let next=0;
    for(let i=0;i<pt.length;i++){if(pt[i].d>=next){out.push(i);next=pt[i].d+step;}}
    if(out[out.length-1]!==pt.length-1)out.push(pt.length-1);
    return out;
  }
  const M1='jma_seamless',M2='ecmwf_ifs025';   // 気象庁（主）・ECMWF（今の積雪と、気象庁の予報が無い先の日）
  const keyOf=d=>d.getFullYear()+'-'+z2(d.getMonth()+1)+'-'+z2(d.getDate())+'T'+z2(d.getHours())+':00';
  async function fetchWx(locs,days){
    const la=locs.map(p=>p.lat.toFixed(3)).join(','),ln=locs.map(p=>p.lng.toFixed(3)).join(',');
    const u='https://api.open-meteo.com/v1/forecast?latitude='+la+'&longitude='+ln+'&hourly=temperature_2m,precipitation,relative_humidity_2m,shortwave_radiation,snow_depth&models='+M1+','+M2+'&timezone=Asia%2FTokyo&past_days=1&forecast_days='+days;
    const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);
    const j=await r.json();return Array.isArray(j)?j:[j];
  }
  // ---- 今の積雪（出発点）：アメダスの観測・気象庁の解析積雪深（出典: 気象庁） ----
  const JMA='https://www.jma.go.jp/bosai/',TZ=8;
  const SNOW_RGB=[[160,210,255,0,5,'5cm未満'],[33,140,255,5,20,'5〜20cm'],[0,65,255,20,50,'20〜50cm'],[250,245,0,50,100,'50〜100cm'],[255,153,0,100,150,'100〜150cm'],[255,40,0,150,200,'150〜200cm'],[180,0,104,200,300,'200cm以上']];
  let amtab=null,obs=null;
  async function snowObs(){
    if(obs&&Date.now()-obs.at<30*60*1000)return obs;
    const tt=await (await fetch(JMA+'jmatile/data/snow/targetTimes.json',{cache:'no-store'})).json();
    const cur=tt.find(x=>x.basetime===x.validtime&&(x.elements||[]).includes('snowd'));if(!cur)throw new Error('no snowd');
    const o={at:Date.now(),base:JMA+'jmatile/data/snow/'+cur.basetime+'/none/'+cur.validtime+'/surf/',st:[],tiles:new Map(),px:new Map()};
    try{
      if(!amtab)amtab=await (await fetch(JMA+'amedas/const/amedastable.json')).json();
      if((cur.elements||[]).includes('amds_snowd')){
        const g=await (await fetch(o.base+'amds_snowd/data.geojson',{cache:'no-store'})).json();
        (g.features||[]).forEach(f=>{const q=f.properties||{},c=f.geometry&&f.geometry.coordinates,a=amtab[q.code],v=+q.snowd;
          if(!c||!a||q.snowd===''||q.snowd==null||!(v>=0)||v>=32767)return;
          o.st.push({lat:+c[1],lng:+c[0],alt:+a.alt,v,name:q.nameJP||a.kjName||'',t:q.obstimeJST||''});});
      }
    }catch(e){}
    obs=o;return o;
  }
  function tileOf(lat,lng){const n=1<<TZ,x=(lng+180)/360*n,sn=Math.sin(lat*Math.PI/180),y=(0.5-Math.log((1+sn)/(1-sn))/(4*Math.PI))*n;
    return {k:Math.floor(x)+'/'+Math.floor(y),px:Math.min(255,Math.floor((x%1)*256)),py:Math.min(255,Math.floor((y%1)*256))};}
  function loadTile(o,k){
    if(!o.tiles.has(k))o.tiles.set(k,new Promise(res=>{const im=new Image();im.crossOrigin='anonymous';
      im.onload=()=>{try{const cv=document.createElement('canvas');cv.width=cv.height=256;const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(im,0,0);res(cx.getImageData(0,0,256,256).data);}catch(e){res(null);}};
      im.onerror=()=>res(null);im.src=o.base+'snowd/'+TZ+'/'+k+'.png';}));
    return o.tiles.get(k);
  }
  // 解析積雪深の段階：null＝不明、{lo:0,hi:0}＝積雪なし
  function binAt(o,p){const t=tileOf(p.lat,p.lng),px=o.px.get(t.k);if(!px)return null;
    const i=(t.py*256+t.px)*4;if(px[i+3]<128)return {lo:0,hi:0,lab:'積雪なし'};
    let best=null,bd=1e9;for(const c of SNOW_RGB){const e=Math.abs(px[i]-c[0])+Math.abs(px[i+1]-c[1])+Math.abs(px[i+2]-c[2]);if(e<bd){bd=e;best=c;}}
    return bd<60?{lo:best[3],hi:best[4],lab:best[5]}:null;}
  async function initDepths(locs,wx){
    let o=null;try{o=await snowObs();}catch(e){}
    if(o){const ks=[...new Set(locs.map(p=>tileOf(p.lat,p.lng).k))];
      await Promise.all(ks.map(async k=>{const px=await loadTile(o,k);if(px)o.px.set(k,px);}));}
    wx.forEach((h,n)=>{
      const p=locs[n],H=h.hourly||{},tm=H.time||[],D2=H['snow_depth_'+M2]||[];
      let st=tm.indexOf(keyOf(new Date()));if(st<0)st=0;
      const ecm=(+D2[st]||0)*100,elev=(h.elevation!=null&&isFinite(h.elevation))?+h.elevation:null;
      let v=ecm,src='ECMWF の予報値';
      if(o){
        let sw=0,sv=0,best=null;
        for(const s of o.st){const d=km(p,s);if(d>10||(elev!=null&&Math.abs(s.alt-elev)>150))continue;const w=1/Math.max(1,d)**2;sw+=w;sv+=w*s.v;if(!best||d<best.d)best={d,s};}
        const b=binAt(o,p);
        if(sw){v=sv/sw;src='アメダス「'+best.s.name+'」の観測（約'+Math.max(1,Math.round(best.d))+'km・'+best.s.v+'cm'+(best.s.t?'・'+best.s.t.slice(-5):'')+'）';}
        else if(b){v=b.hi===0?0:(ecm>=b.lo&&ecm<b.hi?ecm:(b.lo+b.hi)/2);src='気象庁の解析積雪深（'+b.lab+'）';}
      }
      h._sd0=v;h._src=src;prep(h);
    });
  }
  // 湿球温度（気温℃・湿度%から。Stull の近似式）：空気が乾いていると、気温が少し高くても雪になる
  function wetBulb(T,rh){rh=Math.max(1,Math.min(100,rh));const A=Math.atan;return T*A(0.151977*Math.sqrt(rh+8.313659))+A(T+rh)-A(rh-1.676331)+0.00391838*Math.pow(rh,1.5)*A(0.023101*rh)-4.686035;}
  // 1地点の毎時の気温・降水・降雪（見積もり）・積雪（見積もり）をそろえる
  function prep(h){
    const H=h.hourly||{},tm=H.time||[],n=tm.length,g=(k,m)=>H[k+'_'+m]||[];
    const T1=g('temperature_2m',M1),T2=g('temperature_2m',M2),P1=g('precipitation',M1),P2=g('precipitation',M2),
          R1=g('relative_humidity_2m',M1),R2=g('relative_humidity_2m',M2),S1=g('shortwave_radiation',M1),S2=g('shortwave_radiation',M2),D2=g('snow_depth',M2);
    const T=new Array(n).fill(null),P=new Array(n).fill(0),SF=new Array(n).fill(0),SD=new Array(n).fill(0);
    let st=tm.indexOf(keyOf(new Date()));if(st<0)st=0;
    let d=null,fresh=0;
    for(let i=0;i<n;i++){
      const j=T1[i]!=null,t=j?T1[i]:T2[i];T[i]=(t==null?null:+t);
      P[i]=Math.max(0,+(j?P1[i]:P2[i])||0);
      if(i<st||T[i]==null){SD[i]=(+D2[i]||0)*100;continue;}
      if(d==null)d=h._sd0!=null?h._sd0:(+D2[i]||0)*100;   // 出発点：今の積雪
      const rh=j?R1[i]:R2[i],rad=Math.max(0,+(j?S1[i]:S2[i])||0),w=wetBulb(T[i],rh==null?90:+rh);
      const fr=w<=0?1:w>=1.5?0:1-w/1.5;                       // 雪の割合（湿球0℃以下＝雪、1.5℃以上＝雨、間＝みぞれ）
      const s=P[i]*fr*(T[i]>=0?0.7:Math.min(1.2,0.7-T[i]*0.1)); // 降水1mm → 湿った雪0.7cm〜乾いた雪1.2cm
      SF[i]=s;d+=s;fresh+=s;
      if(d>0){
        const melt=Math.max(0,T[i])*0.1+P[i]*(1-fr)*0.15+rad*0.0008*(T[i]>0?1:T[i]>-3?0.3:0),sink=fresh*0.015;
        fresh=Math.max(0,fresh-sink*2-melt);d=Math.max(0,d-melt-sink);if(d<0.2){d=0;fresh=0;}
      }
      SD[i]=d;
    }
    h._T=T;h._P=P;h._SF=SF;h._SD=SD;
  }
  // 1地点・1時刻の判定（気温℃・6時間の降水mm・3時間の降雪cm・積雪cm）
  function judge(h,clock){
    const H=h.hourly;if(!H||!H.time)return null;if(!h._SD)prep(h);
    const i=H.time.indexOf(keyOf(clock));if(i<0)return null;
    const sum=(arr,a,b)=>{let s=0;for(let k=Math.max(0,a);k<=b&&k<arr.length;k++)s+=(+arr[k]||0);return s;};
    const T=h._T[i],P6=sum(h._P,i-5,i),S3=sum(h._SF,i-2,i+1),SD=Math.round(h._SD[i]||0);
    if(T==null)return null;
    const hr=clock.getHours(),night=(hr<8||hr>=19);
    const v={T,P6,S3,SD,now:Math.round(h._sd0||0),kind:null,why:[]};   // now＝現在の積雪深、SD＝通過時の予想
    if(S3>=0.5){v.kind='snow';v.why.push('雪が降る予報（3時間で約'+S3.toFixed(1)+'cm）');}
    if(SD>=3)v.kind='snow';   // 深さは吹き出しの「通過時の予想積雪深」に出す
    if(T<=1&&(P6>=0.3||SD>0)){if(!v.kind)v.kind='ice';v.why.push('気温'+T.toFixed(1)+'℃で、'+(SD>0?'雪が残る':'直前に雨や雪'));}
    else if(T<=-2||(T<=0&&night)||(T<=3&&night&&P6>=0.3)){if(!v.kind)v.kind='cold';v.why.push('気温'+T.toFixed(1)+'℃'+(night?'（夜間・早朝）':''));}
    return v;
  }
  function clear(){shapes.forEach(s=>{try{s.setMap(null);}catch(e){}});shapes=[];}
  function draw(pt){
    clear();if(!on||typeof map==='undefined'||!map)return;
    sections.forEach(s=>{
      const ps=[[]];pt.slice(s.i0,s.i1+1).forEach(p=>{if(p.gap&&ps[ps.length-1].length)ps.push([]);ps[ps.length-1].push({lat:p.lat,lng:p.lng});});const ok=ps.filter(a=>a.length>1);if(!ok.length)return;
      ok.forEach(path=>shapes.push(new google.maps.Polyline({path,strokeColor:C[s.kind].c,strokeOpacity:.42,strokeWeight:15,map,zIndex:2,clickable:false})));
      const mid=pt[Math.round((s.i0+s.i1)/2)];
      const m=new google.maps.Marker({position:{lat:mid.lat,lng:mid.lng},map,icon:icon(s.kind),title:C[s.kind].lab+'（目安）',zIndex:40});
      m.addListener('click',()=>{try{openInfo(m,popup(s));}catch(e){}});shapes.push(m);s._m=m;
    });
  }
  // 気温の幅。同じ値になるときは1つだけ書く
  function degs(s,n){const a=s.tMin.toFixed(n).replace(/^-(0(?:\.0+)?)$/,'$1'),b=s.tMax.toFixed(n).replace(/^-(0(?:\.0+)?)$/,'$1');return (a===b?a:a+'〜'+b)+'℃';}
  function popup(s){
    const k=C[s.kind];
    return `<div class="popup"><h3 style="color:${k.fg}">${k.lab}（目安）</h3><div class="meta">通過予定 ${hm(s.c0)}〜${hm(s.c1)}・約${Math.max(1,Math.round(s.d1-s.d0))}km（出発から${Math.round(s.d0)}km）</div>`
      +`<div class="meta" style="margin-top:4px;">気温 ${degs(s,1)}`+(s.sf>0.4?`・降雪 約${s.sf.toFixed(1)}cm/3時間`:'')+(s.p6>=0.3?`・降水 ${s.p6.toFixed(1)}mm/6時間`:'')+`</div>`
      +(s.now>0||s.sd>0?`<div class="rwx-sd"><div><span>現在の積雪深</span><b>${s.now>0?'約'+s.now+'cm':'なし'}</b></div><div><span>通過時の予想積雪深</span><b>${s.sd>0?'約'+s.sd+'cm':'なし'}</b></div></div>`:'')
      +(s.why?`<div class="meta" style="margin-top:4px;">${esc(s.why)}</div>`:'')
      +`<div class="meta" style="margin-top:6px;font-size:10.5px;">予報: Open-Meteo.com（CC BY 4.0）・積雪の観測: 気象庁</div></div>`;
  }
  function evaluate(){
    const pt=cache&&cache.pt;sections=[];if(!pt)return;
    const dep=getEffDep(),res=cache.idx.map((pi,n)=>{const p=pt[pi],c=clockAt(dep,p.t),h=cache.wx[n];return {pi,c,v:h?judge(h,c):null};});
    if(res.some(r=>!r.v)&&res.every(r=>!r.v)){status='range';return;}
    status='';
    for(let n=0;n<res.length;n++){
      const r=res[n];if(!r.v||!r.v.kind)continue;
      const prev=n>0?res[n-1].pi:r.pi,next=n<res.length-1?res[n+1].pi:r.pi;
      const i0=Math.round((prev+r.pi)/2),i1=Math.round((r.pi+next)/2);
      const last=sections[sections.length-1];
      const rank={snow:3,ice:2,cold:1};
      if(last&&last.n1===n-1&&(last.kind===r.v.kind||Math.abs(rank[last.kind]-rank[r.v.kind])===1&&last.kind!=='snow'&&r.v.kind!=='snow')){
        if(rank[r.v.kind]>rank[last.kind]){last.kind=r.v.kind;last.why=r.v.why.join('・');}
        last.i1=i1;last.n1=n;last.d1=pt[i1].d;last.t1=pt[i1].t;last.c1=clockAt(dep,pt[i1].t);
        last.tMin=Math.min(last.tMin,r.v.T);last.tMax=Math.max(last.tMax,r.v.T);if(r.v.SD>last.sd||(r.v.SD===last.sd&&r.v.now>last.now)){last.sd=r.v.SD;last.now=r.v.now;}   /* 2つの深さは同じ地点（通過時にいちばん深い所）のもの */last.sf=Math.max(last.sf,r.v.S3);last.p6=Math.max(last.p6,r.v.P6);
      }else sections.push({kind:r.v.kind,why:r.v.why.join('・'),i0,i1,n0:n,n1:n,d0:pt[i0].d,d1:pt[i1].d,t0:pt[i0].t,t1:pt[i1].t,c0:clockAt(dep,pt[i0].t),c1:clockAt(dep,pt[i1].t),tMin:r.v.T,tMax:r.v.T,sd:r.v.SD,now:r.v.now,sf:r.v.S3,p6:r.v.P6});
    }
  }
  function render(){
    const sec=document.getElementById('rwxSec'),box=document.getElementById('rwxBox');if(!sec||!box)return;
    const has=(typeof lastDistanceKm!=='undefined'&&lastDistanceKm!=null&&points.length>=2);
    sec.style.display=has?'block':'none';if(!has)return;
    let h=`<div class="rwx-head"><span class="rs-label" style="margin:0;">走行注意（凍結・積雪の目安）</span><label class="rwx-sw"><input type="checkbox" id="rwxOn"${on?' checked':''}><span></span></label></div>`;
    if(on){
      if(status==='loading')h+='<div class="rwx-note">ルート沿いの天気予報を取得中…</div>';
      else if(status==='error')h+='<div class="rwx-note">天気予報を取得できませんでした（通信を確認してください）</div>';
      else if(status==='range')h+='<div class="rwx-note">判定は出発の約2週間前から</div>';
      else if(!sections.length)h+='<div class="rwx-note">ルート沿いに凍結・積雪の心配がある区間は見当たりません（予報からの目安）</div>';
      else{
        h+=sections.map((s,i)=>`<button type="button" class="rwx-item" data-i="${i}"><span class="rwx-ic ${s.kind}"></span><span class="rwx-t">${hm(s.c0)}〜${hm(s.c1)}</span><span class="rwx-l"><b style="color:${C[s.kind].fg}">${C[s.kind].lab}</b><small>${Math.round(s.d0)}〜${Math.round(s.d1)}km・${degs(s,0)}${s.sd>0?'・予想積雪深'+s.sd+'cm':''}</small></span></button>`).join('');
        h+='<div class="rwx-note">気温と降水の予報からの目安　予報: Open-Meteo.com</div>';
      }
    }
    box.innerHTML=h;
    const cb=document.getElementById('rwxOn');if(cb)cb.onchange=()=>setOn(cb.checked);
    box.querySelectorAll('.rwx-item').forEach(b=>b.onclick=()=>{const s=sections[+b.dataset.i];if(!s||!cache)return;const pt=cache.pt,bd=new google.maps.LatLngBounds();for(let k=s.i0;k<=s.i1;k++)bd.extend(pt[k]);map.fitBounds(bd,(typeof routeFitPad==='function')?routeFitPad():60);
      if(s._m)try{openInfo(s._m,popup(s));}catch(e){}});
  }
  function sigOf(){return sections.map(s=>s.kind+s.i0+'-'+s.i1).join('|')+status;}
  function after(){
    draw(cache&&cache.pt);render();
    const sg=sigOf();if(sg!==lastSig){lastSig=sg;try{renderItinerary();}catch(e){}}
  }
  async function update(){
    const my=++gen;
    if(!on||typeof FEST!=='undefined'&&(FEST||RAIL)){clear();sections=[];render();return;}
    if(typeof lastDistanceKm==='undefined'||lastDistanceKm==null||points.length<2){clear();sections=[];cache=null;render();return;}
    const pt=pathWithTime();if(!pt){clear();return;}
    const rid=pt.length+':'+pt[0].lat.toFixed(4)+','+pt[0].lng.toFixed(4)+':'+pt[pt.length-1].lat.toFixed(4)+':'+Math.round(pt[pt.length-1].d*10);
    const dep=getEffDep(),endC=clockAt(dep,pt[pt.length-1].t),now=Date.now();
    const days=Math.ceil((endC.getTime()-now)/86400000)+2;
    if(days>16){cache={rid,pt,idx:[],wx:[],at:now,days};sections=[];status='range';after();return;}
    const fresh=cache&&cache.rid===rid&&now-cache.at<TTL&&cache.days>=days;
    if(fresh){evaluate();after();return;}
    if(busy){pending=true;return;}   // 取得中：終わってから今のルートでやり直す
    busy=true;clear();sections=[];status='loading';render();   // 前のルートの帯・印はすぐ消す
    try{
      const idx=samples(pt),wx=[];
      for(let a=0;a<idx.length;a+=45){wx.push(...await fetchWx(idx.slice(a,a+45).map(i=>pt[i]),Math.max(2,Math.min(16,days))));}
      await initDepths(idx.map(i=>pt[i]),wx);
      if(my===gen){cache={rid,pt,idx,wx,at:Date.now(),days:Math.max(2,Math.min(16,days))};status='';evaluate();}
    }catch(e){if(my===gen){status='error';sections=[];}}
    busy=false;
    if(my!==gen||pending){pending=false;update();return;}   // 取得中にルートが変わった・消えた：古い結果は描かない
    after();
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(update,700);}
  function setOn(v){on=!!v;try{localStorage.setItem(KEY,on?'1':'0');}catch(e){}if(!on){clear();sections=[];}lastSig='';update();}
  // 行程の行に付ける印（走行秒 t がどの注意区間に入るか）
  function tagAt(t){if(!on)return '';for(const s of sections){if(t>=s.t0-1&&t<=s.t1+1)return `<span class="rwx-tag ${s.kind}">${s.kind==='snow'?'雪':s.kind==='ice'?'凍結注意':'凍結の恐れ'}</span>`;}return '';}
  window.roadWx={schedule,update,clear:()=>{gen++;clearTimeout(timer);clear();sections=[];cache=null;render();},hide:()=>{gen++;clear();schedule();},tagAt,setOn,get sections(){return sections;}};
})();
