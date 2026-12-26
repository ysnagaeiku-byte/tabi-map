/* 乗りごこち（加速度センサー）。タクシーメーターを出している間だけ動く（index-google.html の taxiShow が、スマホのときだけ読み込む）
   ・加速度＝重力を除いた、水平方向（前後・左右）の強さ。重力の向きから水平面を求めるので、スマホの置き方は問わない
   ・右の棒人間は、体が感じる向き（慣性の力）に倒れる。うしろ上から見た姿で、画面の奥（▲）＝前（ブレーキ＝奥、発車＝手前、左カーブ＝右）。画面の上を進む向きに合わせて置いたとき
   ・「なめらか」などの言葉は、ゆれと加速度の強い方で決める（点数は出さない）
   ・値は端末の中だけで使い、送ったり保存したりしない */
(function () {
  'use strict';
  const el = document.getElementById('taxiMeter'), subs = el && el.querySelector('.txm-subs'), DM = window.DeviceMotionEvent;
  if (!subs || !DM || window.rideSense) return;
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), CAN = typeof DM.requestPermission === 'function';
  const FLIP = IOS ? -1 : 1;   // iPhone・iPad は、加速度の符号が仕様と逆
  const G = 9.80665, N = 60, LV = [['なめらか', '#30d158'], ['おだやか', '#30d158'], ['ふつう', '#ffd60a'], ['ゆれる', '#ff9f0a'], ['大きくゆれる', '#ff453a']];
  const css = document.createElement('style');
  css.textContent = `
  .txm-ride{display:none;align-items:center;gap:11px;border-top:.5px solid var(--tx-sep);margin-top:9px;padding-top:9px;min-height:46px;}
  .txm-ride.show{display:flex;}
  #taxiMeter.mini .txm-ride,#taxiMeter.show-tbl .txm-ride,#taxiMeter.show-rcpt .txm-ride{display:none;}
  .txm-ride .man{flex:none;width:84px;height:72px;margin:-5px -4px -4px 0;overflow:visible;}
  .txm-ride .man .f{fill:rgba(118,118,128,.2);stroke:rgba(235,235,245,.24);stroke-width:1;}
  .txm-ride .man .x{fill:none;stroke:rgba(235,235,245,.16);stroke-width:1;}
  .txm-ride .man .fr{fill:rgba(235,235,245,.38);}
  .txm-ride .man .sh{fill:none;stroke:rgba(0,0,0,.42);stroke-width:5;stroke-linecap:round;}
  .txm-ride .man .bd{fill:none;stroke-width:4.2;stroke-linecap:round;stroke-linejoin:round;}
  .txm-ride>div{flex:none;min-width:0;}
  .txm-ride i{display:block;font-style:normal;font-size:10px;font-weight:500;color:var(--tx-2);white-space:nowrap;margin-bottom:1px;}
  .txm-ride b{font-size:17px;font-weight:600;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap;}
  .txm-ride u{text-decoration:none;font-size:10px;font-weight:500;color:var(--tx-2);margin-left:2px;}
  .txm-ride .gv{width:52px;}
  .txm-ride .md{flex:1 1 auto;}
  .txm-ride .md b{display:block;font-size:12.5px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;}
  .txm-ride .md svg{display:block;width:100%;height:20px;margin-top:3px;}
  .txm-ride .ask{flex:1;min-height:38px;border:none;border-radius:12px;background:var(--tx-fill);color:#fff;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;padding:0 10px;}
  .txm-ride .ask svg{width:17px;height:17px;fill:none;stroke:var(--tx-y);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
  .txm-ride:not(.off) .ask,.txm-ride.off>:not(.ask){display:none;}`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.className = 'txm-ride off'; box.id = 'txmRide';
  box.innerHTML = `<button type="button" class="ask"><svg viewBox="0 0 24 24"><path d="M3 12h3l2.5-7 4 14 3-9 1.8 2H21"/></svg>乗りごこちを測る</button>
    <div class="gv"><i>加速度</i><b class="g">0.00</b><u>G</u></div>
    <div class="md"><b class="l">なめらか</b><svg viewBox="0 0 ${N - 1} 20" preserveAspectRatio="none" aria-hidden="true"><path class="sp" fill="none" stroke="#30d158" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg></div>
    <svg class="man" viewBox="-42 -54 84 72" aria-hidden="true"><ellipse class="f" rx="27" ry="17"/><path class="x" d="M-27 0H27M0-17V17"/><path class="fr" d="M-4.5-18.5 0-23 4.5-18.5z"/><path class="sh"/><path class="bd"/><circle class="hd"/></svg>`;
  subs.insertAdjacentElement('afterend', box);
  const q = s => box.querySelector(s), D = { g: q('.g'), l: q('.l'), sp: q('.sp'), sh: q('.sh'), bd: q('.bd'), hd: q('.hd') };

  let on = false, got = false, last = 0, draw = 0, sec = 0, half = 0;
  let gr = null, hx = 0, hy = 0, lx = 0, ly = 0, lz = 0, vib = 0, pkH = 0, lvG = 0, hist = [];
  let max = 0, hard = 0, hardT = 0, sec5 = 0;
  const lim = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  const size = () => { if (typeof taxiOffset === 'function') requestAnimationFrame(taxiOffset); };
  const moving = () => typeof taxiState !== 'undefined' && taxiState === 'run' && !taxiPaused && taxiSpeedNow() >= 5;
  // 言葉の段階（0＝快適 〜 1＝とても不快）。ふつうの道の揺れと、ふだんのブレーキ・カーブ（0.18Gくらいまで）は「なめらか」に入るようにしている
  const VB = [.8, 3.8], GB = [.18, .7], bad = () => Math.max(lim(Math.sqrt(vib), ...VB), lim(lvG, ...GB));
  // ---- 棒人間 ---- 立った人（足もとが中心、高さ1）を倒して、うしろ上から見た形にする。x＝右、y＝前（奥）、z＝上
  const CS = Math.cos(.68), SN = Math.sin(.68), PX = 50, still = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  let mx = 0, my = 0, ux = 0, uy = 0, tx = 0, ty = 0, raf = 0, rt = 0;   // いまの傾き（ラジアン）・速さ・目標
  const tilt = g => Math.min(1.3, .78 * (1 - Math.exp(-g / .26)) + Math.max(0, g - .5) * 1.7);   // 0.1G＝約14度、0.2G＝約24度、0.3G＝約31度、0.5G＝約38度。それより強いと、ほとんど倒れる
  const scr = p => [p[0] * PX * (1 - p[1] * .16), -(p[2] * CS + p[1] * SN) * PX];   // 奥は少し細く
  function pose() {
    const a = Math.hypot(mx, my), dx = a ? mx / a : 0, dy = a ? my / a : 0, go = (b, len, k) => { const t = Math.min(1.5, a * k), h = Math.sin(t) * len; return [b[0] + dx * h, b[1] + dy * h, b[2] + Math.cos(t) * len]; };
    const up = Math.max(0, a - .55) * .42, hip = go([0, 0, 0], .47, .72), nk = go(hip, .37, 1.04), hd = go(nk, .15, 1.25);
    const sd = dx < 0 ? 1 : -1, legs = [-1, 1].map(s => [s * .1 - (s === sd ? dx * up * .7 : 0), s === sd ? -dy * up * .7 : 0, s === sd && Math.abs(dx) > .35 ? up : 0]);   // 大きく傾いたら、反対側の足が浮く
    const sd2 = Math.abs(dx), sw = .16 + Math.min(1.25, a * (.5 + sd2 * .85)), fw = Math.min(1.9, a * 2.1) * dy * (1 - sd2 * .7), sh = [nk[0], nk[1], nk[2] - .05];
    const hand = s => { const o = Math.sin(sw) * .36, r = Math.cos(sw) * .36; return [sh[0] + s * o + dx * .05, sh[1] + Math.sin(fw) * r, sh[2] - Math.cos(fw) * r]; };   // 左右に傾くと腕を広げ、前後に傾くと腕がその向きへ振れる
    const L = (...p) => p.map((v, i) => (i ? 'L' : 'M') + scr(v).map(n => n.toFixed(1)).join(' ')).join(''), H = scr(hd);
    D.bd.setAttribute('d', L(legs[0], hip, legs[1]) + L(hip, nk) + L(hand(-1), sh, hand(1)));
    D.hd.setAttribute('cx', H[0].toFixed(1)); D.hd.setAttribute('cy', H[1].toFixed(1)); D.hd.setAttribute('r', (6.8 * (1 - hd[1] * .3)).toFixed(1));
    D.sh.setAttribute('d', L([0, 0, 0], [hd[0] * .92 + .001, hd[1] * .92, 0]));   // 床の影＝倒れる向き
  }
  function swing(now) {   // ばねと同じ動きで、目標の傾きへ寄せる（少し行きすぎてから止まる）
    raf = 0; const dt = Math.min(.05, rt ? (now - rt) / 1000 : .016), K = 120, C = still ? 22 : 13; rt = now;
    for (let i = 0; i < 2; i++) { const h = dt / 2; ux += (K * (tx - mx) - C * ux) * h; uy += (K * (ty - my) - C * uy) * h; mx += ux * h; my += uy * h; }
    pose(); if (on && (Math.hypot(tx - mx, ty - my) > .004 || Math.hypot(ux, uy) > .01)) raf = requestAnimationFrame(swing); else rt = 0;
  }
  // うしろ（手前）へは、画面の下にはみ出さないよう少し控えめに倒す
  function lean(x, y) { const g = Math.hypot(x, y) / G, t = g < .02 ? 0 : tilt(g), m = Math.hypot(x, y) || 1, k = y < 0 ? 1 - .32 * -y / m : 1; tx = x / m * t * k; ty = y / m * t * k; if (!raf && box.offsetParent) raf = requestAnimationFrame(swing); }

  function motion(e) {
    const A = e.accelerationIncludingGravity, L = e.acceleration; if (!A || A.x == null || A.y == null || A.z == null) return;
    const now = e.timeStamp || performance.now(), dt = last ? Math.min(.2, Math.max(.001, (now - last) / 1000)) : .016; last = now;
    if (!got) { got = true; box.classList.remove('off'); box.classList.add('show'); size(); }
    const a = [A.x * FLIP, A.y * FLIP, A.z * FLIP], has = L && L.x != null, k = 1 - Math.exp(-dt / (has ? .3 : 1.5));
    const g0 = has ? [a[0] - L.x * FLIP, a[1] - L.y * FLIP, a[2] - L.z * FLIP] : a;
    gr = gr ? gr.map((v, i) => v + (g0[i] - v) * k) : g0;
    const n = Math.hypot(gr[0], gr[1], gr[2]); if (n < 4) return;
    const u = [gr[0] / n, gr[1] / n, gr[2] / n], l = has ? [L.x * FLIP, L.y * FLIP, L.z * FLIP] : [a[0] - gr[0], a[1] - gr[1], a[2] - gr[2]];
    // 画面の右向きを水平面に落としたものを「右」、そこから「前」を決める
    const th = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180, r0 = [Math.cos(th), -Math.sin(th), 0], d = r0[0] * u[0] + r0[1] * u[1];
    let r = [r0[0] - d * u[0], r0[1] - d * u[1], -d * u[2]]; const rn = Math.hypot(r[0], r[1], r[2]); if (rn < .15) return; r = r.map(v => v / rn);
    const f = [u[1] * r[2] - u[2] * r[1], u[2] * r[0] - u[0] * r[2], u[0] * r[1] - u[1] * r[0]], dot = (p, s) => p[0] * s[0] + p[1] * s[1] + p[2] * s[2];
    const s = 1 - Math.exp(-dt / .25); hx += (dot(l, r) - hx) * s; hy += (dot(l, f) - hy) * s;
    const w = 1 - Math.exp(-dt / .5); lx += (l[0] - lx) * w; ly += (l[1] - ly) * w; lz += (l[2] - lz) * w;
    const pw = (l[0] - lx) ** 2 + (l[1] - ly) ** 2 + (l[2] - lz) ** 2; vib += (pw - vib) * (1 - Math.exp(-dt / (pw > vib ? 1.2 : .45)));   // 揺れがおさまったら、すぐに下げる
    const gv = Math.hypot(hx, hy) / G; if (gv > pkH) pkH = gv; lvG = Math.max(gv, lvG - dt * .6);   // 強い加速度の表示は、読める長さ（1秒足らず）だけ残す
    if (moving()) { if (gv > max) max = gv; if (gv >= .4 && now - hardT > 3000) { hard++; hardT = now; } else if (gv >= .4) hardT = now; }
    if (now - half >= 500) { half = now; hist.push(pkH); if (hist.length > N) hist.shift(); pkH = 0; }
    if (now - sec >= 1000) { sec = now; if (moving()) sec5++; }
    if (now - draw >= 90) { draw = now; paint(gv); }
  }
  let lv = 0, lvT = 0;
  function paint(gv) {
    const b = bad(), n = b < .03 ? 0 : b < .2 ? 1 : b < .45 ? 2 : b < .7 ? 3 : 4; if (n !== lv && last - lvT > 400) { lv = n; lvT = last; }   // 境目でちらつかないように、0.4秒は変えない
    const i = lv, c = LV[i][1];
    const t = i > 2 && lim(lvG, ...GB) > lim(Math.sqrt(vib), ...VB) ? ['強めの動き', '急な動き'][i - 3] : LV[i][0];   // ゆれではなく、加減速・カーブが強いとき
    lean(-hx, -hy); D.bd.setAttribute('stroke', c); D.hd.setAttribute('fill', c);
    set(D.g, gv.toFixed(2)); set(D.l, t); D.l.style.color = c; D.sp.setAttribute('stroke', c);
    D.sp.setAttribute('d', hist.map((v, j) => (j ? 'L' : 'M') + (N - hist.length + j) + ' ' + (19 - Math.min(1, v / .5) * 18).toFixed(1)).join(''));
  }
  function listen() { if (on) return; on = true; last = 0; gr = null; window.addEventListener('devicemotion', motion); }
  function stop() { if (!on) return; on = false; if (raf) { cancelAnimationFrame(raf); raf = 0; rt = 0; } window.removeEventListener('devicemotion', motion); }
  async function ask() {
    let r = 'denied'; try { r = await DM.requestPermission(); } catch (e) { r = 'error'; }
    if (r === 'granted') { window.tabiMotionOk = true; try { localStorage.setItem('tabi_ride', '1'); } catch (e) {} listen(); return; }
    if (r === 'denied') { try { localStorage.removeItem('tabi_ride'); } catch (e) {} showStatus('「動作と方向」が許可されていません。アプリを開き直すと、もう一度選べます', false); hideStatusLater(); }
  }
  q('.ask').onclick = ask;
  const button = () => { if (!box.classList.contains('show')) { box.classList.add('show'); size(); } };
  const live = () => el.classList.contains('open') && !document.hidden && taxiCfg.ride !== false;
  function sync() {
    if (!live()) { stop(); if (taxiCfg.ride === false) box.classList.remove('show'); return; }
    if (got) box.classList.add('show');
    if (IOS && CAN && !window.tabiMotionOk) { button(); return; }   // iPhone は、押してもらってから測る
    listen(); if (CAN && !window.tabiMotionOk) setTimeout(() => { if (!got && live()) button(); }, 2000);   // ほかの端末でも、許可が要るときだけボタンを出す
  }
  document.addEventListener('visibilitychange', sync);
  window.rideSense = {
    sync, stop, reset() { max = hard = hardT = sec5 = 0; },
    result: () => sec5 >= 5 ? { g: max, n: hard } : null,
  };
  pose(); D.bd.setAttribute('stroke', LV[0][1]); D.hd.setAttribute('fill', LV[0][1]);
  sync();
})();
