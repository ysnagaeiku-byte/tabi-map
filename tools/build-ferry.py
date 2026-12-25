# 航路の線（ferry-lines.json）を作る。OpenStreetMap の航路（route=ferry）を約25mの幅で間引く
# 使い方：下の問い合わせを Overpass API で1回だけ実行して保存し、python3 -I tools/build-ferry.py 保存したファイル ferry-lines.json
#   [out:json][timeout:50];area["ISO3166-1"="JP"]["admin_level"="2"]->.jp;way["route"="ferry"](area.jp);out tags geom;
# 廃止・関係者専用の航路は除く。データは © OpenStreetMap contributors（ODbL）
import json,sys,math
d=json.load(open(sys.argv[1]));W=[e for e in d['elements'] if e['type']=='way' and len(e.get('geometry') or [])>1]
for w in W:
    t=w['tags'];n=t.get('note','')+t.get('description','')+t.get('name','')
    if any(x in n for x in ('廃','休','運休','停')) or t.get('access') in('no','private') or 'disused' in t:print('要確認',t.get('name'),'|',t.get('note'),'|',t.get('description'),'|',t.get('access'),t.get('disused'))
W=[w for w in W if w['tags'].get('access')!='private' and w['tags'].get('disused')!='yes' and '廃止' not in w['tags'].get('name','')]
def thin(p,tol):
    k=math.cos(math.radians(p[0][0]))*111320;q=[(b*k,a*110574) for a,b in p];keep={0,len(p)-1};st=[(0,len(p)-1)]
    while st:
        a,b=st.pop();dx,dy=q[b][0]-q[a][0],q[b][1]-q[a][1];L=dx*dx+dy*dy;m=tol*tol;mi=-1
        for i in range(a+1,b):
            x,y=q[i][0]-q[a][0],q[i][1]-q[a][1];t=max(0,min(1,(x*dx+y*dy)/L)) if L else 0;e=(x-t*dx)**2+(y-t*dy)**2
            if e>m:m=e;mi=i
        if mi>0:keep.add(mi);st+=[(a,mi),(mi,b)]
    return [p[i] for i in sorted(keep)]
for tol in (25,):
    out=[];seen=set()
    for w in W:
        g=thin([(p['lat'],p['lon']) for p in w['geometry']],tol);f=[]
        for a,b in g:f+=[round(a,4),round(b,4)]
        k=tuple(f)
        if k in seen:continue
        seen.add(k);out.append(f)
    s=json.dumps({'src':'© OpenStreetMap contributors (ODbL)','at':d['osm3s']['timestamp_osm_base'][:10],'l':out},ensure_ascii=False,separators=(',',':'));print(tol,len(out),sum(len(f)//2 for f in out),len(s)//1024,'KB')
    if tol==25:open(sys.argv[2],'w',encoding='utf-8').write(s)
