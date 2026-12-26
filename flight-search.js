/* ===== 航空券の検索（ドライブ版） =====
   入力 → 一覧（安い・早く着く・短い）→ 便の詳細と予約先。日付を押すと、日ごとの運賃のカレンダーが開く。
   ・運賃は中継サーバー（flight-worker）から受け取る。運賃APIのキーは中継サーバーの中だけにあり、ここには無い
   ・問い合わせるのは「さがす」・日付・便を押したときだけ（入力の途中では送らない）
   ・送るのは区間・日付・人数だけ。検索した条件と「行程に入れた便」は、この端末の中に保存する */
(function () {
  'use strict';
  const API = 'https://tabimap-flight.festival-vehicle-tracking.workers.dev/api/v1/flights/';
  const K = 'tabi_flight', KS = 'tabi_flights', COL = '#5f3dc4', AIR_FILE = 'flight-airports.json?v=2';
  const $ = id => document.getElementById(id), esc = s => escapeHtml(s == null ? '' : s);
  const say = t => { showStatus(t, false); hideStatusLater(); };
  const phone = () => matchMedia('(max-width:600px)').matches;
  const yen = n => '¥' + Math.round(n).toLocaleString('ja-JP');
  const WD = '日月火水木金土';

  /* ---------- 絵 ---------- */
  const PLANE = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="currentColor" stroke="none"/>';
  const sv = (d, c = '') => `<svg class="svgi${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    swap: '<path d="M7 8h11l-3-3M17 16H6l3 3"/>', cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    man: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c.6-3.7 3.3-5.6 7-5.6s6.4 1.9 7 5.6"/>', out: '<path d="M13.5 5H19v5.5M19 5l-8.5 8.5M17 14v4.5H5.500V7H10"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M14.5 5.500 8 12l6.500 6.500"/>', next: '<path d="M9.500 5.500 16 12l-6.500 6.500"/>',
    find: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4.200-4.200"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', pin: '<path d="M12 21.200s-6.600-5.500-6.600-11a6.600 6.600 0 0 1 13.200 0c0 5.500-6.600 11-6.600 11z"/><circle cx="12" cy="10.200" r="2.300"/>',
    del: '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/><path d="M10 11v6M14 11v6"/>',
    route: '<circle cx="6" cy="19" r="2.200"/><circle cx="18" cy="5" r="2.200"/><path d="M8.200 19h5.300a4 4 0 0 0 0-8H9.500a4 4 0 0 1 0-8h6.300"/>',
  };

  /* ---------- 航空会社（番号→日本語の名前・印の色） ---------- */
  const AL = {
    NH: ['ANA', '#13448f'], JL: ['JAL', '#c8102e'], BC: ['スカイマーク', '#1d2f6f'], HD: ['エア・ドゥ', '#0095d9'], '6J': ['ソラシドエア', '#5b9a2f'], '7G': ['スターフライヤー', '#1c1c1e'],
    MM: ['ピーチ', '#b5178f'], GK: ['ジェットスター・ジャパン', '#e35205'], IJ: ['スプリング・ジャパン', '#2e8b3d'], JH: ['フジドリームエアラインズ', '#c2185b'], FW: ['アイベックスエアラインズ', '#1a6aa8'],
    OC: ['オリエンタルエアブリッジ', '#1f7a8c'], MZ: ['天草エアライン', '#2b7fb8'], NU: ['日本トランスオーシャン航空', '#c8102e'], RC: ['琉球エアーコミューター', '#c8102e'], '3X': ['日本エアコミューター', '#c8102e'], HC: ['北海道エアシステム', '#c8102e'], XM: ['ジェイエア', '#c8102e'],
    BV: ['トキエア', '#c0392b'], ZG: ['ZIPAIR', '#3c4650'], NQ: ['AirJapan', '#2d3a8c'], EH: ['ANAウイングス', '#13448f'],
    KE: ['大韓航空', '#0a63a5'], OZ: ['アシアナ航空', '#8a5a44'], LJ: ['ジンエアー', '#4b8b1d'], '7C': ['チェジュ航空', '#e0600a'], TW: ['トリニティ航空（旧ティーウェイ）', '#c1272d'], BX: ['エアプサン', '#1b75bb'], RS: ['エアソウル', '#0f8f8c'], YP: ['エアプレミア', '#1c2b4a'], ZE: ['イースター航空', '#c1272d'],
    CI: ['チャイナエアライン', '#a5296c'], BR: ['エバー航空', '#0a6b3b'], JX: ['スターラックス航空', '#6e5136'], IT: ['タイガーエア台湾', '#d9730d'], AE: ['マンダリン航空', '#a5296c'], B7: ['ユニー航空', '#0a6b3b'],
    CX: ['キャセイパシフィック航空', '#0b5b5b'], UO: ['香港エクスプレス', '#6a2c91'], HX: ['香港航空', '#c1272d'], HB: ['グレーターベイ航空', '#1b6fb3'], NX: ['マカオ航空', '#0f5fa6'],
    CA: ['中国国際航空', '#c1272d'], MU: ['中国東方航空', '#1d3c8c'], CZ: ['中国南方航空', '#0a7bb8'], '9C': ['春秋航空', '#2e8b3d'], HO: ['吉祥航空', '#8a1f3d'], FM: ['上海航空', '#1d3c8c'], ZH: ['深圳航空', '#b03a2e'], MF: ['厦門航空', '#1a5fa8'], HU: ['海南航空', '#c1272d'], SC: ['山東航空', '#1a5fa8'], '3U': ['四川航空', '#b5402a'],
    SQ: ['シンガポール航空', '#1a2f5a'], TR: ['スクート', '#8a7400'], MH: ['マレーシア航空', '#123a7a'], AK: ['エアアジア', '#d0021b'], D7: ['エアアジアX', '#d0021b'], FD: ['タイ・エアアジア', '#d0021b'], XJ: ['タイ・エアアジアX', '#d0021b'], OD: ['バティックエア・マレーシア', '#9a1c2e'],
    TG: ['タイ国際航空', '#5b2a86'], SL: ['タイ・ライオンエア', '#c1272d'], VZ: ['タイ・ベトジェットエア', '#c8102e'], VN: ['ベトナム航空', '#0a5c7a'], VJ: ['ベトジェットエア', '#c8102e'], PR: ['フィリピン航空', '#1a3f8f'], '5J': ['セブパシフィック航空', '#a87b00'], Z2: ['フィリピン・エアアジア', '#d0021b'], GA: ['ガルーダ・インドネシア航空', '#0b6b7a'],
    AI: ['エア・インディア', '#a5202d'], '6E': ['インディゴ', '#1f2d80'], UL: ['スリランカ航空', '#1b5e8c'], RA: ['ネパール航空', '#a5202d'], OM: ['MIATモンゴル航空', '#1d3c8c'], HY: ['ウズベキスタン航空', '#1b75bb'],
    QF: ['カンタス航空', '#c8102e'], JQ: ['ジェットスター航空', '#e35205'], VA: ['ヴァージン・オーストラリア', '#8e1537'], NZ: ['ニュージーランド航空', '#1c1c1e'], FJ: ['フィジー・エアウェイズ', '#5b3a29'], SB: ['エアカラン', '#1b8fb3'], TN: ['エア・タヒチ・ヌイ', '#0b7fa5'],
    UA: ['ユナイテッド航空', '#1a3f8f'], AA: ['アメリカン航空', '#2f5d8a'], DL: ['デルタ航空', '#a5202d'], HA: ['ハワイアン航空', '#6a2c91'], AS: ['アラスカ航空', '#0f4c75'], B6: ['ジェットブルー航空', '#1a3f8f'], WN: ['サウスウエスト航空', '#304cb2'], AC: ['エア・カナダ', '#c1272d'], WS: ['ウエストジェット', '#0f7b83'], AM: ['アエロメヒコ航空', '#1d3c8c'], LA: ['LATAM航空', '#2a1f7a'],
    BA: ['ブリティッシュ・エアウェイズ', '#14305e'], VS: ['ヴァージン・アトランティック航空', '#c1272d'], AF: ['エールフランス', '#1d3c8c'], KL: ['KLMオランダ航空', '#0a86c7'], LH: ['ルフトハンザ ドイツ航空', '#10275c'], LX: ['スイス インターナショナル', '#c8102e'], OS: ['オーストリア航空', '#c1272d'], SN: ['ブリュッセル航空', '#1d3c8c'], AY: ['フィンエアー', '#14305e'], SK: ['スカンジナビア航空', '#1d3c8c'], LO: ['LOTポーランド航空', '#14305e'], IB: ['イベリア航空', '#b5202d'], AZ: ['ITAエアウェイズ', '#14508c'], TP: ['TAPポルトガル航空', '#0a7b4b'], TK: ['ターキッシュ エアラインズ', '#c1272d'],
    EK: ['エミレーツ航空', '#b5202d'], EY: ['エティハド航空', '#7a5c1e'], QR: ['カタール航空', '#6b1f45'], ET: ['エチオピア航空', '#1f7a3d'], MS: ['エジプト航空', '#14305e'], SV: ['サウディア', '#1f5c3a'],
  };
  const alName = (c, n) => (AL[c] || [])[0] || n || (c ? c + '便' : '航空会社');
  const logo = c => `<span class="fl-lg" style="background:${(AL[c] || [])[1] || '#5b6472'}">${esc(c || '–')}</span>`;
  const craft = a => !a ? '' : a.replace(/^Boeing\s*/i, 'ボーイング').replace(/^Airbus\s*/i, 'エアバス').replace(/^Embraer\s*/i, 'エンブラエル').replace(/^(Bombardier|De Havilland(?: Canada)?)\s*/i, 'デ・ハビランド ').replace(/^ATR\s*/i, 'ATR').replace(/\s*Passenger$/i, '').trim();
  const provName = l => { if (!l.air) return l.name; const h = Object.keys(EN).find(e => l.name.toLowerCase().startsWith(e)); return (h ? alName(EN[h]) : l.name) + '（公式）'; };
  const EN = { 'skymark': 'BC', 'air do': 'HD', 'all nippon': 'NH', 'ana': 'NH', 'japan airlines': 'JL', 'jal': 'JL', 'solaseed': '6J', 'starflyer': '7G', 'star flyer': '7G', 'peach': 'MM', 'jetstar': 'GK', 'fuji dream': 'JH', 'ibex': 'FW', 'zipair': 'ZG', 'spring': 'IJ', 'korean air': 'KE', 'asiana': 'OZ', 'jin air': 'LJ', 'jeju': '7C', "t'way": 'TW', 'trinity': 'TW', 'air busan': 'BX', 'air seoul': 'RS', 'china airlines': 'CI', 'eva air': 'BR', 'starlux': 'JX', 'tigerair taiwan': 'IT', 'cathay': 'CX', 'hong kong express': 'UO', 'hk express': 'UO', 'singapore airlines': 'SQ', 'scoot': 'TR', 'thai airways': 'TG', 'vietnam airlines': 'VN', 'vietjet': 'VJ', 'philippine airlines': 'PR', 'cebu pacific': '5J', 'united': 'UA', 'american airlines': 'AA', 'delta': 'DL', 'hawaiian': 'HA', 'air canada': 'AC', 'qantas': 'QF', 'british airways': 'BA', 'air france': 'AF', 'lufthansa': 'LH', 'finnair': 'AY', 'turkish': 'TK', 'emirates': 'EK', 'qatar': 'QR', 'etihad': 'EY' };

  /* ---------- 空港 ---------- */
  let A = null, airP = null; const M = {};
  function airLoad() {
    return airP || (airP = fetch(AIR_FILE).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => {
      A = j; j.a.forEach(a => { M[a[0]] = { c: a[0], n: a[1], s: a[2], g: a[3], lat: a[4], lng: a[5], k: a[6] }; });
      j.c.forEach(c => { const x = c[2].map(q => M[q]); M[c[0]] = { c: c[0], n: c[1], s: c[2].join('・'), g: c[3], lat: x[0].lat, lng: x[0].lng, k: c[4], m: c[2] }; });
    }).catch(e => { airP = null; throw e; }));
  }
  const ap = c => M[c] || null, apName = c => (M[c] || {}).n || c || '';
  const short = c => apName(c).replace(/（.*）$/, ''), apFull = c => ((/（(.+)）$/.exec(apName(c)) || [])[1] || apName(c)) + '空港';   // apFull：「ソウル（仁川）」→「仁川空港」

  /* ---------- 日付 ---------- */
  const p2 = n => String(n).padStart(2, '0'), D = s => new Date(s + 'T00:00:00'), iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const today = () => iso(new Date()), addD = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); }, diffD = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  const jd = (s, sh) => { const d = D(s), w = '（' + WD[d.getDay()] + '）'; return sh ? (d.getMonth() + 1) + '/' + d.getDate() + w : (d.getMonth() + 1) + '月' + d.getDate() + '日' + w; };
  const hm = t => t.slice(11, 16), dur = m => m == null ? '' : (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60 ? (m % 60) + '分' : (m >= 60 ? '' : '0分'));
  const maxDay = () => addD(today(), 328);

  /* ---------- 状態 ---------- */
  function firstDate() { const d = new Date(); d.setDate(d.getDate() + 14); d.setDate(d.getDate() + (6 - d.getDay())); return iso(d); }   // 2週間より先の最初の土曜
  const FIRST = () => ({ trip: 'ow', from: '', to: '', date: firstDate(), stay: 2, ad: 1, ch: 0, direct: false, cheap: false, near: false });   // 初期画面の条件（「クリア」で戻す）
  const S = Object.assign(FIRST(), { hist: [] }, (() => { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } })());
  if (S.v !== 2) { if (S.from === 'HND' && !S.to) S.from = ''; S.v = 2; }   // 1.9.2 までは出発の初期値が羽田だった。端末に残っている分を1回だけ空に戻す
  if (!/^\d{4}-\d\d-\d\d$/.test(S.date) || S.date < today() || S.date > maxDay()) S.date = firstDate();
  const save = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} };
  const ret = () => S.trip === 'rt' ? addD(S.date, S.stay) : null, ppl = () => S.ad + S.ch;
  const perTxt = (adn = ppl()) => adn === 1 ? '1人' : adn + '人分';
  let on = false, view = 'input', prev = 'input', panel = null, mini = false, pop = '', pickFor = 'from', calFor = 'date', calM = '', nShow = 60;
  let R = null;        // 検索結果 {key,q,at,items,err,busy}
  let sel = null, detail = null, sort = 'p', F = {}, added = null;
  const CAL = new Map(), LK = new Map();
  let seqS = 0, seqC = 0, calT = 0;
  const resetF = () => { F = { nonstop: S.direct, t: new Set(), rt: new Set(), al: new Set(), max: null }; };
  resetF();

  /* ---------- 問い合わせ ---------- */
  const ERR = {
    not_configured: '航空券の検索は準備中です。', upstream_auth: '航空券の検索は準備中です。', upstream_quota: '今月の検索の上限に達しました。', monthly_total: '今月の検索の上限に達しました。来月また使えます。',
    daily_total: '今日の検索の上限に達しました。明日また使えます。', daily_limit: 'この端末での今日の検索の上限に達しました。明日また使えます。',
    unsupported: 'この区間・日付はまだ検索できません。日付を早めるか、区間を変えてください。', bad_request: '検索の条件を確かめてください。', gone: 'この便の情報は古くなりました。もう一度さがしてください。',
    upstream_busy: '運賃の取得に失敗しました。少し待ってからもう一度お試しください。', upstream_unreachable: '運賃の取得に時間がかかっています。もう一度お試しください。', offline: '通信できませんでした。電波の届く所でもう一度お試しください。',
  };
  async function api(route, body) {
    let r, j = null; const ac = new AbortController(), t = setTimeout(() => ac.abort(), 60000);
    try { r = await fetch(API + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal, credentials: 'omit', referrerPolicy: 'strict-origin' }); j = await r.json(); }
    catch (e) { throw { code: 'offline' }; } finally { clearTimeout(t); }
    if (!r.ok) throw { code: (j && j.error) || 'upstream_busy' };
    useAdd('flight');   // 利用状況の提供（1日の回数）
    return j;
  }
  const query = () => ({ from: S.from, to: S.to, date: S.date, ...(ret() ? { ret: ret() } : {}), adults: S.ad, children: S.ch, direct: S.direct });
  const segKey = l => l ? l.s.map(x => x.c + x.n + x.d).join('|') : '';
  async function search() {
    if (!S.from || !S.to) { pick(S.from ? 'to' : 'from'); return; }
    const q = query(), key = JSON.stringify(q), my = ++seqS;
    S.hist = [[S.from, S.to], ...S.hist.filter(h => h[0] !== S.from || h[1] !== S.to)].slice(0, 6); save();
    const keep = R && R.q && R.q.from === q.from && R.q.to === q.to;
    if (!keep) resetF(); else { F.nonstop = F.nonstop || S.direct; F.max = null; F.al = new Set(); }
    R = { key, q, busy: true, items: [], at: null }; sel = null; nShow = 60; pop = '';
    if (view !== 'cal') view = 'list';
    render(); draw(true); if (S.near) calLoad(S.date.slice(0, 7), true);
    try {
      const j = await api('search', q); if (my !== seqS) return;
      const items = uniq(j.items);
      R = { key, q, items, at: j.at ? new Date(j.at) : new Date(), got: Date.now() }; first(); const e = edF(), h = e && R.items.find(i => i.k === e.k); if (h) sel = h.id;   // 選び直しているときは、いまの便を選んでおく
    } catch (e) { if (my !== seqS) return; R = { key, q, items: [], err: e.code || 'upstream_busy' }; }
    render(); draw(false);
  }
  const uniq = a => { const seen = new Set(), o = []; (a || []).forEach(i => { const k = segKey(i.out) + '/' + segKey(i.in); if (seen.has(k)) return; seen.add(k); o.push(Object.assign(i, { k, st: stops(i) })); }); return o; };   // 同じ便は、いちばん安い運賃だけ
  const stops = i => Math.max(i.out.s.length, i.in ? i.in.s.length : 0) - 1;
  const legMin = l => l.m != null ? l.m : l.s.reduce((a, x) => a + x.m, 0), totMin = i => legMin(i.out) + (i.in ? legMin(i.in) : 0);
  const last = a => a[a.length - 1], arrOf = l => last(l.s).a, depOf = l => l.s[0].d;
  const band = t => { const h = +t.slice(11, 13); return h < 9 ? 0 : h < 12 ? 1 : h < 17 ? 2 : 3; }, BAND = ['〜9時', '9〜12時', '12〜17時', '17時〜'];
  const carr = i => i.out.s.concat(i.in ? i.in.s : []).map(s => s.c);
  const pass = (i, skip) => (skip === 'n' || !F.nonstop || i.st === 0) && (skip === 't' || ((!F.t.size || F.t.has(band(depOf(i.out)))) && (!F.rt.size || !i.in || F.rt.has(band(depOf(i.in)))))) && (skip === 'al' || !F.al.size || carr(i).every(c => F.al.has(c))) && (skip === 'max' || F.max == null || i.p <= F.max);
  const CMP = { p: (a, b) => a.p - b.p || totMin(a) - totMin(b) || (depOf(a.out) < depOf(b.out) ? -1 : 1), a: (a, b) => (arrOf(a.out) < arrOf(b.out) ? -1 : arrOf(a.out) > arrOf(b.out) ? 1 : a.p - b.p), m: (a, b) => totMin(a) - totMin(b) || a.p - b.p };
  const all = () => R ? R.items.filter(i => pass(i)) : [];
  const rows = () => { let a = all(); if (S.cheap && a.length) { const m = Math.min(...a.map(i => i.p)); a = a.filter(i => i.p === m); } return a.sort(CMP[sort]); };   // 最安のみ：ほかのしぼり込みをかけた中で、いちばん安い運賃の便だけ
  function first() { const r = rows(); sel = r.length ? r[0].id : null; }
  const cur = () => R && sel ? R.items.find(i => i.id === sel) || null : null;

  /* 日ごとの運賃（1か月ずつ。1回の問い合わせで1か月ぶん） */
  const calKey = m => [m, S.from, S.to, S.trip === 'rt' ? S.stay : '-', S.ad, S.ch, S.direct ? 1 : 0].join();
  async function calLoad(m, quiet) {
    if (!S.from || !S.to) return;
    const key = calKey(m), c = CAL.get(key); if (c && (c.busy || Date.now() - c.got < 3 * 36e5) && !c.err) return;
    const a = m + '-01', e = D(a); e.setMonth(e.getMonth() + 1); e.setDate(0);
    const start = a < today() ? today() : a, end = iso(e) > maxDay() ? maxDay() : iso(e); if (start > end) return;
    CAL.set(key, { busy: true, d: {} }); const my = ++seqC;
    try { const j = await api('calendar', { from: S.from, to: S.to, start, end, ...(S.trip === 'rt' ? { stay: S.stay } : {}), adults: S.ad, children: S.ch, direct: S.direct }); const d = {}; j.days.forEach(x => { d[x[0]] = x[1]; }); CAL.set(key, { d, got: Date.now() }); }
    catch (x) { CAL.set(key, { d: {}, got: Date.now(), err: x.code || 'upstream_busy' }); }
    if (on && my <= seqC && (view === 'cal' || (quiet && view === 'list'))) render();
  }
  const calGet = s => { const c = CAL.get(calKey(s.slice(0, 7))); return c ? c.d[s] : undefined; };
  function tones(vals) { const v = vals.filter(x => x > 0).sort((a, b) => a - b); if (!v.length) return () => ''; const q = f => v[Math.min(v.length - 1, Math.floor((v.length - 1) * f))], lo = q(.34), hi = q(.74), one = v[0] === last(v); return x => !x ? '' : one || x <= lo ? 'g' : x <= hi ? 'y' : 'r'; }
  const cell = v => v == null ? '―' : v >= 1e5 ? (v / 1e4).toFixed(v >= 1e6 ? 0 : 1) + '万' : v.toLocaleString('ja-JP');

  /* ---------- 画面の部品 ---------- */
  const od = () => `<div class="fl-od"><button type="button" data-a="pick" data-v="from"><small>出発</small><b${S.from ? '' : ' class="nil"'}>${S.from ? esc(apName(S.from)) : '選ぶ'}</b></button><button type="button" class="fl-sw" data-a="swap" aria-label="出発と到着を入れ替える">${sv(IC.swap)}</button><button type="button" class="r" data-a="pick" data-v="to"><small>到着</small><b${S.to ? '' : ' class="nil"'}>${S.to ? esc(apName(S.to)) : '選ぶ'}</b></button></div>`;
  const dBtn = (k, s, lab) => `<button type="button" data-a="cal" data-v="${k}" class="${view === 'cal' && calFor === k ? 'on' : ''}" aria-label="${lab}の日付">${S.trip === 'rt' ? `<em>${lab}</em>` : sv(IC.cal)}${jd(s, S.trip === 'rt')}</button>`;
  const dates = () => dBtn('date', S.date, '行き') + (S.trip === 'rt' ? dBtn('ret', ret(), '帰り') : '');
  const chips = () => `<div class="fl-cd${S.trip === 'rt' ? ' two' : ''}">${dates()}<button type="button" data-a="pop" data-v="ppl" class="s${pop === 'ppl' ? ' on' : ''}" aria-label="人数">${sv(IC.man)}${ppl()}人</button><button type="button" data-a="trip" class="s c" aria-label="片道と往復を切り替える">${S.trip === 'rt' ? '往復' : '片道'}</button></div>`;
  const step = (k, lab, sub, v, lo, hi) => `<div class="fl-st"><span>${lab}<small>${sub}</small></span><button type="button" data-a="ppl" data-v="${k}-" ${v <= lo ? 'disabled' : ''} aria-label="${lab}を減らす">−</button><b>${v}</b><button type="button" data-a="ppl" data-v="${k}+" ${v >= hi ? 'disabled' : ''} aria-label="${lab}を増やす">＋</button></div>`;
  const pplPop = () => pop !== 'ppl' ? '' : `<div class="fl-pop">${step('ad', '大人', '12歳以上', S.ad, 1, 9 - S.ch)}${step('ch', '子ども', '2〜11歳', S.ch, 0, 9 - S.ad)}${view === 'input' ? '' : `<button type="button" class="fl-bt w" data-a="go">この人数でさがす</button>`}</div>`;
  const addBtn = d => `<button type="button" class="fl-bt g" data-a="add" ${d ? '' : 'disabled'}>${sv(edF() ? IC.ok : IC.plus)}${edF() ? 'この便に変える' : '行程に入れる'}</button>`;
  // レイヤーの「便を選び直す」から来ているとき：どの便を選び直しているかを、上に出しておく
  const edF = () => ed && flights.find(f => f.id === ed) || null;
  const edBar = () => { const f = edF(); return f ? `<div class="fl-ed"><span><b>${esc(title(f))}</b>（${jd(depOf(f.out).slice(0, 10), true)} ${hm(depOf(f.out))}発）を選び直しています</span><button type="button" data-a="edx">やめる</button></div>` : ''; };
  const stamp = () => !R || !R.at ? '' : (R.at.toDateString() === new Date().toDateString() ? '' : (R.at.getMonth() + 1) + '/' + R.at.getDate() + ' ') + p2(R.at.getHours()) + ':' + p2(R.at.getMinutes());
  const foot = btn => `<div class="fl-ft"><small>${stamp() ? stamp() + '時点の目安' : '運賃は目安です'}<br>予約は各社のサイトで</small>${btn}</div>`;
  const grip = () => `<button type="button" class="fl-grip" data-a="mini" aria-label="${mini ? '一覧をひらく' : 'たたむ'}"><i></i></button>`;
  const stopTxt = l => l.s.length === 1 ? '直行' : '乗継' + (l.s.length - 1) + '回';
  const plus = l => { const n = diffD(depOf(l).slice(0, 10), arrOf(l).slice(0, 10)); return n ? `<sup>${n > 0 ? '+' : ''}${n}日</sup>` : ''; };
  const tm = (l, lab) => `<div class="fl-tm">${lab ? `<em>${lab}</em>` : ''}<b>${hm(depOf(l))}</b><i${l.s.length > 1 ? ' class="s"' : ''}></i><b>${hm(arrOf(l))}</b>${plus(l)}</div>`;
  const airs = i => { const c = [...new Set(carr(i))], s = i.out.s[0]; return c.length === 1 ? alName(s.c, s.cn) : c.slice(0, 2).map(x => alName(x, x)).join('＋') + (c.length > 2 ? 'ほか' : ''); };
  // 都市でさがしたとき（東京など）は、どの空港かも出す
  const where = i => { const f = i.out.s[0].f, t = last(i.out.s).t, a = f !== R.q.from ? short(f) === short(R.q.from) ? apName(f) : short(f) : '', b = t !== R.q.to ? short(t) === short(R.q.to) ? apName(t) : short(t) : ''; return a && b ? a + '→' + b : a ? a + '発' : b ? b + '着' : ''; };
  const row = (i, best) => { const w = where(i), s = i.out.s[0];
    return `<button type="button" class="fl-rw${i.id === sel ? ' on' : ''}" data-a="row" data-v="${esc(i.id)}">${logo(s.c)}<div>${i.in ? tm(i.out, '行き') + tm(i.in, '帰り') : tm(i.out)}<small>${esc(airs(i))}・${dur(i.in ? legMin(i.out) : totMin(i))}・${i.in && i.in.s.length !== i.out.s.length ? '行き' + stopTxt(i.out) + ' 帰り' + stopTxt(i.in) : stopTxt(i.out)}${w ? '・' + esc(w) : ''}</small></div><div class="fl-pr"><b>${yen(i.p)}</b><small>${edF() && i.k === edF().k ? '<span class="fl-tag now">いまの便</span>' : best ? '<span class="fl-tag">いちばん安い</span>' : '〜／' + perTxt()}</small></div></button>`; };
  const note = (t, b) => `<div class="fl-no">${t}${b || ''}</div>`;
  const retry = '<button type="button" class="fl-bt g" data-a="go">もう一度さがす</button>';

  function listHtml() {
    if (!R) return note('日付を選んで「さがす」を押すと、便が並びます。');
    if (R.busy) return `<div class="fl-wait"><span class="fl-pl">${sv(PLANE)}</span>便をさがしています…<small>10秒ほどかかることがあります</small></div>` + '<div class="fl-sk"><i></i><i></i><i></i></div>'.repeat(4);
    if (R.err) return note(ERR[R.err] || ERR.upstream_busy, /limit|total|quota|not_conf|auth|unsup/.test(R.err) ? '' : retry);
    const r = rows(), min = Math.min(...r.map(i => i.p)); let once = true;
    if (!R.items.length) return note('この日の便は見つかりませんでした。日付を変えるか、直行便のしぼり込みを外してみてください。');
    if (!r.length) return note('条件に合う便がありません。', '<button type="button" class="fl-bt g" data-a="clr">しぼり込みを外す</button>');
    return r.slice(0, nShow).map(i => { const b = once && i.p === min; if (b) once = false; return row(i, b); }).join('') + (r.length > nShow ? `<button type="button" class="fl-more" data-a="more">さらに表示（残り${r.length - nShow}便）</button>` : '') + (S.cheap && all().length > r.length ? `<button type="button" class="fl-more" data-a="cheap">ほかの${all().length - r.length}便も表示</button>` : '');
  }
  function sortHtml() {
    const r = R && !R.busy ? rows() : [], a = r.length ? { p: yen(Math.min(...r.map(i => i.p))) + '〜', a: (() => { const x = [...r].sort(CMP.a)[0]; return hm(arrOf(x.out)) + '着'; })(), m: dur(Math.min(...r.map(totMin))) } : { p: '―', a: '―', m: '―' };
    return [['p', '安い'], ['a', '早く着く'], ['m', '短い']].map(([k, l]) => `<button type="button" data-a="sort" data-v="${k}" class="${sort === k ? 'on' : ''}" aria-pressed="${sort === k}">${l}<em>${a[k]}</em></button>`).join('');
  }
  function filtHtml() {
    const b = (k, l, on) => `<button type="button" data-a="${k === 'n' ? 'nonstop' : k === 'nr' ? 'near' : k === 'c' ? 'cheap' : 'pop'}" data-v="${k}" class="${on ? 'on' : ''}${pop === k ? ' op' : ''}">${l}</button>`;
    const al = [...F.al];
    return b('n', '直行便', F.nonstop) + b('c', '最安のみ', S.cheap) + b('t', F.t.size || F.rt.size ? '時間帯 ' + (F.t.size + F.rt.size) : '時間帯', F.t.size || F.rt.size) + b('al', al.length ? (al.length === 1 ? esc(alName(al[0])) : '航空会社 ' + al.length) : '航空会社', al.length) + b('max', F.max != null ? yen(F.max) + 'まで' : '金額', F.max != null) + b('nr', '前後の日', S.near);
  }
  function popHtml() {
    if (!R || !R.items || !R.items.length) return '';
    const I = R.items;
    if (pop === 't') { const g = (set, key, lab) => `<div class="fl-pl1"><small>${lab}</small>${BAND.map((x, n) => `<button type="button" data-a="ft" data-v="${key}${n}" class="${set.has(n) ? 'on' : ''}">${x}</button>`).join('')}</div>`; return `<div class="fl-pop">${g(F.t, 'o', (R.q.ret ? '行きの' : '') + '出発')}${R.q.ret ? g(F.rt, 'i', '帰りの出発') : ''}</div>`; }
    if (pop === 'al') { const m = {}; I.filter(i => pass(i, 'al')).forEach(i => new Set(carr(i)).forEach(c => { if (c) m[c] = Math.min(m[c] || 1e12, i.p); })); F.al.forEach(c => { if (!m[c]) m[c] = 0; }); return `<div class="fl-pop al">${Object.keys(m).sort((a, b) => m[a] - m[b]).map(c => `<button type="button" data-a="fa" data-v="${esc(c)}" class="${F.al.has(c) ? 'on' : ''}">${logo(c)}<span>${esc(alName(c, (I.flatMap(i => i.out.s).find(s => s.c === c) || {}).cn))}</span><small>${m[c] ? yen(m[c]) + '〜' : 'なし'}</small></button>`).join('')}</div>`; }
    if (pop === 'max') { const p = I.filter(i => pass(i, 'max')).map(i => i.p), lo = Math.ceil(Math.min(...p) / 1000) * 1000, hi = Math.max(lo + 1000, Math.ceil(Math.max(...p) / 1000) * 1000); return `<div class="fl-pop rg"><b id="flMaxT">${F.max != null ? yen(F.max) + 'まで' : '上限なし'}</b><input type="range" id="flMax" min="${lo}" max="${hi}" step="${hi - lo > 200000 ? 5000 : 1000}" value="${F.max != null ? F.max : hi}" aria-label="金額の上限"><small>${yen(lo)}</small><small>${yen(hi)}</small></div>`; }
    return '';
  }
  // 前後3日の運賃
  function nearHtml() {
    if (!S.near || !S.from || !S.to || S.trip === 'rt' && !S.stay && S.stay !== 0) return '';
    const L = [-3, -2, -1, 0, 1, 2, 3].map(n => addD(S.date, n)), c = CAL.get(calKey(S.date.slice(0, 7))), t = tones(L.map(calGet));
    return `<div class="fl-wk near">${L.map(s => { const v = calGet(s), off = s < today() || s > maxDay(); return `<button type="button" class="fl-d ${t(v)}${s === S.date ? ' on' : ''}" data-a="day" data-v="${s}" ${off ? 'disabled' : ''}><b>${+s.slice(8)}<i>${WD[D(s).getDay()]}</i></b><em>${c && c.busy ? '…' : cell(v)}</em></button>`; }).join('')}</div>`;
  }
  function calHtml() {
    const m0 = D(calM + '-01'), y = m0.getFullYear(), mo = m0.getMonth(), n = new Date(y, mo + 1, 0).getDate(), lead = m0.getDay(), c = CAL.get(calKey(calM)), back = calFor === 'ret';
    const ds = Array.from({ length: n }, (_, i) => calM + '-' + p2(i + 1)), val = s => back ? undefined : calGet(s), t = tones(ds.map(val)), lo = back ? S.date : today(), r = ret();
    let h = `<div class="fl-h cal"><button type="button" data-a="mon" data-v="-1" aria-label="前の月" ${calM <= today().slice(0, 7) ? 'disabled' : ''}>${sv(IC.back)}</button><b>${y}年${mo + 1}月</b><button type="button" data-a="mon" data-v="1" aria-label="次の月" ${calM >= maxDay().slice(0, 7) ? 'disabled' : ''}>${sv(IC.next)}</button><small>${back ? '帰りの日を選びます' : (S.trip === 'rt' ? S.stay + '泊の往復' : '片道') + '・' + perTxt() + '・最安の運賃'}</small></div>`;
    h += `<div class="fl-wk">${[...WD].map((w, i) => `<span class="${i === 0 ? 'su' : i === 6 ? 'sa' : ''}">${w}</span>`).join('')}${'<i></i>'.repeat(lead)}${ds.map(s => { const v = val(s), off = s < lo || s > maxDay(), k = off ? '' : t(v); return `<button type="button" class="fl-d ${k}${s === S.date || s === r ? ' on' : ''}${r && s > S.date && s < r ? ' in' : ''}" data-a="day" data-v="${s}" ${off ? 'disabled' : ''} aria-label="${jd(s)}${v ? ' ' + yen(v) : ''}"><b>${+s.slice(8)}</b>${back ? '' : `<em>${off ? '' : c && c.busy ? '…' : cell(v)}</em>`}</button>`; }).join('')}</div>`;
    h += back ? '' : c && c.err ? `<p class="fl-mini">${ERR[c.err] || ERR.upstream_busy}運賃なしでも日付は選べます。</p>` : !S.to || !S.from ? '<p class="fl-mini">出発と到着を選ぶと、日ごとの運賃が出ます。</p>' : `<div class="fl-lgd"><span class="g">安い</span><span class="y">ふつう</span><span class="r">高い</span><small>運賃は目安です</small></div>`;
    return h;
  }
  const bodyList = () => `<div class="fl-ls" id="flList">${listHtml()}</div>`;

  /* 便の詳細 */
  function legHtml(l, lab) {
    let h = lab ? `<div class="fl-h"><b>${lab}</b><small>${jd(depOf(l).slice(0, 10))}・${dur(legMin(l))}</small></div>` : '';
    l.s.forEach((s, n) => {
      if (n) { const p = l.s[n - 1], w = s.du && p.au ? Math.round((new Date(s.du) - new Date(p.au)) / 6e4) : null; h += `<p class="fl-tr">${esc(apName(p.t))}で乗り継ぎ${w > 0 ? ' ' + dur(w) : ''}${p.t !== s.f ? '（' + esc(apName(s.f)) + 'へ移動）' : ''}</p>`; }
      const nd = diffD(s.d.slice(0, 10), s.a.slice(0, 10));
      h += `<div class="fl-od st"><div><small>${esc(apName(s.f))}</small><b>${hm(s.d)}</b></div><small class="m">${dur(s.m)}<i></i>${l.s.length > 1 || lab ? esc((s.c || '') + (s.n || '')) : ''}</small><div class="r"><small>${esc(apName(s.t))}</small><b>${hm(s.a)}${nd ? `<sup>+${nd}日</sup>` : ''}</b></div></div>`;
    });
    return h;
  }
  function detailHtml() {
    const i = detail, s = i.out.s[0], one = i.out.s.length === 1 && !i.in, k = LK.get(i.id), op = [...new Set(i.out.s.concat(i.in ? i.in.s : []).filter(x => x.oc && x.oc !== x.c).map(x => alName(x.oc, x.on)))];
    let h = `<div class="fl-dh"><button type="button" class="fl-bk" data-a="back" aria-label="一覧に戻る">${sv(IC.back)}</button>${logo(s.c)}<div><b>${esc(airs(i))}${one ? ' ' + esc((s.c || '') + (s.n || '')) : ''}</b><small>${[one ? craft(s.ac) : '', i.in ? '' : stopTxt(i.out), op.length ? op.join('・') + 'が運航' : ''].filter(Boolean).map(esc).join('・') || '往復'}</small></div><div class="fl-pr"><b>${yen(i.p)}〜</b><small>${perTxt()}・${i.in ? '往復' : '片道'}</small></div></div>`;
    h += `<div class="fl-ls dt">${i.in ? legHtml(i.out, '行き') + legHtml(i.in, '帰り') : `<p class="fl-dd">${jd(depOf(i.out).slice(0, 10))}</p>` + legHtml(i.out)}`;
    if (i.bag != null) h += `<p class="fl-mini">預ける荷物：${i.bag > 0 ? '大人1人' + i.bag + '個まで運賃に含まれます' : '別料金です'}</p>`;
    h += `<div class="fl-h"><b>予約先</b><small>押すと、その先の画面が開きます</small></div>`;
    if (!k || k.busy) h += '<div class="fl-sk lk"><i></i><i></i></div>'.repeat(3);
    else if (k.err) h += note(ERR[k.err] || ERR.upstream_busy, k.err === 'gone' ? retry : /limit|total|quota|not_conf|auth/.test(k.err) ? '' : '<button type="button" class="fl-bt g" data-a="links">もう一度調べる</button>');
    else if (!k.items.length) h += note('予約先が見つかりませんでした。航空会社の公式サイトで、同じ便をさがしてください。');
    else h += k.items.map(l => `<a class="fl-bk2" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer"><span><b>${esc(provName(l))}</b><small>${[l.legs.length === 1 && i.in ? (l.legs[0] === 'outbound' ? '行きだけ' : '帰りだけ') : '', l.fare ? esc(l.fare) : '', l.exact ? 'この便を選んだ画面' : ''].filter(Boolean).join('・') || (l.air ? '公式サイト' : '旅行サイト')}</small></span><b>${l.p ? yen(l.p) + '〜' : '<small>金額は先の画面で</small>'}</b>${sv(IC.out)}</a>`).join('');
    return h + '</div>' + foot(addBtn(true));
  }
  async function links() {
    const i = detail; if (!i) return; const c = LK.get(i.id); if (c && !c.err) return;
    LK.set(i.id, { busy: true }); if (c) render();
    try {
      const j = await api('links', { id: i.id }), seen = new Set();
      const L = j.items.filter(l => { const k = l.name + l.legs.join(); if (seen.has(k)) return false; seen.add(k); return true; });   // 同じ会社は、いちばん上（安い運賃）だけ
      LK.set(i.id, { items: L.sort((a, b) => (b.air - a.air) || ((a.p || 1e12) - (b.p || 1e12))).slice(0, 14) });
    } catch (e) { LK.set(i.id, { err: e.code || 'upstream_busy' }); }
    if (on && view === 'detail' && detail === i) render();
  }

  /* 空港を選ぶ */
  const aRow = a => `<button type="button" class="fl-ap" data-a="air" data-v="${a.c}"><span><b>${esc(a.n)}</b><small>${esc(a.m ? a.m.map(short).join('・') + 'をまとめてさがす' : a.s)}</small></span><em>${a.c}</em></button>`;
  const TOP = AIR_TOP.flatMap(c => c === 'HND' ? ['TYO', c] : c === 'ITM' ? ['OSA', c] : [c]);   // 主要空港（index-google.html の AIR_TOP）と「東京・大阪のすべて」
  const kana = s => String(s).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s・（）()]/g, '');
  function airList(q) {
    if (!A) return '<div class="fl-no">空港の一覧を読み込んでいます…</div>';
    const all = [...A.c.map(c => M[c[0]]), ...A.a.map(a => M[a[0]])];
    if (q) {
      const k = kana(q), sc = a => { const c = a.c.toLowerCase(), n = kana(a.n), w = a.k.split(' ').map(kana); return c === k ? 0 : n.startsWith(k) || w.some(x => x.startsWith(k)) ? 1 : n.includes(k) || kana(a.s).includes(k) || kana(a.k).includes(k) ? 2 : 9; };
      const r = all.map(a => [sc(a), a]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 40);
      return r.length ? r.map(x => aRow(x[1])).join('') : '<div class="fl-no">見つかりません。都市名か、3文字の番号（HND など）でさがしてください。</div>';
    }
    const other = pickFor === 'from' ? S.to : S.from, hs = [...new Set(S.hist.flat())].filter(c => c !== other && M[c]).slice(0, 4);
    return (hs.length ? '<h4>最近えらんだ空港</h4>' + hs.map(c => aRow(M[c])).join('') : '') + '<h4>よく使う空港</h4><div class="fl-tp">' + TOP.filter(c => c !== other).map(c => `<button type="button" data-a="air" data-v="${c}">${esc(short(c))}${M[c].m ? '<small>すべて</small>' : ''}</button>`).join('') + '</div>' + A.r.map((n, g) => `<h4>${n}</h4>` + A.c.filter(c => c[3] === g).map(c => aRow(M[c[0]])).join('') + A.a.filter(a => a[3] === g).map(a => aRow(M[a[0]])).join('')).join('');
  }
  const pickHtml = () => `<div class="fl-dh pk"><button type="button" class="fl-bk" data-a="back" aria-label="戻る">${sv(IC.back)}</button><b>${pickFor === 'from' ? '出発する空港' : '<mark class="fl-mk">到着</mark>する空港'}</b><button type="button" class="fl-mp" data-a="onmap">${sv(IC.pin)}地図で選ぶ</button></div><label class="fl-q">${sv(IC.find)}<input id="flQ" type="text" placeholder="都市・空港の名前" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label><div class="fl-ls" id="flAir">${airList('')}</div>`;

  const CLR = '<button type="button" class="fl-clr" data-a="reset">クリア</button>', bar = () => `<div class="fl-tb"><b>検索結果</b>${CLR}</div>`;
  const inputHtml = () => `<div class="fl-h top"><b>航空券をさがす</b><small>国内・海外</small>${CLR}</div><div class="fl-seg">${[['ow', '片道'], ['rt', '往復']].map(([k, l]) => `<button type="button" data-a="tripset" data-v="${k}" class="${S.trip === k ? 'on' : ''}" aria-pressed="${S.trip === k}">${l}</button>`).join('')}</div>${od()}<div class="fl-cd${S.trip === 'rt' ? ' two' : ''}">${dates()}<button type="button" data-a="pop" data-v="ppl" class="${pop === 'ppl' ? 'on' : ''}${S.trip === 'rt' ? ' s' : ''}" aria-label="人数">${sv(IC.man)}${S.trip === 'rt' ? ppl() + '人' : '大人' + S.ad + '人' + (S.ch ? '・子ども' + S.ch + '人' : '')}</button></div>${pplPop()}<div class="fl-ls in"><div class="fl-ch wrap"><button type="button" data-a="direct" class="${S.direct ? 'on' : ''}" aria-pressed="${S.direct}">直行便だけ</button><button type="button" data-a="cheap" class="${S.cheap ? 'on' : ''}" aria-pressed="${S.cheap}">最安のみ表示</button><button type="button" data-a="near" class="${S.near ? 'on' : ''}" aria-pressed="${S.near}">前後の日も見る</button></div><button type="button" class="fl-tip" data-a="onmap">${sv(PLANE)}<span>地図の空港のピンからも、出発・到着を選べます</span>${sv(IC.next, 'gt')}</button>${flights.length ? `<div class="fl-h"><b>行程に入れた便</b></div>${flights.map(f => `<div class="fl-sv">${logo(f.out.s[0].c)}<span><b>${esc(short(f.out.s[0].f))} → ${esc(short(last(f.out.s).t))}${f.in ? '（往復）' : ''}</b><small>${jd(depOf(f.out).slice(0, 10), true)} ${hm(depOf(f.out))}発・${yen(f.p)}</small></span><button type="button" data-a="rm" data-v="${f.id}" aria-label="この便を外す">${sv(IC.del)}</button></div>`).join('')}` : ''}</div><button type="button" class="fl-bt go" data-a="go">さがす</button>`;

  function addedHtml() {
    const f = added, a = f.out.s[0].f, b = last(f.out.s).t, ok = linked(f), x = done || {}, li = (t, d, c) => `<li${c ? ' class="no"' : ''}>${sv(c ? IC.info : IC.ok)}<span>${t}<small>${d}</small></span></li>`;
    return `<div class="fl-dh"><button type="button" class="fl-bk" data-a="back" aria-label="一覧に戻る">${sv(IC.back)}</button><b>${x.ed ? '便を変えました' : ok ? 'ルートに入れました' : '便を残しました'}</b></div><div class="fl-ls dt"><div class="fl-sv">${logo(f.out.s[0].c)}<span><b>${esc(short(a))} → ${esc(short(b))}${f.in ? '（往復）' : ''}</b><small>${jd(depOf(f.out).slice(0, 10))} ${hm(depOf(f.out))}発 → ${hm(arrOf(f.out))}着・${yen(f.p)}</small></span></div>
      <ul class="fl-ck">${ok ? li('いまのルートに入れました', '出発時刻は、便に間に合うように決まります') : li('ルートには入れられませんでした', x.why === 'past' ? '出発時刻を過ぎた便です' : '便の日付や、ほかの便との順番が合いません。ルートを直してから、レイヤーの「ルートに追加」を押してください', 1)}${(x.rep || []).map(o => li('前の便（' + jd(depOf(o.out).slice(0, 10), true) + ' ' + hm(depOf(o.out)) + '発）はルートから外しました', '運賃も割り勘から外しました。レイヤーから、もう一度ルートに追加できます')).join('')}${li('地図に線を残しました', 'レイヤーから、隠す・便を選び直すことができます')}${li('運賃 ' + yen(f.p) + ' を割り勘に入れました', '割り勘のボタンから金額や人数を直せます')}</ul>
      ${ok ? `<button type="button" class="fl-nx" data-a="see">${sv(IC.route)}<span>ルートを見る<small>${points.length <= (f.in ? 3 : 2) ? '出発する所と、着いてからの行き先を足していきます' : 'ルート・費用タブを開きます'}</small></span>${sv(IC.next, 'gt')}</button>` : ''}</div>
      <div class="fl-ft"><button type="button" class="fl-bt x" data-a="undo">取り消す</button><span style="flex:1"></span><button type="button" class="fl-bt" data-a="back">一覧に戻る</button></div>`;
  }

  /* ---------- 描く ---------- */
  function html() {
    if (view === 'pick') return pickHtml();
    if (view === 'detail' && detail) return grip() + edBar() + detailHtml();
    if (view === 'added' && added) return grip() + addedHtml();
    if (view === 'cal') return grip() + (prev === 'list' ? edBar() : '') + (R && prev === 'list' ? bar() : '') + (R && prev === 'list' ? od() + chips() + pplPop() : od() + `<div class="fl-cd${S.trip === 'rt' ? ' two' : ''}">${dates()}</div>`) + `<div class="fl-ls cal" id="flCal">${calHtml()}${R && prev === 'list' ? `<div class="fl-h"><b>${jd(S.date)}</b><small>${R.busy || R.err ? '' : rows().length + '便を' + { p: '安い', a: '早く着く', m: '短い' }[sort] + '順に'}</small></div><div id="flList">${listHtml()}</div>` : ''}</div>` + (R && prev === 'list' ? foot(addBtn(!!cur()) + book()) : `<div class="fl-ft"><small>運賃は目安です。</small><button type="button" class="fl-bt" data-a="calok">この日にする</button></div>`);
    if (view === 'list') return grip() + edBar() + bar() + od() + chips() + pplPop() + nearHtml() + `<div class="fl-seg" id="flSort">${sortHtml()}</div><div class="fl-ch" id="flFilt">${filtHtml()}</div>${popHtml()}` + bodyList() + foot(addBtn(!!cur()) + book());
    return grip() + inputHtml();
  }
  const book = () => `<button type="button" class="fl-bt pcb" data-a="open" ${cur() ? '' : 'disabled'}>予約先を見る</button>`;
  let lastV = ''; const SC = {};
  const scBox = () => getComputedStyle(panel).overflowY === 'auto' ? panel : panel.querySelector('.fl-ls');   // スクロールする箱（スマホは見出しごと、PCは一覧だけ）
  function render() {
    if (!panel || !on) return;
    if (lastV) SC[lastV] = scBox() ? scBox().scrollTop : 0;   // 詳細から一覧に戻ったら、見ていた所へ
    const y = lastV === view || (view === 'list' && /detail|added/.test(lastV) && SC.key === (R && R.key)) ? SC[view] || 0 : 0; if (view === 'list') SC.key = R && R.key;
    panel.className = 'fl open v-' + view + (S.near ? ' nr' : '') + (pop ? ' pp' : '') + (mini && phone() ? ' mini' : ''); panel.innerHTML = html();
    const n = scBox(); if (n) n.scrollTop = y;
    lastV = view;
  }
  function renderList() {   // しぼり込みの途中（つまみを動かしている間）は、一覧と見出しだけ描き直す
    const l = $('flList'), s = $('flSort'), f = $('flFilt'); if (l) l.innerHTML = listHtml(); if (s) s.innerHTML = sortHtml(); if (f) f.innerHTML = filtHtml();
    panel.querySelectorAll('.fl-ft [data-a=add],.fl-ft [data-a=open]').forEach(b => { b.disabled = !cur(); }); }

  /* ---------- 操作 ---------- */
  function go(v) { view = v; pop = ''; mini = false; render(); }
  function pick(k) { pickFor = k; if (view !== 'pick') prev = view === 'cal' ? prev : view; go('pick'); airLoad().then(() => { if (view === 'pick' && !($('flQ') || {}).value) { const l = $('flAir'); if (l) l.innerHTML = airList(''); } }).catch(() => { const l = $('flAir'); if (l) l.innerHTML = '<div class="fl-no">空港の一覧を読み込めませんでした。通信を確かめて、もう一度開いてください。</div>'; }); if (!phone()) setTimeout(() => { const q = $('flQ'); if (q) q.focus(); }, 30); }
  function setAir(k, c) {
    const o = k === 'from' ? 'to' : 'from'; if (S[o] === c || (M[S[o]] && M[S[o]].m && M[S[o]].m.includes(c)) || (M[c] && M[c].m && M[c].m.includes(S[o]))) S[o] = '';
    S[k] = c; save(); }
  function openCal(k) {
    if (view === 'cal' && calFor === k) { go(prev); return; }
    if (view !== 'cal') prev = view === 'list' ? 'list' : 'input';
    calFor = k; calM = (k === 'ret' ? ret() : S.date).slice(0, 7); go('cal'); if (k === 'date') calLoad(calM); draw(true); }
  function condChanged() { save(); if (view === 'list') search(); else { render(); draw(true); } }
  const ACT = {
    pick: v => pick(v), swap: () => { [S.from, S.to] = [S.to, S.from]; save(); if (view === 'list' && S.from && S.to) search(); else if (view === 'cal') { if (prev === 'list') search(); if (calFor === 'date') calLoad(calM); render(); draw(true); } else { render(); draw(true); } },
    cal: v => openCal(v), pop: v => { pop = pop === v ? '' : v; render(); },
    trip: () => { S.trip = S.trip === 'rt' ? 'ow' : 'rt'; pop = ''; if (ret() && ret() > maxDay()) S.stay = 0; save(); if (view === 'cal') { calFor = 'date'; calLoad(calM); } if (view === 'list' || prev === 'list' && view === 'cal') search(); else render(); },
    tripset: v => { if (S.trip === v) return; S.trip = v; save(); render(); },
    ppl: v => { const k = v.slice(0, 2), d = v[2] === '+' ? 1 : -1; S[k] = Math.max(k === 'ad' ? 1 : 0, Math.min(9 - S[k === 'ad' ? 'ch' : 'ad'], S[k] + d)); save(); render(); },
    reset: () => { zero(); go('input'); draw(true); },
    cheap: () => { S.cheap = !S.cheap; save(); if (view === 'input') { render(); return; } first(); render(); draw(false); const l = scBox(); if (l && l !== panel) l.scrollTop = 0; },
    direct: () => { S.direct = !S.direct; save(); render(); }, near: () => { S.near = !S.near; save(); if (S.near && view === 'list') calLoad(S.date.slice(0, 7), true); render(); },
    go: () => { if (view === 'detail' || view === 'added') view = 'list'; if (view === 'input') prev = 'list'; if (view === 'cal' && prev !== 'list') prev = 'list'; search(); },
    sort: v => { sort = v; first(); render(); draw(false); const l = scBox(); if (l && l !== panel) l.scrollTop = 0; },
    nonstop: () => { if (F.nonstop && S.direct) { S.direct = false; F.nonstop = false; save(); search(); return; } F.nonstop = !F.nonstop; first(); render(); draw(false); },   // 直行便だけでさがした後に外したら、乗り継ぎも含めてさがし直す
    ft: v => { const s = v[0] === 'o' ? F.t : F.rt, n = +v[1]; s.has(n) ? s.delete(n) : s.add(n); first(); render(); draw(false); },
    fa: v => { F.al.has(v) ? F.al.delete(v) : F.al.add(v); first(); render(); draw(false); },
    clr: () => { const d = S.direct; resetF(); S.cheap = false; save(); if (d) { S.direct = false; F.nonstop = false; save(); search(); return; } first(); render(); draw(false); },
    more: () => { nShow += 100; renderList(); },
    row: v => { sel = v; if (phone()) ACT.open(); else { panel.querySelectorAll('.fl-rw').forEach(b => b.classList.toggle('on', b.dataset.v === v)); draw(false); } },
    open: () => { const i = cur(); if (!i) return; detail = i; go('detail'); links(); draw(false); }, links: () => links(),
    back: () => { const v = view === 'pick' ? prev : R ? 'list' : 'input'; go(v); draw(false); },
    air: v => { const list = prev === 'list'; setAir(pickFor, v); if (!S.to || !S.from) { pickFor = S.to ? 'from' : 'to'; view = 'pick'; render(); return; } if (list) { view = 'list'; search(); } else { go('input'); draw(true); } },
    onmap: () => { if (view !== 'pick') pickFor = S.from ? 'to' : 'from'; const k = pickFor; go(view === 'pick' ? prev : view); if (phone()) { mini = true; render(); } if (!spotOn.air) Promise.resolve(setSpotLayer('air', true)).then(() => say('空港のピンを押して、' + (k === 'from' ? '出発' : '到着') + 'を選んでください')); else say('空港のピンを押して、' + (k === 'from' ? '出発' : '到着') + 'を選んでください'); },
    mon: v => { const d = D(calM + '-01'); d.setMonth(d.getMonth() + +v); calM = iso(d).slice(0, 7); render(); clearTimeout(calT); if (calFor === 'date') calT = setTimeout(() => { if (view === 'cal') { calLoad(calM); render(); } }, 450); },   // 続けて月を送ったときは、止まった月だけ問い合わせる
    day: v => {
      if (view === 'cal' && calFor === 'ret') S.stay = diffD(S.date, v); else { S.date = v; if (S.trip === 'rt' && ret() > addD(today(), 360)) S.stay = 0; }
      save(); if (view === 'list') { search(); return; }
      if (prev !== 'list') { if (calFor === 'date' && S.trip === 'rt') { calFor = 'ret'; calM = ret().slice(0, 7); } render(); return; }
      if (phone()) view = 'list'; search(); },
    calok: () => go('input'), mini: () => { mini = !mini; render(); draw(true); },
    add: () => addTrip(view === 'detail' ? detail : cur()), rm: v => { remove(+v); render(); }, undo: () => { undoAdd(); added = done = null; go(R ? 'list' : 'input'); say('取り消しました'); },
    see: () => selectTab('route'), edx: () => { ed = null; render(); },
  };
  // 初期画面の状態に戻す（「クリア」と、タブを閉じたとき）：条件・結果・しぼり込みを消す。行程に入れた便と「最近えらんだ空港」は残す
  function zero() { seqS++; clearTimeout(calT); Object.assign(S, FIRST()); save(); R = null; sel = detail = added = done = ed = null; sort = 'p'; nShow = 60; prev = view = 'input'; fitK = pop = ''; calFor = 'date'; mini = false; for (const k in SC) delete SC[k]; resetF(); }
  function onClick(e) { const b = e.target.closest('[data-a]'); if (!b || b.disabled || !panel.contains(b)) return; const f = ACT[b.dataset.a]; if (f) f(b.dataset.v); }
  function onInput(e) {
    if (e.target.id === 'flQ') { const l = $('flAir'); l.innerHTML = airList(e.target.value.trim()); l.scrollTop = 0; }
    else if (e.target.id === 'flMax') { const v = +e.target.value, top = v >= +e.target.max; F.max = top ? null : v; $('flMaxT').textContent = top ? '上限なし' : yen(v) + 'まで'; first(); renderList(); } }

  /* ---------- 地図の線 ---------- */
  const R0 = 6371, rad = Math.PI / 180;
  const km = (a, b) => { const x = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2; return 2 * R0 * Math.asin(Math.sqrt(x)); };
  function arc(a, b) {   // 近い区間はゆるい弓なり、遠い区間は地球の上のいちばん短い道
    const d = km(a, b), out = [];
    if (d > 2500) {
      const v = p => [Math.cos(p.lat * rad) * Math.cos(p.lng * rad), Math.cos(p.lat * rad) * Math.sin(p.lng * rad), Math.sin(p.lat * rad)], A3 = v(a), B3 = v(b), w = d / R0; let pl = a.lng;
      for (let i = 0; i <= 96; i++) { const t = i / 96, p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w), c = [0, 1, 2].map(k => p * A3[k] + q * B3[k]); let ln = Math.atan2(c[1], c[0]) / rad; while (ln - pl > 180) ln -= 360; while (ln - pl < -180) ln += 360; pl = ln; out.push([Math.atan2(c[2], Math.hypot(c[0], c[1])) / rad, ln]); }
      return out;
    }
    const y = b.lat - a.lat, x = b.lng - a.lng, s = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : -1) : (y > 0 ? -1 : 1), cl = Math.cos((a.lat + b.lat) / 2 * rad), k = .42, cy = (a.lat + b.lat) / 2 + s * x * k * cl * cl, cx = (a.lng + b.lng) / 2 - s * y * k;
    for (let i = 0; i <= 48; i++) { const t = i / 48, u = 1 - t; out.push([u * u * a.lat + 2 * u * t * cy + t * t * b.lat, u * u * a.lng + 2 * u * t * cx + t * t * b.lng]); }
    return out;
  }
  const dark = () => { try { return mapIsDark(); } catch (e) { return false; } }, lineCol = () => dark() ? '#a78bfa' : COL;
  function pill(c, z, tap) {
    const t = short(c), w = [...t].reduce((n, ch) => n + (ch.charCodeAt(0) < 256 ? 13.5 : 23), 0) + 47;
    return new google.maps.Marker({ position: { lat: M[c].lat, lng: M[c].lng }, zIndex: z, clickable: !!tap, title: tap ? apFull(c) : undefined, icon: { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="52"><rect x="2" y="2" width="${w - 4}" height="48" rx="24" fill="${COL}" stroke="#fff" stroke-width="4"/><text x="${w / 2}" y="34" font-family="Hiragino Sans,Noto Sans JP,sans-serif" font-size="23" font-weight="700" fill="#fff" text-anchor="middle">${esc(t)}</text></svg>`), scaledSize: new google.maps.Size(w / 2, 26), anchor: new google.maps.Point(w / 4, 13) } });
  }
  function shape(legs, z, tap) {   // legs：[[空港,空港],…]　tap：空港の名前を押せるようにする（行程に入れた便）
    const o = [], seen = new Set(), cs = new Set();
    legs.forEach(([f, t]) => { if (!M[f] || !M[t] || f === t) return; const k = [f, t].sort().join(); cs.add(f); cs.add(t); if (seen.has(k)) return; seen.add(k); const path = arc(M[f], M[t]).map(p => new google.maps.LatLng(p[0], p[1]));   // 経度は-180〜180にそろえる（日付変更線をまたいでも線が切れない）
      o.push(new google.maps.Polyline({ path, clickable: false, strokeColor: dark() ? '#0c0e13' : '#ffffff', strokeOpacity: .95, strokeWeight: 7, zIndex: z }), new google.maps.Polyline({ path, clickable: false, strokeColor: lineCol(), strokeOpacity: 1, strokeWeight: 3.6, zIndex: z + 1 })); });
    cs.forEach(c => { const m = pill(c, z + 4, tap); if (tap) m.addListener('click', () => openInfo(m, airHtml(c))); o.push(m); }); return o;
  }
  const pairs = i => i.out.s.concat(i.in ? i.in.s : []).map(s => [s.f, s.t]);
  let shapes = [], shapeK = '', fitK = '';
  const wipe = a => { a.forEach(x => x.setMap(null)); a.length = 0; };
  const rep = c => M[c] && M[c].m ? M[c].m[0] : c;   // 都市は代表の空港の位置で描く
  function draw(refit) {
    if (typeof map === 'undefined' || !map) return;
    airLoad().then(() => {
      const i = view === 'detail' ? detail : view === 'added' ? null : cur(), legs = !on || view === 'added' ? [] : i && (view === 'list' || view === 'detail' || (view === 'cal' && prev === 'list')) ? pairs(i) : S.from && S.to ? [[rep(S.from), rep(S.to)]] : [], k = JSON.stringify(legs) + dark();
      if (k !== shapeK) { wipe(shapes); shapeK = k; shapes = shape(legs, 40); shapes.forEach(s => s.setMap(map)); }
      const fk = on && S.from && S.to ? S.from + S.to + (phone() && R && view !== 'input' ? 'L' : '') : ''; if (fk && (fk !== fitK) && legs.length) { fitK = fk; fit(legs); } else if (!fk) fitK = '';
    }).catch(() => {});
  }
  function fit(legs) {
    const b = new google.maps.LatLngBounds(); legs.forEach(([f, t]) => { if (M[f] && M[t]) arc(M[f], M[t]).forEach(p => b.extend(new google.maps.LatLng(p[0], p[1]))); }); if (b.isEmpty()) return;
    const r = panel.getBoundingClientRect(), m = map.getDiv().getBoundingClientRect(), top = $('topbar') ? $('topbar').getBoundingClientRect().bottom - m.top : 100;
    map.fitBounds(b, phone() ? { top: Math.max(60, top + 48), left: 40, right: 40, bottom: Math.max(30, m.bottom - r.top + 18) } : { top: 90, left: r.right - m.left + 60, right: 110, bottom: 60 });
  }

  /* ---------- 行程に入れた便 ---------- */
  // 保存・共有されたものは、形を確かめてから使う（他の人の端末から来ることがある）
  const cS = s => s && /^[A-Z]{3}$/.test(s.f) && /^[A-Z]{3}$/.test(s.t) && [s.d, s.a].every(t => /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t)) ? { c: s.c ? String(s.c).slice(0, 3) : null, cn: s.cn ? String(s.cn).slice(0, 80) : null, n: s.n ? String(s.n).slice(0, 6) : null, f: s.f, t: s.t, d: s.d, a: s.a, m: +s.m || 0 } : null;
  const cL = l => { const a = l && Array.isArray(l.s) ? l.s.slice(0, 6).map(cS) : []; return a.length && a.every(Boolean) ? { m: +l.m || 0, s: a } : null; };
  const clean = a => (Array.isArray(a) ? a : []).slice(0, 60).map((f, i) => { const o = f && cL(f.out), n = f && f.in ? cL(f.in) : null; return !o || (f.in && !n) ? null : { id: +f.id || Date.now() + i * 2, k: segKey(o) + '/' + segKey(n), out: o, in: n, p: Math.max(0, +f.p || 0), ppl: +f.ppl || 1, w: f.w ? 1 : undefined, on: f.on !== false, cost: +f.cost || 0, sk: f.sk ? { out: f.sk.out == null ? undefined : +f.sk.out || 0, in: f.sk.in == null ? undefined : +f.sk.in || 0 } : undefined }; }).filter(Boolean);
  let flights = (() => { try { return clean(JSON.parse(localStorage.getItem(KS) || '[]')); } catch (e) { return []; } })();
  const lines = new Map();
  const saveF = () => { try { localStorage.setItem(KS, JSON.stringify(flights)); } catch (e) {} };
  const slim = l => l ? { m: legMin(l), s: l.s.map(s => ({ c: s.c, cn: s.cn, n: s.n, f: s.f, t: s.t, d: s.d, a: s.a, m: s.m })) } : null;
  function paint(f) { if (lines.has(f.id)) wipe(lines.get(f.id)); lines.delete(f.id); if (f.on === false || !map) return; airLoad().then(() => { if (!flights.includes(f) || f.on === false || lines.has(f.id)) return; const o = shape(pairs(f), 30, true); o.forEach(x => x.setMap(map)); lines.set(f.id, o); }).catch(later); }
  // 空港の一覧を読み込めず、線を出せなかった便：少し待って出し直す（だんだん間をあけて7回まで。通信が戻ったときも）
  let lt = null, ln = 0;
  function later() { if (lt || ln > 6) return; lt = setTimeout(() => { lt = null; ln++; flights.forEach(f => { if (f.on !== false && !lines.has(f.id)) paint(f); }); }, Math.min(30000, 2000 * 2 ** ln)); }
  addEventListener('online', () => { ln = 0; if (flights.some(f => f.on !== false && !lines.has(f.id))) later(); });
  const title = f => short(f.out.s[0].f) + (f.in ? '⇄' : '→') + short(last(f.out.s).t);
  // 便を行程の一覧に入れる（割り勘の費用と、地図の線も）
  function put(i, n) {
    const k = segKey(i.out) + '/' + segKey(i.in), dup = flights.find(f => f.k === k && f.ppl === n); if (dup) return { f: dup, dup: true };
    let id = Date.now(); while (flights.some(f => f.id === id || f.cost === id || f.id === id + 1)) id += 2;
    const f = { id, k, out: slim(i.out), in: slim(i.in), p: i.p, ppl: n, on: true, cost: id + 1 };
    flights.push(f); saveF();
    savedRoutes.push({ id: f.cost, label: '航空券', name: '航空券 ' + title(f), polys: [], markers: [], color: COL, distKm: 0, trafSec: 0, toll: 0, gas: 0, other: 0, total: i.p, people: 1, manual: true, split: true, visible: true });
    paint(f); renderSettlePanel(); renderLayerPanel(); persistState(); return { f, dup: false };
  }
  /* 便を選んだら、そのままルートにも入れる。入れる前の地点の並びを覚えておき、「取り消す」で戻す */
  let ed = null, done = null, wantId = null;   // ed：選び直している便　done：取り消すための控え　wantId：空港がルートに無くてもつなぐ便（join の間だけ）
  const sigP = () => points.map(p => p.lat + ',' + p.lng + (p.fly ? '*' + p.fly.id + p.fly.k : '')).join('|');
  const costRow = f => savedRoutes.find(x => x.manual && x.id === f.cost);
  function addTrip(i) {
    if (!i) return; airLoad().then(() => {
      const old = edF(), snap = { p: points.map(p => Object.assign({}, p)), m: depTimeManual, d: ($('depTime') || {}).value }, r = put(i, ppl()), f = r.f, d = { ed: old && old !== f, snap, fresh: !r.dup, sk: f.sk };
      if (d.ed) d.old = swap(old, f);
      Object.assign(d, join(f)); flyMsg = ''; d.sig = sigP(); added = f; done = d; ed = null; if (on) go('added'); draw(false); renderSettlePanel(); renderLayerPanel(); persistState();
    }).catch(() => say('空港の一覧を読み込めませんでした。通信を確かめて、もう一度押してください'));
  }
  // 選び直し：前の便が入っていた所に、新しい便をそのまま入れる（空港が変わったら、その空港に差し替える）
  function swap(o, f) {
    const at = points.map((p, j) => p.fly && p.fly.id === o.id && points[j + 1] ? [j, p.fly.k] : null).filter(Boolean).reverse(), to = (p, c) => { if (!nr(c, p)) { Object.assign(p, apt(c, p.auto, p.stay)); delete p.on; } };
    at.forEach(([j, k]) => { const l = legOf(f, k); if (!l) return; const z = legT(l), n = points[j + 1]; to(points[j], l.s[0].f); if (n.fly && !nr(z, n) && n.fly.id !== o.id) points.splice(j + 1, 0, apt(z, true, 30)); else to(n, z); points[j].fly = flyOf(f, k); });
    return take(o.id);
  }
  // ルートに入れる。空港がまだ無いときは足す。同じ区間の別の便が入っていたら入れ替える（外した便はレイヤーに残す）
  function join(f) {
    const a = f.out.s[0].f, z = legT(f.out), rep = [], c = costRow(f), dt = $('depTime'); if (new Date(depOf(f.out)).getTime() < Date.now()) return { why: 'past', rep };
    delete f.sk; if (f.on === false) { f.on = true; paint(f); } if (c) c.split = true;
    points.forEach((p, i) => { const x = p.fly; if (!x || x.id === f.id || !points[i + 1] || ![f.out, f.in].some(l => l && l.s[0].f === x.f && legT(l) === x.t)) return; const o = flights.find(y => y.id === x.id); delete p.fly; if (o) { (o.sk = o.sk || {})[x.k] = 99; if (!rep.includes(o)) rep.push(o); } });
    rep.forEach(o => { if (!linked(o)) { const q = costRow(o); if (q) q.split = false; } });
    const near = p => nr(a, p) || nr(z, p), was = flyOn();
    if (!was) {   // まだ便の無いルート。出発する側だけ（空も）なら最後に、着く側だけなら最初に、飛行機をつなぐ。両側にまたがるときは link() が間に入れる
      const D = p => km(M[a], p) <= km(M[z], p), go = () => Object.assign(apt(a, true), { fly: flyOf(f, 'out') }), to = () => apt(z, true, 30), one = points.length === 1 && points[0];
      if (!points.some(near)) { if (points.every(D)) points.push(go(), to()); else if (!points.some(D)) points.unshift(go(), to()); }
      else if (one && nr(a, one)) { one.fly = flyOf(f, 'out'); points.push(to()); } else if (one) points.unshift(go());
    }
    if (!was) { if (depTimeManual && dt && dt.value.slice(0, 10) !== depOf(f.out).slice(0, 10)) depTimeManual = false; if (timeMode === 'arrive') { timeMode = 'depart'; depTimeManual = false; if (typeof updateTimeModeUI === 'function') updateTimeModeUI(); } }   // 出発日時は、便に合わせて決め直す
    wantId = f.id; try { renderPoints(); if (!linked(f) && depTimeManual) { depTimeManual = false; renderPoints(); } } finally { wantId = null; }
    saveF(); routeEdit(); return { rep, why: linked(f) ? '' : 'no' };
  }
  function undoAdd() {
    const f = added, d = done; if (!f || !d) return; const same = sigP() === d.sig;   // 入れた後にルートを直していたら、便だけを外す
    if (d.fresh) take(f.id); else if (d.sk) f.sk = d.sk; if (d.old) { flights.push(d.old.f); if (d.old.cost) savedRoutes.push(d.old.cost); paint(d.old.f); }
    (d.rep || []).forEach(o => { delete o.sk; const q = costRow(o); if (q) q.split = true; });
    if (same) { points = d.snap.p; depTimeManual = d.snap.m; if (d.snap.m && $('depTime')) $('depTime').value = d.snap.d; }
    saveF(); renderPoints(); if (points.length > 1) routeEdit(); else { clearRouteLine(); lastDistanceKm = null; } renderSettlePanel(); renderLayerPanel(); persistState();
  }
  // レイヤーの「便を選び直す」：同じ区間・日付でさがし直した一覧を出す
  function edit(id) {
    const f = flights.find(x => x.id === id); if (!f) return; const d = depOf(f.out).slice(0, 10), live = d >= today() && d <= maxDay();
    airLoad().then(() => {
      $('layerPanel').classList.remove('open'); closeInfo(); if (activeTab !== 'flight') selectTab('flight');
      Object.assign(S, { from: f.out.s[0].f, to: legT(f.out), date: live ? d : firstDate(), trip: f.in ? 'rt' : 'ow', direct: false, cheap: false }); if (f.in) S.stay = Math.max(0, diffD(d, depOf(f.in).slice(0, 10))); if (ppl() !== f.ppl) { S.ad = Math.max(1, Math.min(9, f.ppl)); S.ch = 0; }
      save(); resetF(); ed = id; sort = 'p'; view = prev = 'list'; mini = false; search(); if (!live) say('出発日を過ぎた便なので、' + jd(S.date) + 'でさがします');
    }).catch(() => say('空港の一覧を読み込めませんでした'));
  }
  function rejoin(id) {   // レイヤーの「ルートに追加」
    const f = flights.find(x => x.id === id); if (!f) return;
    airLoad().then(() => { const x = join(f); renderSettlePanel(); renderLayerPanel(); persistState();
      if (!x.why) flyMsg = '「' + title(f) + '」をルートに入れました' + (x.rep.length ? '。同じ区間の前の便は外しました' : '');
      say(!x.why ? flyMsg : x.why === 'past' ? '出発時刻を過ぎた便です。「便を選び直す」から、新しい日付でさがせます' : 'ルートに入れられませんでした。便の日付や、ほかの便との順番を確かめてください'); }).catch(() => say('空港の一覧を読み込めませんでした'));
  }
  function remove(id) {
    const n = flights.findIndex(f => f.id === id); if (n < 0) return; const f = flights[n]; if (lines.has(id)) wipe(lines.get(id)); lines.delete(id); flights.splice(n, 1); saveF();
    const c = savedRoutes.findIndex(r => r.manual && r.id === f.cost); if (c >= 0) savedRoutes.splice(c, 1);
    if (points.some(p => p.fly && p.fly.id === id)) { points.forEach(p => { if (p.fly && p.fly.id === id) delete p.fly; }); tidy(points); renderPoints(); routeEdit(); }   // つながっていた便を外す
    renderSettlePanel(); renderLayerPanel(); persistState();
  }
  /* ---------- 便と車のルートをつなぐ ----------
     地点（points）の並びに、行程に入れた便をはさむ。出発する空港の地点に fly（便）を持たせ、次の地点を到着する空港にする。
     ・ルートに、便の出発か到着の空港が入ったときだけつなぐ（空港かどうかは index の airSpot）。足りない側の空港は自動で足す（auto）
     ・便は出発時刻の順。往復は、行きがつながったら帰りも入れる（着いた後の地点は、その間に入っていく）
     ・手で外した便は sk（外したときの空港の地点の数）を持ち、空港が新しく足されるまでつなぎ直さない */
  const legOf = (f, k) => k === 'in' ? f.in : f.out, legT = l => last(l.s).t, HR = 36e5;
  const nr = (c, p) => !!(M[c] && p) && airSpot(p, km(M[c], p)), nk = (c, p) => !!(M[c] && p) && km(M[c], p) < 6;   // nr：その空港の地点か　nk：つないだ後に、ピンを少し動かしただけか
  const linked = (f, k) => points.some((p, i) => p.fly && i < points.length - 1 && p.fly.id === f.id && (!k || p.fly.k === k));
  const flyOf = (f, k) => { const l = legOf(f, k), a = l.s[0], c = a.f, t = legT(l); return { id: f.id, k, f: c, t, d: a.d, a: arrOf(l), m: legMin(l), n: alName(a.c, a.cn) + ' ' + l.s.map(s => (s.c || '') + (s.n || '')).join('・'), fn: short(c), tn: short(t), b: intl(c) || intl(t) ? 120 : 60 }; };
  const intl = c => (M[c] || {}).g >= 8;   // 地域の番号 0〜7 が国内
  const apt = (c, auto, stay) => ({ lat: +M[c].lat.toFixed(6), lng: +M[c].lng.toFixed(6), label: apFull(c), stay: stay || 0, auto: auto ? 1 : undefined });
  const cnt = (P, l) => P.filter(p => nr(l.s[0].f, p) || nr(legT(l), p)).length;
  // 合わなくなった便の印と、便に合わせて足しただけの空港を片づける
  function tidy(P) {
    let ch = false;
    P.forEach((p, i) => { const f = p.fly; if (f && (!P[i + 1] || !nk(f.f, p) || !nk(f.t, P[i + 1]))) { delete p.fly; ch = true; } });
    for (let i = P.length - 1; i >= 0; i--) if (P[i].auto && !P[i].fly && !(P[i - 1] && P[i - 1].fly)) { P.splice(i, 1); ch = true; }
    return ch;
  }
  function link(P) {
    if (!flights.length && !P.some(p => p.fly || p.auto)) return null;
    if (!A) { airLoad().then(() => relink()).catch(() => {}); return null; }
    let ch = tidy(P), n = 0; const names = [];
    const legs = flights.flatMap(f => [['out', f.out], ['in', f.in]].filter(x => x[1]).map(([k, l]) => ({ f, k, l, a: l.s[0].f, z: legT(l), d: new Date(depOf(l)).getTime() }))).sort((x, y) => x.d - y.d);
    legs.forEach(L => { const s = L.f.sk; if (s && s[L.k] != null) { const c = cnt(P, L.l); if (c > s[L.k]) { delete s[L.k]; saveF(); } else if (c < s[L.k]) { s[L.k] = c; saveF(); } } });
    if (P.length < 2) return ch ? { n: 0 } : null;
    const at = L => P.findIndex((p, i) => p.fly && i < P.length - 1 && p.fly.id === L.f.id && p.fly.k === L.k), day = (document.getElementById('depTime') || {}).value || '', from = depTimeManual && day ? new Date(day.slice(0, 10) + 'T00:00').getTime() : 0;
    legs.forEach((L, li) => {
      if (at(L) >= 0 || (L.f.sk && L.f.sk[L.k] != null) || !M[L.a] || !M[L.z]) return;
      // 前後の便の間だけを見る
      let lo = 0, hi = P.length - 1, prevL = null, hiL = false;
      legs.forEach((x, xi) => { const i = at(x); if (i < 0) return; if (xi < li) { if (i + 1 >= lo) { lo = i + 1; prevL = x; } } else if (i <= hi) { hi = i; hiL = true; } });
      if (lo > hi) return; const want = !!L.f.w || L.f.id === wantId;   // AI相談で入れた便と、いま選んだ便は、空港がルートに無くてもつなぐ
      if (L.d < Date.now() - 12 * HR || (!prevL && !P.some(p => p.fly) && L.d < from)) return;   // もう過ぎた便・指定した出発日より前の便
      const F = p => km(M[L.a], p) <= km(M[L.z], p), free = i => !P[i].fly, set = i => { P[i].fly = flyOf(L.f, L.k); n++; names.push(short(L.a) + '→' + short(L.z)); };
      const air = i => { if (P[i].stay == null) P[i].stay = 0; };
      // 着いた空港からそのまま次の便へ：別に取った便は、帰る向きか、36時間以内の乗り継ぎだけ
      const back = km(P[0], M[L.z]) < km(P[0], M[L.a]), chain = i => !(i === lo && prevL && P[i].auto && prevL.f !== L.f) || (L.d - new Date(arrOf(prevL.l)).getTime() < (back ? 60 * 24 : 36) * HR && L.d > new Date(arrOf(prevL.l)).getTime());
      for (let i = lo; i < hi; i++) if (free(i) && nr(L.a, P[i]) && nr(L.z, P[i + 1])) { if (chain(i)) { air(i); set(i); } return; }   // 両方の空港が並んでいる
      const W = []; for (let i = lo; i <= hi; i++) W.push(i); if (!want && !W.some(i => nr(L.a, P[i]) || nr(L.z, P[i]))) return;   // どちらの空港も入っていない
      const y = W.find(i => i > lo && !F(P[i]) && F(P[i - 1]));
      if (y != null) {   // 出発側から到着側へ移る所に入れる
        let d = y - 1; if (!(nr(L.a, P[d]) && free(d))) { if (nr(L.a, P[d])) return; P.splice(y, 0, apt(L.a, true)); d = y; } if (!chain(d)) return;
        if (!nr(L.z, P[d + 1])) P.splice(d + 1, 0, apt(L.z, true, 30)); set(d); return; }
      if (W.every(i => F(P[i]))) {
        if (hiL) return; const own = prevL && nr(L.a, P[lo]);   // 直前の便で着いた空港の側に居る
        if (nr(L.a, P[hi]) && free(hi)) { if (!chain(hi)) return; P.push(apt(L.z, true, 30)); set(hi); return; }
        if (own && chain(lo)) { P.push(apt(L.a, true), apt(L.z, true, 30)); set(P.length - 2); return; }
        const i = W.find(x => nr(L.a, P[x]) && free(x)), ret = legs.slice(li + 1).find(x => km(M[x.a], M[L.z]) < 150 && km(M[x.z], M[L.a]) < 150 && !(x.f.sk && x.f.sk[x.k] != null));
        if (i != null && ret && P[i + 1]) { P.splice(i + 1, 0, apt(L.z, true, 30)); set(i); }   // 自宅→空港→自宅：行きと帰りの便を、その空港の所に入れる
        return; }
      if (!prevL && lo === 0 && W.every(i => !F(P[i])) && (want || nr(L.z, P[0]))) { if (!nr(L.z, P[0])) P.unshift(apt(L.z, true, 30)); P.unshift(apt(L.a, true)); if (!P[1].stay) P[1].stay = 30; set(0); }   // 着いた空港から始まるルート
    });
    return n || ch ? { n, msg: n ? '航空便（' + [...new Set(names)].join('・') + '）を行程につなげました' : '' } : null;
  }
  // 便を足した・空港の一覧を読み終えたとき
  function relink(cb) { airLoad().then(() => { const k = P => P.map(p => p.lat + ',' + p.lng + (p.fly ? p.fly.id + p.fly.k : '')).join('|'), q = points.map(p => Object.assign({}, p)), b = k(points), r = q.length > 1 && link(q); if (r && k(q) !== b) { const o = k(q); renderPoints(); if (k(points) === o || points.length) routeEdit(); } if (cb) cb(); }).catch(() => { if (cb) cb(); }); }
  // 地点 i の前後の便を外す。whole＝地点そのものも消す（地点の✕）
  function unlink(P, i, whole) {
    const hit = whole ? [i, i - 1] : [i], me = P[i];
    const ls = hit.filter(j => P[j] && P[j].fly && P[j + 1]).map(j => P[j].fly); hit.forEach(j => { if (P[j]) delete P[j].fly; });
    if (whole) P.splice(P.indexOf(me), 1); if (A) tidy(P);
    ls.forEach(x => { const f = flights.find(y => y.id === x.id); if (f) (f.sk = f.sk || {})[x.k] = cnt(P, legOf(f, x.k)); }); saveF();
  }
  const costOf = f => { const r = savedRoutes.find(x => x.manual && x.id === f.cost); return r && +r.total >= 0 ? Math.ceil(+r.total) : f.p; };
  const fare = () => flights.filter(f => linked(f)).reduce((a, f) => a + costOf(f), 0);
  // 空港の名前の吹き出し：その空港を使う便と、ルートに入れるボタン
  function airHtml(c) {
    const a = M[c], nm = apFull(c), L = flights.flatMap(f => [['out', f.out], ['in', f.in]].filter(x => x[1] && x[1].s.some(s => s.f === c || s.t === c)).map(([k, l]) => ({ f, k, l }))), fs = [...new Set(L.map(x => x.f))];
    return `<div class="popup"><h3>${esc(nm)}</h3>${L.map(({ l }) => { const s = l.s[0]; return `<div class="meta fl-pm">${sv(PLANE)}<span><b>${esc(short(s.f))} ${hm(s.d)} → ${esc(short(legT(l)))} ${hm(arrOf(l))}</b><br>${jd(s.d.slice(0, 10), true)} ${esc(alName(s.c, s.cn))} ${esc(l.s.map(x => (x.c || '') + (x.n || '')).join('・'))}</span></div>`; }).join('')}${routeActionsHtml(a.lat, a.lng, nm)}<div class="links">${fs.map(f => { const i = points.findIndex((p, j) => p.fly && p.fly.id === f.id && j < points.length - 1), t = fs.length > 1 ? '（' + title(f) + ' ' + jd(depOf(f.out).slice(0, 10), true) + '）' : ''; return i >= 0 ? `<button type="button" onclick="flightSearch.cut(${f.id})">行程から外す${esc(t)}</button>` : ''; }).join('')}${circleIsoBtns(a.lat, a.lng, nm)}</div>${intl(c) ? '' : '<div class="meta" style="font-size:10px;margin-top:4px;">空港の位置: © OpenStreetMap contributors</div>'}</div>`;
  }
  /* ---------- AI相談から（ai-advisor.js） ----------
     さがす → 便を行程に入れて、ルートにつなぐ → 外す。画面のタブは切り替えない */
  const AIR = new Map();   // さがした便（番号 → {i, n：人数, q}）
  function airCode(s) {
    const t = String(s || '').trim(), u = t.toUpperCase(); if (M[u]) return u; if (/^AIR_[A-Z]{3}$/.test(u) && M[u.slice(4)]) return u.slice(4);
    const k = kana(t.replace(/(国際)?空港$/, '')); if (!k) return null;
    const L = [...A.c.map(c => M[c[0]]), ...A.a.map(a => M[a[0]])], w = a => a.k.split(' ').map(kana);
    const h = L.find(a => kana(a.n) === k || w(a).includes(k)) || L.find(a => kana(a.n).includes(k) || kana(a.s).includes(k)); return h ? h.c : null;
  }
  const legTx = l => ({ from: apFull(l.s[0].f), to: apFull(legT(l)), depart: depOf(l).replace('T', ' '), arrive: arrOf(l).replace('T', ' '), minutes: legMin(l), stops: l.s.length - 1, flights: l.s.map(s => alName(s.c, s.cn) + ' ' + (s.c || '') + (s.n || '')).join('、') });
  const state = () => flights.map(f => ({ flight_key: String(f.id), route: title(f), outbound: legTx(f.out), ...(f.in ? { inbound: legTx(f.in) } : {}), price_total_yen: costOf(f), people: f.ppl, linked_to_route: f.in ? { outbound: linked(f, 'out'), inbound: linked(f, 'in') } : { outbound: linked(f, 'out') } }));
  const ai = {
    place: c => M[c] ? { place_id: 'air_' + c, name: apFull(c), lat: M[c].lat, lng: M[c].lng } : null, state,
    async search(o) {
      await airLoad(); const from = airCode(o.from), to = airCode(o.to), D8 = /^\d{4}-\d\d-\d\d$/;
      if (!from || !to) return { error: '空港が見つかりません：' + (from ? o.to : o.from) + '（3文字の番号か、日本語の空港・都市の名前にしてください）' };
      if (from === to) return { error: '出発と到着が同じ空港です' };
      const ok = d => D8.test(d || '') && iso(D(d)) === d && d >= today() && d <= maxDay(); if (!ok(o.date)) return { error: 'date は、今日から' + maxDay() + 'までの日付（YYYY-MM-DD）にしてください' };
      if (o.return_date && (!ok(o.return_date) || o.return_date < o.date || diffD(o.date, o.return_date) > 60)) return { error: 'return_date は、date 以降で60日以内にしてください' };
      const n = (v, d, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) && v != null ? Math.round(+v) : d)), ad = n(o.adults, 1, 1, 9), ch = n(o.children, 0, 0, 9 - ad), q = { from, to, date: o.date, ...(o.return_date ? { ret: o.return_date } : {}), adults: ad, children: ch, direct: !!o.direct_only };
      let j; try { j = await api('search', q); } catch (e) { return { error: ERR[e.code] || ERR.upstream_busy, ...(/limit|total|quota|configured|auth/.test(e.code || '') ? { retry: false } : {}) }; }
      let all = uniq(j.items).sort(CMP.p); const T = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : null, fit = (l, a, b) => !l || ((!T(a) || hm(depOf(l)) >= a) && (!T(b) || arrOf(l) <= depOf(l).slice(0, 11) + b));
      const meet = a => a.filter(i => fit(i.out, o.depart_after, o.arrive_before) && fit(i.in, o.return_depart_after, o.return_arrive_before));
      let L = meet(all), note = '';
      // 都市でまとめてさがすと安い組み合わせだけが返るので、時刻に合う便が無ければ、主な空港で1回だけさがし直す
      if (!L.length && (M[from].m || M[to].m)) { const far = intl(from) || intl(to), mn = c => !M[c].m ? c : M[c].m.find(x => (far ? ['NRT', 'KIX', 'ICN'] : ['HND', 'ITM', 'CTS']).includes(x)) || M[c].m[0]; try { const k = await api('search', Object.assign({}, q, { from: mn(from), to: mn(to) })), b = uniq(k.items); all = uniq([...all, ...b]).sort(CMP.p); L = meet(all); } catch (e) {} }
      if (!all.length) return { from: apName(from), to: apName(to), results: [], note: 'この日の便は見つかりませんでした' };
      if (!L.length) { L = all; note = '時刻の条件に合う便が無いため、条件を外した結果です'; }
      const there = i => i.in ? Math.round((new Date(depOf(i.in)) - new Date(arrOf(i.out))) / 6e4) : 0;   // 着いた先で過ごせる時間（分）
      const pick = [...L.slice(0, 5), ...(q.ret ? [...L].filter(i => i.p <= L[0].p * 1.6).sort((a, b) => there(b) - there(a)).slice(0, 2) : [...L].sort(CMP.a).slice(0, 2)), ...[...L].sort(CMP.m).slice(0, 2)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 8);
      const res = pick.map(i => { const id = 'F' + (AIR.size + 1); AIR.set(id, { i, n: ad + ch, q, all, at: j.at }); return { id, i }; });
      return { from: apName(from), to: apName(to), adults: ad, children: ch, found: all.length, ...(note ? { note } : {}), price_note: '運賃は' + (ad + ch) + '人分の合計の目安（検索した時点）', results: res.map(({ id, i }) => ({ flight_id: id, price_total_yen: i.p, outbound: legTx(i.out), ...(i.in ? { inbound: legTx(i.in), time_at_destination_minutes: there(i) } : {}) })), _ui: { from: short(from), to: short(to), q, items: res.map(({ id, i }) => ({ id, p: i.p, al: airs(i), out: [hm(depOf(i.out)), hm(arrOf(i.out)), i.out.s.length - 1], in: i.in ? [hm(depOf(i.in)), hm(arrOf(i.in)), i.in.s.length - 1] : null, no: i.out.s.map(s => (s.c || '') + (s.n || '')).join('・') })) } };
    },
    has: id => AIR.has(id),
    // 便を入れてルートにつなぐ。AI相談で前に入れた同じ区間の便は、入れ替える。戻り値の undo を undo() に渡すと、入れる前に戻る
    async add(id) {
      const x = AIR.get(id); if (!x) return { error: 'flight_id が分かりません（search_flights の結果のものを使ってください）' }; await airLoad();
      const a = x.i.out.s[0].f, z = legT(x.i.out), near = (p, q) => km(M[p], M[q]) < 100, old = flights.filter(f => f.w && near(f.out.s[0].f, a) && near(legT(f.out), z) && f.k !== x.i.k).map(f => take(f.id));
      const r = put(x.i, x.n), f = r.f; f.w = 1; f.on = true; delete f.sk; saveF();
      if (!points.length) points.push(apt(a), apt(z)); else if (points.length === 1) { const c = points[0]; if (km(M[a], c) <= km(M[z], c)) { if (!nr(a, c)) points.push(apt(a)); } else if (!nr(z, c)) points.unshift(apt(z)); }
      if (!linked(f)) { depTimeManual = false; if (timeMode === 'arrive') { timeMode = 'depart'; if (typeof updateTimeModeUI === 'function') updateTimeModeUI(); } }   // 出発の時刻は、便に間に合うように決め直す
      renderPoints(); if (points.length > 1) computeRoute(); persistState(); draw(false);
      return { title: title(f), date: jd(depOf(f.out).slice(0, 10), true), key: String(f.id), dup: r.dup, old: old.length, linked: linked(f), undo: { id: r.dup ? null : f.id, old } };
    },
    remove(key) { const f = flights.find(y => String(y.id) === String(key)); if (!f) return null; const t = title(f), o = take(f.id); renderPoints(); if (points.length > 1) computeRoute(); return { title: t, undo: { id: null, old: [o] } }; },
    // 行程を空にするとき：AI相談で入れた便も外す
    dropAll() { const old = flights.filter(f => f.w).map(f => take(f.id)); return { titles: old.map(o => title(o.f)), undo: { id: null, old } }; },
    undo(u) { if (!u) return; if (u.id) take(u.id); (u.old || []).forEach(o => { if (flights.some(f => f.id === o.f.id)) return; flights.push(o.f); if (o.cost) savedRoutes.push(o.cost); paint(o.f); }); saveF(); renderSettlePanel(); renderLayerPanel(); persistState(); },
    // 「すべての便」：航空券のタブに、同じ条件の結果を出す
    show(id) { const x = AIR.get(id); if (!x) return; const q = x.q; Object.assign(S, { from: q.from, to: q.to, date: q.date, trip: q.ret ? 'rt' : 'ow', ad: q.adults, ch: q.children, direct: q.direct }, q.ret ? { stay: diffD(q.date, q.ret) } : {}); save(); resetF(); if (activeTab !== 'flight') selectTab('flight'); R = { key: JSON.stringify(query()), q, items: x.all, at: x.at ? new Date(x.at) : new Date(), got: Date.now() }; sort = 'p'; first(); nShow = 60; go('list'); draw(true); },
  };
  function take(id) {   // 便と費用を外して、戻せる形で返す
    const n = flights.findIndex(f => f.id === id); if (n < 0) return null; const f = flights[n]; if (lines.has(id)) wipe(lines.get(id)); lines.delete(id); flights.splice(n, 1); saveF();
    const c = savedRoutes.findIndex(r => r.manual && r.id === f.cost), cost = c >= 0 ? savedRoutes.splice(c, 1)[0] : null; points.forEach(p => { if (p.fly && p.fly.id === id) delete p.fly; }); tidy(points); renderSettlePanel(); renderLayerPanel(); persistState(); return { f, cost };
  }
  function cut(id) { closeInfo(); let i; while ((i = points.findIndex((p, j) => p.fly && p.fly.id === id && j < points.length - 1)) >= 0) unlink(points, i, false); renderPoints(); routeEdit(); say('行程から外しました'); }
  let lySig = ''; const all2 = f => linked(f, 'out') && (!f.in || linked(f, 'in'));   // 往復は、両方が入っているか
  function layerHtml() { return flights.map(f => `<div class="ly-item"><span class="ly-sw fl-lsw${f.on !== false ? ' on' : ''}" data-id="${f.id}" style="border:1px solid ${COL};"></span><span class="ly-name fl-lgo" data-id="${f.id}" style="cursor:pointer;">航空便 ${esc(title(f))}<br><small style="color:var(--muted);font-weight:500;">${jd(depOf(f.out).slice(0, 10), true)} ${hm(depOf(f.out))}発・${esc(alName(f.out.s[0].c, f.out.s[0].cn))}・${yen(f.p)}</small><span class="fl-la">${linked(f) ? `<em>${sv(IC.ok)}${all2(f) ? 'ルートに入っています' : linked(f, 'out') ? '行きだけ入っています' : '帰りだけ入っています'}</em>` : ''}${all2(f) ? '' : `<button type="button" class="ly-btn ly-reedit fl-lin" data-id="${f.id}">${sv(IC.plus)}ルートに追加</button>`}<button type="button" class="ly-btn fl-led" data-id="${f.id}">${sv(IC.swap)}便を選び直す</button></span></span><button class="ly-del fl-ldel" data-id="${f.id}" title="この便を削除">${sv(IC.del)}</button></div>`).join(''); }
  function layerBind(list) {
    const on2 = (c, fn) => list.querySelectorAll(c).forEach(b => b.onclick = e => { e.stopPropagation(); const f = flights.find(x => x.id === +b.dataset.id); if (f) fn(f); });
    on2('.fl-lin', f => rejoin(f.id)); on2('.fl-led', f => edit(f.id));
    on2('.fl-lsw', f => { f.on = f.on === false; saveF(); paint(f); renderLayerPanel(); }); on2('.fl-ldel', f => { if (ed === f.id) ed = null; remove(f.id); if (on) render(); });
    on2('.fl-lgo', f => airLoad().then(() => { if (f.on === false) { f.on = true; saveF(); paint(f); renderLayerPanel(); } const b = new google.maps.LatLngBounds(); pairs(f).flat().forEach(c => M[c] && b.extend(M[c])); map.fitBounds(b, 90); }).catch(() => {}));
  }
  /* 行程表：ルートの地点が空港なら、その地点の前後に便を入れる。返すのは {before:{地点の番号:HTML}, after:{…}, cost}
     空港に着く便は、ルートの出発地（空港から走り始める）の前に。空港を発つ便は、空港に着いた地点の後ろに。自宅→空港→自宅のような途中の空港では、行き・帰りを続けて出す */
  const segHtml = (n, d, fn, a, tn) => `<div class="seg seg-fl"><span class="seg-ar">↓</span><span class="seg-info"><b>飛行機</b> ・ ${esc(n)}<br>${jd(d.slice(0, 10), true)} ${esc(fn)} ${hm(d)}発 → ${esc(tn)} ${hm(a)}着${a.slice(0, 10) !== d.slice(0, 10) ? '（' + jd(a.slice(0, 10), true) + '）' : ''}</span><span class="seg-note" contenteditable="true"></span></div>`;
  const schedLeg = x => segHtml(x.n, x.d, x.fn, x.a, x.tn);   // ルートにつないだ便
  function sched(pts) {
    const o = { before: {}, after: {}, cost: 0 }, end = pts.length - 1, near = c => pts.map((p, i) => i).filter(i => nr(c, pts[i]));
    const put = (k, i, l) => { const a = l.s[0], z = last(l.s); o[k][i] = (o[k][i] || '') + segHtml(alName(a.c, a.cn) + ' ' + l.s.map(s => (s.c || '') + (s.n || '')).join('→'), a.d, short(a.f), z.a, short(z.t)); };
    [...flights].sort((a, b) => depOf(a.out) < depOf(b.out) ? -1 : 1).forEach(f => {
      let hit = linked(f), weak = null, dep = -1; if (!hit && f.sk && f.sk.out != null) return;   // つないだ便は、行程の中に出る。手で外した便は出さない
      [f.out, f.in].forEach((l, li) => { if (!l || linked(f, li ? 'in' : 'out') || hit && f.sk && f.sk[li ? 'in' : 'out'] != null) return; const D1 = near(l.s[0].f), A1 = near(last(l.s).t), i = D1.length ? last(D1) : -1, j = A1.length ? A1[0] : -1;
        if (i > 0) { put('after', i, l); hit = true; dep = i; } else if (j >= 0 && j < end) { put(j === dep ? 'after' : 'before', j, l); hit = true; } else if (!weak && (i === 0 || j === end) && end >= 0) weak = [i === 0 ? 'before' : 'after', i === 0 ? 0 : end, l]; });
      if (!hit && weak) { put(...weak); hit = true; } if (hit) o.cost += costOf(f); });
    return o;
  }

  /* ---------- 見た目 ---------- */
  const css = document.createElement('style');
  css.textContent = `
:root{--c-flight:${COL};--fl-bg:#fff;--fl-lift:#fff;--fl-g:#dff5e7;--fl-gk:#146c34;--fl-y:#fff3d6;--fl-yk:#7d5600;--fl-r:#fde4db;--fl-rk:#a93b16;} html[data-theme="dark"]{--c-flight:#7c5ce0;--fl-bg:#1c1c1e;--fl-lift:#48484a;--fl-g:#173b25;--fl-gk:#7fe0a0;--fl-y:#40340f;--fl-yk:#f5cf6b;--fl-r:#472117;--fl-rk:#ffab8f;}
.fl{display:none;position:fixed;z-index:1060;left:12px;top:calc(108px + var(--qk,0px) + env(safe-area-inset-top));width:424px;bottom:30px;border-radius:20px;padding:14px 14px 0;background:var(--fl-bg);color:var(--fg);box-shadow:var(--elev);font-size:13px;overflow:hidden;box-sizing:border-box;flex-direction:column;} .fl.open{display:flex;} .fl *{box-sizing:border-box;}
.fl button{font:inherit;color:inherit;background:none;border:none;padding:0;margin:0;cursor:pointer;text-align:inherit;-webkit-tap-highlight-color:transparent;} .fl button:disabled{cursor:default;opacity:.38;} .fl :is(button,a,input):focus-visible{outline:2px solid var(--accent);outline-offset:1px;}
.fl b{font-weight:700;} .fl small{color:var(--muted);font-size:11px;} .fl .svgi{width:16px;height:16px;} .fl .gt{color:var(--tert);} .fl sup{font-size:10px;font-weight:600;color:var(--muted);margin-left:2px;vertical-align:4px;line-height:0;}
.fl-grip{display:none;}
.fl-od{display:flex;align-items:center;gap:8px;padding:0 12px;border-radius:14px;background:var(--fill);flex:none;} .fl-od>button:not(.fl-sw),.fl-od>div{flex:1;min-width:0;padding:9px 0;} .fl-od b{display:block;font-size:17px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .fl-od b.nil{color:var(--accent);} .fl-od small{display:block;} .fl-od .r{text-align:right;}
.fl .fl-sw{flex:none;width:34px;height:34px;border-radius:50%;background:var(--fl-lift);display:grid;place-items:center;color:var(--accent);box-shadow:0 1px 3px rgba(0,0,0,.14);}
.fl-seg+.fl-od{margin-top:8px;} .fl-od.st{margin-top:6px;} .fl-od.st b{font-variant-numeric:tabular-nums;overflow:visible;} .fl-od .m{flex:none!important;text-align:center;line-height:1.4;} .fl-od .m i{display:block;width:72px;height:1.500px;margin:3px auto;background:var(--tert);opacity:.6;}
.fl-cd{display:flex;gap:7px;margin-top:8px;flex:none;} .fl-cd button{flex:1 1 auto;display:flex;align-items:center;gap:6px;min-height:36px;padding:0 10px;border-radius:12px;background:var(--fill);font-weight:600;font-size:12.500px;white-space:nowrap;} .fl-cd .s{flex:.5 1 auto;} .fl-cd .c{justify-content:center;} .fl-cd .svgi{color:var(--muted);} .fl-cd .on{background:var(--accent-weak);color:var(--accent);} .fl-cd .on .svgi{color:inherit;} .fl-cd em{font-style:normal;font-size:10.500px;color:var(--muted);} .fl-cd.two{gap:5px;} .fl-cd.two button{padding:0 8px;gap:4px;}
.fl-seg{display:flex;gap:3px;padding:3px;margin-top:10px;border-radius:12px;background:var(--fill);flex:none;} .fl-seg button{flex:1;padding:6px 0 5px;border-radius:9.500px;text-align:center;font-weight:600;line-height:1.3;font-size:12.500px;color:var(--muted);} .fl-seg em{display:block;font-style:normal;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;} .fl-seg .on{background:var(--fl-lift);color:var(--fg);box-shadow:0 1px 4px rgba(0,0,0,.14);} .fl-seg .on em{color:var(--accent);}
.fl-ch{display:flex;gap:6px;margin:9px 0 4px;flex:none;overflow-x:auto;scrollbar-width:none;} .fl-ch::-webkit-scrollbar{display:none;} .fl-ch.wrap{flex-wrap:wrap;margin:2px 0 0;} .fl-ch button{flex:none;min-height:30px;padding:0 12px;border-radius:99px;border:1px solid var(--line);font-size:12px;font-weight:600;white-space:nowrap;} #flFilt{gap:5px;} #flFilt button{padding:0 9px;} @media(min-width:601px){#flFilt{flex-wrap:wrap;}} .fl-ch .on{background:var(--accent-weak);border-color:transparent;color:var(--accent);} .fl-ch .op{border-color:var(--accent);}
.fl-pop{flex:none;margin:6px 0 4px;padding:10px 12px;border-radius:14px;background:var(--fill);display:flex;flex-direction:column;gap:8px;} .fl-pl1{display:flex;align-items:center;gap:5px;flex-wrap:wrap;} .fl-pl1 small{flex:0 0 100%;} .fl-pl1 button{flex:1;min-height:32px;border-radius:10px;background:var(--fl-lift);font-size:12px;font-weight:600;text-align:center;white-space:nowrap;} .fl-pop .on{box-shadow:inset 0 0 0 2px var(--accent);color:var(--accent);}
.fl-pop.al{max-height:190px;overflow-y:auto;gap:4px;} .fl-pop.al button{display:flex;align-items:center;gap:9px;min-height:36px;padding:0 9px;border-radius:10px;background:var(--fl-lift);font-weight:600;flex:none;} .fl-pop.al span:not(.fl-lg){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .fl-pop.al .fl-lg{width:24px;height:24px;border-radius:7px;font-size:10px;}
.fl-pop.rg{display:grid;grid-template-columns:1fr 1fr;gap:4px;} .fl-pop.rg b,.fl-pop.rg input{grid-column:1/-1;} .fl-pop.rg b{text-align:center;font-size:15px;} .fl-pop.rg input{width:100%;margin:4px 0;accent-color:var(--accent);height:26px;} .fl-pop.rg small:last-child{text-align:right;}
.fl-st{display:flex;align-items:center;gap:6px;} .fl-st span{flex:1;font-weight:600;font-size:13.500px;} .fl-st span small{margin-left:7px;font-weight:500;} .fl-st button{width:36px;height:36px;border-radius:50%;background:var(--fl-lift);text-align:center;font-size:18px;font-weight:600;color:var(--accent);box-shadow:0 1px 3px rgba(0,0,0,.12);} .fl-st b{width:30px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;}
.fl-ls{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;margin:0 -14px;padding:4px 14px 10px;} .fl-ls.in{margin-top:8px;}
.fl-lg{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:9px;color:#fff;font-size:11.500px;font-weight:700;letter-spacing:.02em;}
.fl .fl-rw{width:100%;display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:11px;align-items:center;padding:10px 0;border-bottom:.5px solid var(--line);} .fl .fl-rw.on{width:calc(100% + 16px);margin:0 -8px;padding:10px 8px;border-radius:13px;background:var(--accent-weak);border-color:transparent;} @media (hover:hover){.fl .fl-rw:not(.on):hover{width:calc(100% + 16px);margin:0 -8px;padding:10px 8px;border-radius:13px;background:var(--fill);border-color:transparent;}}
.fl-tm{display:flex;align-items:center;gap:7px;} .fl-tm em{font-style:normal;font-size:10.500px;font-weight:600;color:var(--muted);} .fl-tm b{font-size:16.500px;font-variant-numeric:tabular-nums;} .fl-tm i{flex:1;max-width:76px;height:1.500px;background:var(--fill-2);position:relative;} .fl-tm i::after{content:"";position:absolute;right:0;top:-2.500px;width:6px;height:6px;border-radius:50%;background:var(--tert);} .fl-tm i.s::before{content:"";position:absolute;left:44%;top:-2.500px;width:6px;height:6px;border-radius:50%;border:1.500px solid var(--tert);background:var(--fl-bg);} .fl-tm sup{margin-left:-4px;}
.fl-rw small{display:block;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .fl-pr{text-align:right;} .fl-pr b{font-size:17px;font-variant-numeric:tabular-nums;white-space:nowrap;} .fl-pr small{display:block;} .fl-tag{display:inline-block;padding:1px 7px;border-radius:99px;background:var(--fl-g);color:var(--fl-gk);font-size:10.500px;font-weight:700;}
.fl-ft{flex:none;margin:0 -14px;padding:9px 14px 11px;border-top:.5px solid var(--line);display:flex;gap:8px;align-items:center;} .fl-ft small{flex:1;line-height:1.45;font-size:10.500px;}
.fl .fl-bt{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:38px;padding:0 15px;border-radius:12px;background:var(--btn-c,var(--accent-btn));color:#fff;font-weight:700;font-size:13.500px;white-space:nowrap;} .fl .fl-bt.g{background:var(--accent-weak);color:var(--accent);} .fl .fl-bt.x{background:var(--fill);color:var(--fg);} .fl .fl-bt.w{width:100%;} .fl .fl-bt.go{height:40px;font-size:14.500px;margin:8px 0 14px;}
.fl-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 2px 6px;flex:none;} .fl-h b{font-size:14px;} .fl-h.top{margin-top:0;justify-content:flex-start;} .fl-h.top b{font-size:17px;} .fl .fl-clr{position:relative;margin-left:auto;padding:4px 2px;color:var(--accent);font-size:13.5px;font-weight:600;line-height:1.2;} .fl-clr::after{content:"";position:absolute;inset:-9px -10px;} .fl-tb{display:flex;align-items:center;margin:0 2px 7px;flex:none;} .fl-tb b{font-size:14px;} .fl-h.cal{justify-content:flex-start;gap:2px;margin:8px 0 6px;} .fl-h.cal button{width:32px;height:32px;display:grid;place-items:center;border-radius:50%;color:var(--accent);} .fl-h.cal b{min-width:88px;text-align:center;} .fl-h.cal small{flex:1;text-align:right;line-height:1.35;}
.fl-wk{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;flex:none;} .fl-wk span{text-align:center;font-size:11px;color:var(--muted);padding-bottom:2px;} .fl-wk .su{color:#d6281f;} .fl-wk .sa{color:#1971c2;} html[data-theme="dark"] .fl-wk .su{color:#ff8a82;} html[data-theme="dark"] .fl-wk .sa{color:#74b9f5;}
.fl .fl-d{height:44px;border-radius:10px;background:var(--fill);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-width:0;} .fl-d b{font-size:13px;font-weight:600;line-height:1.1;} .fl-d em{font-style:normal;font-size:10.500px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums;letter-spacing:-.01em;} .fl .fl-d.g{background:var(--fl-g);} .fl-d.g em{color:var(--fl-gk);} .fl .fl-d.y{background:var(--fl-y);} .fl-d.y em{color:var(--fl-yk);} .fl .fl-d.r{background:var(--fl-r);} .fl-d.r em{color:var(--fl-rk);} .fl .fl-d.on{box-shadow:inset 0 0 0 2.500px var(--accent);} .fl .fl-d.in{background:var(--accent-weak);} .fl .fl-d:disabled{background:none;}
.fl-wk.near{margin-top:9px;} .near .fl-d{height:40px;} .near .fl-d b{font-size:12.500px;} .near .fl-d i{font-style:normal;font-size:10.500px;font-weight:500;color:var(--muted);margin-left:2px;}
.fl-lgd{display:flex;gap:12px;align-items:center;margin-top:8px;font-size:11px;color:var(--muted);} .fl-lgd span::before{content:"";display:inline-block;width:12px;height:9px;border-radius:3px;margin-right:4px;background:var(--fl-g);box-shadow:inset 0 0 0 1px var(--fl-gk);} .fl-lgd .y::before{background:var(--fl-y);box-shadow:inset 0 0 0 1px var(--fl-yk);} .fl-lgd .r::before{background:var(--fl-r);box-shadow:inset 0 0 0 1px var(--fl-rk);} .fl-lgd small{margin-left:auto;}
.fl-mini,.fl-dd,.fl-tr{margin:8px 2px 0;font-size:11.500px;line-height:1.5;color:var(--muted);} .fl-dd{font-size:13px;font-weight:600;color:var(--fg);margin-top:4px;} .fl-tr{text-align:center;margin:6px 0 0;}
.fl-no{padding:26px 14px;text-align:center;line-height:1.7;color:var(--muted);font-size:13px;} .fl-no .fl-bt{margin:12px auto 0;display:flex!important;}
.fl-wait{display:flex;flex-direction:column;align-items:center;gap:3px;padding:14px 0 10px;font-weight:600;} .fl-pl{color:var(--c-flight);animation:flp 1.600s ease-in-out infinite;} .fl .fl-pl .svgi{width:26px;height:26px;transform:rotate(90deg);} @keyframes flp{0%,100%{transform:translateX(-16px);}50%{transform:translateX(16px);}}
.fl-sk{display:grid;grid-template-columns:30px 1fr 70px;gap:11px;padding:12px 0;} .fl-sk i{height:30px;border-radius:9px;background:var(--fill);animation:fls 1.300s ease-in-out infinite;} .fl-sk.lk{grid-template-columns:1fr 80px;} @keyframes fls{50%{opacity:.45;}} @media (prefers-reduced-motion:reduce){.fl-pl,.fl-sk i{animation:none;}}
.fl .fl-more{display:block;width:100%;min-height:42px;text-align:center;color:var(--accent);font-weight:600;}
.fl-dh{display:flex;gap:10px;align-items:center;flex:none;min-height:38px;padding-bottom:8px;} .fl-dh>div:not(.fl-pr){flex:1;min-width:0;} .fl-dh>div>b{font-size:16px;line-height:1.3;} .fl-dh>b{flex:1;font-size:16px;} .fl-dh small{display:block;} .fl-ed{flex:none;display:flex;align-items:center;gap:8px;margin:0 0 9px;padding:7px 11px;border-radius:11px;background:var(--accent-weak);font-size:12.5px;line-height:1.4;} .fl-ed span{flex:1;min-width:0;} .fl .fl-ed button{flex:none;padding:4px 2px;color:var(--accent);font-weight:600;} .fl-tag.now{background:rgba(255,146,43,.2);color:#c2410c;} html[data-theme="dark"] .fl-tag.now{color:#ffa94d;}
.fl-la{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;} .fl-la em{display:inline-flex;align-items:center;gap:3px;font-style:normal;font-size:11.5px;font-weight:600;color:var(--open);} .fl-la em .svgi{width:14px;height:14px;}
.fl-mk{padding:1px 4px;margin-right:1px;border-radius:4px;background:rgba(255,146,43,.62);color:inherit;} .fl-dh .fl-pr b{font-size:19px;} .fl .fl-bk{flex:none;width:32px;height:36px;margin-left:-6px;display:grid;place-items:center;color:var(--accent);} .fl .fl-bk .svgi{width:22px;height:22px;}
.fl-bk2{display:flex;align-items:center;gap:8px;min-height:52px;padding:8px 2px;border-bottom:.5px solid var(--line);color:var(--fg);text-decoration:none;} .fl-bk2 span{flex:1;min-width:0;} .fl-bk2 span b{display:block;font-size:14px;font-weight:600;} .fl-bk2 span small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .fl-bk2>b{font-size:15px;font-variant-numeric:tabular-nums;} .fl-bk2 .svgi{color:var(--accent);} @media (hover:hover){.fl-bk2:hover{background:var(--fill);}}
.fl-q{display:flex;align-items:center;gap:8px;height:42px;padding:0 12px;border-radius:12px;background:var(--fill);flex:none;} .fl .fl-q input,.fl .fl-q input:focus{flex:1;min-width:0;height:auto;padding:0;border:none;background:none;outline:none!important;box-shadow:none;color:var(--fg);font-size:16px;} .fl-q .svgi{color:var(--muted);} .fl-q:focus-within{box-shadow:inset 0 0 0 2px var(--accent);}
.fl h4{margin:14px 2px 2px;font-size:11.500px;font-weight:600;color:var(--muted);} .fl .fl-ap{width:100%;display:flex;align-items:center;gap:10px;min-height:46px;padding:5px 2px;border-bottom:.5px solid var(--line);} .fl-ap span{flex:1;min-width:0;} .fl-ap b{display:block;font-size:14.500px;font-weight:600;} .fl-ap small{display:block;} .fl-ap em{font-style:normal;font-size:12px;font-weight:600;color:var(--muted);letter-spacing:.04em;} @media (hover:hover){.fl .fl-ap:hover{background:var(--fill);}}
.fl-tp{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:6px;} .fl-tp button{min-height:40px;border-radius:11px;background:var(--fill);text-align:center;font-weight:600;font-size:13px;line-height:1.2;} .fl-tp small{display:block;font-size:9.500px;} .fl .fl-mp{flex:none;display:flex;align-items:center;gap:4px;height:32px;padding:0 11px;border-radius:99px;background:var(--accent-weak);color:var(--accent);font-weight:600;font-size:12px;}
.fl .fl-tip{width:100%;display:flex;gap:8px;align-items:center;padding:10px 12px;margin-top:12px;border-radius:12px;background:var(--fill);font-size:12px;line-height:1.5;} .fl-tip span{flex:1;} .fl .fl-tip .svgi:first-child{color:var(--c-flight);width:20px;height:20px;}
.fl-sv{display:flex;align-items:center;gap:11px;padding:8px 0;border-bottom:.5px solid var(--line);} .fl-sv span:not(.fl-lg){flex:1;min-width:0;} .fl-sv b{display:block;font-size:14px;} .fl-sv small{display:block;} .fl-sv button{width:36px;height:36px;display:grid;place-items:center;color:var(--muted);}
.fl-ck{list-style:none;margin:12px 0 4px;padding:0;} .fl-ck li{display:flex;gap:9px;padding:6px 0;font-weight:600;line-height:1.45;} .fl-ck small{display:block;font-weight:500;} .fl .fl-ck .no .svgi{color:#e8590c;} .fl .fl-ck .svgi{color:var(--open);width:18px;height:18px;margin-top:1px;stroke-width:2.600;}
.fl .fl-nx{width:100%;display:flex;align-items:center;gap:10px;min-height:52px;padding:7px 12px;margin-top:7px;border-radius:13px;background:var(--fill);font-weight:600;line-height:1.4;} .fl-nx span{flex:1;} .fl-nx small{display:block;font-weight:500;} .fl .fl-nx .svgi:first-child{color:var(--route);width:20px;height:20px;}
@media (min-width:601px) and (min-height:521px){.fl:is(.v-input,.v-added,.v-detail){bottom:auto;max-height:calc(100dvh - 138px - var(--qk,0px));} .fl:is(.v-input,.v-added,.v-detail)>.fl-ls{flex:0 1 auto;}}
.fl-pm{display:flex;gap:7px;align-items:flex-start;margin-top:5px;} .fl-pm .svgi{flex:none;width:16px;height:16px;color:var(--c-flight);margin-top:1px;} .fl-pm b{color:var(--fg);}
.fl-pin{flex-wrap:nowrap!important;} .links.fl-pin button{flex:1 1 0;padding-left:6px;padding-right:6px;white-space:nowrap;}
body:has(.fl.open) :is(#mapLegend,#bufClear,#isoClearFab){visibility:hidden;}
@media (max-width:600px),(orientation:landscape) and (max-height:520px) and (pointer:coarse){.fl.open:not(.v-pick){overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;} .fl:not(.v-pick)>.fl-ls{flex:1 0 auto;overflow:visible;} .fl:not(.v-pick)>.fl-ft{position:sticky;bottom:0;z-index:2;background:var(--fl-bg);} .fl.v-input>.go{position:sticky;bottom:12px;z-index:2;width:100%;margin:8px 0 12px;box-shadow:0 13px 0 var(--fl-bg),0 -5px 0 var(--fl-bg);}}
@media (orientation:landscape) and (max-height:520px) and (pointer:coarse){.fl-ft small{font-size:9.500px;white-space:nowrap;} .fl-ft .fl-bt{padding:0 11px;} .fl{left:calc(8px + env(safe-area-inset-left));top:calc(82px + var(--qk,0px));width:min(380px,50vw);bottom:calc(8px + env(safe-area-inset-bottom));border-radius:14px;padding:10px 12px 0;}}
@media (max-width:600px){
.fl{left:0;right:0;top:auto;width:auto;bottom:var(--bbh,0px);height:min(427px,56dvh);border-radius:22px 22px 0 0;padding:0 14px;} .fl.v-list{height:min(452px,58dvh);} .fl.v-list.nr{height:min(500px,64dvh);} .fl.v-cal,.fl.v-list.pp{height:min(548px,69dvh);} .fl.v-added,.fl.v-detail{height:min(470px,62dvh);} .fl.mini{height:auto;} .fl.mini>:not(.fl-grip):not(.fl-od):not(.fl-dh){display:none;} .fl.mini .fl-od,.fl.mini .fl-dh{margin-bottom:12px;}
.fl.v-pick{z-index:1300;top:calc(env(safe-area-inset-top) + 8px);height:auto;padding-top:12px;}
.fl .fl-grip{display:block;flex:none;width:100%;height:21px;} .fl .fl-tb{position:absolute;top:1px;right:16px;margin:0;z-index:1;} .fl-tb b{display:none;} .fl.mini .fl-tb{display:none;} .fl-grip i{display:block;width:38px;height:4.500px;border-radius:9px;background:var(--fill-2);margin:0 auto 1px;}
.fl .pcb{display:none;} .fl.v-cal .fl-d{height:42px;} .fl-tp{grid-template-columns:repeat(3,1fr);}
body:has(.fl.open) #spMark{display:none;}
}
@media (max-width:374px){.fl-ch{gap:5px;} .fl-ch button{padding:0 9px;}} @media (max-width:340px){.fl-cd.two .svgi{display:none;} .fl-cd.two button{padding:0 6px;}}`;
  document.head.appendChild(css);

  /* ---------- 開く・閉じる・外からの呼び出し ---------- */
  function open() {
    if (!panel) { panel = document.createElement('div'); panel.id = 'flightPanel'; panel.setAttribute('aria-label', '航空券'); document.body.appendChild(panel); panel.addEventListener('click', onClick); panel.addEventListener('input', onInput); panel.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'flQ') { const b = panel.querySelector('#flAir [data-a=air]'); if (b && e.target.value.trim() && !e.isComposing) b.click(); } else if (e.key === 'Escape' && view !== 'list' && view !== 'input') { e.stopPropagation(); if (view === 'cal') go(prev); else ACT.back(); } }); }
    on = true; mini = false; pop = ''; fitK = ''; if (view === 'pick' || view === 'added') view = R ? 'list' : 'input'; if (S.date < today()) { S.date = firstDate(); R = null; view = 'input'; }
    closeInfo(); render(); airLoad().then(() => { if (view !== 'pick') render(); draw(true); }).catch(() => {}); }
  function close() { if (!on) return; on = false; zero(); panel.className = 'fl'; draw(false); }   // 閉じたら検索は初期画面に戻す
  // 空港のピンの吹き出しから
  function fromPin(k, c) { airLoad().then(() => { if (!M[c]) { say('この空港は検索に対応していません'); return; } closeInfo(); setAir(k, c); if (activeTab !== 'flight') { view = 'input'; selectTab('flight'); } else { if (view !== 'input') view = 'input'; mini = false; render(); } draw(true); }).catch(() => say('空港の一覧を読み込めませんでした')); }
  const popup = c => c && !/^(AGJ|FKJ|KJP|IEJ|HTR)$/.test(c) ? `<div class="links fl-pin"><button type="button" onclick="flightSearch.fromPin('from','${c}')">ここから飛行機</button><button type="button" onclick="flightSearch.fromPin('to','${c}')">ここへ飛行機</button></div>` : '';

  TAB_META.flight = { label: '航空券', emoji: '', cv: '--c-flight' }; TAB_ICONS.flight = PLANE; if (!TAB_ORDER.includes('flight')) { const i = TAB_ORDER.indexOf('edit'); if (i >= 0) TAB_ORDER.splice(i, 0, 'flight'); else TAB_ORDER.push('flight'); }   // 「マップの編集」の前（ルート・費用のすぐ右）
  window.flightSearch = {
    open, close, fromPin, popup, limits: async () => { const r = await fetch(API + 'limits', { credentials: 'omit', referrerPolicy: 'strict-origin' }); if (!r.ok) throw new Error('limits'); return r.json(); },   // 上限と今日の回数（設定画面）
    layerHtml, layerBind, sched, schedLeg, link: P => link(P), unlink, edit, rejoin, cut, fare, count: () => flights.length, exportList: () => flights.filter(f => f.on !== false && lines.has(f.id)).map(f => ({ name: '航空便 ' + title(f), objs: lines.get(f.id) })).concat(shapes.length ? [{ name: 'さがしている便', objs: shapes }] : []), serialize: () => JSON.parse(JSON.stringify(flights)),
    load(a) { flights.forEach(f => lines.has(f.id) && wipe(lines.get(f.id))); lines.clear(); flights = clean(a); saveF(); flights.forEach(paint); if (on) render(); renderLayerPanel(); },
    ai, clean, restore() { flights.forEach(paint); }, tone() { shapeK = ''; if (on) draw(false); flights.forEach(paint); }, ready: airLoad,
    sync() { const k = flights.map(f => f.id + (linked(f, 'out') ? 'o' : '') + (linked(f, 'in') ? 'i' : '')).join(); if (k === lySig) return; lySig = k; if ($('layerPanel').classList.contains('open')) renderLayerPanel(); },
    clearAll() { flights.forEach(f => lines.has(f.id) && wipe(lines.get(f.id))); lines.clear(); flights = []; saveF(); if (on) render(); },
    _s: () => ({ S, R, view, sel, F, rows: rows(), ed, flights }), _add: addTrip,
  };
  buildTabs();
})();
