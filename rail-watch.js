/* 遅延の案内（α ver.・ドライブ版）
   ・設定で登録した「最寄り駅」「よく使う路線」に遅れ・見合わせがあるときだけ、画面のいちばん上の黒帯（quake-live.js の帯の4行目）に流す
   ・運行情報は中継サーバー（transit-worker の /status）から。もとは公共交通オープンデータセンターのデータで、都営と東京メトロだけ
   ・登録した駅と路線は、この端末にだけ保存する。サーバーに送るのは路線の番号だけ
   ・データの決まり：情報の時刻を出す／期限（until）を過ぎた情報は消す／文は変えない */
(function () {
  'use strict';
  const API = 'https://tabimap-transit.festival-vehicle-tracking.workers.dev/api/v1/transit/status?lines=', K = 'tabi_rail_watch', AL = '<small class="tr-al">(α ver.)</small>';
  const $ = id => document.getElementById(id), esc = s => escapeHtml(s == null ? '' : s);
  // 記号：[サーバーでの番号, 名前, 線の色]。都営の色は東京都交通局の公開データ、ほかは OpenStreetMap
  const LN = {
    A: ['Toei.Asakusa', '都営浅草線', '#FF535F'], I: ['Toei.Mita', '都営三田線', '#0067B0'], S: ['Toei.Shinjuku', '都営新宿線', '#9FB01C'], E: ['Toei.Oedo', '都営大江戸線', '#CF3366'], SA: ['Toei.Arakawa', '都電荒川線', '#D85B81'], NT: ['Toei.NipporiToneri', '日暮里・舎人ライナー', '#d6409f'],
    G: ['TokyoMetro.Ginza', '銀座線', '#FF9500'], M: ['TokyoMetro.Marunouchi', '丸ノ内線', '#F62E36'], H: ['TokyoMetro.Hibiya', '日比谷線', '#B5B5AC'], T: ['TokyoMetro.Tozai', '東西線', '#009BBF'], C: ['TokyoMetro.Chiyoda', '千代田線', '#00A650'], Y: ['TokyoMetro.Yurakucho', '有楽町線', '#C1A470'], Z: ['TokyoMetro.Hanzomon', '半蔵門線', '#937CB9'], N: ['TokyoMetro.Namboku', '南北線', '#00AC9B'], F: ['TokyoMetro.Fukutoshin', '副都心線', '#9C5E31'],
  };
  const TOEI = ['A', 'I', 'S', 'E', 'SA', 'NT'], METRO = ['G', 'M', 'H', 'T', 'C', 'Y', 'Z', 'N', 'F'], isM = c => METRO.includes(c), byId = {}; for (const c in LN) byId[LN[c][0]] = c;
  // 駅：名前 読み 路線（都営の駅は東京都交通局・公共交通オープンデータ協議会のデータ CC BY 4.0、読みは stations.json と同じ直し方）
  const ST = '西馬込 にしまごめ A|馬込 まごめ A|中延 なかのぶ A|戸越 とごし A|五反田 ごたんだ A|高輪台 たかなわだい A|泉岳寺 せんがくじ A|三田 みた A,I|大門 だいもん A,E|新橋 しんばし A,G|東銀座 ひがしぎんざ A,H|宝町 たからちょ A|日本橋 にほんばし A,G,T|人形町 にんぎょちょ A,H|東日本橋 ひがしにほんばし A|浅草橋 あさくさばし A|蔵前 くらまえ A,E|浅草 あさくさ A,G|本所吾妻橋 ほんじょあずまばし A|押上 おしあげ A,Z|目黒 めぐろ I,N|白金台 しろかねだい I,N|白金高輪 しろかねたかなわ I,N|芝公園 しばこえん I|御成門 おなりもん I|内幸町 うちさいわいちょ I|日比谷 ひびや I,H,C|大手町 おてまち I,M,T,C,Z|神保町 じんぼちょ I,S,Z|水道橋 すいどばし I|春日 かすが I,E|白山 はくさん I|千石 せんごく I|巣鴨 すがも I|西巣鴨 にしすがも I|新板橋 しんいたばし I|板橋区役所前 いたばしくやくしょまえ I|板橋本町 いたばしほんちょ I|本蓮沼 もとはすぬま I|志村坂上 しむらさかうえ I|志村三丁目 しむらさんちょめ I|蓮根 はすね I|西台 にしだい I|高島平 たかしまだいら I|新高島平 しんたかしまだいら I|西高島平 にしたかしまだいら I|新宿 しんじゅく S,E,M|新宿三丁目 しんじゅくさんちょめ S,M,F|曙橋 あけぼのばし S|市ケ谷 いちがや S,Y,N|九段下 くだんした S,T,Z|小川町 おがわまち S|岩本町 いわもとちょ S|馬喰横山 ばくろよこやま S|浜町 はまちょ S|森下 もりした S,E|菊川 きくかわ S|住吉 すみよし S,Z|西大島 にしおじま S|大島 おじま S|東大島 ひがしおじま S|船堀 ふなぼり S|一之江 いちのえ S|瑞江 みずえ S|篠崎 しのざき S|本八幡 もとやわた S|都庁前 とちょまえ E|新宿西口 しんじゅくにしぐち E|東新宿 ひがししんじゅく E,F|若松河田 わかまつかわだ E|牛込柳町 うしごめやなぎちょ E|牛込神楽坂 うしごめかぐらざか E|飯田橋 いいだばし E,T,Y,N|本郷三丁目 ほんごさんちょめ E,M|上野御徒町 うえのかちまち E|新御徒町 しんおかちまち E|両国 りょごく E|清澄白河 きよすみしらかわ E,Z|門前仲町 もんぜんなかちょ E,T|月島 つきしま E,Y|勝どき かちどき E|築地市場 つきじしじょ E|汐留 しおどめ E|赤羽橋 あかばねばし E|麻布十番 あざぶじゅばん E,N|六本木 ろっぽんぎ E,H|青山一丁目 あおやまいっちょめ E,G,Z|国立競技場 こくりつきょぎじょ E|代々木 よよぎ E|西新宿五丁目 にししんじゅくごちょめ E|中野坂上 なかのさかうえ E,M|東中野 ひがしなかの E|中井 なかい E|落合南長崎 おちあいみなみながさき E|新江古田 しんえごた E|練馬 ねりま E|豊島園 としまえん E|練馬春日町 ねりまかすがちょ E|光が丘 ひかりがおか E|三ノ輪橋 みのわばし SA|荒川一中前 あらかわいっちゅまえ SA|荒川区役所前 あらかわくやくしょまえ SA|荒川二丁目 あらかわにちょめ SA|荒川七丁目 あらかわななちょめ SA|町屋駅前 まちやえきまえ SA|町屋二丁目 まちやにちょめ SA|東尾久三丁目 ひがしおぐさんちょめ SA|熊野前 くまのまえ SA,NT|宮ノ前 みやのまえ SA|小台 おだい SA|荒川遊園地前 あらかわゆえんちまえ SA|荒川車庫前 あらかわしゃこまえ SA|梶原 かじわら SA|栄町 さかえちょ SA|王子駅前 おじえきまえ SA|飛鳥山 あすかやま SA|滝野川一丁目 たきのがわいっちょめ SA|西ヶ原四丁目 にしがはらよんちょめ SA|新庚申塚 しんこしんずか SA|庚申塚 こしんずか SA|巣鴨新田 すがもしんでん SA|大塚駅前 おつかえきまえ SA|向原 むこはら SA|東池袋四丁目 ひがしいけぶくろよんちょめ SA|都電雑司ケ谷 とでんぞしがや SA|鬼子母神前 きしぼじんまえ SA|学習院下 がくしゅいんした SA|面影橋 おもかげばし SA|早稲田（都電） わせだ SA|日暮里 にっぽり NT|西日暮里 にしにっぽり NT,C|赤土小学校前 あかどしょがっこまえ NT|足立小台 あだちおだい NT|扇大橋 おぎおはし NT|高野 こや NT|江北 こほく NT|西新井大師西 にしあらいだいしにし NT|谷在家 やざいけ NT|舎人公園 とねりこえん NT|舎人 とねり NT|見沼代親水公園 みぬまだいしんすいこえん NT|渋谷 しぶや G,Z,F|表参道 おもてさんど G,C,Z|外苑前 がいえんまえ G|赤坂見附 あかさかみつけ G,M|溜池山王 ためいけさんの G,N|虎ノ門 とらのもん G|銀座 ぎんざ G,M,H|京橋 きょばし G|三越前 みつこしまえ G,Z|神田 かんだ G|末広町 すえひろちょ G|上野広小路 うえのひろこじ G|上野 うえの G,H|稲荷町 いなりちょ G|田原町 たわらまち G|荻窪 おぎくぼ M|南阿佐ケ谷 みなみあさがや M|新高円寺 しんこえんじ M|東高円寺 ひがしこえんじ M|新中野 しんなかの M|西新宿 にししんじゅく M|新宿御苑前 しんじゅくぎょえんまえ M|四谷三丁目 よつやさんちょめ M|四ツ谷 よつやえき M,N|国会議事堂前 こっかいぎじどまえ M,C|霞ケ関 かすみがせき M,H,C|東京 ときょ M|淡路町 あわじちょ M|御茶ノ水 おちゃのみず M|後楽園 こらくえん M,N|茗荷谷 みょがだに M|新大塚 しのつか M|池袋 いけぶくろ M,Y,F|中野新橋 なかのしんばし M|中野富士見町 なかのふじみちょ M|方南町 ほなんちょ M|中目黒 なかめぐろ H|恵比寿 えびす H|広尾 ひろ H|神谷町 かみやちょ H|虎ノ門ヒルズ とらのもんひるずえき H|築地 つきじ H|八丁堀 はっちょぼり H|茅場町 かやばちょ H,T|小伝馬町 こでんまちょ H|秋葉原 あきはばら H|仲御徒町 なかおかちまち H|入谷 いりや H|三ノ輪 みのわ H|南千住 みなみせんじゅ H|北千住 きたせんじゅ H,C|中野 なかの T|落合 おちあい T|高田馬場 たかだのばば T|早稲田 わせだ T|神楽坂 かぐらざか T|竹橋 たけばし T|木場 きば T|東陽町 とよちょ T|南砂町 みなみすなまち T|西葛西 にしかさい T|葛西 かさい T|浦安 うらやす T|南行徳 みなみぎょとく T|行徳 ぎょとく T|妙典 みょでん T|原木中山 ばらきなかやま T|西船橋 にしふなばし T|代々木上原 よよぎうえはら C|代々木公園 よよぎこえん C|明治神宮前 めいじじんぐまえはらじゅく C,F|乃木坂 のぎざか C|赤坂 あかさか C|二重橋前 にじゅばしまえまるのち C|新御茶ノ水 しんおちゃのみず C|湯島 ゆしま C|根津 ねず C|千駄木 せんだぎ C|町屋 まちや C|綾瀬 あやせ C|北綾瀬 きたあやせ C|和光市 わこし Y,F|地下鉄成増 ちかてつなります Y,F|地下鉄赤塚 ちかてつあかつか Y,F|平和台 へいわだい Y,F|氷川台 ひかわだい Y,F|小竹向原 こたけむかいはら Y,F|千川 せんかわ Y,F|要町 かなめちょ Y,F|東池袋 ひがしいけぶくろ Y|護国寺 ごこくじ Y|江戸川橋 えどがわばし Y|麹町 こじまち Y|永田町 ながたちょ Y,Z,N|桜田門 さくらだもん Y|有楽町 ゆらくちょ Y|銀座一丁目 ぎんざいっちょめ Y|新富町 しんとみちょ Y|豊洲 とよす Y|辰巳 たつみ Y|新木場 しんきば Y|半蔵門 はんぞもん Z|水天宮前 すいてんぐまえ Z|錦糸町 きんしちょ Z|六本木一丁目 ろっぽんぎいっちょめ N|東大前 とだいまえ N|本駒込 ほんこまごめ N|駒込 こまごめ N|西ケ原 にしがはら N|王子 おじ N|王子神谷 おじかみや N|志茂 しも N|赤羽岩淵 あかばねいわぶち N|雑司が谷 ぞしがや F|西早稲田 にしわせだ F|北参道 きたさんど F'.split('|').map(x => { const [n, y, l] = x.split(' '); return { n, y, l: l.split(','), k: nn(n) }; });
  function nn(s) { return String(s || '').normalize('NFKC').replace(/駅$/, '').replace(/[ヶケが]/g, 'ケ').replace(/[\s・〈<].*$/, '').toLowerCase(); }

  /* ---------- 登録 ---------- */
  const okS = s => ST.some(x => x.n === s), W = { s: [], l: [] };
  function load() { let o = {}; try { o = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) {} W.s = (Array.isArray(o.s) ? o.s : []).filter(okS).slice(0, 5); W.l = (Array.isArray(o.l) ? o.l : []).filter(c => typeof c === 'string' && Object.hasOwn(LN, c)); }
  const save = () => { try { localStorage.setItem(K, JSON.stringify(W)); } catch (e) {} };
  const codes = () => Object.keys(LN).filter(c => W.l.includes(c) || W.s.some(s => ST.find(x => x.n === s).l.includes(c)));
  const live = () => typeof abOn !== 'function' || abOn();
  load();

  /* ---------- 取り寄せ ---------- */
  let ready = { Toei: true, TokyoMetro: false }, cur = new Map(), nextAt = 0, busy = false, err = false, seq = 0, lastKey = '';
  async function poll(force) {
    const C = live() ? codes() : [], key = C.join();
    if (key !== lastKey) { lastKey = key; nextAt = 0; seq++; busy = false; }
    if (!C.length) { cur.clear(); err = false; paint(); return; }
    if (busy || document.visibilityState !== 'visible' || (!force && Date.now() < nextAt)) { paint(); return; }
    busy = true; const my = ++seq, ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000); paint();
    try {
      const r = await fetch(API + C.map(c => LN[c][0]).join(), { credentials: 'omit', referrerPolicy: 'strict-origin', signal: ac.signal }); if (!r.ok) throw 0; const j = await r.json(); if (my !== seq) return;
      ready = Object.assign({}, ready, j.ready); err = !!(j.failed || []).length;
      j.lines.forEach(x => { const c = byId[x.id]; if (!c) return; if (x.st !== 'na') cur.set(c, x); });   // いまの情報がないときは、前の情報を期限まで使う
      const u = Math.min(...[...cur.values()].map(x => Date.parse(x.until))) - Date.now();
      nextAt = Date.now() + Math.max(60e3, Math.min(240e3, Number.isFinite(u) ? u - 20e3 : 120e3));   // 期限が切れる前に取り直す（1〜4分ごと）
    } catch (e) { if (my !== seq) return; err = true; nextAt = Date.now() + 60e3; }
    finally { clearTimeout(tm); if (my === seq) busy = false; }
    paint();
  }
  const fresh = () => { const C = codes(); cur.forEach((x, c) => { if (!C.includes(c) || !(Date.parse(x.until) > Date.now())) cur.delete(c); }); };
  const hm = t => new Date(t).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tokyo' });
  const ng = () => codes().filter(c => cur.has(c) && cur.get(c).st === 'ng');

  /* ---------- 出す ---------- */
  let shown = '';
  function paint() {
    fresh(); const L = live() ? ng() : [];
    const h = L.length ? `<span class="qk-tag qk-dl">遅延の案内 <small>(α ver.)</small></span>` + L.map(c => { const x = cur.get(c); return `<span class="qk-it"><i class="qk-ln" style="background:${LN[c][2]}"></i><b>${LN[c][1]}</b>　<span class="qk-hot">${esc(x.label)}</span>　${esc(x.text)}<span class="qk-dim">（${hm(x.at)}時点）</span></span>`; }).join('') : '';
    if (h !== shown && window.quakeLive && quakeLive.setDelay) { const was = !!shown; shown = h; quakeLive.setDelay(h); if (was !== !!h && typeof updateMapOverlayInfo === 'function') try { updateMapOverlayInfo(); } catch (e) {} }
    now(); chip();
  }
  const CC = '<a href="https://creativecommons.org/licenses/by/4.0/deed.ja" target="_blank" rel="noopener">CC BY 4.0</a>';
  const attr = () => shown ? '運行情報: ' + [ng().some(c => !isM(c)) ? '東京都交通局・公共交通オープンデータ協議会（' + CC + '）' : '', ng().some(isM) ? '東京メトロ・公共交通オープンデータセンター' : ''].filter(Boolean).join('、') : '';

  /* ---------- 設定画面（settings-ui.js の行を開いたとき） ---------- */
  let box = null, onChip = null;
  const chip = () => { if (onChip) onChip(!live() ? '' : codes().length ? codes().length + '路線' : '未設定'); };
  const dot = c => `<i style="background:${LN[c][2]}"></i>`;
  function now() {
    const e = box && box.querySelector('.rw-now'); if (!e) return; const C = codes();
    e.innerHTML = !C.length ? '<div class="rw-no">駅か路線を登録すると、ここに今の状況が出ます。遅れがあるときは、画面のいちばん上にも流れます。</div>' : C.map(c => {
      const x = cur.get(c), wait = isM(c) && !ready.TokyoMetro, st = wait ? ['準備中', ''] : !x ? [busy ? '確認中' : err ? '確認できません' : '情報なし', ''] : x.st === 'ng' ? [x.label, 'ng'] : [isM(c) ? '平常どおり' : '15分以上の遅れなし', 'ok'];
      return `<div class="rw-st"><b>${dot(c)}${LN[c][1]}</b><em class="${st[1]}">${esc(st[0])}</em>${x && !wait ? `<small>${x.st === 'ng' ? esc(x.text) + '　' : ''}${hm(x.at)}時点</small>` : ''}</div>`; }).join('');
  }
  function regs() {
    const s = box.querySelector('.rw-ss'); s.innerHTML = W.s.map(n => { const x = ST.find(y => y.n === n); return `<span class="rw-chip">${x.l.map(dot).join('')}${esc(n)}<button type="button" data-rm="${esc(n)}" aria-label="${esc(n)}を外す">✕</button></span>`; }).join('');
    const q = box.querySelector('.rw-q'); q.disabled = W.s.length >= 5; q.placeholder = W.s.length >= 5 ? '登録できるのは5駅まで' : '駅の名前（ひらがなも可）';
    box.querySelectorAll('[data-ln]').forEach(b => { const c = b.dataset.ln, on = W.l.includes(c); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.disabled = isM(c) && !ready.TokyoMetro && !on; });
    box.querySelector('.rw-mt').textContent = ready.TokyoMetro ? '東京メトロ' : '東京メトロ（準備中）';
  }
  function find(q) {
    const k = nn(q), y = /^[ぁ-ゖァ-ヶー]+$/.test(String(q).normalize('NFKC').trim()) && window.transitSearch ? transitSearch._yomi(q) : ''; if (!k) return [];
    const B = [[], [], []]; ST.forEach(x => { if (W.s.includes(x.n)) return; if (x.k === k || (y && x.y === y)) B[0].push(x); else if (x.k.startsWith(k) || (y && x.y.startsWith(y))) B[1].push(x); else if (k.length > 1 && x.k.includes(k)) B[2].push(x); }); return B.flat().slice(0, 6);
  }
  function mount(el, cb) {
    onChip = cb || onChip; if (box === el) { regs(); poll(true); return; } box = el;
    const lb = C => C.map(c => `<button type="button" data-ln="${c}">${dot(c)}${LN[c][1].replace(/^都営/, '')}</button>`).join('');
    el.innerHTML = `<div class="rw-h">最寄り駅</div><div class="rw-ss"></div><input class="rw-q" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="最寄り駅をさがす"><div class="rw-sg"></div>
      <div class="rw-h">よく使う路線</div><div class="rw-g">都営</div><div class="rw-ls">${lb(TOEI)}</div><div class="rw-g rw-mt"></div><div class="rw-ls">${lb(METRO)}</div>
      <div class="rw-h">いまの運行情報</div><div class="rw-now"></div>
      <div class="rw-nt"><p>公共交通オープンデータセンターのデータを使っています。正確さは保証されません。お出かけの前に、各社の公式の案内（<a href="https://www.kotsu.metro.tokyo.jp/subway/schedule/" target="_blank" rel="noopener">都営</a>・<a href="https://www.tokyometro.jp/unkou/" target="_blank" rel="noopener">東京メトロ</a>）で確かめてください。</p><p>この案内について、鉄道会社へのお問い合わせはご遠慮ください。アプリについては <a href="https://github.com/ysnagaeiku-byte/tabi-map/issues" target="_blank" rel="noopener">開発者の窓口（GitHub）</a> へお願いします。</p><p>登録した駅と路線は、この端末にだけ保存します。都営の運行情報：東京都交通局・公共交通オープンデータ協議会（${CC}）</p></div>`;
    const q = el.querySelector('.rw-q'), sg = el.querySelector('.rw-sg');
    const list = () => { const v = q.value.trim(), L = find(v); sg.innerHTML = !v ? '' : L.length ? L.map(x => `<button type="button" data-st="${esc(x.n)}"><b>${esc(x.n)}</b><span>${x.l.map(c => dot(c) + LN[c][1]).join('　')}</span></button>`).join('') : '<div class="rw-no">都営・東京メトロの駅の中に見つかりません</div>'; };
    const add = n => { if (!n || W.s.includes(n) || W.s.length >= 5) return; W.s.push(n); q.value = ''; sg.innerHTML = ''; upd(); };
    const upd = () => { save(); regs(); poll(); };
    q.addEventListener('input', list); q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const L = find(q.value.trim()); if (L[0]) add(L[0].n); } });
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset; if (d.rm) { W.s = W.s.filter(x => x !== d.rm); upd(); } else if (d.st) add(d.st); else if (d.ln) { W.l = W.l.includes(d.ln) ? W.l.filter(x => x !== d.ln) : [...W.l, d.ln]; upd(); } });
    regs(); poll(true).then(regs);
  }

  const css = document.createElement('style');
  css.textContent = `
.rw-h{margin:14px 14px 6px;font-size:12.5px;font-weight:600;} .rw-h:first-child{margin-top:4px;} .rw-g{margin:0 14px 5px;font-size:11.5px;color:var(--muted);} .rw-ls+.rw-g{margin-top:9px;}
.rw-ss{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px;} .rw-ss:not(:empty){margin-bottom:8px;}
.rw-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 11px;border-radius:99px;background:var(--accent-weak);color:var(--accent);font-size:13px;font-weight:600;} .rw-chip button{width:26px;height:26px;border:none;background:none;color:inherit;font-size:12px;cursor:pointer;opacity:.8;}
#sxRwBox i{display:inline-block;flex:none;width:9px;height:9px;margin-right:5px;border-radius:50%;vertical-align:0;} .rw-chip i{margin-right:1px!important;}
html:not(.fest) #overlay.sx .rw-q{display:block;width:calc(100% - 24px);height:38px;margin:0 12px;padding:0 12px;border:none;border-radius:10px;background:var(--fill);color:var(--fg);font-size:14px;box-sizing:border-box;} html.sp:not(.fest) #overlay.sx .rw-q{font-size:16px;} .rw-q:disabled{opacity:.6;}
.rw-sg{margin:6px 12px 0;border-radius:11px;overflow:hidden;background:var(--fill);} .rw-sg button{display:block;width:100%;padding:8px 12px;border:none;background:none;color:var(--fg);font:inherit;text-align:left;cursor:pointer;} .rw-sg button+button{border-top:.5px solid var(--sep,var(--line));} .rw-sg b{display:block;font-size:13.5px;font-weight:600;} .rw-sg span{font-size:11px;color:var(--muted);}
.rw-ls{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px;} .rw-ls button{display:inline-flex;align-items:center;min-height:32px;padding:4px 11px;border:none;border-radius:99px;background:var(--fill);color:var(--fg);font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;} .rw-ls button.on{background:var(--accent);color:#fff;font-weight:600;} .rw-ls button.on i{box-shadow:0 0 0 1.5px #fff;} .rw-ls button:disabled{opacity:.45;cursor:not-allowed;}
.rw-now{margin:0 12px;padding:3px 12px;border-radius:12px;background:var(--fill);} .rw-st{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;padding:8px 0;font-size:13px;} .rw-st+.rw-st{border-top:.5px solid var(--sep,var(--line));} .rw-st b{flex:1;font-weight:600;} .rw-st small{flex-basis:100%;font-size:11.5px;line-height:1.55;color:var(--muted);}
.rw-st em{font-style:normal;font-size:12px;font-weight:600;color:var(--muted);} .rw-st em.ok{color:#1b7f3b;} .rw-st em.ng{padding:2px 8px;border-radius:99px;background:rgba(224,49,49,.13);color:#c92a2a;} html[data-theme="dark"] .rw-st em.ok{color:#5fdc82;} html[data-theme="dark"] .rw-st em.ng{color:#ff8787;}
.rw-no{padding:8px 0;font-size:12px;line-height:1.55;color:var(--muted);} .rw-sg .rw-no{padding:9px 12px;} .rw-nt{padding:10px 14px 13px;font-size:11px;line-height:1.6;color:var(--muted);} .rw-nt p{margin:0 0 5px;} .rw-nt a{color:var(--accent);}`;
  document.head.appendChild(css);

  window.railWatch = { mount, attr, sync() { poll(true); }, chip(cb) { onChip = cb; chip(); }, _s: () => ({ W, codes: codes(), cur: [...cur], ready, nextAt, shown }), _find: q => find(q).map(x => x.n) };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
  addEventListener('storage', e => { if (e.key === K) { load(); if (box) regs(); poll(); } });
  setInterval(() => poll(), 15000 + Math.round(Math.random() * 2000)); poll();
})();
