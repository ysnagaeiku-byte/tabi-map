/* 世界地図（index-google.html?m=world）：Google の地図の上に、国をやわらかい色で塗り分けたイラスト地図を重ねる。
   国を押すと、国旗・人口・特色・観光地が出る。形・文章・絵・国旗はぜんぶ内蔵なので、国や観光地を押しても Google の利用回数は増えない。
   world/geo.json ：国の形（Natural Earth 1:10m・日本の立場の境界を間引いたもの）。a＝線（0.01度きざみの差分を文字にしたもの）、g＝国ごとの輪（線の番号。~番号は逆向き）
   world/world.json：[符号,名前,地域,首都,[緯度,経度],言語,通貨,時間帯,人口,人口の年,面積,名札の緯度,経度,色番号,特色,[[観光地,緯度,経度,説明]…]]
   world/art.json ：国を代表するものの絵（100×100 の SVG の中身。_ で始まるものは海の飾り）
   world/air.json ：[空港,緯度,経度,順位,IATA,国の符号]（カスタムタブの「空港」と検索で使う）
   world/flag/    ：国旗 */
(function () {
  'use strict';
  if (typeof WORLD === 'undefined' || !WORLD) return;
  const V = '1', SET_KEY = 'tabi_wm', $ = id => document.getElementById(id), esc = s => escapeHtml(String(s == null ? '' : s));
  const SEA = '#bfe3f2', PAL = ['#f6cfae', '#f8e0a4', '#d5e6ab', '#b4dcc0', '#c3dcec', '#d3cdec', '#f1cad8', '#edc6b0', '#e3dcb8'];   // 色番号 1〜9
  let st = { art: 1, spot: 1, cap: 1 };
  try { Object.assign(st, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) { }
  const save = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(st)); } catch (e) { } };
  let ready = null, C = [], by = {}, art = {}, shapes = {}, layer = null, sel = null, tapT = 0, items = [], tiles = new Set(), airP = null;

  // ---------- データ ----------
  const J = f => fetch('world/' + f + '?v=' + V).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
  function load() {
    return ready || (ready = Promise.all([J('geo.json'), J('world.json'), J('art.json')]).then(([g, w, a]) => {
      art = a; C = w.map((r, i) => ({ i, c: r[0], n: r[1], reg: r[2], cap: r[3], capAt: r[4], lang: r[5], cur: r[6], tz: r[7], pop: r[8], popY: r[9], area: r[10], lat: r[11], lng: r[12], col: PAL[(r[13] || 1) - 1] || PAL[0], desc: r[14], spots: (r[15] || []).map(s => ({ n: s[0], lat: s[1], lng: s[2], d: s[3], c: r[0] })) }));
      C.forEach(c => { by[c.c] = c; }); buildShapes(g); return C;
    }).catch(e => { ready = null; throw e; }));
  }
  function dec(s) {   // 差分の文字列 → [経度,緯度]…（度）
    let i = 0, x = 0, y = 0; const o = [];
    while (i < s.length) { for (let k = 0; k < 2; k++) { let r = 0, h = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << h; h += 5; } while (b >= 32); const d = r & 1 ? ~(r >> 1) : r >> 1; if (k) y += d; else x += d; } o.push([x / 100, y / 100]); }
    return o;
  }
  const PX = (lng, lat) => { const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180); return [(lng + 180) / 360 * 256, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256]; };   // 縮尺0のときの位置（世界＝256px）
  function buildShapes(g) {
    const A = g.a.map(dec), P = A.map(l => l.map(p => PX(p[0], p[1])));
    Object.keys(g.g).forEach(code => {
      const fill = new Path2D(), line = new Path2D(), rings = []; let bb = [1e9, 1e9, -1e9, -1e9];
      g.g[code].forEach(poly => poly.forEach(r => {
        const pts = [], ll = [];
        r.forEach(a => { const rev = a < 0, q = rev ? P[~a].slice().reverse() : P[a], d = rev ? A[~a].slice().reverse() : A[a]; for (let i = 0; i < q.length - 1; i++) { pts.push(q[i]); ll.push(d[i]); } });
        if (pts.length < 3) return;
        const b = [1e9, 1e9, -1e9, -1e9];
        pts.forEach((p, i) => { if (i) fill.lineTo(p[0], p[1]); else fill.moveTo(p[0], p[1]); b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); });
        fill.closePath();
        // ふちの線：経度180度で切れている所と、南極の下の端には引かない
        const edge = (p, q) => (Math.abs(p[0] - q[0]) < .01 && (p[0] < .02 || p[0] > 255.98)) || (p[1] > 255 && q[1] > 255);
        let pen = false; for (let i = 0; i <= pts.length; i++) { const p = pts[i % pts.length], q = pts[(i + pts.length - 1) % pts.length]; if (i && edge(q, p)) { pen = false; } if (!pen) { line.moveTo(p[0], p[1]); pen = true; } else line.lineTo(p[0], p[1]); }
        rings.push({ p: pts, b }); bb = [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])];
      }));
      // いちばん大きい島・陸地の範囲（検索で選んだときに合わせる）
      const main = rings.slice().sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]))[0];
      shapes[code] = { fill, line, rings, bb, main: main ? main.b : null };
    });
  }
  function hit(lat, lng) {   // 押した所の国。海なら null
    lng = ((lng + 180) % 360 + 360) % 360 - 180; const [x, y] = PX(lng, lat);
    for (const c of C) {
      const s = shapes[c.c]; if (!s || x < s.bb[0] || x > s.bb[2] || y < s.bb[1] || y > s.bb[3]) continue;
      let on = false;
      for (const r of s.rings) { if (x < r.b[0] || x > r.b[2] || y < r.b[1] || y > r.b[3]) continue; const p = r.p; for (let i = 0, j = p.length - 1; i < p.length; j = i++)if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; }
      if (on) return c;
    }
    return null;
  }

  // ---------- イラスト地図の面（256pxのタイルに、国の形を自分で描く） ----------
  const illust = () => baseType === 'illust';
  const paperA = z => z <= 5 ? 1 : z === 6 ? .62 : z === 7 ? .34 : 0;   // 近づくほど薄くして、Google の道路と地名に任せる
  function paint(cv) {
    const { x, y, z } = cv.__t, dpr = cv.width / 256, g = cv.getContext('2d'), k = 1 << z, a = illust() ? paperA(z) : 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    if (!a && !sel) return;
    const n = 1 << z, X = ((x % n) + n) % n, x0 = X * 256 / k, y0 = y * 256 / k, w = 256 / k, m = 3 / k;
    const near = b => b[2] >= x0 - m && b[0] <= x0 + w + m && b[3] >= y0 - m && b[1] <= y0 + w + m;
    g.setTransform(k * dpr, 0, 0, k * dpr, -X * 256 * dpr, -y * 256 * dpr); g.lineJoin = 'round'; g.lineCap = 'round';
    if (a) {
      const L = C.filter(c => shapes[c.c] && near(shapes[c.c].bb)); g.globalAlpha = a;
      if (z <= 5) { g.strokeStyle = 'rgba(122,178,204,.55)'; g.lineWidth = (z < 4 ? 4 : 5.5) / k; L.forEach(c => g.stroke(shapes[c.c].line)); }   // 海ぎわの影
      L.forEach(c => { g.fillStyle = c.col; g.fill(shapes[c.c].fill, 'evenodd'); });
      g.strokeStyle = '#fff'; g.lineWidth = (z < 3 ? .8 : z < 5 ? 1.3 : 1.8) / k; L.forEach(c => g.stroke(shapes[c.c].line));
    }
    const s = sel && shapes[sel.c];
    if (s && near(s.bb)) {
      g.globalAlpha = illust() ? (z <= 5 ? .5 : .2) : .16; g.fillStyle = '#ff8f3c'; g.fill(s.fill, 'evenodd');
      g.globalAlpha = 1; g.strokeStyle = '#e8590c'; g.lineWidth = (z < 4 ? 1.8 : 2.4) / k; g.stroke(s.line);
    }
  }
  function mapLayer() {
    return {
      tileSize: new google.maps.Size(256, 256), name: 'world', alt: '', maxZoom: 22, minZoom: 0,
      getTile(co, z, doc) {
        const cv = doc.createElement('canvas'), d = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1))); cv.style.width = cv.style.height = '256px'; cv.width = cv.height = 256 * d;
        cv.__t = { x: co.x, y: co.y, z }; tiles.add(cv); if (co.y >= 0 && co.y < 1 << z) paint(cv); return cv;
      },
      releaseTile(cv) { tiles.delete(cv); }
    };
  }
  function repaint() { tiles.forEach(cv => { if (cv.__t.y >= 0 && cv.__t.y < 1 << cv.__t.z) paint(cv); }); }

  // ---------- 地図の上の絵・国旗・首都・観光地 ----------
  const svgUrl = (inner, w) => 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + w + '" viewBox="0 0 100 100">' + inner + '</svg>');
  const flag = c => 'world/flag/' + c.toLowerCase() + '.webp';
  const STAR = '<path d="M50 6 63 37l33 3-25 22 8 33-29-18-29 18 8-33L4 40l33-3z" fill="#f5b301" stroke="#fff" stroke-width="9" stroke-linejoin="round" paint-order="stroke"/><path d="M50 6 63 37l33 3-25 22 8 33-29-18-29 18 8-33L4 40l33-3z" fill="#f5b301" stroke="#9a6b00" stroke-width="3" stroke-linejoin="round"/>';
  const PIN = (t, on) => '<path d="M50 97C38 76 18 62 18 38a32 32 0 0 1 64 0c0 24-20 38-32 59z" fill="' + (on ? '#e8590c' : '#0c8599') + '" stroke="#fff" stroke-width="6"/>' + (t ? '<text x="50" y="52" font-size="40" font-weight="700" fill="#fff" text-anchor="middle" font-family="-apple-system,Hiragino Sans,Noto Sans JP,sans-serif">' + t + '</text>' : '<path d="M28 40h44M34 40v14M50 40v14M66 40v14M30 56h40M50 22l22 14H28z" stroke="#fff" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round" transform="translate(9 7) scale(.82)"/>');
  const SEAART = [['_whale', 8, -146, 58], ['_whale', -30, -22, 46], ['_ship', 32, -42, 50], ['_ship', -18, 78, 46], ['_turtle', 2, 66, 34], ['_turtle', -26, -108, 38], ['_rose', -47, -128, 66], ['_whale', 40, 172, 44], ['_ship', -52, 18, 44]];
  const rank = c => Math.log10((c.area || 1) + 1) + Math.log10((c.pop || 1) + 1) * .8 + (art[c.c] ? 2.2 : 0) + (c.c === 'JP' ? 20 : 0);
  const base = c => c.area > 3e6 ? 74 : c.area > 1e6 ? 60 : c.area > 4e5 ? 52 : c.area > 1.5e5 ? 46 : c.area > 5e4 ? 40 : 34;
  const zk = z => [.5, .5, .62, .86, 1.05, 1.28, 1.5][Math.min(6, Math.max(0, z))];
  function build() {
    if (items.length) return;
    C.forEach(c => {
      if (art[c.c]) items.push({ t: 'art', c, lat: c.lat, lng: c.lng, p: rank(c), z0: 2, z1: 6, on: () => st.art });
      else items.push({ t: 'flag', c, lat: c.lat, lng: c.lng, p: rank(c), z0: c.desc ? 3 : 5, z1: 8, on: () => st.art });
      if (c.capAt && c.cap) items.push({ t: 'cap', c, lat: c.capAt[0], lng: c.capAt[1], p: 3 + rank(c) / 100, z0: 5, z1: 22, on: () => st.cap });
      c.spots.forEach((s, i) => items.push({ t: 'spot', c, s, i, lat: s.lat, lng: s.lng, p: 5 + rank(c) / 100 - i / 1000, z0: 5, z1: 22, on: () => st.spot }));
    });
    SEAART.forEach((a, i) => { if (art[a[0]]) items.push({ t: 'sea', art: a[0], w: a[3], lat: a[1], lng: a[2], p: -1 - i / 10, z0: 2, z1: 5, on: () => st.art && illust() }); });
    items.forEach(i => { const p = PX(i.lng, i.lat); i.x = p[0]; i.y = p[1]; });
  }
  function look(i, z, bare) { const L = look0(i, z); if (bare && L.lab) { L.lab = ''; L.k += '-'; } return L; }
  function look0(i, z) {   // そのときの大きさ・画像・文字（k が同じなら作り直さない）
    const S = (w, h) => new google.maps.Size(w, h), P = (x, y) => new google.maps.Point(x, y), on = sel === i.c && !!sel;
    if (i.t === 'art') { const w = Math.round(base(i.c) * zk(z)), f = z >= 3 || i.c.area > 3e6; return { k: 'a' + w + f + on, w, h: w, lab: f ? i.c.n : '', ay: .5, icon: () => ({ url: svgUrl(art[i.c.c], w * 2), scaledSize: S(w, w), anchor: P(w / 2, w / 2), labelOrigin: P(w / 2, w + 8) }), cls: 'wm-lab' + (on ? ' on' : ''), zi: 40 + Math.round(rank(i.c)) }; }
    if (i.t === 'flag') { const w = z >= 6 ? 30 : z >= 5 ? 27 : 23, h = Math.round(w * .66); return { k: 'f' + w + on, w, h, lab: i.c.n, ay: .5, icon: () => ({ url: flag(i.c.c), scaledSize: S(w, h), anchor: P(w / 2, h / 2), labelOrigin: P(w / 2, h + 8) }), cls: 'wm-lab' + (on ? ' on' : ''), zi: 30 }; }
    if (i.t === 'cap') { const w = z >= 7 ? 22 : 18; return { k: 'c' + w + illust(), w, h: w, lab: illust() && z < 9 ? i.c.cap : '', ay: .5, icon: () => ({ url: svgUrl(STAR, w * 2), scaledSize: S(w, w), anchor: P(w / 2, w / 2), labelOrigin: P(w / 2, w + 7) }), cls: 'wm-lab sm', zi: 60 }; }
    if (i.t === 'spot') { const w = on ? 32 : z >= 7 ? 28 : 24, lb = z >= 7 || on; return { k: 's' + w + on + lb, w, h: w, lab: lb ? i.s.n : '', ay: .97, icon: () => ({ url: svgUrl(PIN(on ? i.i + 1 : '', on), w * 2), scaledSize: S(w, w), anchor: P(w / 2, w * .97), labelOrigin: P(w / 2, w + 7) }), cls: 'wm-lab sp', zi: on ? 90 : 70 }; }
    const w = Math.round(i.w * zk(z)); return { k: 'w' + w, w, h: w, lab: '', ay: .5, icon: () => ({ url: svgUrl(art[i.art], w * 2), scaledSize: S(w, w), anchor: P(w / 2, w / 2) }), zi: 5 };
  }
  function sync() {
    if (!map || !items.length) return; const z = Math.round(map.getZoom() || 3), b = map.getBounds(); if (!b) return;
    const k = Math.pow(2, z), W = 256 * k, ne = b.getNorthEast(), sw = b.getSouthWest(), c0 = PX(map.getCenter().lng(), 0)[0] * k, half = Math.min(W / 2, map.getDiv().offsetWidth / 2) + 60, yT = PX(0, ne.lat())[1] * k - 60, yB = PX(0, sw.lat())[1] * k + 60, used = [];
    const mine = i => sel && i.c === sel && (i.t === 'spot' || i.t === 'cap');
    const list = items.map(i => {
      if (!i.on() || !(z >= i.z0 && z <= i.z1 || mine(i) && z >= 3)) return { i };
      let x = i.x * k - c0; x = ((x + W / 2) % W + W) % W - W / 2; const y = i.y * k; if (Math.abs(x) > half || y < yT || y > yB) return { i };
      return { i, x, y, p: mine(i) ? 1000 + i.p : sel && i.c === sel ? 900 : i.p, L: look(i, z) };
    });
    list.filter(o => o.L).sort((a, b) => b.p - a.p).forEach(o => {   // 大事なものから置き、重なるものは出さない（近づくと出てくる）
      const box = L => { const tw = L.lab ? [...L.lab].reduce((a, ch) => a + (ch.charCodeAt(0) < 256 ? 6 : 11), 0) : 0, hw = Math.max(L.w * .8, tw) / 2, y0 = o.y - L.h * L.ay; return [o.x - hw, y0 + L.h * .08, o.x + hw, y0 + L.h * .92 + (L.lab ? 14 : 0)]; }, bad = r => used.some(u => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]);
      let r = box(o.L); if (bad(r)) { if (o.p < 900) return; o.L = look(o.i, z, true); r = box(o.L); }   // 選んだ国の観光地と首都は必ず出す。重なるときは名前だけ省く
      used.push(r); o.ok = 1;
    });
    list.forEach(({ i, L, ok }) => {
      if (!ok) { if (i.m && i.vis) { i.m.setMap(null); i.vis = false; } return; }
      if (!i.m) { i.m = new google.maps.Marker({ position: { lat: i.lat, lng: i.lng }, map: null, clickable: i.t !== 'sea', optimized: false }); if (i.t !== 'sea') i.m.addListener('click', () => click(i)); }
      if (i.k !== L.k) { i.k = L.k; i.m.setIcon(L.icon()); i.m.setLabel(L.lab ? { text: L.lab, className: L.cls, color: '#3b3226', fontSize: i.t === 'art' || i.t === 'flag' ? '11.5px' : '10.5px', fontWeight: '700' } : null); i.m.setZIndex(L.zi); i.m.setTitle(i.t === 'sea' ? '' : i.s ? i.s.n : i.t === 'cap' ? i.c.cap : i.c.n); }
      if (!i.vis) { i.m.setMap(map); i.vis = true; }
    });
  }
  function click(i) {
    if (i.t === 'spot') { if (sel !== i.c) pick(i.c, { keep: true }); openInfo(i.m, spotHtml(i.s)); if (!$('wmPanel').classList.contains('open')) return; if (isSp()) fold(true); }
    else if (i.t === 'cap') { if (sel !== i.c) pick(i.c, { keep: true }); openInfo(i.m, placeHtml(i.c.cap, i.c.n + 'の首都', '', i.lat, i.lng)); if (isSp()) fold(true); }
    else pick(i.c);
  }
  function placeHtml(n, sub, d, lat, lng) {
    const q = encodeURIComponent(n), es = encodeURIComponent(sub);
    return `<div class="popup"><h3>${esc(n)}</h3><div class="meta">${esc(sub)}</div>${d ? `<div class="meta" style="margin-top:4px;line-height:1.6;">${esc(d)}</div>` : ''}${routeActionsHtml(lat, lng, n)}<div class="links"><button class="dest keep-pin" onclick="window.keepPin(${lat},${lng},'${q}','${es}')">ピンを残す</button>${circleIsoBtns(lat, lng, n)}<a class="official" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(n + (sub && !sub.includes('首都') ? ' ' + sub : ''))}">詳細</a></div></div>`;
  }
  const spotHtml = s => placeHtml(s.n, by[s.c].n, s.d, s.lat, s.lng);

  // ---------- 国の情報 ----------
  const num = n => Math.round(n).toLocaleString('ja-JP');
  function popText(n) { if (!n) return '—'; if (n < 1e4) return num(n) + '人'; const o = Math.floor(n / 1e8), m = Math.floor(n % 1e8 / 1e4); return '約' + (o ? num(o) + '億' : '') + (m ? num(m) + '万' : '') + '人'; }
  const popKnown = c => c.pop || c.reg === '南極' ? popText(c.pop) : 'データなし';
  function areaText(a, code) {
    if (!a) return '—'; const r = a / 377969, t = num(a) + 'km²'; if (code === 'JP') return t;
    if (r >= 1.5) return t + '<small>日本の約' + (r >= 10 ? num(r) : +r.toFixed(1)) + '倍</small>'; if (r > .75) return t + '<small>日本と同じくらい</small>'; const d = 1 / r; return d > 200 ? t : t + '<small>日本の約' + (d < 10 ? +d.toFixed(1) : num(d)) + '分の1</small>';
  }
  function clock(tz) {
    if (!tz) return '—'; try {
      const d = new Date(), f = z => new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d).reduce((a, p) => (a[p.type] = +p.value, a), {});
      const a = f(tz), j = f('Asia/Tokyo'), ms = p => Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute), df = Math.round((ms(a) - ms(j)) / 6e4), ab = Math.abs(df), h = Math.floor(ab / 60), m = ab % 60;
      return a.month + '/' + a.day + ' ' + a.hour + ':' + String(a.minute).padStart(2, '0') + '<small>' + (df ? '日本より' + (h ? h + '時間' : '') + (m ? m + '分' : '') + (df > 0 ? '進んでいる' : '遅れている') : '日本と同じ') + '</small>';
    } catch (e) { return '—'; }
  }
  function panel() {
    let p = $('wmPanel'); if (p) return p; p = document.createElement('div'); p.id = 'wmPanel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', '国の情報'); document.body.appendChild(p);
    p.addEventListener('click', e => {
      const t = e.target.closest('button,.wm-grab,.wm-h'); if (!t) return;
      if (t.classList.contains('wm-x')) return close(); if (t.dataset.s != null) return goSpot(+t.dataset.s);
      if (t.dataset.go === 'fit') return fit(sel); if (t.classList.contains('wm-grab') || t.classList.contains('wm-h')) { if (isSp()) fold(); }
    });
    setInterval(() => { const e = $('wmClock'); if (e && sel && p.classList.contains('open') && !document.hidden) e.innerHTML = clock(sel.tz); }, 20000);
    return p;
  }
  function draw(c) {
    const p = panel(), row = (k, v) => v && v !== '—' ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
    p.innerHTML = `<div class="wm-grab"></div><div class="wm-h"><img src="${flag(c.c)}" alt="${esc(c.n)}の旗"><div><b>${esc(c.n)}</b><small>${esc(c.reg)}</small></div><button type="button" class="wm-x" aria-label="閉じる">✕</button></div>
      <div class="wm-b">${c.desc ? `<p>${esc(c.desc)}</p>` : ''}<dl>${row('首都', esc(c.cap))}${row('人口', popKnown(c))}${row('面積', areaText(c.area, c.c))}${row('言語', esc(c.lang))}${row('通貨', esc(c.cur))}${c.tz ? `<div><dt>いま${c.cap ? '（首都）' : ''}</dt><dd id="wmClock">${clock(c.tz)}</dd></div>` : ''}</dl>
      ${c.spots.length ? `<div class="wm-t">観光地</div>${c.spots.map((s, i) => `<button type="button" class="wm-s" data-s="${i}"><i>${i + 1}</i><span><b>${esc(s.n)}</b><small>${esc(s.d)}</small></span></button>`).join('')}` : ''}
      <button type="button" class="wm-fit" data-go="fit">この国を大きく表示</button>${c.pop ? `<div class="wm-src">人口・面積：世界銀行ほか${c.popY ? '（人口は' + c.popY + '年）' : ''}</div>` : ''}</div>`;
    p.classList.add('open'); p.classList.remove('fold'); document.documentElement.classList.add('wm-open'); p.querySelector('.wm-b').scrollTop = 0;
  }
  function fold(on) { const p = $('wmPanel'); if (p) p.classList.toggle('fold', on == null ? undefined : on); }
  function close(quiet) { const p = $('wmPanel'); if (p) p.classList.remove('open', 'fold'); document.documentElement.classList.remove('wm-open'); if (sel) { sel = null; repaint(); if (!quiet) sync(); else setTimeout(sync, 0); } }
  function free() {   // 国の情報とボタンに隠れない余白
    const p = $('wmPanel'), o = p && p.classList.contains('open') ? p.getBoundingClientRect() : null, H = innerHeight;
    if (isSp()) return { top: 110, left: 24, right: 24, bottom: Math.max(90, o ? H - o.top + 16 : 0) };
    const r = visFitPad(60); return { top: 120, left: r.left || 60, right: o ? innerWidth - o.left + 24 : 90, bottom: 40 };
  }
  function pick(c, o) {
    o = o || {}; if (!c) return; if (sel === c && !o.fit) { close(); return; }
    sel = c; closeInfo(); if (activeTab && isSp()) setPlain(); draw(c); repaint(); sync(); if (o.fit) return fit(c); if (o.keep) return;
    // 押した国が、出てきた国の情報の下に隠れたら、見える所まで地図をずらす（国が大きくて入りきらないときは、名札が見える所まで）
    const z = map.getZoom(), k = Math.pow(2, z), W = 256 * k, ce = map.getCenter(), q = PX(ce.lng(), ce.lat()), d = map.getDiv().getBoundingClientRect(), f = free(), l = PX(c.lng, c.lat), R = innerWidth - f.right, B = innerHeight - f.bottom;
    let x = (l[0] - q[0]) * k; x = ((x + W / 2) % W + W) % W - W / 2 + d.left + d.width / 2; const y = (l[1] - q[1]) * k + d.top + d.height / 2, m = (shapes[c.c] || {}).main || [l[0], l[1], l[0], l[1]];
    const x1 = x + (m[0] - l[0]) * k, x2 = x + (m[2] - l[0]) * k, y1 = y + (m[1] - l[1]) * k, y2 = y + (m[3] - l[1]) * k, mv = (over, room, need) => Math.round(Math.max(0, need, Math.min(over, room)));
    const dx = mv(x2 - R, x1 - f.left, x - (R - 40)), dy = mv(y2 - B, y1 - f.top, y - (B - 50)); if (dx || dy) map.panBy(dx, dy);
  }
  function unPX(x, y) { const n = Math.PI - 2 * Math.PI * y / 256; return { lat: 180 / Math.PI * Math.atan(.5 * (Math.exp(n) - Math.exp(-n))), lng: x / 256 * 360 - 180 }; }
  function fit(c) {
    const s = shapes[c.c], b = s && s.main; if (!b || (b[2] - b[0]) < .05) { map.setZoom(9); map.panTo({ lat: c.lat, lng: c.lng }); return; }
    const a = unPX(b[0], b[3]), d = unPX(b[2], b[1]), B = new google.maps.LatLngBounds(a, d); map.fitBounds(B, free());
  }
  function goSpot(i) {
    const s = sel && sel.spots[i]; if (!s) return; if (isSp()) fold(true);
    if (map.getZoom() < 6) map.setZoom(6); const f = free(); map.panTo({ lat: s.lat, lng: s.lng }); map.panBy(isSp() ? 0 : Math.round((f.right - f.left) / 2), isSp() ? -70 : -100);   // 吹き出しがピンの上に出るので、少し下に置く
   
    const it = items.find(x => x.s === s); google.maps.event.addListenerOnce(map, 'idle', () => { sync(); if (it && it.m && it.vis) openInfo(it.m, spotHtml(s)); });
  }
  /** 地図を1回押したとき。ルート・到達圏・マップの編集では、地点を選ぶ操作のじゃまをしないように国を選ばない */
  function tap(e, had) {
    if (tapT) { clearTimeout(tapT); tapT = 0; return; } if (had || /^(route|iso|edit)$/.test(activeTab || '') || (activeTab && isSp()) || map.getZoom() > 8) return;
    const la = e.latLng.lat(), ln = e.latLng.lng(); tapT = setTimeout(() => { tapT = 0; if (!C.length) return; const c = hit(la, ln); if (c) { if (c !== sel) pick(c); else close(); } else if (sel) close(); }, 330);   // ダブルタップの拡大と見分ける
  }

  // ---------- 検索（国・首都・観光地・空港は内蔵のデータから。見つかれば Google には聞かない） ----------
  const nrm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 96)).replace(/[\s・,，、.．’'()（）「」=＝-]/g, '');
  const airs = () => airP || (airP = J('air.json').catch(e => { airP = null; return []; }));
  async function find(q) {
    await load(); const n = nrm(q); if (!n) return []; const A = await airs(), out = [];
    const sc = (t, w) => { const m = nrm(t); return !m ? 0 : m === n ? 100 + w : m.startsWith(n) ? 60 + w : n.length > 1 && m.includes(n) ? 30 + w : 0; };
    C.forEach(c => { const s = sc(c.n, 9); if (s) out.push({ s, t: 'c', c, n: c.n, sub: '国・地域（' + c.reg + '）' }); if (c.cap && c.capAt && c.cap !== c.n) { const k = sc(c.cap, 7); if (k) out.push({ s: k, t: 'p', c, n: c.cap, sub: c.n + 'の首都', lat: c.capAt[0], lng: c.capAt[1] }); } c.spots.forEach(p => { const k = sc(p.n, 5); if (k) out.push({ s: k, t: 's', c, p, n: p.n, sub: c.n + 'の観光地', lat: p.lat, lng: p.lng }); }); });
    A.forEach(a => { const k = Math.max(a[4] && a[4].toLowerCase() === q.trim().toLowerCase() ? 108 : 0, sc(a[0], a[3] === 1 ? 4 : 2)); if (k) out.push({ s: k, t: 'a', n: a[0], sub: '空港（' + a[4] + '）' + (by[a[5]] ? '・' + by[a[5]].n : ''), lat: a[1], lng: a[2] }); });
    return out.sort((a, b) => b.s - a.s || a.n.length - b.n.length).slice(0, 8);
  }
  function go(r) {
    if (r.t === 'c') { pushSearchHist({ name: r.n, lat: r.c.lat, lng: r.c.lng, sub: r.sub }); if (activeTab) setPlain(); pick(r.c, { fit: true }); return; }
    if (r.t === 's') { pushSearchHist({ name: r.n, lat: r.lat, lng: r.lng, sub: r.sub }); if (activeTab) setPlain(); if (sel !== r.c) pick(r.c, { keep: true }); goSpot(r.c.spots.indexOf(r.p)); return; }
    topSelect({ name: r.n, lat: r.lat, lng: r.lng, sub: r.sub });
  }
  const G = q => '<span class="tr-ic"><svg class="svgi" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4.200-4.200"/></svg></span><span class="tr-tx"><b>「' + esc(q) + '」をほかの場所も探す</b><small>Google の検索を使います</small></span>';
  /** 上の検索バー。google()＝いつもの検索 */
  function search(q, box, google_) {
    box.classList.add('show'); box.innerHTML = '<div class="geo-load" style="padding:12px 14px;">検索中…</div>'; const cur = () => $('topSearch').value.trim() === q;
    find(q).catch(() => []).then(L => {
      if (!cur()) return; if (!L.length) return google_(); box.innerHTML = '';
      L.forEach(r => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tr-item'; b.innerHTML = '<span class="tr-ic">' + (r.t === 'c' ? '<img src="' + flag(r.c.c) + '" alt="" style="width:22px;border-radius:2px;">' : r.t === 'a' ? '空' : r.t === 'p' ? '都' : '景') + '</span><span class="tr-tx"><b>' + esc(r.n) + '</b><small>' + esc(r.sub) + '</small></span>'; b.onclick = () => { box.classList.remove('show'); go(r); }; box.appendChild(b); });
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tr-item'; b.innerHTML = G(q); b.onclick = e => { e.stopPropagation(); google_(); }; box.appendChild(b);
    });
  }
  /** ルートとカスタムの検索。地点（首都・観光地・空港）だけを返す */
  const local = q => find(q).then(L => L.filter(r => r.t !== 'c').map(r => ({ lat: r.lat, lng: r.lng, name: r.n, sub: r.sub, types: r.t === 'a' ? ['airport'] : ['tourist_attraction'] }))).catch(() => []);

  // ---------- カスタムタブ ----------
  function custom(box) {
    [['art', '国のイラストと国旗', '#f08c00'], ['cap', '首都', '#f5b301'], ['spot', '観光地', '#0c8599']].forEach(([k, n, col]) => { const l = document.createElement('label'); l.className = 'chk'; l.innerHTML = `<input type="checkbox" data-wm="${k}" ${st[k] ? 'checked' : ''}><span class="dot" style="background:${col}"></span>${n}`; l.querySelector('input').onchange = e => { st[k] = e.target.checked ? 1 : 0; save(); sync(); }; box.appendChild(l); });
  }

  // ---------- 地図の色 ----------
  const off = f => ({ featureType: f, stylers: [{ visibility: 'off' }] });
  const FAR = [{ elementType: 'labels', stylers: [{ visibility: 'off' }] }, off('administrative'), off('road'), off('transit'), off('poi'), { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f1ead6' }] }, { featureType: 'water', elementType: 'geometry', stylers: [{ color: SEA }] }];
  const NEAR = [off('poi'), off('transit'), { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f7f1e1' }] }, { featureType: 'water', elementType: 'geometry', stylers: [{ color: SEA }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#5b4f3f' }] }, { elementType: 'labels.text.stroke', stylers: [{ color: '#fffaf0' }, { weight: 3 }] }, { featureType: 'administrative.country', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    { featureType: 'administrative.country', elementType: 'geometry.stroke', stylers: [{ color: '#c9ae86' }, { weight: 1.4 }] }, { featureType: 'administrative.province', elementType: 'geometry.stroke', stylers: [{ color: '#dccdb0' }] },
    { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] }, { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#ffffff' }] }, { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#e4d8c0' }] }, { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#fbd8a0' }] }, { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#e3b872' }] }];
  const isFar = () => (map && map.getZoom() || 3) < 7;
  let far = true;
  const styles = () => (far = isFar()) ? FAR : NEAR;

  // ---------- 起動 ----------
  let booted = false;
  function boot() {
    if (booted) return; booted = true; panel();
    load().then(() => {
      build(); layer = mapLayer(); map.overlayMapTypes.insertAt(0, layer); map.addListener('idle', sync); map.addListener('zoom_changed', () => { if (illust() && isFar() !== far) applyMapStyles(); }); sync();
      const f = new Image(); f.src = flag('JP');
    }).catch(e => { console.warn('世界地図', e); booted = false; showStatus('国のデータを読み込めませんでした。通信を確かめて、開き直してください', false); hideStatusLater(); });
  }
  window.worldMap = { boot, tap, search, local, custom, styles, close: () => close(true), pick: code => load().then(() => pick(by[code], { fit: true })), retone() { repaint(); sync(); }, attr: () => '国の形: Natural Earth・国旗: flagcdn.com', sea: SEA, _: { hit, find, get sel() { return sel; }, get items() { return items; }, C: () => C } };
})();
