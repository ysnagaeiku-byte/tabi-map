# 私鉄（関東・関西）の路線図データを OpenStreetMap（Overpass の route リレーション）から作る
# 使い方: python3 -I build.py <rail-graph.json> <out.json>  （kanto-full.json / kansai-full.json をこのフォルダに置く）
import json, math, re, sys, os, heapq, collections

HERE = os.path.dirname(os.path.abspath(__file__))
graph = json.load(open(sys.argv[1], encoding='utf-8'))
OUT = sys.argv[2]

def km(a, b):
    la = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 111.0, (a[1] - b[1]) * 111.0 * math.cos(la))

# JRの駅（名前→座標の一覧）
JR = collections.defaultdict(list)
for s in graph['s']:
    JR[s[0]].append((s[1], s[2]))
JR_LINES = set(l[0] for l in graph['l'])
def is_jr_station(name, p):
    return any(km(p, q) < 0.8 for q in JR.get(name, []))

JR_OP = re.compile(r'旅客鉄道|^JR|East Japan Railway|JR East|JR Central|JR West|日本貨物')
SHK = re.compile(r'新幹線|^(こまち|はやぶさ|はやて|やまびこ|はくたか|かがやき|あさま|とき|たにがわ|つばさ|なすの|のぞみ|ひかり|こだま|みずほ|さくら|つばめ)\b')
SKIP_NAME = re.compile(r'臨港|スカイフィッシュ|専用線|引込線|リフト|ロムニー|パークライン|飛鳥山公園|京葉臨海鉄道|神奈川臨海鉄道|福島臨海鉄道|貨物|ケーブル|ロープウェ|遊覧|^JR|踊り子|日光列車|なすの列車|成田エクスプレス|ひたち|ときわ|あずさ|かいじ|富士回遊|湘南|サンダーバード|はるか|くろしお|こうのとり|きのさき|まいづる|はしだて|びわこエクスプレス|しらさぎ|ひだ|南紀|スーパーはくと|はまかぜ')
OP_JA = {'Tokyo Metro': '東京地下鉄', '東京メトロ': '東京地下鉄', 'Saitama New Urban Transit Co., Ltd.': '埼玉新都市交通',
         'Tokyo Tama Intercity Monorail Co., Ltd.': '多摩都市モノレール', 'Seibu Railway Company, Ltd.': '西武鉄道', '西武鉄道株式会社': '西武鉄道',
         '千葉都市モノレール株式会社': '千葉都市モノレール', '江ノ島電鉄株式会社': '江ノ島電鉄', '株式会社ゆりかもめ': 'ゆりかもめ',
         '山万株式会社': '山万', '上毛電気鉃道': '上毛電気鉄道', '野岩鉄道株式会社': '野岩鉄道', '都電荒川線': '東京都交通局',
         '小田急箱根': '小田急箱根', 'Osaka Metro': '大阪市高速電気軌道', 'Osaka Metro Co., Ltd.': '大阪市高速電気軌道', '大阪メトロ': '大阪市高速電気軌道'}
BRAND = {'東京地下鉄': '東京メトロ', '東京都交通局': '都営', '大阪市高速電気軌道': 'Osaka Metro', '横浜市交通局': '横浜市営地下鉄',
         '首都圏新都市鉄道': 'つくばエクスプレス', '東京臨海高速鉄道': 'りんかい線', '京浜急行電鉄': '京急', '京王電鉄': '京王',
         '小田急電鉄': '小田急', '東急電鉄': '東急', '相模鉄道': '相鉄', '京成電鉄': '京成', '西武鉄道': '西武', '東武鉄道': '東武',
         '近畿日本鉄道': '近鉄', '阪急電鉄': '阪急', '阪神電気鉄道': '阪神', '京阪電気鉄道': '京阪', '南海電気鉄道': '南海',
         '神戸市交通局': '神戸市営地下鉄', '京都市交通局': '京都市営地下鉄', '山陽電気鉄道': '山陽電車', '神戸電鉄': '神戸電鉄'}
# 会社の色（リレーションに colour が無いときの代わり）
OP_COL = {'東武鉄道': '#1f3e8e', '京成電鉄': '#1a4ba8', '小田急電鉄': '#1b6fc9', '東急電鉄': '#da0442', '京浜急行電鉄': '#e5171f',
          '京王電鉄': '#dd0077', '西武鉄道': '#2a6fb5', '相模鉄道': '#1d3c8c', '東京地下鉄': '#139bd7', '東京都交通局': '#47a33b',
          '近畿日本鉄道': '#c8102e', '阪急電鉄': '#7a1f2b', '阪神電気鉄道': '#0067b0', '京阪電気鉄道': '#1d7a46', '南海電気鉄道': '#e85513',
          '大阪市高速電気軌道': '#2a7fc0', '山陽電気鉄道': '#c8102e', '神戸電鉄': '#e2711d'}
PAL = ['#8e5ea2', '#3a8f7d', '#b5651d', '#5b7fb3', '#a64d79', '#6a8f2a', '#c07a00', '#4f6d7a']

def clean_name(n):
    n = re.split(r'[:：]| - | – |→|=>|－|⇒', n)[0]
    n = re.sub(r'\s*[（(].*$', '', n)
    for _ in range(2):
        n = re.sub(r'\s*(各駅停車|各停|各駅|普通|急行|快速急行|特急|快速|準急|区間急行|通勤急行|区間準急|通勤特急|快特|空港快速|直通|上り|下り|通勤)$', '', n.strip())
    n = re.sub(r'^(京王電鉄|小田急電鉄|東急電鉄|京成電鉄|京浜急行電鉄|西武鉄道|東武鉄道|伊豆箱根鉄道|東京地下鉄|阪急電鉄|阪神電気鉄道|京阪電気鉄道|南海電気鉄道|近畿日本鉄道|山陽電気鉄道)\s*(?=.+線$)', '', n.strip())
    return n.strip(' ・')
LINE_LIKE0 = re.compile(r'(線|ライン|ライナー|モノレール|鉄道|電車|電鉄|軌道|ゆりかもめ)$')
SERVICE = re.compile(r'^(S-Train|拝島ライナー|TJライナー|ふじさん|Stopping service|小田急電鉄|京浜電鉄|相鉄|小江戸|ちちぶ|スカイライナー|.*ロマンスカー|ラピート|ひのとり|アーバンライナー|しまかぜ|青の交響曲|伊勢志摩ライナー|ビスタカー)$')
class _LL:
    def search(self, n): return bool(LINE_LIKE0.search(n)) and not SERVICE.match(n)
LINE_LIKE = _LL()
BRAND_PREFIX = [('東京メトロ', '東京メトロ'), ('都営', '都営'), ('都電', '都営'), ('西武', '西武'), ('東武', '東武'), ('京王', '京王'), ('小田急', '小田急'),
    ('東急', '東急'), ('京成', '京成'), ('京急', '京急'), ('相鉄', '相鉄'), ('関東鉄道', '関東鉄道'), ('北総', '北総鉄道'), ('阪急', '阪急'), ('阪神', '阪神'),
    ('京阪', '京阪'), ('南海', '南海'), ('近鉄', '近鉄'), ('大阪メトロ', 'Osaka Metro'), ('Osaka Metro', 'Osaka Metro'), ('叡山', '叡山電鉄'), ('嵐電', '京福電気鉄道')]
def score(r):
    sc = 0 if r['mixed'] else 4
    if LINE_LIKE.search(r['name']): sc += 3
    if r['ops'][0] == '?': sc -= 1
    sc += min(2, len(r['seq']) / 20)
    return sc

def ops_of(t):
    raw = [x.strip() for x in re.split(r'[;；]', t.get('operator', '')) if x.strip()]
    return [OP_JA.get(x, x) for x in raw]

stations = []          # [name, lat, lng, count]
st_index = collections.defaultdict(list)
def station_id(name, p):
    for i in st_index[name]:
        s = stations[i]
        if km((s[1], s[2]), p) < 1.5:
            s[3] += 1
            s[1] += (p[0] - s[1]) / s[3]; s[2] += (p[1] - s[2]) / s[3]
            return i
    stations.append([name, p[0], p[1], 1]); st_index[name].append(len(stations) - 1)
    return len(stations) - 1

rels = []
for region in ('kanto', 'kansai'):
    try: d = json.load(open(os.path.join(HERE, region + '-full.json'), encoding='utf-8'))
    except Exception: print('skip', region); continue
    nodes = {e['id']: e for e in d['elements'] if e['type'] == 'node'}
    ways = {e['id']: e for e in d['elements'] if e['type'] == 'way'}
    for e in d['elements']:
        if e['type'] != 'relation':
            continue
        t = e.get('tags', {})
        name = t.get('name', '') or t.get('ref', '')
        ops = ops_of(t)
        priv = [o for o in ops if not JR_OP.search(o)]
        if ops and not priv:
            continue
        if not name or SHK.search(name) or SKIP_NAME.search(name):
            continue
        if JR_OP.search(t.get('network', '')) and not priv:
            continue
        cn = clean_name(name)
        if cn in JR_LINES or cn.rstrip('線') + '線' in JR_LINES and not priv:
            continue
        stops = []
        for m in e['members']:
            if m['type'] == 'node' and m['role'].startswith('stop') and m['ref'] in nodes:
                n = nodes[m['ref']]; nm = n.get('tags', {}).get('name')
                if nm: stops.append((nm, (n['lat'], n['lon'])))
        if len(stops) < 2:
            stops = []
            for m in e['members']:
                if m['role'].startswith('platform'):
                    el = nodes.get(m['ref']) if m['type'] == 'node' else ways.get(m['ref']) if m['type'] == 'way' else None
                    if not el: continue
                    nm = el.get('tags', {}).get('name')
                    p = (el['lat'], el['lon']) if 'lat' in el else (el['center']['lat'], el['center']['lon']) if 'center' in el else None
                    if nm and p: stops.append((nm, p))
        seq = []
        for nm, p in stops:
            nm = re.sub(r'駅$', '', re.sub(r'[（(][^）)]*[）)]$', '', nm.strip())).strip()
            nm = re.sub(r'\s*\d*番線.*$|\s*ホーム.*$|のりば.*$', '', nm).strip()
            if not nm: continue
            sid = station_id(nm, p)
            if not seq or seq[-1] != sid: seq.append(sid)
        if len(seq) < 2:
            continue
        jr_share = sum(1 for i in seq if is_jr_station(stations[i][0], (stations[i][1], stations[i][2]))) / len(seq)
        if not ops and jr_share > 0.7:
            continue
        rels.append({'name': cn or name, 'raw': name, 'ops': priv or ['?'], 'mixed': len(ops) > 1, 'region': region,
                     'colour': t.get('colour', ''), 'seq': seq})

print('relations', len(rels), 'stations', len(stations))

# 区間（隣り合う停車駅）と、その区間を走るリレーション
edges = {}
for r in rels:
    for a, b in zip(r['seq'], r['seq'][1:]):
        if a == b: continue
        k = (min(a, b), max(a, b))
        edges.setdefault(k, []).append(r)

def pos(i): return (stations[i][1], stations[i][2])
def jrst(i): return is_jr_station(stations[i][0], pos(i))

E = {}
for k, rs in edges.items():
    single = [r for r in rs if not r['mixed']]
    if not single and jrst(k[0]) and jrst(k[1]):
        continue      # JR の線路を走る直通運転の区間
    best = sorted(rs, key=lambda r: (-score(r), len(r['name'])))[0]
    d = km(pos(k[0]), pos(k[1]))
    if d > 40: continue
    E[k] = {'r': best, 'd': d}

# ---- 補い：route リレーションの無い路線を、線路（way）の名前と駅から作る ----
def supplement(region):
    fn = os.path.join(HERE, region + '-ways.json')
    try: d = json.load(open(fn, encoding='utf-8'))
    except Exception: print('no ways', region); return
    st_nodes = [e for e in d['elements'] if e['type'] == 'node' and e.get('tags', {}).get('name')]
    groups = collections.defaultdict(list)
    for e in d['elements']:
        if e['type'] != 'way' or 'geometry' not in e: continue
        t = e.get('tags', {}); name = t.get('name', ''); op = OP_JA.get(t.get('operator', ''), t.get('operator', ''))
        if JR_OP.search(op) or SHK.search(name) or SKIP_NAME.search(name) or 'JR' in name: continue
        if t.get('usage') in ('industrial', 'military', 'test', 'tourism') or t.get('railway:preserved') == 'yes': continue
        cn = clean_name(name)
        if not cn or cn in JR_LINES: continue
        groups[cn].append((op, t.get('colour', ''), [(g['lat'], g['lon']) for g in e['geometry']]))
    # 駅の格子（近い駅を早く探す）
    grid = collections.defaultdict(list)
    for n in st_nodes:
        grid[(int(n['lat'] * 50), int(n['lon'] * 50))].append(n)
    added = 0
    for cn, ws in groups.items():
        ops = collections.Counter(o for o, c, g in ws if o); op = ops.most_common(1)[0][0] if ops else '?'
        cols = collections.Counter(c for o, c, g in ws if c); col = cols.most_common(1)[0][0] if cols else ''
        # 点のグラフ
        adjp = collections.defaultdict(dict)
        for o, c, g in ws:
            keys = [(round(p[0], 6), round(p[1], 6)) for p in g]
            for a_, b_ in zip(keys, keys[1:]):
                if a_ == b_: continue
                w = km(a_, b_); adjp[a_][b_] = w; adjp[b_][a_] = w
        seen = set()
        for start in list(adjp):
            if start in seen: continue
            comp = []; stack = [start]; seen.add(start)
            while stack:
                u = stack.pop(); comp.append(u)
                for v in adjp[u]:
                    if v not in seen: seen.add(v); stack.append(v)
            def far(src):
                dist = {src: 0.0}; prev = {}; h = [(0.0, src)]
                while h:
                    dd, u = heapq.heappop(h)
                    if dd > dist[u]: continue
                    for v, w in adjp[u].items():
                        if dd + w < dist.get(v, 1e18): dist[v] = dd + w; prev[v] = u; heapq.heappush(h, (dd + w, v))
                end = max(dist, key=dist.get); return end, dist[end], prev
            e1, _, _ = far(comp[0]); e2, L_, prev = far(e1)
            if L_ < 0.5: continue
            path = [e2]
            while path[-1] != e1: path.append(prev[path[-1]])
            # 線に近い駅を、線に沿った順に
            cum = [0.0]
            for a_, b_ in zip(path, path[1:]): cum.append(cum[-1] + km(a_, b_))
            found = {}
            for i, p in enumerate(path):
                for gx in (-1, 0, 1):
                    for gy in (-1, 0, 1):
                        for n in grid.get((int(p[0] * 50) + gx, int(p[1] * 50) + gy), []):
                            nt = n['tags']; nop = OP_JA.get(nt.get('operator', ''), nt.get('operator', ''))
                            if nop and JR_OP.search(nop) and not (op != '?' and op in nop): continue
                            if nop and op != '?' and op not in nop and nop not in op: continue
                            dd = km(p, (n['lat'], n['lon']))
                            if dd < 0.15 and (n['id'] not in found or dd < found[n['id']][1]): found[n['id']] = (cum[i], dd, n)
            if len(found) < 2: continue
            seq = []
            for _, (_, _, n) in sorted(found.items(), key=lambda kv: kv[1][0]):
                nm = re.sub(r'駅$', '', re.sub(r'[（(][^）)]*[）)]$', '', n['tags']['name'].strip())).strip()
                sid = station_id(nm, (n['lat'], n['lon']))
                if not seq or seq[-1] != sid: seq.append(sid)
            if len(seq) < 2: continue
            r = {'name': cn, 'raw': cn, 'ops': [op], 'mixed': False, 'region': region, 'colour': col, 'seq': seq, 'sup': True}
            rels.append(r)
            for a_, b_ in zip(seq, seq[1:]):
                k = (min(a_, b_), max(a_, b_))
                if k in E or a_ == b_: continue
                dkm = km(pos(a_), pos(b_))
                if dkm > 12 or connected(a_, b_, dkm * 1.5 + 0.5): continue
                E[k] = {'r': r, 'd': dkm}; added += 1; SADJ[a_][b_] = dkm; SADJ[b_][a_] = dkm
    print('supplement', region, 'added edges', added)
SADJ = collections.defaultdict(dict)
for (a_, b_), v in E.items(): SADJ[a_][b_] = v['d']; SADJ[b_][a_] = v['d']
def connected(a, b, limit):
    dist = {a: 0.0}; h = [(0.0, a)]
    while h:
        dd, u = heapq.heappop(h)
        if u == b: return True
        if dd > dist.get(u, 1e18): continue
        for v, w in SADJ[u].items():
            nd = dd + w
            if nd <= limit and nd < dist.get(v, 1e18): dist[v] = nd; heapq.heappush(h, (nd, v))
    return False
for _rg in ('kanto', 'kansai'):
    supplement(_rg)

# 通過運転（急行など）の区間を取り除く：ほかの区間をたどって、ほぼ同じ長さで行けるなら不要
adj = collections.defaultdict(dict)
for (a, b), v in E.items():
    adj[a][b] = v['d']; adj[b][a] = v['d']
def short_path(a, b, limit):
    dist = {a: 0.0}; h = [(0.0, a, 0)]
    while h:
        d, u, hops = heapq.heappop(h)
        if d > limit: return False
        if u == b: return hops >= 2
        if d > dist.get(u, 1e9): continue
        for v, w in adj[u].items():
            if u == a and v == b: continue
            nd = d + w
            if nd <= limit and nd < dist.get(v, 1e9):
                dist[v] = nd; heapq.heappush(h, (nd, v, hops + 1))
    return False
removed = 0
for k in sorted(E, key=lambda k: -E[k]['d']):
    a, b = k
    if short_path(a, b, E[k]['d'] * 1.25 + 0.3):
        del adj[a][b]; del adj[b][a]; del E[k]; removed += 1
print('edges', len(E), 'removed skips', removed)

# 路線ごとにまとめる
lines = collections.OrderedDict()
for k, v in E.items():
    r = v['r']
    key = (r['name'], r['region'])
    L = lines.setdefault(key, {'edges': [], 'cols': collections.Counter(), 'ops': collections.Counter(), 'raw': r['raw']})
    L['edges'].append(k)
for r in rels:
    key = (r['name'], r['region'])
    if key in lines:
        if r['colour']: lines[key]['cols'][r['colour']] += 1
        lines[key]['ops'][r['ops'][0]] += 1

# 列車の愛称・種別の名前になった区間は、つながる同じ会社の路線にまとめる
def comp_of(L):
    for pre, b in BRAND_PREFIX:
        if L['raw'].startswith(pre): return b
    op = L['ops'].most_common(1)[0][0] if L['ops'] else '?'
    return BRAND.get(op, op)
for _ in range(3):
    for key in list(lines):
        name, region = key
        if LINE_LIKE.search(name) or key not in lines: continue
        L = lines[key]; sts = set(x for e in L['edges'] for x in e); c = comp_of(L)
        tgt = [k2 for k2, L2 in lines.items() if k2 != key and k2[1] == region and LINE_LIKE.search(k2[0]) and comp_of(L2) == c and sts & set(x for e in L2['edges'] for x in e)]
        if tgt:
            lines[tgt[0]]['edges'] += L['edges']; del lines[key]

# 補いでできた短い断片は、同じ会社でつながる路線へ
def core(n): return re.sub(r'^(都営地下鉄|都営|東京メトロ|東急|東武|西武|京王|小田急|京成|京急|相鉄|近鉄|阪急|阪神|京阪|南海)', '', n)
for key in list(lines):
    if key not in lines: continue
    L = lines[key]; sts = set(x for e in L['edges'] for x in e)
    if len(sts) > 7: continue
    c = comp_of(L)
    cands = [(k2, L2) for k2, L2 in lines.items() if k2 != key and k2[1] == key[1] and comp_of(L2) == c and len(set(x for e in L2['edges'] for x in e)) > len(sts) and sts & set(x for e in L2['edges'] for x in e)]
    if not cands: continue
    cands.sort(key=lambda kv: -(core(kv[0][0]) == core(key[0])) * 10 - len(os.path.commonprefix([core(kv[0][0])[::-1], core(key[0])[::-1]])))
    k2 = cands[0][0]
    if core(k2[0]) == core(key[0]) or len(os.path.commonprefix([core(k2[0])[::-1], core(key[0])[::-1]])) >= 3:
        lines[k2]['edges'] += L['edges']; del lines[key]

used = set()
for L in lines.values():
    for a, b in L['edges']: used.add(a); used.add(b)
remap = {}; out_s = []
for i in sorted(used):
    remap[i] = len(out_s); out_s.append([stations[i][0], round(stations[i][1], 5), round(stations[i][2], 5)])

def chains(edges):
    g = collections.defaultdict(set)
    for a, b in edges: g[a].add(b); g[b].add(a)
    seen = set(); out = []
    def walk(s, n):
        ch = [s, n]; seen.add((min(s, n), max(s, n)))
        while len(g[n]) == 2:
            nx = [x for x in g[n] if (min(n, x), max(n, x)) not in seen]
            if not nx: break
            seen.add((min(n, nx[0]), max(n, nx[0]))); ch.append(nx[0]); n = nx[0]
        return ch
    for s in [x for x in g if len(g[x]) != 2] + list(g):
        for n in list(g[s]):
            if (min(s, n), max(s, n)) not in seen:
                out.append(walk(s, n))
    return out

out_l = []; pi = 0
for (name, region), L in lines.items():
    op = L['ops'].most_common(1)[0][0] if L['ops'] else '?'
    col = L['cols'].most_common(1)[0][0] if L['cols'] else OP_COL.get(op)
    if not col: col = PAL[pi % len(PAL)]; pi += 1
    if not re.match(r'^#[0-9A-Fa-f]{6}$', col): col = OP_COL.get(op, '#777777')
    sts_ = set(x for e in L['edges'] for x in e)
    cy = sum(stations[i][1] for i in sts_) / len(sts_); cx = sum(stations[i][2] for i in sts_) / len(sts_)
    if region == 'kansai' and (cy > 35.55 or (cx > 136.6 and '近鉄' not in name and op != '近畿日本鉄道' and not L['raw'].startswith('近鉄'))):
        continue      # 関西圏の外（名古屋・北陸）
    name = name.replace('Osaka Metor', 'Osaka Metro').replace('Subway ', '').strip()
    comp = BRAND.get(op, op)
    for pre, b in BRAND_PREFIX:
        if L['raw'].startswith(pre) or name.startswith(pre): comp = b; break
    if comp == '?': comp = re.sub(r'(線|本線)$', '', name)
    out_l.append([name, col, region, comp, [[remap[i] for i in ch] for ch in chains(L['edges'])]])
out_l.sort(key=lambda l: (l[2], l[3], l[0]))
json.dump({'v': 1, 'src': '© OpenStreetMap contributors (ODbL)', 's': out_s, 'l': out_l}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('lines', len(out_l), 'stations', len(out_s), 'bytes', os.path.getsize(OUT))
