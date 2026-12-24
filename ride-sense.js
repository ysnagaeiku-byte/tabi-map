/* 乗りごこち（加速度センサー）。タクシーメーターを出している間だけ動く（index-google.html の taxiShow が、スマホのときだけ読み込む）
   ・加速度＝重力を除いた、水平方向（前後・左右）の強さ。重力の向きから水平面を求めるので、スマホの置き方は問わない
   ・玉は、体が感じる向きに動く（ブレーキ＝前、左カーブ＝右）。画面の上を車の進む向きに合わせて置いたとき
   ・乗りごこちの点は、ゆれ（ISO 2631-1 の「不快でない」0.315m/s² から減点）と加速度の強い方で、1秒ごとに付けた点の平均。走っている間だけ数える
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
  .txm-ride .bl{flex:none;width:46px;height:46px;}
  .txm-ride .bl .r{fill:rgba(118,118,128,.2);stroke:rgba(235,235,245,.26);stroke-width:1;}
  .txm-ride .bl .c{fill:none;stroke:rgba(235,235,245,.2);stroke-width:1;}
  .txm-ride>div{flex:none;min-width:0;}
  .txm-ride i{display:block;font-style:normal;font-size:10px;font-weight:500;color:var(--tx-2);white-space:nowrap;margin-bottom:1px;}
  .txm-ride b{font-size:17px;font-weight:600;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap;}
  .txm-ride u{text-decoration:none;font-size:10px;font-weight:500;color:var(--tx-2);margin-left:2px;}
  .txm-ride .gv{width:52px;}
  .txm-ride .md{flex:1 1 auto;}
  .txm-ride .md b{display:block;font-size:12.5px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;}
  .txm-ride .md svg{display:block;width:100%;height:20px;margin-top:3px;}
  .txm-ride .pt{text-align:right;}
  .txm-ride .ask{flex:1;min-height:38px;border:none;border-radius:12px;background:var(--tx-fill);color:#fff;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;padding:0 10px;}
  .txm-ride .ask svg{width:17px;height:17px;fill:none;stroke:var(--tx-y);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
  .txm-ride:not(.off) .ask,.txm-ride.off>:not(.ask){display:none;}`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.className = 'txm-ride off'; box.id = 'txmRide';
  box.innerHTML = `<button type="button" class="ask"><svg viewBox="0 0 24 24"><path d="M3 12h3l2.5-7 4 14 3-9 1.8 2H21"/></svg>乗りごこちを測る</button>
    <svg class="bl" viewBox="-23 -23 46 46" aria-hidden="true"><circle class="r" r="22"/><circle class="c" r="11"/><path class="c" d="M-22 0H22M0-22V22"/><circle class="d" r="5" fill="#30d158"/></svg>
    <div class="gv"><i>加速度</i><b class="g">0.00</b><u>G</u></div>
    <div class="md"><b class="l">なめらか</b><svg viewBox="0 0 ${N - 1} 20" preserveAspectRatio="none" aria-hidden="true"><path class="sp" fill="none" stroke="#30d158" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg></div>
    <div class="pt"><i>乗りごこち</i><b class="p">--</b><u>点</u></div>`;
  subs.insertAdjacentElement('afterend', box);
  const q = s => box.querySelector(s), D = { ball: q('.d'), g: q('.g'), l: q('.l'), sp: q('.sp'), p: q('.p') };

  let on = false, got = false, last = 0, draw = 0, sec = 0, half = 0;
  let gr = null, hx = 0, hy = 0, lx = 0, ly = 0, lz = 0, vib = 0, pkS = 0, pkH = 0, lvG = 0, hist = [];
  let sum = 0, cnt = 0, max = 0, hard = 0, hardT = 0;
  const lim = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  const size = () => { if (typeof taxiOffset === 'function') requestAnimationFrame(taxiOffset); };
  const moving = () => typeof taxiState !== 'undefined' && taxiState === 'run' && !taxiPaused && taxiSpeedNow() >= 5;
  const bad = () => Math.max(lim(Math.sqrt(vib), .315, 2), lim(lvG, .08, .45));   // 0＝快適 〜 1＝とても不快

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
    vib += ((l[0] - lx) ** 2 + (l[1] - ly) ** 2 + (l[2] - lz) ** 2 - vib) * (1 - Math.exp(-dt / 3));
    const gv = Math.hypot(hx, hy) / G; if (gv > pkS) pkS = gv; if (gv > pkH) pkH = gv; lvG = Math.max(gv, lvG - dt * .12);   // 強い加速度の表示は、少しの間残す
    if (moving()) { if (gv > max) max = gv; if (gv >= .3 && now - hardT > 3000) { hard++; hardT = now; } else if (gv >= .3) hardT = now; }
    if (now - half >= 500) { half = now; hist.push(pkH); if (hist.length > N) hist.shift(); pkH = 0; }
    if (now - sec >= 1000) { sec = now; if (moving()) { sum += 100 * (1 - Math.max(lim(Math.sqrt(vib), .315, 2), lim(pkS, .08, .45))); cnt++; } pkS = 0; }
    if (now - draw >= 90) { draw = now; paint(gv); }
  }
  function paint(gv) {
    const m = Math.hypot(hx, hy) || 1, r = Math.min(17, gv / .5 * 22), b = bad(), i = b < .03 ? 0 : b < .2 ? 1 : b < .45 ? 2 : b < .7 ? 3 : 4, c = LV[i][1];
    const t = i > 2 && lim(lvG, .08, .45) > lim(Math.sqrt(vib), .315, 2) ? ['強めの動き', '急な動き'][i - 3] : LV[i][0];   // ゆれではなく、加減速・カーブが強いとき
    D.ball.setAttribute('cx', (-hx / m * r).toFixed(1)); D.ball.setAttribute('cy', (hy / m * r).toFixed(1)); D.ball.setAttribute('fill', c);
    set(D.g, gv.toFixed(2)); set(D.l, t); D.l.style.color = c; D.sp.setAttribute('stroke', c);
    D.sp.setAttribute('d', hist.map((v, j) => (j ? 'L' : 'M') + (N - hist.length + j) + ' ' + (19 - Math.min(1, v / .5) * 18).toFixed(1)).join(''));
    set(D.p, cnt >= 5 ? String(Math.round(sum / cnt)) : '--');
  }
  function listen() { if (on) return; on = true; last = 0; gr = null; window.addEventListener('devicemotion', motion); }
  function stop() { if (!on) return; on = false; window.removeEventListener('devicemotion', motion); }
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
    sync, stop, reset() { sum = cnt = max = hard = hardT = 0; },
    result: () => cnt >= 5 ? { p: Math.round(sum / cnt), g: max, n: hard } : null,
  };
  sync();
})();
