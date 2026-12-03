/* Подбор аналогов по фото: коллаж из 4 вариантов с кнопкой «Выбрать» и обучение на выборе пользователей.
   Одинаково в режиме API (сайт) и в артефакте:
   - фото: на сайте — медиабанк Maytoni (крупное превью), в артефакте — свои пакеты фото (assets, data/photos/assets.json),
     потому что артефакт не грузит картинки с чужих сайтов;
   - память выборов: в браузере (localStorage) + общая — база артефакта (db, коллекция picks) или /api/learn на сайте.
   ANALOGS.present({ reference, kind, tags, items:[{article, why}] }, { onChoose, onNone }) → { shown }
   ANALOGS.photo(article) → url (blob: или https:)
   ANALOGS.remembered(tags, kind) → [{ article, score, picks }] */
window.ANALOGS = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rub = v => v ? Math.round(v).toLocaleString('ru-RU') + ' ₽' : 'цена по запросу';
  // артефакт (или ?photos=bundle для проверки): фото из собственных пакетов
  const BUNDLE = /[?&]photos=bundle/.test(location.search) || !/vercel\.app$|^localhost$|^127\.|^$/.test(location.hostname);

  /* ---------- Фото ---------- */
  let PH = null; const bcache = {}, ucache = {};
  async function idx() {
    if (PH) return PH;
    try { PH = await (await fetch('data/photos/assets.json?v=' + (window.ASSET_V || ''))).json(); } catch (e) { PH = { bundles: [], f: {} }; }
    return PH;
  }
  async function bytes(b, off, len) {
    const url = PH.bundles[b];
    if (!bcache[b]) {      // сначала пробуем кусок (Range), если сервер отдаёт файл целиком — кешируем весь пакет
      try { const r = await fetch(url, { headers: { Range: `bytes=${off}-${off + len - 1}` } });
        if (r.status === 206) return await r.arrayBuffer();
        bcache[b] = r.arrayBuffer(); } catch (e) { bcache[b] = fetch(url).then(r => r.arrayBuffer()); }
    }
    const buf = await bcache[b]; return buf.slice(off, off + len);
  }
  async function photo(a) {
    if (ucache[a]) return ucache[a];
    const x = window.MT && MT.get(a);
    const I = await idx(), e = I.f[a];
    // сайт: те же фото 448 px лежат файлами в data/ph (превью медиабанка часто отвечают 502); нет своего — крупное фото медиабанка
    if (!BUNDLE) { const S = await phSet(); return ucache[a] = S.has(a) || e ? 'data/ph/' + String(a).replace(/[^A-Za-z0-9._-]/g, '_') + '.webp' : (x && MT.imgOf(x, { size: 'high' })) || null; }
    if (!e) return null;
    try { return ucache[a] = URL.createObjectURL(new Blob([await bytes(e[0], e[1], e[2])], { type: 'image/webp' })); } catch (er) { return null; }
  }

  /* ---------- Память выборов ---------- */
  const LKEY = 'maytoni_analog_picks_v1';
  const stem = w => w.length > 6 ? w.slice(0, 6) : w;
  const STOP = new Set(['из', 'на', 'с', 'со', 'и', 'для', 'по', 'под', 'в', 'от', 'odeon', 'light', 'crystal', 'lux', 'arlight', 'loft', 'design', 'designe', 'maytoni', 'светил', 'модель', 'model']);
  const toks = (tags, kind) => [...new Set([].concat(tags || [], kind ? [kind] : []).join(' ').toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter(w => w.length > 1).map(stem).filter(w => !STOP.has(w)))];
  const local = () => { try { return JSON.parse(localStorage.getItem(LKEY)) || []; } catch (e) { return []; } };
  let SHARED = [], sharedP = null, EXT = [];
  async function db() { try { return window.claude && claude.use ? await claude.use('db') : null; } catch (e) { return null; } }
  function loadShared() {
    if (sharedP) return sharedP;
    sharedP = (async () => {
      const out = [];
      const d = await db();
      if (d) { try { let last = Infinity;      // до 5000 последних выборов, страницами по 1000
        for (let k = 0; k < 5; k++) { let q = d.collection('picks').orderBy('t', 'desc').limit(1000); if (last !== Infinity) q = q.where('t', '<', last);
          const s = await Promise.race([q.get(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]); s.docs.forEach(x => out.push(x.data()));
          if (s.size < 1000) break; last = s.docs[s.docs.length - 1].data().t; } } catch (e) { } }
      else if (!BUNDLE) { try { const r = await fetch('/api/learn'); if (r.ok) (await r.json()).picks.forEach(p => out.push(p)); } catch (e) { } }
      // перенесённые выборы из другой базы (сайт ⇄ артефакт): data/picks-import.json — массив событий; повторы отсекаются по времени и составу
      try { const r = await fetch('data/picks-import.json?v=' + (window.ASSET_V || '')); if (r.ok) (await r.json()).forEach(e => e && e.shown && out.push(e)); } catch (e) { }
      // стартовые знания: аналоги, подобранные к товарам других производителей (data/ext-refs.json), — с меньшим весом, чем выбор людей
      try { const R = await (await fetch('data/ext-refs.json?v=' + (window.ASSET_V || ''))).json(); EXT = R;
        R.forEach(r => (r.seed || []).forEach((a, k) => out.push({ seed: true, w: 0.5 * (1 - k * 0.12), refArt: 'ext:' + r.id, ref: r.name, kind: r.kind, toks: toks([r.name, r.desc], r.kind), chosen: a, t: 0 }))); } catch (e) { }
      SHARED = out; return out;
    })();
    return sharedP;
  }
  async function record(ev) {
    ev.t = Date.now();
    try { const L = local(); L.push(ev); localStorage.setItem(LKEY, JSON.stringify(L.slice(-500))); } catch (e) { }
    SHARED.push(ev);
    const d = await db();
    if (d) { try { await d.collection('picks').add(ev); } catch (e) { } }
    else if (!BUNDLE) { try { await fetch('/api/learn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ev) }); } catch (e) { } }
  }
  /** Что пользователи выбирали для похожих запросов: выбор +сходство, «ничего не подошло» −0,3×сходство. */
  async function remembered(tags, kind, arts = []) {
    await loadShared();
    const q = toks(tags, kind); if (!q.length && !arts.length) return [];
    const A = new Set(arts);
    const seen = new Set(), score = {}, picks = {};
    for (const ev of [...local(), ...SHARED]) {
      const key = ev.t + '|' + ev.chosen + '|' + (ev.shown || []).join(',') + '|' + (ev.refArt || ''); if (seen.has(key)) continue; seen.add(key);
      const t = ev.toks || [], inter = t.filter(w => q.includes(w)).length, sim = inter / (Math.sqrt(t.length * q.length) || 1);   // косинусное сходство признаков
      // игра «Найди похожий»: пользователи сочли X похожим на образец — если образец среди кандидатов, X тоже близок (и наоборот)
      if (ev.chosen && ev.refArt && A.has(ev.refArt)) { score[ev.chosen] = (score[ev.chosen] || 0) + 0.6; picks[ev.chosen] = (picks[ev.chosen] || 0) + 1; }
      if (ev.chosen && ev.refArt && A.has(ev.chosen)) { score[ev.refArt] = (score[ev.refArt] || 0) + 0.4; }
      if (sim < 0.25) continue;
      // стартовые подборки — по лучшему совпадению (не суммой: иначе «побеждает» артикул, попавший во много подборок); выбор людей — суммой
      if (ev.chosen && ev.seed) score[ev.chosen] = Math.max(score[ev.chosen] || 0, sim * ev.w);
      else if (ev.chosen) { score[ev.chosen] = (score[ev.chosen] || 0) + sim; picks[ev.chosen] = (picks[ev.chosen] || 0) + 1; }
      if (ev.none) (ev.shown || []).forEach(a => { score[a] = (score[a] || 0) - 0.3 * sim; });
    }
    return Object.entries(score).filter(([a]) => !window.MT || MT.get(a)).map(([article, s]) => ({ article, score: +s.toFixed(2), picks: picks[article] || 0 })).sort((a, b) => b.score - a.score).slice(0, 8);
  }
  /** Порядок с учётом выбора пользователей: выбранное для похожего поднимается (сильно — на первое место). */
  async function rank(items, tags, kind) {
    const mem = await remembered(tags, kind, items.map(i => i.article)), ms = Object.fromEntries(mem.map(m => [m.article, m.score]));
    let list = items.slice();
    const top = mem.find(m => m.score >= 0.8 && m.picks > 0 && !list.some(i => i.article === m.article));
    if (top) list = [{ article: top.article, why: 'чаще всего выбирали пользователи для похожего запроса', mem: true }, ...list].slice(0, Math.max(4, items.length));
    list = list.map((it, i) => ({ it, k: i - 1.5 * (ms[it.article] || 0) })).sort((a, b) => a.k - b.k).map(x => x.it);
    return { list: list.slice(0, 4), mem };
  }

  /* ---------- Окно с вариантами ---------- */
  const CSS = `.mtan-ov{position:fixed;inset:0;background:rgba(12,12,14,.62);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;font:14px/1.4 Arial,sans-serif}
.mtan-box{background:#fff;color:#111;border-radius:12px;width:min(980px,96vw);max-height:94vh;overflow:auto;padding:16px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35)}
.mtan-h{display:flex;gap:10px;align-items:center;margin-bottom:10px;flex-wrap:wrap}.mtan-h b{font-size:17px}.mtan-h span{color:#666;font-size:13px;flex:1}
.mtan-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.mtan-c{border:1px solid #e3e0da;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;background:#faf9f7}
.mtan-im{height:min(27vh,340px);background:#fff;border-radius:8px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.mtan-ov .mtan-c{gap:4px;padding:8px}.mtan-n,.mtan-w{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mtan-im img{width:100%;height:100%;object-fit:contain}.mtan-im i{color:#999;font-style:normal}
.mtan-a{font-weight:700;font-size:15px}.mtan-n{color:#444;font-size:13px}.mtan-w{color:#7a6a4f;font-size:12px}
.mtan-row{display:flex;gap:8px;align-items:center;justify-content:space-between}.mtan-p{font-weight:700}
.mtan-b{border:0;border-radius:8px;background:#111;color:#fff;padding:8px 16px;font-size:14px;cursor:pointer;min-height:38px}.mtan-b:hover{background:#b08d57}
.mtan-gh{background:#fff;color:#111;border:1px solid #ccc}.mtan-gh:hover{background:#f2efe9;color:#111}
.mtan-f{display:flex;gap:10px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}
.mtan-one{display:flex;gap:12px;align-items:center;border:1px solid #e3e0da;border-radius:10px;padding:8px;background:#faf9f7;margin:4px 0}
.mtan-one .mtan-im{width:140px;height:140px;flex:none}
.mtan-in .mtan-im{height:auto;aspect-ratio:1/1}
@media(max-width:560px){.mtan-g{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.mtan-box{padding:10px}.mtan-b{padding:8px 10px}}`;
  function styleIn(doc) { if (!doc.getElementById('mtan-css')) { const s = doc.createElement('style'); s.id = 'mtan-css'; s.textContent = CSS; doc.head.appendChild(s); } }
  function topDoc() { try { if (window.parent !== window && window.parent.document && window.parent.document.body) return window.parent.document; } catch (e) { } return document; }
  const card = (it, x, i) => `<div class="mtan-c"><div class="mtan-im" data-ph="${esc(it.article)}"><i>фото загружается…</i></div>
    <div class="mtan-row"><span class="mtan-a">${i + 1}. ${esc(it.article)}</span><span class="mtan-p">${esc(rub(x && x.p))}</span></div>
    <div class="mtan-n">${esc((x && x.n || '').slice(0, 90))}</div>${it.why ? `<div class="mtan-w">${esc(it.why)}</div>` : ''}
    <button class="mtan-b" data-pick="${esc(it.article)}">Выбрать</button></div>`;
  async function fillPhotos(root) {
    await Promise.all([...root.querySelectorAll('[data-ph]')].map(async el => { const u = await photo(el.dataset.ph);
      el.innerHTML = u ? `<img alt="${esc(el.dataset.ph)}" src="${esc(u)}">` : '<i>нет фото</i>'; }));
  }
  /** chatEl — пузырёк в чате; окно поверх страницы, если в чате коллаж меньше четверти экрана. */
  async function present(req, opts = {}) {
    const items = (req.items || []).filter(i => i && i.article && (!window.MT || MT.get(i.article)));
    if (items.length < 2) return { error: 'нужно 4 артикула из каталога Maytoni' };
    const { list, mem } = await rank(items, req.tags, req.kind);
    const ev0 = { ref: String(req.reference || '').slice(0, 200), kind: req.kind || '', toks: toks(req.tags, req.kind), shown: list.map(i => i.article) };
    const chat = opts.chatEl, D = topDoc(), W = D.defaultView || window;
    const inlineSide = chat ? Math.min(((chat.closest('#msgs') || chat.parentElement || chat).clientWidth || 0) - 40, 760) : 0;
    // в чате — только если коллаж не меньше четверти экрана и целиком помещается по высоте окна чата; иначе окно поверх страницы
    const box = chat && (chat.closest('#msgs') || chat.parentElement), visH = box ? box.clientHeight : 0;
    const modal = !chat || inlineSide * inlineSide < 0.25 * W.innerWidth * W.innerHeight || inlineSide + 240 > visH;
    const html = `<div class="mtan-h"><b>Похожие светильники Maytoni</b><span>${esc(req.reference || '')}</span><button class="mtan-b mtan-gh" data-none>Ничего не подходит</button>${modal ? '<button class="mtan-b mtan-gh" data-close title="Закрыть">✕</button>' : ''}</div>
      <div class="mtan-g">${list.map((it, i) => card(it, window.MT && MT.get(it.article), i)).join('')}</div>`;
    let root;
    if (modal) { styleIn(D); root = D.createElement('div'); root.className = 'mtan-ov'; root.innerHTML = `<div class="mtan-box">${html}</div>`; D.body.appendChild(root); }
    else { styleIn(document); root = document.createElement('div'); root.className = 'mtan-in'; root.innerHTML = html; chat.appendChild(root); }
    if (chat && modal) chat.innerHTML = `<div class="mtan-one" style="justify-content:space-between"><span>Показал 4 варианта в окне: ${esc(list.map(i => i.article).join(', '))}</span><button class="mtan-b mtan-gh" data-reopen>Открыть окно</button></div>`;
    fillPhotos(root);
    const done = () => { if (modal) root.remove(); else root.innerHTML = ''; };
    const reopen = chat && chat.querySelector('[data-reopen]'); if (reopen) reopen.onclick = () => { if (!root.isConnected) D.body.appendChild(root); };
    root.addEventListener('click', async e => {
      const t = e.target;
      if (t === root && modal) { root.remove(); return; }
      if (t.closest('[data-close]')) { root.remove(); return; }
      const pick = t.closest('[data-pick]');
      if (pick) {
        const a = pick.dataset.pick, x = window.MT && MT.get(a); done();
        if (chat) { styleIn(document); chat.innerHTML = `<div class="mtan-one"><div class="mtan-im" data-ph="${esc(a)}"></div><div><div class="mtan-a">Выбрано: ${esc(a)}</div><div class="mtan-n">${esc((x && x.n) || '')}</div><div class="mtan-p">${esc(rub(x && x.p))}</div></div></div>`; fillPhotos(chat); }
        record(Object.assign({}, ev0, { chosen: a, pos: ev0.shown.indexOf(a) + 1 }));
        opts.onChoose && opts.onChoose(a, list);
        return;
      }
      if (t.closest('[data-none]')) {
        done(); if (chat) chat.innerHTML = `<div class="mtan-one">Не подошли: ${esc(ev0.shown.join(', '))}</div>`;
        record(Object.assign({}, ev0, { none: true }));
        opts.onNone && opts.onNone(ev0.shown);
      }
    });
    return { shown: list.map(i => i.article), window: modal ? 'окно поверх страницы' : 'в чате', remembered: mem.slice(0, 4) };
  }
  /** Что пользователи выбирали как похожее на артикул (игра и чат): [{article, votes}] */
  async function similarTo(a) {
    await loadShared(); const v = {}, seen = new Set();
    for (const ev of [...local(), ...SHARED]) {
      const key = ev.t + '|' + ev.chosen + '|' + (ev.shown || []).join(',') + '|' + (ev.refArt || ''); if (seen.has(key)) continue; seen.add(key);
      if (!ev.chosen) continue;
      if (ev.refArt === a) v[ev.chosen] = (v[ev.chosen] || 0) + 1;
      else if (ev.chosen === a && ev.refArt) v[ev.refArt] = (v[ev.refArt] || 0) + 1;
    }
    return Object.entries(v).map(([article, votes]) => ({ article, votes })).sort((x, y) => y.votes - x.votes).slice(0, 12);
  }
  /** Есть ли фото (в артефакте — в пакетах) — для отбора образцов игры */
  // сайт: список артикулов, у которых есть своё фото в data/ph (data/ph-list.json) — игра показывает только их, чтобы не было пустых карточек
  let PHS_ = null;
  async function phSet() { if (!PHS_) PHS_ = fetch('data/ph-list.json?v=' + (window.ASSET_V || '')).then(r => r.json()).then(L => new Set(L)).catch(() => new Set()); return PHS_; }
  async function photoSet() { if (!BUNDLE) { const S = await phSet(); if (S.size) return S; } const I = await idx(); return Object.keys(I.f).length ? new Set(Object.keys(I.f)) : null; }
  const extRefs = async () => { await loadShared(); return EXT; };
  return { present, photo, remembered, record, similarTo, photoSet, extRefs, BUNDLE, toks };
})();
