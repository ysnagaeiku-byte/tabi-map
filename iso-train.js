/* たびマップ アイソクロンマップの「電車」（window.isoTrain）
   内蔵の表（rail/iso-rail.json＝tools/build-iso-rail.mjs で作る）だけで計算する。外の有料サービスは呼ばない。
   所要時間＝駅まで歩く＋待つ＋乗る＋乗り換える＋駅から歩く。待ち時間は日中の本数から出した平均なので、結果は目安 */
(function () {
  'use strict';
  const WALK = 64;                     // 直線距離1分あたりの進み（m）。80m/分で歩き、道の曲がりを見込む
  const WALK_MAX = 15, FAR_MAX = 30;   // 駅までと駅からの徒歩の上限（分）。近くに駅がない場所だけ、いちばん近い駅まで30分
  const RIDES = 7;                     // 乗る回数の上限
  const RAD = Math.PI / 180;
  let D = null, loading = null;

  function unpack(j) {
    const n = j.n.split('|'), N = n.length, lat = new Float64Array(N), lng = new Float64Array(N);
    let a = 0, b = 0; for (let i = 0; i < N; i++) { a += j.p[i * 2]; b += j.p[i * 2 + 1]; lat[i] = a / 1e4; lng[i] = b / 1e4; }
    const R = j.r.map(r => ({ k: r[0], h: r[1], s: r[2], t: r[3].map(x => x / 10) }));
    // 近くの別の駅への徒歩乗り換え（450mまで）
    const grid = new Map(), key = (i, dx, dy) => (Math.floor(lat[i] * 200) + dy) + '_' + (Math.floor(lng[i] * 160) + dx), near = Array.from({ length: N }, () => []);
    for (let i = 0; i < N; i++) { const k = key(i, 0, 0); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
    for (let i = 0; i < N; i++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const m of grid.get(key(i, dx, dy)) || []) {
      if (m === i) continue; const d = dist(lat[i], lng[i], lat[m], lng[m]); if (d <= 450) near[i].push([m, d / WALK]); }
    return { n, N, lat, lng, R, near };
  }
  function dist(a, b, c, d) { return Math.hypot((a - c) * 110950, (b - d) * 111320 * Math.cos((a + c) / 2 * RAD)); }
  function load() {
    if (D) return Promise.resolve(D);
    if (!loading) loading = fetch('rail/iso-rail.json?v=1').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => (D = unpack(j))).catch(e => { loading = null; throw e; });
    return loading;
  }

  /** 各駅に着くまでの分（着けない駅は Infinity）。fast＝新幹線・有料の特急も使う */
  function reach(lat, lng, max, fast) {
    const { N, R, near } = D, best = new Float32Array(N).fill(Infinity), from = []; let nb = -1, nd = Infinity;
    for (let i = 0; i < N; i++) { const m = dist(lat, lng, D.lat[i], D.lng[i]) / WALK; if (m < nd) { nd = m; nb = i; } if (m <= WALK_MAX) { best[i] = m; from.push(i); } }
    if (!from.length && nd <= FAR_MAX) { best[nb] = nd; from.push(nb); }
    if (!from.length) return { best, near: null };
    let prev = best.slice(), first = true;
    for (let round = 0; round < RIDES; round++) {
      const cur = best.slice(); let ch = false;
      for (const r of R) {
        if (r.k && !fast) continue;
        const s = r.s, L = s.length, slow = r.k ? 3 : 0;            // 新幹線・特急は、ホームまでの移動に少し余裕を見る
        const wait = (first ? 1 + Math.min(r.h / 2, 5) : 3 + Math.min(r.h / 2, 12)) + slow;   // 最初の列車は時刻に合わせて駅へ行くとみなす
        for (let dir = 0; dir < 2; dir++) {
          let on = Infinity;
          for (let q = 0; q < L; q++) {
            const i = dir ? s[L - 1 - q] : s[q];
            if (q) { on += dir ? r.t[L - 1 - q] : r.t[q - 1]; if (on < cur[i] && on <= max) { cur[i] = on; ch = true; } }
            const b = prev[i] + wait; if (b < on) on = b;
          }
        }
      }
      if (!ch) break;
      const nx = cur.slice();                                          // 隣の駅へ歩いて乗り換え
      for (let i = 0; i < N; i++) if (cur[i] < best[i]) for (const [m, w] of near[i]) if (cur[i] + w < nx[m]) nx[m] = cur[i] + w;
      best.set(nx); prev = nx; first = false;
    }
    return { best, near: { n: D.n[nb], m: nd } };
  }

  /** 駅ごとの円（残り時間で歩ける範囲）を1つの形にまとめ、時間ごとの輪郭を返す：[{m, rings:[[{lat,lng}…]…], n:駅の数}] */
  function shapes(lat, lng, best, mins) {
    const top = Math.max(...mins), src = [[lat, lng, 0]];
    for (let i = 0; i < D.N; i++) if (best[i] < top) src.push([D.lat[i], D.lng[i], best[i]]);
    const cell = src.length > 2500 ? 260 : src.length > 900 ? 200 : 140;      // 升目の大きさ（m）。駅が多いほど粗くして軽くする
    const cy = cell / 110950, cx = cell / (111320 * Math.cos(lat * RAD)), F = new Map(), W = 1 << 20, base = 1 << 19;
    for (const [a, b, t] of src) {
      const r = Math.min(WALK_MAX, top - t) * WALK + cell * 1.5, k = Math.cos(a * RAD) / Math.cos(lat * RAD), gx = (b - lng) / cx, gy = (a - lat) / cy, ny = r / cell, nx = ny / k;
      for (let y = Math.ceil(gy - ny); y <= gy + ny; y++) for (let x = Math.ceil(gx - nx); x <= gx + nx; x++) {
        const d = Math.hypot((x - gx) * k, y - gy) * cell; if (d > r) continue;
        const w = d / WALK, v = w <= WALK_MAX ? t + w : Math.max(t + w, top + (w - WALK_MAX)), id = (y + base) * W + x + base, o = F.get(id); if (o === undefined || v < o) F.set(id, v);
      }
    }
    return mins.map(m => ({ m, n: src.filter(s => s[2] < m).length - 1, rings: contour(F, m, W, base, lat, lng, cy, cx, src.length, top) }));
  }
  // 等しい時間の線をたどる（マーチングスクエア）。歩く時間の上限を超えた升は、時間が足りていても外とみなす
  function contour(F, m, W, base, lat0, lng0, cy, cx, n, top) {
    const out = 1e6, val = id => { const v = F.get(id); return v === undefined ? m + 2.2 : v; }, seg = new Map(), done = new Set();
    const pt = (x, y) => ({ lat: lat0 + (y - base) * cy, lng: lng0 + (x - base) * cx });
    const add = (a, b) => { seg.set(a.k, { p: a, to: b.k }); };
    for (const id of F.keys()) for (const o of [0, -1, -W, -W - 1]) {
      const c = id + o; if (done.has(c)) continue; done.add(c);
      const a = val(c), b = val(c + 1), d = val(c + W + 1), e = val(c + W), k = (a < m ? 1 : 0) | (b < m ? 2 : 0) | (d < m ? 4 : 0) | (e < m ? 8 : 0); if (!k || k === 15) continue;
      const x = c % W, y = Math.floor(c / W), f = (p, q) => Math.min(.98, Math.max(.02, (m - p) / (q - p)));
      const S = () => ({ k: 'h' + c, x: x + f(a, b), y }), N = () => ({ k: 'h' + (c + W), x: x + f(e, d), y: y + 1 }), L = () => ({ k: 'v' + c, x, y: y + f(a, e) }), E = () => ({ k: 'v' + (c + 1), x: x + 1, y: y + f(b, d) });
      switch (k) {   // 中を左に見て進む
        case 1: add(S(), L()); break; case 2: add(E(), S()); break; case 3: add(E(), L()); break; case 4: add(N(), E()); break;
        case 5: add(S(), E()); add(N(), L()); break; case 6: add(N(), S()); break; case 7: add(N(), L()); break; case 8: add(L(), N()); break;
        case 9: add(S(), N()); break; case 10: add(E(), N()); add(L(), S()); break; case 11: add(E(), N()); break; case 12: add(L(), E()); break;
        case 13: add(S(), E()); break; case 14: add(L(), S()); break;
      }
    }
    const rings = [];
    for (const k0 of [...seg.keys()]) { if (!seg.has(k0)) continue; const r = []; let k = k0; while (seg.has(k)) { const s = seg.get(k); seg.delete(k); r.push(s.p); k = s.to; } if (r.length < 4) continue;
      const q = thin(r, n > 2500 ? .16 : .1); if (q.length >= 4) rings.push(q.map(p => pt(p.x, p.y))); }
    return rings;
  }
  // 点を間引く（ダグラス・ポイカー。単位は升目）
  function thin(p, e) {
    const keep = new Uint8Array(p.length), far = p.reduce((b, q, i) => Math.hypot(q.x - p[0].x, q.y - p[0].y) > Math.hypot(p[b].x - p[0].x, p[b].y - p[0].y) ? i : b, 0); keep[0] = keep[far] = keep[p.length - 1] = 1;
    const st = [[0, far], [far, p.length - 1]];
    while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; const A = p[a], B = p[b], dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1e-9; let m = -1, md = e;
      for (let i = a + 1; i < b; i++) { const d = l < 1e-6 ? Math.hypot(p[i].x - A.x, p[i].y - A.y) : Math.abs((p[i].x - A.x) * dy - (p[i].y - A.y) * dx) / l; if (d > md) { md = d; m = i; } }
      if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); } }
    return p.filter((_, i) => keep[i]);
  }

  /** 画面から呼ぶ：時間ごとの範囲。近くに駅がなければ err */
  async function run(lat, lng, mins, fast) {
    await load(); const top = Math.max(...mins), r = reach(lat, lng, top, fast);
    if (!r.near) return { err: '近くに駅がありません（歩いて30分以内）。駅の近くを選んでください' };
    return { near: r.near, sets: shapes(lat, lng, r.best, mins) };
  }
  window.isoTrain = { run, load, reach, shapes, _set: j => (D = unpack(j)), get data() { return D; } };
})();
