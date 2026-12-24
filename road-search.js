// 道路の検索と強調表示（ドライブ版）
// 検索バーで高速道路・国道・県道・通りの名前を探し、その道路全体を細い線で塗る。検索した直後は仮表示で、「地図に残す」を押したものだけが残る。
// 高速道路・国道・県道・主なバイパス・観光道路・街道や通りは内蔵の線（roads/・tools/build-roads.py で作る）。それ以外の通りは、選んだときに OpenStreetMap から取り寄せる。
(function () {
  'use strict';
  const KEY = 'tabi_roads', COL = '#e03131', VER = 1, W = 2.6;
  const KIND = { e: '高速道路・自動車専用道路', g: '都市高速', x: '高速道路の番号', n: '国道', s: '観光道路', b: 'バイパス・国道の区間', t: '街道・通り', p: '都道府県道・市道', l: '通り' };
  const ICON = '<svg class="svgi" viewBox="0 0 24 24"><path d="M8.5 3 4 21M15.5 3 20 21M12 4v2.6M12 10.7v2.6M12 17.4V20"/></svg>';
  const TRASH = '<svg class="svgi" viewBox="0 0 24 24"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/><path d="M10 11v6M14 11v6"/></svg>';
  const $ = id => document.getElementById(id), esc = s => escapeHtml(s == null ? '' : s);
  let idx = null, idxP = null, temp = null, kept = [], tok = 0, anchor = null; const files = {};

  // ---------- データ ----------
  const loadIdx = () => idxP || (idxP = fetch('roads/index.json?v=' + VER).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    const mk = (n, al, k, la, lo, area, x) => Object.assign({ n, al: al ? al.split('|') : [], k, lat: la, lng: lo, area: area || '', q: norm(n), qa: (al ? al.split('|') : []).map(norm) }, x);
    idx = d.roads.map(r => mk(r[0], r[1], r[2], r[5], r[6], r[7], { f: r[3], i: r[4] })).concat(d.pref.map(r => mk(r[0], r[1], 'p', r[4], r[5], r[6], { f: r[2], i: r[3] })));
    return idx;
  }).catch(e => { idxP = null; throw e; }));
  const loadFile = f => files[f] || (files[f] = fetch('roads/g' + String(f).padStart(2, '0') + '.json?v=' + VER).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete files[f]; throw e; }));
  function dec(s) { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, h = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << h; h += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push({ lat: a / 1e5, lng: b / 1e5 }); } return o; }
  function enc(p) { let s = '', a = 0, b = 0; const w = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } s += String.fromCharCode(v + 63); }; p.forEach(q => { const x = Math.round(q.lat * 1e5), y = Math.round(q.lng * 1e5); w(x - a); w(y - b); a = x; b = y; }); return s; }
  /** 端がつながる線をまとめ、約10m以内のずれで点を減らす */
  function join(ws) {
    const key = p => p.lat.toFixed(6) + ',' + p.lng.toFixed(6), at = {}, used = new Set(), out = [];
    ws.forEach((g, i) => { [g[0], g[g.length - 1]].forEach(p => (at[key(p)] = at[key(p)] || []).push(i)); });
    const grow = p => { for (;;) { const e = key(p[p.length - 1]), j = (at[e] || []).find(i => !used.has(i)); if (j == null) return p; used.add(j); const g = ws[j]; p = p.concat((key(g[0]) === e ? g : g.slice().reverse()).slice(1)); } };
    ws.forEach((g, i) => { if (used.has(i)) return; used.add(i); out.push(thin(grow(grow(g.slice()).reverse()))); });
    return out;
  }
  function thin(p) {
    if (p.length < 3) return p; const k = Math.cos(p[0].lat * Math.PI / 180) * 111320, q = p.map(a => [a.lng * k, a.lat * 110574]), keep = new Set([0, p.length - 1]), st = [[0, p.length - 1]];
    while (st.length) { const [a, b] = st.pop(), dx = q[b][0] - q[a][0], dy = q[b][1] - q[a][1], L = dx * dx + dy * dy; let m = 100, mi = -1;
      for (let i = a + 1; i < b; i++) { const x = q[i][0] - q[a][0], y = q[i][1] - q[a][1], t = L ? Math.max(0, Math.min(1, (x * dx + y * dy) / L)) : 0, d = (x - t * dx) ** 2 + (y - t * dy) ** 2; if (d > m) { m = d; mi = i; } }
      if (mi > 0) { keep.add(mi); st.push([a, mi], [mi, b]); } }
    return p.filter((_, i) => keep.has(i));
  }
  /** 同じ名前の通りが各地にあるとき、at にいちばん近い、ひと続きのものだけを選ぶ */
  function nearest(ws, at) {
    const S = 0.02, cell = {}, par = ws.map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    ws.forEach((g, i) => g.forEach(p => { const c = Math.floor(p.lat / S) + ',' + Math.floor(p.lng / S); if (cell[c] == null) cell[c] = i; else par[f(i)] = f(cell[c]); }));
    Object.keys(cell).forEach(c => { const [x, y] = c.split(',').map(Number); [[1, 0], [0, 1], [1, 1], [1, -1]].forEach(([a, b]) => { const j = cell[(x + a) + ',' + (y + b)]; if (j != null) par[f(j)] = f(cell[c]); }); });
    let best = null; ws.forEach((g, i) => g.forEach(p => { const d = (p.lat - at.lat) ** 2 + ((p.lng - at.lng) * .82) ** 2; if (!best || d < best[0]) best = [d, f(i)]; }));
    return best ? ws.filter((_, i) => f(i) === best[1]) : [];
  }
  const geo = g => (g || []).filter(Boolean).map(p => ({ lat: p.lat, lng: p.lon }));
  /** 道路の線を用意する。返すもの：符号化した線の並び */
  async function shape(it) {
    if (it.enc) return it.enc;
    if (it.f != null) return (await loadFile(it.f))[it.i];
    const el = await overpassFetch('way["highway"]["name"="' + it.n.replace(/["\\]/g, '') + '"](24,122,46,146);');
    let ws = nearest(el.map(w => geo(w.geometry)).filter(g => g.length > 1), it.at || { lat: map.getCenter().lat(), lng: map.getCenter().lng() });
    ws = ws.filter(g => g.length > 1); if (!ws.length) throw new Error('none');
    return it.enc = join(ws).filter(p => p.length > 1).map(enc);
  }

  // ---------- 名前で探す ----------
  function norm(s) {
    s = String(s || '').normalize('NFKC').replace(/[\s・･]/g, '').toUpperCase().replace(/ケ|ヶ|ｹ/g, 'ガ').replace(/首都高(?!速)/, '首都高速').replace(/阪高/, '阪神高速').replace(/^R(?=\d)/, '国道');
    return s.replace(/(国道|[都道府県]道)第?(\d+)号?線?$/, '$1$2号');
  }
  const short = n => n.replace(/自動車道$/, '道'), stem = n => n.replace(/(自動車道|高速道路|道路|街道|通り|通|道)$/, '');
  const ROADISH = /(道|道路|線|号|通り|通|街道|筋|坂|ライン|スカイ|バイパス|ハイウェイ|ウェイ|ターンパイク|高速|環状|高架)/;
  /** → {top:[…], more:[…], live:…}。top＝名前がはっきり合うもの、more＝途中まで合うもの（場所の候補のあとに出す） */
  function find(q) {
    const s = norm(q), top = [], more = [], c = map.getCenter(), near = r => (r.lat - c.lat()) ** 2 + ((r.lng - c.lng()) * .82) ** 2;
    if (s.length < 2) return { top, more };
    const num = s.match(/^(?:国道)?(\d{1,3})号?$/), pre = s.match(/^(.*?)([都道府県]道)(\d+)号(.*)$/), road = ROADISH.test(s), sc = [];
    idx.forEach(r => {
      let p = 0;
      if (num) p = r.k === 'n' && r.q === '国道' + num[1] + '号' ? 9 : 0;
      else if (pre) { if ([r.q, ...r.qa].some(n => { const m = n.match(/^(.*?)([都道府県]道)(\d+)号(.*)$/); return m && m[3] === pre[3] && (!pre[1] || m[1].startsWith(pre[1]) || (pre[1] + pre[2]).startsWith(m[1] + m[2])) && (pre[1] || pre[2] === '県道' ? true : m[2] === pre[2]) && m[4].includes(pre[4]); })) p = 8; }
      else if (r.q === s || r.qa.includes(s)) p = 9;
      else if (short(r.q) === s || r.q.replace(/^.+?[都道府県]道\d+号/, '') === s) p = 8;
      else if (stem(r.q) === s) p = 4;
      else if (r.q.startsWith(s) || r.qa.some(a => a.startsWith(s))) p = 3;
      else if (s.length > 2 && r.q.includes(s)) p = 2;
      if (p) sc.push([p, r]);
    });
    const ko = 'gexnsbtp', by = (a, b) => b[0] - a[0] || (a[0] < 8 || a[1].k !== b[1].k ? ko.indexOf(a[1].k) - ko.indexOf(b[1].k) : 0) || (a[1].n === b[1].n || a[1].k === 'p' ? near(a[1]) - near(b[1]) : a[1].n.length - b[1].n.length);
    sc.sort(by);
    const exact = sc.filter(x => x[0] >= 8), rest = sc.filter(x => x[0] < 8);
    top.push(...exact.slice(0, pre && !pre[1] ? 6 : 4).map(x => x[1]));
    (road && s.length > 2 ? top : more).push(...rest.slice(0, exact.length ? 2 : road ? 4 : 3).map(x => x[1]));
    const live = road && !num && !pre && !exact.length && s.length > 2 && /(道|道路|線|通り|通|街道|筋|坂|ライン|バイパス|ウェイ)$/.test(s) ? { n: String(q).normalize('NFKC').trim(), k: 'l', live: true } : null;
    return { top, more, live };
  }
  const subOf = it => it.live ? 'この名前の通りを探して塗る' : (KIND[it.k] || '道路') + (it.area ? '・' + it.area + '付近' : '');
  /** 検索の候補の行（top は上、more は下に足す） */
  async function rows(q) {
    try { await loadIdx(); } catch (e) { return { top: [], more: [] }; }
    const r = find(q), mk = it => { const b = document.createElement('button'); b.className = 'tr-item tr-road'; b.dataset.n = it.n; b.innerHTML = '<span class="tr-ic">' + ICON + '</span><span class="tr-tx"><b>' + esc(it.n) + '</b><small>' + esc(subOf(it)) + '</small></span>'; b.onclick = () => select(it); return b; };
    return { top: r.top.map(mk), more: r.more.concat(r.live ? [r.live] : []).map(mk) };
  }

  // ---------- 地図に描く ----------
  function lines(o, paths) {
    o.paths = paths; o.lines = paths.map(p => { const l = new google.maps.Polyline({ path: p, map: o.visible === false ? null : map, strokeColor: o.color, strokeOpacity: .95, strokeWeight: W, zIndex: 1 }); l.addListener('click', e => { popup(o, e.latLng); }); return l; });
  }
  /** 同じ所を通る道路の重なり順：短い（範囲のせまい）道路ほど上。E1 と東名・名神、首都高の全線と各路線など。
      順番を決めないと、読み込みが終わった順に重なり、開き直すたびに見える色が変わる。同じ長さなら、あとに残したほうが上。仮表示はいちばん上 */
  const lenOf = o => o.len != null ? o.len : (o.len = Math.round(o.paths.reduce((s, p) => { const k = Math.cos(p[0].lat * Math.PI / 180); for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].lat - p[i - 1].lat, (p[i].lng - p[i - 1].lng) * k) * 111; return s; }, 0)));
  function stack() {
    const a = kept.filter(o => o.paths && o.lines);
    a.map((o, i) => [lenOf(o), i, o]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).forEach((x, n) => x[2].lines.forEach(l => l.setOptions({ zIndex: 1 - (a.length - 1 - n) })));   // 差は整数で。小数だと、線の本数が多い道路が逆転する
    if (temp && temp.lines) temp.lines.forEach(l => l.setOptions({ zIndex: 2 }));
  }
  const wipe = o => { (o && o.lines || []).forEach(l => l.setMap(null)); if (o) o.lines = []; };
  function fit(o) { const b = new google.maps.LatLngBounds(); o.paths.forEach(p => p.forEach(q => b.extend(q))); if (!b.isEmpty()) map.fitBounds(b, visFitPad(50)); }
  /** 吹き出しを出す所：画面のまん中にいちばん近い、道路の上の点 */
  function midPt(o) { const b = new google.maps.LatLngBounds(); o.paths.forEach(p => p.forEach(q => b.extend(q))); const c = b.getCenter(); let best = null; o.paths.forEach(p => p.forEach(q => { const d = (q.lat - c.lat()) ** 2 + (q.lng - c.lng()) ** 2; if (!best || d < best[0]) best = [d, q]; })); return best[1]; }
  function popup(o, ll) {
    if (anchor) anchor.setMap(null); anchor = new google.maps.Marker({ position: ll, map, opacity: 0, clickable: false, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 1 } });
    const t = o === temp, key = t ? "'t'" : o.id;
    openInfo(anchor, `<div class="popup rd-pop"><h3>${esc(o.n)}</h3><div class="meta">${esc((KIND[o.k] || '道路') + (o.area ? '・' + o.area + '付近' : ''))}</div>${t ? '<div class="meta rd-tmp">仮表示・地図には残りません</div>' : ''}<div class="links">${t ? '<button class="dest" onclick="roadSearch.keep()">地図に残す</button>' : ''}<button onclick="event.stopPropagation();roadSearch.pick(this,${key})"><i class="rd-dot" style="background:${o.color}"></i>色</button><button onclick="roadSearch.del(${key})">${t ? '消す' : '削除'}</button></div><div class="rd-src">線 © OpenStreetMap contributors</div></div>`);
  }
  async function select(it) {
    const box = $('topResults'); if (box) box.classList.remove('show');
    try { document.activeElement && document.activeElement.blur(); } catch (e) {}
    if (typeof touchDepTime === 'function') touchDepTime();
    const my = ++tok; removeTempPin(); clearTemp();
    const k0 = kept.find(k => k.n === it.n && k.area === (it.area || '') && k.paths);   // もう残してある道路なら、その線を見せる
    if (k0) { if (k0.visible === false) toggle(k0.id); fit(k0); popup(k0, midPt(k0)); return; }
    const say = () => showStatus('「' + it.n + '」を' + (it.f != null ? '読み込んでいます…' : '取り寄せています…'), true); say(); const tm = setInterval(() => my === tok ? say() : clearInterval(tm), 2500);   // 取り寄せが長いときも、案内を出したままにする
    try {
      if (it.live && !it.at) { const g = await geocodeItems(it.n).catch(() => []); const c = map.getCenter(); if (g[0] && map.getZoom() < 9) it.at = { lat: g[0].lat, lng: g[0].lng }; else it.at = { lat: c.lat(), lng: c.lng() }; }
      const e = await shape(it); clearInterval(tm); if (my !== tok) return;
      temp = { n: it.n, k: it.k, area: it.area || '', color: COL, src: it };
      lines(temp, e.map(dec)); stack(); hideStatus(); fit(temp);
      const p = midPt(temp); pushSearchHist({ name: it.n, lat: p.lat, lng: p.lng, sub: subOf(Object.assign({}, it, { live: false })), road: it.k, area: it.area || '' });
      const o = temp; let shown = false; const show = () => { if (!shown && o === temp) { shown = true; popup(o, p); } }; google.maps.event.addListenerOnce(map, 'idle', show); setTimeout(show, 1500); credit();
    } catch (e) {
      clearInterval(tm); if (my !== tok) return;
      showStatus(e.message === 'none' ? '「' + it.n + '」という道路が見つかりませんでした' : '道路の線を取り寄せられませんでした。少し待ってから、もう一度お試しください', false); hideStatusLater();
    }
  }
  const hideStatus = () => { const s = $('status'); if (s) s.classList.remove('show'); };
  const credit = () => { try { updateMapOverlayInfo(); } catch (e) {} };
  function clearTemp() { if (!temp) return; wipe(temp); temp = null; if (anchor && curInfoMarker === anchor) closeInfo(); credit(); }
  /** 検索の履歴から選んだとき */
  async function fromHist(h) {
    try { await loadIdx(); } catch (e) {}
    const r = (idx || []).find(x => x.n === h.name && (x.area || '') === (h.area || '') && x.k === h.road);
    select(r || { n: h.name, k: h.road, area: h.area, live: true, at: { lat: h.lat, lng: h.lng } });
  }

  // ---------- 残した道路 ----------
  const plain = o => { const r = { id: o.id, n: o.n, k: o.k, area: o.area, color: o.color, visible: o.visible !== false }; if (!(o.src && o.src.f != null)) r.enc = (o.src && o.src.enc) || o.enc; return r; };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(kept.map(plain))); return true; } catch (e) { return false; } }
  const after = () => { renderLayerPanel(); credit(); };
  function keep() {
    if (!temp) return; const o = temp; temp = null; o.id = Date.now(); o.visible = true; kept.push(o);
    if (!save()) { kept.pop(); temp = o; showStatus('保存容量が足りないため、残せませんでした。不要なルートやレイヤーを消してからお試しください', false); hideStatusLater(); return; }
    stack(); closeInfo(); after(); showStatus('「' + o.n + '」を地図に残しました（レイヤーから表示の切り替え・色の変更・削除ができます）', false); hideStatusLater();
  }
  const get = id => id === 't' ? temp : kept.find(k => k.id === +id);
  function paint(o, c) { o.color = c; (o.lines || []).forEach(l => l.setOptions({ strokeColor: c })); if (o === temp) return;
    const ok = save(); after(); if (!ok) { showStatus('保存容量が足りないため、色を保存できませんでした。不要なルートやレイヤーを消してからお試しください', false); hideStatusLater(); } }
  function pick(btn, id) { const o = get(id); if (o) openColorPalette(btn, o.color, c => { paint(o, c); const d = btn.querySelector('.rd-dot') || btn; d.style.background = c; }); }
  function del(id) { const o = get(id); if (!o) return; if (anchor && curInfoMarker === anchor) closeInfo(); if (o === temp) return clearTemp(); wipe(o); kept.splice(kept.indexOf(o), 1); save(); after(); }
  function toggle(id) { const o = get(id); if (!o) return; o.visible = o.visible === false; (o.lines || []).forEach(l => l.setMap(o.visible ? map : null)); if (!o.visible && anchor && curInfoMarker === anchor) closeInfo(); save(); after(); }
  /** 「消去」ボタン：仮表示も、地図に残した道路もすべて消す */
  function clearAll() { if (anchor && curInfoMarker === anchor) closeInfo(); kept.forEach(wipe); kept = []; clearTemp(); save(); after(); }
  async function load(a, first) {
    kept.forEach(wipe); kept = (a || []).filter(r => r && r.n).map((r, i) => ({ id: r.id || Date.now() + i, n: r.n, k: r.k, area: r.area || '', color: r.color || COL, visible: r.visible !== false, enc: r.enc }));
    if (!first) save(); if (!kept.length) return after();
    try {
      if (kept.some(o => !o.enc)) await loadIdx();
      await Promise.all(kept.map(async o => { const it = o.enc ? { enc: o.enc } : idx.find(x => x.n === o.n && x.area === o.area && x.f != null); if (!it) return; o.src = it; const e = await shape(it); if (kept.includes(o) && !o.lines) { lines(o, e.map(dec)); stack(); } }));
    } catch (e) {}
    after();
  }
  function layerHtml() {
    return kept.map(o => `<div class="ly-item"><span class="ly-sw rd-sw${o.visible !== false ? ' on' : ''}" data-id="${o.id}" style="border:1px solid ${o.color};"></span><span class="ly-name rd-go" data-id="${o.id}">${esc(o.n)}<br><small style="color:var(--muted);font-weight:500;">${esc((KIND[o.k] || '道路') + (o.area ? '・' + o.area + '付近' : ''))}</small></span><button class="ly-color rd-col" data-id="${o.id}" style="background:${o.color};" title="道路の色を変更"></button><button class="ly-del rd-del" data-id="${o.id}" title="この道路を削除">${TRASH}</button></div>`).join('');
  }
  function layerBind(list) {
    const on = (c, f) => list.querySelectorAll(c).forEach(b => b.onclick = e => { e.stopPropagation(); f(b, +b.dataset.id); });
    on('.rd-sw', (b, id) => toggle(id)); on('.rd-del', (b, id) => del(id)); on('.rd-col', (b, id) => pick(b, id));
    on('.rd-go', (b, id) => { const o = get(id); if (o && o.paths) { if (o.visible === false) toggle(id); fit(o); } });
  }

  const css = document.createElement('style');
  css.textContent = '.rd-go{cursor:pointer;}.rd-dot{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px;vertical-align:-1px;}.popup .rd-tmp{color:var(--muted);font-size:11px;}.rd-src{margin-top:8px;font-size:10px;color:#7b8794;}html:not(.fest) .tr-road .tr-ic{color:#e03131;}.tr-road .tr-ic .svgi{width:17px;height:17px;}';
  document.head.appendChild(css);
  window.roadSearch = {
    rows, select, fromHist, keep, pick, del, clearTemp, clearAll, layerHtml, layerBind, load, ready: loadIdx,
    count: () => kept.length, serialize: () => kept.map(plain), restore() { let a = []; try { a = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) {} if (a.length) load(a, true); },
    attr: () => temp || kept.some(o => o.visible !== false) ? '道路の線: © OpenStreetMap contributors' : '',
    exportList: () => kept.concat(temp ? [temp] : []).map(o => ({ name: o.n + (o === temp ? '（仮表示）' : ''), objs: o.lines || [] })),
    _find: find, _temp: () => temp, _kept: () => kept,
  };
})();
