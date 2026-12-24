#!/usr/bin/env python3
"""道路の検索と強調表示に使うデータ（roads/）を作る。

材料：OpenStreetMap（ODbL）を Overpass API で取り寄せた JSON（引数のフォルダーに置く）
  motorway.json   高速道路の線（way highway=motorway、out tags geom）
  nat-*.json      国道のリレーション（network=JP:national、out geom）
  scenic.json     スカイラインなどの観光道路の線（out tags geom）
  streets.json    街道・通りの線（trunk/primary/secondary、out tags geom）
  rel-other.json / rel-center.json / pref/q*.json  県道・市道などのリレーション（network=JP:national 以外。名前／中心／線）
出力：roads/index.json（名前の一覧）、roads/gNN.json（線）
使い方：python3 -I tools/build-roads.py 材料のフォルダー 出力先
"""
import sys, json, glob, math, re, os, unicodedata, collections
SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
TOL = 12.0      # 間引きで許すずれ（m）
load = lambda f: json.load(open(SRC + f, encoding='utf-8'))['elements'] if os.path.exists(SRC + f) else []
nf = lambda s: re.sub(r'\s+', '', unicodedata.normalize('NFKC', str(s or '')))

def key(p): return (round(p[0], 6), round(p[1], 6))
def chain(ways):
    """端がつながる線をまとめて長い線にする。ways: [(点の並び, 一方通行か)]"""
    st = collections.defaultdict(list)
    for i, (g, o) in enumerate(ways):
        st[key(g[0])].append((i, 0)); st[key(g[-1])].append((i, 1))
    used = [False] * len(ways); out = []
    ang = lambda a, b, c: abs((math.atan2(c[0] - b[0], c[1] - b[1]) - math.atan2(b[0] - a[0], b[1] - a[1]) + math.pi) % (2 * math.pi) - math.pi)
    def grow(path):
        while True:
            best = None
            for i, end in st[key(path[-1])]:
                if used[i]: continue
                g = ways[i][0]; g = g if end == 0 else g[::-1]
                t = ang(path[-2], path[-1], g[1]) + (0.6 if end == 1 and ways[i][1] else 0)
                if t < 1.9 and (best is None or t < best[0]): best = (t, i, g)
            if not best: return path
            used[best[1]] = True; path = path + best[2][1:]
    deg = lambda i: min(len(st[key(ways[i][0][0])]), len(st[key(ways[i][0][-1])]))
    for i in sorted(range(len(ways)), key=deg):
        if used[i]: continue
        used[i] = True
        p = grow(list(ways[i][0])); out.append(grow(p[::-1])[::-1])
    return out

def simplify(p, tol=TOL):
    if len(p) < 3: return p
    k = math.cos(math.radians(p[0][0])) * 111320; q = [(a * 110574, b * k) for a, b in p]
    keep = [False] * len(p); keep[0] = keep[-1] = True; stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop(); ax, ay = q[a]; bx, by = q[b]; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy; m, mi = tol * tol, -1
        for i in range(a + 1, b):
            x, y = q[i][0] - ax, q[i][1] - ay; t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0
            d = (x - t * dx) ** 2 + (y - t * dy) ** 2
            if d > m: m, mi = d, i
        if mi >= 0: keep[mi] = True; stack += [(a, mi), (mi, b)]
    return [x for x, f in zip(p, keep) if f]

def length(p): return sum(math.hypot((a[0] - b[0]) * 110.574, (a[1] - b[1]) * 111.32 * math.cos(math.radians(a[0]))) for a, b in zip(p, p[1:]))
def enc(p):
    """Google の線の符号化（1e-5度）"""
    s = []; pa = pb = 0
    for a, b in p:
        a, b = round(a * 1e5), round(b * 1e5)
        for v in (a - pa, b - pb):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 32: s.append(chr((32 | (v & 31)) + 63)); v >>= 5
            s.append(chr(v + 63))
        pa, pb = a, b
    return ''.join(s)

class Grid:
    """近くを通る線があるかどうかを調べる（上り下りの2本を1本と数えて長さを出すため）"""
    def __init__(s): s.g = collections.defaultdict(list)
    def add(s, p):
        for a, b in zip(p, p[1:]):
            n = max(1, int(max(abs(a[0] - b[0]), abs(a[1] - b[1])) / 0.002) + 1)
            for i in range(n):
                q = (a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); s.g[(int(q[0] / .001), int(q[1] / .001))].append(q)
    def near(s, q, r=.0008):
        x, y = int(q[0] / .001), int(q[1] / .001)
        return any(abs(a[0] - q[0]) < r and abs(a[1] - q[1]) < r for i in (-1, 0, 1) for j in (-1, 0, 1) for a in s.g.get((x + i, y + j), ()))
def road_km(paths):
    g = Grid(); t = 0
    for p in sorted(paths, key=length, reverse=True):
        d = [];
        for a, b in zip(p, p[1:]):
            n = max(1, int(length([a, b]) / .15)); d += [((a[0] + (b[0] - a[0]) * (i + .5) / n, a[1] + (b[1] - a[1]) * (i + .5) / n), length([a, b]) / n) for i in range(n)]
        t += sum(l for q, l in d if not g.near(q)); g.add(p)
    return t

geom = lambda g: [(p['lat'], p['lon']) for p in g if p]
R = {}   # 名前 → {k:種類, w:{way id:(線,一方通行)}, a:別名}
def ent(name, kind):
    r = R.setdefault(name, {'k': kind, 'w': {}, 'a': set()}); return r
clean = lambda s: re.sub(r'[（(][^（）()]*[）)]', '', nf(s)).replace('首都高速道路', '首都高速').strip('・;')
E = collections.defaultdict(dict)
for w in load('motorway.json'):
    t = w['tags']; g = geom(w.get('geometry') or [])
    if len(g) < 2: continue
    v = (g, t.get('oneway') == 'yes'); ns = [clean(x) for x in re.split('[;/]', t.get('name', '')) if clean(x)]
    for n in ns:
        n = re.sub('^名古屋高速3号線$', '名古屋高速3号大高線', re.sub('大高線大高線', '大高線', n.replace('3号線大高線', '3号大高線'))).replace('名古屋高速1号線', '名古屋高速1号楠線')
        if n == '首都高速狩場線': n = '首都高速神奈川3号狩場線'
        ent(n, 'e')['w'][w['id']] = v
        if len(ns) == 1:
            for k in ('alt_name', 'short_name', 'official_name', 'nat_name'):
                for x in re.split('[;/]', t.get(k, '')):
                    if clean(x) and re.search('[ぁ-んァ-ヶ一-龥]', x): ent(n, 'e')['a'].add(clean(x))
    for x in re.split('[;/]', t.get('ref', '')):
        if re.fullmatch(r'[EC]\d+A?', x) and not (x[0] == 'C' and re.search('首都高|名古屋高速', t.get('name', '') + t.get('name:ja', '')) and x in ('C1', 'C2')): E[x][w['id']] = v
    if re.search('首都高速', nf(t.get('name'))): ent('首都高速道路（全線）', 'g')['w'][w['id']] = v
    if re.search('阪神高速', nf(t.get('name'))): ent('阪神高速道路（全線）', 'g')['w'][w['id']] = v
    if re.search('名古屋高速', nf(t.get('name'))): ent('名古屋高速道路（全線）', 'g')['w'][w['id']] = v
for f in sorted(glob.glob(SRC + 'nat-*.json')):
    for r in json.load(open(f, encoding='utf-8'))['elements']:
        if r['type'] == 'way':      # 国道478号（リレーションがない）
            ent('国道478号', 'n')['w'][r['id']] = (geom(r['geometry']), r['tags'].get('oneway') == 'yes'); continue
        n = r['tags'].get('ref'); nm = clean(re.split('[;/]', r['tags'].get('name', ''))[0])
        tg = [ent('国道%s号' % n, 'n')]
        if nm and not re.search(r'国道|号|^\d', nm): tg.append(ent(nm, 'b'))
        for m in r['members']:
            if m['type'] == 'way' and m.get('geometry'):
                g = geom(m['geometry'])
                if len(g) > 1:
                    for x in tg: x['w'].setdefault(m['ref'], (g, m.get('role') in ('forward', 'backward')))
for w in load('scenic.json'):
    g = geom(w.get('geometry') or []); n = clean(re.split('[;/]', w['tags'].get('name', ''))[0])
    if len(g) > 1 and n: ent(n, 's')['w'][w['id']] = (g, w['tags'].get('oneway') == 'yes')
for x, ws in E.items():
    if x[0] == 'E': ent(x, 'x')['w'].update(ws)


PL = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'jp-places.json'), encoding='utf-8'))
def place(q):
    k = math.cos(math.radians(q[0])); return min(PL, key=lambda p: (p[1] - q[0]) ** 2 + ((p[2] - q[1]) * k) ** 2)[0]
def mid(paths):
    p = max(paths, key=length); return p[len(p) // 2]
def clusters(ws, step=.025):
    """離れた所にある同じ名前の通りを、別々の道路に分ける"""
    cell = collections.defaultdict(list); par = {}
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for i, (g, o) in ws.items():
        par[i] = i
        for a in g: cell[(int(a[0] / step), int(a[1] / step))].append(i)
    for (x, y), l in list(cell.items()):
        for dx in (0, 1):
            for dy in (-1, 0, 1):
                for j in cell.get((x + dx, y + dy), ())[:1] if (dx or dy) else l: par[f(j)] = f(l[0])
    out = collections.defaultdict(dict)
    for i in ws: out[f(i)][i] = ws[i]
    return list(out.values())

EXTRA = {'東名高速道路': ['東名'], '新東名高速道路': ['新東名', '第二東名'], '名神高速道路': ['名神'], '新名神高速道路': ['新名神'], '関越自動車道': ['関越'], '首都圏中央連絡自動車道': ['圏央道', 'C4'],
  '東京外環自動車道': ['外環道', '外環', 'C3'], '首都高速道路（全線）': ['首都高', '首都高速', '首都高速道路'], '阪神高速道路（全線）': ['阪神高速', '阪神高速道路'], '名古屋高速道路（全線）': ['名古屋高速', '名高速', '名古屋高速道路'],
  '首都高速都心環状線': ['都心環状線', 'C1'], '首都高速中央環状線': ['中央環状線', 'C2'], '横浜横須賀道路': ['横横', '横横道路'], '第三京浜道路': ['第三京浜', '三京'], '小田原厚木道路': ['小田厚'], '名古屋第二環状自動車道': ['名二環'],
  '東京湾アクアライン': ['アクアライン'], '瀬戸内しまなみ海道': ['しまなみ海道'], '瀬戸中央自動車道': ['瀬戸大橋'], '関西空港自動車道': ['関空道'], '日本海東北自動車道': ['日東道'], '三陸沿岸道路': ['三陸道', '三陸自動車道'],
  'アネスト岩田ターンパイク箱根': ['箱根ターンパイク', 'ターンパイク箱根'], '東名阪自動車道': ['東名阪'], '伊勢湾岸自動車道': ['伊勢湾岸'], '新空港自動車道': ['成田空港線'], '京葉道路': ['京葉']}
EXTRA_T = {'環七通り': ['環七', '環状七号線'], '環八通り': ['環八', '環状八号線'], '山手通り': ['環状六号線', '環六'], '明治通り': ['環状五号線']}
KIND = {}
rows = []   # [名前, 別名, 種類, 線, 場所の名前]
def put(n, al, k, ws, area=''):
    paths = [simplify(p) for p in chain(list(ws.values()))]; paths = [p for p in paths if len(p) > 1]
    if not paths: return None
    km = road_km(paths); rows.append([n, al, k, paths, area]); return km
names = set(R)
for n, r in R.items():
    k = 'n' if re.fullmatch(r'国道\d+号', n) else r['k']
    al = sorted(x for x in r['a'] - {n} if x not in names and not re.search(r'国道\d|県道|府道|道道|都道\d|号線?$|^\d|バイパス$', x) and len(x) < 20)
    lcs = lambda x: any(x[i:i + 2] in n for i in range(len(x) - 1))
    al = [x for x in al if lcs(x) and not x.endswith(('トンネル', '線', '支線'))] + EXTRA.get(n, [])
    km = put(n, al, k, r['w'])
    if km is not None and km < (1.5 if k in 'sb' else .3): rows.pop()
# 街道・通り（幹線の道だけ）：続いている長さが 3km 以上のもの。同じ名前が離れた所にあれば、近い市区町村の名前を添える
S = collections.defaultdict(dict)
for w in load('streets.json'):
    g = geom(w.get('geometry') or [])
    for n in re.split('[;/]', w['tags'].get('name', '')):
        n = clean(n)
        if len(g) > 1 and 2 < len(n) < 16 and n not in names and not re.search(r'^\d|号', n): S[n][w['id']] = (g, w['tags'].get('oneway') == 'yes')
for n, ws in S.items():
    c = []
    for x in clusters(ws):
        if put(n, EXTRA_T.get(n, []), 't', x) >= 3: c.append(rows[-1])
        else: rows.pop()
    for r in c: r[4] = place(mid(r[3])) if len(c) > 1 else ''

os.makedirs(OUT, exist_ok=True)
for f in glob.glob(OUT + 'g*.json'): os.remove(f)
# 「ケ」と「ヶ」だけが違う同じ道路は1つにまとめる
nk = lambda n: re.sub('[ヶヵ]', lambda m: {'ヶ': 'ケ', 'ヵ': 'カ'}[m[0]], n); far = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]); seen = {}
for r in list(rows):
    q = next((x for x in seen.get(nk(r[0]), []) if far(mid(x[3]), mid(r[3])) < .3 and x[0] != r[0]), None)
    if q: q[1] = sorted(set(q[1]) | set(r[1]) | {r[0]}); q[3] = list(q[3]) + list(r[3]); rows.remove(r)
    else: seen.setdefault(nk(r[0]), []).append(r)
ORD = 'gexnsbt'; rows.sort(key=lambda r: (ORD.index(r[2]), r[0], r[4]))
idx = []; buf = []; size = 0; no = 0
def flush():
    global buf, size, no
    if buf: json.dump(buf, open(OUT + 'g%02d.json' % no, 'w', encoding='utf-8'), separators=(',', ':')); no += 1; buf = []; size = 0
tot = 0
for n, al, k, paths, area in rows:
    e = [enc(p) for p in paths]; L = sum(map(len, e)); tot += L
    if size and size + L > 60000: flush()
    c = mid(paths); idx.append([n, '|'.join(al), k, no, len(buf), round(c[0], 2), round(c[1], 2)] + ([area] if area else [])); buf.append(e); size += L
flush()
# 県道・都道・府道・道道・市道など
C = {e['id']: e.get('center') for e in load('rel-center.json')}; P = {}
for e in load('rel-other.json'):
    t = e['tags']; c = C.get(e['id'])
    if not c or t.get('network') in ('JP:E', 'JP:national:expressway'): continue
    cand = [re.sub('^ja:', '', t.get('wikipedia', '')) if t.get('wikipedia', '').startswith('ja:') else '', t.get('official_name', ''), t.get('name', ''), t.get('name:ja', '')]
    cand = [clean(x) for x in cand if x]; n = next((x for x in cand if re.search(r'[都道府県]道\d+号', x) and not re.match(r'[都道府県]道\d', x)), '') or next((x for x in cand if x), '')
    if not n or re.search(r'国道\d', n): continue
    al = sorted({x for x in cand if x != n and not re.search(r'^\d+$', x)}); ref = t.get('ref', '')
    if ref.isdigit() and not re.search(r'\d+号', n): al.append('県道%s号' % ref)
    q = P.setdefault(n, [n, set(), [], c['lat'], c['lon']]); q[1] |= set(al); q[2].append(e['id'])
G = {}
for f in sorted(glob.glob(SRC + 'pref/q*.json')):
    for r in json.load(open(f, encoding='utf-8'))['elements']:
        G[r['id']] = {m['ref']: (geom(m['geometry']), m.get('role') in ('forward', 'backward')) for m in r.get('members', []) if m['type'] == 'way' and len(geom(m.get('geometry') or [])) > 1}
pref = []; lost = dup = 0
for n, a, ids, la, lo in sorted(P.values(), key=lambda x: (round(x[3]), round(x[4]), x[0])):   # 近い道路どうしを同じファイルに
    ws = {}
    for i in ids: ws.update(G.get(i, {}))
    e = [enc(p) for p in (simplify(p) for p in chain(list(ws.values()))) if len(p) > 1]
    if not e: lost += 1; continue
    la, lo = mid([simplify(p) for p in chain(list(ws.values()))])
    if any(far(mid(x[3]), (la, lo)) < .3 for x in seen.get(nk(n), [])): dup += 1; continue   # 高速・国道などの側に同じ道路がある
    L = sum(map(len, e)); tot += L
    if size and size + L > 60000: flush()
    pref.append([n, '|'.join(sorted(a)), no, len(buf), round(la, 2), round(lo, 2), '' if re.match(r'^(北海道|東京都|京都府|大阪府|.{2,3}県)', n) else place((la, lo))]); buf.append(e); size += L
flush()
J = lambda f, o: json.dump(o, open(OUT + f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
J('index.json', {'src': '© OpenStreetMap contributors (ODbL)', 'roads': idx, 'pref': pref})
print('道路', len(idx), collections.Counter(r[2] for r in rows), '県道など', len(pref), '線のないもの', lost, '重なり', dup, '線の大きさ', tot, 'ファイル', no)
