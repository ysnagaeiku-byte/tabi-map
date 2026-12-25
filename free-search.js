/* 無料版の地図（OpenStreetMap）を表示しているときの検索。
   Google Maps Platform の利用規約は、Google の検索・住所・経路の結果を Google 以外の地図と組み合わせることを禁じているので、
   無料版の地図では Google に問い合わせず、次のものだけを使う（切り替えは index-google.html の mapGate）。
   ・内蔵データ：駅、温泉街、スキー場、空港、IC・JCT
   ・Photon（komoot、OpenStreetMap のデータ）：施設の名前、種類ごとの検索
   ・国土地理院：住所、施設の名前、陸地かどうか
   返す形は、Google の検索結果のうちアプリが使う項目だけに合わせてある（営業時間・評価・写真はない） */
(function () {
  'use strict';
  const PHOTON = 'https://photon.komoot.io', GSI = 'https://msearch.gsi.go.jp/address-search/AddressSearch', GSI_REV = 'https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress', JP = '122,20,154,46';
  const nn = s => String(s || '').normalize('NFKC').toLowerCase().replace(/ヶ/g, 'ケ').replace(/[\s・･;,、()（）]/g, '');
  const km = (a, b) => Math.hypot((a.lat - b.lat) * 111.32, (a.lng - b.lng) * 111.32 * Math.cos(a.lat * Math.PI / 180));
  const memo = {}, once = (k, f) => memo[k] || (memo[k] = f().catch(e => { delete memo[k]; throw e; }));
  async function getJ(u) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
    try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  const soft = (p, d) => p.catch(() => d);

  /* ---------- 内蔵データ ---------- */
  const stations = () => once('st', async () => { const d = await getJ('stations.json?v=1'); return d.s.map(s => ({ n: s[0], k: nn(s[0]), p: d.p[s[2]], lat: s[3] / 1e4, lng: s[4] / 1e4 })); });
  const airports = () => once('ap', async () => (await getJ('flight-airports.json?v=2')).a.filter(a => a[4] > 20 && a[4] < 46 && a[5] > 122.9 && a[5] < 154 && a[3] < 8));
  const junctions = () => once('ic', async () => (await getJ('interchanges.json?v=1')).n);
  async function own(k) {
    const out = [], add = (n, sub, lat, lng, ty) => out.push({ n, sub, lat, lng, ty }), bare = k.replace(/駅$/, '');
    const [st, ap, ski] = await Promise.all([soft(stations(), []), /空港|飛行場/.test(k) || k.length > 1 ? soft(airports(), []) : [], k.length > 1 ? soft(skiLoad(), []) : []]);
    st.filter(s => s.k === bare).concat(bare.length > 1 ? st.filter(s => s.k !== bare && s.k.startsWith(bare)).slice(0, 4) : []).slice(0, 6).forEach(s => add(/駅$/.test(s.n) ? s.n : s.n + '駅', s.p, s.lat, s.lng, 'train_station'));
    if (k.length > 1) {
      ONSEN_GO.filter(o => nn(o.name).includes(k)).slice(0, 4).forEach(o => add(o.name, o.area + '・温泉街', o.lat, o.lng, 'tourist_attraction'));
      ski.filter(a => nn(a[0]).includes(k)).slice(0, 3).forEach(a => add(a[0], 'スキー場', a[1], a[2], 'tourist_attraction'));
      const q = k.replace(/(国際)?空港$/, ''); if (q) ap.filter(a => nn(a[1]).startsWith(q)).slice(0, 3).forEach(a => add(/空港$/.test(a[1]) ? a[1] : a[1] + '空港', a[2], a[4], a[5], 'airport'));
    }
    if (/(ic|jct|インター(チェンジ)?|ジャンクション)$/.test(k)) {
      const c = k.replace(/インター(チェンジ)?$/, 'ic').replace(/ジャンクション$/, 'jct');
      (await soft(junctions(), [])).filter(x => nn(x[0]) === c).slice(0, 2).forEach(x => add(x[0], '高速道路の出入口・分岐', x[1] / 1e4, x[2] / 1e4, 'point_of_interest'));
    }
    return out;
  }
  const prefNear = async p => { let b = '', d = 60; (await soft(stations(), [])).forEach(s => { const x = km(p, s); if (x < d) { d = x; b = s.p; } }); return b; };

  /* ---------- Photon ---------- */
  const MAIN = { aquarium: 1, attraction: 1, museum: 1, gallery: 1, theme_park: 1, zoo: 1, viewpoint: 1, place_of_worship: 1, tower: 1, castle: 1, peak: 1, hot_spring: 1, public_bath: 1, waterfall: 1 };
  function kind(p) {
    const k = p.osm_key, v = p.osm_value;
    if (v === 'station' || v === 'halt' || v === 'train_station') return 'train_station';
    if (k === 'aeroway') return 'airport';
    if (['hotel', 'guest_house', 'hostel', 'motel', 'chalet'].includes(v)) return 'lodging';
    if (['restaurant', 'fast_food', 'cafe', 'food_court'].includes(v)) return 'restaurant';
    if (v === 'fuel') return 'gas_station';
    if (v === 'mall' || v === 'department_store') return 'shopping_mall';
    if (v === 'park' || v === 'garden') return 'park';
    if (MAIN[v]) return 'tourist_attraction';
    if (v === 'convenience') return 'convenience_store';
    return 'point_of_interest';
  }
  const addr = p => { const a = []; [p.state, p.county, p.city, p.district, p.locality].forEach(x => { if (x && !a.includes(x)) a.push(x); }); return a.join(''); };
  // 道路の設備（バス停・信号・交差点など）は、行き先として探すことがまずないので出さない
  const junk = p => (p.osm_key === 'highway' && !/^(services|rest_area)$/.test(p.osm_value)) || p.osm_key === 'junction' || /^(bicycle_rental|vending_machine|toilets|waste_basket|bench|atm|taxi)$/.test(p.osm_value);
  const row = f => { const p = f.properties, c = f.geometry.coordinates; return { n: String(p.name || '').replace(/;/g, '・'), sub: addr(p), lat: c[1], lng: c[0], ty: kind(p), pk: p.osm_value === 'parking' }; };
  // 無料の公開サーバーなので、1件ずつ間をあけて聞く（続けて聞くと止められる）。待っている間に新しい検索が来たら、名前の検索は最後のものだけを聞く
  // 同じ問い合わせは覚えておき、つながらなかったときは1分間聞かない
  let line = Promise.resolve(), lastQ = 0, rest = 0; const seen = new Map();
  const photon = (path, o) => {
    const q = new URLSearchParams({ lang: 'default' }); Object.keys(o).forEach(k => [].concat(o[k]).forEach(v => { if (v != null) q.append(k, v); }));
    const u = PHOTON + path + '?' + q, my = path === '/api/' ? ++lastQ : 0; if (seen.has(u)) return Promise.resolve(seen.get(u).map(row));
    const p = line.then(async () => {
      if ((my && my !== lastQ) || Date.now() < rest) throw new Error('photon');
      let d; try { d = await getJ(u); } catch (e) { rest = Date.now() + 60000; throw e; }
      const L = (d.features || []).filter(f => f.properties && f.geometry && !junk(f.properties)); if (seen.size > 60) seen.clear(); seen.set(u, L); return L.map(row);
    });
    line = p.catch(() => {}).then(() => new Promise(r => setTimeout(r, 700))); return p;
  };

  /* ---------- 国土地理院 ---------- */
  const gsiMemo = new Map();
  function gsi(q) {
    if (!gsiMemo.has(q)) { if (gsiMemo.size > 30) gsiMemo.clear(); gsiMemo.set(q, getJ(GSI + '?q=' + encodeURIComponent(q)).then(a => (Array.isArray(a) ? a : []).map(x => ({ n: x.properties.title, src: x.properties.dataSource, lat: x.geometry.coordinates[1], lng: x.geometry.coordinates[0] }))).catch(e => { gsiMemo.delete(q); throw e; })); }
    return gsiMemo.get(q);
  }

  /* ---------- まとめ ---------- */
  const pairs = s => { const a = []; for (let i = 0; i < s.length - 1; i++) a.push(s.slice(i, i + 2)); return a; };
  function score(x, k) {   // 名前がどれだけ合っているか（合わないものは捨てる）
    const n = nn(x.n), b = pairs(k), t = n + nn(x.sub);
    let s = n === k || n === k + '駅' ? 100 : n.startsWith(k) ? 74 : n.includes(k) ? 64 : 0;
    if (!s) { const r = b.length ? b.filter(y => t.includes(y)).length / b.length : 0, m = b.length ? b.filter(y => n.includes(y)).length / b.length : 0; s = m >= .4 ? r * 60 : 0; }
    return s && s + ({ train_station: s === 100 ? 5 : -1, airport: 5, tourist_attraction: 4, lodging: 3, shopping_mall: 3, convenience_store: -2, restaurant: -1 }[x.ty] || 0) - (x.pk ? 30 : 0) - (/丁目$/.test(x.n) ? 6 : 0);
  }
  const place = x => ({ name: x.n, formatted_address: x.sub, vicinity: x.sub, types: [x.ty], geometry: { location: new google.maps.LatLng(x.lat, x.lng) }, _free: 1 });
  const ll = p => p && { lat: typeof p.lat === 'function' ? p.lat() : p.lat, lng: typeof p.lng === 'function' ? p.lng() : p.lng };

  async function text(req) {
    const q = String(req.query || '').trim(), c = ll(req.location), at = c ? { lat: c.lat.toFixed(3), lon: c.lng.toFixed(3), zoom: 8, location_bias_scale: .8 } : {};
    if (!q) return [];
    let bad = 0; const net = p => p.catch(() => { bad++; return []; });
    const sa = q.match(/^(\S+?)\s*(サービスエリア|パーキングエリア|[SPＳＰ][AＡ])/i);
    if (sa) { const r = await net(photon('/api/', { q: parseSapaKey(sa[1]).core, limit: 8, bbox: JP, osm_tag: ['highway:services', 'highway:rest_area'] })); if (r.length) return r.map(place); }
    const k = nn(q);
    const [a, b, g] = await Promise.all([own(k), k.length < 2 ? [] : net(photon('/api/', Object.assign({ q, limit: 15, bbox: JP }, at))), net(gsi(q))]);
    const G = g.filter(x => x.src && nn(x.n).includes(k)).slice(0, 6); for (const x of G) { x.sub = await prefNear(x); x.ty = /駅$/.test(x.n) ? 'train_station' : 'point_of_interest'; }
    let L = [...a, ...b, ...G].map((x, i) => ({ x, s: score(x, k) - i * .01 })).filter(o => o.x.n && o.s > 15).sort((p, r) => r.s - p.s).map(o => o.x);
    if (/駅$/.test(q)) { const s = L.filter(x => x.ty === 'train_station'); if (s.length) L = s; }
    const out = [], nm = x => nn(x.n).replace(/駅$/, '') + (x.ty === 'train_station' ? '駅' : ''); L.forEach(x => { if (!out.some(y => nm(y) === nm(x) && km(x, y) < 1.5)) out.push(x); });
    if (bad && !out.length) throw new Error('free-search');   // つながらなかった検索先があるときは「該当なし」にしない
    return out.slice(0, 10).map(place);
  }

  // 種類ごとの検索（地図の中心から近い順に50件まで）
  const TAGS = { parking: ['amenity:parking'], lodging: ['tourism:hotel', 'tourism:guest_house', 'tourism:hostel'], convenience_store: ['shop:convenience'], restaurant: ['amenity:restaurant', 'amenity:fast_food', 'amenity:cafe'], gas_station: ['amenity:fuel'],
    '温泉': ['amenity:public_bath', 'natural:hot_spring'], 'サービスエリア': ['highway:services', 'highway:rest_area'] };
  const NAMELESS = { parking: '駐車場', gas_station: 'ガソリンスタンド', '温泉': '温泉・銭湯' };
  async function nearby(req) {
    const key = req.type || req.keyword, tg = TAGS[key], B = req.bounds; if (!tg || !B) return [];
    const c = ll(B.getCenter()), r = Math.min(60, Math.max(.3, km(c, ll(B.getNorthEast()))));
    const L = await photon('/reverse', { lat: c.lat.toFixed(5), lon: c.lng.toFixed(5), radius: r.toFixed(2), limit: 50, osm_tag: tg });
    return L.filter(x => B.contains({ lat: x.lat, lng: x.lng })).map(x => { x.n = x.n || NAMELESS[key] || ''; return x; }).filter(x => x.n).map(place);
  }

  async function geocode(req) {
    if (req.location) {   // 陸地かどうか。つながらないときは止めずに通す
      const p = ll(req.location), r = await soft(getJ(GSI_REV + '?lat=' + p.lat.toFixed(5) + '&lon=' + p.lng.toFixed(5)), { results: {} });
      return r && r.results ? [{ types: ['country'], address_components: [{ types: ['country'] }], geometry: { location: new google.maps.LatLng(p.lat, p.lng) } }] : [];
    }
    const q = String(req.address || '').trim(), k = nn(q); if (!k) return [];
    const isAddr = /\d+[-‐−ー]\d+|丁目|番地|[都道府県市区町村郡].*\d/.test(q.normalize('NFKC')), out = [];
    (await gsi(q)).filter(x => !x.src && (isAddr || (/[都道府県市区町村郡]$/.test(k) && nn(x.n).endsWith(k)))).forEach(x => { if (out.length < 3 && !out.some(y => km(x, y) < .05)) out.push(x); });
    return out.map(x => ({ types: [/[\d０-９一二三四五六七八九十]+(丁目|番|号)/.test(x.n) ? 'street_address' : 'locality'], formatted_address: x.n, geometry: { location: new google.maps.LatLng(x.lat, x.lng) } }));
  }
  window.freeFind = { text, nearby, geocode, details: async () => [] };
})();
