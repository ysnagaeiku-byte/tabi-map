/* 版の鍵（ドライブ版だけ）：
   ・管理者の表示は管理用の合言葉、試供・通常版は招待リンクを、地図を読み込む前に確かめる画面
   ・1日1回、まだ有効かを裏で確かめ直す（通信できないときは、そのまま使える）
   ・管理者が招待リンクを作る・止めるときの通信（画面は settings-ui.js）
   確かめるのは中継サーバー iso-worker の /api/v1/pass。合言葉そのものは端末に残さず、受け取った印だけを置く。
   公開しているページなので、しくみに詳しい人が直接 Google を呼ぶことまでは防げない。使いすぎを確実に止めるのは Google Cloud の「割り当て」 */
(function () {
  'use strict';
  const API = ISO_API.replace('isochrones', 'pass'), DAY = 864e5, OWN = 'tabimap_pass', INV = 'tabimap_inv';
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return !!localStorage.getItem(k); } catch (e) { return false; } }, del = k => { try { localStorage.removeItem(k); } catch (e) { /* 消せないときはそのまま */ } };
  const rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join(''), esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  /** 中継サーバーに聞く。戻り値：{s: 返事の番号（通信できないとき0）, j: 中身} */
  async function call(method, body, key) {
    try { const h = {}; if (body) h['Content-Type'] = 'application/json'; if (key) h.Authorization = 'Bearer ' + key;
      const r = await fetch(API, { method, headers: h, body: body ? JSON.stringify(body) : undefined, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      return { s: r.status, j: await r.json().catch(() => ({})) }; } catch (e) { return { s: 0, j: {} }; }
  }
  const token = () => capGet(OWN).t || '', linkOf = c => { const u = new URL(location.origin + planUrl('')); u.searchParams.set('i', c.replace(/(.{4})(?=.)/g, '$1-')); u.searchParams.set('openExternalBrowser', '1'); return u.href; };   // openExternalBrowser＝LINE の中の画面ではなく、いつものブラウザで開いてもらう（LINE の公式の書き方）

  // ---------- 確かめる画面 ----------
  const css = document.createElement('style');
  css.textContent = `
#passGate{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:20px 16px;overflow:auto;background:#eef0f4;color:#1c1c1e;font-size:14px;line-height:1.6;}
#passGate .pg{box-sizing:border-box;width:100%;max-width:348px;padding:24px 22px 18px;border-radius:22px;background:#fff;box-shadow:0 10px 36px rgba(24,32,48,.13);text-align:center;}
#passGate img{display:block;width:60px;height:60px;margin:0 auto 12px;border-radius:14px;}
#passGate b{display:block;font-size:17px;font-weight:700;line-height:1.4;} #passGate p{margin:6px 0 0;color:#5b6472;font-size:13px;}
#passGate input{box-sizing:border-box;width:100%;height:46px;margin-top:16px;padding:0 14px;border:1px solid #cfd5de;border-radius:12px;background:#fff;color:#1c1c1e;font:inherit;font-size:16px;-webkit-text-security:disc;}
#passGate input:focus{outline:2px solid #3f5878;outline-offset:-1px;border-color:transparent;}
#passGate button{display:block;box-sizing:border-box;width:100%;min-height:46px;margin-top:10px;border:none;border-radius:12px;background:#3f5878;color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;} #passGate button:disabled{opacity:.45;cursor:default;}
#passGate button.sub{background:none;color:#3f5878;font-weight:600;font-size:13.5px;min-height:40px;margin-top:6px;}
#passGate .er{color:#b3261e;font-weight:600;} #passGate .er:empty{display:none;}
#passGate .sp{width:26px;height:26px;margin:18px auto 6px;border:3px solid #d9dee6;border-top-color:#3f5878;border-radius:50%;animation:pgs .8s linear infinite;} @keyframes pgs{to{transform:rotate(1turn);}}
html[data-theme="dark"] #passGate{background:#0e0f12;color:#f2f2f7;} html[data-theme="dark"] #passGate .pg{background:#1c1c1f;box-shadow:none;} html[data-theme="dark"] #passGate p{color:#a5adba;}
html[data-theme="dark"] #passGate input{background:#2a2b2f;border-color:#44464d;color:#f2f2f7;} html[data-theme="dark"] #passGate button.sub{background:none;color:#a9bcd6;} html[data-theme="dark"] #passGate .er{color:#ff8a80;}
#passNote{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 116px);transform:translateX(-50%);z-index:3500;display:flex;align-items:flex-start;gap:8px;box-sizing:border-box;width:max-content;max-width:min(520px,calc(100vw - 24px));padding:13px 8px 13px 16px;border-radius:14px;background:var(--bg);color:var(--fg);box-shadow:0 6px 24px rgba(0,0,0,.24);font-size:13px;line-height:1.55;}
#passNote b{display:block;font-weight:700;} #passNote small{display:block;margin-top:3px;color:var(--muted);font-size:12px;} #passNote button{flex:none;min-width:36px;min-height:32px;border:none;background:none;color:var(--muted);font:inherit;cursor:pointer;}`;
  document.head.appendChild(css);

  function screen(h) {
    let g = document.getElementById('passGate');
    if (!g) { g = document.createElement('div'); g.id = 'passGate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-labelledby', 'passT'); document.body.appendChild(g); }
    g.innerHTML = `<div class="pg"><img src="icon-192.png" alt="" width="60" height="60">${h}</div>`; return g;
  }
  // ほかの版で開くボタン（招待リンクを使った端末なら通常版も）
  const other = () => (PLN.inv ? '<button type="button" class="sub" data-p="std">試供・通常版で開く</button>' : '') + '<button type="button" class="sub" data-p="free">試供・無料版で開く</button>';
  const wire = g => g.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => planSet(b.dataset.p); });
  const NOSAVE = 'このブラウザでは、保存が止められています。プライベートブラウズをやめるか、ブラウザの設定でこのサイトの保存を許可してください。';

  function askOwner() {
    const g = screen(`<b id="passT">管理者の表示</b><p>管理用の合言葉を入れてください。<br>この端末では、はじめの1回だけです。</p><form><input type="text" id="passIn" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="管理用の合言葉"><p class="er" role="alert"></p><button type="submit">開く</button></form>${other()}`);
    wire(g); const f = g.querySelector('form'), i = g.querySelector('input'), er = g.querySelector('.er'), b = f.querySelector('button'); i.focus();
    f.onsubmit = async e => {
      e.preventDefault(); const v = i.value.trim(); if (!v || b.disabled) return; b.disabled = true; b.textContent = '確かめています…'; er.textContent = '';
      const r = await call('POST', { owner: true, id: rnd() }, encodeURIComponent(v));
      if (r.s === 200 && r.j.token) { if (put(OWN, { t: r.j.token, at: Date.now() })) { location.reload(); return; } er.textContent = NOSAVE; }
      else er.textContent = r.s === 401 ? '合言葉が違います。' : r.s === 429 ? '間違いが続いたため、今日はもう確かめられません。明日、もう一度お試しください。' : r.s === 503 ? '管理用の合言葉が、まだ中継サーバーに登録されていません。' : r.s === 0 ? '通信できませんでした。' : '確かめられませんでした。時間をおいて、もう一度押してください。';
      b.disabled = false; b.textContent = '開く'; if (r.s === 401) i.select();
    };
  }
  const BAD = { 400: '番号が短いか、途中で切れています。リンクの全体を開いてください。', 404: 'この番号の招待リンクはありません。リンクが途中で切れていないか、確かめてください。', 410: 'この招待リンクは、開発者が止めています。' };
  async function askInvite() {
    screen('<b id="passT">招待リンクを確かめています</b><div class="sp"></div>'); const v = capGet(INV), id = /^[0-9a-f]{32}$/.test(v.i || '') ? v.i : rnd(), r = await call('POST', { invite: PLN.code, id });
    let t = BAD[r.s] || (r.s === 409 ? `この招待リンクで使える端末は${+r.j.max || 6}台までで、いっぱいです。30日使っていない端末の分は、自動で空きます。` : r.s === 429 ? '間違いが続いたため、今日はもう確かめられません。明日、もう一度お試しください。' : '通信できませんでした。電波のよい所で、もう一度押してください。');
    if (r.s === 200) {
      if (put(INV, { c: PLN.code, i: id, at: Date.now() })) { del('tabi_inv_note'); if (r.j.name && !lsGet('tabi_name')) try { localStorage.setItem('tabi_name', String(r.j.name).slice(0, 20)); } catch (e) { /* 名前は、同意の画面で入れてもらう */ } location.reload(); return; }
      t = NOSAVE;
    }
    const g = screen(`<b id="passT">招待リンクを使えませんでした</b><p class="er" role="alert">${t}</p>${r.s === 0 || r.s >= 500 ? '<button type="button" data-re>もう一度</button>' : ''}${other()}`); wire(g); const re = g.querySelector('[data-re]'); if (re) re.onclick = askInvite;
  }

  // ---------- 知らせ（画面の上のほう。閉じるまで出す） ----------
  function note(b, s, done) {
    const o = document.getElementById('passNote'); if (o) o.remove(); const e = document.createElement('div'); e.id = 'passNote'; e.setAttribute('role', 'status');
    e.innerHTML = `<div><b>${b}</b><small>${s}</small></div><button type="button" aria-label="閉じる">✕</button>`; e.querySelector('button').onclick = () => { e.remove(); if (done) done(); }; document.body.appendChild(e);
  }
  const KEEP = 'ピンや保存したルートは、そのまま残っています。';
  function told() {
    const k = FREE && lsGet('tabi_inv_note'); if (!k) return;
    const w = { stop: '招待リンクが止められたため、無料版になりました', full: '招待リンクの台数がいっぱいのため、無料版になりました' }[k] || '試供・通常版は、招待リンクを持つ方だけが使えるようになりました';
    note(w, KEEP + 'すべての機能を使うには、開発者から届いた招待リンクを開いてください。', () => del('tabi_inv_note'));
  }
  async function recheck() {
    const a = capGet(OWN), v = capGet(INV), old = x => !(Date.now() - (x.at || 0) < DAY);
    if (a.t && old(a)) { const r = await call('POST', { check: true }, a.t); if (r.s === 200) put(OWN, { t: a.t, at: Date.now() }); else if (r.s === 401) { del(OWN); if (OWNER) note('管理用の合言葉が変わりました', '次に開いたときに、新しい合言葉を入れてください。'); } }
    if (PLAN === 'std' && !ADM && v.c && !v.off && old(v)) {
      const r = await call('POST', { invite: v.c, id: v.i }); if (r.s === 200) put(INV, { c: v.c, i: v.i, at: Date.now() });
      else if (r.s === 404 || r.s === 410 || r.s === 409) { put(INV, { c: v.c, i: v.i, at: v.at, off: r.s === 409 ? 'full' : 'stop' }); note(r.s === 409 ? '招待リンクの台数がいっぱいです' : '招待リンクが止められました', '次に開いたときから、試供・無料版になります。' + KEEP); }
    }
  }

  // ---------- 管理者の通信（settings-ui.js から使う） ----------
  const auth = () => 'Bearer ' + token();
  /** 印が使えなくなっていたとき（合言葉を変えたとき） */
  const denied = () => { del(OWN); return '管理用の合言葉が変わっています。アプリを開き直して、新しい合言葉を入れてください。'; };
  window.tabiPass = { auth, denied, linkOf, invites: () => call('GET', null, token()), change: b => call('PUT', b, token()), esc };

  if (GATE === 'owner') askOwner(); else if (GATE === 'inv') askInvite();
  else { afterTerms(() => setTimeout(told, 1200)); setTimeout(recheck, 9000); }
})();
