// 設定画面（ドライブ版）
// もとの設定の部品（入力欄・ボタン・メッセージ）はそのまま使い、並べ方と見た目だけを組み直す。本祭支援ツール・鉄道マップの設定画面は変えない。
(function () {
  'use strict';
  const $ = id => document.getElementById(id), root = $('overlay'), modal = root && root.querySelector('.modal'); if (!modal) return;
  const svg = d => '<svg class="svgi" viewBox="0 0 24 24">' + d + '</svg>';
  const IC = {
    car: '<path d="M4.5 16.5v-4l2-5.2A2 2 0 0 1 8.4 6h7.2a2 2 0 0 1 1.9 1.3l2 5.2v4z"/><path d="M4.8 12h14.4M6.5 16.5V19M17.5 16.5V19"/><path d="M7.8 14.3v.1M16.2 14.3v.1"/>',
    fest: '<path d="M5 21V4M5 4.5h12.5l-2.6 4 2.6 4H5"/>',
    rail: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 10.5h12M9 13.6v.1M15 13.6v.1M8.5 16.5 6.5 20M15.5 16.5l2 3.5"/>',
    layer: '<path d="M12 4 3.5 8.5 12 13l8.5-4.5z"/><path d="M4 12.5 12 17l8-4.5M4 16.3l8 4.4 8-4.4"/>',
    send: '<rect x="3" y="5" width="8" height="14" rx="2"/><rect x="15" y="9" width="6" height="10" rx="1.6"/><path d="M12.8 5.2h4.4M15.4 3.2l2 2-2 2"/>',
    up: '<path d="M12 15V4.5M8 8.3l4-4 4 4M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    down: '<path d="M12 4.5V15M8 11.2l4 4 4-4M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    lab: '<path d="M9.5 3.5h5M10.5 3.5v6L5.600 17.800A1.800 1.800 0 0 0 7.200 20.500h9.600a1.800 1.800 0 0 0 1.600-2.700L13.500 9.500v-6"/><path d="M8 15h8"/>',
    info: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><path d="M12 9.5v3.6M12 6.9v.1"/>',
    map: '<path d="M9 4.5 3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5z"/><path d="M9 4.5v13M15 6.5v13"/>',
    iso: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><path d="M12 12v.1"/>',
    snow: '<path d="M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>',
    ai: '<path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z"/><path d="M18.5 16.5v4M16.5 18.5h4"/>',
    bed: '<path d="M3.5 18.5v-12M3.5 15.5h17v3M20.5 15.5v-2.8a2.7 2.7 0 0 0-2.7-2.7H10v5.5"/><circle cx="6.8" cy="11.8" r="1.6"/>',
    plane: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="currentColor" stroke="none"/>',
    train: '<rect x="5.5" y="3.5" width="13" height="13.5" rx="3"/><path d="M5.5 11h13M12 3.5V11M8.5 17 6.500 20.500M15.500 17l2 3.500"/><path d="M9 14v.1M15 14v.1"/>',
    bus: '<rect x="4" y="5" width="16" height="12" rx="2.400"/><path d="M4 11.500h16M12 5v6.500M7 17v2.200M17 17v2.200"/><path d="M7.500 14.300v.1M16.500 14.300v.1"/>',
    eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    go: '<path d="M9.5 6l6 6-6 6"/>',
    app: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7M9 11.5l3 3 3-3M10.5 18.5h3"/>',
    key: '<circle cx="8" cy="15.500" r="3.700"/><path d="m10.700 12.800 8.300-8.300M15.500 8l2.700 2.700"/>',
    globe: '<circle cx="12" cy="12" r="8.700"/><path d="M3.300 12h17.400M12 3.300c2.500 2.500 3.700 5.400 3.700 8.700s-1.200 6.200-3.700 8.700c-2.500-2.500-3.700-5.400-3.700-8.700S9.500 5.800 12 3.300z"/>',
    user: '<circle cx="12" cy="8.300" r="3.600"/><path d="M4.800 20c.6-4 3.400-6 7.200-6s6.600 2 7.200 6"/>',
    copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2.200"/><path d="M15.500 8.500V6.700a2.200 2.200 0 0 0-2.200-2.200H6.700a2.200 2.200 0 0 0-2.200 2.200v6.600a2.200 2.200 0 0 0 2.200 2.200h1.800"/>',
    share: '<path d="M12 14.500V3.500M8.300 7 12 3.500 15.700 7M7 10.500H5.500V20h13v-9.500H17"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.6v3.9h3.9"/><path d="M12 8.4v4.2M12 15.6v.1"/>',
  };
  const inj = n => { const v = (window.__TABI_KEYS__ || {})[n]; return !!v && !/^__.*__$/.test(v); }, ls = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  // 外部サービス：[印, 名前, 使いみち, 入力欄, 保存ボタン, メッセージ, 保存先, 共通キー, 説明]
  const SV = [
    ['map', 'Google マップ', '地図・検索・ルート', 'gmapInput', 'gmapSave', 'gmapMsg', 'tabi_gmap_key', 'gmap', 'Maps JavaScript API・Directions API・Routes API を有効にし、HTTPリファラー制限を付けたキーを入れます。保存すると画面を読み込み直します。'],
    ['iso', 'アイソクロンマップ', '○分で行ける範囲', '', '', '', '', '*', 'そのまま使えます。Google の Isochrones API から取り寄せます。キーは中継サーバーにだけ保存しています。'],
    ['snow', '雪と気温（その先の日）', '「ルート・費用」タブの、通る所ごとの予報', '', '', '', '', '*', 'Google の Weather API（日本はウェザーニューズの予報）から取り寄せます。アイソクロンマップと同じキーを使い、キーは中継サーバーにだけ保存しています。使えないときは、気象庁の週間予報だけを出します。'],
    ['ai', 'AI旅行プランナー', '検索バーの「AI」ボタン', 'aiKeyMain', 'aiKeyMainSave', 'aiKeyMainMsg', 'tabi_ai_key', '*', 'そのまま使えます。専用のアクセスキーがあるときだけ、キーか設定用のリンクを貼り付けます。'],
    ['plane', '航空券（飛行機の運賃）', '「航空券」タブの検索', '', '', '', '', '*', 'そのまま使えます。運賃は Ignav のAPIから取り寄せます。キーは中継サーバーにだけ保存しています。'],
    ['train', '列車の検索', '「列車・バス」タブの列車', '', '', '', '', '*', '経路と運賃は NAVITIME のAPI（RapidAPI）から取り寄せます。時刻は目安です。キーは中継サーバーにだけ保存しています。'],
    ['bus', 'バスの検索', '「列車・バス」タブのバス', '', '', '', '', '*', 'そのまま使えます。公開されている時刻表のデータをまとめた、非公式の Transit API から取り寄せます。'],
    ['bed', '楽天トラベル', '宿の料金', 'rakInput', 'rakSave', 'rakMsg', 'tabi_rakuten_id', '', '楽天の applicationId を入れます。'],
  ].filter(x => !(WORLD && /^(雪と気温|列車の検索|バスの検索)/.test(x[1])));   // 世界地図では使わないものは出さない
  // アプリ側で設けている制限（行を開いたときに出す）。AIと航空券は中継サーバーに聞いて、実際に効いている値を出す
  const n1 = v => Number(v).toLocaleString('ja-JP'), usedT = v => v == null ? '' : `<small>今日 ${n1(v)}回</small>`;
  const NONE = t => async () => ({ rows: [['1人あたり', 'なし'], ['全体', 'なし']], note: t });
  const LIM = {
    'Google マップ': async () => ({ rows: Object.keys(CAP_DEF).map(k => [CAP_NAME[k], `1日 ${n1(capOf(k))}回`, usedT(capUse()[k] || 0)]), note: '端末ごとの上限です。この下の「Google の1日の上限」で変えられます。' }),
    'アイソクロンマップ': async () => { const j = await isoLimits();      return { rows: [['1人あたり', `1日 ${n1(j.perIp)}回`, usedT(j.used)], ['全体', `1日 ${n1(j.total)}回`], ['全体', `1か月 ${n1(j.month)}回`]], note: '選んだ時間1つにつき1回と数えます（車の60分、徒歩・自転車の120分を超える円は数えません）。1人あたりは、接続している回線ごとの回数です。日本時間の0時に戻ります。' }; },
    '雪と気温（その先の日）': async () => { const j = await roadWx.limits();
      return { rows: [['1人あたり', `1日 ${n1(j.perIp)}回`, usedT(j.used)], ['全体', `1日 ${n1(j.total)}回`], ['全体', `1か月 ${n1(j.month)}回`]], note: '1地点につき1回（10日分まとめて）、1時間ごとは24時間分につき1回と数えます。同じ所は6時間使い回し、その分は数えません。1人あたりは、接続している回線ごとの回数です。日本時間の0時に戻ります。' }; },
    '楽天トラベル': NONE('アプリ側では回数を制限していません。'),
    'AI旅行プランナー': async () => { const j = await aiAdvisor.limits(), l = j.limits, key = j.auth === 'key';
      return { rows: [['1人あたり', `1日 ${n1(l.perIp)}回`, key ? '' : usedT(j.used)], ['専用キーの端末', `1日 ${n1(l.perKey)}回`, key ? usedT(j.used) : ''], ['全体', `1日 ${n1(l.budgetUsd)}ドル分`]], note: 'AIとのやりとりごとに1回と数えます（1つの質問で数回使います）。1人あたりは、接続している回線ごとの回数です。日本時間の0時に戻ります。' }; },
    '航空券（飛行機の運賃）': async () => { const j = await flightSearch.limits();
      return { rows: [['1人あたり', `1日 ${n1(j.perIp)}回`, usedT(j.used)], ['全体', `1日 ${n1(j.total)}回`], ['全体', `1か月 ${n1(j.month)}回`]], note: '便の検索・日ごとの運賃・予約先の一覧で、それぞれ1回と数えます（同じ内容の開き直しは数えません）。1人あたりは、接続している回線ごとの回数です。日本時間の0時に戻ります。提供元の無料分は、はじめの1,000回だけです。' }; },
    '列車の検索': () => trLim('train', '「さがす」のたびに1回と数えます（出発・到着や条件を変えて、さがし直した分も）。'),
    'バスの検索': () => trLim('bus', '「さがす」と、前後の便を見たときに1回と数えます（同じ内容の開き直しは数えません）。'),
  };
  async function trLim(k, note) { const j = (await transitSearch.limits())[k];
    return { rows: [['1人あたり', `1日 ${n1(j.perIp)}回`, usedT(j.used)], ['全体', `1日 ${n1(j.total)}回`], ['全体', `1か月 ${n1(j.month)}回`]], note: note + '1人あたりは、接続している回線ごとの回数です。日本時間の0時に戻ります。' }; }
  // サービスの接続の状態は、利用可・未設定・エラーの3つだけ。キーを中継サーバーに置いているものは、設定を開いたときに中継サーバーへ聞いて決める（10分に1回。料金はかからない）
  const stV = {}, stB = {}; let stAt = 0, stTr = null;
  const ST_N = { ok: '利用可', none: '未設定', err: 'エラー', wait: '確認中' }, ST_W = { none: k => k ? 'キーが入っていません。上の欄に入れると使えます。' : 'キーが、まだ中継サーバーに登録されていません。登録すると使えます。', err: () => '返事がありませんでした。通信を確かめて、時間をおいてもう一度開いてください。', key: () => '地図を読み込めませんでした。キーが正しいか、確かめてください。' };
  const stAsk = { 'アイソクロンマップ': () => isoLimits().then(j => j.ready !== false), '雪と気温（その先の日）': () => roadWx.limits().then(j => !!j.ready), 'AI旅行プランナー': () => aiAdvisor.limits().then(() => true), '航空券（飛行機の運賃）': () => flightSearch.limits().then(j => j.ready !== false),
    '列車の検索': () => stTr.then(j => !!j.train.ready), 'バスの検索': () => stTr.then(j => !!j.bus.ready) };
  function stDraw(w) {
    const n = w.dataset.n, k = w.dataset.k, c = w.dataset.c, s = w.querySelector('.sx-st'), y = w.querySelector('.sx-why'), nk = document.getElementById('nokey');
    const st = stAsk[n] ? stV[n] || 'wait' : k && ls(k) || c && inj(c) ? n === 'Google マップ' && nk && nk.classList.contains('show') ? 'err' : 'ok' : 'none';
    s.textContent = ST_N[st]; s.className = 'sx-st ' + st; y.textContent = st === 'none' ? ST_W.none(k && c !== '*') : st === 'err' ? (stAsk[n] ? ST_W.err() : ST_W.key()) : '';
  }
  const stAll = () => document.querySelectorAll('#sxSv .sx-sv').forEach(stDraw);
  function stCheck() {
    if (document.documentElement.classList.contains('guest') || Date.now() - stAt < 6e5) return; stAt = Date.now(); stTr = window.transitSearch ? transitSearch.limits() : Promise.reject(new Error('none')); stTr.catch(() => {});
    Object.keys(stAsk).forEach(n => { if (stB[n]) return; stB[n] = 1; Promise.resolve().then(stAsk[n]).then(ok => { stV[n] = ok ? 'ok' : 'none'; }, () => { stV[n] = 'err'; stAt = 0; }).then(() => { stB[n] = 0; stAll(); }); });
  }
  async function showLim(w, name) {
    const b = w.querySelector('.sx-lim'), my = b.__n = (b.__n || 0) + 1; if (!b.dataset.ok) b.innerHTML = '<div class="sx-lh">アプリ側の制限</div><div class="sx-lw">確かめています…</div>';
    let h; try { const r = await LIM[name](); h = r.rows.map(x => `<div class="sx-lr"><span>${x[0]}</span><b>${x[1]}${x[2] || ''}</b></div>`).join('') + `<p>${r.note}</p>`; b.dataset.ok = '1'; } catch (e) { h = '<div class="sx-lw">いまは確かめられません。通信を確かめて、もう一度開いてください。</div>'; delete b.dataset.ok; }
    if (my === b.__n) b.innerHTML = '<div class="sx-lh">アプリ側の制限</div>' + h;
  }
  const tile = ic => `<span class="sx-ic">${svg(IC[ic])}</span>`;   // 印の色は1系統だけ（種類ごとに色を変えると、画面がにぎやかになりすぎる）
  const box = document.createElement('div'); box.id = 'sxBox';
  box.innerHTML = `
  <div class="sx-sec adm-only"><div class="sx-h">表示する版<span>管理者の端末だけに出ます</span></div><div class="seg sx-pseg" id="sxPlan" role="group" aria-label="表示する版">${[['owner', '管理者'], ['std', '通常版'], ['free', '無料版']].map(([p, n]) => `<button type="button" data-p="${p}" aria-pressed="${PLAN === p}"${PLAN === p ? ' class="on"' : ''}>${n}</button>`).join('')}</div></div>
  <div class="sx-sec free-only"><div class="sx-h">試供・無料版<span>毎月1日に戻ります</span></div><div class="sx-card" id="sxFree"></div></div>
  <div class="sx-sec free-only" id="sxInvSec"><div class="sx-h">試供・通常版<span>招待リンクを持つ方だけ</span></div><div class="sx-card" id="sxInv"></div></div>
  <div class="sx-sec" id="sxAppSec"><div class="sx-h">アプリの切り替え</div><div class="sx-apps" id="sxApps"></div></div>
  <div class="sx-sec owner-only"><div class="sx-h">アプリのURL<span>押すとコピーします</span></div><div class="sx-card" id="sxUrl"></div></div>
  <div class="sx-sec owner-only"><div class="sx-h">通常版の招待リンク<span>1人に1つ</span></div><div class="sx-card" id="sxLinks"></div></div>
  <div class="sx-sec" id="sxAcct"></div>
  <div class="sx-sec"><div class="sx-h">地図のデータ</div>
    <div class="sx-card"><button type="button" class="sx-row" id="sxLs">${tile('layer')}<span class="sx-tx"><b>保存したレイヤー</b><small>まとめて保存した地図を開く</small></span><span class="sx-n" id="sxLsN"></span><i class="sx-go">${svg(IC.go)}</i></button></div>
    <div class="sx-card sx-share"><div class="sx-row sx-flat">${tile('send')}<span class="sx-tx"><b>ほかの端末に引き継ぐ</b><small>ピン・レイヤー・いまの地図をまとめて</small></span></div>
      <div class="sx-duo"><div class="sx-half"><div class="sx-hh">${svg(IC.up)}渡す</div><p>コードを相手に伝えます</p><div id="sxPub"></div></div>
      <div class="sx-half"><div class="sx-hh">${svg(IC.down)}受け取る</div><div id="sxIn"></div></div></div>
      <div id="sxCode"></div><div id="sxMine"></div><div class="sx-note">受け取ると、いまの地図に追加されます（コードの期限は1年）</div></div></div>
  <div class="sx-sec owner-only"><div class="sx-h">サービスの接続<span>キーはこの端末にだけ保存</span></div><div class="sx-card" id="sxSv"></div>
    <div class="sx-card"><button type="button" class="sx-row" id="sxAdv" role="switch">${tile('info')}<span class="sx-tx"><b>高度な検索</b><small>営業時間・電話・写真も表示（利用料が増えます）</small></span><span class="sx-sw"></span></button></div></div>
  <div class="sx-sec owner-only" id="sxBillSec"><div class="sx-h">今月の費用<span>全員の合計・概算</span></div><div class="sx-card" id="sxBill"></div></div>
  <div class="sx-sec owner-only" id="sxCapSec"><div class="sx-h">Google の利用の上限<span>端末ごと</span></div><div class="sx-card" id="sxCap"></div></div>
  <div class="sx-sec owner-only" id="sxUsersSec"><div class="sx-h">利用者ごとの利用状況<span>通常版と、管理者の端末</span></div><div class="sx-card" id="sxUsers"></div></div>
  <div class="sx-sec no-free"><div class="sx-h owner-only">開発中の機能</div>
    <div class="sx-card guest-only"><button type="button" class="sx-row" id="sxAb" role="switch">${tile('lab')}<span class="sx-tx"><b>開発中の機能</b><small>世界地図、列車・バス、遅延の案内、緊急避難を使う</small></span><span class="sx-sw"></span></button></div>
    <div class="sx-card" id="sxRwCard"><button type="button" class="sx-row" id="sxRw" aria-expanded="false">${tile('train')}<span class="sx-tx"><b>遅延の案内<small class="sx-al">(α ver.)</small></b><small>登録した駅・路線（都営・東京メトロ）の遅れを、画面のいちばん上に流す</small></span><span class="sx-n" id="sxRwN"></span><i class="sx-go">${svg(IC.go)}</i></button><div id="sxRwBox" hidden></div></div></div>
  <div class="sx-sec std-only"><div class="sx-h">利用状況の提供</div><div class="sx-card" id="sxUse"></div></div>
  <div class="sx-sec"><div class="sx-h">この端末</div>
    <div class="sx-card" id="sxAppCard"><button type="button" class="sx-row" id="sxInst" aria-expanded="false">${tile('app')}<span class="sx-tx"><b>アプリとして追加</b><small>ホーム画面やデスクトップから、すぐに開けます</small></span><i class="sx-go">${svg(IC.go)}</i></button><div class="sx-ins" id="sxInsBox" hidden></div></div>
    <div class="sx-card guest-only"><button type="button" class="sx-row" id="sxTerms">${tile('doc')}<span class="sx-tx"><b>利用規約</b><small>免責事項、権利、送信される情報など</small></span><i class="sx-go">${svg(IC.go)}</i></button></div>
    <div class="sx-card"><button type="button" class="sx-row sx-red" id="sxReset">${tile('reset')}<span class="sx-tx"><b>アプリの初期化</b><small>設定と保存したデータを、すべて消します</small></span><i class="sx-go">${svg(IC.go)}</i></button></div></div>`;   // 初期化は、どの版でもいちばん下に置く
  modal.querySelectorAll(':scope > .set-sec').forEach(s => s.classList.add('sx-old'));
  modal.appendChild(box); root.classList.add('sx');

  // 表示する版の切り替え（管理者の端末だけ）
  $('sxPlan').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.p !== PLAN) planSet(b.dataset.p); };
  // 無料版：今月の残り
  function freeDraw() {
    $('sxFree').innerHTML = Object.keys(CAP_FREE).filter(k => capOf(k) > 0).map(k => `<div class="sx-lr"><span>${CAP_NAME[k]}</span><b>あと${n1(capLeft(k))}回<small>（1か月 ${n1(capOf(k))}回）</small></b></div>`).join('')
      + '<div class="sx-note">地図は、アプリを開くたびに1回と数えます。検索は、OpenStreetMap のデータを使う簡易版です。AI旅行プランナー・航空券・列車とバス・アイソクロンマップは、無料版では使えません。</div>';
  }
  // 無料版：招待リンクの番号を入れて、通常版に切り替える（ホーム画面のアプリなど、リンクを開いた所と保存場所が別のとき）
  function invDraw() {
    $('sxInvSec').style.display = ADM ? 'none' : '';
    $('sxInv').innerHTML = PLN.inv ? `<button type="button" class="sx-row" id="sxInvGo"><span class="sx-tx"><b>試供・通常版に切り替える</b><small>この端末は、招待リンクを使ったことがあります</small></span><i class="sx-go">${svg(IC.go)}</i></button>`
      : `<div class="sx-line sx-cl"><span class="sx-inp"><input type="text" id="sxInvIn" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="招待リンクの番号" placeholder="招待リンクの番号（12文字）"></span><button type="button" class="set-save" id="sxInvGo">開く</button></div><div class="sx-note" id="sxInvMsg">開発者から届いた招待リンクを開くと、すべての機能が使えます。リンクの「i=」のあとの12文字を、ここに入れても切り替わります。</div>`;
  }
  const invGo = () => { if (PLN.inv) { planSet('std'); return; } const m = /(?:^|[?&]i=)([0-9A-Za-z-]{12,20})(?:$|&)/.exec($('sxInvIn').value.trim()), c = m ? m[1].toUpperCase().replace(/[^0-9A-Z]/g, '') : ''; if (c.length !== 12) { $('sxInvMsg').textContent = '番号は12文字です。もう一度、確かめてください。'; return; } location.href = tabiPass.linkOf(c); };
  $('sxInv').addEventListener('click', e => { if (e.target.closest('#sxInvGo')) invGo(); });
  $('sxInv').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'sxInvIn') { e.preventDefault(); invGo(); } });
  // 通常版：利用状況の提供（名前の変更・今日の回数）
  const chips = o => Object.keys(USE_NAME).filter(k => o[k]).map(k => `<i>${USE_NAME[k]} ${n1(o[k])}</i>`).join('');
  function useDraw(msg) {
    const c = chips(useLog().d[capDay()] || {});
    $('sxUse').innerHTML = `<div class="sx-line sx-cl"><span class="sx-inp"><input type="text" id="sxName" maxlength="20" autocomplete="off" aria-label="お名前" placeholder="お名前（ニックネーム可）"></span><button type="button" class="set-save" id="sxNameSave">変更</button></div>
      <div class="sx-chips">${c ? '<b>今日</b>' + c : '<b>今日</b><span>まだ使っていません</span>'}</div>
      <div class="sx-note" id="sxUseMsg">${msg || '無料で使っていただく代わりに、各機能を1日に何回使ったかを、お名前と一緒に開発者へ送っています。行き先や、検索した言葉は送りません。'}</div>`;
    $('sxName').value = useWho();
  }
  $('sxUse').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'sxNameSave') { const v = $('sxName').value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); if (!v) { $('sxUseMsg').textContent = 'お名前を入れてください。'; return; } try { localStorage.setItem('tabi_name', v); } catch (x) { /* 保存できないときはそのまま */ } useSend(); useDraw('お名前を変えました。'); return; }
  });

  // アプリの切り替え。世界地図は開発中の機能（オンのときだけ出す。通常版でも使える）。鉄道マップは管理者だけ。本祭支援ツールは切り離した（1.20.0。URLを直接開けば使える）
  [['verGoogle', 'car', 'ドライブ'], ['verWorld', 'globe', '世界地図'], ['verRail', 'rail', '鉄道マップ']].forEach(([id, ic, n]) => { const a = $(id); if (!a) return; a.innerHTML = tile(ic) + '<b>' + n + '</b>' + (a.classList.contains('on') ? '<small>表示中</small>' : ''); a.classList.add('sx-app'); $('sxApps').appendChild(a); });
  const copyText = async t => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* 次の方法へ */ }
    const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;'; modal.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); return ok; };
  const canShare = !!navigator.share && matchMedia('(pointer:coarse)').matches;
  // アプリのURL（管理者だけ）：管理者用（?owner=1）・試供・無料版（?plan=free）。押すだけでコピーし、スマホは共有もできる。試供・通常版は、下の招待リンク
  [['key', '管理者用のURL', '開くときに、管理用の合言葉がいります', 'owner'], ['user', '試供・無料版のURL', '機能と回数をしぼった版です', 'free']].forEach(([ic, n, use, p]) => {
    const url = location.origin + planUrl(p), d = document.createElement('div'); d.className = 'sx-url';
    d.innerHTML = `<button type="button" class="sx-row">${tile(ic)}<span class="sx-tx"><b>${n}</b><small>${use}</small></span><span class="sx-cp">${svg(IC.copy)}<em>コピー</em></span></button>${canShare ? `<button type="button" class="sx-shr" aria-label="${n}を共有" title="共有">${svg(IC.share)}</button>` : ''}`;
    const b = d.querySelector('.sx-row'), em = d.querySelector('em'); b.title = url;
    b.onclick = async () => { if (!await copyText(url)) { prompt(n + '（コピーしてお使いください）', url); return; }
      em.textContent = 'コピーしました'; d.classList.add('done'); clearTimeout(d.__t); d.__t = setTimeout(() => { em.textContent = 'コピー'; d.classList.remove('done'); }, 1800); };
    const sh = d.querySelector('.sx-shr'); if (sh) sh.onclick = () => navigator.share({ title: 'たびマップ', url }).catch(() => {});
    $('sxUrl').appendChild(d);
  });
  // 通常版の招待リンク（管理者だけ）：渡す相手ごとに作る。使っている台数が見え、止める・戻す・消すができる。メモは自分用で、相手には渡らない
  const lkN = x => x.name || 'メモなし（' + md(jst(1, x.made)) + '作成）', lkQ = x => x.name ? `「${x.name}」の招待リンク` : `${md(jst(1, x.made))}に作った招待リンク`;
  let lk = null, lkAt = 0, lkBusy = false;
  const lkErr = r => r.s === 401 ? tabiPass.denied() : r.s === 0 ? '通信できませんでした。' : r.s === 503 ? '管理用の合言葉を中継サーバーに登録すると使えます。' : r.s === 409 ? '作れるのは40本までです。使わないものを消してください。' : r.s === 404 ? 'もう消えています。' : 'できませんでした。時間をおいて、もう一度押してください。';
  function linksDraw(msg) {
    const nm = $('sxLkName') ? $('sxLkName').value : '', mx = $('sxLkMax') ? $('sxLkMax').value : 6;
    $('sxLinks').innerHTML = `<div class="sx-line sx-cl"><span class="sx-inp"><input type="text" id="sxLkName" maxlength="20" autocomplete="off" aria-label="メモ（自分用・なくてもよい）" placeholder="メモ（自分用）"></span><span class="sx-mx"><input type="number" id="sxLkMax" inputmode="numeric" min="1" max="20" aria-label="使える台数">台</span><button type="button" class="set-save" id="sxLkMake"${lkBusy ? ' disabled' : ''}>作る</button></div>
      <div class="sx-note" id="sxLkMsg">${msg || 'メモは、だれに渡したかの控えです。なくても作れます。相手の画面には出ません。スマホのブラウザとホーム画面のアプリは、別の1台と数えます。'}</div>`
      + (lk || []).map(x => `<div class="sx-lk${x.off ? ' off' : ''}" data-c="${x.code}"><div class="sx-tx"><b>${esc(lkN(x))}${x.off ? '<em>止めています</em>' : ''}</b><small>${x.n}／${x.max}台${x.seen ? '・最後に確かめた日 ' + md(jst(1, x.seen)) : '・まだ開かれていません'}</small></div><div class="sx-lb">${x.off ? '<button type="button" data-a="on">戻す</button><button type="button" data-a="del" class="rd">消す</button>' : `<button type="button" data-a="copy">コピー</button>${canShare ? '<button type="button" data-a="share">送る</button>' : ''}<button type="button" data-a="off" class="rd">止める</button>`}</div></div>`).join('');
    $('sxLkName').value = nm; $('sxLkMax').value = mx;
  }
  async function linksGet(force) {
    if (!window.tabiPass || lkBusy || !force && Date.now() - lkAt < 3e5) return; lkBusy = true; const r = await tabiPass.invites(); lkBusy = false; if (r.s === 200) { lk = r.j.invites; lkAt = Date.now(); linksDraw(); } else linksDraw(lkErr(r));
  }
  async function linksSet(b, done) { if (lkBusy) return; lkBusy = true; linksDraw('送っています…'); const r = await tabiPass.change(b); lkBusy = false; if (r.s === 200) { lk = r.j.invites; lkAt = Date.now(); linksDraw(await done(r.j)); } else linksDraw(lkErr(r)); }
  const lkMake = () => { const n = $('sxLkName').value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(), m = Math.round(Number($('sxLkMax').value)); if (!(m >= 1 && m <= 20)) { $('sxLkMsg').textContent = '台数は、1〜20で入れてください。'; return; }
    linksSet({ make: { name: n, max: m } }, async j => { $('sxLkName').value = ''; return `${n ? `「${esc(n)}」の` : ''}招待リンクを作${await copyText(tabiPass.linkOf(j.code)) ? 'り、コピーしました。相手に送ってください。' : 'りました。「コピー」を押して、相手に送ってください。'}`; }); };
  $('sxLinks').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; if (b.id === 'sxLkMake') return lkMake();
    const w = b.closest('.sx-lk'), x = w && (lk || []).find(y => y.code === w.dataset.c); if (!x) return; const a = b.dataset.a, url = tabiPass.linkOf(x.code);
    if (a === 'copy') { if (await copyText(url)) { b.textContent = 'コピーしました'; setTimeout(() => { b.textContent = 'コピー'; }, 1800); } else prompt('招待リンク（コピーしてお使いください）', url); }
    else if (a === 'share') navigator.share({ title: 'たびマップ', url }).catch(() => {});
    else if (a === 'off') { if (confirm(`${lkQ(x)}を止めますか？\nこのリンクを使っている端末は、1日以内に、次に開いたときから無料版になります。`)) linksSet({ code: x.code, off: true }, () => `${esc(lkQ(x))}を止めました。`); }
    else if (a === 'on') linksSet({ code: x.code, off: false }, () => `${esc(lkQ(x))}を戻しました。無料版になっていた端末は、リンクをもう一度開くと通常版に戻ります。`);
    else if (a === 'del' && confirm(`${lkQ(x)}を消しますか？ 元には戻せません。`)) linksSet({ code: x.code, del: true }, () => `${esc(lkQ(x))}を消しました。`);
  });
  $('sxLinks').addEventListener('keydown', e => { if (e.key === 'Enter' && /^sxLk(Name|Max)$/.test(e.target.id)) { e.preventDefault(); lkMake(); } });
  // 開発中の機能：通常版では、オンにするまで画面に出さない（管理者の表示ではいつでも使える）。オンにするたびに、確認の画面を出す
  const rwShow = op => { $('sxRwBox').hidden = !op; $('sxRw').setAttribute('aria-expanded', op); $('sxRwCard').classList.toggle('open', op); };
  function askDev() {
    const o = document.createElement('div'); o.className = 'overlay open dev'; o.id = 'sxAsk'; o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'sxAskT'); o.setAttribute('aria-describedby', 'sxAskD');
    o.innerHTML = `<div class="modal" tabindex="-1">${tile('lab')}<b id="sxAskT">開発中の機能</b><p id="sxAskD">リリース前の開発中の機能が含まれます。機能が限られるほか、正常に動作しない場合があります。</p>
      <label class="sx-chk"><input type="checkbox" id="sxAskOk"><span>確認しました</span></label>
      <div class="sx-btns"><button type="button" class="set-save ghost" data-no>やめる</button><button type="button" class="set-save sx-do" data-yes disabled>オンにする</button></div></div>`;
    document.body.appendChild(o);
    const yes = o.querySelector('[data-yes]'), key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }, close = () => { o.remove(); document.removeEventListener('keydown', key, true); $('sxAb').focus({ preventScroll: true }); };
    document.addEventListener('keydown', key, true); o.querySelector('[data-no]').onclick = close; o.addEventListener('click', e => { if (e.target === o) close(); }); o.firstElementChild.focus({ preventScroll: true });
    o.querySelector('#sxAskOk').onchange = e => { yes.disabled = !e.target.checked; }; yes.onclick = () => { if (yes.disabled) return; close(); abSet(true); refresh(); };
  }
  $('sxAb').onclick = () => { if (!abFlag) return askDev(); abSet(false); refresh(); };
  $('sxRw').onclick = () => { const op = $('sxRwBox').hidden; if (op && !window.railWatch) return; rwShow(op); if (op) { railWatch.mount($('sxRwBox')); setTimeout(() => $('sxRw').scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0); } };
  // アプリとして追加：ブラウザが対応していればその場で追加の画面を出し、そうでなければ手順を出す。追加したアプリで開いているときは出さない
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  $('sxInst').onclick = async () => {
    const ev = window.tabiInstallEv, bx = $('sxInsBox'); if (ev) { window.tabiInstallEv = null; try { ev.prompt(); await ev.userChoice; } catch (e) { /* 閉じたときは何もしない */ } return; }
    const ua = navigator.userAgent, st = isIOS ? [`画面の共有ボタン ${svg(IC.share)} を押す`, '「ホーム画面に追加」を選び、「追加」を押す', 'ホーム画面の「たびマップ」から開く']
      : /Android/.test(ua) ? ['ブラウザのメニュー（︙）を開く', '「ホーム画面に追加」または「アプリをインストール」を選ぶ', 'ホーム画面の「たびマップ」から開く']
      : /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrom|Edg|Firefox/.test(ua) ? ['画面上のメニューの「ファイル」を開く', '「Dockに追加」を選ぶ', 'Dock の「たびマップ」から開く']
      : /Firefox/.test(ua) ? ['このブラウザは、アプリとしての追加に対応していません', 'Chrome か Edge でたびマップを開く', 'もう一度「アプリとして追加」を押す']
      : ['アドレスバーの右端にある、追加のボタンを押す', '出ていないときは、メニューの「インストール」「アプリ」から選ぶ（追加済みのときは出ません）', 'デスクトップやスタートの「たびマップ」から開く'];
    const op = bx.hidden; bx.hidden = !op; $('sxInst').setAttribute('aria-expanded', op); $('sxAppCard').classList.toggle('open', op); if (!op) return;
    bx.innerHTML = '<ol>' + st.map(x => `<li><span>${x}</span></li>`).join('') + '</ol>' + (isIOS ? '<p>ホーム画面のアプリは、ブラウザと保存場所が別です。ピンやルートは「ほかの端末に引き継ぐ」のコードで移せます。</p>' : '');
    setTimeout(() => bx.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0);
  };
  // データの引き継ぎ：もとのボタンと入力欄をはめ込む
  const mv = (id, to) => { const e = $(id); if (e) $(to).appendChild(e); return e; };
  const pub = mv('sharePublish', 'sxPub'); if (pub) pub.textContent = 'コードを発行';
  const ci = mv('shareCodeInput', 'sxIn'); if (ci) ci.placeholder = 'コードを入力'; mv('shareImport', 'sxIn');
  mv('shareCodeBox', 'sxCode'); mv('shareMsg', 'sxCode'); mv('acctSec', 'sxAcct');
  // 発行したコード：期限の前でも、預けた内容を消せる（この端末で発行した分だけ）
  let mineAll = false;
  function mineDraw(msg) {
    const L = shareMine().filter(x => x && x.c && x.e > Date.now()).sort((a, b) => b.e - a.e), S = mineAll ? L : L.slice(0, 3), made = e => { const d = new Date(e); d.setFullYear(d.getFullYear() - 1); return shareDate(d); };
    $('sxMine').innerHTML = (L.length ? `<div class="sx-mh">この端末で発行したコード</div>${S.map(x => `<div class="sx-mr"><b>${esc(x.c)}</b><small>${made(x.e)} に発行・1年間</small><button type="button" data-c="${esc(x.c)}">消す</button></div>`).join('')}${L.length > S.length ? `<button type="button" class="sx-more" data-all>ほか${L.length - S.length}件を見る</button>` : ''}` : '') + (msg ? `<div class="sx-note" role="status">${msg}</div>` : '');
  }
  $('sxMine').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; if ('all' in b.dataset) { mineAll = true; return mineDraw(); }
    const c = b.dataset.c; if (!confirm(`コード ${c} で預けた内容を消しますか？\n消すと、このコードはもう読み込めません。元には戻せません。\n（すでに受け取った端末の中の内容は、そのまま残ります）`)) return;
    b.disabled = true; b.textContent = '消しています'; const r = await shareDrop(c), bx = $('shareCodeBox'); if (r && bx && bx.textContent.includes(c)) { bx.innerHTML = ''; const m = $('shareMsg'); if (m) m.textContent = ''; }
    mineDraw(r === 'ok' ? `コード ${esc(c)} の内容を消しました。` : r ? `コード ${esc(c)} の内容は、もうありませんでした。一覧から外しました。` : '消せませんでした。通信を確かめて、もう一度押してください。');
  });
  $('sxLs').onclick = () => $('lsOpenBtn').click();
  $('sxAdv').onclick = () => { $('advSearchBtn').click(); refresh(); };
  // サービスの接続：1行ずつ。押すと入力欄が開く
  SV.forEach(([ic, n, use, inp, btn, msg, key, common, note]) => {
    const w = document.createElement('div'); w.className = 'sx-sv'; w.dataset.k = key; w.dataset.c = common; w.dataset.n = n;
    w.innerHTML = `<button type="button" class="sx-row" aria-expanded="false">${tile(ic)}<span class="sx-tx"><b>${n}</b><small>${use}</small></span><span class="sx-st"></span><i class="sx-go">${svg(IC.go)}</i></button><div class="sx-ed">${inp ? `<div class="sx-line"><span class="sx-inp"><button type="button" class="sx-eye" title="入力した文字を表示">${svg(IC.eye)}</button></span></div>` : ''}<div class="sx-why" role="status"></div><div class="sx-note">${note}${inp ? '空のまま保存すると解除します。' : ''}</div><div class="sx-lim"></div></div>`;
    const i = $(inp), b = $(btn), m = $(msg); if (inp && (!i || !b)) return;
    w.querySelector('.sx-row').onclick = () => { const op = !w.classList.contains('open'); document.querySelectorAll('#sxSv .sx-sv').forEach(x => { x.classList.remove('open'); x.querySelector('.sx-row').setAttribute('aria-expanded', 'false'); }); if (op) { w.classList.add('open'); w.querySelector('.sx-row').setAttribute('aria-expanded', 'true'); if (m) m.textContent = ''; const see = () => { if (w.classList.contains('open')) w.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; showLim(w, n).then(() => setTimeout(see, 0)); setTimeout(see, 0); } };
    $('sxSv').appendChild(w); if (!inp) return;
    i.type = 'text'; i.classList.add('sx-mask'); i.setAttribute('aria-label', n + 'のキー'); b.textContent = '保存';
    w.querySelector('.sx-inp').prepend(i); w.querySelector('.sx-line').appendChild(b); if (m) w.querySelector('.sx-line').after(m);
    w.querySelector('.sx-eye').onclick = e => { const on = i.classList.toggle('sx-mask'); e.currentTarget.classList.toggle('on', !on); };
    b.addEventListener('click', () => setTimeout(refresh, 0)); i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); b.click(); } });
  });

  // Google の1日の上限（管理者だけ）：「この端末」はすぐ効く。「全員」は中継サーバーに置く（各端末には6時間以内に届く）。管理者かどうかは、合言葉を入れたときにもらった端末の印で確かめる
  let capAll = 0, capMsg = '', capEd = null;   // capAll：0＝この端末、1＝通常版の全員、2＝無料版（1か月の回数）
  const capKeys = Object.keys(CAP_DEF), capAllV = () => capAll === 2 ? Object.assign({}, CAP_FREE, capGet('tabi_cap_all').free || {}) : Object.assign({}, CAP_DEF, capGet('tabi_cap_all').v || {});
  function capDraw() {
    const me = capGet('tabi_cap_me'), all = capAllV(), u = capUse(), ready = !!capGet('tabi_cap_all').ready, own = capKeys.some(k => capOk(me[k]) && me[k] !== all[k]);
    const stp = capAll === 2 ? 1 : 10; if (!capEd) capEd = Object.assign({}, all);
    $('sxCap').innerHTML = `<div class="seg sx-cseg">${['この端末', '通常版', '無料版'].map((t, i) => `<button type="button" data-all="${i}"${capAll === i ? ' class="on"' : ''}>${t}</button>`).join('')}</div>`
      + capKeys.map(k => `<div class="sx-cr"><span><b>${CAP_NAME[k]}</b><small>${capAll ? 'いまは ' + n1(all[k]) + '回' : '今日 ' + n1(u[k] || 0) + '回'}</small></span><button type="button" data-k="${k}" data-d="-${stp}" aria-label="${CAP_NAME[k]}の上限を${stp}回減らす">−</button><input type="number" inputmode="numeric" min="0" max="${CAP_MAX}" data-k="${k}" value="${capAll ? capEd[k] : capOf(k)}" aria-label="${CAP_NAME[k]}の${capAll === 2 ? '1か月' : '1日'}の上限"><button type="button" data-k="${k}" data-d="${stp}" aria-label="${CAP_NAME[k]}の上限を${stp}回増やす">＋</button></div>`).join('')
      + (capAll ? (ready ? `<div class="sx-line sx-cl"><button type="button" class="set-save" id="sxCapSend">全員に反映する</button></div>` : `<div class="sx-note">管理用の合言葉を中継サーバーに登録すると使えます。</div>`)
        : own ? `<div class="sx-line sx-cl"><button type="button" class="set-save ghost" id="sxCapBack">全員の上限に合わせる</button></div>` : '')
      + `<div class="sx-note" id="sxCapMsg">${capMsg || ['1日の回数です。0時に戻ります。変えると、すぐに効きます。', '1日の回数です。通常版の全員に、6時間以内に届きます。', '1か月の回数です。毎月1日に戻ります。0にした機能は出しません。無料版の全員に、6時間以内に届きます。'][capAll]}</div>`;
    capMsg = '';
  }
  function capSetV(k, n) {
    n = Math.round(Number(n)); if (!Number.isFinite(n)) return capDraw(); n = Math.min(CAP_MAX, Math.max(0, n));
    if (capAll) capEd[k] = n; else { const me = capGet('tabi_cap_me'); me[k] = n; capPut('tabi_cap_me', me); if (k === 'map' && !(window.google && google.maps)) bootGoogle(); }   // 地図が上限で止まっていたときは、その場で読み込む
    capDraw();
  }
  $('sxCap').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.all) { const was = capAll; capAll = +b.dataset.all; capEd = null; capDraw(); if (capAll && !was) { await capSync(true); if (capAll) { capEd = null; capDraw(); } } return; }
    if (b.dataset.d) return capSetV(b.dataset.k, +$('sxCap').querySelector(`input[data-k="${b.dataset.k}"]`).value + +b.dataset.d);
    if (b.id === 'sxCapBack') { try { localStorage.removeItem('tabi_cap_me'); } catch (x) { /* 消せないときはそのまま */ } return capDraw(); }
    if (b.id === 'sxCapSend') {
      b.disabled = true; let t = ''; try {
        const r = await fetch(CAP_API, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: tabiPass.auth() }, body: JSON.stringify(capAll === 2 ? { free: capEd } : { caps: capEd }) });
        t = r.ok ? (capAll === 2 ? '無料版' : '通常版') + 'の上限を変えました。各端末には、6時間以内に届きます。' : r.status === 401 ? tabiPass.denied() : '変えられませんでした。時間をおいて、もう一度押してください。';
        if (r.ok) { await capSync(true); capEd = null; }
      } catch (x) { t = '通信できませんでした。'; }
      capMsg = t; capDraw();
    }
  });
  $('sxCap').addEventListener('change', e => { if (e.target.dataset.k) capSetV(e.target.dataset.k, e.target.value); });

  // 今月の費用（管理者だけ）：Google が請求する品目（SKU）ごとの全員の回数に、品目ごとの無料枠と単価を当てはめた概算。回数は中継サーバーにまとまっている（iso-worker の bill.ts）
  // 単価と無料枠は、公式の料金表（developers.google.com/maps/billing-and-pricing/pricing・2026-12-26 確認）。1,000回あたりのドルで、月10万回までの単価。無料枠は品目ごとに別々
  const BL = [   // [名前, 無料枠, 1,000回のドル, 請求書での名前, 数え方, 回数, 品目の番号（SKU ID）, 場所の検索の新しい方式]
    ['ルートの計算', 1000, 15, 'Routes: Compute Routes Enterprise', '「ルートを計算する」1回につき1回です。経由地が25か所を超えるときや、区間ごとに高速・下道を変えたときは、分けた数だけ増えます。高速料金と渋滞の色を取り寄せるため、いちばん上の区分です。', g => g.rt, '6EBD-08E5-319A'],
    ['検索に付く情報（評価）', 1000, 5, 'Atmosphere Data', '言葉での検索・周辺の検索・くわしい情報の1回ごとに、必ず1回付きます。', g => (g.ts || 0) + (g.ns || 0) + (g.pdA || 0), 'D63D-5CC5-302A'],
    ['検索に付く情報（電話・営業時間）', 1000, 3, 'Contact Data', '言葉での検索・周辺の検索・くわしい情報の1回ごとに、必ず1回付きます。', g => (g.ts || 0) + (g.ns || 0) + (g.pdA || 0), 'F095-CD01-81B2'],
    ['言葉での検索', 5000, 32, 'Places - Text Search', '検索バーや地点の入力で、施設をさがすたびに1回です。AI旅行プランナーがさがした分も入ります。', g => g.ts, 'E95A-86C7-7F47'],
    ['周辺・休憩地の検索', 5000, 32, 'Places - Nearby Search', '「このエリアを検索」や、休憩地・宿泊地をさがすときの、種類や地点ごとに1回です。', g => g.ns, '6B23-8A17-D29D'],
    ['施設のくわしい情報', 5000, 17, 'Places Details', '「詳細を取得」や「高度な検索」で、施設1つにつき1回です。', g => (g.pd || 0) + (g.pdA || 0), 'FC5C-DF28-543F'],
    ['施設の写真', 1000, 7, 'Places Photo', '写真1枚を表示するたびに1回です。AIの提案のカードと、くわしい情報で使います。', g => g.ph, '81E7-85D0-58A7'],
    ['言葉での検索', 5000, 32, 'Places API Text Search Pro', '検索バーや地点の入力、温泉や道の駅など言葉でさがす周辺の検索で、1回ずつです。', g => g.tp, '4FDA-34B1-A910', 1],
    ['周辺・休憩地の検索', 5000, 32, 'Places API Nearby Search Pro', 'コンビニや駐車場など、種類で選ぶ検索の1回ずつです。', g => g.np, '99F9-A108-83A6', 1],
    ['AIが使う検索（評価つき）', 1000, 35, 'Places API Text Search Enterprise', 'AI旅行プランナーが施設をさがすたびに1回です。', g => g.te, 'E967-44BC-B44D', 1],
    ['施設のくわしい情報', 1000, 20, 'Places API Place Details Enterprise', '「詳細を取得」や「高度な検索」で、施設1つにつき1回です。評価・営業時間・電話が付きます。', g => g.de, '2D9A-3DE0-3766', 1],
    ['施設の写真', 1000, 7, 'Places API Place Details Photos', '写真1枚を表示するたびに1回です。AIの提案のカードと、くわしい情報で使います。', g => g.pn, 'DCD1-FE97-8C71', 1],
    ['地図の読み込み', 10000, 7, 'Dynamic Maps', 'アプリを開くか、読み込み直すたびに1回です。画像出力でも1回使います。地図の種類の切り替えや移動・拡大では増えません。', g => g.map, 'FAF4-3B2D-51B2'],
    ['住所の検索', 10000, 5, 'Geocoding', '住所や地名をさがすとき、地図をダブルタップして置いたときに1回です。', g => g.geo, 'BAC8-4E68-E261'],
    ['所要時間の比較', 5000, 10, 'Routes: Compute Route Matrix Pro', 'AI旅行プランナーが所要時間を調べるとき、行き先1つにつき1回です。', g => g.mx, '2E25-887A-DAD4'],
    ['ルートの計算（予備）', 5000, 10, 'Directions Advanced', 'いつもの方法で計算できなかったときだけ使います。', g => g.dirA, '9407-00C2-CF85'],
    ['避難の経路', 10000, 5, 'Directions', '緊急避難の経路1本につき1回です。', g => g.dir, '28A8-3EB4-4595'],
    ['先の日の天気', 10000, .15, 'Weather Usage Essentials', '「雪と気温」の1地点につき1回です。使い回した分は入りません。', g => g.wx, '9DB8-727A-ACFE'],
    ['到達圏', 10000, 0, 'Isochrones API', '選んだ時間1つにつき1回です。いまは公開前の試用期間なので無料です。正式に公開されると、月1万回を超えた分が1,000回につき3ドルになる予定です。', g => g.iso, ''],
    ['実写3D', 5000, 7, 'Immersive Maps', '本祭支援ツールの実写3Dを開くたびに1回です。', g => g.im, '4816-83A2-9059'],
  ];
  const TAX = 1.1, FX0 = 162, blN = (g, x) => x[5](g || {}) || 0, blUsd = (n, x) => Math.max(0, n - x[1]) * x[2] / 1000;
  let bl = null, blAt = 0, blM = 0, blOpen = '', blZero = false, blBusy = false;
  const blFx = m => (m && m.fx && m.fx.jpy) || (bl && (bl.months.find(x => x.fx) || {}).fx || {}).jpy || FX0;
  const bqRows = mon => ((bl.bq || {}).rows || []).filter(r => r.m === mon);
  // 1か月分の計算。端末で数えた回数（すぐ入るが、無料版などの分が無い）と、Google の請求データ（全部入るが、1日ほどおくれる）の、品目ごとに多いほうを使う。金額は税込みの円
  // y＝ここまで、e＝月末の見込み（どちらも、過ぎた割合の逆数を掛けた回数から計算し直す。無料枠があるので、金額をそのまま伸ばすと合わない）
  function blMix(m) {
    const fx = TAX * blFx(m), len = m.end - m.start, past = Math.min(len, Math.max(1, Date.now() - m.start)), gp = Math.min(past, ((bl.bq || {}).upto || 0) - m.start), q = bqRows(m.mon).filter(r => !r.t);
    const it = BL.map((x, i) => {
      const a = m.mon < bl.from ? 0 : blN(m.g, x), r = x[6] && q.find(r => r.id === x[6]), gn = r ? r.n : 0, gy = r ? r.yen * TAX : 0, y = r && gn >= a ? gy : Math.max(gy, blUsd(a, x) * fx);
      return { x, i, a, r, n: Math.max(a, gn), y, e: Math.max(y, blUsd(a * len / past, x) * fx, r && gp > 864e5 ? blUsd(gn * len / gp, x) * fx : 0) };
    });
    // 上の表に無い品目。お金がかかったものと、地図のサービスのもの（Basic Data は、いつも無料なので出さない）
    const ex = q.filter(r => r.id !== '75D4-C522-326B' && !BL.some(x => x[6] === r.id) && (r.yen >= .5 || r.n && /maps|places|route|direction|geocod|weather|street/i.test(r.svc + r.sku))).map(r => ({ r, y: r.yen * TAX, e: r.yen * TAX * (gp > 864e5 ? len / gp : 1) }));
    const ai = m.ai ? m.ai.usd * fx : 0, sum = k => it.concat(ex).reduce((v, o) => v + o[k], 0) + ai * (k === 'e' ? len / past : 1), tax = bqRows(m.mon).filter(r => r.t).reduce((v, r) => v + r.yen, 0), g = q.reduce((v, r) => v + r.yen, 0);
    return { it, ex, y: sum('y'), e: sum('e'), ai, g: tax ? g + tax : g * TAX };
  }
  const yenB = v => v <= 0 ? '0円' : v < 1 ? '1円未満' : '約' + n1(Math.round(v)) + '円';
  const yen1 = (usd, m) => { const v = usd * TAX * blFx(m); return v < .1 ? '約' + v.toFixed(2) + '円' : '約' + (Math.round(v * 10) / 10) + '円'; };
  const jdt = t => { const d = new Date(t + 324e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}時`; };
  const BQ_ST = { none: ['未設定', 'つなぐと、無料版の端末やほかの使い道の分も入ります'], table: ['待機中', '書き出しが届くのを待っています。設定してから、数時間から1日ほどかかります'], key: ['エラー', '鍵が使えません。鍵を作り直して、登録し直してください'], role: ['エラー', '権限が足りません。サービスアカウントに「BigQuery データ閲覧者」と「BigQuery ジョブユーザー」を付けてください'], api: ['エラー', 'Google Cloud で BigQuery API を有効にしてください'], net: ['エラー', '読み込めませんでした。15分ごとに、もう一度試します'] };
  function billRow(id, name, n, free, yen, more, sub, side) {
    const op = blOpen === id, r = free ? Math.min(100, n / free * 100) : 0;
    return `<button type="button" class="sx-row sx-br${op ? ' open' : ''}${side != null ? ' pre' : ''}" data-b="${id}" aria-expanded="${op}"><span class="sx-tx"><b>${name}</b><small>${sub || `${n1(n)}回<i> ／ 無料 ${n1(free)}回</i>`}</small>${free && side == null ? `<span class="sx-bar${n > free ? ' over' : ''}"><i style="width:${n ? Math.max(1.5, r) : 0}%"></i></span>` : ''}</span><span class="sx-n">${side != null ? side : yen == null ? '' : yenB(yen)}</span></button>` + (op ? `<div class="sx-bd">${more}</div>` : '');
  }
  function billDraw(msg) {
    const bx = $('sxBill'), re = `<div class="sx-line sx-cl"><button type="button" class="set-save ghost" id="sxBlRe"${blBusy ? ' disabled' : ''}>読み直す</button></div>`;
    if (!bl) { bx.innerHTML = `<div class="sx-note">${msg || '読み込んでいます…'}</div>` + (msg ? re : ''); return; }
    const bq = bl.bq || { st: 'none' }, ms = bl.months.filter(m => m.mon >= bl.from || bqRows(m.mon).length); if (blM >= Math.max(1, ms.length)) blM = 0;
    const m = ms[blM] || bl.months[0], pre = !ms.length, now = Date.now(), day = Math.min(m.end - m.start, Math.max(0, now - m.start)) / 864e5, mo = +m.mon.slice(5), cur = m === bl.months[0], only = !pre && m.mon < bl.from, X = blMix(m), has = bqRows(m.mon).length > 0;
    const cnt = o => bq.rows && bq.rows.length && !pre ? `<dt>Google の集計</dt><dd>${o.r ? `${n1(o.r.n)}回・${yenB(o.r.yen * TAX)}` : '0回'}</dd>` + (only ? '' : `<dt>端末で数えた分</dt><dd>${n1(o.a)}回</dd>`) : '';
    const unit = o => { const x = o.x; return `<dl>${x[6] ? cnt(o) : ''}<dt>請求書での名前</dt><dd>${x[3]}</dd><dt>無料枠</dt><dd>月 ${n1(x[1])}回</dd><dt>超えたあと</dt><dd>${x[2] ? `1回 ${yen1(x[2] / 1000, m)}（1,000回で${x[2]}ドル）` : '0円（試用期間のあいだ）'}</dd></dl><p>${x[4]}</p>`; };
    const rows = X.it.filter(o => o.n || !(o.x[7] ? !PL_NEW : PL_NEW && /^(Places|Atmosphere|Contact)/.test(o.x[3]))).sort((a, b) => b.n / b.x[1] - a.n / a.x[1] || a.i - b.i), use = rows.filter(r => r.n), no = rows.filter(r => !r.n);
    const gRow = o => billRow('g' + o.i, o.x[0], o.n, o.x[1], o.y, unit(o), pre ? `無料 月${n1(o.x[1])}回` : '', pre ? (o.x[2] ? '超えると1回 ' + yen1(o.x[2] / 1000, m) : '0円') : null);
    let h = ms.length > 1 ? `<div class="seg sx-cseg">${ms.map((t, i) => `<button type="button" data-m="${i}"${blM === i ? ' class="on"' : ''}>${t === bl.months[0] ? '今月' : '先月'}</button>`).join('')}</div>` : '';
    if (pre) h += `<div class="sx-bt"><div><small>数え始め</small><b>${jdt(bl.start0)}</b></div></div><div class="sx-note">Google の無料枠が戻る時刻に合わせて、1月分から数えます。いまは、品目ごとの無料枠と単価だけを出しています。</div>`;
    else h += `<div class="sx-bt"><div><small>${cur ? 'ここまで' : mo + '月の合計'}</small><b>${yenB(X.y)}</b></div>${cur ? `<div><small>月末の見込み</small><b>${day < 3 ? '<em>3日たつと出ます</em>' : yenB(X.e)}</b></div>` : ''}</div><div class="sx-bp">${mo}月分　${jdt(m.start)}〜${jdt(m.end)}${cur ? `　${Math.floor(day) + 1}日目` : ''}</div>`;
    const S = BQ_ST[bq.st], up = cur ? bq.upto : Math.min(bq.upto, m.end);
    h += `<div class="sx-row sx-bq"><span class="sx-tx"><b>Google の請求データ</b><small>${has ? `${jdt(up)}の分まで届いています` + (S ? '（' + S[1] + '）' : '') : S ? S[1] : 'この月の分は、まだ届いていません'}</small></span><span class="sx-n${has ? ' v' : ''}">${has ? yenB(X.g) : S ? S[0] : ''}</span></div>`;
    h += `<div class="sx-bh">Google の地図・検索・ルート</div>` + (pre ? rows.map(gRow).join('') : use.map(gRow).join('') + X.ex.map((o, i) => billRow('x' + i, escapeHtml(o.r.sku), o.r.n, 0, o.y, `<dl><dt>サービス</dt><dd>${escapeHtml(o.r.svc)}</dd></dl><p>Google の請求データにあった、上の表に無い品目です。</p>`, `${n1(o.r.n)}回`)).join('') + (no.length ? `<button type="button" class="sx-row sx-mini sx-bz" data-z aria-expanded="${blZero}"><span class="sx-tx"><b>まだ使っていない品目</b></span><span class="sx-n">${no.length}</span><i class="sx-go">${svg(IC.go)}</i></button>` + (blZero ? no.map(gRow).join('') : '') : ''));
    const nz = v => v == null ? '—' : n1(v) + '回';
    h += `<div class="sx-bh">そのほか</div>`
      + billRow('ai', 'AI旅行プランナー', 0, 0, m.ai ? X.ai : null, '<p>Claude Haiku 5.5。中継サーバーが、やりとりごとに実際の文字の量から計算した金額です。無料枠はありません。1つの質問で数回使います。</p>', nz(m.ai && m.ai.n))
      + billRow('fl', '航空券', bl.flightAll || 0, 1000, 0, '<p>Ignav の無料分は、最初の1,000回だけです（毎月は戻りません）。使い切ると、支払い方法を登録するまで検索が止まります。登録すると、1,000回につき2ドルです。</p>', `はじめてからの合計 ${nz(bl.flightAll)}<i> ／ 無料 1,000回</i>`)
      + billRow('tr', '列車', m.train || 0, 500, 0, '<p>NAVITIME（RapidAPI）の無料枠は、月500回です。超えないように、480回で止めています。</p>', `${nz(m.train)}<i> ／ 無料 500回</i>`)
      + billRow('bs', 'バス', 0, 0, 0, '<p>無料で公開されている時刻表のデータを使っています。</p>', nz(m.bus));
    const dv = `管理者と通常版の端末${pre || only ? '' : `（${n1(m.dev)}台）`}`;
    h += `<div class="sx-line sx-cl"><button type="button" class="set-save ghost" id="sxBlRe"${blBusy ? ' disabled' : ''}>読み直す</button><a class="set-save ghost sx-ba" href="https://console.cloud.google.com/billing/" target="_blank" rel="noopener noreferrer">Google の請求を見る</a></div><div class="sx-note">${msg ? msg + '<br>' : ''}${only ? `${mo}月分は、Google の請求データだけで計算しています。端末で数え始めるのは、${jdt(bl.start0)}からです。` : has ? `品目ごとに、Google の請求データと、${dv}で数えた回数の、多いほうを使います。請求データは、およそ1日おくれて届きます。` : dv + 'から届いた回数で計算します。無料版の端末、招待リンクを開いていない端末での本祭支援ツールと鉄道マップ、このアプリ以外で使った分は入りません。'}1ドル＝${Math.round(blFx(m) * 10) / 10}円${m.fx ? '（' + mo + '月の初めのレート）' : '（仮のレート）'}、消費税10%込みです。</div>`;
    bx.innerHTML = h;
  }
  async function billGet(force) {
    if (!window.tabiPass || blBusy || !force && Date.now() - blAt < 3e5) return;
    blBusy = true; let t = ''; const b = $('sxBlRe'); if (b) b.disabled = true;
    if (typeof useSend === 'function') await useSend();   // この端末の分を先に届ける
    try { const r = await fetch(ISO_API.replace('isochrones', 'bill'), { headers: { Authorization: tabiPass.auth() }, credentials: 'omit' });
      if (r.ok) { bl = await r.json(); blAt = Date.now(); } else { t = r.status === 401 ? tabiPass.denied() : r.status === 503 ? '管理用の合言葉を中継サーバーに登録すると使えます。' : '読み込めませんでした。時間をおいて、もう一度押してください。'; if (r.status === 401) bl = null; } } catch (e) { t = '通信できませんでした。'; }
    blBusy = false; billDraw(t);
  }
  $('sxBill').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'sxBlRe') billGet(true); else if (b.dataset.m) { blM = +b.dataset.m; billDraw(); } else if (b.dataset.z != null) { blZero = !blZero; billDraw(); } else if (b.dataset.b) { blOpen = blOpen === b.dataset.b ? '' : b.dataset.b; billDraw(); } });

  // 利用者ごとの利用状況（管理者だけ）：中継サーバーに届いた、名前・日ごとの回数。設定を開いたときに読み込む
  const YEN = { route: 2.67, place: PL_NEW ? 5.7 : 7.13, geo: .89, map: 1.25, ai: .16 };   // 1回の費用の目安（円・税込み・1ドル162円。無料枠を考えない。場所の検索は、付いてくる情報の分も足した1,000回で40ドル。AIは2026年12月の実績の平均）
  let us = null, usAt = 0, usN = 1, usOpen = '', usBusy = false;
  const cost = o => Object.keys(YEN).reduce((a, k) => a + (o[k] || 0) * YEN[k], 0), yenT = v => v <= 0 ? '0円' : v < 1 ? '1円未満' : '約' + n1(Math.round(v)) + '円', md = d => +d.slice(5, 7) + '/' + +d.slice(8), devN = { sp: 'スマホ', pc: 'PC' }, esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  function usersDraw(msg) {
    const bx = $('sxUsers');
    if (!us) { bx.innerHTML = `<div class="sx-note">${msg || '読み込んでいます…'}</div>` + (msg ? `<div class="sx-line sx-cl"><button type="button" class="set-save ghost" id="sxUsRe">読み直す</button></div>` : ''); return; }
    const from = jst(usN), G = new Map();   // 同じ名前の端末は、1人にまとめる
    us.people.forEach(p => { const id = p.kind + '|' + p.name, g = G.get(id) || { id, name: p.name, kind: p.kind, dev: [], seen: 0, ks: new Set(), iv: new Set(), sum: {}, days: {} }; g.dev.push(devN[p.dev] || ''); if (p.inv) g.iv.add(p.memo || (p.memo === '' ? 'メモなし' : '消した招待リンク')); g.seen = Math.max(g.seen, p.seen); g.ks.add(p.k); G.set(id, g); });
    us.rows.forEach(([d, k, c, n]) => { if (d < from) return; for (const g of G.values()) if (g.ks.has(k)) { g.sum[c] = (g.sum[c] || 0) + n; const o = g.days[d] || (g.days[d] = {}); o[c] = (o[c] || 0) + n; } });
    const L = [...G.values()].sort((a, b) => cost(b.sum) - cost(a.sum) || b.seen - a.seen), all = L.reduce((a, g) => a + cost(g.sum), 0);
    bx.innerHTML = `<div class="seg sx-cseg">${[[1, '今日'], [7, '7日間'], [30, '30日間']].map(([n, t]) => `<button type="button" data-n="${n}"${usN === n ? ' class="on"' : ''}>${t}</button>`).join('')}</div>`
      + `<div class="sx-lr sx-ut"><span>${L.length}人の合計</span><b>${yenT(all)}</b></div>`
      + (L.length ? L.map(g => { const ds = Object.keys(g.days).sort().reverse(), ks = Object.keys(USE_NAME).filter(k => g.sum[k]), op = usOpen === g.id && ds.length;
        return `<button type="button" class="sx-row sx-ur${op ? ' open' : ''}" data-u="${esc(g.id)}" aria-expanded="${!!op}"${ds.length ? '' : ' disabled'}><span class="sx-tx"><b>${esc(g.name)}${g.kind === 'owner' ? '<em>管理者の端末</em>' : ''}</b><small>${[...new Set(g.dev)].join('・')}${g.dev.length > 1 ? '（' + g.dev.length + '台）' : ''}・最後に使った日 ${md(jst(1, g.seen))}</small>${g.iv.size ? `<small class="sx-iv">招待リンク：${[...g.iv].map(esc).join('、')}</small>` : ''}<span class="sx-chips">${chips(g.sum) || '<span>この期間は使っていません</span>'}</span></span><span class="sx-n">${yenT(cost(g.sum))}</span></button>`
          + (op ? `<div class="sx-ug"><table><thead><tr><th>日</th>${ks.map(k => `<th>${USE_NAME[k]}</th>`).join('')}<th>費用</th></tr></thead><tbody>${ds.map(d => `<tr><th>${md(d)}</th>${ks.map(k => `<td>${g.days[d][k] ? n1(g.days[d][k]) : '–'}</td>`).join('')}<td>${yenT(cost(g.days[d]))}</td></tr>`).join('')}</tbody></table></div>` : ''); }).join('') : '<div class="sx-note">まだ届いていません。</div>')
      + `<div class="sx-line sx-cl"><button type="button" class="set-save ghost" id="sxUsRe"${usBusy ? ' disabled' : ''}>読み直す</button></div><div class="sx-note">${msg || '人を押すと、日ごとの回数が出ます。費用は、無料枠を考えない目安（税込み）で、人どうしを比べるためのものです。実際の請求の見込みは、上の「今月の費用」に出ます。記録は90日で消えます。'}</div>`;
  }
  const jst = (n, t = Date.now()) => new Date(t + 324e5 - (n - 1) * 864e5).toISOString().slice(0, 10);
  async function usersGet(force) {
    if (!window.tabiPass || usBusy || !force && Date.now() - usAt < 3e5) return;
    usBusy = true; let t = ''; const b = $('sxUsRe'); if (b) b.disabled = true;
    try { const r = await fetch(useApi() + '?days=30', { headers: { Authorization: tabiPass.auth() }, credentials: 'omit' });
      if (r.ok) { us = await r.json(); usAt = Date.now(); } else { t = r.status === 401 ? tabiPass.denied() : r.status === 503 ? '管理用の合言葉を中継サーバーに登録すると使えます。' : '読み込めませんでした。時間をおいて、もう一度押してください。'; if (r.status === 401) us = null; } } catch (e) { t = '通信できませんでした。'; }
    usBusy = false; usersDraw(t);
  }
  $('sxUsers').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'sxUsRe') usersGet(true); else if (b.dataset.n) { usN = +b.dataset.n; usersDraw(); } else if (b.dataset.u != null) { usOpen = usOpen === b.dataset.u ? '' : b.dataset.u; usersDraw(); } });

  // アプリの初期化：確認の画面を出し、「初期化する」を押したときだけ、印を付けて開き直す（消すのは開き直した直後。index-google.html の先頭）
  const KEYS = ['tabi_gmap_key', 'tabi_ai_key', 'tabi_ai_api', 'tabi_rakuten_id', 'tabi_ors_id', 'tabi_share_db'];
  const len = k => { try { const a = JSON.parse(ls(k) || '[]'); return Array.isArray(a) ? a.length : 0; } catch (e) { return 0; } };
  async function askReset() {
    let sets = 0; try { sets = (await getLayerSets()).length; } catch (e) { /* 件数だけなので出せなくてもよい */ }
    const routes = typeof savedRoutes !== 'undefined' ? savedRoutes.length : 0, hasKey = OWNER && KEYS.some(ls);
    const n = (v, u) => v ? `<em>${v}${u}</em>` : '';
    const o = document.createElement('div'); o.className = 'overlay open'; o.id = 'sxAsk'; o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'sxAskT');
    o.innerHTML = `<div class="modal" tabindex="-1"><span class="sx-ic red">${svg(IC.reset)}</span><b id="sxAskT">アプリを初期化しますか？</b><p>この端末に保存した次のものがすべて消えます。<strong>元には戻せません。</strong></p>
      <ul><li>保存したレイヤー${n(sets, '件')}</li><li>保存したピン${n(len('tabi_pins'), '個')}</li><li>保存したルート${n(routes, '本')}</li><li>移動の軌跡${n(len('tabi_tracks'), '本')}</li><li>マップの編集で置いたもの${n(len('tabi_edit_items'), '個')}</li><li>入力中のルート・お気に入り・検索の履歴</li><li>すべての設定（表示や費用の条件など）</li></ul>
      ${hasKey ? '<label class="sx-chk"><input type="checkbox" id="sxAskKey"><span>入力したAPIキーと管理者の表示も消す<small>外したままなら、キーは残ります</small></span></label>' : ''}
      <p class="sx-tip">残したいものがあるときは、先に「ほかの端末に引き継ぐ」でコードを発行しておくと、あとで受け取れます。</p>
      <div class="sx-btns"><button type="button" class="set-save ghost" data-no>やめる</button><button type="button" class="set-save sx-do" data-yes>初期化する</button></div></div>`;
    document.body.appendChild(o);
    const no = o.querySelector('[data-no]'), yes = o.querySelector('[data-yes]'), esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }, close = () => { o.remove(); document.removeEventListener('keydown', esc, true); };
    document.addEventListener('keydown', esc, true); no.onclick = close; o.addEventListener('click', e => { if (e.target === o) close(); }); o.firstElementChild.focus({ preventScroll: true });
    yes.onclick = () => {
      const all = !!(o.querySelector('#sxAskKey') || {}).checked; yes.disabled = no.disabled = true; yes.textContent = '初期化しています';
      try { localStorage.setItem('tabimap_reset', all ? 'all' : 'keep'); } catch (e) { close(); showStatus('初期化できませんでした。ブラウザの設定で保存が止められています', false); hideStatusLater(); return; }
      tabiFreeze(); setTimeout(() => { all ? location.replace(location.pathname) : location.reload(); }, 400);   // 少し待つ：別のタブにも知らせが届いてから
    };
  }
  $('sxReset').onclick = askReset;
  // 利用規約（ふつうの表示だけ）：本文は terms.js。はじめて押したときに読み込む
  $('sxTerms').onclick = () => {
    if (window.tabiTerms) { tabiTerms.open(); return; }
    const s = document.createElement('script'); s.src = 'terms.js?v=14'; s.onload = () => window.tabiTerms && tabiTerms.open(); s.onerror = () => { s.remove(); showStatus('利用規約を読み込めませんでした。通信を確かめてください', false); hideStatusLater(); }; document.head.appendChild(s);
  };
  if (window.__tabiReset) setTimeout(() => { showStatus('アプリを初期化しました', false); hideStatusLater(); }, 1200);

  function refresh() {
    document.querySelectorAll('#sxSv .sx-sv').forEach(w => { stDraw(w); const i = w.querySelector('input'); if (i) i.placeholder = w.dataset.c === '*' ? '専用キー（なくてもよい）' : w.dataset.c && inj(w.dataset.c) && !ls(w.dataset.k) ? '共通キーを使用中' : 'キーを貼り付け'; });   // *：キーがなくても使えるもの
    { const ok = abOn(), b = $('sxAb'); b.classList.toggle('on', abFlag); b.setAttribute('aria-checked', abFlag); $('sxRwCard').style.display = ok && !WORLD ? '' : 'none'; $('sxAppSec').style.display = ok && !FEST ? '' : 'none'; if (!ok) rwShow(false); if (window.railWatch) railWatch.chip(t => { $('sxRwN').textContent = t; }); }
    capEd = null; capDraw(); mineDraw(); if (PLAN === 'owner') { billDraw(); usersDraw(); linksDraw(); } if (PLAN === 'std') useDraw(); if (FREE) { freeDraw(); invDraw(); } $('sxAppCard').style.display = standalone() ? 'none' : '';
    const a = $('sxAdv'), on = typeof advSearch !== 'undefined' && !!advSearch; a.classList.toggle('on', on); a.setAttribute('aria-checked', on);
    if (typeof getLayerSets === 'function') getLayerSets().then(l => { $('sxLsN').textContent = l && l.length ? l.length + '件' : ''; }).catch(() => {});
    $('sxAcct').style.display = $('acctSec') && $('acctSec').style.display !== 'none' ? '' : 'none';
  }
  $('setBtn').addEventListener('click', () => { document.querySelectorAll('#sxSv .sx-sv.open').forEach(x => x.classList.remove('open')); refresh(); stCheck(); modal.scrollTop = 0; if (PLAN === 'owner') { billGet(); usersGet(); linksGet(); } });
  refresh();

  const css = document.createElement('style');
  css.textContent = `
#overlay.sx .modal,#sxAsk .modal{--accent:#3f5878;--accent-weak:rgba(63,88,120,.1);} html[data-theme="dark"] #overlay.sx .modal,html[data-theme="dark"] #sxAsk .modal{--accent:#a9bcd6;--accent-weak:rgba(169,188,214,.14);}
#overlay.sx .modal{max-width:392px;padding:16px 14px 18px;border-radius:22px;background:#f3f4f8;}
html[data-theme="dark"] #overlay.sx .modal{background:#1c1c1f;}
#overlay.sx .modal-h{position:sticky;top:-16px;z-index:3;margin:-16px -14px 6px;padding:16px 18px 8px;background:#f3f4f8;} html[data-theme="dark"] #overlay.sx .modal-h{background:#1c1c1f;} #overlay.sx .modal-h b{font-size:17px;}
#overlay.sx .sx-old{display:none!important;}
.sx-url{display:flex;align-items:stretch;} .sx-url+.sx-url{box-shadow:inset 0 .5px 0 var(--sep,var(--line));} .sx-url .sx-row{flex:1;min-width:0;}
.sx-cp{flex:none;display:flex;align-items:center;gap:4px;color:var(--accent);font-size:12.5px;font-weight:600;} .sx-cp .svgi{width:15px;height:15px;} .sx-cp em{font-style:normal;} .sx-url.done .sx-cp{color:var(--open);}
.sx-shr{flex:none;width:44px;border:none;background:none;color:var(--accent);cursor:pointer;display:flex;align-items:center;justify-content:center;} .sx-shr .svgi{width:19px;height:19px;}
.sx-ins{padding:0 14px 13px 14px;} .sx-ins ol{margin:0;padding:0;list-style:none;counter-reset:n;} .sx-ins li{display:flex;gap:9px;align-items:flex-start;font-size:13px;line-height:1.5;counter-increment:n;padding:4px 0;} .sx-ins li::before{content:counter(n);flex:none;width:20px;height:20px;border-radius:50%;background:var(--accent-weak);color:var(--accent);font-size:11.5px;font-weight:700;display:flex;align-items:center;justify-content:center;}
.sx-ins .svgi{display:inline-block;width:16px;height:16px;vertical-align:-3px;color:var(--accent);} .sx-ins p{margin:6px 0 0;font-size:11.5px;line-height:1.55;color:var(--muted);} #sxAppCard .sx-go{transition:transform .15s;} :is(#sxAppCard,#sxRwCard).open .sx-go{transform:rotate(90deg);}
.sx-sec+.sx-sec{margin-top:14px;}
.sx-h{display:flex;align-items:baseline;justify-content:space-between;margin:0 6px 5px;font-size:11.5px;font-weight:600;color:var(--muted);} .sx-h span{font-size:11px;font-weight:500;}
.sx-card{border-radius:12px;background:#fff;overflow:hidden;box-shadow:0 1px 2px rgba(20,30,60,.05);} html[data-theme="dark"] .sx-card{background:#2b2b2f;box-shadow:none;}
.sx-card+.sx-card{margin-top:8px;}
.sx-row{display:flex;align-items:center;gap:10px;width:100%;min-height:46px;padding:6px 11px;border:none;background:none;color:var(--fg);font:inherit;text-align:left;cursor:pointer;}
.sx-flat{cursor:default;} button.sx-row:active{background:var(--fill);}
.sx-ic{flex:none;width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#4d5a70;background:rgba(77,90,112,.09);} .sx-ic .svgi{width:17px;height:17px;} html[data-theme="dark"] .sx-ic{color:#b9c3d2;background:rgba(255,255,255,.07);}
.sx-ic.red,.sx-red .sx-ic{color:#a8483f;background:rgba(168,72,63,.09);} html[data-theme="dark"] :is(.sx-ic.red,.sx-red .sx-ic){color:#e59a92;background:rgba(229,154,146,.12);}
.sx-tx{flex:1;min-width:0;} .sx-tx b{display:block;font-size:13.5px;font-weight:600;line-height:1.3;} .sx-tx small{display:block;font-size:11px;line-height:1.4;color:var(--muted);}
.sx-go{flex:none;display:flex;color:var(--muted);opacity:.6;transition:transform .18s;} .sx-go .svgi{width:16px;height:16px;}
.sx-al{display:inline!important;margin-left:2px;font-size:11px!important;font-weight:600;}
.sx-n{flex:none;font-size:13px;color:var(--muted);}
.sx-apps{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}
.sx-app{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:9px 4px 8px;border-radius:12px;background:#fff;color:var(--fg);text-decoration:none;box-shadow:0 1px 2px rgba(20,30,60,.05);} html[data-theme="dark"] .sx-app{background:#2b2b2f;}
.sx-app .sx-ic{width:30px;height:30px;border-radius:9px;} .sx-app .sx-ic .svgi{width:19px;height:19px;} .sx-app b{font-size:12px;font-weight:600;}
.sx-app small{position:absolute;top:5px;right:5px;padding:0 5px;border-radius:99px;font-size:8.5px;line-height:14px;font-weight:600;color:var(--accent);background:var(--accent-weak);} .sx-app.on{box-shadow:0 0 0 1.5px var(--accent);}
.sx-duo{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:0 12px;}
.sx-half{display:flex;flex-direction:column;padding:9px;border-radius:10px;background:var(--fill);} .sx-half p{margin:0 0 8px;font-size:11.5px;line-height:1.4;color:var(--muted);flex:1;}
.sx-hh{display:flex;align-items:center;gap:5px;margin-bottom:5px;font-size:12.5px;font-weight:600;} .sx-hh .svgi{width:15px;height:15px;color:var(--accent);}
#sxIn{display:flex;flex-direction:column;justify-content:space-between;gap:7px;flex:1;}
html:not(.fest) #overlay.sx #sxPub .set-save,html:not(.fest) #overlay.sx #sxIn .set-save{width:100%;min-height:33px;margin:0;padding:0 8px;border-radius:9px;font-size:12.5px;}
html:not(.fest) body :is(#overlay.sx,#sxAsk) .set-save:not(.sx-do){background:rgba(63,88,120,.15) !important;color:var(--accent) !important;} html[data-theme="dark"]:not(.fest) body :is(#overlay.sx,#sxAsk) .set-save:not(.sx-do){background:rgba(169,188,214,.18) !important;}
html:not(.fest) #overlay.sx #shareCodeInput{flex:none;width:100%;height:33px;padding:0 10px;border:none;border-radius:10px;background:#fff;color:var(--fg);font-size:16px;letter-spacing:2px;text-align:center;box-sizing:border-box;} html[data-theme="dark"]:not(.fest) #overlay.sx #shareCodeInput{background:#1c1c1f;} #shareCodeInput::placeholder{font-size:12.5px;letter-spacing:0;}
#sxCode{padding:0 12px;} #sxCode .set-msg:empty{display:none;}
.sx-note{padding:8px 14px 12px;font-size:11.5px;line-height:1.5;color:var(--muted);}
.sx-sw{flex:none;position:relative;width:38px;height:23px;border-radius:99px;background:var(--fill-2,rgba(120,120,128,.24));transition:background .18s;} .sx-sw::after{content:"";position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .18s;} .on>.sx-sw{background:#4f7a68;} .on>.sx-sw::after{transform:translateX(15px);}
.sx-sv+.sx-sv,.sx-sv.open+.sx-sv{border-top:.5px solid var(--sep,var(--line));}
.sx-st{flex:none;padding:2px 8px;border-radius:99px;font-size:10.5px;font-weight:600;color:var(--muted);background:var(--fill);} .sx-st.ok{color:#3f6b59;background:rgba(79,122,104,.13);} .sx-st.err{color:#b3261e;background:rgba(179,38,30,.1);} .sx-st.wait{background:none;} html[data-theme="dark"] .sx-st.ok{color:#9fcab6;} html[data-theme="dark"] .sx-st.err{color:#ff8a80;background:rgba(255,138,128,.14);}
.sx-why{padding:2px 14px 0;font-size:12.5px;line-height:1.5;font-weight:600;color:var(--fg);} .sx-why:empty{display:none;}
.sx-lim{margin:0 12px 13px;padding:10px 12px 11px;border-radius:12px;background:var(--fill);} .sx-lh{margin-bottom:3px;font-size:11.5px;font-weight:600;color:var(--muted);} .sx-lr{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:6px 0;font-size:13px;} .sx-lr+.sx-lr{border-top:1px solid var(--line);} .sx-lr b{font-weight:600;text-align:right;font-variant-numeric:tabular-nums;} .sx-lr small{margin-left:8px;font-size:11.5px;font-weight:500;color:var(--muted);} .sx-lim p{margin:6px 0 0;font-size:11.5px;line-height:1.55;color:var(--muted);} .sx-lw{padding:5px 0;font-size:12.5px;color:var(--muted);}
.sx-cseg{margin:10px 12px 4px;} .sx-pseg{margin:0;} .sx-chips{display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:11.5px;color:var(--muted);} .sx-chips i{padding:2px 7px;border-radius:6px;background:var(--fill);color:var(--fg);font-style:normal;font-weight:600;font-variant-numeric:tabular-nums;} .sx-card>.sx-chips{padding:4px 14px 0;} .sx-chips b{font-size:12px;} .sx-tx .sx-chips{margin-top:5px;}
#sxUse .sx-line,#sxUsers .sx-line{padding-top:12px;} #sxFree .sx-lr{padding:10px 14px;} .sx-mini{min-height:44px;box-shadow:inset 0 .5px 0 var(--sep,var(--line));} .sx-ut{padding:8px 14px;} .sx-ut b{font-size:15px;} .sx-ur{align-items:flex-start;padding-top:9px;padding-bottom:9px;box-shadow:inset 0 .5px 0 var(--sep,var(--line));} .sx-ur:disabled{opacity:1;cursor:default;} .sx-ur em{margin-left:6px;padding:1px 5px;border-radius:4px;background:var(--fill);color:var(--muted);font-size:10px;font-style:normal;font-weight:600;} .sx-ur .sx-n{color:var(--fg);font-weight:700;font-variant-numeric:tabular-nums;}
.sx-bt{display:flex;gap:8px;padding:13px 14px 4px;} .sx-bt>div{flex:1;min-width:0;} .sx-bt small{display:block;font-size:11.5px;color:var(--muted);} .sx-bt b{display:block;font-size:21px;font-weight:700;line-height:1.35;font-variant-numeric:tabular-nums;} .sx-bt em{font-size:12.5px;font-style:normal;font-weight:500;color:var(--muted);} .sx-bp{padding:0 14px 8px;font-size:11.5px;color:var(--muted);font-variant-numeric:tabular-nums;} #sxBill .sx-bq{align-items:flex-start;padding:9px 14px;box-shadow:inset 0 .5px 0 var(--sep,var(--line));} .sx-bq .sx-n{white-space:nowrap;} .sx-bq .sx-n.v{color:var(--fg);font-weight:600;font-variant-numeric:tabular-nums;} .sx-bh{padding:9px 14px 5px;font-size:11.5px;font-weight:600;color:var(--muted);box-shadow:inset 0 .5px 0 var(--sep,var(--line));}
.sx-br{align-items:flex-start;padding:8px 14px;box-shadow:inset 0 .5px 0 var(--sep,var(--line));} .sx-br small{font-variant-numeric:tabular-nums;} .sx-br small i{font-style:normal;} .sx-br .sx-n{min-width:58px;text-align:right;color:var(--fg);font-weight:600;font-variant-numeric:tabular-nums;} .sx-bar{display:block;height:4px;margin-top:5px;border-radius:2px;background:var(--fill);overflow:hidden;} .sx-bar i{display:block;height:100%;border-radius:2px;background:var(--accent);opacity:.62;} .sx-bar.over i{opacity:1;}
.sx-br.pre .sx-n{font-weight:500;font-size:11.5px;color:var(--muted);padding-top:2px;} .sx-bd{padding:0 14px 11px;font-size:11.5px;line-height:1.55;color:var(--muted);} .sx-bd p{margin:5px 0 0;} .sx-bd dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:0;} .sx-bd dd{margin:0;color:var(--fg);overflow-wrap:anywhere;} #sxBill .sx-bz{padding-left:14px;} .sx-bz[aria-expanded=true] .sx-go{transform:rotate(90deg);} #sxBill .sx-line{padding-top:12px;} .sx-ba{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;}
.sx-ug{overflow-x:auto;padding:0 14px 10px;} .sx-ug table{width:100%;border-collapse:collapse;font-size:11.5px;font-variant-numeric:tabular-nums;} .sx-ug :is(th,td){padding:5px 6px;border-bottom:.5px solid var(--sep,var(--line));text-align:right;white-space:nowrap;font-weight:500;} .sx-ug thead th{color:var(--muted);font-size:10.5px;} .sx-ug tr>:first-child{text-align:left;} .sx-cr{display:flex;align-items:center;gap:6px;min-height:44px;padding:2px 12px;} .sx-cr+.sx-cr{box-shadow:inset 0 .5px 0 var(--sep,var(--line));} .sx-cr span{flex:1;min-width:0;} .sx-cr b{display:block;font-size:13.5px;font-weight:600;line-height:1.3;} .sx-cr small{font-size:11px;color:var(--muted);}
.sx-cr button{flex:none;width:32px;height:32px;border:none;border-radius:9px;background:var(--fill);color:var(--accent);font-size:17px;font-weight:600;line-height:1;cursor:pointer;} .sx-cr button:active{background:var(--fill-2,rgba(120,120,128,.24));} html:not(.fest) #overlay.sx .sx-cr input{flex:none;width:52px;height:32px;padding:0 2px;border:none;border-radius:9px;background:var(--fill);color:var(--fg);font-size:14px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums;-moz-appearance:textfield;appearance:textfield;box-sizing:border-box;} html.sp:not(.fest) #overlay.sx .sx-cr input{font-size:16px;} .sx-cr input::-webkit-inner-spin-button{display:none;}
.sx-lk{display:flex;align-items:center;gap:8px;padding:9px 10px 9px 14px;box-shadow:inset 0 .5px 0 var(--sep,var(--line));} .sx-lk .sx-tx{flex:1;min-width:0;} .sx-lk b{display:block;font-size:14px;overflow-wrap:anywhere;} .sx-lk small{display:block;color:var(--muted);font-size:11.5px;line-height:1.4;} .sx-lk em{margin-left:6px;padding:1px 5px;border-radius:5px;background:var(--fill);color:var(--muted);font-size:10px;font-style:normal;font-weight:600;white-space:nowrap;} .sx-lk.off b{color:var(--muted);}
.sx-lb{flex:none;display:flex;gap:5px;} :is(.sx-lb,.sx-mr) button{min-height:32px;padding:0 10px;border:none;border-radius:9px;background:var(--fill);color:var(--accent);font:inherit;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;} :is(.sx-lb .rd,.sx-mr button){color:#a8483f;} html[data-theme="dark"] :is(.sx-lb .rd,.sx-mr button){color:#e59a92;}
.sx-mx{flex:none;display:flex;align-items:center;gap:3px;color:var(--muted);font-size:12px;} html:not(.fest) #overlay.sx .sx-mx input{width:44px;min-width:0;height:38px;padding:0 2px;border:none;border-radius:10px;background:var(--fill);color:var(--fg);font-size:14px;text-align:center;-moz-appearance:textfield;} .sx-mx input::-webkit-inner-spin-button{display:none;}
#sxLinks .sx-line,#sxInv .sx-line{padding-top:12px;}
.sx-mh{margin:10px 14px 2px;padding-top:10px;border-top:.5px solid var(--sep,var(--line));font-size:12px;font-weight:600;color:var(--muted);} .sx-mr{display:flex;align-items:center;gap:9px;padding:4px 14px;} .sx-mr b{font-size:14px;letter-spacing:.06em;font-variant-numeric:tabular-nums;} .sx-mr small{flex:1;min-width:0;color:var(--muted);font-size:11.5px;} .sx-mr button:disabled{opacity:.5;} .sx-more{display:block;margin:2px 14px 4px;padding:6px 0;border:none;background:none;color:var(--accent);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;}
.sx-cl{margin-top:8px;} .sx-cl>.set-save:first-child{flex:1;} html:not(.fest) #overlay.sx .sx-cl .sx-inp input{padding-right:11px;}
.sx-ed{display:none;} .sx-sv.open .sx-ed{display:block;} .sx-sv.open .sx-go{transform:rotate(90deg);}
.sx-line{display:flex;gap:8px;padding:0 12px;} .sx-inp{position:relative;flex:1;min-width:0;}
html:not(.fest) #overlay.sx .sx-inp input{width:100%;height:38px;padding:0 36px 0 11px;border:none;border-radius:10px;background:var(--fill);color:var(--fg);font-size:14px;box-sizing:border-box;} html.sp:not(.fest) #overlay.sx .sx-inp input{font-size:16px;} .sx-inp input::placeholder{font-size:12.5px;}
.sx-mask{-webkit-text-security:disc;} .sx-mask:placeholder-shown{-webkit-text-security:none;}
.sx-eye{position:absolute;right:2px;top:2px;width:34px;height:34px;border:none;background:none;color:var(--muted);display:flex;align-items:center;justify-content:center;cursor:pointer;} .sx-eye .svgi{width:18px;height:18px;} .sx-eye.on{color:var(--accent);}
html:not(.fest) #overlay.sx .sx-line .set-save{width:auto;min-height:38px;margin:0;padding:0 16px;border-radius:10px;font-size:13.5px;}
#overlay.sx .sx-red b{color:#a8483f;} html[data-theme="dark"] #overlay.sx .sx-red b{color:#e59a92;}
#sxAsk{z-index:4100;} #sxAsk .modal{max-width:350px;padding:22px 20px 18px;} #sxAsk .modal>.sx-ic{width:44px;height:44px;border-radius:13px;margin:0 auto 10px;} #sxAsk .modal>.sx-ic .svgi{width:26px;height:26px;} #sxAsk .modal>b{display:block;text-align:center;font-size:17.5px;}
#sxAsk p{margin:8px 0 10px;font-size:13px;line-height:1.6;color:var(--fg);} #sxAsk p strong{color:#a8483f;} html[data-theme="dark"] #sxAsk p strong{color:#e59a92;} #sxAsk .sx-tip{margin:10px 2px 0;font-size:11.5px;color:var(--muted);}
#sxAsk ul{list-style:none;margin:0;padding:4px 14px;border-radius:13px;background:var(--fill);} #sxAsk li{display:flex;justify-content:space-between;gap:10px;padding:6.5px 0;font-size:13px;} #sxAsk li+li{border-top:.5px solid var(--sep,var(--line));} #sxAsk em{flex:none;font-style:normal;font-weight:600;}
#sxAsk .sx-chk{display:flex;gap:9px;align-items:flex-start;margin:11px 2px 0;font-size:13px;cursor:pointer;} #sxAsk .sx-chk input{width:18px;height:18px;margin:1px 0 0;accent-color:#a8483f;} #sxAsk .sx-chk small{display:block;font-size:11.5px;color:var(--muted);}
#sxAsk.dev .modal>.sx-ic{color:var(--accent);background:var(--accent-weak);} #sxAsk.dev .sx-chk{align-items:center;padding:11px 14px;margin:0;border-radius:13px;background:var(--fill);font-size:14px;font-weight:600;} #sxAsk.dev .sx-chk input{margin:0;accent-color:#3f5878;} html:not(.fest) body #sxAsk.dev .set-save.sx-do{background:#3f5878 !important;} #sxAsk.dev .set-save.sx-do:disabled{opacity:.4;cursor:default;}
#sxAsk .sx-btns{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:16px;} html:not(.fest) #sxAsk .sx-btns .set-save{margin:0;min-height:44px;font-size:14.5px;} html:not(.fest) body #sxAsk .set-save.sx-do{background:#b04a40 !important;color:#fff !important;} #sxAsk .modal:focus{outline:none;} #sxAsk .set-save:disabled{opacity:.6;}
#overlay.sx .sx-ed .set-msg{margin:7px 14px 0;font-size:12px;} #overlay.sx .sx-ed .set-msg:empty{display:none;}`;
  document.head.appendChild(css);
  window.settingsUi = { refresh, mine: () => mineDraw(), caps: () => $('sxCapSec').scrollIntoView({ block: 'center' }) };
})();
