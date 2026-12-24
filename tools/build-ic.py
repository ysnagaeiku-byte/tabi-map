#!/usr/bin/env python3
# 高速道路のIC・出入口の名前と位置の表（interchanges.json）を作り直す。行程の「入口／出口」の名前に使う。
#   OpenStreetMap（Overpass API）の highway=motorway_junction（本線から出口へ分かれる点）を全国分集める。JCT・SA/PA だけの点と仮称は除く。
# 使い方：python3 tools/build-ic.py [取得済みの Overpass の JSON]   作り直したら index-google.html の interchanges.json?v= を上げる
import json, re, sys, unicodedata, urllib.parse, urllib.request
from pathlib import Path

Q = '[out:json][timeout:110][maxsize:200000000];area["ISO3166-1"="JP"][admin_level=2]->.j;(node["highway"="motorway_junction"](area.j););out body;'
if len(sys.argv) > 1:
    d = json.load(open(sys.argv[1], encoding='utf-8'))
else:
    r = urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': Q}).encode(), headers={'User-Agent': 'tabi-map-ic/1.0'})
    d = json.load(urllib.request.urlopen(r, timeout=150))

def norm(t):
    t = unicodedata.normalize('NFKC', t).strip()
    if '仮称' in t or '予定' in t: return ''
    t = re.sub(r'\s*\((上り|下り|内回り|外回り|東行き|西行き|南行き|北行き)線?\)', '', t).strip()
    t = re.sub(r'\s*\((第\d+出口)\)', r'\1', t)
    t = re.sub(r'インターチェンジ|インター(?!チェンジ)|I\.C\.?', 'IC', t); t = re.sub(r'ジャンクション', 'JCT', t)
    p = [x.strip() for x in re.split(r'[/・、;](?=[^/・、;]*(?:IC|JCT|SA|PA))', t)]
    if len(p) > 1:
        ic = [x for x in p if re.search(r'IC$', x)]
        if not ic: return ''
        t = ic[0]
        if t in ('IC', 'スマートIC'): t = re.sub(r'(JCT|SA|PA)$', '', p[0]) + t
    t = t.split(';')[0].strip()
    if '/' in t: t = [x for x in t.split('/') if not x.endswith('JCT')][-1]
    t = re.sub(r'(スマートIC).*$', r'\1', t)
    t = re.sub(r'\s*\([^)]*\)$', '', t)
    t = re.sub(r'(.)(出入口|(?<!\d)出口|入口|オフランプ|オンランプ)$', r'\1', t)
    if re.search(r'(JCT|SA|PA|TB|料金所|分岐|交差点|除雪基地)$|オアシス', t): return ''
    t = t.replace(' ', '')
    return t if 1 < len(t) <= 16 else ''

G = {}
for e in d['elements']:
    n = norm(e.get('tags', {}).get('name', ''))
    if n:
        a, o = round(e['lat'] * 1e4), round(e['lon'] * 1e4); L = G.setdefault(n, set())
        if not any(abs(a - x) < 7 and abs(o - y) < 8 for x, y in L): L.add((a, o))   # 80mほどしか離れていない点は1つに
out = {'src': 'IC・出入口の位置: © OpenStreetMap contributors', 'n': [[k] + [x for p in sorted(v) for x in p] for k, v in sorted(G.items())]}
P = Path(__file__).resolve().parent.parent / 'interchanges.json'
P.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(G), '種類', sum(len(v) for v in G.values()), '点', P.stat().st_size, 'バイト')
