/* たびマップ カスタムの中の画面：「距離円の設定」（window.customEx）・「ハイライト表示」（window.prefHl）と、PCのピンの右クリックメニュー（window.pinMenu）
   どれも内蔵のデータと端末の中だけで動く（費用のかかるサービスは呼ばない） */
(function () {
  'use strict';
  if (FEST || RAIL) return;
  const $ = id => document.getElementById(id), esc = escapeHtml;
  const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 残せないときは、この画面のあいだだけ */ } };
  const el = (html, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; return d; };
  const say = t => { showStatus(t, false); hideStatusLater(); };

  // 押しているあいだ、くり返す（−・＋）
  function hold(b, f) {
    let t = null; const end = () => { clearTimeout(t); t = null; };
    b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); f(); const go = w => { t = setTimeout(() => { f(); go(60); }, w); }; go(420); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, end));
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', e => { if (!e.detail) f(); });   // キーボードで押したとき
  }

  /* ========== 距離円の設定 ========== */
  // 100m〜1kmは100mごと、1〜100kmは1kmごと、その先は10kmごと（いちばん大きい円は3,000km）
  const STEP = []; for (let m = 100; m < 1000; m += 100) STEP.push(m); for (let m = 1000; m <= 100000; m += 1000) STEP.push(m); for (let m = 110000; m <= 3000000; m += 10000) STEP.push(m);
  const nearI = m => STEP.reduce((b, s, i) => Math.abs(s - m) < Math.abs(STEP[b] - m) ? i : b, 0);
  const QUICK = [500, 1000, 3000, ...BUF_DEF, 200000, 300000, 500000];   // いつも並べておく距離
  const MAX = 20; let at = nearI(1000), nLine = 5;
  function setR(r) { r = bufClean(r); put('tabi_buf_r', bufIsDef(r) ? null : r); drawBuf(); }
  const chipsBuf = r => [...new Set(QUICK.concat(r))].sort((a, b) => a - b).map(m => `<button type="button" class="iso-chip${r.includes(m) ? ' on' : ''}" data-m="${m}" aria-pressed="${r.includes(m)}">${bufTxt(m)}</button>`).join('');
  let box = null;
  function buf(p) {
    box = el(`<div class="iso-head"><button type="button" class="cx-back">‹ カスタム</button><b>距離円の設定</b></div>
      <div class="iso-lab">描く円（押して選ぶ・外す）</div><div class="iso-row" id="cxR"></div>
      <div class="iso-lab">ほかの距離</div>
      <div class="cx-num"><button type="button" class="cx-stp" id="cxM" aria-label="小さく">−</button><input type="text" id="cxV" inputmode="decimal" autocomplete="off" aria-label="距離"><button type="button" class="cx-stp" id="cxP" aria-label="大きく">＋</button><input type="range" id="cxS" min="0" max="${STEP.length - 1}" step="1" aria-label="距離"></div>
      <div class="iso-row cx-act"><button type="button" class="iso-chip" id="cxAdd"></button></div>
      <div class="iso-row cx-act cx-iv"><span id="cxIvT"></span><select id="cxN" aria-label="円の本数">${[2, 3, 4, 5, 6, 8, 10, 15, 20].map(n => `<option value="${n}"${n === nLine ? ' selected' : ''}>${n}本</option>`).join('')}</select><button type="button" class="iso-chip" id="cxIv">この間隔で並べる</button></div>
      <div class="iso-row cx-act" style="margin-top:12px;"><button type="button" class="iso-chip" id="cxNone">すべて外す</button><button type="button" class="iso-chip" id="cxDef">最初の設定に戻す</button></div>
      <button type="button" class="cx-main" id="cxUse">いま地図にある距離円も、この設定で描き直す</button>`, 'cx');
    p.appendChild(box);
    box.querySelector('.cx-back').onclick = () => customSubGo(null);
    $('cxR').onclick = e => { const b = e.target.closest('button'); if (!b) return; const m = +b.dataset.m, r = bufR(); if (r.includes(m)) return setR(r.filter(x => x !== m)); if (full(r)) return; setR(r.concat(m)); };
    const mv = d => { at = Math.max(0, Math.min(STEP.length - 1, at + d)); val(); };
    hold($('cxM'), () => mv(-1)); hold($('cxP'), () => mv(1));
    $('cxS').oninput = e => { at = +e.target.value; val(); };
    $('cxV').onchange = e => { const m = parse(e.target.value); if (m == null) say('「500m」「3km」のように入れてください'); else { at = nearI(m); } val(); };
    $('cxV').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
    $('cxV').onfocus = e => e.target.select();
    $('cxAdd').onclick = () => { const r = bufR(), m = STEP[at]; if (r.includes(m)) return say(bufTxt(m) + 'の円は、もう入っています'); if (full(r)) return; setR(r.concat(m)); };
    $('cxIv').onclick = () => { const s = STEP[at]; setR(Array.from({ length: nLine }, (_, i) => s * (i + 1)).filter(m => m <= 3e6)); };
    $('cxN').onchange = e => { nLine = +e.target.value; val(); };
    $('cxNone').onclick = () => setR([]);
    $('cxDef').onclick = () => { put('tabi_buf_r', null); drawBuf(); };
    $('cxUse').onclick = () => { const r = bufR(); if (!r.length) return; bufferLayers.forEach(b => { b.shapes.forEach(s => s.setMap(null)); b.r = r.slice(); b.shapes = bufShapes(b.center, b.r); if (!b.visible) b.shapes.forEach(s => s.setMap(null)); }); bufLabSync(); renderLayerPanel(); drawBuf(); say('距離円を描き直しました（' + bufList(r) + '）'); };
    drawBuf();
  }
  const full = r => { if (r.length < MAX) return false; say('円は' + MAX + '本までです。いらない円を外してください'); return true; };
  function parse(t) {   // 「500m」「3km」「3」（単位なしは km）
    const s = String(t).normalize('NFKC').replace(/[,\s]/g, '').toLowerCase(), x = /^(\d+(?:\.\d+)?)(km|キロ|m|メートル)?$/.exec(s); if (!x) return null;
    return Math.max(100, Math.min(3e6, x[1] * (x[2] === 'm' || x[2] === 'メートル' ? 1 : 1000)));
  }
  function val() {
    if (!$('cxV')) return; const m = STEP[at]; $('cxV').value = bufTxt(m); $('cxS').value = at; $('cxS').setAttribute('aria-valuetext', bufTxt(m));
    $('cxAdd').textContent = bufTxt(m) + 'の円を足す'; $('cxIvT').textContent = bufTxt(m) + 'ごとに';
  }
  function drawBuf() {
    if (!$('cxR')) return; const r = bufR(); $('cxR').innerHTML = chipsBuf(r); $('cxDef').disabled = bufIsDef(r); $('cxNone').disabled = !r.length;
    $('cxUse').style.display = r.length && bufferLayers.some(b => b.r.join() !== r.join()) ? '' : 'none'; val();
  }

  /* ========== 都道府県のハイライト ========== */
  const REG = [['北海道・東北', 1, 7], ['関東', 8, 14], ['中部', 15, 23], ['近畿', 24, 30], ['中国・四国', 31, 39], ['九州・沖縄', 40, 47]];
  const NM = '北海道 青森 岩手 宮城 秋田 山形 福島 茨城 栃木 群馬 埼玉 千葉 東京 神奈川 新潟 富山 石川 福井 山梨 長野 岐阜 静岡 愛知 三重 滋賀 京都 大阪 兵庫 奈良 和歌山 鳥取 島根 岡山 広島 山口 徳島 香川 愛媛 高知 福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄'.split(' ');
  const KEY = 'tabi_pref_hl', okB = b => b === 'auto' || b === 'dk' || b === 'lt' || /^#[0-9a-f]{6}$/i.test(b);
  // p＝{県の番号: 塗り方}、b＝いま選んでいる塗り方（auto＝地図に合わせる・dk＝暗く・lt＝明るく・#色）、o＝濃さ（%）、on＝表示
  function clean(v) {
    if (!v || typeof v !== 'object' || !v.p || typeof v.p !== 'object') return null; const p = {};
    for (let i = 1; i <= 47; i++) if (okB(v.p[i])) p[i] = v.p[i];
    if (!Object.keys(p).length) return null; const o = Math.round(+v.o); return { p, o: o >= 10 && o <= 90 ? o : 45 };
  }
  const S = { p: {}, b: 'auto', o: 45, on: true };
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v) { const c = clean(v); if (c) S.p = c.p; if (okB(v.b)) S.b = v.b; if (v.o >= 10 && v.o <= 90) S.o = Math.round(v.o); S.on = v.on !== false; } } catch (e) { /* こわれた控えは使わない */ }
  const save = () => put(KEY, S), nP = () => Object.keys(S.p).length;
  let layer = null, want = 0, hb = null;
  const isAir = () => baseType === 'sat';
  // 塗りの色と濃さ。白地図＝薄い灰色、標準・道路＝その県だけ少し暗く（暗い画面では明るく）
  function paint(b) {
    const f = S.o / 45, c = v => Math.min(.92, v * f), dark = mapIsDark();
    if (b === 'auto') return baseType === 'white' ? ['#868e96', c(.36)] : dark ? ['#ffffff', c(.2)] : ['#000000', c(.2)];
    if (b === 'dk') return ['#000000', c(dark ? .5 : .34)];
    if (b === 'lt') return ['#ffffff', c(dark ? .3 : .6)];
    return [b, c(.45)];
  }
  function sync() {
    const my = ++want; if (WORLD || !map || !window.google || !google.maps.Data) return;
    if (!nP() || !S.on || isAir()) { if (layer) layer.setMap(null); return; }
    ensureQuakeTopo().then(T => {
      if (my !== want) return;
      if (!layer) layer = new google.maps.Data(); else layer.forEach(f => layer.remove(f));
      layer.setStyle(f => { const [c, o] = paint(f.getProperty('b')); return { fillColor: c, fillOpacity: o, strokeColor: c, strokeOpacity: Math.min(1, o + .15), strokeWeight: 1, clickable: false, zIndex: 0 }; });
      T.features.forEach(f => { const b = S.p[f.properties.id]; if (b && f.geometry) layer.addGeoJson({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { b }, geometry: f.geometry }] }); });
      layer.setMap(map);
    }).catch(() => { if (my === want && hb) say('都道府県の形を読み込めませんでした。通信を確かめてください'); });
  }
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const prefAt = (lat, lng) => { const f = quakePrefTopo && quakePrefTopo.features.find(q => q.geometry && (q.geometry.type === 'Polygon' ? [q.geometry.coordinates] : q.geometry.coordinates).some(p => inRing(lng, lat, p[0]) && !p.slice(1).some(h => inRing(lng, lat, h)))); return f ? +f.properties.id : 0; };
  function changed() { save(); sync(); drawHl(); renderLayerPanel(); }
  function toggle(i) { if (S.p[i] === S.b) delete S.p[i]; else S.p[i] = S.b; S.on = true; changed(); }
  function tap(ll) { if (isAir()) return; ensureQuakeTopo().then(() => { const i = prefAt(ll.lat(), ll.lng()); if (i) toggle(i); }).catch(() => say('都道府県の形を読み込めませんでした。通信を確かめてください')); }
  function hl(p) {
    hb = el(`<div class="iso-head"><button type="button" class="cx-back">‹ カスタム</button><b>ハイライト表示</b></div>
      <div class="cx-note" id="hlAir">「航空」の地図では出ません。標準・道路・白地図に切り替えてください。</div>
      <div class="iso-lab">塗り方</div><div class="iso-row" id="hlB"></div>
      <label class="cx-dens"><span>濃さ</span><input type="range" id="hlO" min="10" max="90" step="5" value="${S.o}"><output id="hlOv"></output></label>
      <div class="iso-row cx-act"><button type="button" class="iso-chip" id="hlAll">塗ってある県を、この塗り方にする</button></div>
      <div class="iso-lab">都道府県（地図を押しても選べます）</div><div id="hlP"></div>
      <div class="iso-row cx-act" style="margin-top:10px;"><button type="button" class="iso-chip" id="hlNone">すべて消す</button></div>
      <div class="iso-src">都道府県の形: 国土地理院「地球地図日本」をもとに作成</div>`, 'cx');
    p.appendChild(hb);
    hb.querySelector('.cx-back').onclick = () => customSubGo(null);
    $('hlB').onclick = e => { const b = e.target.closest('button[data-b]'); if (!b) return; S.b = b.dataset.b; save(); drawHl(); };
    $('hlO').oninput = e => { S.o = +e.target.value; save(); $('hlOv').textContent = S.o + '%'; if (layer && layer.getMap()) layer.setStyle(layer.getStyle()); chipsHl(); };
    $('hlAll').onclick = () => { Object.keys(S.p).forEach(i => { S.p[i] = S.b; }); changed(); };
    $('hlP').onclick = e => {
      const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) return toggle(+b.dataset.i);
      const [, a, z] = REG[+b.dataset.r], ids = Array.from({ length: z - a + 1 }, (_, k) => a + k), all = ids.every(i => S.p[i] === S.b); ids.forEach(i => { if (all) delete S.p[i]; else S.p[i] = S.b; }); S.on = true; changed();
    };
    $('hlNone').onclick = () => { S.p = {}; changed(); };
    drawHl(); ensureQuakeTopo().catch(() => {});
  }
  function chipsHl() {
    $('hlP').innerHTML = REG.map(([n, a, z], r) => { const ids = Array.from({ length: z - a + 1 }, (_, k) => a + k), all = ids.every(i => S.p[i] === S.b);
      return `<div class="cx-reg"><b>${n}<button type="button" data-r="${r}">${all ? '外す' : 'すべて'}</button></b>${ids.map(i => { const b = S.p[i]; let st = ''; if (b) { const [c, o] = paint(b); st = ` style="box-shadow:inset 0 0 0 2px var(--fg);background:color-mix(in srgb,${c} ${Math.round(o * 100)}%,var(--surface))"`; } return `<button type="button" class="cx-pf${b ? ' on' : ''}" data-i="${i}" aria-pressed="${!!b}"${st}>${NM[i - 1]}</button>`; }).join('')}</div>`; }).join('');
  }
  function drawHl() {
    if (!$('hlB')) return; const own = /^#/.test(S.b) && !LAYER_PALETTE.includes(S.b);
    if (document.activeElement && document.activeElement.id === 'hlC') { /* 色を選んでいるあいだは、選ぶ窓を閉じないように作り直さない */ } else {
      $('hlB').innerHTML = [['auto', '自動'], ['dk', '暗く'], ['lt', '明るく']].map(([k, n]) => `<button type="button" class="iso-chip${S.b === k ? ' on' : ''}" data-b="${k}">${n}</button>`).join('')
        + LAYER_PALETTE.map(c => `<button type="button" class="cx-sw${S.b === c ? ' on' : ''}" data-b="${c}" style="background:${c}" aria-label="色 ${c}"></button>`).join('')
        + `<label class="cx-sw any${own ? ' on' : ''}" title="好きな色"${own ? ` style="background:${S.b}"` : ''}><input type="color" id="hlC" value="${/^#/.test(S.b) ? S.b : '#1c7ed6'}" aria-label="好きな色"></label>`;
      const c = $('hlC'); c.oninput = () => { S.b = c.value.toLowerCase(); save(); c.parentNode.style.background = S.b; $('hlB').querySelectorAll('.on').forEach(x => x.classList.remove('on')); c.parentNode.classList.add('on'); chipsHl(); all(); }; c.onchange = () => { c.blur(); drawHl(); };
    }
    $('hlAir').style.display = isAir() ? '' : 'none'; $('hlOv').textContent = S.o + '%'; $('hlNone').disabled = !nP(); all(); chipsHl();
  }
  const all = () => { $('hlAll').parentNode.style.display = Object.values(S.p).some(b => b !== S.b) ? '' : 'none'; };
  const TR = '<svg class="svgi" viewBox="0 0 24 24"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/><path d="M10 11v6M14 11v6"/></svg>';
  const count = () => WORLD ? 0 : nP();
  window.prefHl = {
    sync, tap, clean, count, serialize: () => clean(S),
    load(v) { const c = clean(v); S.p = c ? c.p : {}; if (c) S.o = c.o; S.on = true; save(); sync(); if (hb && hb.isConnected) { $('hlO').value = S.o; drawHl(); } },
    clear() { S.p = {}; save(); sync(); if (hb && hb.isConnected) drawHl(); },
    layerHtml() { if (!count()) return ''; const ids = Object.keys(S.p), nm = ids.slice(0, 4).map(i => NM[i - 1]).join('・') + (ids.length > 4 ? ' ほか' : ''); return `<div class="ly-item"><span class="ly-sw hl-sw${S.on ? ' on' : ''}" style="border:1px solid #868e96;"></span><span class="ly-name">ハイライト (${ids.length})<br><small style="color:var(--muted);font-weight:500;">${nm}${isAir() ? '（「航空」では出ません）' : ''}</small></span><button class="ly-del hl-del">${TR}</button></div>`; },
    layerBind(list) { const s = list.querySelector('.hl-sw'), d = list.querySelector('.hl-del'); if (s) s.onclick = () => { S.on = !S.on; save(); sync(); renderLayerPanel(); }; if (d) d.onclick = () => { S.p = {}; changed(); }; },
    exportList: () => layer && layer.getMap() ? [{ name: Object.keys(S.p).map(i => NM[i - 1]).join('・').slice(0, 40), hide() { layer.setMap(null); return () => sync(); } }] : []
  };

  /* ========== カスタムに出すボタン ========== */
  const IC = {
    buf: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r=".6"/>',
    hl: '<path d="M4 6.500 9 4l6 2.500L20 4v13.500L15 20l-6-2.500L4 20z"/><path d="M9 4v13.500l6 2.500V6.500z" fill="currentColor" fill-opacity=".45"/>'
  };
  window.customEx = {
    buttons(p) {
      const mk = (k, t, s) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'c-iso-btn'; b.id = 'cx_' + k; b.innerHTML = `<span class="c-iso-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg></span><span class="c-iso-t">${t}<small>${esc(s)}</small></span><span class="c-iso-go">›</span>`; b.onclick = () => customSubGo(k); p.appendChild(b); };
      const r = bufR(); mk('buf', '距離円の設定', r.length ? bufList(r) : '円が選ばれていません');
      if (!WORLD) mk('hl', 'ハイライト表示', nP() ? nP() + '都道府県' + (S.on ? 'を表示中' : '（隠しています）') : '都道府県を塗る');
    },
    draw(k, p) { const y = p.scrollTop; p.innerHTML = ''; p.classList.add('sub'); (k === 'hl' ? hl : buf)(p); p.scrollTop = y; }
  };

  /* ========== ピンの右クリック（PC） ========== */
  let mn = null, last = 0;
  function close() { if (!mn) return; mn.remove(); mn = null; document.removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); removeEventListener('resize', close); }
  const out = e => { if (mn && !mn.contains(e.target)) close(); };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  function setIcon(p, k) {
    if ((p.icon || '') === k) return; if (k) p.icon = k; else delete p.icon;
    closeInfo(); if (p.marker) p.marker.setMap(null); p.marker = makePinMarker(p); if (pinLabels[p.id]) pinLabels[p.id].draw();
    persistPins(); renderLayerPanel();
  }
  function open(p, e) {
    if (isSp() || !savedPins.includes(p) || Date.now() - last < 60) return; last = Date.now();   // 同じ右クリックで2つの合図が来る
    if (e && e.preventDefault) e.preventDefault(); close(); closeInfo();
    const org = pinIc(p) && !pinIc(p).l ? p.icon : null, C = p.color || '#e6197a';
    const ty = [['', '丸', `<svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="${C}" fill-opacity=".28"/><circle cx="17" cy="17" r="9" fill="${C}" stroke="#fff" stroke-width="3"/><circle cx="17" cy="17" r="10.5" fill="none" stroke="${C}" stroke-width="1.4"/></svg>`]]
      .concat(org ? [[org, 'いまの絵', PIN_IC[org].on ? pinIcHtml(p).replace('ski-ic-s ', '') : PIN_IC[org].s]] : [], Object.keys(PIN_IC).filter(k => PIN_IC[k].l).map(k => [k, PIN_IC[k].l, PIN_IC[k].s]));
    mn = el(`<h4>${esc(p.name || '地点')}</h4><div class="iso-lab">ピンの種類</div><div class="pmn-ty">${ty.map(([k, n, s]) => `<button type="button" data-k="${k}"><i>${s}</i><span>${n.replace('・', '・<wbr>')}</span></button>`).join('')}</div>
      <div class="iso-lab">地名ラベル</div><div class="pmn-r"><button type="button" class="iso-chip" id="pmL"></button><button type="button" class="iso-chip" id="pmD">標準の大きさ</button></div>
      <div class="pmn-lb"><button type="button" class="cx-stp" id="pmM" aria-label="文字を小さく">−</button><input type="range" id="pmS" min="50" max="250" step="5" aria-label="文字の大きさ"><button type="button" class="cx-stp" id="pmP" aria-label="文字を大きく">＋</button><output id="pmV"></output></div>`, 'pmn');
    mn.setAttribute('role', 'dialog'); mn.setAttribute('aria-label', 'ピンの設定'); document.body.appendChild(mn);
    const pct = () => Math.round(pinLabFs(p) * 100), draw = () => {
      mn.querySelectorAll('.pmn-ty button').forEach(b => b.classList.toggle('on', b.dataset.k === (pinIc(p) ? p.icon : '')));
      const on = !!pinLabels[p.id]; $('pmL').textContent = on ? '表示中' : '表示する'; $('pmL').classList.toggle('on', on); $('pmS').value = pct(); $('pmV').textContent = pct() + '%'; $('pmD').disabled = pct() === 100; $('pmD').style.opacity = pct() === 100 ? .45 : 1;
    };
    const size = v => { v = Math.max(50, Math.min(250, v)); if (!pinLabels[p.id]) togglePinLabel(p); p.label.fs = v / 100; pinLabels[p.id].draw(); persistPins(); draw(); };   // 出していなければ、出してから変える
    mn.querySelector('.pmn-ty').onclick = ev => { const b = ev.target.closest('button'); if (b) { setIcon(p, b.dataset.k); draw(); } };
    $('pmL').onclick = () => { togglePinLabel(p); draw(); };
    $('pmS').oninput = ev => size(+ev.target.value); $('pmD').onclick = () => size(100);
    hold($('pmM'), () => size(pct() - 5)); hold($('pmP'), () => size(pct() + 5)); draw();
    const q = map.getDiv().getBoundingClientRect(), x = e && e.clientX != null ? e.clientX : q.left + q.width / 2, y = e && e.clientY != null ? e.clientY : q.top + q.height / 2, w = mn.offsetWidth, h = mn.offsetHeight;
    mn.style.left = Math.max(8, x + 14 + w > innerWidth - 8 ? x - w - 14 : x + 14) + 'px'; mn.style.top = Math.max(8, Math.min(y - 20, innerHeight - h - 8)) + 'px';
    document.addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); addEventListener('resize', close);
  }
  window.pinMenu = { open, close };

  // 残してあるハイライトは、地図ができてから出す
  (function wait(n) { if (typeof map !== 'undefined' && map) { if (nP()) sync(); } else if (n) setTimeout(wait, 400, n - 1); })(150);
})();
