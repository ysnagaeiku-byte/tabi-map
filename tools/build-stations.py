#!/usr/bin/env python3
"""駅名の一覧（stations.json）を作る。列車・バスの検索で、駅を選ぶときに使う。

  元のデータ：OpenStreetMap（ODbL）の駅・停留場（Overpass API の出力）と、都道府県の境（dataofjapan/land）
  使い方：
    curl --data-urlencode 'data=[out:json][timeout:170];area["ISO3166-1"="JP"][admin_level=2]->.j;(nwr["railway"~"^(station|halt|tram_stop)$"]["name"](area.j););out tags center;' \
         https://overpass-api.de/api/interpreter -o raw.json
    python3 -I tools/build-stations.py raw.json japan.topojson stations.json
  出力：{"src":出典, "p":[都道府県], "s":[[駅名, よみ（長音をつめたもの）, 都道府県の番号, 緯度×1e4, 経度×1e4], …]}  大きな駅から順に並ぶ
"""
import collections, json, math, re, sys, unicodedata

raw, topo, out = sys.argv[1:4]
E = json.load(open(raw, encoding='utf-8'))['elements']
T = json.load(open(topo, encoding='utf-8'))

# ---- 都道府県の形 ----
sx, sy = T['transform']['scale']; tx, ty = T['transform']['translate']
arcs = []
for a in T['arcs']:
    x = y = 0; p = []
    for d in a: x += d[0]; y += d[1]; p.append((x * sx + tx, y * sy + ty))
    arcs.append(p)
def ring(ids):
    r = []
    for i in ids:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        r += a[1:] if r else a
    return r
PREF = []
for g in sorted(T['objects']['japan']['geometries'], key=lambda g: g['properties']['id']):
    polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
    rs = [ring(p[0]) for p in polys]
    PREF.append((g['properties']['nam_ja'], [(r, min(q[0] for q in r), min(q[1] for q in r), max(q[0] for q in r), max(q[1] for q in r)) for r in rs]))
def inside(x, y, r):
    c = False; j = len(r) - 1
    for i in range(len(r)):
        (xi, yi), (xj, yj) = r[i], r[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
        j = i
    return c
def pref(lat, lng):
    for n, (_, rs) in enumerate(PREF):
        for r, a, b, c, d in rs:
            if a <= lng <= c and b <= lat <= d and inside(lng, lat, r): return n
    best = (9, 0)   # 海沿いで境の外に出た駅は、いちばん近い境の県
    for n, (_, rs) in enumerate(PREF):
        for r, a, b, c, d in rs:
            if a - .1 <= lng <= c + .1 and b - .1 <= lat <= d + .1: best = min(best, (min((q[0] - lng) ** 2 + (q[1] - lat) ** 2 for q in r), n))
    return best[1]

# ---- よみ ----
KANA = {}
for k, v in {'': 'あいうえお', 'k': 'かきくけこ', 's': 'さ-すせそ', 't': 'た--てと', 'n': 'なにぬねの', 'h': 'はひ-へほ', 'm': 'まみむめも', 'y': 'や-ゆ-よ', 'r': 'らりるれろ', 'w': 'わ---を', 'g': 'がぎぐげご', 'z': 'ざ-ずぜぞ', 'd': 'だ--でど', 'b': 'ばびぶべぼ', 'p': 'ぱぴぷぺぽ', 'f': '--ふ--'}.items():
    for c, x in zip('aiueo', v):
        if x != '-': KANA[k + c] = x
KANA.update({'shi': 'し', 'chi': 'ち', 'tsu': 'つ', 'ji': 'じ', 'hu': 'ふ', 'fa': 'ふぁ', 'fi': 'ふぃ', 'fe': 'ふぇ', 'fo': 'ふぉ', 'ti': 'てぃ', 'si': 'し', 'tu': 'つ', 'zi': 'じ', 'she': 'しぇ', 'che': 'ちぇ', 'je': 'じぇ', 'cha': 'ちゃ', 'chu': 'ちゅ', 'cho': 'ちょ', 'sha': 'しゃ', 'shu': 'しゅ', 'sho': 'しょ', 'ja': 'じゃ', 'ju': 'じゅ', 'jo': 'じょ'})
for k, x in {'ky': 'き', 'ny': 'に', 'hy': 'ひ', 'my': 'み', 'ry': 'り', 'gy': 'ぎ', 'by': 'び', 'py': 'ぴ'}.items():
    for v, y in zip('auo', 'ゃゅょ'): KANA[k + v] = x + y
def romaji(s):
    s = unicodedata.normalize('NFD', s.lower()); s = re.sub(r'[\u0300-\u036f]', '', s); s = re.sub(r'\bstation\b|\(.*?\)', '', s); s = re.sub(r"[^a-z']", '', re.sub(r'^jr[- ]', '', s)).replace('jy', 'j')
    o = ''; i = 0
    while i < len(s):
        if s[i] == "'": i += 1; continue
        if i + 1 < len(s) and s[i] == s[i + 1] and s[i] not in 'aiueon': o += 'っ'; i += 1; continue
        if s[i:i + 3] == 'tch': o += 'っ'; i += 1; continue
        for n in (3, 2, 1):
            if s[i:i + n] in KANA: o += KANA[s[i:i + n]]; i += n; break
        else:
            if s[i] == 'n' or (s[i] == 'm' and i + 1 < len(s) and s[i + 1] in 'bpm'): o += 'ん'
            elif s[i] not in 'h': return ''   # よめないつづりは、よみ無しにする
            i += 1
    return o
def hira(s): return ''.join(chr(ord(c) - 96) if 'ァ' <= c <= 'ヶ' else c for c in unicodedata.normalize('NFKC', s))
O, U = 'おこそとのほもよろをごぞどぼぽょぉ', 'うくすつぬふむゆるぐずづぶぷゅぅ'
def squash(s):
    """長音をつめる：とうきょう→ときょ、おおさか→おさか（英語表記から起こしたよみと、入力の両方をそろえる）。画面側（transit-search.js の yomi）と同じ規則"""
    o = ''
    for c in re.sub(r'[^ぁ-ゖー]', '', hira(s)).replace('ぢ', 'じ').replace('づ', 'ず').replace('を', 'お'):
        if c == 'ー' or (o and ((c in 'うお' and o[-1] in O) or (c == 'う' and o[-1] in U))): continue
        o += c
    return o

# ---- まとめる ----
DROP = re.compile(r'(信号場|信号所|貨物ターミナル|貨物駅|操車場|車両基地|車庫|検車区|（貨）|\(貨\)|・ステーション)$|貨物')
N = []; drop = collections.Counter()
for e in E:
    t = e['tags']; c = e.get('center') or e
    n = unicodedata.normalize('NFKC', t.get('name:ja') or t['name']).strip()
    if DROP.search(n) or t.get('station') in ('miniature', 'freight') or t.get('usage') in ('industrial', 'military') or t.get('railway:miniature') or not re.search(r'[ぁ-んァ-ヶ一-龠々〇A-Za-z0-9]', n): drop[n] += 1; continue
    n = re.sub(r'\s*\((JR|地下鉄|東京メトロ|都営|私鉄|[^)]*(線|鉄道|電鉄|メトロ|モノレール))\)$', '', n); n = re.sub(r'(?<=.)駅$', '', n); n = re.sub(r'(?<=.)(停留場|停留所|電停)$', '', n)
    if not n or len(n) > 24: drop[n] += 1; continue
    tg = [t[x] for x in ('name:ja-Hira', 'name:ja_kana', 'name:ja_rm', 'name:ja-Latn', 'name:en') if t.get(x)]   # かなとローマ字が入れ替わって登録されている駅もある
    k = next((squash(x) for x in tg if re.search(r'[ぁ-ん]', x)), '') or next((y for y in (squash(romaji(x)) for x in tg) if y), '')
    if not k and re.fullmatch(r'[ぁ-んァ-ヶー・ ]+', n): k = squash(n)
    N.append({'n': n, 'k': k, 'y': c['lat'], 'x': c['lon'], 'w': sum(1 for a in t if a.startswith('name:')), 'tr': t['railway'] == 'tram_stop'})
by = collections.defaultdict(list)
for s in N: by[s['n']].append(s)
G = []
for n, L in by.items():
    L.sort(key=lambda s: (s['tr'], -s['w']))
    gs = []
    for s in L:
        for g in gs:
            if math.hypot(g['y'] - s['y'], (g['x'] - s['x']) * .82) * 111 < .9: g['m'].append(s); break
        else: gs.append({'n': n, 'y': s['y'], 'x': s['x'], 'm': [s]})
    G += gs
for g in G:
    m = g['m']; g['k'] = next((s['k'] for s in m if s['k']), ''); real = [s for s in m if not s['tr']] or m
    g['y'] = sum(s['y'] for s in real) / len(real); g['x'] = sum(s['x'] for s in real) / len(real)
    g['w'] = len(real) * 2 + max(s['w'] for s in m) / 2 - (6 if m[0]['tr'] else 0)
G.sort(key=lambda g: (-g['w'], g['n']))
res = {'src': '© OpenStreetMap contributors (ODbL)', 'p': [p[0] for p in PREF],
       's': [[g['n'], g['k'], pref(g['y'], g['x']), round(g['y'] * 1e4), round(g['x'] * 1e4)] for g in G]}
json.dump(res, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('駅', len(G), '元', len(E), '除いた', sum(drop.values()), list(drop)[:12], 'よみ無し', sum(1 for g in G if not g['k']), [g['n'] for g in G if not g['k']][:20])
