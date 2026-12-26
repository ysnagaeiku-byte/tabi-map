/* ===== 列車・バスの検索（ドライブ版と鉄道マップで共通） =====
   入力 → 一覧（早く着く・安い・乗り換えが少ない）→ くわしい経路。経路は地図にも線で出す。
   ・経路は中継サーバー（transit-worker）から受け取る。どの会社のAPIを使うかは中継サーバーの設定で決まり、
     ここには書かない（画面は、返ってきた印 real・official・credit に合わせて出し方を変えるだけ）
   ・問い合わせるのは「さがす」などを押したときと、バスの停留所の候補を出すときだけ
   ・検索の結果は保存しない（提供元の規約）。端末に残すのは、自分で選んだ駅・場所の名前だけ
   ・鉄道マップ（?m=rail）では列車だけ。見た目は html.rail の指定で切り替える */
(function () {
  'use strict';
  const API = 'https://tabimap-transit.festival-vehicle-tracking.workers.dev/api/v1/transit/';
  const K = 'tabi_transit', ST_FILE = 'stations.json?v=1', RL = typeof RAIL !== 'undefined' && RAIL;
  const $ = id => document.getElementById(id), esc = s => escapeHtml(s == null ? '' : s);
  const say = t => { showStatus(t, false); hideStatusLater(); };
  const land = () => matchMedia('(orientation:landscape) and (max-height:520px) and (pointer:coarse)').matches, phone = () => !land() && matchMedia('(max-width:600px)').matches;
  const yen = n => '¥' + Math.round(n).toLocaleString('ja-JP'), WD = '日月火水木金土';

  /* ---------- 絵 ---------- */
  const TRAIN = '<rect x="5.500" y="3.500" width="13" height="13.500" rx="3.200"/><path d="M5.500 10.800h13M9 17l-2.400 3.500M15 17l2.400 3.500"/><circle cx="9.200" cy="13.900" r=".9" fill="currentColor"/><circle cx="14.800" cy="13.900" r=".9" fill="currentColor"/>';
  const BUS = '<rect x="4.500" y="4" width="15" height="13.500" rx="2.600"/><path d="M4.500 11.500h15M12 4v7.500M2.700 8.500v3M21.300 8.500v3"/><circle cx="8.300" cy="14.500" r=".9" fill="currentColor"/><circle cx="15.700" cy="14.500" r=".9" fill="currentColor"/><path d="M7 17.500V20M17 17.500V20"/>';
  const sv = (d, c = '') => `<svg class="svgi${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    swap: '<path d="M8 7v11l-3-3M16 17V6l3 3"/>', back: '<path d="M14.5 5.500 8 12l6.500 6.500"/>', next: '<path d="M9.500 5.500 16 12l-6.500 6.500"/>', find: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4.200-4.200"/>',
    pin: '<path d="M12 21.200s-6.600-5.500-6.600-11a6.600 6.600 0 0 1 13.200 0c0 5.500-6.600 11-6.600 11z"/><circle cx="12" cy="10.200" r="2.300"/>', here: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>',
    out: '<path d="M13.500 5H19v5.500M19 5l-8.500 8.500M17 14v4.500H5.500V7H10"/>', walk: '<circle cx="13" cy="4.300" r="1.700" fill="currentColor" stroke="none"/><path d="M12.500 8.500 10.500 14l3 2.600 1 4.400M10.500 14 8 21M12.500 8.500 9 10.500V13.500M12.500 8.500l2.500 3 2.500.8"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', time: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.300l3.300 2"/>',
  };
  const MODE = { walk: ['徒歩', '#8e8e93'], shinkansen: ['新幹線', '#1c56a8'], ltd: ['特急', '#c92a2a'], express: ['急行', '#c2571a'], rapid: ['快速', '#c2571a'], liner: ['有料列車', '#7048c6'], local: ['列車', '#3b6e8f'], bus: ['バス', '#2b8a3e'], shuttle: ['空港連絡バス', '#2b8a3e'], ferry: ['フェリー', '#1971c2'], air: ['飛行機', '#5f3dc4'], other: ['', '#5b6472'] };
  const AVOID = [['shinkansen', '新幹線'], ['ltd', '特急'], ['air', '飛行機']], BTYPE = [['route', '路線バス'], ['highway', '高速バス'], ['night', '夜行バス'], ['airport', '空港連絡バス']];   // 「使う」で選べるもの（列車／バス）

  /* ---------- 駅の一覧（stations.json）。タブを開いたときに1回だけ読む ---------- */
  let ST = null, stP = null;
  // 名前・よみのそろえ方。よみは長音をつめる（とうきょう→ときょ）。tools/build-stations.py の squash と同じ規則
  const nn = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s・･\-‐−]/g, '').replace(/ヶ|ヵ/g, 'ケ').replace(/(.)駅$/, '$1');
  const O = 'おこそとのほもよろをごぞどぼぽょぉ', U = 'うくすつぬふむゆるぐずづぶぷゅぅ';
  function yomi(s) {
    let o = ''; const h = String(s || '').normalize('NFKC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[^ぁ-ゖー]/g, '').replace(/ぢ/g, 'じ').replace(/づ/g, 'ず').replace(/を/g, 'お');
    for (const c of h) { const l = o[o.length - 1]; if (c === 'ー' || (l && (('うお'.includes(c) && O.includes(l)) || (c === 'う' && U.includes(l))))) continue; o += c; }
    return o;
  }
  function stLoad() {
    return stP || (stP = fetch(ST_FILE).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { ST = j.s.map(s => ({ n: s[0], y: s[1], p: j.p[s[2]], lat: s[3] / 1e4, lng: s[4] / 1e4, k: nn(s[0]) })); }).catch(e => { stP = null; throw e; }));
  }
  const bare = p => String(p.label || '').replace(/（.*）/g, '').replace(/(.)駅$/, '$1');   // 鉄道マップの地点の名前から、駅名だけを取り出す
  const place = s => ({ n: s.n, lat: s.lat, lng: s.lng, st: 1, s: s.p });
  // 名前の一致 → 前方一致 → よみの一致 → よみの前方一致 → 途中の一致。同じ順位なら大きな駅から（一覧の並び）
  function stFind(q, max = 14) {
    const k = nn(q), y = /[ぁ-ゖァ-ヶ]/.test(q) && !/[一-龠]/.test(q) ? yomi(q) : ''; if (!ST || !k) return [];
    const B = [[], [], [], [], []];
    for (const s of ST) { if (s.k === k) B[0].push(s); else if (y && s.y === y) B[1].push(s); else if (s.k.startsWith(k)) B[2].push(s); else if (y && s.y.startsWith(y)) B[3].push(s); else if (k.length > 1 && s.k.includes(k)) B[4].push(s); }
    return B.flat().slice(0, max);
  }
  const dist = (a, b) => Math.hypot((a.lat - b.lat) * 111.32, (a.lng - b.lng) * 111.32 * Math.cos(a.lat * Math.PI / 180));   // km
  const nearSt = p => { let b = null, d = 1e9; (ST || []).forEach(s => { const x = dist(p, s); if (x < d) { d = x; b = s; } }); return b && { s: b, d }; };

  /* ---------- 日時 ---------- */
  const p2 = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const hmOf = d => p2(d.getHours()) + ':' + p2(d.getMinutes()), hm = t => t.slice(11, 16), addMin = (t, m) => { const d = new Date(t); d.setMinutes(d.getMinutes() + m); return iso(d) + 'T' + hmOf(d); };
  const dur = m => m == null ? '' : (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60 ? m % 60 + '分' : m >= 60 ? '' : '0分');
  const jd = s => { const d = new Date(s.slice(0, 10) + 'T00:00:00'); return d.getMonth() + 1 + '/' + d.getDate() + '（' + WD[d.getDay()] + '）'; };
  const plus = (a, b) => { const n = Math.round((new Date(b.slice(0, 10)) - new Date(a.slice(0, 10))) / 864e5); return n > 0 ? `<sup>+${n}</sup>` : ''; };

  /* ---------- 状態 ---------- */
  const FIRST = () => { const d = new Date(); return { kind: 'train', from: null, to: null, by: 'now', date: iso(d), time: hmOf(d), off: { air: 1 }, direct: false }; };
  const okP = p => p && typeof p.n === 'string' && p.n && isFinite(p.lat) && isFinite(p.lng) ? { n: p.n.slice(0, 60), lat: +p.lat, lng: +p.lng, st: p.st ? 1 : 0, s: p.s ? String(p.s).slice(0, 60) : '' } : null;
  const S = Object.assign(FIRST(), { hist: [] });
  try { const o = JSON.parse(localStorage.getItem(K) || '{}') || {}; if (!RL && o.kind === 'bus') S.kind = 'bus'; S.hist = (Array.isArray(o.hist) ? o.hist : []).map(h => ({ kind: h && h.kind === 'bus' ? 'bus' : 'train', from: okP(h && h.from), to: okP(h && h.to) })).filter(h => h.from && h.to).slice(0, 8); } catch (e) {}
  const save = () => { try { localStorage.setItem(K, JSON.stringify({ kind: S.kind, hist: S.hist })); } catch (e) {} };
  let on = false, panel = null, view = 'input', mini = false, R = null, sort = 'a', sel = null, seq = 0, pickFor = 'from', LIM = null, limAt = 0, mapPick = null;
  const same = (a, b) => a && b && a.n === b.n && Math.abs(a.lat - b.lat) < 1e-3 && Math.abs(a.lng - b.lng) < 1e-3;
  const ready = k => !LIM || !LIM[k] || LIM[k].ready !== false;

  /* ---------- 通信 ---------- */
  const ERR = {
    not_configured: '列車の検索は、いま準備中です。', daily_limit: '今日の検索の回数がいっぱいになりました。明日またお試しください。', daily_total: '今日の検索の回数がいっぱいになりました。明日またお試しください。', monthly_total: '今月の検索の回数がいっぱいになりました。来月またお試しください。', upstream_quota: '今月の検索の回数がいっぱいになりました。来月またお試しください。',
    upstream_auth: 'いま、検索できません。しばらくしてからお試しください。', upstream_busy: '混み合っています。少し待ってからもう一度お試しください。', upstream_unreachable: '時間がかかっています。もう一度お試しください。', offline: '通信できませんでした。電波の届く所でもう一度お試しください。',
    bad_request: '検索の条件を確かめてください。', same: '出発と到着が同じ所です。', at_range: '検索できるのは、今日から180日先までです。', at: '日付と時刻を確かめてください。', from: '出発する所は、日本の中から選んでください。', to: '到着する所は、日本の中から選んでください。',
  };
  async function call(route, body, ms = 45000) {
    let r, j = null; const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try { r = await fetch(API + route, { method: body ? 'POST' : 'GET', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: ac.signal, credentials: 'omit', referrerPolicy: 'strict-origin', cache: 'no-store' }); j = await r.json(); }
    catch (e) { throw { code: 'offline' }; } finally { clearTimeout(t); }
    if (!r.ok) throw { code: (j && ((j.error === 'bad_request' && ERR[j.field] && j.field) || j.error)) || 'upstream_busy' };
    if (route === 'search') useAdd(body.kind === 'train' ? 'train' : 'bus');   // 利用状況の提供（1日の回数）
    return j;
  }
  const limits = () => call('limits', null, 12000);
  function limLoad() { if (Date.now() - limAt < 6e5) return; limAt = Date.now(); limits().then(j => { LIM = j; if (on && view === 'input') render(); }).catch(() => { limAt = 0; }); }

  /* ---------- 検索 ---------- */
  function query(at, by) {
    const now = new Date(), q = { kind: S.kind, from: S.from, to: S.to, at: at || (S.by === 'now' ? iso(now) + 'T' + hmOf(now) : S.date + 'T' + S.time), by: by || (S.by === 'arr' ? 'arr' : 'dep'), note: '' };
    // 列車は、出発か到着のどちらかを、こちらの駅の一覧にある駅にする（提供元の規約）。どちらも駅でなければ、出発をいちばん近い駅に置き換える
    if (q.kind === 'train' && !q.from.st && !q.to.st) { const a = nearSt(q.from), b = nearSt(q.to), k = b && a && b.d < a.d ? 'to' : 'from', n = k === 'to' ? b : a; if (n) { q.note = (k === 'to' ? '到着' : '出発') + 'は、いちばん近い' + n.s.n + '駅でさがしました（約' + (n.d < 1 ? Math.max(1, Math.round(n.d * 10)) * 100 + 'm' : n.d.toFixed(1) + 'km') + '）'; q[k] = place(n.s); } }
    return q;
  }
  const LP = p => ({ lat: +p.lat.toFixed(5), lng: +p.lng.toFixed(5), name: p.n });
  async function search(at, by) {
    if (!S.from || !S.to) { pick(S.from ? 'to' : 'from'); return; }
    if (same(S.from, S.to)) { say(ERR.same); return; }
    if (!at && S.by !== 'now' && !(S.date && S.time)) { say(ERR.at); return; }
    const my = ++seq; view = 'list'; sel = null; mini = false; R = { q: null, busy: true, items: [] }; render(); draw(true);
    if (S.kind === 'train') await stLoad().catch(() => {});
    if (my !== seq) return;
    const q = query(at, by); R.q = q; render();
    if (!S.from.cur && !S.to.cur) { S.hist = [{ kind: S.kind, from: okP(S.from), to: okP(S.to) }, ...S.hist.filter(h => !(h.kind === S.kind && same(h.from, S.from) && same(h.to, S.to)))].slice(0, 8); }
    save();
    try {
      const j = await call('search', { kind: q.kind, from: LP(q.from), to: LP(q.to), at: q.at, by: q.by, avoid: q.kind === 'train' ? [...AVOID.map(a => a[0]).filter(k => S.off[k]), 'shuttle'] : BTYPE.map(a => a[0]).filter(k => S.off[k]), direct: S.direct }); if (my !== seq) return;
      R = { q, items: (j.items || []).map((i, n) => Object.assign(i, { id: String(n) })), real: !!j.real, official: !!j.official, credit: j.credit || [], src: j.src };
      if (sort === 's' && !R.items.some(i => i.sum != null)) sort = 'a'; const r = rows(); sel = r.length ? r[0].id : null;
    } catch (e) { if (my !== seq) return; R = { q, items: [], err: e.code || 'upstream_busy' }; }
    render(); draw(true);
  }
  const big = 1e9, CMP = { a: (a, b) => (R.q.by === 'arr' ? (a.d > b.d ? -1 : a.d < b.d ? 1 : 0) : a.a < b.a ? -1 : a.a > b.a ? 1 : 0) || a.m - b.m, s: (a, b) => (a.sum == null ? big : a.sum) - (b.sum == null ? big : b.sum) || a.m - b.m, x: (a, b) => a.x - b.x || a.m - b.m };
  const rows = () => R ? [...R.items].sort(CMP[sort]) : [], cur = () => R && sel != null ? R.items.find(i => i.id === sel) || null : null;
  const gmap = q => `https://www.google.com/maps/dir/?api=1&origin=${q.from.lat},${q.from.lng}&destination=${q.to.lat},${q.to.lng}&travelmode=transit`;

  /* ---------- 画面 ---------- */
  const grip = () => `<button type="button" class="tr-grip" data-a="mini" aria-label="${mini ? '広げる' : '小さくする'}"><i></i></button>`;
  const CLR = '<button type="button" class="tr-clr" data-a="reset">クリア</button>';
  const od = () => `<div class="tr-od"><div>${[['from', '出発'], ['to', '到着']].map(([k, l]) => `<button type="button" data-a="pick" data-v="${k}"><small>${l}</small><b class="${S[k] ? '' : 'nil'}">${S[k] ? esc(S[k].n) : S.kind === 'bus' ? '停留所・駅・場所' : '駅・場所'}</b>${S[k] && S[k].s && !S[k].cur ? `<em>${esc(S[k].s)}</em>` : ''}</button>`).join('')}</div><button type="button" class="tr-sw" data-a="swap" aria-label="出発と到着を入れ替える">${sv(IC.swap)}</button></div>`;
  const NAME = RL ? '列車検索' : '列車・バス';
  function inputHtml() {
    const t = S.kind === 'train', ng = !ready(S.kind);
    const hs = S.hist.filter(h => !RL || h.kind === 'train');
    return `<div class="tr-h"><b>${RL ? '列車検索' : '列車・バスをさがす<small class="tr-al">(α ver.)</small>'}</b>${CLR}</div>
      ${RL ? '' : `<div class="tr-seg k">${[['train', '列車', TRAIN], ['bus', 'バス', BUS]].map(([k, l, i]) => `<button type="button" data-a="kind" data-v="${k}" class="${S.kind === k ? 'on' : ''}" aria-pressed="${S.kind === k}">${sv(i)}${l}</button>`).join('')}</div>`}
      ${od()}
      <div class="tr-seg">${[['now', 'いま出発'], ['dep', '出発時刻'], ['arr', '到着時刻']].map(([k, l]) => `<button type="button" data-a="by" data-v="${k}" class="${S.by === k ? 'on' : ''}" aria-pressed="${S.by === k}">${l}</button>`).join('')}</div>
      ${S.by === 'now' ? '' : `<div class="tr-dt"><input type="date" id="trDate" value="${S.date}" min="${iso(new Date())}" aria-label="日付"><input type="time" id="trTime" value="${S.time}" aria-label="時刻"></div>`}
      ${`<div class="tr-ch"><small>使う</small>${(t ? AVOID : BTYPE).map(([k, l]) => `<button type="button" data-a="off" data-v="${k}" class="${S.off[k] ? '' : 'on'}" aria-pressed="${!S.off[k]}">${S.off[k] ? '' : sv(IC.ok)}${l}</button>`).join('')}</div>`}
      <div class="tr-ch b"><button type="button" data-a="direct" class="${S.direct ? 'on' : ''}" aria-pressed="${S.direct}">${S.direct ? sv(IC.ok) : ''}乗り換えなし</button></div>
      <button type="button" class="tr-bt go" data-a="search" ${ng ? 'disabled' : ''}>${ng ? '準備中' : 'さがす'}</button>
      <div class="tr-ls in">${ng ? `<p class="tr-p">${esc(ERR.not_configured)}${RL ? '' : 'バスの検索は使えます。'}</p>` : ''}${hs.length ? `<div class="tr-h2">最近の検索<button type="button" class="tr-clr" data-a="hclr">消す</button></div>${hs.slice(0, 6).map(h => `<button type="button" class="tr-hs" data-a="hist" data-v="${S.hist.indexOf(h)}">${RL ? '' : sv(h.kind === 'bus' ? BUS : TRAIN)}<span>${esc(h.from.n)} → ${esc(h.to.n)}</span>${sv(IC.next, 'gt')}</button>`).join('')}` : ''}</div>`;
  }
  const whenTx = q => q ? jd(q.at) + ' ' + hm(q.at) + (q.by === 'arr' ? ' 着' : ' 発') : '';
  const top = () => `<div class="tr-top"><button type="button" class="tr-bk" data-a="edit" aria-label="条件に戻る">${sv(IC.back)}</button><button type="button" class="tr-tt" data-a="edit"><b>${esc(S.from.n)} → ${esc(S.to.n)}</b><small>${R && R.q ? whenTx(R.q) + '・' : ''}${S.kind === 'bus' ? 'バス' : '列車'}${S.direct ? '・乗り換えなし' : ''}${R && R.items.length && !R.real ? '・時刻は目安' : ''}</small></button>${CLR}</div>`;
  const xTx = n => n ? '乗り換え' + n + '回' : '乗り換えなし', rides = i => i.legs.filter(l => l.k !== 'walk');
  const colOf = l => l.c && !/^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(l.c) ? l.c : (MODE[l.k] || MODE.other)[1];
  const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return v[0] * .299 + v[1] * .587 + v[2] * .114; };
  const BT = Object.fromEntries(BTYPE), nameOf = l => l.k !== 'bus' ? l.n : /^(高速|空港|夜行)$/.test(l.n) ? BT[l.bt] || l.n + 'バス' : l.n.replace(/^([^：:]{1,14})[：:].*→.*$/, '$1');   // 「高速」「空港」だけの路線名は、種類の名前にする。「会社：起点→終点」の長い名前は、前だけ
  const btTx = i => [...new Set(i.legs.filter(l => l.bt && l.bt !== 'route' && nameOf(l) !== BT[l.bt]).map(l => BT[l.bt]))].map(t => t + '・').join('');
  const chip = l => { const c = colOf(l); return `<span class="tr-ln" style="background:${c};color:${lum(c) > 165 ? '#1c1c1e' : '#fff'}">${esc(nameOf(l) || (MODE[l.k] || MODE.other)[0])}</span>`; };
  function rowHtml(i) {
    const r = rides(i);
    return `<button type="button" class="tr-rw${i.id === sel ? ' on' : ''}" data-a="row" data-v="${i.id}"><span class="tr-l1"><b>${hm(i.d)}</b><i></i><b>${hm(i.a)}</b>${plus(i.d, i.a)}<em>${dur(i.m)}</em><span class="pr">${i.sum != null ? yen(i.sum) : '<small>運賃は不明</small>'}</span></span>
      <span class="tr-lc">${r.length ? r.map(chip).join('') : '<span class="tr-ln w">徒歩だけ</span>'}</span><small>${btTx(i)}${r.length ? xTx(i.x) : ''}${i.w ? (r.length ? '・' : '') + '徒歩' + i.w + '分' : ''}${i.ex ? '・特急料金など' + yen(i.ex) + 'を含む' : ''}</small></button>`;
  }
  const no = (t, b = '') => `<div class="tr-no">${t}${b}</div>`, link = (c = 'g') => R && R.q ? `<a class="tr-bt ${c}" href="${gmap(R.q)}" target="_blank" rel="noopener">${sv(IC.out)}Googleマップで調べる</a>` : '';
  function listHtml() {
    if (R.busy) return `<div class="tr-wait">${sv(S.kind === 'bus' ? BUS : TRAIN)}<span>経路をさがしています</span></div>` + '<div class="tr-sk"><i></i><i></i></div>'.repeat(3);
    if (R.err) return no(esc(ERR[R.err] || ERR.upstream_busy), /limit|total|quota|configured|auth/.test(R.err) ? link() : `<button type="button" class="tr-bt" data-a="retry">もう一度さがす</button>${link()}`);
    const cut = S.kind === 'bus' && BTYPE.some(b => S.off[b[0]]), kinds = BTYPE.filter(b => !S.off[b[0]]).map(b => b[1]).join('・');
    if (!R.items.length) return no(S.kind === 'bus' ? `この条件の${cut ? esc(kinds) : 'バス'}は見つかりませんでした。<br><small>${cut && !S.off.night && S.off.route ? '高速バス・夜行バスは、時刻表のデータが公開されていない会社が多くあります。' : 'まだ対応していない会社のバスもあります。'}</small>` : 'この条件の経路は見つかりませんでした。', (cut ? '<button type="button" class="tr-bt" data-a="allbt">すべてのバスでさがす</button>' : '') + (S.direct ? '<button type="button" class="tr-bt" data-a="nodirect">乗り換えありでさがす</button>' : '') + (S.kind === 'bus' && ready('train') ? '<button type="button" class="tr-bt" data-a="other" data-v="train">列車でさがす</button>' : '') + link());
    return (R.q.note ? `<p class="tr-p">${esc(R.q.note)}</p>` : '') + rows().map(rowHtml).join('') + (R.real ? `<div class="tr-mv"><button type="button" data-a="prev">前の便</button><button type="button" data-a="nextt">あとの便</button></div>` : '') + crHtml();
  }
  const crHtml = () => (view === 'detail' && cur() && cur().legs.some(rough) ? '<p class="tr-p">地図の点線は、停留所どうしを結んだ線です（実際に通る道とは違います）。</p>' : '') + (R.credit && R.credit.length ? `<p class="tr-cr">${R.official ? '' : '交通事業者の公式の情報ではありません。正確さは保証されません。<br>'}データ：${R.credit.map(c => c.u && /^https:\/\//.test(c.u) ? `<a href="${esc(c.u)}" target="_blank" rel="noopener">${esc(c.t)}</a>` : esc(c.t)).join('、')}</p>` : '');
  const sortHtml = () => { const has = R.items.some(i => i.sum != null), best = k => { const r = [...R.items].sort(CMP[k])[0]; return k === 'a' ? hm(R.q.by === 'arr' ? r.d : r.a) + (R.q.by === 'arr' ? '発' : '着') : k === 's' ? yen(r.sum) : r.x ? r.x + '回' : 'なし'; }; return `<div class="tr-seg s">${[['a', R.q.by === 'arr' ? '遅く出る' : '早く着く'], ...(has ? [['s', '安い']] : []), ['x', '乗り換え']].map(([k, l]) => `<button type="button" data-a="sort" data-v="${k}" class="${sort === k ? 'on' : ''}" aria-pressed="${sort === k}">${l}<em>${best(k)}</em></button>`).join('')}</div>`; };
  const foot = b => `<div class="tr-ft"><small>${R.real ? '遅れ・運休は入っていません。乗る前に、公式の案内で確かめてください。' : '時刻は、平均の待ち時間から計算した<b>目安</b>です。実際の時刻表とは違います。'}</small>${b}</div>`;

  // くわしい経路
  function detailHtml() {
    const i = cur(), L = i.legs, st = (s, a, d, end) => `<div class="tr-nd${end ? ' e' : ''}"><span class="t">${a && d && a !== d ? `<i>${hm(a)}着</i>${hm(d)}` : hm(a || d)}</span><span class="o"></span><span class="b"><b>${esc(s.n)}</b>${s.no || s.pf ? `<small>${[s.no, s.pf && (/^[0-9A-Za-z]{1,3}$/.test(s.pf) ? s.pf + '番のりば' : s.pf)].filter(Boolean).map(esc).join('・')}</small>` : ''}</span></div>`;
    let h = '', open = null;
    L.forEach((l, n) => {
      const p = L[n - 1]; h += st(l.f.n || !p ? l.f : p.t, p && p.a, l.d, !n);
      const w = l.k === 'walk', fare = [l.fare != null && l.fare > 0 ? '運賃' + yen(l.fare) : '', l.ex ? '特急料金など' + yen(l.ex) : ''].filter(Boolean).join('・');
      h += `<div class="tr-lg${w ? ' w' : ''}" style="--lc:${colOf(l)}"><span class="t"></span><span class="o"></span><span class="b">${w ? `<span class="wk">${sv(IC.walk)}徒歩 ${dur(l.m)}</span>` : `${chip(l)}<small>${[l.bt && l.bt !== 'route' && nameOf(l) !== BT[l.bt] ? BT[l.bt] : '', l.ty && !l.n.includes(l.ty) ? l.ty : '', l.to ? (/行き?$/.test(l.to) ? l.to : l.to + '行き') : '', l.co && !l.n.includes(l.co) ? l.co : ''].filter(Boolean).map(esc).join('・')}</small><small>${dur(l.m)}${l.km ? '・' + (l.km < 10 ? l.km.toFixed(1) : Math.round(l.km)) + 'km' : ''}${fare ? '・' + fare : ''}</small>${l.st && l.st.length ? `<details><summary>途中の${l.st.length}駅</summary><p>${l.st.map(esc).join('、')}</p></details>` : ''}`}</span></div>`;
      open = l;
    });
    h += st(open.t, open.a, null, true);
    return `<div class="tr-top"><button type="button" class="tr-bk" data-a="list" aria-label="一覧に戻る">${sv(IC.back)}</button><div class="tr-tt"><b>${hm(i.d)} → ${hm(i.a)}${plus(i.d, i.a)}</b><small>${jd(i.d)}・${dur(i.m)}・${xTx(i.x)}${R.real ? '' : '・時刻は目安'}</small></div><div class="tr-sum"><b>${i.sum != null ? yen(i.sum) : ''}</b><small>${i.sum == null ? '運賃は不明' : i.ex ? `運賃${yen(i.fare)}＋料金${yen(i.ex)}` : i.ic != null && i.ic !== i.fare ? 'ICカード' + yen(i.ic) : '大人1人'}</small></div></div>
      <div class="tr-ls dt"><div class="tr-tl">${h}</div>${i.ex ? '<p class="tr-p">特急料金は、通常期の大人1人分の目安です（自由席がある列車は自由席の料金）。</p>' : ''}${trk() && noMap() ? '<p class="tr-p">現在地の追跡中は、この経路の線を地図に出しません。</p>' : ''}${crHtml()}</div>` + foot(link('g').replace('で調べる', RL || !R.real ? 'で時刻を見る' : 'で見る'));
  }

  // 駅・場所を選ぶ
  const pRow = (p, i, ic) => `<button type="button" class="tr-pr" data-a="set" data-v="${i}">${sv(ic)}<span><b>${esc(p.n)}</b>${p.s ? `<small>${esc(p.s)}</small>` : ''}</span></button>`;
  let PL = [], pq = '', sg = { q: '', a: [] }, pl = { q: '', a: null }, sgT = 0;
  // 停留所の候補：もう片方の地点（決まっていなければ、いま見ている地図の中心）に近い順。同じ名前の停留所が全国にあるため
  function nearRef() { const o = S[pickFor === 'from' ? 'to' : 'from']; if (o) return o; try { const c = map.getCenter(); return { lat: c.lat(), lng: c.lng() }; } catch (e) { return null; } }
  function pickList() {
    PL = []; const add = (h, a, ic) => a.length ? `<h4>${h}</h4>` + a.map(p => { PL.push(p); return pRow(p, PL.length - 1, ic(p)); }).join('') : '', q = pq.trim(), bus = S.kind === 'bus';
    if (!q) {
      const seen = new Set(), rc = S.hist.flatMap(h => [h.from, h.to]).filter(p => !seen.has(p.n + p.s) && seen.add(p.n + p.s)).slice(0, 6);
      const pts = (typeof points !== 'undefined' ? points : []).map((p, i) => ({ n: (RL ? bare(p) : p.label) || '地点' + (i + 1), lat: p.lat, lng: p.lng, st: RL ? 1 : 0, s: '' })).filter(p => p.n && isFinite(p.lat)).slice(0, 12), pins = RL ? [] : (typeof savedPins !== 'undefined' ? savedPins : []).map(p => ({ n: p.name, lat: p.lat, lng: p.lng, s: '' })).filter(p => p.n).slice(0, 12);
      return `<button type="button" class="tr-pr" data-a="here">${sv(IC.here)}<span><b>現在地</b></span></button><button type="button" class="tr-pr" data-a="onmap">${sv(IC.pin)}<span><b>地図で選ぶ</b></span></button>` + add('最近えらんだ所', rc, p => p.st ? TRAIN : IC.pin) + add(RL ? '経路の駅' : 'ルートの地点', pts, () => RL ? TRAIN : IC.pin) + add('保存したピン', pins, () => IC.pin);
    }
    const s = stFind(q, bus ? 6 : 14).map(place), stops = bus && sg.q === q ? sg.a.slice() : [], ref = nearRef(), spots = pl.q === q && pl.a ? pl.a : [];
    if (ref) stops.sort((a, b) => dist(a, ref) - dist(b, ref)); const far = s.length && stops.length && ref && dist(stops[0], ref) > 150;   // 遠くの停留所しかないときは、駅を先に出す
    return (far ? '' : add('停留所', stops, () => BUS)) + add('駅', s, () => TRAIN) + (far ? add('停留所', stops, () => BUS) : '') + add('場所', spots, () => IC.pin)
      + (pl.q === q && pl.a === null ? '<p class="tr-p">さがしています…</p>' : pl.q === q ? (spots.length ? '' : '<p class="tr-p">場所は見つかりませんでした。</p>') : `<button type="button" class="tr-pr f" data-a="spot">${sv(IC.find)}<span><b>「${esc(q)}」を施設・住所からさがす</b></span></button>`) + (!ST && stP ? '<p class="tr-p">駅の一覧を読み込んでいます…</p>' : '');
  }
  const pickHtml = () => `<div class="tr-top"><button type="button" class="tr-bk" data-a="back" aria-label="戻る">${sv(IC.back)}</button><div class="tr-tt"><b>${pickFor === 'from' ? '出発する所' : '到着する所'}</b></div></div><label class="tr-q">${sv(IC.find)}<input id="trQ" type="text" placeholder="${S.kind === 'bus' ? '停留所・駅・施設・住所' : '駅の名前（ひらがなも可）・施設・住所'}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label><div class="tr-ls" id="trPl">${pickList()}</div>`;
  const plist = () => { const e = $('trPl'); if (e) e.innerHTML = pickList(); };
  function onQ(v) {
    pq = v; plist(); clearTimeout(sgT); const q = v.trim(); if (S.kind !== 'bus' || q.length < 2) return;
    sgT = setTimeout(() => call('suggest?q=' + encodeURIComponent(q.slice(0, 40)), null, 12000).then(j => { if (pq.trim() !== q) return; const seen = new Set(); sg = { q, a: (j.items || []).filter(p => p.k === 'stop').map(p => ({ n: p.n, lat: p.lat, lng: p.lng, s: (p.s || '').replace(/\s*[(（][\x20-\x7e]+[)）]$/, '') })).filter(p => { const k = nn(p.n) + Math.round(p.lat * 200) + Math.round(p.lng * 200); return !seen.has(k) && seen.add(k); }).slice(0, 8) }; if (view === 'pick') plist(); }).catch(() => {}), 350);
  }
  function spot() {   // 施設・住所：Google の検索（押したときだけ）
    const q = pq.trim(); if (!q) return; pl = { q, a: null }; plist();
    Promise.all([textSearchItems(q), geocodeItems(q)]).then(([a, b]) => mergeSearchItems(a, b)).catch(() => []).then(a => { if (pl.q !== q) return; pl.a = (a || []).filter(p => p && isFinite(p.lat) && isFinite(p.lng)).slice(0, 8).map(p => ({ n: String(p.name || p.label || q).slice(0, 60), lat: +p.lat, lng: +p.lng, s: shortAddr(p.sub || '').slice(0, 60) })); if (view === 'pick') plist(); });
  }

  let lastV = ''; const SC = {}, scBox = () => getComputedStyle(panel).overflowY === 'auto' ? panel : panel.querySelector('.tr-ls');
  function render() {
    if (!panel || !on) return; const a = document.activeElement, keep = a && panel.contains(a) && a.dataset && a.dataset.a ? [a.dataset.a, a.dataset.v] : null;
    if (lastV && scBox()) SC[lastV] = scBox().scrollTop; const y = lastV === view || (lastV === 'detail' && view === 'list') ? SC[view] || 0 : 0;
    panel.className = 'tr open v-' + view + (mini && phone() ? ' mini' : '');
    panel.innerHTML = view === 'pick' ? pickHtml() : grip() + (view === 'detail' && cur() ? detailHtml() : view === 'list' && R ? top() + (R.items.length > 1 ? sortHtml() : '') + `<div class="tr-ls" id="trLs">${listHtml()}</div>` + (R.items.length ? foot(`<button type="button" class="tr-bt" data-a="detail">くわしく</button>`) : '') : inputHtml());
    const n = scBox(); if (n) n.scrollTop = y; lastV = view;
    if (keep) { const b = [...panel.querySelectorAll('[data-a]')].find(e => e.dataset.a === keep[0] && e.dataset.v === keep[1]); if (b) b.focus({ preventScroll: true }); }
  }

  /* ---------- 操作 ---------- */
  function pick(k) { pickFor = k; pq = ''; sg = { q: '', a: [] }; pl = { q: '', a: null }; view = 'pick'; render(); stLoad().then(() => { if (view === 'pick') plist(); }).catch(() => say('駅の一覧を読み込めませんでした')); setTimeout(() => { const i = $('trQ'); if (i) i.focus(); }, 30); }
  function put(p) { S[pickFor] = p; endMap(); const o = pickFor === 'from' ? 'to' : 'from'; view = 'input'; R = null; sel = null; mini = false; if (!S[o]) { pick(o); draw(true); return; } render(); draw(true); }
  function endMap() { if (mapPick) { google.maps.event.removeListener(mapPick); mapPick = null; map.setOptions({ draggableCursor: null }); } }
  function onMap() {
    view = 'input'; mini = true; render(); say('地図を' + (matchMedia('(pointer:coarse)').matches ? 'タップ' : 'クリック') + 'して、' + (pickFor === 'from' ? '出発' : '到着') + 'する所を選んでください'); endMap(); map.setOptions({ draggableCursor: 'crosshair' });
    mapPick = map.addListener('click', e => { if (!e.latLng) return; if (e.stop) e.stop(); const p = { lat: e.latLng.lat(), lng: e.latLng.lng() }, go = () => { const n = nearSt(p); put(n && n.d < .25 ? place(n.s) : { n: '地図で選んだ場所', lat: p.lat, lng: p.lng, st: 0, s: n && n.d < 30 ? n.s.n + '駅の近く' : '' }); }; stLoad().then(go, go); });
  }
  function here() {
    if (!navigator.geolocation) { say('現在地に対応していません'); return; } const k = pickFor; showStatus('現在地を取得中…', true);
    navigator.geolocation.getCurrentPosition(g => { statusEl.classList.remove('show'); if (!on || view !== 'pick' || pickFor !== k) return; put({ n: '現在地', lat: g.coords.latitude, lng: g.coords.longitude, st: 0, s: '', cur: 1 }); }, e => say(geoErrMsg(e)), { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }
  const ACT = {
    mini() { mini = !mini; render(); }, reset() { const k = S.kind; zero(); S.kind = k; render(); draw(true); },
    kind(v) { S.kind = v; save(); render(); }, by(v) { const n = new Date(); if (v !== 'now' && S.by === 'now') { S.date = iso(n); S.time = hmOf(n); } S.by = v; render(); }, off(v) { if (!S.off[v] && BTYPE.some(b => b[0] === v) && BTYPE.every(b => b[0] === v || S.off[b[0]])) { say('バスの種類を、1つ以上選んでください'); return; } S.off[v] = S.off[v] ? 0 : 1; render(); }, direct() { S.direct = !S.direct; render(); },
    pick, swap() { [S.from, S.to] = [S.to, S.from]; render(); draw(false); }, search() { search(); }, retry() { search(R && R.q && R.q.at, R && R.q && R.q.by); }, nodirect() { S.direct = false; ACT.retry(); }, allbt() { BTYPE.forEach(b => { delete S.off[b[0]]; }); ACT.retry(); }, other(v) { S.kind = v; ACT.retry(); },
    hist(v) { const h = S.hist[+v]; if (!h) return; S.kind = h.kind; S.from = h.from; S.to = h.to; search(); }, hclr() { S.hist = []; save(); render(); },
    edit() { seq++; view = 'input'; mini = false; render(); draw(false); }, list() { view = 'list'; render(); draw(false); }, sort(v) { sort = v; const r = rows(); sel = r.length ? r[0].id : null; render(); draw(false); },
    row(v) { if (sel === v) { ACT.detail(); return; } sel = v; render(); draw(false); }, detail() { if (!cur()) return; view = 'detail'; mini = false; render(); draw(false); },
    // 前の便・あとの便：いまの一覧のいちばん早く着く便の少し前・いちばん早く出る便の少し後ろを、もう一度たずねる
    prev() { search(addMin(R.items.map(i => i.a).sort()[0], -1), 'arr'); }, nextt() { search(addMin(R.items.map(i => i.d).sort()[0], 1), 'dep'); },
    back() { view = 'input'; endMap(); render(); }, set(v) { const p = PL[+v]; if (p) put(Object.assign({ st: 0, s: '' }, p)); }, here, onmap: onMap, spot,
  };
  function zero() { seq++; endMap(); clearTimeout(sgT); Object.assign(S, FIRST(), { kind: S.kind }); R = null; sel = null; sort = 'a'; view = 'input'; mini = false; lastV = ''; for (const k in SC) delete SC[k]; }
  const onClick = e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled || !panel.contains(b)) return; const f = ACT[b.dataset.a]; if (f) f(b.dataset.v); };
  function onInput(e) { if (e.target.id === 'trQ') onQ(e.target.value); else if (e.target.id === 'trDate') S.date = e.target.value; else if (e.target.id === 'trTime') S.time = e.target.value; }
  function onKey(e) { if (e.isComposing) return; if (e.key === 'Enter' && e.target.id === 'trQ') { e.preventDefault(); const b = panel.querySelector('#trPl [data-a=set]'); if (!e.target.value.trim()) return; if (b) b.click(); else spot(); } else if (e.key === 'Escape' && view !== 'input') { e.stopPropagation(); if (view === 'pick') ACT.back(); else if (view === 'detail') ACT.list(); else ACT.edit(); } }

  /* ---------- 地図の線 ---------- */
  // NAVITIME の経路は、現在地に合わせて動く地図では使えず、画像や印刷にもできない（規約）。追跡中は線を出さない。画像出力の前には noImg を見て閉じる（img-export.js）
  const trk = () => { try { return liveWatchId != null; } catch (e) { return false; } }, noMap = () => !!(R && /navitime/i.test(R.src || ''));
  let shp = [], shpK = '';
  const wipe = () => { shp.forEach(s => s.setMap(null)); shp = []; };
  const dark = () => { try { return mapIsDark(); } catch (e) { return false; } };
  const dot = (p, n, c, big) => new google.maps.Marker({ map, position: p, title: n || '', zIndex: 60 + (big ? 1 : 0), icon: { path: google.maps.SymbolPath.CIRCLE, scale: big ? 7 : 4.5, fillColor: '#fff', fillOpacity: 1, strokeColor: c, strokeWeight: big ? 4 : 2.5, labelOrigin: new google.maps.Point(0, big ? 2.6 : 3) }, label: n && big ? { text: n, color: dark() ? '#fff' : '#1c1c1e', fontSize: '12.5px', fontWeight: '700', className: 'tr-ml' + (dark() ? ' d' : '') } : undefined, clickable: false });
  const rough = l => l.k !== 'walk' && l.line.length <= 2 && l.f.lat != null && l.t.lat != null && dist(l.f, l.t) > 1;   // 道すじのデータがなく、停留所どうしを結んだだけの線 → 点線にする
  function draw(refit) {
    if (typeof map === 'undefined' || !map) return; const i = on && view !== 'input' && view !== 'pick' ? cur() : null, hide = i && trk() && noMap(), a = on ? S.from : null, b = on ? S.to : null, k = [i && !hide ? R.q.at + sel + R.src + R.items.length : '', a ? a.lat + ',' + a.lng : '', b ? b.lat + ',' + b.lng : '', dark()].join('|');
    if (k !== shpK) {
      wipe(); shpK = k; const cs = dark() ? '#0c0e13' : '#fff';
      if (i && !hide) i.legs.forEach((l, n) => {
        const w = l.k === 'walk', path = (l.line.length > 1 ? l.line : [l.f, l.t].filter(p => p.lat != null).map(p => [p.lat, p.lng])).map(p => ({ lat: p[0], lng: p[1] })); if (path.length < 2) return;
        if (w) shp.push(new google.maps.Polyline({ map, path, strokeOpacity: 0, zIndex: 41, clickable: false, icons: [{ icon: { path: google.maps.SymbolPath.CIRCLE, scale: 2.4, fillColor: dark() ? '#c7c7cc' : '#5b6472', fillOpacity: 1, strokeColor: cs, strokeWeight: 1 }, offset: '0', repeat: '9px' }] }));
        else if (rough(l)) { const dash = (c, o, wt, z) => new google.maps.Polyline({ map, path, strokeOpacity: 0, zIndex: z, clickable: false, icons: [{ icon: { path: 'M 0,-1 0,1', strokeColor: c, strokeOpacity: o, strokeWeight: wt, scale: 3.4 }, offset: '0', repeat: '16px' }] }); shp.push(dash(cs, 1, 7, 42), dash(colOf(l), 1, 4.2, 43)); [path[0], path[path.length - 1]].forEach((p, e) => shp.push(dot(p, e ? l.t.n : l.f.n, colOf(l), false))); }
        else { shp.push(new google.maps.Polyline({ map, path, strokeColor: cs, strokeOpacity: 1, strokeWeight: 8, zIndex: 42, clickable: false }), new google.maps.Polyline({ map, path, strokeColor: colOf(l), strokeOpacity: 1, strokeWeight: 4.6, zIndex: 43, clickable: false })); [path[0], path[path.length - 1]].forEach((p, e) => shp.push(dot(p, e ? l.t.n : l.f.n, colOf(l), false))); }
      });
      [a, b].forEach((p, n) => { if (p) shp.push(dot({ lat: p.lat, lng: p.lng }, p.n, n ? '#c92a2a' : '#1c7c3c', true)); });
    }
    if (refit && a) fit(i && !hide ? i : null);
  }
  function fit(i) {
    if (trk() && liveFollow) return; const b = new google.maps.LatLngBounds(), pt = [S.from, S.to].filter(Boolean); pt.forEach(p => b.extend({ lat: p.lat, lng: p.lng })); if (i) i.legs.forEach(l => l.line.forEach(p => b.extend({ lat: p[0], lng: p[1] })));
    if (!i && pt.length < 2) { map.panTo({ lat: pt[0].lat, lng: pt[0].lng }); return; }
    const r = panel.getBoundingClientRect(), m = map.getDiv().getBoundingClientRect(), t = $('topbar') ? $('topbar').getBoundingClientRect().bottom - m.top : 100, side = r.width < m.width * .8;
    map.fitBounds(b, side ? { top: Math.min(90, m.height * .2), left: r.right - m.left + 50, right: land() ? 60 : 110, bottom: Math.min(60, m.height * .15) } : { top: Math.max(60, t + 40), left: 44, right: 44, bottom: Math.max(30, m.bottom - r.top + 26) });
  }

  /* ---------- 見た目 ---------- */
  const css = document.createElement('style');
  css.textContent = `
:root{--c-transit:#2b8a3e;--tr-bg:#fff;--tr-lift:#fff;} html[data-theme="dark"]{--c-transit:#2f9e4b;--tr-bg:#1c1c1e;--tr-lift:#48484a;}
.tr{display:none;position:fixed;z-index:1060;left:12px;top:calc(108px + var(--qk,0px) + env(safe-area-inset-top));width:400px;bottom:30px;border-radius:20px;padding:14px 14px 0;background:var(--tr-bg);color:var(--fg);box-shadow:var(--elev,0 10px 30px rgba(0,0,0,.18));font-size:13px;overflow:hidden;box-sizing:border-box;flex-direction:column;} .tr.open{display:flex;} .tr *{box-sizing:border-box;}
.tr button{font:inherit;color:inherit;background:none;border:none;padding:0;margin:0;cursor:pointer;text-align:inherit;-webkit-tap-highlight-color:transparent;} .tr button:disabled{cursor:default;opacity:.45;} .tr :is(button,a,input,summary):focus-visible{outline:2px solid var(--accent);outline-offset:1px;}
.tr b{font-weight:700;} .tr small{color:var(--muted);font-size:11px;} .tr .svgi{width:16px;height:16px;flex:none;} .tr .gt{color:var(--tert,var(--muted));} .tr sup{font-size:10px;font-weight:600;color:var(--muted);margin-left:2px;line-height:0;}
.tr-grip{display:none;} .tr-h{display:flex;align-items:center;gap:8px;margin:0 2px;flex:none;} .tr-h b{font-size:17px;} .tr .tr-clr{position:relative;margin-left:auto;padding:4px 2px;color:var(--accent);font-size:13.5px;font-weight:600;line-height:1.2;flex:none;} .tr-clr::after{content:"";position:absolute;inset:-9px -10px;}
.tr-seg{display:flex;gap:3px;padding:3px;margin-top:9px;border-radius:12px;background:var(--fill,rgba(120,120,128,.12));flex:none;} .tr-seg button{flex:1;padding:7px 0 6px;border-radius:9.5px;text-align:center!important;font-weight:600;line-height:1.3;font-size:12.5px;color:var(--muted);} .tr-seg .on{background:var(--tr-lift);color:var(--fg);box-shadow:0 1px 4px rgba(0,0,0,.14);} .tr-seg em{display:block;font-style:normal;font-size:11px;font-variant-numeric:tabular-nums;} .tr-seg .on em{color:var(--accent);} .tr-seg.k button{display:flex;align-items:center;justify-content:center;gap:6px;font-size:13.5px;} .tr-seg.k .on .svgi{color:var(--c-transit);} .tr-seg.s button{padding:5px 0 4px;}
.tr-od{display:flex;align-items:center;gap:8px;margin-top:9px;padding:0 10px 0 13px;border-radius:14px;background:var(--fill,rgba(120,120,128,.12));flex:none;} .tr-od>div{flex:1;min-width:0;} .tr-od>div button{display:flex;align-items:baseline;gap:10px;width:100%;min-height:46px;padding:12px 0;} .tr-od>div button+button{border-top:.5px solid var(--line);} .tr-od small{flex:none;width:24px;} .tr-od b{font-size:16.5px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .tr-od b.nil{color:var(--accent);font-weight:600;} .tr-od em{font-style:normal;font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 100 auto;min-width:0;}
.tr .tr-sw{flex:none;width:36px;height:36px;border-radius:50%;background:var(--tr-lift);display:grid;place-items:center;color:var(--accent);box-shadow:0 1px 3px rgba(0,0,0,.14);}
.tr-dt{display:flex;gap:8px;margin-top:8px;flex:none;} .tr-dt input{flex:1 1 0;min-width:0;height:42px;padding:0 11px;border:none;border-radius:12px;background:var(--fill,rgba(120,120,128,.12));color:var(--fg);font:600 16px/1 inherit;font-family:inherit;font-variant-numeric:tabular-nums;-webkit-appearance:none;appearance:none;} .tr-dt input:first-child{flex-grow:1.5;} html[data-theme="dark"] .tr-dt input{color-scheme:dark;}
.tr-ch{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0;flex:none;} .tr-ch button{display:inline-flex;align-items:center;gap:3px;min-height:32px;padding:0 10px;border-radius:99px;border:1px solid var(--line);font-size:12px;font-weight:600;white-space:nowrap;color:var(--muted);} .tr-ch small{align-self:center;margin:0 1px;} .tr-ch.b{margin-top:7px;} .tr-ch .svgi{width:13px;height:13px;stroke-width:2.8;} .tr-ch .on{background:var(--accent-weak);border-color:transparent;color:var(--accent);}
.tr .tr-bt{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:38px;padding:0 15px;border-radius:12px;background:var(--btn-c,var(--accent-btn));color:#fff;font-weight:700;font-size:13px;white-space:nowrap;text-decoration:none;text-align:center;} .tr .tr-bt.g{background:var(--accent-weak);color:var(--accent);} .tr .tr-bt.go{height:40px;font-size:14.5px;margin:12px 0 12px;}
.tr-ls{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;margin:0 -14px;padding:4px 14px 10px;} .tr-ls.in{padding-top:0;} .tr-h2{display:flex;align-items:center;margin:2px 2px 0;font-size:11.5px;font-weight:600;color:var(--muted);} .tr-h2 .tr-clr{font-size:12px!important;}
.tr .tr-hs{width:100%;display:flex;align-items:center;gap:9px;min-height:42px;padding:4px 2px;border-bottom:.5px solid var(--line);font-weight:600;font-size:13.5px;} .tr-hs span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .tr-hs .svgi:first-child{color:var(--c-transit);}
.tr-p{margin:8px 2px;font-size:11.5px;line-height:1.55;color:var(--muted);} .tr-cr{margin:12px 2px 4px;font-size:10.5px;line-height:1.55;color:var(--muted);overflow-wrap:anywhere;} .tr-cr a{color:inherit;}
.tr-top{display:flex;align-items:center;gap:6px;flex:none;min-height:40px;} .tr .tr-bk{flex:none;width:32px;height:40px;margin-left:-7px;display:grid;place-items:center;color:var(--accent);} .tr .tr-bk .svgi{width:22px;height:22px;} .tr-tt{flex:1;min-width:0;} .tr-tt b{display:block;font-size:16px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums;} .tr-tt small{display:block;} .tr-sum{text-align:right;flex:none;} .tr-sum b{display:block;font-size:18px;line-height:1.25;font-variant-numeric:tabular-nums;} .tr-sum small{display:block;}
.tr .tr-rw{width:100%;display:block;padding:11px 0;border-bottom:.5px solid var(--line);} .tr .tr-rw.on{width:calc(100% + 16px);margin:0 -8px;padding:11px 8px;border-radius:13px;background:var(--accent-weak);border-color:transparent;} @media (hover:hover){.tr .tr-rw:not(.on):hover{width:calc(100% + 16px);margin:0 -8px;padding:11px 8px;border-radius:13px;background:var(--fill,rgba(120,120,128,.12));border-color:transparent;}}
.tr-l1{display:flex;align-items:center;gap:7px;} .tr-l1>b{font-size:17px;line-height:1.25;font-variant-numeric:tabular-nums;} .tr-l1 i{width:18px;height:1.5px;background:var(--tert,var(--muted));opacity:.7;} .tr-l1 em{font-style:normal;font-size:12px;font-weight:600;color:var(--muted);} .tr-l1 sup{margin-left:-4px;} .tr-l1 .pr{margin-left:auto;font-size:16.5px;font-weight:700;font-variant-numeric:tabular-nums;} .tr-lc{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 4px;}
.tr-ln{display:inline-block;max-width:100%;padding:2px 7px;border-radius:6px;font-size:11px;font-weight:700;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .tr-ln.w{background:var(--fill-2,rgba(120,120,128,.2));}
.tr-mv{display:flex;gap:8px;margin-top:10px;} .tr-mv button{flex:1;min-height:38px;border-radius:11px;background:var(--fill,rgba(120,120,128,.12));color:var(--accent);font-weight:600;text-align:center;}
.tr-ft{flex:none;margin:0 -14px;padding:9px 14px 11px;border-top:.5px solid var(--line);display:flex;gap:10px;align-items:center;} .tr-ft small{flex:1;line-height:1.45;font-size:10.5px;} .tr-ft small b{color:var(--fg);}
.tr-no{padding:22px 10px;text-align:center;line-height:1.7;font-size:13px;} .tr-no .tr-bt{display:flex!important;width:min(250px,100%);margin:10px auto 0;}
.tr-wait{display:flex;flex-direction:column;align-items:center;gap:4px;padding:16px 0 10px;font-weight:600;} .tr .tr-wait .svgi{width:26px;height:26px;color:var(--c-transit);animation:trm 1.6s ease-in-out infinite;} @keyframes trm{0%,100%{transform:translateX(-16px);}50%{transform:translateX(16px);}} .tr-sk{padding:12px 0;} .tr-sk i{display:block;height:20px;width:70%;border-radius:8px;background:var(--fill,rgba(120,120,128,.12));margin-bottom:7px;} .tr-sk i+i{width:45%;} @media (prefers-reduced-motion:reduce){.tr .tr-wait .svgi{animation:none;}}
.tr-tl{padding:6px 0 2px;} .tr-nd,.tr-lg{display:grid;grid-template-columns:50px 16px minmax(0,1fr);gap:9px;} .tr-tl .t{text-align:right;font-weight:700;font-size:13px;font-variant-numeric:tabular-nums;line-height:20px;} .tr-tl .t i{display:block;font-style:normal;font-size:10.5px;font-weight:600;color:var(--muted);line-height:14px;} .tr-nd{align-items:center;} .tr-nd .o{width:12px;height:12px;margin:0 auto;border-radius:50%;border:2.5px solid var(--fg);background:var(--tr-bg);} .tr-nd.e .o{background:var(--fg);} .tr-nd .b b{font-size:14.5px;} .tr-nd .b small{margin-left:6px;}
.tr-lg .o{width:6px;margin:0 auto;background:var(--lc);border-radius:3px;min-height:100%;} .tr-lg.w .o{width:0;border-left:4px dotted var(--tert,var(--muted));background:none;border-radius:0;} .tr-lg .b{padding:8px 0 10px;min-width:0;} .tr-lg .b>small{display:block;margin-top:3px;line-height:1.4;} .tr-lg .wk{display:flex;align-items:center;gap:4px;font-size:12px;font-weight:600;color:var(--muted);} .tr-lg summary{margin-top:4px;font-size:11.5px;font-weight:600;color:var(--accent);cursor:pointer;min-height:24px;line-height:24px;} .tr-lg details p{margin:0;font-size:11.5px;line-height:1.7;color:var(--muted);}
.tr-q{display:flex;align-items:center;gap:8px;height:44px;padding:0 12px;margin-top:4px;border-radius:12px;background:var(--fill,rgba(120,120,128,.12));flex:none;} .tr .tr-q input,.tr .tr-q input:focus{flex:1;min-width:0;height:auto;padding:0;border:none;background:none;outline:none!important;box-shadow:none;color:var(--fg);font-size:16px;font-family:inherit;} .tr-q .svgi{color:var(--muted);} .tr-q:focus-within{box-shadow:inset 0 0 0 2px var(--accent);}
.tr h4{margin:14px 2px 2px;font-size:11.5px;font-weight:600;color:var(--muted);} .tr .tr-pr{width:100%;display:flex;align-items:center;gap:11px;min-height:46px;padding:5px 2px;border-bottom:.5px solid var(--line);} .tr-pr>.svgi{color:var(--muted);width:18px;height:18px;} .tr-pr span{flex:1;min-width:0;} .tr-pr b{display:block;font-size:14.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .tr-pr small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .tr-pr.f b{font-size:13px;color:var(--accent);white-space:normal;} @media (hover:hover){.tr .tr-pr:hover,.tr .tr-hs:hover{background:var(--fill,rgba(120,120,128,.12));}}
.tr-ml{padding:1px 6px;border-radius:6px;background:rgba(255,255,255,.92);box-shadow:0 1px 3px rgba(0,0,0,.25);} .tr-ml.d{background:rgba(28,28,30,.92);}
body:has(.tr.open) :is(#mapLegend,#bufClear,#isoClearFab){visibility:hidden;}
@media (min-width:601px) and (min-height:521px){.tr:is(.v-input,.v-detail,.v-list){bottom:auto;max-height:calc(100dvh - 138px - var(--qk,0px));} .tr:is(.v-input,.v-detail,.v-list)>.tr-ls{flex:0 1 auto;}}
@media (orientation:landscape) and (max-height:520px) and (pointer:coarse){.tr{left:calc(8px + env(safe-area-inset-left));top:calc(82px + var(--qk,0px));width:min(380px,50vw);bottom:calc(8px + env(safe-area-inset-bottom));border-radius:14px;padding:10px 12px 0;} .tr.open:not(.v-pick){overflow-y:auto;overscroll-behavior:contain;} .tr:not(.v-pick)>.tr-ls{flex:1 0 auto;overflow:visible;} .tr>.tr-ft{position:sticky;bottom:0;z-index:2;background:var(--tr-bg);}}
@media (max-width:600px){
.tr{left:0;right:0;top:auto;width:auto;bottom:var(--bbh,0px);height:min(470px,62dvh);border-radius:22px 22px 0 0;padding:0 14px;} .tr.open:not(.v-pick){overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;} .tr:not(.v-pick)>.tr-ls{flex:1 0 auto;overflow:visible;} .tr>.tr-ft{position:sticky;bottom:0;z-index:2;background:var(--tr-bg);} .tr.v-input>.go{position:sticky;bottom:10px;z-index:2;box-shadow:0 12px 0 var(--tr-bg),0 -5px 0 var(--tr-bg);}
.tr .tr-grip{display:block;flex:none;width:100%;height:21px;} .tr-grip i{display:block;width:38px;height:4.5px;border-radius:9px;background:var(--fill-2,rgba(120,120,128,.3));margin:0 auto 1px;} .tr.mini{height:auto;} .tr.mini>:not(.tr-grip):not(.tr-top):not(.tr-h){display:none;} .tr.mini>:is(.tr-top,.tr-h){margin-bottom:10px;}
.tr-al{font-size:.78em;font-weight:600;letter-spacing:0;opacity:.75;margin-left:1px;} .tr.v-pick{z-index:1300;top:calc(env(safe-area-inset-top) + 8px);height:auto;padding-top:10px;} body:has(.tr.open) #spMark{display:none;}
}
@media (max-width:600px) and (orientation:portrait){body:has(.tr.open) #liveClock{display:none!important;}}
/* 鉄道マップ：四角いキーと等幅の数字 */
html.rail{--c-transit:#1864ab;} html.rail .tr{--tr-bg:var(--mx-bg);--tr-lift:var(--mx-key);border:1px solid var(--mx-ln);border-radius:4px;padding-top:0;} html.rail .tr>:is(.tr-h,.tr-top):first-of-type{margin:0 -14px;padding:0 12px;min-height:36px;background:var(--mx-h);color:var(--mx-h-fg);} html.rail .tr :is(.tr-h,.tr-top) :is(.tr-clr,.tr-bk,small){color:inherit;} html.rail .tr-h b{font-size:13.5px;letter-spacing:.06em;}
html.rail .tr :is(.tr-od,.tr-seg,.tr-seg button,.tr-dt input,.tr-ch button,.tr-bt,.tr-ln,.tr-q,.tr-sw,.tr-mv button,.tr-rw,.tr-ml){border-radius:2px!important;} html.rail .tr :is(.tr-od,.tr-dt input,.tr-q){background:var(--mx-key);border:1px solid var(--mx-key-b);} html.rail .tr .tr-seg{background:none;padding:0;} html.rail .tr :is(.tr-seg button,.tr-ch button,.tr-mv button){background:var(--mx-key);border:1px solid var(--mx-key-b);color:var(--fg);font-weight:800;box-shadow:none;} html.rail .tr :is(.tr-seg .on,.tr-ch .on){background:var(--mx-on);border-color:var(--mx-on);color:var(--mx-on-fg);} html.rail .tr .tr-seg .on em{color:inherit;} html.rail .tr .tr-ch .svgi{display:none;} html.rail .tr .tr-bt{background:var(--mx-on);} html.rail .tr .tr-bt.g{background:var(--mx-key);border:1px solid var(--mx-key-b);color:var(--fg);} html.rail .tr :is(.tr-l1 b,.tr-l1 em,.pr,.tr-tl .t,.tr-tt b,.tr-sum b,.tr-seg em){font-family:var(--mx-mono);}
@media (max-width:600px){html.rail .tr{border-radius:4px 4px 0 0;border-width:1px 0 0;} html.rail .tr .tr-grip{height:16px;background:var(--mx-h);margin:0 -14px;width:calc(100% + 28px);} html.rail .tr .tr-grip+*{margin:0 -14px;padding:0 12px;min-height:34px;background:var(--mx-h);color:var(--mx-h-fg);}}`;
  document.head.appendChild(css);

  /* ---------- 開く・閉じる・外からの呼び出し ---------- */
  function open() {
    if (!panel) { panel = document.createElement('div'); panel.id = 'transitPanel'; panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', NAME); document.body.appendChild(panel); panel.addEventListener('click', onClick); panel.addEventListener('input', onInput); panel.addEventListener('change', onInput); panel.addEventListener('keydown', onKey); }
    on = true; mini = false; lastV = ''; if (typeof closeInfo === 'function') closeInfo();
    if (RL && !S.from && !S.to && points.length > 1) { const f = p => ({ n: bare(p) || '駅', lat: p.lat, lng: p.lng, st: 1, s: '' }); S.from = f(points[0]); S.to = f(points[points.length - 1]); }   // 鉄道マップ：いまの経路の最初と最後の駅
    render(); limLoad(); stLoad().catch(() => {}); draw(!!(S.from && S.to));
  }
  function close() { if (!on) return; on = false; zero(); panel.className = 'tr'; panel.innerHTML = ''; draw(false); }   // 閉じたら検索は初期画面に戻す（結果は残さない）

  TAB_META.transit = { label: RL ? NAME : NAME + '<small class="tr-al">(α ver.)</small>', emoji: '', cv: '--c-transit', ab: true }; TAB_ICONS.transit = TRAIN;
  if (!TAB_ORDER.includes('transit')) { const i = TAB_ORDER.indexOf('flight'); if (i >= 0) TAB_ORDER.splice(i + 1, 0, 'transit'); else TAB_ORDER.push('transit'); }   // 航空券のすぐ右
  window.transitSearch = { open, close, limits, noImg: () => on && noMap(), tone() { shpK = ''; if (on) draw(false); }, track() { if (on) { draw(false); if (view === 'detail') render(); } }, _s: () => ({ S, R, view, sel, LIM, rows: rows(), ST }), _find: q => stFind(q).map(s => s.n + '/' + s.p), _yomi: yomi };
  buildTabs();
})();
