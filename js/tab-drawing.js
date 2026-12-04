/* Вкладка «По чертежу»: лист PDF проекта → значки → количество по помещениям → КП.
   ЭУИ (розетки, выключатели): образцы берутся из экспликации механизмов, рамки — по значкам вплотную.
   Свет: образцы из условных обозначений; модель для каждого значка выбирается из каталога.
   Любое количество можно поправить вручную (пусто — авто). */
(function () {
  'use strict';
  const { $, esc } = MTUI;
  const el = document.querySelector('section[data-p="drw"]'); if (!el) return;
  let SC = 3;   // масштаб рендера листа: 3 px на pt (тонкие линии значков различимы); «чёткость ×2» — 6 px на pt (мелкие значки)
  const COLORS = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6', '#9a6324', '#469990', '#800000', '#808000', '#000075', '#bfef45', '#fabed4'];
  const st = { doc: null, page: 0, cv: null, ink: null, items: [], mode: 'eui', samples: [], dets: [], rooms: [], draft: null, hover: null, zones: null, walls: null, region: null, view: { s: 0.4, x: 0, y: 0 }, tool: 'pan', selSample: 0, selRoom: 0, hlRoom: -1, manual: {}, frameMan: {}, titles: [] };
  el.innerHTML = `
  <div class="card"><h3>1. Лист проекта</h3>
    <div class="row">
      <label class="b ghost" style="cursor:pointer">PDF / DWG проекта…<input type="file" id="dPdf" accept=".pdf,.dwg,.dxf" hidden></label>
      <label>Лист<select id="dPage" style="min-width:320px"><option value="">— загрузите PDF —</option></select></label>
      <label>Что считаем<select id="dMode"><option value="eui">розетки и выключатели (ЭУИ)</option><option value="light">светильники</option></select></label>
      <label title="Мелкие значки (лист крупного формата, масштаб 1:80–1:100) лучше различаются, если лист отрисовать крупнее. «Авто» — крупнее, когда значки в легенде совсем мелкие. Поиск при ×2 идёт дольше.">Чёткость<select id="dSharp"><option value="0">авто</option><option value="3">обычная</option><option value="6">×2 (мелкие значки)</option></select></label>
      <label title="Этаж этого листа. При «КП в ЭУИ Voltum» к названиям помещений добавится «1 этаж. »; этажи складываются в один КП отдельными строками.">Этаж<select id="dFloor"><option value="0">нет</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="-1">подвал</option><option value="-2">мансарда</option></select></label>
      <button class="b" id="dOpen">Открыть лист</button>
      <span class="mute" id="dMsg">Подойдёт план розеток и выключателей или план светильников (PDF, DWG или DXF). Образцы значков берутся из экспликации / условных обозначений на этом же листе.</span>
    </div></div>
  <div class="card" id="dWork" hidden>
    <div class="row" style="margin-bottom:6px;gap:6px">
      <b>Инструмент:</b>
      <button class="b sm" data-tool="pan" title="Перетаскивание листа, колесо — масштаб">✋ просмотр</button>
      <button class="b ghost sm" data-tool="sample" title="Обведите рамкой один значок — он станет образцом">▭ образец</button>
      <button class="b ghost sm" data-tool="more" title="Обведите ещё один значок той же позиции (выбранной в списке образцов) — он станет дополнительным образцом; затем «Найти ещё»">⊕ ещё образец</button>
      <button class="b ghost sm" data-tool="frame" title="Обведите рамкой значки ЭУИ, которые стоят в одной рамке (или один значок): рамка пересчитается на нужное число постов, прежние рамки этих значков уберутся">▣ рамка ЭУИ</button>
      <button class="b ghost sm" data-tool="add" title="Щелчок — добавить значок выбранного образца (если не нашёлся)">＋ значок</button>
      <button class="b ghost sm" data-tool="del" title="Щелчок по найденному значку — удалить (ложное срабатывание)">✕ значок</button>
      <button class="b ghost sm" data-tool="retype" title="Щелчок по найденному значку — перенести его в позицию, выбранную в списке образцов">⇄ тип</button>
      <button class="b ghost sm" data-tool="room" title="Щелчок — поставить метку выбранного помещения">⌖ помещение</button>
      <button class="b ghost sm" data-tool="poly" title="Границы выбранного помещения замкнутой линией: щелчки по углам, замкнуть — щелчок по первой точке, двойной щелчок или Enter; Esc — отмена. Всё внутри относится к этому помещению, у соседних эта часть вычитается">▱ границы линией</button>
      <button class="b ghost sm" data-tool="rbox" title="Границы выбранного помещения прямоугольной областью">▭ границы областью</button>
      <button class="b ghost sm" data-tool="region" title="Рамка — где искать (по умолчанию весь план без штампа и таблиц)">◫ область</button>
      <span style="flex:1"></span>
      <label style="flex-direction:row;align-items:center;gap:4px">точность <input type="range" id="dThr" min="0.5" max="0.95" step="0.01" value="0.72" style="width:110px;padding:0"><span id="dThrV">0.72</span></label>
      <button class="b" id="dFind">Найти значки</button>
      <button class="b ghost sm" id="dMore" title="Искать по дополнительным образцам выбранной позиции и добавить к уже найденному (ничего не сбрасывает)">Найти ещё</button>
      <button class="b ghost sm" id="dPdfOut" title="Скачать лист с отметками найденных значков и рамок ЭУИ">⬇ PDF с разметкой</button>
      <button class="b ghost sm" id="dZoomFit" title="Вписать лист">⤢</button>
      <button class="b ghost sm" id="dFull" title="На весь экран: лист, инструменты и образцы; рядом можно открыть второй лист (экспликацию)">⛶ на весь экран</button>
    </div>
    <div class="row drw-fullbar" style="gap:6px;margin-bottom:6px" hidden>
      <label style="flex-direction:row;align-items:center;gap:6px">Лист рядом <select id="dPage2" style="max-width:340px"><option value="">— нет —</option></select></label>
      <button class="b ghost sm" id="dPanel" title="Скрыть/показать панель образцов">⟩ панель</button>
      <span class="mute" style="font-size:12px">Колесо — масштаб, перетаскивание — сдвиг; Esc — выйти.</span>
      <span style="flex:1"></span><button class="b sm" id="dFullX">✕ свернуть</button>
    </div>
    <div id="dNext" class="drw-next" hidden></div>
    <div class="drw-grid" style="display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:10px">
      <div class="drw-pane2" style="position:relative" hidden><canvas id="dCv2" style="width:100%;height:68vh;border:1px solid var(--line);border-radius:8px;background:#fff;cursor:grab;touch-action:none"></canvas><div class="mute" id="dCv2T" style="position:absolute;left:8px;top:6px;background:rgba(255,255,255,.9);padding:2px 6px;border-radius:6px;font-size:12px"></div></div>
      <div style="position:relative" class="drw-main"><canvas id="dCv" style="width:100%;height:68vh;border:1px solid var(--line);border-radius:8px;background:#fff;cursor:grab;touch-action:none"></canvas>
        <div id="dProg" class="mute" style="position:absolute;left:10px;bottom:8px;background:rgba(255,255,255,.9);padding:3px 8px;border-radius:6px" hidden></div></div>
      <div class="drw-side" style="max-height:68vh;overflow:auto">
        <b>Образцы значков</b><div id="dSamples" class="mute" style="font-size:13px">—</div>
        <b style="display:block;margin-top:10px">Помещения</b>
        <div class="row" style="gap:4px;margin:4px 0"><button class="b ghost sm" id="dRoomAdd">+ помещение</button><button class="b ghost sm" id="dRoomAuto">из экспликации помещений</button></div>
        <div id="dRooms" class="mute" style="font-size:13px">—</div>
      </div>
    </div>
  </div>
  <div class="card" id="dGroups" hidden></div>
  <div id="dOut"></div>`;
  const cv = $('#dCv'), ctx = cv.getContext('2d');
  const setMsg = t => { $('#dMsg').textContent = t; };
  const prog = t => { const p = $('#dProg'); p.hidden = !t; p.textContent = t || ''; };

  /* ---------- загрузка ---------- */
  $('#dPdf').onchange = async e => { const f = e.target.files[0]; if (!f) return; SAVE.file(f); await loadFile(f); };
  async function loadFile(f) {
    st.fileName = f.name;
    if (/\.(dwg|dxf)$/i.test(f.name)) { await openDwg(f); return; }
    st.dwg = null;
    setMsg('Читаю PDF…');
    try {
      st.doc = await SYM.open(f); st.titles = [];
      let bestE = 0, bestL = 0;
      for (let i = 1; i <= st.doc.numPages; i++) {
        const { items } = await SYM.pageItems(st.doc, i, 1), all = items.map(x => x.s).join(' ');
        // название листа: «План … (N этаж)»; иначе — короткая строка «План …» из штампа («План электрики. Выключатели»); иначе — самый крупный текст
        const plan = items.find(x => /^План\s/i.test(x.s) && x.s.length < 90);
        const t = (all.match(/План.{5,110}?(?:\(\d\s*этаж\)|\d-го этажа)/i) || [plan ? plan.s : SYM.title(items)])[0].slice(0, 110);
        const sheetList = /ведомост[а-я]*\s+(чертеж|листов)|состав\s+проекта|содержание/i.test(all) && (all.match(/План\s/gi) || []).length > 3;   // ведомость листов — не план
        const kind = sheetList ? '' : plan && /розет|выключат|электроустан|ЭУИ/i.test(plan.s) ? 'eui' : plan && /освещени|светильник/i.test(plan.s) ? 'light' : /экспликац[а-я]*\s+механизм|электроустановочн[а-я]*\s+оборудован|план[а-я ,.]{0,40}розет/i.test(all) ? 'eui' : /расстановки\s+светильник|привязки\s+осветит|план\s+освещени|осветительн[а-я]*\s+прибор/i.test(all) ? 'light' : /экспликац[а-я]*\s+помещени/i.test(all) ? 'rooms' : '';
        const pf = all.match(/план[^.]{0,140}?(?:\d\s*[-–]?\s*(?:го|й)?\s*этаж|(?:перв|втор|трет|четв)[а-я]*\s+этаж)/i);
        st.titles.push({ n: i, t, kind, floor: SYM.floorOf(t) || (pf ? SYM.floorOf(pf[0]) : 0) });
        if (kind === 'eui' && !bestE) bestE = i; if (kind === 'light' && !bestL) bestL = i;
        if (i % 10 === 0) setMsg(`Читаю листы: ${i} из ${st.doc.numPages}…`);
      }
      $('#dPage').innerHTML = st.titles.map(p => `<option value="${p.n}">${p.n}. ${esc(p.t || 'без названия')}${p.kind === 'eui' ? ' — ЭУИ' : p.kind === 'light' ? ' — свет' : ''}</option>`).join('');
      const pick = st.mode === 'light' && bestL ? bestL : bestE || bestL || 1; $('#dPage').value = pick;
      $('#dMode').value = st.titles[pick - 1].kind === 'light' ? 'light' : 'eui';
      setMsg(`Листов: ${st.doc.numPages}. Выбран лист ${pick}. Нажмите «Открыть лист».`);
    } catch (err) { setMsg('Не удалось прочитать PDF: ' + err.message); }
  }
  /* ---------- сохранение работы: файл и всё найденное/исправленное переживают обновление страницы ----------
     IndexedDB maytoni_drw: file — последний открытый PDF/DWG, state — лист, образцы, значки, правки, помещения, рамки. */
  const SAVE = (() => {
    const open = () => new Promise((ok, no) => { const r = indexedDB.open('maytoni_drw', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const put = async (k, v) => { try { const d = await open(); await new Promise((ok, no) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); d.close(); } catch (e) { } };
    const get = async k => { try { const d = await open(); const v = await new Promise((ok, no) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); d.close(); return v; } catch (e) { return null; } };
    const del = async () => { try { const d = await open(); await new Promise(ok => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = ok; t.onerror = ok; }); d.close(); } catch (e) { } };
    let last = '', busy = false;
    const snap = () => {
      if (!st.cv || !st.fileName || st.restoring) return null;
      const sm = st.samples.map(q => { const o = {}; for (const k in q) if (!/^(g|_)/.test(k) && k !== 'extra') o[k] = q[k]; o.extra = (q.extra || []).map(e => ({ bb: e.bb, used: e.used, man: e.man })); return o; });
      const dets = st.dets.map(d => { const o = Object.assign({}, d); delete o.room; return o; });
      return { v: 1, file: st.fileName, page: st.page, mode: st.mode, region: st.region, samples: sm, dets, rejected: st.rejected || [], manual: st.manual, frameMan: st.frameMan, rooms: st.rooms, learnSent: [...(st.learnSent || [])], t: Date.now() };
    };
    async function tick() { if (busy) return; const o = snap(); if (!o) return; const j = JSON.stringify(Object.assign({}, o, { t: 0 })); if (j === last) return; busy = true; last = j; await put('state', o); busy = false; }
    setInterval(tick, 3000); addEventListener('beforeunload', () => { tick(); });
    return { file: f => { last = ''; put('file', { name: f.name, blob: f, t: Date.now() }); put('state', null); }, get, del, tick, reset: () => { last = ''; } };
  })();
  window.DRAWING_SAVE = SAVE;
  /** Вернуть работу после обновления страницы: открыть тот же файл и лист, подставить образцы, значки, правки и помещения. */
  async function restore() {
    if (st.fileName) return;   // пользователь уже открыл файл сам
    const [F, S] = await Promise.all([SAVE.get('file'), SAVE.get('state')]); if (!F || !F.blob || st.fileName) return;
    st.restoring = true;
    try {
      const f = new File([F.blob], F.name, { type: F.blob.type || 'application/pdf' });
      setMsg(`Восстанавливаю «${F.name}»…`); await loadFile(f);
      if (!S || S.file !== F.name || !S.page) { setMsg(`Открыт прежний файл «${F.name}». Выберите лист и нажмите «Открыть лист».`); return; }
      $('#dPage').value = S.page; $('#dMode').value = S.mode || 'eui'; await $('#dOpen').onclick();
      st.samples = S.samples.map(q => { const c = SYM.cut(st.ink, q.bb); const o = Object.assign({}, q, { g: c.g, w: c.w, h: c.h }); o.extra = (q.extra || []).map(e => { const ce = SYM.cut(st.ink, e.bb); return Object.assign({}, e, { g: ce.g, w: ce.w, h: ce.h }); }); return o; });
      st.dets = S.dets || []; st.rejected = S.rejected || []; st.manual = S.manual || {}; st.frameMan = S.frameMan || {}; if (S.region) st.region = S.region;
      if (S.rooms && S.rooms.length) st.rooms = S.rooms; st.learnSent = new Set(S.learnSent || []);
      rebuildZones(); assignRooms(); drawRooms(); drawSamples(); drawGroups(); draw(); results();
      setMsg(`Работа восстановлена: «${F.name}», лист ${S.page}, значков ${st.dets.length}${st.rejected.length ? `, удалённых вами ${st.rejected.length}` : ''}. Сохраняется сама; новый файл — кнопкой выше.`);
    } catch (e) { setMsg('Не удалось восстановить прошлую работу: ' + e.message + '. Откройте файл заново.'); }
    finally { st.restoring = false; SAVE.reset(); }
  }
  /** DWG/DXF: один лист — пространство модели. Значки берутся из объектов чертежа (блоки, индексы DIALux), картинка — для проверки. */
  async function openDwg(f) {
    setMsg('Загружаю модуль чтения DWG (первый раз ~8 МБ)…');
    try { await DWG.lib(); setMsg('Читаю ' + f.name + '…'); await new Promise(r => setTimeout(r, 30));
      const db = await DWG.open(f); st.dwg = DWG.prepare(db, f.name); st.doc = null;
      const all = st.dwg.F.texts.map(t => t.s).join(' '), dl = st.dwg.F.texts.some(t => /LUMKEY/i.test(t.L));
      const kind = dl || /светильник|освещени|lum/i.test(all) && !/розет|выключ/i.test(all) ? 'light' : /розет|выключ/i.test(all) ? 'eui' : 'light';
      st.titles = [{ n: 1, t: `${f.name} — модель${dl ? ' (экспорт DIALux)' : ''}`, kind, floor: SYM.floorOf(all.slice(0, 2000)) || 0 }];
      $('#dPage').innerHTML = `<option value="1">${esc(st.titles[0].t)}</option>`; $('#dPage').value = 1; $('#dMode').value = kind;
      setMsg(`DWG прочитан: линий ${st.dwg.F.lines.length}, текстов ${st.dwg.F.texts.length}, вставок блоков ${st.dwg.F.inserts.length}${st.dwg.F.truncated ? ' (чертёж очень большой — показана часть)' : ''}. Нажмите «Открыть лист».`);
    } catch (err) { st.dwg = null; setMsg('Не удалось прочитать DWG: ' + err.message + '. Попробуйте сохранить файл в AutoCAD как DXF или PDF.'); }
  }
  /** Картинка листа в масштабе scale (px на pt для PDF; для DWG — относительно базового масштаба). */
  const renderPage = scale => st.dwg ? Promise.resolve(DWG.render(st.dwg, scale / SC)) : SYM.render(st.doc, st.page, scale);
  $('#dPage').onchange = () => { const p = st.titles[+$('#dPage').value - 1]; if (p && (p.kind === 'eui' || p.kind === 'light')) $('#dMode').value = p.kind; };
  $('#dOpen').onclick = async () => {
    if (!st.doc && !st.dwg) { setMsg('Сначала загрузите PDF или DWG.'); return; }
    const again = st._sharpAgain; st._sharpAgain = false;
    if (!again) snapSheet();   // найденное на прежнем листе — для общих рамок (розетки на одном листе, выключатели на другом)
    const shv = +$('#dSharp').value; if (!again) SC = st.dwg ? 3 : shv || 3;
    st.page = +$('#dPage').value; st.mode = $('#dMode').value; setMsg(SC > 3 ? 'Открываю лист в высокой чёткости…' : 'Открываю лист…'); await new Promise(r => setTimeout(r, 20));
    st.cv = await renderPage(SC); st.ink = SYM.ink(st.cv);
    const pi = st.dwg ? { items: DWG.items(st.dwg), W: st.cv.width } : await SYM.pageItems(st.doc, st.page, SC); st.items = pi.items;
    st.hlRoom = -1; st.roomMap = null;
    st.samples = []; st.dets = []; st.rgb = null; st.manual = {}; st.frameMan = {}; st.region = null; st.walls = null; st.zones = null;
    // образцы из экспликации / условных обозначений
    let lg = SYM.legendRows(st.items, pi.W); st.legendFrom = 0; st.W0 = st.cv.width;
    // своей легенды нет (дизайнеры часто кладут условные обозначения на соседний лист) — взять с другого листа: только строки своего вида (ЭУИ или свет)
    if (!st.dwg && lg.rows.filter(r => r.label.length <= 60 && (kindRx('eui').test(r.label) || kindRx('light').test(r.label))).length < 2) {   /* примечания длинные — не позиции */ const o = await legendFromOther(); if (o) lg = o; }
    st.frameLbl = SYM.frameLabels(st.items);
    st.panelX = lg.panelX;
    { // режим листа — по строкам легенды («План освещения с привязкой к выключателям» с легендой из одних выключателей — это ЭУИ, и наоборот)
      const E = /розет|выключ|переключ|рамк|терморег|диммер|датчик|RJ|HDMI|USB/i, L = /светил|люстр|бра\b|подвес|спот|трек|лент|прожект|лампа/i;
      const ne = lg.rows.filter(r => E.test(r.label) && !L.test(r.label)).length, nl = lg.rows.filter(r => L.test(r.label) && !E.test(r.label)).length;
      const m = ne >= 2 && ne > nl * 2 ? 'eui' : nl >= 2 && nl > ne * 2 ? 'light' : st.mode; if (m !== st.mode) { st.mode = m; $('#dMode').value = m; } }
    for (const r of lg.rows) {
      const icon0 = Object.assign({}, r.icon);
      // высота ячейки — по линиям таблицы над и под подписью (строки бывают в 2–3 строки текста)
      { const x0 = Math.max(0, Math.round(r.icon.x0)), x1 = Math.min(st.ink.w - 1, Math.round(r.icon.x1)), full = y => { let c = 0; for (let x = x0; x <= x1; x++) c += st.ink.g[y * st.ink.w + x] > 0.3; return c > (x1 - x0 + 1) * 0.6; };
        let up = -1, dn = -1; for (let y = Math.round(r.y - r.h * 0.3); y > r.y - r.h * 5 && y > 0; y--) if (full(y)) { up = y; break; }
        for (let y = Math.round(r.y + r.h * 0.1); y < r.y + r.h * 6 && y < st.ink.h - 1; y++) if (full(y)) { dn = y; break; }
        if (!SYM.cfg.noClamp && up > 0 && up < icon0.y0 - r.h * 0.6) up = -1; if (SYM.cfg.noClamp) {} else if (dn > icon0.y1 + r.h * 0.6) dn = -1;   // линия дальше середины до соседней строки — это уже чужая ячейка (полоса «Подсветка», значок следующей строки)
        if (up > 0 && dn > up) { r.icon.y0 = up + 1; r.icon.y1 = dn - 1;
          if (r.qty == null && lg.qh) { const q = st.items.find(i => /^\d{1,4}$/.test(i.s) && Math.abs(i.x + i.w / 2 - (lg.qh.x + lg.qh.w / 2)) < lg.qh.w + i.h * 2 && i.y > up && i.y < dn); if (q) r.qty = +q.s; } } }
      const b1 = SYM.cropIcon(st.ink, r.icon), b0 = SYM.cropIcon(st.ink, icon0);
      let bb = b1 && b0 ? (b0.w * b0.h <= b1.w * b1.h ? b0 : b1) : b1 || b0; if (!bb) continue;
      // значок упёрся в левый край окна — колонка значков шире обычного (таблица без шапки): расширить окно влево
      if (bb.x <= Math.max(r.icon.x0, icon0.x0) + 2) { const wi = Object.assign({}, r.icon, { x0: r.icon.x0 - r.h * 2 }), bw = SYM.cropIcon(st.ink, wi); if (bw && bw.w > bb.w) bb = bw; }   // из двух вариантов ячейки — более точный (меньший)
      if (st.mode === 'eui' && !markIn({ x0: Math.min(r.icon.x0, icon0.x0) - 2, x1: Math.max(r.icon.x1, icon0.x1) + 2, y0: Math.min(r.icon.y0, icon0.y0), y1: Math.max(r.icon.y1, icon0.y1) })) { const ex = Math.round(bb.w * 2), ey = Math.round(bb.h * 0.5), pm = pairModule({ x: Math.max(0, bb.x - ex), y: Math.max(0, bb.y - ey), w: bb.w + ex + 2, h: bb.h + 2 * ey }); if (pm) bb = pm; }   // модуль из пары «модуль + УГО»
      if (r.cable && Math.abs(bb.w - bb.h) > 0.15 * Math.max(bb.w, bb.h)) continue;   // кабель-канал линией (не модулем в рамке) — не значок
      if (r.label.length > 90 || /^\d+\.\s/.test(r.label) || /^(примечани|конфигурац|рассматривать)/i.test(r.label)) continue;   // примечания под таблицей — не позиции
      // в строку попала фраза из примечаний («Высоту кабеля … уточнить»): длинная и не похожая ни на ЭУИ, ни на свет — не позиция
      if (r.label.length > 40 && !kindRx('eui').test(r.label) && !kindRx('light').test(r.label)) continue;
      if (st.legendFrom && !kindRx(st.mode).test(r.label)) continue;   // с чужого листа — только позиции своего вида
      let m = markIn({ x0: Math.min(r.icon.x0, icon0.x0) - 2, x1: Math.max(r.icon.x1, icon0.x1) + 2, y0: Math.min(r.icon.y0, icon0.y0), y1: Math.max(r.icon.y1, icon0.y1) });
      // колонка «Марка» левее значка (таблица «Марка | Обозначение | Изображение | Описание»): марка вида «Р-1», «В-3» — с цифрой
      if (!m) { const m2 = markIn({ x0: r.x - st.cv.width * 0.2, x1: r.x - 2, y0: Math.min(r.icon.y0, icon0.y0), y1: Math.max(r.icon.y1, icon0.y1) }); if (m2 && /^[A-Za-zА-ЯЁа-яё]{1,3}\s*[-.]\s*\d{1,2}[а-яa-z]?$/.test(m2.s.trim()) && !/^[РP]\s*-\s*0\d$/i.test(m2.s.trim())) m = m2; }   // «Р-0N» — подпись рамки, не марка   // буквы + номер («Р-1», «В.3»), не номер строки «1.»
      if (st.mode === 'eui' && !m) { if (!SYM.cfg.noStub) stubTrim(bb); squareTrim(bb); }   // значок ЭУИ в квадрате: без «флажка» над ним (на плане флажки рисуют иначе)
      const smp = addSample(r.label, bb, r.qty); if (m) setMark(smp, m); if (st.legendFrom) smp.fromSheet = st.legendFrom;
      // лист ЭУИ: LED-лента в легенде — это линия, а не значок: не искать (галочку можно включить)
      if (st.mode === 'eui' && !m && /(^|[^а-яё])лент[аыу]?(?![а-яё])/i.test(r.label) && !/розет|выключ|переключ|рамк/i.test(r.label)) { smp.on = false; smp.why = 'не ЭУИ — не ищется (включите, если нужно)'; }
      if (m && smp.kind === 'light' && window.KPM) {   // марка подсказывает тип: Br — бра, Tr — трек
        const hint = /^(br|бр)/i.test(m.s) && !/бра|настен/i.test(r.label) ? 'Бра настенный ' : /^(tr|тр)\d/i.test(m.s) && !/трек|шинопровод/i.test(r.label) ? 'Шинопровод трек ' : '';
        if (hint) { const q = KPM.suggest(hint + r.label); if (q && q.a) { smp.a = q.a; smp.why = q.why; smp.alts = q.alts; } } }
    }
    // если почти все позиции — с марками, строки без марки (хвосты таблицы) не считать
    { const wm = st.samples.filter(q => q.mark).length; if (wm >= 3 && wm >= st.samples.length * 0.7) st.samples = st.samples.filter(q => q.mark); }
    // марки позиций вида «Р-1», «Р-3» (розетки) — не подписи рамок «Р-0N»
    if (st.samples.some(q => q.mark && /^[РP]\s*-\s*\d$/.test(q.mark))) st.frameLbl = [];
    if (st.dwg) dwgSamples();
    // «чёткость: авто» — значки в легенде мелкие (меньше ~18 px при 3 px/pt): открыть лист заново вдвое крупнее, если по памяти помещается
    if (!st.dwg && !shv && SC === 3 && st.samples.length >= 3) { const sz = st.samples.map(q => Math.max(q.w, q.h)).sort((a, b) => a - b), med = sz[sz.length >> 1];
      if (med < 18 && st.cv.width * st.cv.height * 4 <= 60e6) { SC = 6; st._sharpAgain = true; return $('#dOpen').onclick(); } }
    st.sc = SC;
    // область поиска: план без правой панели и без примечаний внизу
    const notes = st.items.find(i => /^Примечани/i.test(i.s) && (!st.panelX || i.x < st.panelX * 0.6) && i.y > st.cv.height * 0.55);
    // таблица обозначений справа сверху — исключить полосу справа целиком; таблица ниже середины — исключить только её прямоугольник до низа листа
    st.exclude = [];
    if (lg.head && !lg.rows.length) st.exclude.push({ x0: lg.head.x - st.cv.width * 0.08, y0: lg.head.y - lg.head.h * 2, x1: Math.min(st.cv.width, lg.head.x + st.cv.width * 0.3), y1: st.cv.height });
    if (st.panelX && lg.head && lg.rows.length) {   // таблица обозначений — прямоугольник от заголовка до последней строки
      const ys = lg.rows.map(r => r.icon.y1).concat(lg.rows.map(r => r.y + r.h)), bottom = ys.length ? Math.max(...ys) + lg.head.h * 3 : st.cv.height;
      const right = Math.max(lg.head.x + lg.head.w, lg.qh ? lg.qh.x + lg.qh.w : 0, ...lg.rows.map(r => r.icon.x1), ...lg.rows.map(r => r.x + r.h * 12)) + lg.head.h * 3;
      st.exclude.push({ x0: st.panelX, y0: lg.head.y - lg.head.h * 1.5, x1: Math.min(st.cv.width, right), y1: Math.min(st.cv.height, bottom) }); }
    // примечания справа от плана (план ниже их уровня продолжается слева) — исключить только их угол, а не всю полосу листа
    const notesRight = notes && notes.x > st.cv.width * 0.45;
    if (notesRight) st.exclude.push({ x0: notes.x - notes.h, y0: notes.y - notes.h, x1: st.cv.width, y1: st.cv.height });
    st.region = { x0: 0, y0: 0, x1: st.W0, y1: notes && !notesRight ? notes.y - notes.h * 1.5 : st.cv.height };
    if (st.legendFrom) st.exclude.push({ x0: st.W0, y0: 0, x1: st.cv.width, y1: st.cv.height });
    // легенда в левой колонке листа (штамп слева: логотип, обозначения, примечания) — план правее неё: колонку не искать
    if (lg.rows.length >= 3 && Math.max(...lg.rows.map(r => r.icon.x1)) < st.cv.width * 0.2) { const y0 = Math.min(...lg.rows.map(r => r.y)), y1 = Math.max(...lg.rows.map(r => r.y));
      const right = Math.max(...st.items.filter(i => i.y >= y0 - 2 && i.y <= y1 + 2 && i.x < st.cv.width * 0.3).map(i => i.x + i.w)), g = st.ink.g, W = st.ink.w, H = st.ink.h;
      // граница колонки — длинная вертикальная линия правее подписей легенды
      let bx = 0; for (let x = Math.round(right) + 2; x < Math.min(W, right + st.cv.width * 0.08); x++) { let n = 0; for (let y = 0; y < H; y += 2) n += g[y * W + x] > 0.4; if (n > H / 2 * 0.6) { bx = x; break; } }
      if (bx) st.exclude.push({ x0: 0, y0: 0, x1: bx + 2, y1: st.cv.height }); }
    $('#dWork').hidden = false; fit(); drawSamples(); draw();
    await autoRooms();
    if (st.dwg) { drawGroups(); results(); const v = st.samples.filter(s => s.vec), n = st.dets.filter(d => d.vec).length;
      setMsg(st.dwgInfo.mode === 'dialux' ? `DWG (экспорт DIALux): позиций ${v.length}, светильников по индексам ${n}${st.dwgInfo.title ? ' — «' + st.dwgInfo.title + '»' : ''}. Количество посчитано по объектам чертежа; ленты — в метрах и бухтах. Сверьте с таблицей «Число» справа.`
        : v.length ? `DWG: типов значков (блоков) ${v.length}${st.dwgInfo.samples.some(s => s.inLegend) ? ' из условных обозначений' : ''}, найдено ${n}. Лишние типы снимите галочкой, подпись и модель поправьте справа. Значки, нарисованные без блоков, ищутся как в PDF: «▭ образец» → «Найти значки».`
        : `DWG: блоков-значков не найдено. Обведите значок инструментом «▭ образец» и нажмите «Найти значки» — поиск по картинке, как в PDF.`); return; }
    if (!st.samples.length) { setMsg(`Лист ${st.page}: условные обозначения (легенда) не распознаны, помещений — ${st.rooms.length}. Обведите по одному значку каждого вида инструментом «▭ образец» и нажмите «Найти значки». Если легенда на листе есть — сообщите об ошибке (⚑ Ошибка?) и пришлите этот PDF разработчику.`); return; }
    // режим листа — по легенде: «План освещения с привязкой к выключателям» с легендой из одних выключателей — это ЭУИ (и наоборот)
    setMsg(`Лист ${st.page}: образцов из таблицы${st.legendFrom ? ` листа ${st.legendFrom} (на этом листе своих условных обозначений нет)` : ''} — ${st.samples.length}${lg.rows.length > st.samples.length ? ` (из ${lg.rows.length} строк)` : ''}, помещений — ${st.rooms.length}. Проверьте образцы и нажмите «Найти значки». Если значок не взялся — инструмент «образец».`);
  };
  /** В ячейке легенды ЭУИ два значка рядом: модуль (квадрат с заливкой) и условное графическое обозначение (кружок, полукруг). Образец — модуль: на плане рамки и посты собираются из модулей. */
  function pairModule(bb) {
    // два квадрата рядом с зазором: делим окно по пустым колонкам, у каждой части — рамка по чернилам; модуль — тот, что с цветной заливкой (УГО — белый)
    if (bb.w < 8 || bb.h < 8) return null;
    const g = st.ink.g, W = st.ink.w, col = [];
    for (let x = bb.x; x < bb.x + bb.w; x++) { let n = 0; for (let y = bb.y; y < bb.y + bb.h; y++) n += g[y * W + x] > 0.3; col.push(n); }
    const seg = []; for (let i = 0; i < col.length; ) { if (!col[i]) { i++; continue; } let j = i; while (j < col.length && col[j]) j++; seg.push([i, j]); i = j; }
    const boxes = seg.filter(([a, b]) => b - a >= 12).map(([a, b]) => { let y0 = 1e9, y1 = -1; for (let y = bb.y; y < bb.y + bb.h; y++) for (let x = bb.x + a; x < bb.x + b; x++) if (g[y * W + x] > 0.3) { if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x: bb.x + a, y: y0, w: b - a, h: y1 - y0 + 1 }; })
      .filter(q => q.h > 10 && Math.min(q.w, q.h) / Math.max(q.w, q.h) > 0.75);
    if (boxes.length < 2) return null;
    const ctx = st.cv.getContext('2d'), tint = q => { const d = ctx.getImageData(q.x + 2, q.y + 2, Math.max(1, q.w - 4), Math.max(1, q.h - 4)).data; let n = 0; for (let k = 0; k < d.length; k += 4) { const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]); if (mx > 140 && mx - mn > 14) n++; } return n / (d.length / 4); };
    boxes.forEach(q => { q.t = tint(q); }); boxes.sort((p, q) => q.t - p.t || p.x - q.x);
    // только пара «модуль (цветной) + УГО (белый) одного размера»
    const a = boxes[0], b = boxes.slice(1).find(q => Math.max(q.w, a.w) / Math.min(q.w, a.w) < 1.25 && Math.max(q.h, a.h) / Math.min(q.h, a.h) < 1.25);
    return a.t > 0.25 && b && b.t < a.t * 0.5 ? a : null;
  }
  /** Словарь видов позиций: ЭУИ (розетки, выключатели…) и свет (светильники, ленты, треки…). */
  function kindRx(k) {
    return k === 'eui' ? /розет|выключ|переключ|рамк|рама\b|терморег|регулятор\s+т[её]пл|т[её]плого\s+пола|диммер|датчик|RJ|HDMI|USB|интернет|компьют|телефон|телевиз|\bTV\b|\bТВ\b|акустич|кабель-канал|заглушк|звонк|кнопк|вставк|механизм/i
      : /светил|люстр|бра\b|подвес|спот|трек|шинопровод|лент|профил|прожект|лампа|торшер|подсветк|плафон|downlight|даунлайт/i;
  }
  /** Легенда с другого листа: лучшая по числу строк своего вида; её кусок вклеивается справа от листа (поиск туда не заходит) — образцы режутся как обычно. */
  async function legendFromOther() {
    const mode = st.mode, own = kindRx(mode), alien = kindRx(mode === 'eui' ? 'light' : 'eui');
    const order = (st.titles || []).filter(t => t.n !== st.page).sort((a, b) => (b.kind === mode) - (a.kind === mode) || Math.abs(a.n - st.page) - Math.abs(b.n - st.page)).slice(0, 40);
    let best = null;
    for (const t of order) { let p; try { p = await SYM.pageItems(st.doc, t.n, SC); } catch (e) { continue; }
      const l = SYM.legendRows(p.items, p.W), n = l.rows.filter(r => own.test(r.label) && !alien.test(r.label)).length;
      if (n >= 2 && (!best || n > best.n)) best = { n, page: t.n, l, p }; }
    if (!best) return null;
    setMsg(`Своей легенды на листе нет — беру условные обозначения с листа ${best.page}…`);
    const l = best.l, rows = l.rows, src = await SYM.render(st.doc, best.page, SC);
    const y0 = Math.max(0, Math.min(...rows.map(r => r.icon.y0), l.head ? l.head.y - l.head.h * 2 : 1e9) - 10), y1 = Math.min(src.height, Math.max(...rows.map(r => Math.max(r.icon.y1, r.y + r.h * 0.5))) + 10);
    const x0 = Math.max(0, Math.min(...rows.map(r => r.icon.x0)) - 20);
    const its = best.p.items.filter(i => i.y >= y0 && i.y <= y1 + 2 && i.x >= x0 && i.x < x0 + src.width * 0.4);
    const x1 = Math.min(src.width, Math.max(...rows.map(r => r.icon.x1), ...its.map(i => i.x + i.w)) + 20);
    const W0 = st.cv.width, H0 = st.cv.height, gap = 60, cw = Math.round(x1 - x0), ch = Math.round(y1 - y0);
    const cv = document.createElement('canvas'); cv.width = W0 + gap + cw; cv.height = Math.max(H0, ch);
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(st.cv, 0, 0); ctx.drawImage(src, x0, y0, cw, ch, W0 + gap, 0, cw, ch);
    const dx = W0 + gap - x0, dy = -y0, sh = o => o && Object.assign(o, { x: o.x + dx, y: o.y + dy });
    rows.forEach(r => { r.x += dx; r.y += dy; Object.assign(r.icon, { x0: r.icon.x0 + dx, x1: r.icon.x1 + dx, y0: r.icon.y0 + dy, y1: r.icon.y1 + dy }); });
    sh(l.head); sh(l.qh); l.panelX = W0;
    st.items = st.items.concat(its.map(i => Object.assign({}, i, { x: i.x + dx, y: i.y + dy, legendInset: true })));
    st.cv = cv; st.ink = SYM.ink(cv); st.legendFrom = best.page; st.W0 = W0;
    return l;
  }
  /** Значки из объектов DWG: блоки или индексы DIALux. Совпавший с образцом из легенды блок получает его подпись. */
  function dwgSamples() {
    const r = DWG.detect(st.dwg); st.dwgInfo = r;
    if (r.mode === 'dialux') { st.samples = []; st.exclude = []; }
    const iou = (a, b) => { const I = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); return I / (a.w * a.h + b.w * b.h - I); };
    for (const q of r.samples) {
      // строка легенды с тем же значком: наибольшее перекрытие (значок блока в легенде против вырезанного из картинки)
      let ov = null, bo = 0.2; if (q.legendBb) st.samples.forEach(s => { if (s.vec) return; const v = iou(s.bb, q.bb); if (v > bo) { bo = v; ov = s; } });
      if (ov && q.bb) { const c = SYM.cut(st.ink, q.bb); Object.assign(ov, { bb: q.bb, g: c.g, w: c.w, h: c.h }); }
      const s = ov || addSample(q.label, q.bb, q.qty);
      s.vec = true; s.lamp = q.lamp || ''; s.block = q.block || ''; s.seg = q.seg || 0; s.reel = q.reel || 0; if (q.on === false) s.on = false; else if (!s.frame) s.on = true;
      if (q.qty != null) s.qty = q.qty;
      if (q.kind === 'light' && s.kind !== 'light' && !/розет|выключ/i.test(s.label)) { s.kind = 'light'; s.vid = ''; }
      if (q.a && !MT.get(q.a) && MT.get(q.a.replace(/\(N\)$/, ''))) q.a = q.a.replace(/\(N\)$/, '');
      if (q.a && MT.get(q.a)) { s.a = MT.get(q.a).a; s.why = 'артикул из чертежа'; s.manualA = true; s.alts = [...new Set([s.a, ...(s.alts || [])])]; }
      else if (s.kind === 'light' && !s.a) classify(s);
      const ti = st.samples.indexOf(s); q.dets.forEach(d => st.dets.push(Object.assign(d, { ti, c: 1, vec: true })));
    }
    // образцы из легенды, для которых блока не нашлось, — остаются для поиска по картинке
  }
  /** Значок — ЭУИ (розетка, выключатель…) или светильник; для светильника — модель по описанию (можно поменять). */
  function classify(s, keepA) {
    if (s.frame) { s.kind = 'frame'; s.vid = ''; return; }
    const eui = window.KPM ? KPM.EUI_RX.test(s.label) : /розет|выключ|переключ/i.test(s.label), m = window.VOLTUM ? VOLTUM.mapType(s.label) : {};
    if (eui || (st.mode === 'eui' && !/светил|люстр|бра|подвес|спот|трек/i.test(s.label))) { s.kind = 'eui'; s.vid = m.id || ''; s.a = '';
      // составная позиция («розетка двойная, интернет, HDMI»): несколько изделий в одной рамке, постов = изделий
      s.comp = window.VOLTUM && VOLTUM.expand ? VOLTUM.expand(s.label) : null; s.compVid = s.vid; s.posts = s.comp ? s.comp.reduce((a, c) => a + c.k, 0) : 1; }
    else { s.kind = 'light'; s.vid = ''; if (!keepA || !s.a) { const r = window.KPM ? KPM.suggest(s.label) : { a: '', why: '' }; s.a = r.a; s.why = r.why; s.alts = r.alts; } }
  }
  /** Значок ЭУИ в легенде с «хвостиком» провода слева (⊢— перед значком): на плане хвост — линия провода или его нет; образец — без хвоста. */
  function stubTrim(bb) {
    const g = st.ink.g, W = st.ink.w, c = []; for (let x = bb.x; x < bb.x + bb.w; x++) { let n = 0; for (let y = bb.y; y < bb.y + bb.h; y++) n += g[y * W + x] > 0.3; c.push(n); }
    const mx = Math.max(...c); if (mx < 6) return;
    // хвост — участок тонкой горизонтальной линии (1–2 px в колонке) в левой части; режем по его концу
    let best = null; for (let i = 0; i < c.length; ) { if (c[i] >= 1 && c[i] <= 2) { let j = i; while (j < c.length && c[j] >= 1 && c[j] <= 2) j++; if (!best || j - i > best[1] - best[0]) best = [i, j]; i = j; } else i++; }
    if (!best || best[1] - best[0] < Math.max(4, bb.w * 0.12) || best[1] > bb.w * 0.6 || c.slice(best[1]).filter(v => v >= mx * 0.45).length < 2) return;
    const i0 = best[1];
    // только значок «в квадрате» (розетка): за хвостом — квадрат с обеими вертикальными сторонами; у выключателей (кружок + клавиши) хвост не режем
    { const rest = c.slice(i0), side = v => v >= bb.h * 0.55, L = rest.findIndex(side), R = rest.length - 1 - [...rest].reverse().findIndex(side);
      if (L < 0 || L > 3 || R - L < 6 || R - L < (rest.length - L) * 0.75) return;
      const w2 = R - L + 1, hs = Math.min(rest[L], rest[R]); if (Math.max(w2, hs) > 1.4 * Math.min(w2, hs)) return; }
    const cut = Math.max(0, i0 - 1); bb.x += cut; bb.w -= cut;
    // по вертикали — заново по тому, что осталось
    let y0 = bb.y + bb.h, y1 = bb.y; for (let y = bb.y; y < bb.y + bb.h; y++) for (let x = bb.x; x < bb.x + bb.w; x++) if (g[y * W + x] > 0.3) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (y1 > y0) { bb.y = y0 - 1; bb.h = y1 - y0 + 3; }
  }
  /** Значок в квадратной рамке с пометкой сверху (клавиша, дуга розетки): оставить квадрат — верхний край квадрата = первая сверху длинная горизонталь. */
  function squareTrim(bb) {
    if (bb.h < bb.w * 1.15) return;
    const g = st.ink.g, W = st.ink.w, long = y => { let c = 0; for (let x = bb.x; x < bb.x + bb.w; x++) c += g[y * W + x] > 0.3; return c > bb.w * 0.75; };
    for (let y = bb.y; y < bb.y + bb.h - bb.w * 0.6; y++) if (long(y)) { const cut = y - bb.y; if (cut > 2) { bb.y = y - 1; bb.h -= cut - 1; } return; }
  }
  function addSample(label, bb, qty) {
    const i = st.samples.length, c = SYM.cut(st.ink, bb);
    const fr = /рамк|^рам[аы](?![а-яё])/i.test(label) ? +((label.match(/(\d)\s*-?\s*пост/i) || label.match(/(\d)/) || [])[1] || 0) || 9 : 0;   // рамка без числа постов (иллюстрация в легенде) — не ищется, посты считаются по значкам вплотную
    const s = { label, bb, qty, g: c.g, w: c.w, h: c.h, color: COLORS[i % COLORS.length], on: !fr, frame: fr || 0, extra: [] };
    classify(s);
    st.samples.push(s); return s;
  }
  /* ---------- марки: значок на плане подписан кодом (L1, Br2, Tr3, Le, ОБ-1) — ищем по текстовому слою PDF ---------- */
  const MARK_RX = /^(?=.{1,6}$)[A-Za-zА-Яа-яЁё]{1,4}[-.]?\d{0,3}[A-Za-zА-Яа-я]?$/;
  const STOP = /^(и|в|на|по|от|до|с|мм|см|м|шт|вт|h|d|r|max|min|см\.?|ед|кол|п|п\.)$/i;
  /** Текстовые элементы как прямоугольники (y у pdf.js — базовая линия; повёрнутые — ±90°). Строка «L1 L1» делится на слова. */
  function textBoxes() {
    if (st._tb && st._tb.items === st.items) return st._tb.list;
    const out = [];
    for (const it of st.items || []) {
      const parts = String(it.s).split(/\s+/).filter(Boolean), n = it.s.length || 1; let off = 0;
      for (const w of parts) { const k = it.s.indexOf(w, off); off = k + w.length; const fx = it.w * k / n, fw = Math.max(it.w * w.length / n, it.h * 0.5 * w.length);
        let b; const r = ((it.rot || 0) % 360 + 360) % 360;
        if (r === 90) b = { x: it.x - it.h * 0.85, y: it.y + fx, w: it.h, h: fw };          // текст повёрнут по часовой
        else if (r === 270) b = { x: it.x - it.h * 0.15, y: it.y - fx - fw, w: it.h, h: fw };
        else b = { x: it.x + fx, y: it.y - it.h * 0.85, w: fw, h: it.h };
        out.push(Object.assign(b, { s: w })); }
    }
    st._tb = { items: st.items, list: out }; return out;
  }
  /** Доля прямоугольника, занятая текстом PDF (буквы, «h=900», номера помещений) — значки ЭУИ рисуют линиями, а не текстом. */
  function textFrac(R) { let a = 0; const A = Math.max(1, R.w * R.h); for (const b of textBoxes()) { const ix = Math.min(R.x + R.w, b.x + b.w) - Math.max(R.x, b.x), iy = Math.min(R.y + R.h, b.y + b.h) - Math.max(R.y, b.y); if (ix > 0 && iy > 0) a += ix * iy; } return Math.min(1, a / A); }
  /** Найденное, которое на деле — текст (буквы примечаний, подписи «ИНТ», «h=…», номер помещения): убрать. Образцы, в которых сам значок с текстом (TV, ТП), не трогаем. */
  function dropText(list) {
    if (st.dwg || !(st.items && st.items.length)) return list;
    const keep = list.filter(d => { const s = st.samples[d.ti]; if (!s || s.mark || d.mark || d.manual || (d.mod && d.c >= 0.8)) return true;   // модуль в рамке, уверенно узнанный, — не текст, даже если под ним бледная надпись помещения
      if (s._tf == null) s._tf = textFrac(s.bb); return s._tf >= 0.12 || textFrac(d) < 0.3; });
    st.textDropped = (st.textDropped || 0) + list.length - keep.length; return keep;
  }
  /* ---------- обучение на правках: «✕ значок» = не значок, «＋ значок» / «⊕ ещё образец» = значок ----------
     Примеры уходят в общую базу только после «→ ЭУИ Voltum» / «→ КП Maytoni» (пользователя устроил результат), случайные щелчки до этого не учитываются. */
  function patchVec(b) {   // рисунок в рамке значка 16×16, без яркости и контраста (нормирован), целые ×1000
    const g = st.ink.g, W = st.ink.w, H = st.ink.h, N = 16, m = 2, x0 = b.x - m, y0 = b.y - m, bw = b.w + 2 * m, bh = b.h + 2 * m, v = new Array(N * N).fill(0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let sm = 0, n = 0; const xa = Math.floor(x0 + i * bw / N), xb = Math.max(xa + 1, Math.floor(x0 + (i + 1) * bw / N)), ya = Math.floor(y0 + j * bh / N), yb = Math.max(ya + 1, Math.floor(y0 + (j + 1) * bh / N));
      for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; sm += g[y * W + x] || 0; n++; } v[j * N + i] = n ? sm / n : 0; }
    const mu = v.reduce((a, b) => a + b, 0) / v.length; let q = 0; for (let k = 0; k < v.length; k++) { v[k] -= mu; q += v[k] * v[k]; } q = Math.sqrt(q);
    return q < 1e-3 ? null : v.map(x => Math.round(x / q * 1000));
  }
  /** Насколько найденное похоже на свой образец из легенды (для модулей в рамках — на модуль образца). */
  function likeSample(d, q, v) {
    let b = q.bb; if (d.mod && window.SYM && SYM.moduleOf) { const m = SYM.moduleOf(st.ink, q.bb); if (m) b = { x: m.x0, y: m.y0, w: m.x1 - m.x0 + 1, h: m.y1 - m.y0 + 1 }; }
    const u = q._pv && q._pvB === b.x + ',' + b.y ? q._pv : (q._pv = patchVec(b), q._pvB = b.x + ',' + b.y, q._pv); if (!u || !v) return 0;
    let t = 0; for (let i = 0; i < 256; i++) t += u[i] * v[i]; return t / 1e6;
  }
  function commitLearn(kind) {
    if (st.dwg || !window.FEEDBACK || !st.ink) return;
    st.learnSent = st.learnSent || new Set(); const items = [];
    const push = (b, smp, pos) => { if (!smp || smp.kind !== kind || smp.mark || !b) return; const k = `${pos}|${Math.round(b.x)}|${Math.round(b.y)}`; if (st.learnSent.has(k)) return; const v = patchVec(b); if (!v) return;
      // удалили настоящий значок (не нужен в КП) — это не пример «не значок»
      if (!pos && likeSample(b, smp, v) > 0.8) return; st.learnSent.add(k); items.push({ v, w: Math.round(b.w), h: Math.round(b.h), pos, lbl: smp.label.slice(0, 80), sk: kind }); };
    (st.rejected || []).forEach(d => push(d, st.samples[d.ti], 0));
    st.dets.filter(d => d.manual).forEach(d => push(d, st.samples[d.ti], 1));
    st.samples.forEach(q => (q.extra || []).forEach(e => push(e.bb, q, 1)));
    if (items.length) FEEDBACK.learn(items.slice(0, 300), { f: st.fileName, pg: st.page }).then(n => { if (n && MTUI.toast) MTUI.toast(`Ваши правки на чертеже сохранены как примеры: ${n}`); }).catch(() => { });
  }
  /** Найденное, похожее на то, что пользователи уже удаляли («не значок») хотя бы в 2 разных проектах, и не похожее на подтверждённые значки, — убрать. */
  function dropLearned(list) {
    const EX = window.FEEDBACK && FEEDBACK.loaded; if (st.dwg || !EX || !EX.length) return list;
    const dot = (a, b) => { let t = 0; for (let i = 0; i < 256; i++) t += a[i] * b[i]; return t / 1e6; }, near = (e, d) => { const r = Math.max(e.w, e.h) / Math.max(d.w, d.h, 1); return r > 0.7 && r < 1.43; };
    const keep = list.filter(d => { const q = st.samples[d.ti]; if (!q || q.mark || d.mark || d.manual) return true;
      const N = EX.filter(e => !e.pos && e.sk === q.kind && near(e, d)); if (N.length < 2) return true; const v = patchVec(d); if (!v) return true;
      const files = new Set(); for (const e of N) if (dot(v, e.v) > 0.9) files.add(e.f || '?'); if (files.size < 2) return true;
      if (likeSample(d, q, v) > 0.8) return true;   // очень похож на значок из легенды проекта — оставляем
      for (const e of EX) if (e.pos && e.sk === q.kind && near(e, d) && dot(v, e.v) > 0.9) return true;
      return false; });
    st.learnDropped = (st.learnDropped || 0) + list.length - keep.length; return keep;
  }
  const inBox = (b, R) => { const cx = b.x + b.w / 2, cy = b.y + b.h / 2; return cx >= R.x0 && cx <= R.x1 && cy >= R.y0 && cy <= R.y1; };
  /** Марка внутри прямоугольника (ячейка «Марка» легенды или обведённый образец). */
  function markIn(R) {
    const c = textBoxes().filter(b => inBox(b, R) && MARK_RX.test(b.s) && !STOP.test(b.s) && /[A-Za-zА-Яа-яЁё]/.test(b.s));
    if (!c.length) return null;
    return c.sort((a, b) => b.w * b.h - a.w * a.h)[0];
  }
  /** Все вхождения марки на листе (без таблиц и вне области поиска). */
  function findMarks(s, ti) {
    const ex = st.exclude || [], R = st.region || { x0: 0, y0: 0, x1: 1e9, y1: 1e9 };
    return textBoxes().filter(b => b.s === s.mark && inBox(b, R) && !ex.some(e => inBox(b, e)) && !(Math.abs(b.x - s.bb.x) < 2 && Math.abs(b.y - s.bb.y) < 2))
      .map(b => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.max(6, Math.round(b.w)), h: Math.max(6, Math.round(b.h)), ti, c: 1, mark: true }));
  }
  function setMark(s, m) { s.mark = m.s; s.bb = { x: Math.round(m.x), y: Math.round(m.y), w: Math.max(6, Math.round(m.w)), h: Math.max(6, Math.round(m.h)) }; const c = SYM.cut(st.ink, s.bb); Object.assign(s, { g: c.g, w: c.w, h: c.h }); }
  /* ---------- помещения ---------- */
  async function autoRooms() {
    st.rooms = [];
    if (st.dwg) { // экспликация помещений на том же чертеже, иначе — подписи помещений на плане
      const tab = SYM.roomTable(st.items);
      if (tab.length >= 2) { const nums = SYM.roomNumbers(st.items, tab, st.panelX, st.ink), cnt = {}; tab.forEach(r => { cnt[r.name] = (cnt[r.name] || 0) + 1; });
        tab.forEach(r => { const p = nums.get(r.no); st.rooms.push({ name: cnt[r.name] > 1 ? `${r.name} (пом. ${r.no})` : r.name, S: r.S, no: r.no, x: p ? p.x : null, y: p ? p.y : null }); }); }
      else { const RX = /^(кухн|гостин|спальн|санузел|с\/у|ванн|прихож|холл|коридор|кабинет|детск|гардероб|кладов|постироч|прачеч|лоджи|балкон|террас|котельн|тамбур|лестни|столов|зал\b|офис|переговор|ресепшн|кафе|магазин|торгов|склад|туалет|wc\b|душев|бассейн|сауна|техн|служеб|комната|помещени)/i, seen = {};
        for (const t of st.items) { if (!RX.test(t.s) || t.s.length > 40 || st.dets.some(d => t.x > d.x - 2 && t.x < d.x + d.w + 2 && t.y > d.y - 2 && t.y < d.y + d.h + 2)) continue;
          const nm = t.s.replace(/\s+/g, ' '); seen[nm] = (seen[nm] || 0) + 1; st.rooms.push({ name: seen[nm] > 1 ? `${nm} ${seen[nm]}` : nm, S: (/(\d+[.,]\d+)\s*м/.exec(t.s) || [])[1] || null, x: t.x + t.w / 2, y: t.y - t.h / 2 }); } }
      st.roomSrc = null; rebuildZones(); drawRooms(); draw(); return;
    }
    const cur = st.titles[st.page - 1], floor = cur ? cur.floor : 0, base = await st.doc.getPage(st.page), bvp = base.getViewport({ scale: 1 });
    let best = null;
    const cands = st.titles.filter(p => p.kind === 'rooms' || p.n === st.page).sort((a, b) => (b.n === st.page) - (a.n === st.page) || (b.floor === floor) - (a.floor === floor));
    for (const p of cands) {
      if (floor && p.floor && p.floor !== floor) continue;
      const pg = await st.doc.getPage(p.n), vp = pg.getViewport({ scale: 1 }); if (Math.abs(vp.width - bvp.width) > 2 || Math.abs(vp.height - bvp.height) > 2) continue;
      const { items, W } = await SYM.pageItems(st.doc, p.n, SC); let tab = SYM.roomTable(items); if (floor && tab.some(r => r.floor === floor)) tab = tab.filter(r => r.floor === floor); if (tab.length < 2) continue;
      const lg = SYM.legendRows(items, W), nums = SYM.roomNumbers(items, tab, lg.panelX, p.n === st.page ? st.ink : (await SYM.render(st.doc, p.n, SC).then(c => SYM.ink(c))));
      const generic = tab.filter(r => /^(room|помещение|пом\.?|space|\d+)$/i.test(String(r.name).trim())).length / tab.length;   // обмерный план без названий («Room») — хуже
      const score = nums.size / tab.length - generic * 0.6; if (!best || score > best.score) best = { score, tab, nums, n: p.n };
      if (score > 0.8) break;
    }
    // экспликации нет или по ней не нашлись номера на плане, а помещения подписаны на самом плане («Кухня-гостиная», «Мастер-спальня») — взять подписи
    { const RXL = /^(кухн|гостин|спальн|санузел|с\/у|ванн|прихож|холл|коридор|кабинет|детск|гардероб|кладов|постироч|прачеч|лоджи|балкон|террас|котельн|тамбур|лестни|столов|зал\b|офис|переговор|ресепшн|кафе|магазин|торгов|склад|туалет|wc\b|душев|бассейн|сауна|техн|служеб|комната|помещени|мастер)/i, seen = {}, lab = [];
      for (const t of st.items) { if (!RXL.test(t.s) || t.s.length > 40 || /^(план|экспликац|ведомост|развертк)/i.test(t.s)) continue; if ((st.exclude || []).some(e => t.x > e.x0 && t.x < e.x1 && t.y > e.y0 && t.y < e.y1)) continue;
        if (st.panelX && t.x > st.panelX) continue; const nm = t.s.replace(/\s+/g, ' ').replace(/[.,:;]$/, ''); seen[nm] = (seen[nm] || 0) + 1; lab.push({ name: seen[nm] > 1 ? `${nm} ${seen[nm]}` : nm, S: null, x: t.x + t.w / 2, y: t.y - t.h / 2 }); }
      if (lab.length >= 3 && (!best || best.nums.size < lab.length * 0.6)) { const byN = best ? new Map(best.tab.map(r => [String(r.name).toLowerCase(), r.S])) : new Map(); lab.forEach(r => { r.S = byN.get(r.name.toLowerCase()) || null; }); st.rooms = lab; st.roomSrc = st.page; rebuildZones(); drawRooms(); draw(); return; } }
    if (best) { const cnt = {}; best.tab.forEach(r => { cnt[r.name] = (cnt[r.name] || 0) + 1; });
      best.tab.forEach(r => { const p = best.nums.get(r.no); st.rooms.push({ name: cnt[r.name] > 1 ? `${r.name} (пом. ${r.no})` : r.name, S: r.S, no: r.no, x: p ? p.x : null, y: p ? p.y : null }); }); }
    st.roomSrc = best ? best.n : null;
    rebuildZones(); drawRooms(); draw();
  }
  /** Точка внутри многоугольника (чёт-нечет). */
  const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  /** Помещение по точке: сначала границы, нарисованные вручную (последние — главнее), потом автоматические зоны помещений без границ. */
  function roomAt(x, y) {
    const pr = st.rooms.map((r, i) => ({ r, i })).filter(o => o.r.poly && o.r.poly.length > 2).sort((a, b) => (b.r.polyT || 0) - (a.r.polyT || 0));
    for (const o of pr) if (inPoly(o.r.poly, x, y)) return o.i;
    const z = st.zones ? st.zones.at(x, y) : -1; return z >= 0 ? st.zones.map[z] : -1;
  }
  function rebuildZones() {
    const placed = st.rooms.filter(r => r.x != null && !(r.poly && r.poly.length > 2));
    st.roomMap = null; st.hlCv = null;
    if (!placed.length || !st.cv) { st.zones = null; assignRooms(); return; }
    st.walls = st.walls || (st.dwg && DWG.wallCanvas(st.dwg) ? SYM.walls(DWG.wallCanvas(st.dwg), 4) : SYM.walls(st.cv, 4));
    st.zones = SYM.zones(st.walls, placed); st.zones.map = placed.map(r => st.rooms.indexOf(r));
    assignRooms();
  }
  /** Карта «клетка → помещение» тем же правилом, что и для значков (roomAt), — для закраски площади помещения. */
  function roomGrid() {
    if (st.roomMap) return st.roomMap; if (!st.cv) return null;
    const W = st.cv.width, H = st.cv.height, g = Math.max(6, Math.round(Math.max(W, H) / 450)), w = Math.ceil(W / g), h = Math.ceil(H / g), a = new Int16Array(w * h).fill(-1), R = st.region || { x0: 0, y0: 0, x1: W, y1: H }, wm = st.walls;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (i + 0.5) * g, y = (j + 0.5) * g;
      if (x < R.x0 || x > R.x1 || y < R.y0 || y > R.y1 || (st.exclude || []).some(e => x > e.x0 && x < e.x1 && y > e.y0 && y < e.y1)) continue;
      if (wm && wm.m[Math.floor(y / wm.ds) * wm.w + Math.floor(x / wm.ds)]) continue;
      a[j * w + i] = roomAt(x, y); }
    return (st.roomMap = { g, w, h, a });
  }
  function roomHl(ri) {
    if (st.hlCv && st.hlCv.ri === ri) return st.hlCv; const m = roomGrid(); if (!m) return null;
    const c = document.createElement('canvas'); c.width = m.w; c.height = m.h; const x = c.getContext('2d'), im = x.createImageData(m.w, m.h);
    for (let k = 0; k < m.a.length; k++) if (m.a[k] === ri) { im.data[k * 4] = 230; im.data[k * 4 + 1] = 126; im.data[k * 4 + 2] = 34; im.data[k * 4 + 3] = 80; }
    x.putImageData(im, 0, 0); return (st.hlCv = { cv: c, g: m.g, ri });
  }
  function assignRooms() { st.dets.forEach(d => { d.room = roomAt(d.x + d.w / 2, d.y + d.h / 2); }); }
  function drawRooms() {
    const b = $('#dRooms');
    if (!st.rooms.length) { b.innerHTML = 'Помещения не найдены. Добавьте вручную и поставьте метки на план (инструмент «помещение»). Без помещений всё попадёт в «Весь объект».'; return; }
    b.innerHTML = (st.roomSrc && st.roomSrc !== st.page ? `<div style="margin-bottom:4px">Номера и названия — с листа ${st.roomSrc}. Проверьте, что метки стоят в своих помещениях.</div>` : '') +
      st.rooms.map((r, i) => `<div class="row" style="gap:4px;margin:2px 0;${i === st.selRoom ? 'background:#fff6e0;border-radius:6px' : ''}"><input type="radio" name="dSelRoom" data-sr="${i}" ${i === st.selRoom ? 'checked' : ''} style="width:auto" title="Выбрать помещение и показать на плане его площадь (повторный щелчок — скрыть)"><span data-srh="${i}" title="площадь закрашена на плане — щёлкните ещё раз по кружку, чтобы скрыть" style="font-size:11px;color:#e67e22;width:12px">${i === st.hlRoom ? '◼' : ''}</span>
        <input data-rn="${i}" value="${esc(r.name)}" style="width:150px;font-size:12px"><span style="width:44px">${r.S ? r.S + ' м²' : ''}</span><span title="${r.poly ? 'границы нарисованы вручную' : r.x != null ? 'метка на плане' : 'нет метки — выберите и щёлкните на плане инструментом «помещение» или нарисуйте границы'}">${r.poly ? '▱' : r.x != null ? '⌖' : '⚠'}</span>${r.poly ? `<button class="b ghost sm" data-rpc="${i}" title="Убрать границы — помещение снова по метке">▱✕</button>` : ''}<button class="b ghost sm" data-rd="${i}">✕</button></div>`).join('') +
      '<div style="margin-top:4px">Значки уходят не в то помещение? Выберите помещение и обведите его инструментом «▱ границы линией» или «▭ границы областью».</div>';
    // щелчок по помещению — выбрать и закрасить его площадь (как её понимает расчёт); повторный щелчок — снять закраску
    b.querySelectorAll('[data-sr]').forEach(x => x.onclick = () => { const i = +x.dataset.sr; st.selRoom = i; st.hlRoom = st.hlRoom === i ? -1 : i; st.hlCv = null;
      if (st.rooms[i].x == null && !st.rooms[i].poly && !['poly', 'rbox'].includes(st.tool)) setTool('room'); drawRooms(); draw();
      if (st.hlRoom >= 0) { const n = st.dets.filter(d => d.room === i && !d.off && st.samples[d.ti] && st.samples[d.ti].on).length; setMsg(`Закрашено то, что расчёт относит к «${st.rooms[i].name}»: значков внутри — ${n}. Повторный щелчок по помещению снимет закраску. Граница неверна — «▱ границы линией» или «▭ границы областью».`); } });
    b.querySelectorAll('[data-rn]').forEach(x => x.onchange = () => { st.rooms[+x.dataset.rn].name = x.value; results(); draw(); });
    b.querySelectorAll('[data-rpc]').forEach(x => x.onclick = () => { const r = st.rooms[+x.dataset.rpc]; delete r.poly; delete r.polyT; if (r._auto) { r.x = r.y = null; delete r._auto; } rebuildZones(); drawRooms(); drawGroups(); results(); draw(); });
    b.querySelectorAll('[data-rd]').forEach(x => x.onclick = () => { st.rooms.splice(+x.dataset.rd, 1); st.selRoom = 0; st.hlRoom = -1; rebuildZones(); drawRooms(); results(); draw(); });
  }
  $('#dRoomAdd').onclick = () => { st.rooms.push({ name: 'Помещение ' + (st.rooms.length + 1), S: null, x: null, y: null }); st.selRoom = st.rooms.length - 1; setTool('room'); drawRooms(); };
  $('#dRoomAuto').onclick = () => autoRooms().then(() => results());
  /* ---------- образцы ---------- */
  function drawSamples() {
    const b = $('#dSamples');
    if (!st.samples.length) { b.innerHTML = 'Образцов нет: обведите значок инструментом «образец».'; return; }
    const V = window.VOLTUM && VOLTUM.catalog;
    b.innerHTML = st.samples.map((s, i) => {
      const found = st.dets.filter(d => d.ti === i && !d.off).length;
      const map = s.frame ? `<span class="mute" style="font-size:12px">рамка на ${s.frame} пост${s.frame === 1 ? '' : 'а'} — считается по значкам вплотную${st.frameLbl && st.frameLbl.length ? ' и подписям «Р-0N»' : ''}</span>` : s.kind === 'eui'
        ? `<span class="mute" style="font-size:11px">ЭУИ:</span> <select data-sv="${i}" style="font-size:12px;width:85%"><option value="">— не считать —</option>${V ? V.items.map(it => `<option value="${it.id}"${it.id === s.vid ? ' selected' : ''}>${esc(it.n)}</option>`).join('') : ''}</select> <a href="#" data-sk="${i}" style="font-size:11px">это светильник</a>`
        : `<span class="mute" style="font-size:11px">светильник:</span> <input data-sa="${i}" value="${esc(s.a || '')}" placeholder="артикул Maytoni" list="dAlt${i}" style="font-size:12px;width:130px"><datalist id="dAlt${i}">${(s.alts || []).map(a => `<option value="${esc(a)}">${esc(((MT.get(a) || {}).n || '').slice(0, 60))}</option>`).join('')}</datalist> <a href="#" data-sk="${i}" style="font-size:11px">это ЭУИ</a><div class="mute" style="font-size:11px">${esc(((MT.get(s.a) || {}).n || 'модель не подобрана').slice(0, 60))}${s.why ? ' · ' + esc(s.why) : ''}</div>`;
      return `<div style="border-top:1px solid var(--line);padding:4px 0;${i === st.selSample ? 'background:#f2f7ff' : ''}" data-ss="${i}">
        <div class="row" style="gap:5px;align-items:center"><input type="checkbox" data-son="${i}" ${s.on ? 'checked' : ''} style="width:auto"><canvas data-th="${i}" width="40" height="28" style="border:2px solid ${s.color};border-radius:4px;background:#fff"></canvas>
        <input data-sl="${i}" value="${esc(s.label)}" style="flex:1;font-size:12px"><button class="b ghost sm" data-sx="${i}" title="удалить образец">✕</button></div>
        ${(s.extra || []).length ? `<div style="margin:2px 0 0 24px;font-size:11px" class="mute">ещё образцы: ${s.extra.map((e, k) => `<canvas data-ex="${i}:${k}" width="28" height="20" style="border:1px solid ${s.color};border-radius:3px;vertical-align:middle;background:#fff"></canvas><a href="#" data-exd="${i}:${k}" title="убрать этот образец" style="font-size:11px">✕</a>`).join(' ')}</div>` : ''}
        ${s.seg > 0 ? `<div style="font-size:12px;margin:2px 0 0 24px">лента: ${found} сегм. × ${Math.round(s.seg * 1000)} мм = <b>${(found * s.seg).toFixed(1)} м</b> → ${Math.ceil(found * s.seg / (s.reel || 5) - 1e-6)} бухт по ${s.reel || 5} м (в КП — бухты, по помещениям с округлением вверх)</div>` : ''}
        ${s.vec ? `<div class="mute" style="font-size:11px;margin:0 0 0 24px">из объектов DWG${s.block ? ': блок «' + esc(s.block.slice(0, 30)) + '»' : ''} — счёт точный</div>` : ''}
        <div style="font-size:12px;margin:2px 0 0 24px">найдено <b>${found}</b>${s.qty != null ? ` из ${s.qty} по экспликации${found !== s.qty && st.dets.length ? ` <span style="color:#c0392b">(${found > s.qty ? '+' : ''}${found - s.qty})</span>` : ''}` : ''}</div>
        <div style="margin:2px 0 0 24px">${map}</div></div>`;
    }).join('');
    st.samples.forEach((s, i) => { const c = b.querySelector(`[data-th="${i}"]`).getContext('2d'), k = Math.min(40 / s.w, 28 / s.h); c.drawImage(st.cv, s.bb.x, s.bb.y, s.bb.w, s.bb.h, (40 - s.w * k) / 2, (28 - s.h * k) / 2, s.w * k, s.h * k); });
    b.querySelectorAll('[data-ex]').forEach(x => { const [i, k] = x.dataset.ex.split(':').map(Number), e = st.samples[i].extra[k], c = x.getContext('2d'), q = Math.min(28 / e.bb.w, 20 / e.bb.h); c.drawImage(st.cv, e.bb.x, e.bb.y, e.bb.w, e.bb.h, (28 - e.bb.w * q) / 2, (20 - e.bb.h * q) / 2, e.bb.w * q, e.bb.h * q); });
    b.querySelectorAll('[data-exd]').forEach(x => x.onclick = e => { e.preventDefault(); const [i, k] = x.dataset.exd.split(':').map(Number); st.samples[i].extra.splice(k, 1); drawSamples(); });
    b.querySelectorAll('[data-ss]').forEach(x => x.onclick = e => { if (e.target.closest('input,select,button')) return; st.selSample = +x.dataset.ss; drawSamples(); });
    b.querySelectorAll('[data-son]').forEach(x => x.onchange = () => { st.samples[+x.dataset.son].on = x.checked; draw(); results(); });
    b.querySelectorAll('[data-sl]').forEach(x => x.onchange = () => { const q = st.samples[+x.dataset.sl]; q.label = x.value; const fr = /рамк/i.test(q.label) ? +((q.label.match(/(\d)\s*-?\s*пост/i) || q.label.match(/(\d)/) || [])[1] || 0) : 0; q.frame = fr; if (!q.manualA) classify(q); drawSamples(); results(); });
    b.querySelectorAll('[data-sk]').forEach(x => x.onclick = e => { e.preventDefault(); const q = st.samples[+x.dataset.sk]; if (q.kind === 'eui') { q.kind = 'light'; const r = KPM.suggest(q.label); q.a = r.a; q.why = r.why; q.alts = r.alts; q.vid = ''; } else { q.kind = 'eui'; q.vid = (VOLTUM.mapType(q.label).id || ''); q.a = ''; } drawSamples(); results(); });
    b.querySelectorAll('[data-sv]').forEach(x => x.onchange = () => { st.samples[+x.dataset.sv].vid = x.value; results(); });
    b.querySelectorAll('[data-sa]').forEach(x => x.onchange = () => { const v = x.value.trim(), it = MT.get(v), q = st.samples[+x.dataset.sa]; if (it) { q.a = it.a; q.why = 'выбрано вручную'; q.manualA = true; } else if (!v) { q.manualA = false; classify(q); } else q.a = v; drawSamples(); results(); });
    b.querySelectorAll('[data-sx]').forEach(x => x.onclick = () => { const i = +x.dataset.sx; st.samples.splice(i, 1); st.dets = st.dets.filter(d => d.ti !== i).map(d => (d.ti > i ? Object.assign(d, { ti: d.ti - 1 }) : d)); st.selSample = 0; drawSamples(); draw(); results(); });
  }
  /* ---------- поиск ---------- */
  $('#dThr').oninput = e => { $('#dThrV').textContent = e.target.value; };
  /** Шаблоны поиска позиции: основной образец и дополнительные (тот же значок, нарисованный чуть иначе). */
  const tplsOf = (s, i, onlyNew) => [...(onlyNew ? [] : [{ s, i }]), ...(s.extra || []).filter(e => !onlyNew || !e.used).map(e => ({ s: Object.assign({}, e, { label: s.label }), i, ex: e }))];
  const near = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), I = ix * iy, U = a.w * a.h + b.w * b.h - I;
    // тот же значок (повёрнутый под углом находится дважды со сдвигом) — центры ближе ~¾ размера; соседние значки вплотную — дальше
    return I / U > 0.3 || Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) < (Math.max(a.w, a.h) + Math.max(b.w, b.h)) / 2 * 0.77; };
  /** Поиск по списку шаблонов {s, i}; append — добавить к найденному, ничего не сбрасывая. */
  async function runFind(act, append) {
    st.rgb = st.rgb || SYM.rgbOf(st.cv);
    // ЭУИ «модулями в рамках»: модуль внутри квадратного значка легенды ищется сам по себе (на плане модули стоят в общей рамке)
    let modF = [];
    let euiAct = act.filter(o => { const q = st.samples[o.i]; return q && q.kind === 'eui'; });   // модули — только у образцов ЭУИ (светильники ищутся как раньше)
    // «Найти ещё» по модулям: классифицировать по ВСЕМ образцам ЭУИ (иначе каждый квадрат плана достаётся единственному новому образцу — все розетки становились «интернет двойная»), добавлять только новые позиции
    if (st.mode === 'eui' && euiAct.length && append && st.modScheme) { const want = new Set(euiAct.map(o => o.i));
      const all = st.samples.map((q, i) => ({ s: q, i })).filter(o => o.s.on && o.s.kind === 'eui' && !o.s.mark && !o.s.vec);
      const mf = SYM.findModules(st.rgb, st.cv.width, st.cv.height, st.ink, all.map(o => o.s), st.region, st.exclude, { size: st.modScheme });
      if (mf.handled.length) { modF = mf.found.map(d => Object.assign(d, { ti: all[d.ti].i, grp: 'mod' })).filter(d => want.has(d.ti) && !st.dets.some(o => near(o, d)));
        const h = new Set(euiAct); act = act.filter(o => !h.has(o)); }
      euiAct = []; }
    if (st.mode === 'eui' && euiAct.length) { const mf = SYM.findModules(st.rgb, st.cv.width, st.cv.height, st.ink, euiAct.map(o => o.s), st.region, st.exclude, append && st.modScheme ? { size: st.modScheme } : null); SYM._dbgMF = [mf.n, mf.got];
      if (!append) st.modScheme = mf.handled.length ? mf.size : 0;
      if (mf.handled.length) { const h = new Set(mf.handled.map(k => euiAct[k])); modF = mf.found.map(d => Object.assign(d, { ti: euiAct[d.ti].i, grp: 'mod' })); act = act.filter(o => !h.has(o));
        // модули с жирным контуром (другой цвет механизма) или слитые с рамкой квадратами не находятся — дополнить поиском по рисунку в масштабе модулей плана
        if (mf.size && mf.tplSize && SYM.cfg.modNcc) { const hs = [...h].filter(o => (o.g || o.s.g)), k = mf.size / mf.tplSize, keep = SYM.scales, W = st.cv.width, rgb = st.rgb;
          const white = d => { let wn = 0, n = 0; for (let y = Math.round(d.y + d.h * 0.2); y < d.y + d.h * 0.8; y += 2) for (let x = Math.round(d.x + d.w * 0.2); x < d.x + d.w * 0.8; x += 2) { const q = (y * W + x) * 4; n++; if (Math.min(rgb[q], rgb[q + 1], rgb[q + 2]) > 238) wn++; } return n && wn / n > 0.4; };
          SYM.scales = [k * 0.95, k, k * 1.08]; let f2 = [];
          try { f2 = await SYM.find(st.ink, hs.map(o => ({ g: o.g || o.s.g, w: o.w || o.s.w, h: o.h || o.s.h })), 0.6, st.region, p => prog(`Дополняю модули… ${Math.round(p * 100)}%`)); } catch (e) { } finally { SYM.scales = keep; }
          let add = 0; f2.forEach(d => { d.ti = hs[d.ti].i; d.grp = 'modncc'; if (!white(d) && !modF.some(o => near(o, d)) && !(st.exclude || []).some(e => d.x + d.w / 2 > e.x0 && d.x + d.w / 2 < e.x1 && d.y + d.h / 2 > e.y0 && d.y + d.h / 2 < e.y1)) { modF.push(d); add++; } }); st._modNcc = add; } } }
    // ЭУИ «плашками»: маленькие квадраты со светлой цветной заливкой и рисунком внутри (на плане мельче легенды, столбиком)
    if (st.mode === 'eui' && !modF.length) { const eA = act.filter(o => { const q = st.samples[o.i]; return q && q.kind === 'eui'; });
      if (eA.length >= 2) { const bf = SYM.findBadges(st.rgb, st.cv.width, st.cv.height, eA.map(o => o.s), st.region, st.exclude);
        if (bf.handled.length) { const h = new Set(bf.handled.map(k => eA[k])); modF = bf.found.map(d => Object.assign(d, { ti: eA[d.ti].i, grp: 'badge' })); act = act.filter(o => !h.has(o)); } } }
    if (!act.length) { const found0 = dropLearned(dropText(modF)); if (!append) { st.dets = st.dets.filter(d => d.mark).concat(found0); st.rejected = []; } else { const f = found0.filter(d => !st.dets.some(o => near(o, d))); f.forEach(d => { d.added = true; }); st.dets.push(...f); } assignRooms(); return found0.length; }
    let byC = SYM.findByColor(st.rgb, st.cv.width, st.cv.height, st.ink, act.map(o => o.s), st.region);
    const k = SYM.cfg.forceK || (byC.size && byC.tplSize ? (byC.size + 2) / (byC.tplSize + 2) : 1);
    if (SYM.cfg.rescale !== false && Math.abs(k - 1) > 0.08 && k > 0.3 && k < 3) {
      prog('Уточняю образцы…');
      const cv2 = await renderPage(SC * k), ink2 = SYM.ink(cv2), rgb2 = SYM.rgbOf(cv2);
      const bbs = act.map(o => { const b = o.s.bb, m = 3; return SYM.cropIcon(ink2, { x0: b.x * k - m, x1: (b.x + b.w) * k + m, y0: b.y * k - m, y1: (b.y + b.h) * k + m }) || { x: Math.round(b.x * k), y: Math.round(b.y * k), w: Math.max(4, Math.round(b.w * k)), h: Math.max(4, Math.round(b.h * k)) }; });
      st._tpl = { cv2, bbs, k }; byC = SYM.findByColor(st.rgb, st.cv.width, st.cv.height, st.ink, act.map(o => o.s), st.region, { rgb: rgb2, W: cv2.width, ink: ink2, bbs });
    }
    if (!append) st.symSize = [byC.size, byC.tplSize, st._tpl ? st._tpl.k : 1];
    let found = byC.found.map(d => Object.assign(d, { ti: act[d.ti].i })).concat(modF);
    const rest = byC.noColor.map(k => act[k]);
    // образец «с заливкой», а по заливке на плане почти ничего не нашлось (на плане заливка — крошечные кусочки внутри значка): искать и по цвету рисунка
    if (st.mode === 'eui' && !SYM.cfg.noWeakRest) act.forEach((o, k) => { if (byC.noColor.includes(k)) return; const n = byC.found.filter(d => d.ti === o.i).length; if (n < 3) { found = found.filter(d => d.ti !== o.i); rest.push(o); } });
    // цветные значки без контура — по цветовой маске (4 поворота); чёрно-белые — по рисунку
    const byCol = new Map(), bw = [];
    rest.forEach(o => { const gc = SYM.glyphColor(st.rgb, st.cv.width, o.s.bb); if (!gc) { bw.push(o); return; } o.gbb = gc.bb; const c = gc.c, key = c.map(v => v >> 5).join(','); if (!byCol.has(key)) byCol.set(key, { c, list: [] }); byCol.get(key).list.push(o); });
    const addF = (f2, list) => f2.forEach(d => { d.ti = list[d.ti].i; d.grp = 'm' + d.ti + '#' + (d.r || 0); if (!found.some(o => near(o, d))) found.push(d); });
    // масштаб значков плана для каждого цвета: толщина цветных пятен на плане против толщины пятна в образце (в таблице значки часто крупнее)
    // цветные размерные числа («150», «900») — компактные пятна размером меньше значка: в оценку масштаба не брать
    const inText = b => { const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; return st.items.some(t => cx >= t.x - 1 && cx <= t.x + t.w + 1 && cy >= t.y - t.h - 1 && cy <= t.y + 2); };
    const groups = [...byCol.values()].map(({ c, list }) => {
      const mi = SYM.colorInk(st.rgb, st.cv.width, st.cv.height, c), tpl = list.map(o => { const m = SYM.colorInk(st.rgb, st.cv.width, st.cv.height, c, o.gbb || o.s.bb); return SYM.trimFrame(m) || m; });
      const ts = tpl.map(m => { const b = SYM.blobSides(m); return b.length ? b.sort((p, q) => q.a - p.a)[0].s : 0; }).filter(Boolean), t0 = ts.length ? ts.sort((p, q) => p - q)[ts.length >> 1] : 0;
      const ps = t0 ? SYM.blobSides(mi, st.region, st.exclude).filter(b => SYM.cfg.oldKk || (!(b.l > b.s * 2.5) && !inText(b))).map(b => b.s).filter(v => v >= 5 && v <= t0 * 1.6) : [];   /* вытянутые пятна (цветные стены, линии) — не значки */ let kk = null;
      if (ps.length >= 3) { const hist = {}; ps.forEach(v => { hist[v] = (hist[v] || 0) + 1; }); let mode = 0, best = 0; for (const k in hist) { let cc = 0; if (SYM.cfg.oldKk) cc = hist[k] + (hist[+k - 1] || 0) * 0.5 + (hist[+k + 1] || 0) * 0.5; else for (const j in hist) if (Math.abs(j - k) <= Math.max(1, k * 0.12)) cc += hist[j]; if (cc > best || (cc === best && +k > mode)) { best = cc; mode = +k; } } kk = mode / t0; }   /* окно ±12 %: размытый пик значков против острого пика мелких кусочков */
      return { c, list, mi, tpl, kk, n: ps.length }; });
    const ks = groups.map(g => g.kk).filter(v => v != null).sort((a, b) => a - b), kMed = ks.length ? ks[ks.length >> 1] : null;
    st._scaleDbg = groups.map(g => [g.c.join(','), g.kk && +g.kk.toFixed(2), g.n]);
    let gi = 0; for (const { c, list, mi, tpl, kk: k0 } of groups) {
      prog(`Ищу цветные значки… ${++gi}/${groups.length}`);
      const kk = k0 != null ? k0 : kMed;   // мало пятен этого цвета — масштаб как у остальных значков листа
      const scales = kk != null && (kk < 0.85 || kk > 1.18) ? [kk * 0.86, kk * 0.93, kk, kk * 1.08, kk * 1.16].filter(v => v > 0.25 && v < 2) : null;
      const keepSc = SYM.scales; if (scales) SYM.scales = scales.concat([0.86, 0.93, 1]);
      let f2; try { f2 = await SYM.find(mi, tpl, Math.max(0.6, +$('#dThr').value - 0.08), st.region, p => prog(`Ищу цветные значки… ${gi}/${groups.length}: ${Math.round(p * 100)}%`)); } finally { SYM.scales = keepSc; }
      // у значка цвета в рамке примерно столько же, сколько в образце; кусок цветной линии (штрихпунктир) — заметно меньше
      { const dens = (m, x0, y0, w, h) => { let sum = 0, n = 0; for (let y = Math.max(0, y0); y < Math.min(m.h, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(m.w, x0 + w); x++) { sum += m.g[y * m.w + x]; n++; } return n ? sum / n : 0; };
        const td = tpl.map(m => dens(m, 0, 0, m.w, m.h));
        f2 = f2.filter(d => dens(mi, d.x, d.y, d.w, d.h) >= td[d.ti] * 0.6); }
      // одно цветное пятно — столько значков, сколько в нём помещается по длине (точка — один, блок из двух розеток — два)
      { const tl = tpl.map(m => { const b = SYM.blobSides(m); return b.length ? b.sort((p, q) => q.a - p.a)[0].l : 0; }), k = kk || 1;
        const cores = SYM.blobSides(mi, st.region, st.exclude), own = new Map();
        f2.forEach(d => { let bi = -1, bo = 0; cores.forEach((c, ci) => { const ox = Math.min(d.x + d.w, c.x1) - Math.max(d.x, c.x0), oy = Math.min(d.y + d.h, c.y1) - Math.max(d.y, c.y0); if (ox > 0 && oy > 0 && ox * oy > bo) { bo = ox * oy; bi = ci; } }); if (bi >= 0) { if (!own.has(bi)) own.set(bi, []); own.get(bi).push(d); } });
        const drop = new Set(); own.forEach((ds, ci) => { const L = tl[ds[0].ti] * k, n = L > 4 ? Math.max(1, Math.round(cores[ci].l / L)) : ds.length;
          if (L > 4 && cores[ci].l > L * 5 && SYM.cfg.wallDrop !== false) { ds.forEach(d => drop.add(d)); return; }   // пятно в 5+ раз длиннее значка — цветная стена / перегородка, а не значки
          if (ds.length > n) ds.sort((a, b) => b.c - a.c).slice(n).forEach(d => drop.add(d)); });
        f2 = f2.filter(d => !drop.has(d)); }
      addF(f2, list);
    }
    if (bw.length) { const f2 = await SYM.find(st.ink, bw.map(o => o.s), +$('#dThr').value, st.region, p => prog(`Ищу значки… ${Math.round(p * 100)}%`)); addF(f2, bw); }
    // один значок — одна отметка: перекрывающиеся оставить лучший (соседние значки вплотную — разные)
    found.sort((a, b) => (b.c || 0) - (a.c || 0)); { const keep = []; for (const d of found) if (!keep.some(o => near(o, d))) keep.push(d); found = keep; }
    const allS = st.samples.flatMap(s => [s.bb, ...(s.extra || []).map(e => e.bb)]);
    // ЭУИ цветными КВАДРАТНЫМИ значками (розетки в квадрате) из тонких линий (сглаживание «рвёт» цветную маску): позиция почти не нашлась — маска по оттенку с мягким порогом, 4 поворота, масштаб плана
    if (st.mode === 'eui' && !append && !SYM.cfg.noChroma) { const eAll = act.filter(o => o.s.kind === 'eui' && !o.ex && Math.max(o.s.bb.w, o.s.bb.h) < 1.35 * Math.min(o.s.bb.w, o.s.bb.h) && !/подсветк|лент|вывод\s|провод/i.test(o.s.label)), weak = eAll.filter(o => SYM.cfg.chromaAll !== false || found.filter(d => d.ti === o.i).length < 6);   /* все квадратные цветные: добавляется только то, чего ещё нет */
      if (weak.length) { prog('Доискиваю цветные значки…'); try { const add = (await chromaFind(eAll, weak)).filter(d => !found.some(o => near(o, d)));
        // принимаем по позиции, только если обычный поиск явно провалился: новых много (≥10) и не меньше, чем уже найдено (иначе это шум на хорошем листе)
        const nNew = {}, nOld = {}; add.forEach(d => { nNew[d.ti] = (nNew[d.ti] || 0) + 1; }); found.forEach(d => { nOld[d.ti] = (nOld[d.ti] || 0) + 1; });
        add.filter(d => nNew[d.ti] >= Math.max(10, nOld[d.ti] || 0)).forEach(d => { if (!found.some(o => near(o, d))) found.push(d); }); } catch (e) { console.warn(e); } } }
    found = found.filter(d => !(st.exclude || []).some(e => d.x + d.w / 2 > e.x0 && d.x + d.w / 2 < e.x1 && d.y + d.h / 2 > e.y0 && d.y + d.h / 2 < e.y1)).filter(d => !st.samples.some(s => d.x < s.bb.x + s.bb.w && d.x + d.w > s.bb.x && d.y < s.bb.y + s.bb.h && d.y + d.h > s.bb.y));
    found = dropLearned(dropText(found));
    if (!append) { st.dets = st.dets.filter(d => (d.vec && st.samples[d.ti] && st.samples[d.ti].vec) || d.mark).concat(found.filter(d => !st.samples[d.ti] || !st.samples[d.ti].vec)); st.rejected = []; }
    else { // добавить только новое: не там, где уже есть значок, и не там, где значок удалён вручную
      found = found.filter(d => !st.dets.some(o => near(o, d)) && !(st.rejected || []).some(o => near(o, d)));
      if (found.length > Math.max(150, st.dets.length * 1.5)) throw new Error(`по новому образцу нашлось ${found.length} совпадений — он похож на линии плана, а не на значок. Уберите этот образец (✕ у миниатюры) и обведите значок плотнее, без соседних линий`);
      found.forEach(d => { d.added = true; }); st.dets.push(...found); }
    assignRooms(); return found.length;
  }
  /** Поиск по маске оттенка: пиксель «того же цвета», если оттенок близок и есть хоть какая-то насыщенность (сглаженные тонкие линии бледнее). */
  async function chromaFind(eAll, weak) {
    const W = st.cv.width, H = st.cv.height, rgb = st.rgb, hue = c => Math.atan2(Math.sqrt(3) * (c[1] - c[2]), 2 * c[0] - c[1] - c[2]), dh = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 2 * Math.PI - d); };
    const items = eAll.map(o => { const gc = SYM.glyphColor(rgb, W, o.s.bb); return gc ? { o, gc, h: hue(gc.c) } : null; }).filter(Boolean);
    const hs = []; items.forEach(it => { let g = hs.find(q => dh(q.h, it.h) < 0.35); if (!g) hs.push(g = { h: it.h, c: it.gc.c, list: [] }); g.list.push(it); });
    const out = [], wset = new Set(weak.map(o => o.i)); st._chromaDbg = []; st._chromaK = [];
    for (const g of hs) { if (!g.list.some(it => wset.has(it.o.i))) continue;
      const mask = (x0, y0, w, h) => { const m = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = ((y + y0) * W + x + x0) * 4, r = rgb[k], gg = rgb[k + 1], b = rgb[k + 2], s2 = Math.max(r, gg, b) - Math.min(r, gg, b); m[y * w + x] = s2 >= 15 && dh(hue([r, gg, b]), g.h) < 0.5 ? 1 : 0; } return { g: m, w, h }; };
      const mi = mask(0, 0, W, H), rot = m => { const o = new Float32Array(m.w * m.h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) o[x * m.h + (m.h - 1 - y)] = m.g[y * m.w + x]; return { g: o, w: m.h, h: m.w }; };
      const tpl = [], who = []; g.list.forEach(it => { const b = it.o.gbb || it.gc.bb; let t = mask(b.x, b.y, b.w, b.h); for (let r = 0; r < 4; r++) { tpl.push(t); who.push(it.o.i); t = rot(t); } });
      // масштаб значков плана — перебором: при каком масштабе слабые образцы находятся чаще всего (уверенно)
      const keep = SYM.scales, wt = [], ww = []; tpl.forEach((t, i) => { wt.push(t); ww.push(i); });   /* все образцы цвета: рисунок образца может не совпадать, а квадрат значка — совпадает */
      let k = 1, kb = -1; try { for (let sc = 0.55; sc <= 1.21; sc += 0.05) { SYM.scales = [sc]; const f0 = await SYM.find(mi, wt, 0.55, st.region, () => {}); const n = f0.filter(d => d.c >= 0.58).length; if (n > kb) { kb = n; k = sc; } prog(`Доискиваю цветные значки: масштаб ${sc.toFixed(2)}…`); } } finally { SYM.scales = keep; }
      SYM.scales = [k * 0.95, k, k * 1.05]; (st._chromaK = st._chromaK || []).push([+k.toFixed(2), kb, g.list.map(it => it.o.i).join(",")]);
      let f; try { f = await SYM.find(mi, tpl, 0.55, st.region, p => prog(`Доискиваю цветные значки… ${Math.round(p * 100)}%`)); } finally { SYM.scales = keep; }
      // вид — по плотности маски в середине и в целом (кольцо розетки — пусто в центре; залитый квадрат, заглушка — плотно), ближайший образец этого цвета
      const feat = (m, x0, y0, w, h) => { let a = 0, n = 0, ca = 0, cn = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x0 + x, Y = y0 + y; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue; const v = m.g[Y * m.w + X]; a += v; n++; if (x > w * 0.25 && x < w * 0.75 && y > h * 0.25 && y < h * 0.75) { ca += v; cn++; } } return [n ? a / n : 0, cn ? ca / cn : 0]; };
      const tf = []; for (let i = 0; i < tpl.length; i += 4) tf.push({ i: who[i], f: feat(tpl[i], 0, 0, tpl[i].w, tpl[i].h) });
      f.forEach(d => { const q = feat(mi, d.x, d.y, d.w, d.h), full = q[1] >= 0.93, own = tf.find(t => t.i === who[d.ti]); let bi = who[d.ti];
        // середина залита целиком — залитый квадрат / заглушка, иначе — «пустой» значок (кольцо розетки); внутри своего класса — свой образец или ближайший по плотности
        if (own && (own.f[1] >= 0.9) !== full) { let bv = 1e9; tf.filter(t => (t.f[1] >= 0.9) === full).forEach(t => { const v = Math.abs(t.f[0] - q[0]); if (v < bv) { bv = v; bi = t.i; } }); } d.ti = bi; d._t = true; d._f = q.map(v => +v.toFixed(2)); });
      (st._chromaDbg = st._chromaDbg || []).push({ tf: tf.map(t => [t.i, t.f.map(v => +v.toFixed(2))]), d: f.slice(0, 60).map(d => [d.ti, d._f, d.w, Math.round(d.x), Math.round(d.y)]) });
      const byS = {}; f.forEach(d => { byS[d.ti] = (byS[d.ti] || 0) + 1; });
      const onText = d => { const cx = d.x + d.w / 2, cy = d.y + d.h / 2; return st.items.some(t => !/^\s*$/.test(t.s) && cx >= t.x - 1 && cx <= t.x + t.w + 1 && cy >= t.y - t.h && cy <= t.y + 1); };   // цветные размеры («300», «305») — не значки
      f.filter(d => wset.has(d.ti) && byS[d.ti] <= 250 && !onText(d)).forEach(d => { d.grp = 'chroma'; d.r = 0; out.push(d); }); }
    st._chroma = out.length; return out;
  }
  /** Найти по маркам (текст) — точно и мгновенно. */
  function runMarks(idx) {
    let n = 0; st.samples.forEach((s, i) => { if (!s.mark || !s.on || (idx != null && idx !== i)) return;
      st.dets = st.dets.filter(d => d.ti !== i || d.manual); const f = findMarks(s, i).filter(d => !st.dets.some(o => o.ti === i && near(o, d)) && !(st.rejected || []).some(o => near(o, d))); st.dets.push(...f); n += f.length; });
    assignRooms(); return n;
  }
  $('#dFind').onclick = async () => {
    if (st.samples.some(s => s.mark && s.on)) { st.dets = st.dets.filter(d => !st.samples[d.ti] || !st.samples[d.ti].mark || d.manual); }
    const nm = runMarks();
    const act = st.samples.map((s, i) => ({ s, i })).filter(o => o.s.on && !o.s.vec && !o.s.mark).flatMap(o => tplsOf(o.s, o.i));
    if (!act.length && nm) { setMsg(`Найдено по маркам (подписям на плане): ${nm}. Сверьте с ведомостью справа.`); drawSamples(); draw(); drawGroups(); results(); return; }
    if (!act.length) { setMsg(st.samples.some(s => s.vec) ? 'Все позиции посчитаны по объектам DWG. Чтобы искать по картинке — обведите значок инструментом «▭ образец».' : 'Нет образцов для поиска.'); return; }
    $('#dFind').disabled = true; prog('Ищу значки… 0%');
    st.textDropped = 0; st.learnDropped = 0; if (window.FEEDBACK) { try { await Promise.race([FEEDBACK.examples(), new Promise(r => setTimeout(r, 5000))]); } catch (e) { } }
    try { await runFind(act, false); st.samples.forEach(s => (s.extra || []).forEach(e => { e.used = true; }));
      { const un = st.dets.filter(d => d.unsure).length; st._unsure = un; }
      // позиции легенды с другого листа, которых на этом плане нет, — не считаются (галочку можно вернуть)
      st._offSheet = 0; st.samples.forEach((s, i) => { if (s.fromSheet && s.on && !st.dets.some(d => d.ti === i)) { s.on = false; s.why = `с листа ${s.fromSheet}, на этом плане не найдено`; st._offSheet++; } });
      if (st._offSheet) { drawSamples(); results(); }
      setMsg(`Найдено значков: ${st.dets.length}.${st._unsure ? ` Мелкие модули: рамки и число постов найдены, но вид у ${st._unsure} не уверен (помечены «?») — выберите позицию в списке и щёлкайте «⇄ тип» по значкам; удобнее всего с увеличением.` : ''}${st.textDropped ? ` Отброшено похожих на текст (буквы, подписи): ${st.textDropped}.` : ''}${st.learnDropped ? ` Отброшено по правкам пользователей (такое удаляли в других проектах): ${st.learnDropped}.` : ''} Сверьте с экспликацией (справа), удалите лишние («✕ значок»), добавьте пропущенные («＋ значок»). Не нашлась часть значков одной позиции — «⊕ ещё образец» по пропущенному значку и «Найти ещё».`);
    } catch (err) { setMsg('Поиск не удался: ' + err.message); }
    prog(''); $('#dFind').disabled = false; drawSamples(); draw(); drawGroups(); results();
  };
  $('#dMore').onclick = async () => {
    const i = st.selSample, s = st.samples[i]; if (!s) { setMsg('Выберите позицию в списке образцов.'); return; }
    if (!st.dets.length) { $('#dFind').click(); return; }
    let act = tplsOf(s, i, true); const onlyNew = act.length > 0; if (!onlyNew) act = tplsOf(s, i);
    $('#dMore').disabled = true; prog('Ищу ещё… 0%');
    try { const before = st.dets.filter(d => d.ti === i && !d.off).length, n = await runFind(act, true); (s.extra || []).forEach(e => { e.used = true; });
      // ЭУИ: значок, обведённый на плане, находит все похожие квадраты — какой это вид (одно-/двухклавишный, проходной…), решает рисунок внутри по легенде
      let moved = '';
      if (st.mode === 'eui') { const eS = st.samples.map((q, k) => ({ q, k })).filter(o => o.q.kind === 'eui' && o.q.on && !o.q.mark), nd = st.dets.filter(d => d.added && d.ti === i && !d.manual);
        if (eS.length >= 2 && nd.length) { const cl = SYM.findBadges(st.rgb, st.cv.width, st.cv.height, eS.map(o => o.q), null, null, nd); const mv = {};
          nd.forEach((d, j) => { const c = cl[j]; if (c && eS[c.ti].k !== i) { d.ti = eS[c.ti].k; mv[d.ti] = (mv[d.ti] || 0) + 1; } });
          const parts = Object.entries(mv).map(([k, v]) => `${v} — «${st.samples[k].label.slice(0, 30)}»`); if (parts.length) { moved = ` Разнесено по видам по рисунку внутри: ${parts.join(', ')}.`; assignRooms(); } } }
      setMsg(`«${s.label.slice(0, 40)}»: найдено ещё ${n} (было ${before}, стало ${before + n})${onlyNew ? ` — по ${act.length} доп. образц${act.length === 1 ? 'у' : 'ам'}` : ' — по всем образцам позиции'}. Новые отмечены точкой.${moved} Если остались пропущенные — ещё «⊕ ещё образец».`);
    } catch (err) { setMsg('Поиск не удался: ' + err.message); }
    prog(''); $('#dMore').disabled = false; drawSamples(); draw(); drawGroups(); results();
  };
  /* ---------- PDF листа с разметкой ---------- */
  $('#dPdfOut').onclick = async () => {
    if (!st.cv) { setMsg('Сначала откройте лист.'); return; }
    const btn = $('#dPdfOut'); btn.disabled = true; prog('Готовлю PDF…');
    try {
      const W = st.cv.width; let H = st.cv.height, c = document.createElement('canvas'); c.width = W; c.height = H; let x = c.getContext('2d');
      x.drawImage(st.cv, 0, 0); const lw = Math.max(2, W / 1400), fs = Math.max(14, W / 160);
      // значки — рамкой цвета позиции
      for (const d of st.dets) { const q = st.samples[d.ti]; if (!q || !q.on || d.off) continue; x.strokeStyle = q.color; x.lineWidth = lw * 1.6; x.strokeRect(d.x - 1, d.y - 1, d.w + 2, d.h + 2); }
      drawFrames(x, lw, fs * 0.8);
      // помещения
      st.rooms.forEach(rm => { if (rm.x == null) return; x.font = `bold ${fs * 0.8}px system-ui, sans-serif`; x.lineWidth = fs / 5; x.strokeStyle = '#fff'; x.strokeText(rm.name, rm.x, rm.y); x.fillStyle = '#2c3e50'; x.fillText(rm.name, rm.x, rm.y); });
      // легенда: позиции, количество, рамки
      const act = st.samples.map((q, i) => ({ q, i })).filter(o => o.q.on), cnt = i => st.dets.filter(d => d.ti === i && !d.off).length;
      const fc = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; Object.values(st.samples.some(q => q.kind === 'eui') ? frameCounts() : {}).forEach(f => { for (const k in fc) fc[k] += f[k] || 0; });
      const lines = act.map(o => ({ col: o.q.color, t: o.q.seg > 0 ? `${o.q.label.slice(0, 60)} — ${(cnt(o.i) * o.q.seg).toFixed(1)} м` : `${o.q.label.slice(0, 60)} — ${cnt(o.i)} шт` })).concat(Object.values(fc).some(Boolean) ? [1, 2, 3, 4, 5].filter(k => fc[k]).map(k => ({ col: FCOL[k], t: `Рамка на ${k} пост${k === 1 ? '' : k < 5 ? 'а' : 'ов'} — ${fc[k]} шт`, frame: true })) : []);
      x.font = `${fs}px system-ui, sans-serif`; const bw = Math.max(...lines.map(l => x.measureText(l.t).width), x.measureText('Найдено по чертежу').width) + fs * 3, bh = (lines.length + 1.6) * fs * 1.35;
      if (st.dwg) { // DWG: легенда — полосой над чертежом, чтобы не закрывать план
        const c2 = document.createElement('canvas'); c2.width = W; c2.height = H + bh + fs * 2; const x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, W, c2.height); x2.drawImage(c, 0, bh + fs * 2);
        c = c2; x = x2; H = c2.height; x.font = `${fs}px system-ui, sans-serif`; }
      const bx = fs, by = fs; x.fillStyle = 'rgba(255,255,255,.93)'; x.fillRect(bx, by, bw, bh); x.strokeStyle = '#333'; x.lineWidth = lw; x.strokeRect(bx, by, bw, bh);
      x.fillStyle = '#000'; x.font = `bold ${fs}px system-ui, sans-serif`; x.fillText(st.dwg ? `Найдено по чертежу · ${st.dwg.name}` : `Найдено по чертежу · лист ${st.page}`, bx + fs * 0.6, by + fs * 1.3); x.font = `${fs}px system-ui, sans-serif`;
      lines.forEach((l, k) => { const yy = by + fs * 1.3 + (k + 1) * fs * 1.35; x.strokeStyle = l.col; x.lineWidth = lw * (l.frame ? 2.2 : 1.6); x.strokeRect(bx + fs * 0.6, yy - fs * 0.8, fs * 1.2, fs * 0.9); x.fillStyle = '#000'; x.fillText(l.t, bx + fs * 2.2, yy); });
      if (!window.jspdf) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = (window.DOC_VENDOR && DOC_VENDOR.jspdf) || 'vendor/jspdf.umd.min.js'; sc.onload = ok; sc.onerror = () => no(new Error('не загрузился jsPDF')); document.head.appendChild(sc); });
      const vp = st.dwg ? { width: W / SC, height: H / SC } : (await st.doc.getPage(st.page)).getViewport({ scale: 1 }), mm = v => v * 25.4 / 72, pw = mm(vp.width), ph = mm(vp.height);
      const doc = new window.jspdf.jsPDF({ orientation: pw > ph ? 'l' : 'p', unit: 'mm', format: [pw, ph] });
      doc.addImage(c.toDataURL('image/jpeg', 0.88), 'JPEG', 0, 0, pw, ph);
      const blob = doc.output('blob'), name = st.dwg ? `${st.dwg.name.replace(/\.(dwg|dxf)$/i, '')}_разметка.pdf` : `Лист_${st.page}_разметка.pdf`;
      if (!(await MTUI.saveFile(name, blob))) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); }
      setMsg('PDF с разметкой сохранён: ' + name);
    } catch (err) { setMsg('PDF не получился: ' + err.message); }
    prog(''); btn.disabled = false;
  };
  /* ---------- группы одинаковых значков: тип проверяется и меняется сразу для всей группы ---------- */
  function drawGroups() {
    const b = $('#dGroups'); if (!st.dets.length) { b.hidden = true; return; }
    const g = new Map(); st.dets.forEach(d => { const k = d.grp || ('t' + d.ti); if (!g.has(k)) g.set(k, []); g.get(k).push(d); });
    const list = [...g.entries()].sort((p, q) => q[1].length - p[1].length);
    const opts = st.samples.map((s, i) => s.frame ? '' : `<option value="${i}">${esc(s.label.slice(0, 50))}</option>`).join('');
    b.hidden = false;
    b.innerHTML = `<h3>2. Проверьте группы значков</h3><p class="mute" style="margin-top:0">Одинаковые на плане значки собраны в группы. Если тип определён неверно — выберите правильный: он сменится у всей группы. «показать» — подсветить на плане.</p>
      <div style="display:flex;flex-wrap:wrap;gap:8px">${list.map(([k, ds], j) => { const mg = ds.reduce((t, d) => t + (d.margin ?? 1), 0) / ds.length, unsure = mg < 0.08; return `<div style="border:${unsure ? '2px solid #e67e22' : '1px solid var(--line)'};border-radius:8px;padding:5px;width:190px" title="${unsure ? 'Похоже сразу на несколько обозначений — проверьте' : ''}"><div class="row" style="gap:6px;align-items:center"><canvas data-gt="${j}" width="44" height="44" style="border:1px solid #ddd;border-radius:4px"></canvas><div><b>${ds.length} шт</b>${unsure ? ' <span style="color:#e67e22;font-size:12px">проверьте</span>' : ''}<br><a href="#" data-gs="${j}" style="font-size:12px">показать</a></div></div>
        <select data-gsel="${j}" style="width:100%;font-size:12px;margin-top:4px"><option value="-1">— не считать —</option>${opts}</select></div>`; }).join('')}</div>`;
    list.forEach(([k, ds], j) => { const d = ds[0], c = b.querySelector(`[data-gt="${j}"]`).getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 44, 44); const m = Math.max(d.w, d.h) * 0.25; c.drawImage(st.cv, d.x - m, d.y - m, d.w + 2 * m, d.h + 2 * m, 0, 0, 44, 44);
      const sel = b.querySelector(`[data-gsel="${j}"]`); sel.value = ds.every(x => x.off) ? '-1' : String(d.ti);
      sel.onchange = () => { const v = +sel.value; ds.forEach(x => { if (v < 0) x.off = true; else { x.off = false; x.ti = v; } }); drawSamples(); draw(); results(); };
      b.querySelector(`[data-gs="${j}"]`).onclick = e => { e.preventDefault(); st.hl = ds; const r = cv.getBoundingClientRect(); st.view.s = Math.max(st.view.s, 0.6); st.view.x = r.width / 2 - (d.x + d.w / 2) * st.view.s; st.view.y = r.height / 2 - (d.y + d.h / 2) * st.view.s; draw(); cv.scrollIntoView({ behavior: 'smooth', block: 'center' }); }; });
  }
  /* ---------- просмотр ---------- */
  function fit() { const r = cv.getBoundingClientRect(); if (!st.cv || !r.width) return; const s = Math.min(r.width / st.cv.width, r.height / st.cv.height); st.view = { s, x: (r.width - st.cv.width * s) / 2, y: (r.height - st.cv.height * s) / 2 }; }
  $('#dZoomFit').onclick = () => { fit(); draw(); };
  const toImg = (mx, my) => [(mx - st.view.x) / st.view.s, (my - st.view.y) / st.view.s];
  function draw() {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; if (!r.width) return;
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height); if (!st.cv) return;
    ctx.save(); ctx.translate(st.view.x, st.view.y); ctx.scale(st.view.s, st.view.s);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(st.cv, 0, 0);
    const lw = 1.5 / st.view.s;
    if (st.hlRoom >= 0 && st.rooms[st.hlRoom]) { const hc = roomHl(st.hlRoom); if (hc) { ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(hc.cv, 0, 0, hc.cv.width * hc.g, hc.cv.height * hc.g); ctx.restore(); } }
    (st.exclude || []).forEach(e => { ctx.fillStyle = 'rgba(0,0,0,.06)'; ctx.fillRect(e.x0, e.y0, e.x1 - e.x0, e.y1 - e.y0); });
    if (st.region) { ctx.strokeStyle = 'rgba(0,120,255,.5)'; ctx.setLineDash([8 / st.view.s, 6 / st.view.s]); ctx.lineWidth = lw; ctx.strokeRect(st.region.x0, st.region.y0, st.region.x1 - st.region.x0, st.region.y1 - st.region.y0); ctx.setLineDash([]); }
    st.samples.forEach(s => { ctx.strokeStyle = s.color; ctx.lineWidth = lw * 1.5; ctx.strokeRect(s.bb.x, s.bb.y, s.bb.w, s.bb.h); });
    // рамки ЭУИ
    drawFrames(ctx, lw, 11 / st.view.s);
    for (const d of st.dets) { const s = st.samples[d.ti]; if (!s || !s.on || d.off) continue; ctx.strokeStyle = s.color; ctx.lineWidth = lw * 1.6; ctx.strokeRect(d.x, d.y, d.w, d.h); if (d.manual || d.added) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(d.x + d.w, d.y, 3.5 / st.view.s, 0, 7); ctx.fill(); } }
    // значки другого листа («учесть лист N») — серым; вид не уверен (мелкий модуль) — оранжевый «?»
    extDets().forEach(d => { ctx.strokeStyle = 'rgba(90,90,90,.75)'; ctx.setLineDash([3 / st.view.s, 2 / st.view.s]); ctx.lineWidth = lw * 1.4; ctx.strokeRect(d.x, d.y, d.w, d.h); ctx.setLineDash([]); });
    for (const d of st.dets) { if (!d.unsure || d.retyped || d.off) continue; ctx.fillStyle = '#f39c12'; ctx.font = `bold ${10 / st.view.s}px system-ui`; ctx.fillText('?', d.x + d.w + 1 / st.view.s, d.y + 8 / st.view.s); }
    // границы помещений, нарисованные вручную
    st.rooms.forEach((rm, i) => { if (!rm.poly || rm.poly.length < 3) return; const sel = i === st.selRoom;
      ctx.beginPath(); rm.poly.forEach(([px, py], k) => k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath();
      ctx.fillStyle = sel ? 'rgba(230,126,34,.14)' : 'rgba(44,62,80,.07)'; ctx.fill(); ctx.strokeStyle = sel ? '#e67e22' : '#2c3e50'; ctx.lineWidth = lw * (sel ? 2.2 : 1.4); ctx.stroke(); });
    if (st.draft && st.draft.length) { ctx.beginPath(); st.draft.forEach(([px, py], k) => k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); if (st.hover) ctx.lineTo(st.hover[0], st.hover[1]);
      ctx.strokeStyle = '#e67e22'; ctx.lineWidth = lw * 2; ctx.setLineDash([6 / st.view.s, 4 / st.view.s]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#e67e22'; st.draft.forEach(([px, py], k) => { ctx.beginPath(); ctx.arc(px, py, (k ? 3 : 6) / st.view.s, 0, 7); ctx.fill(); }); }
    // зоны помещений: цветная точка у значка
    st.rooms.forEach((rm, i) => { if (rm.x == null) return; ctx.fillStyle = i === st.selRoom ? '#e67e22' : '#2c3e50'; ctx.beginPath(); ctx.arc(rm.x, rm.y, 7 / st.view.s, 0, 7); ctx.fill();
      ctx.font = `bold ${13 / st.view.s}px system-ui`; ctx.lineWidth = 3 / st.view.s; ctx.strokeStyle = '#fff'; ctx.strokeText(rm.name, rm.x + 10 / st.view.s, rm.y + 4 / st.view.s); ctx.fillText(rm.name, rm.x + 10 / st.view.s, rm.y + 4 / st.view.s); });
    if (st.hl) { ctx.strokeStyle = '#ff00aa'; ctx.lineWidth = lw * 3; st.hl.forEach(d => ctx.strokeRect(d.x - 4, d.y - 4, d.w + 8, d.h + 8)); }
    if (drag && drag.rect) { ctx.strokeStyle = '#e67e22'; ctx.lineWidth = lw; ctx.strokeRect(drag.rect.x, drag.rect.y, drag.rect.w, drag.rect.h); }
    ctx.restore();
  }
  const FCOL = { 1: '#7f8c8d', 2: '#16a085', 3: '#2980b9', 4: '#e67e22', 5: '#8e44ad' };
  /** Рамки ЭУИ на плане: цвет — по числу постов, ручные — сплошной линией потолще. */
  function drawFrames(ctx, lw, fs) {
    for (const cl of frameClusters()) { const ds = clDets(cl), n = Math.min(5, postsOf(ds) + (cl.extra || 0)), x0 = Math.min(...ds.map(d => d.x)), y0 = Math.min(...ds.map(d => d.y)), x1 = Math.max(...ds.map(d => d.x + d.w)), y1 = Math.max(...ds.map(d => d.y + d.h));
      if (n < 2 && !cl.manual) continue;
      ctx.strokeStyle = FCOL[n]; ctx.lineWidth = lw * (cl.manual ? 2.2 : 1.4); if (!cl.manual) ctx.setLineDash([5 * lw, 3 * lw]); ctx.strokeRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8); ctx.setLineDash([]);
      ctx.font = `bold ${fs}px system-ui`; ctx.lineWidth = fs / 4; ctx.strokeStyle = '#fff'; const t = ds.length + ' п.'; ctx.strokeText(t, x1 + 6, y0 + fs); ctx.fillStyle = FCOL[n]; ctx.fillText(t, x1 + 6, y0 + fs); }
  }
  function setTool(t) { if (t !== 'poly') st.draft = null; st.tool = t; el.querySelectorAll('[data-tool]').forEach(b => b.className = 'b sm' + (b.dataset.tool === t ? '' : ' ghost')); cv.style.cursor = t === 'pan' ? 'grab' : 'crosshair'; try { nextStep(); } catch (e) { } }
  el.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  let drag = null;
  cv.addEventListener('wheel', e => { if (!st.cv) return; e.preventDefault(); const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, k = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    st.view.x = mx - (mx - st.view.x) * k; st.view.y = my - (my - st.view.y) * k; st.view.s *= k; draw(); }, { passive: false });
  cv.addEventListener('pointerdown', e => { if (!st.cv) return; const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, [x, y] = toImg(mx, my); cv.setPointerCapture(e.pointerId);
    drag = { mx, my, x, y, vx: st.view.x, vy: st.view.y, moved: false }; });
  cv.addEventListener('pointermove', e => { if (st.tool === 'poly' && st.draft && !drag) { const r = cv.getBoundingClientRect(); st.hover = toImg(e.clientX - r.left, e.clientY - r.top); draw(); }
    if (!drag) return; const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; if (Math.hypot(mx - drag.mx, my - drag.my) > 3) drag.moved = true;
    if (st.tool === 'pan' || e.buttons === 4) { st.view.x = drag.vx + mx - drag.mx; st.view.y = drag.vy + my - drag.my; draw(); return; }
    if (st.tool === 'sample' || st.tool === 'region' || st.tool === 'rbox' || st.tool === 'more' || st.tool === 'frame') { const [x, y] = toImg(mx, my); drag.rect = { x: Math.min(x, drag.x), y: Math.min(y, drag.y), w: Math.abs(x - drag.x), h: Math.abs(y - drag.y) }; draw(); } });
  cv.addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null; const { x, y } = d;
    if (st.tool === 'sample' && d.rect && d.rect.w > 4 && d.rect.h > 4) {
      const bb = (st.mode === 'eui' && SYM.squareIn(st.ink, { x0: d.rect.x, x1: d.rect.x + d.rect.w, y0: d.rect.y, y1: d.rect.y + d.rect.h })) || SYM.cropIcon(st.ink, { x0: d.rect.x, x1: d.rect.x + d.rect.w, y0: d.rect.y, y1: d.rect.y + d.rect.h }) || { x: Math.round(d.rect.x), y: Math.round(d.rect.y), w: Math.round(d.rect.w), h: Math.round(d.rect.h) };
      const m = markIn({ x0: d.rect.x, x1: d.rect.x + d.rect.w, y0: d.rect.y, y1: d.rect.y + d.rect.h });
      const same = m && st.samples.findIndex(q => q.mark === m.s);
      if (m && same >= 0) { st.selSample = same; const n = runMarks(same); drawSamples(); drawGroups(); results(); setTool('pan'); setMsg(`Марка «${m.s}» уже есть в списке («${st.samples[same].label.slice(0, 40)}»): найдено ${st.dets.filter(o => o.ti === same).length}.`); draw(); return; }
      const smp = addSample(m ? m.s : st.mode === 'eui' ? 'Розетка' : 'Светильник', bb, null); if (m) setMark(smp, m); smp.man = true;
      st.selSample = st.samples.length - 1;
      if (m) { const n = runMarks(st.selSample); drawSamples(); drawGroups(); results(); setTool('pan'); setMsg(`Образец — марка «${m.s}» (подпись на плане): найдено ${n}. Подпишите позицию и выберите изделие справа.`); draw(); return; }
      drawSamples(); setTool('pan');
      setMsg('Образец добавлен. Подпишите его и выберите изделие справа, затем «Найти значки».');
    } else if (st.tool === 'more' && d.rect && d.rect.w > 4 && d.rect.h > 4) {
      const q = st.samples[st.selSample]; if (!q) { setMsg('Сначала выберите позицию в списке образцов (щелчок по строке).'); }
      else { const bb = (st.mode === 'eui' && SYM.squareIn(st.ink, { x0: d.rect.x, x1: d.rect.x + d.rect.w, y0: d.rect.y, y1: d.rect.y + d.rect.h })) || SYM.cropIcon(st.ink, { x0: d.rect.x, x1: d.rect.x + d.rect.w, y0: d.rect.y, y1: d.rect.y + d.rect.h }) || { x: Math.round(d.rect.x), y: Math.round(d.rect.y), w: Math.round(d.rect.w), h: Math.round(d.rect.h) }, c = SYM.cut(st.ink, bb);
        (q.extra = q.extra || []).push({ bb, g: c.g, w: c.w, h: c.h, used: false, man: true });
        // сам обведённый значок — тоже найденный (если ещё не отмечен)
        if (!st.dets.some(o => near(o, bb))) { st.dets.push({ x: bb.x, y: bb.y, w: bb.w, h: bb.h, ti: st.selSample, c: 1, manual: true }); assignRooms(); }
        drawSamples(); drawGroups(); results();
        setMsg(`К позиции «${q.label.slice(0, 40)}» добавлен образец №${q.extra.length + 1}. Можно обвести ещё, затем «Найти ещё» — найденное раньше сохранится.`); }
    } else if (st.tool === 'frame' && d.rect && d.rect.w > 3 && d.rect.h > 3) { setFrame(d.rect);
    } else if (st.tool === 'region' && d.rect && d.rect.w > 20) { st.region = { x0: d.rect.x, y0: d.rect.y, x1: d.rect.x + d.rect.w, y1: d.rect.y + d.rect.h }; setTool('pan'); }
    else if (!d.moved && st.tool === 'add' && st.samples[st.selSample]) { const s = st.samples[st.selSample]; st.dets.push({ x: x - s.w / 2, y: y - s.h / 2, w: s.w, h: s.h, ti: st.selSample, c: 1, manual: true }); assignRooms(); drawSamples(); drawGroups(); results(); }
    else if (!d.moved && st.tool === 'retype') { const i = st.dets.findIndex(o => x >= o.x - 3 && x <= o.x + o.w + 3 && y >= o.y - 3 && y <= o.y + o.h + 3), q = st.samples[st.selSample];
      if (!q) setMsg('Сначала выберите в списке образцов позицию, в которую перенести значок.'); else if (i >= 0) { const was = st.samples[st.dets[i].ti]; st.dets[i].ti = st.selSample; st.dets[i].retyped = true; drawSamples(); drawGroups(); results(); setMsg(`Значок перенесён: «${(was ? was.label : '?').slice(0, 30)}» → «${q.label.slice(0, 30)}». Щёлкайте следующие или выберите другую позицию в списке.`); } }
    else if (!d.moved && st.tool === 'del') { const i = st.dets.findIndex(o => x >= o.x - 3 && x <= o.x + o.w + 3 && y >= o.y - 3 && y <= o.y + o.h + 3); if (i >= 0) { (st.rejected = st.rejected || []).push(st.dets[i]); st.dets.splice(i, 1); drawSamples(); drawGroups(); results(); } }
    else if (st.tool === 'rbox' && d.rect && d.rect.w > 10 && d.rect.h > 10) { const R = d.rect; setPoly([[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]); }
    else if (!d.moved && st.tool === 'poly') {
      if (!st.rooms[st.selRoom]) { setMsg('Сначала выберите помещение в списке справа (или добавьте «+ помещение»).'); }
      else { st.draft = st.draft || []; const f = st.draft[0];
        if (st.draft.length > 2 && Math.hypot(x - f[0], y - f[1]) < 12 / st.view.s) setPoly(st.draft); else st.draft.push([x, y]); }
    }
    else if (!d.moved && st.tool === 'room' && st.rooms[st.selRoom]) { Object.assign(st.rooms[st.selRoom], { x, y }); rebuildZones(); drawRooms(); results(); }
    draw();
  });
  cv.addEventListener('dblclick', () => { if (st.tool === 'poly' && st.draft) { const P = st.draft.filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 2); if (P.length > 2) setPoly(P); } });
  document.addEventListener('keydown', e => { if (st.tool !== 'poly' || !st.draft || !el.offsetParent) return;
    if (e.key === 'Enter' && st.draft.length > 2) { setPoly(st.draft); e.preventDefault(); } else if (e.key === 'Escape') { st.draft = null; draw(); } else if (e.key === 'Backspace') { st.draft.pop(); draw(); e.preventDefault(); } });
  /** Сохранить границы выбранного помещения: всё внутри — его, у соседних эта часть вычитается. */
  function setPoly(P) {
    const r = st.rooms[st.selRoom]; if (!r || P.length < 3) return;
    r.poly = P.map(p => [Math.round(p[0]), Math.round(p[1])]); r.polyT = Date.now(); st.draft = null; st.hover = null;
    if (r.x == null || !inPoly(r.poly, r.x, r.y)) { const cx = r.poly.reduce((a, p) => a + p[0], 0) / r.poly.length, cy = r.poly.reduce((a, p) => a + p[1], 0) / r.poly.length; r.x = cx; r.y = cy; r._auto = true; }
    rebuildZones(); drawRooms(); drawSamples(); drawGroups(); results(); draw();
    const n = st.dets.filter(d => d.room === st.selRoom && !d.off).length;
    setMsg(`Границы «${r.name}» сохранены: внутри значков: ${n}. У соседних помещений эта часть вычтена.`);
  }
  new ResizeObserver(() => draw()).observe(cv);
  /* ---------- результат ---------- */
  /** Постов в рамке: модуль ЭУИ — 1 пост; значок/марка составной позиции («розетка двойная») — по числу изделий. */
  const postsOf = ds => ds.reduce((a, d) => a + (d.ext ? d.posts : d.mod ? 1 : ((st.samples[d.ti] || {}).posts || 1)), 0);
  /** Найденные ЭУИ листа — снимок (координаты значков, вид, состав), чтобы учесть их на другом листе того же плана в рамках и в КП. */
  function snapSheet() {
    if (!st.cv || !st.page || st.dwg) return; st.sheets = st.sheets || {};
    const ds = st.dets.filter(d => !d.off && !d.ext && st.samples[d.ti] && st.samples[d.ti].on && st.samples[d.ti].kind === 'eui' && st.samples[d.ti].vid);
    if (!ds.length) return;
    st.sheets[st.page] = { W: st.cv.width, H: st.cv.height, th: [4, 8].map(k => poolInk(k)), region: st.region, dets: ds.map(d => { const q = st.samples[d.ti]; return { x: d.x, y: d.y, w: d.w, h: d.h, mod: !!d.mod, label: q.label, vid: q.vid, comp: q.comp && q.vid === q.compVid && !d.mod ? q.comp : null, posts: d.mod ? 1 : (q.posts || 1) }; }) };
  }
  /** «Чернила» листа, уменьшенные в k раз (максимум в клетке) — для совмещения двух листов одного плана. */
  function poolInk(k) { const g = st.ink.g, W = st.ink.w, H = st.ink.h, w = Math.ceil(W / k), h = Math.ceil(H / k), o = new Uint8Array(w * h);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y * W + x] > 0.5) o[Math.floor(y / k) * w + Math.floor(x / k)] = 1; return { k, w, h, g: o }; }
  /** Сдвиг плана другого листа относительно этого (планы этажа на разных листах часто смещены): совпадение стен и линий. */
  function sheetShift(S) {
    st.shiftCache = st.shiftCache || {}; const key = st.page + '>' + st.withSheet; if (st.shiftCache[key]) return st.shiftCache[key];
    const R = st.region || { x0: 0, y0: 0, x1: st.cv.width, y1: st.cv.height }, best = { dx: 0, dy: 0 };
    const corr = (A, B, x0, y0, x1, y1, dx, dy, step) => { let s = 0; for (let y = y0; y < y1; y += step) { const yy = y + dy; if (yy < 0 || yy >= B.h) continue; for (let x = x0; x < x1; x += step) { const xx = x + dx; if (xx < 0 || xx >= B.w) continue; if (A.g[y * A.w + x] && B.g[yy * B.w + xx]) s++; } } return s; };
    const run = (k, cx, cy, rad) => { const A = poolInk(k), B = S.th.find(t => t.k === k); if (!B) return; let bs = -1, bx = cx, by = cy;
      const x0 = Math.floor(R.x0 / k), y0 = Math.floor(R.y0 / k), x1 = Math.ceil(R.x1 / k), y1 = Math.ceil(R.y1 / k);
      for (let dy = cy - rad; dy <= cy + rad; dy++) for (let dx = cx - rad; dx <= cx + rad; dx++) { const v = corr(A, B, x0, y0, x1, y1, dx, dy, k === 8 ? 1 : 2); if (v > bs) { bs = v; bx = dx; by = dy; } }
      best.dx = bx * k; best.dy = by * k; return [bx, by]; };
    const c8 = run(8, 0, 0, 24); if (c8) run(4, c8[0] * 2, c8[1] * 2, 3);
    return (st.shiftCache[key] = best);
  }
  /** Значки другого листа, отмеченного «учесть» (тот же размер листа = тот же план). */
  function extDets() {
    const n = st.withSheet; if (!n || !st.sheets || !st.sheets[n] || n === st.page) return [];
    const S = st.sheets[n]; if (Math.abs(S.W - st.cv.width) > 4 || Math.abs(S.H - st.cv.height) > 4) return [];
    const sh = S.th ? sheetShift(S) : { dx: 0, dy: 0 };   // точка листа N (x, y) → здесь (x − dx, y − dy)
    return S.dets.map(d => { const x = d.x - sh.dx, y = d.y - sh.dy; return Object.assign({}, d, { x, y, ext: true, room: roomAt(x + d.w / 2, y + d.h / 2) }); });
  }
  const clDets = cl => cl.map(i => st.dets[i]).concat(cl.extDs || []);
  /** Выбор листа, значки которого учесть вместе с этим (общие рамки «совместно с розетками»). */
  function sheetPick() {
    const S = st.sheets || {}, cand = Object.keys(S).map(Number).filter(n => n !== st.page && st.cv && Math.abs(S[n].W - st.cv.width) <= 4 && Math.abs(S[n].H - st.cv.height) <= 4);
    if (!cand.length) return `<p class="mute" style="margin:4px 0">Розетки и выключатели на разных листах? Найдите значки на другом листе этого же плана — здесь появится «учесть лист N»: общие рамки (выключатель рядом с розетками) посчитаются вместе.</p>`;
    return `<p style="margin:4px 0"><label>Учесть значки листа <select id="dWith"><option value="">— нет —</option>${cand.map(n => `<option value="${n}"${st.withSheet === n ? ' selected' : ''}>${n}${st.titles && st.titles[n - 1] ? ' · ' + esc(String(st.titles[n - 1].t).slice(0, 40)) : ''} (${S[n].dets.length})</option>`).join('')}</select></label> <span class="mute">— выключатели и розетки с разных листов в общих рамках и в одном КП Voltum (значки того листа — серым)</span></p>`;
  }
  function frameClusters() { const L = st.dets.filter(d => !d.off && st.samples[d.ti] && st.samples[d.ti].on && st.samples[d.ti].kind === 'eui' && st.samples[d.ti].vid);
    // рамки, заданные вручную («▣ рамка ЭУИ»), — как есть; остальные значки — группы вплотную
    const man = new Map(), auto = []; L.forEach(d => { if (d.fg) { if (!man.has(d.fg)) man.set(d.fg, []); man.get(d.fg).push(st.dets.indexOf(d)); } else auto.push(d); });
    // пропущенный модуль между двумя найденными в одной рамке (кабель-канал с проводом поверх, нераспознанная клавиша) — пустая ячейка, чтобы рамка не распалась на две
    const virt = [];
    if (st.ink) for (let i = 0; i < auto.length; i++) for (let j = i + 1; j < auto.length; j++) { const a = auto[i], b = auto[j]; if (!a.mod || !b.mod) continue;
      const S = Math.max(a.w, a.h), ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2, dx = bx - ax, dy = by - ay;
      const hor = Math.abs(dy) < S * 0.3 && Math.abs(Math.abs(dx) - 2 * S * 0.93) < S * 0.25, ver = Math.abs(dx) < S * 0.3 && Math.abs(Math.abs(dy) - 2 * S * 0.93) < S * 0.25; if (!hor && !ver) continue;
      const m = { x: (ax + bx) / 2 - a.w / 2, y: (ay + by) / 2 - a.h / 2, w: a.w, h: a.h, mod: true, virt: true }; if (auto.some(d => Math.abs(d.x - m.x) < S * 0.4 && Math.abs(d.y - m.y) < S * 0.4) || virt.some(d => Math.abs(d.x - m.x) < 3 && Math.abs(d.y - m.y) < 3)) continue;
      // у ячейки должен быть контур модуля
      let n = 0, k = 0; const on = (x, y) => (st.ink.g[Math.round(y) * st.ink.w + Math.round(x)] || 0) > 0.2;
      for (let t = 0; t <= 1; t += 0.1) { n += 4; k += on(m.x + t * m.w, m.y + 1) || on(m.x + t * m.w, m.y + 2); k += on(m.x + t * m.w, m.y + m.h - 2) || on(m.x + t * m.w, m.y + m.h - 1); k += on(m.x + 1, m.y + t * m.h) || on(m.x + 2, m.y + t * m.h); k += on(m.x + m.w - 2, m.y + t * m.h) || on(m.x + m.w - 1, m.y + t * m.h); }
      if (k / n > 0.75) virt.push(m); }
    const ext = extDets(), all = auto.concat(virt, ext);
    let out = SYM.frames(all).map(cl => { const r = cl.filter(i => !all[i].virt && !all[i].ext).map(i => st.dets.indexOf(all[i])); r.extra = cl.filter(i => all[i].virt).length; r.extDs = cl.filter(i => all[i].ext).map(i => all[i]); return r; }).filter(r => r.length || r.extDs.length);
    // примечание на плане «выполнить в одной рамке» — группы значков (марок) у этой надписи — одна рамка
    for (const t of (st.items || []).filter(i => /одн(ой|у)\s+рамк/i.test(i.s))) {
      const R = { x0: t.x - t.h * 3, x1: t.x + Math.min(t.w || t.h * 4, t.h * 4), y0: t.y - t.h * 3.2, y1: t.y + t.h * 2.5 };
      const hit = out.filter(cl => clDets(cl).some(d => { const cx = d.x + d.w / 2, cy = d.y + d.h / 2; return cx > R.x0 && cx < R.x1 && cy > R.y0 && cy < R.y1; }));
      if (hit.length > 1) { const m = [].concat(...hit); m.extra = hit.reduce((a, c) => a + (c.extra || 0), 0); m.extDs = [].concat(...hit.map(c => c.extDs || [])); out = out.filter(c => !hit.includes(c)); out.push(m); } }
    man.forEach(cl => { cl.manual = true; out.push(cl); }); return out; }
  /** «▣ рамка ЭУИ»: все значки ЭУИ в прямоугольнике — одна рамка на столько постов, сколько значков. */
  function setFrame(R) {
    const ins = st.dets.filter(d => !d.off && st.samples[d.ti] && st.samples[d.ti].kind === 'eui' && st.samples[d.ti].vid && d.x + d.w / 2 >= R.x && d.x + d.w / 2 <= R.x + R.w && d.y + d.h / 2 >= R.y && d.y + d.h / 2 <= R.y + R.h);
    if (!ins.length) { setMsg('В рамке нет найденных значков ЭУИ. Обведите значки целиком (центры значков должны попасть в рамку).'); return; }
    if (ins.length > 5) { setMsg(`В рамке ${ins.length} значков — рамок больше чем на 5 постов не бывает. Обведите меньше значков.`); return; }
    const id = 'f' + (st.fgN = (st.fgN || 0) + 1); ins.forEach(d => { d.fg = id; });
    draw(); results(); setMsg(`Рамка на ${ins.length} пост${ins.length === 1 ? '' : ins.length < 5 ? 'а' : 'ов'} — в расчёте. Прежние рамки этих значков убраны. Отменить ручные рамки — «сбросить рамки» под таблицей.`);
  }
  const roomName = i => (i >= 0 && st.rooms[i] ? st.rooms[i].name : 'Весь объект');
  function counts() {
    const c = {}; // room → ti → n
    for (const d of st.dets) { const s = st.samples[d.ti]; if (!s || !s.on || d.off) continue; const r = roomName(d.room); (c[r] = c[r] || {})[d.ti] = (c[r][d.ti] || 0) + 1; }
    // лента из сегментов (DIALux): сегменты → метры → бухты
    for (const r in c) for (const ti in c[r]) { const s = st.samples[ti]; if (s && s.seg > 0) c[r][ti] = Math.ceil(c[r][ti] * s.seg / (s.reel || 5) - 1e-6); }
    return c;
  }
  /** Рамки: группы значков вплотную; подпись «Р-0N» рядом с группой задаёт число постов (и помещение группы). */
  function frameCounts() {
    const f = {}, add = (r, n) => { f[r] = f[r] || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; while (n > 0) { const k = Math.min(5, n); f[r][k]++; n -= k; } };
    const cls = frameClusters().map(cl => { const ds = clDets(cl), x0 = Math.min(...ds.map(d => d.x)), y0 = Math.min(...ds.map(d => d.y)), x1 = Math.max(...ds.map(d => d.x + d.w)), y1 = Math.max(...ds.map(d => d.y + d.h));
      const rv = {}; ds.forEach(d => { const r = roomName(d.room); rv[r] = (rv[r] || 0) + 1; }); return { n: postsOf(ds) + (cl.extra || 0), x0, y0, x1, y1, room: Object.entries(rv).sort((a, b) => b[1] - a[1])[0][0], lbl: null, sz: Math.max(...ds.map(d => Math.max(d.w, d.h))), manual: !!cl.manual }; });
    st.frameDiag = [];
    if (st.frameLbl && st.frameLbl.length) {
      // каждой подписи — ближайшая группа значков (подписи стоят рядом с рамкой)
      const pairs = []; st.frameLbl.forEach((L, li) => cls.forEach((c, ci) => { if (c.manual) return; const dx = Math.max(c.x0 - L.x, 0, L.x - c.x1), dy = Math.max(c.y0 - L.y, 0, L.y - c.y1), dd = Math.hypot(dx, dy); if (dd < c.sz * 4) pairs.push([dd, li, ci]); }));
      pairs.sort((a, b) => a[0] - b[0]); const usedL = new Set();
      for (const [, li, ci] of pairs) { if (usedL.has(li) || cls[ci].lbl) continue; cls[ci].lbl = st.frameLbl[li]; usedL.add(li); }
      // рамка на N постов, а рядом найдено меньше значков: добавить ближайшие соседние группы в линию
      cls.forEach(c => { if (!c.lbl) return; for (let guard = 0; guard < 5 && c.n < c.lbl.n; guard++) {
        let bi = -1, bd = 1e9; cls.forEach((o, oi) => { if (o === c || o.lbl || o.absorbed || o.manual) return; const gx = Math.max(o.x0 - c.x1, c.x0 - o.x1, 0), gy = Math.max(o.y0 - c.y1, c.y0 - o.y1, 0), alignH = gy === 0 && Math.abs((o.y0 + o.y1) - (c.y0 + c.y1)) < c.sz, alignV = gx === 0 && Math.abs((o.x0 + o.x1) - (c.x0 + c.x1)) < c.sz, dd = Math.max(gx, gy);
          if ((alignH || alignV) && dd < c.sz * 1.2 && o.n + c.n <= c.lbl.n && dd < bd) { bd = dd; bi = oi; } });
        if (bi < 0) break; const o = cls[bi]; o.absorbed = true; c.n += o.n; c.x0 = Math.min(c.x0, o.x0); c.y0 = Math.min(c.y0, o.y0); c.x1 = Math.max(c.x1, o.x1); c.y1 = Math.max(c.y1, o.y1); } });
      st.frameLbl.forEach((L, li) => { if (!usedL.has(li)) { add(roomName(roomAt(L.x, L.y)), L.n); st.frameDiag.push(`подпись Р-0${L.n} без найденных значков рядом`); } });
    }
    cls.filter(c => !c.absorbed).forEach(c => { const n = c.lbl ? c.lbl.n : c.n; if (c.lbl && c.lbl.n !== c.n) st.frameDiag.push(`${c.room}: рамка Р-0${c.lbl.n}, найдено значков ${c.n}`); add(c.room, n); });
    return f;
  }

  /* ---------- подсказки: что делает инструмент и когда его нажимать; строка «что дальше» ---------- */
  const TIPS = {
    pan: ['Просмотр', 'Двигать лист мышью, колесо — масштаб.', 'Когда: просто посмотреть или найти место на плане.'],
    sample: ['Новый образец', 'Обведите рамкой ОДИН значок — в списке появится новая позиция, по ней будут искаться такие же значки.', 'Когда: легенда не распознана или нужной позиции в ней нет. Если на плане у значков подписи-марки (Р-1, В-2) — обведите подпись: найдутся все такие подписи.'],
    more: ['Ещё образец той же позиции', 'Сначала выберите позицию в списке справа, потом обведите на плане пропущенный значок этого вида (повёрнутый, мельче, другого цвета).', 'Когда: часть значков позиции не нашлась. Потом нажмите «Найти ещё» — найденное раньше сохранится.'],
    frame: ['Рамка ЭУИ', 'Обведите значки, которые стоят в одной рамке, — получится рамка на столько постов, сколько изделий внутри (двойная розетка = 2 поста).', 'Когда: рамка на плане посчитана неверно (у групп подпись «N п.»).'],
    add: ['Добавить значок', 'Щелчок по плану — значок позиции, выбранной в списке, в этом месте.', 'Когда: пропущен одиночный значок, искать заново не нужно.'],
    del: ['Удалить значок', 'Щелчок по найденному значку — убрать его (ложное срабатывание). Повторный поиск его не вернёт.', 'Когда: найдено лишнее — буква, мебель, другой знак.'],
    retype: ['Сменить вид значка', 'Выберите позицию в списке, затем щёлкайте по найденным значкам — они перейдут в эту позицию.', 'Когда: значок найден, но не той позицией (обычная розетка вместо влагозащищённой, одноклавишный вместо проходного).'],
    room: ['Метка помещения', 'Выберите помещение в списке и щёлкните внутри него на плане.', 'Когда: помещение не определилось или значки ушли в соседнее.'],
    poly: ['Границы линией', 'Щелчки по углам помещения, замкнуть — щелчок по первой точке или Enter. Всё внутри — это помещение.', 'Когда: значки у проёма или в нише относятся не к тому помещению.'],
    rbox: ['Границы областью', 'Обведите прямоугольник — всё внутри относится к выбранному помещению.', 'Когда: то же, что «границы линией», если помещение прямоугольное.'],
    region: ['Область поиска', 'Обведите часть листа, где искать.', 'Когда: на листе несколько этажей или планов (нужен один), или поиск цепляет таблицы и штамп.'],
    dFind: ['Найти значки', 'Поиск по ВСЕМ образцам заново: прежние результаты и удаления сбрасываются.', 'Когда: первый поиск, после смены области или образцов из легенды.'],
    dMore: ['Найти ещё', 'Поиск только по новым образцам выбранной позиции; найденное раньше и ваши правки сохраняются.', 'Когда: после «⊕ ещё образец». Значки ЭУИ, найденные по образцу с плана, сами разносятся по видам по рисунку внутри.'],
    dThr: ['Точность', 'Выше — меньше лишнего, но больше пропусков; ниже — наоборот.', 'Когда: много ложных — поднимите; много пропусков — опустите и снова «Найти значки».'],
    dPdfOut: ['PDF с разметкой', 'Лист с отметками найденных значков, помещений и рамок — для проверки или согласования.', 'Когда: чтобы показать результат или сверить с проектировщиком.'],
  };
  { const tip = document.createElement('div'); tip.className = 'drw-tip'; tip.hidden = true; document.body.appendChild(tip);
    const keyOf = b => b.dataset.tool || b.id;
    el.querySelectorAll('#dWork [data-tool], #dFind, #dMore, #dThr, #dPdfOut').forEach(b => { const t = TIPS[keyOf(b)]; if (!t) return; b.removeAttribute('title');
      b.addEventListener('mouseenter', () => { tip.innerHTML = `<b>${esc(t[0])}</b><div>${esc(t[1])}</div><div class="mute">${esc(t[2])}</div>`; tip.hidden = false; const r = b.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(innerWidth - 330, r.left)) + 'px'; tip.style.top = (r.bottom + 6) + 'px'; });
      b.addEventListener('mouseleave', () => { tip.hidden = true; }); }); }
  /** Что делать дальше: одна подсказка по текущему состоянию + подсветка нужной кнопки. */
  function nextStep() {
    const box = $('#dNext'); if (!box) return; el.querySelectorAll('.drw-go').forEach(b => b.classList.remove('drw-go'));
    if (!st.cv) { box.hidden = true; return; }
    const go = sel => { const b = typeof sel === 'string' ? el.querySelector(sel) || document.querySelector(sel) : sel; if (b) b.classList.add('drw-go'); };
    const toolHelp = { sample: 'Обведите один значок рамкой — появится новая позиция.', more: 'Обведите пропущенный значок позиции, выбранной в списке; затем «Найти ещё».', frame: 'Обведите значки одной рамки — число постов пересчитается.', add: 'Щёлкните там, где пропущен значок выбранной позиции.', del: 'Щёлкните по лишнему значку.', retype: 'Выберите позицию в списке и щёлкайте по значкам, которые надо перенести в неё.', room: 'Щёлкните внутри помещения, выбранного в списке.', region: 'Обведите часть листа, где искать (нужный этаж/план), затем «Найти значки».' };
    let t = '';
    if (toolHelp[st.tool]) t = '✎ ' + toolHelp[st.tool];
    else if (!st.samples.length) { t = 'Легенда не распознана: обведите по одному значку каждого вида — «▭ образец» (если у значков подписи-марки, обведите подпись), затем «Найти значки».'; go('[data-tool="sample"]'); }
    else if (!st.dets.length) { const multi = st.titles && st.titles[st.page - 1] && /этаж/i.test(st.titles[st.page - 1].t || '');
      t = `Проверьте образцы справа (лишние — снимите галочку) и нажмите «Найти значки».${multi || !st.region || st.region.x1 - st.region.x0 > st.cv.width * 0.8 ? ' Если на листе несколько этажей или планов — сначала «◫ область» вокруг нужного.' : ''}`; go('#dFind'); }
    else { const short = [], over = [];
      st.samples.forEach((q, i) => { if (!q.on || q.qty == null || q.vec) return; const n = st.dets.filter(d => d.ti === i && !d.off).length; if (n < q.qty) short.push([q, n]); else if (n > q.qty) over.push([q, n]); });
      if (short.length) { const [q, n] = short[0]; t = `«${q.label.slice(0, 40)}»: найдено ${n} из ${q.qty}${short.length > 1 ? ` (и ещё ${short.length - 1} поз. с недобором)` : ''}. Выберите позицию в списке → «⊕ ещё образец» на пропущенном значке → «Найти ещё». Один-два пропуска — «＋ значок».`; go('[data-tool="more"]'); }
      else if (over.length) { const [q, n] = over[0]; t = `«${q.label.slice(0, 40)}»: найдено ${n}, по легенде ${q.qty}. Лишнее уберите «✕ значок»; если это значок другого вида — «⇄ тип».`; go('[data-tool="del"]'); }
      else if (st.samples.some(q => q.kind === 'eui' && q.on)) { const fr = frameCounts(), tot = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; Object.values(fr).forEach(f => [1, 2, 3, 4, 5].forEach(k => { tot[k] += f[k] || 0; }));
        t = `Рамки: ${[1, 2, 3, 4, 5].filter(k => tot[k]).map(k => `${k} п. × ${tot[k]}`).join(', ') || '—'}. На плане группы обведены и подписаны «N п.» — если рамка неверна, «▣ рамка ЭУИ». Всё верно — «Розетки и выключатели → «ЭУИ Voltum»».`; go('#dToV'); }
      else { t = 'Проверьте количество по помещениям ниже и передайте светильники в «КП Maytoni».'; go('#dToK'); } }
    if (st.dets.length && st.sheets && !st.withSheet && Object.keys(st.sheets).some(n => +n !== st.page)) { t += ' Есть найденное на другом листе этого плана — «Учесть значки листа N» под таблицей: общие рамки розеток и выключателей.'; go('#dWith'); }
    if (st._unsure && st.dets.some(d => d.unsure && !d.retyped)) { t = `Вид ${st.dets.filter(d => d.unsure && !d.retyped).length} мелких модулей не уверен (оранжевый «?»): выберите позицию в списке и «⇄ тип» по значку. ` + t; go('[data-tool="retype"]'); }
    box.textContent = t; box.hidden = !t;
  }
  const finalN = (room, ti, auto) => { const m = st.manual[room + '|' + ti]; return m === '' || m == null ? auto : +m; };
  function results() { results0(); try { nextStep(); } catch (e) { } }
  function results0() {
    if (!st.dets.length && !Object.keys(st.manual).length) { $('#dOut').innerHTML = ''; return; }
    const c = counts(), fr = st.samples.some(q => q.kind === 'eui') ? frameCounts() : {}, rooms = [...new Set([...st.rooms.map(r => r.name), ...Object.keys(c)])].filter(r => c[r] || Object.keys(st.manual).some(k => k.startsWith(r + '|')));
    const act = st.samples.map((s, i) => ({ s, i })).filter(o => o.s.on);
    let h = `<div class="card"><h3>3. Количество по помещениям</h3><p class="mute" style="margin-top:0">Серое — найдено по значкам (авто). Впишите своё число, если распознано неверно; пустое поле — авто.</p><div class="scroll"><table class="t"><tr><th>Помещение</th>${act.map(o => `<th style="font-size:12px;max-width:110px"><span style="color:${o.s.color}">■</span> ${esc(o.s.label.slice(0, 40))}</th>`).join('')}${act.some(o => o.s.kind === 'eui') ? '<th style="font-size:12px">Рамки 1 / 2 / 3 / 4 / 5 постов</th>' : ''}</tr>`;
    const tot = {};
    for (const r of rooms) {
      h += `<tr><td>${esc(r)}</td>` + act.map(o => { const a = (c[r] || {})[o.i] || 0, m = st.manual[r + '|' + o.i]; tot[o.i] = (tot[o.i] || 0) + finalN(r, o.i, a);
        return `<td><input data-man="${esc(r)}|${o.i}" value="${m == null ? '' : m}" placeholder="${a}" style="width:46px"></td>`; }).join('');
      if (act.some(o => o.s.kind === 'eui')) { const f = (st.frameMan[r]) || fr[r] || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; h += `<td style="white-space:nowrap">${[1, 2, 3, 4, 5].map(k => `<input data-fm="${esc(r)}|${k}" value="${st.frameMan[r] ? f[k] : ''}" placeholder="${(fr[r] || {})[k] || 0}" style="width:34px">`).join('')}</td>`; }
      h += '</tr>';
    }
    h += `<tr><td><b>Итого</b></td>${act.map(o => `<td><b>${tot[o.i] || 0}</b>${o.s.qty != null ? `<span class="mute"> / ${o.s.qty}</span>` : ''}</td>`).join('')}${act.some(o => o.s.kind === 'eui') ? '<td></td>' : ''}</tr></table></div>`;
    const hasE = act.some(o => o.s.kind === 'eui'), hasL = act.some(o => o.s.kind === 'light');
    h += (hasE ? `<p class="mute">${st.frameLbl && st.frameLbl.length ? `Рамки — группы значков вплотную; число постов — по подписи «Р-0N» рядом (подписей на плане: ${st.frameLbl.length}).${st.frameDiag && st.frameDiag.length ? ' Проверьте: ' + esc(st.frameDiag.slice(0, 8).join('; ')) + (st.frameDiag.length > 8 ? '…' : '') : ''}` : 'Рамки: значки, стоящие вплотную, считаются одной рамкой (число значков = число постов). Проверьте на плане — рамки обведены и подписаны «N п.».'}</p>` : '') +
      (hasE ? `<p class="mute" style="margin:4px 0">Рамка посчитана неверно — инструмент «▣ рамка ЭУИ»: обведите значки одной рамки, число постов исправится. Ручных рамок: ${new Set(st.dets.filter(d => d.fg).map(d => d.fg)).size}${st.dets.some(d => d.fg) ? ' · <a href="#" id="dFgReset">сбросить ручные рамки</a>' : ''}</p>` : '') +
      (hasE ? sheetPick() : '') +
      `<div class="row">${hasE ? '<button class="b" id="dToV">Розетки и выключатели → «ЭУИ Voltum»</button>' : ''}${hasL ? '<button class="b" id="dToK">Светильники → «КП Maytoni»</button>' : ''}<span class="mute">Площади помещений — из экспликации; по ним считается освещённость.</span></div>`;
    $('#dOut').innerHTML = h + '</div>';
    $('#dOut').querySelectorAll('[data-man]').forEach(x => x.onchange = () => { const v = x.value.trim(); if (v === '') delete st.manual[x.dataset.man]; else st.manual[x.dataset.man] = Math.max(0, +v || 0); results(); });
    $('#dOut').querySelectorAll('[data-fm]').forEach(x => x.onchange = () => { const [r, k] = x.dataset.fm.split('|'); const base = st.frameMan[r] || Object.assign({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, fr[r] || {}); base[k] = Math.max(0, +x.value || 0); st.frameMan[r] = base; results(); });
    const dw = $('#dWith'); if (dw) dw.onchange = () => { st.withSheet = +dw.value || 0; drawGroups(); draw(); results(); };
    const fgr = $('#dFgReset'); if (fgr) fgr.onclick = e => { e.preventDefault(); st.dets.forEach(d => { delete d.fg; }); draw(); results(); };
    const toV = $('#dToV'); if (toV) toV.onclick = () => {
      const list = [];
      for (const r of rooms) act.filter(o => o.s.kind === 'eui').forEach(o => { const n = finalN(r, o.i, (c[r] || {})[o.i] || 0); if (!(n > 0)) return;
        // составная позиция — по изделиям (если изделие не меняли вручную и найдено значками/марками, а не модулями)
        if (o.s.comp && o.s.vid === o.s.compVid && !st.dets.some(d => d.ti === o.i && d.mod)) { o.s.comp.forEach(p => list.push({ room: r, type: o.s.label + ' → ' + ((VOLTUM.catalog.items.find(x => x.id === p.id) || {}).n || p.id), qty: n * p.k, id: p.id })); return; }
        list.push({ room: r, type: o.s.label, qty: n, id: o.s.vid || '' }); });
      // значки другого листа того же плана (выключатели / розетки), отмеченного «учесть»: в КП — по помещениям
      const ex = extDets(), exRooms = new Set();
      ex.forEach(d => { const r = roomName(d.room); exRooms.add(r); const parts = d.comp ? d.comp.map(p => ({ id: p.id, k: p.k, t: d.label + ' → ' + ((VOLTUM.catalog.items.find(x => x.id === p.id) || {}).n || p.id) })) : [{ id: d.vid, k: 1, t: d.label }];
        parts.forEach(p => { const was = list.find(x => x.room === r && x.id === p.id && x.type === p.t + ' (лист ' + st.withSheet + ')'); if (was) was.qty += p.k; else list.push({ room: r, type: p.t + ' (лист ' + st.withSheet + ')', qty: p.k, id: p.id }); }); });
      const frames = {}; for (const r of new Set([...rooms, ...exRooms])) frames[r] = st.frameMan[r] || fr[r] || null;
      // этаж листа: «1 этаж. Кухня»; одинаковые названия на разных этажах — разные строки, этажи складываются в один КП
      const fv = +$('#dFloor').value, pf = fv > 0 ? fv + ' этаж. ' : fv === -1 ? 'Подвал. ' : fv === -2 ? 'Мансарда. ' : '';
      if (pf) { list.forEach(x => { x.room = pf + x.room; }); Object.keys(frames).forEach(k => { frames[pf + k] = frames[k]; delete frames[k]; }); }
      commitLearn('eui'); VOLTUM.setRows(list, frames, { floor: pf }); showTab('eui'); MTUI.toast && MTUI.toast(pf ? `Передано в «ЭУИ Voltum» как «${pf.trim()}»: строки других этажей сохранены — выберите серию и цвет и нажмите «Подобрать»` : 'Передано в «ЭУИ Voltum»: выберите серию и цвет и нажмите «Подобрать»');
    };
    const toP = add => {
      const rr = [], rws = [];
      for (const r of rooms) { const R = st.rooms.find(x => x.name === r); rr.push({ name: r, S: R && R.S ? R.S : '', H: 2.75 });
        act.forEach(o => { const n = finalN(r, o.i, (c[r] || {})[o.i] || 0), x = MT.get(o.s.a); if (!(n > 0) || !x) return; const k = MT.kind(x);
          rws.push({ room: r, a: x.a, qty: n, note: 'по чертежу: ' + o.s.label, group: ['встраиваемый', 'накладной', 'потолочный', 'трековый'].includes(k) ? 'Общий свет' : k === 'настенный' ? 'Бра' : 'Декоративный свет' });
          const cap = MT.features(x).cap; if (o.s.lamp && MT.get(o.s.lamp)) rws.push({ room: r, a: MT.get(o.s.lamp).a, qty: n * (x.nl || 1), note: 'лампа (из проекта)', group: 'Общий свет' }); else if (cap && /GU10|GX53/.test(cap)) { const src = (MT.sourceList(cap) || []).find(s => !s.dim && !s.module && s.ang <= 60) || (MT.sourceList(cap) || [])[0]; if (src) rws.push({ room: r, a: src.a, qty: n * (x.nl || 1), note: 'лампа', group: 'Общий свет' }); } }); }
      const miss = act.filter(o => !MT.get(o.s.a)).map(o => o.s.label); if (miss.length) setMsg('Не выбрана модель для: ' + miss.join('; ') + ' — они не попали в проект.');
      if (add && PROJECT.data) { const d = PROJECT.data; rr.forEach(r => { if (!d.rooms.some(x => x.name === r.name)) d.rooms.push(r); }); d.rows = d.rows.filter(x => !(String(x.note || '').startsWith('по чертежу') && rr.some(r => r.name === x.room))).concat(rws); PROJECT.sync(); }
      else PROJECT.set(rr, rws, 'по чертежу');
      MTUI.toast && MTUI.toast('Проект и КП обновлены по чертежу');
    };
    const tk = $('#dToK'); if (tk) tk.onclick = () => { commitLearn('light');
      const L = act.filter(o => o.s.kind === 'light'), cnt = {};
      for (const r of rooms) L.forEach((o, j) => { const n = finalN(r, o.i, (c[r] || {})[o.i] || 0); if (n > 0) (cnt[r] = cnt[r] || {})[j] = n; });
      KPM.setFromDrawing(L.map(o => ({ label: o.s.label, a: o.s.a, why: o.s.why, manual: o.s.manualA, lamp: o.s.lamp })), cnt, rooms.map(r => { const R = st.rooms.find(x => x.name === r); return { name: r, S: R && R.S ? R.S : '' }; }));
      showTab('kpm'); MTUI.toast && MTUI.toast('Светильники переданы в «КП Maytoni»');
    };
  }
  /* ---------- «На весь экран»: лист + инструменты + образцы; второй лист рядом (экспликация) ---------- */
  (function () {
    if (!document.getElementById('drwFullCss')) { const css = document.createElement('style'); css.id = 'drwFullCss';
      css.textContent = `.drw-next{background:#eef6ff;border:1px solid #b7d4f5;border-radius:8px;padding:6px 10px;margin:0 0 6px;font-size:13px}
.drw-tip{position:fixed;z-index:10000;max-width:320px;background:#fff;border:1px solid #ccc;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.15);padding:8px 10px;font-size:12px;line-height:1.35;pointer-events:none}.drw-tip div{margin-top:3px}
.drw-go{box-shadow:0 0 0 3px #ffb020!important;animation:drwgo 1.2s ease-in-out 3}@keyframes drwgo{50%{box-shadow:0 0 0 6px rgba(255,176,32,.35)}}
#dWork.drw-full{position:fixed;inset:0;z-index:9000;margin:0;border-radius:0;display:flex;flex-direction:column;padding:8px 10px;background:#fff}
#dWork.drw-full .drw-grid{flex:1;min-height:0;grid-template-columns:minmax(0,1fr) 340px!important}
#dWork.drw-full.drw-two .drw-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 340px!important}
#dWork.drw-full.drw-nopanel .drw-grid{grid-template-columns:minmax(0,1fr) 0!important}
#dWork.drw-full.drw-two.drw-nopanel .drw-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 0!important}
#dWork.drw-full.drw-nopanel .drw-side{display:none}
#dWork.drw-full .drw-main,#dWork.drw-full .drw-pane2{min-height:0;height:100%}
#dWork.drw-full #dCv,#dWork.drw-full #dCv2{height:100%!important}
#dWork.drw-full .drw-side{max-height:none!important;height:100%}
#dWork.drw-full .drw-fullbar{display:flex!important}`; document.head.appendChild(css); }
    const W = $('#dWork'), cv2 = $('#dCv2'), c2 = cv2.getContext('2d'), v2 = { cv: null, view: { s: 1, x: 0, y: 0 }, n: 0 };
    const fit2 = () => { const r = cv2.getBoundingClientRect(); if (!v2.cv || !r.width) return; const k = Math.min(r.width / v2.cv.width, r.height / v2.cv.height); v2.view = { s: k, x: (r.width - v2.cv.width * k) / 2, y: (r.height - v2.cv.height * k) / 2 }; };
    function draw2() { const r = cv2.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; if (!r.width) return;
      if (cv2.width !== Math.round(r.width * dpr) || cv2.height !== Math.round(r.height * dpr)) { cv2.width = Math.round(r.width * dpr); cv2.height = Math.round(r.height * dpr); }
      c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.clearRect(0, 0, r.width, r.height); if (!v2.cv) return;
      c2.save(); c2.translate(v2.view.x, v2.view.y); c2.scale(v2.view.s, v2.view.s); c2.drawImage(v2.cv, 0, 0); c2.restore(); }
    async function load2(n) {
      W.classList.toggle('drw-two', !!n); $('.drw-pane2', W).hidden = !n; v2.n = +n || 0;
      if (!n) { relayout(); return; }
      $('#dCv2T').textContent = 'загружаю лист ' + n + '…';
      try { v2.cv = st.dwg ? null : await SYM.render(st.doc, +n, SC); } catch (e) { v2.cv = null; }
      const t = st.titles[+n - 1]; $('#dCv2T').textContent = `Лист ${n}${t ? '. ' + t.t.slice(0, 70) : ''}`;
      relayout();
    }
    function relayout() { requestAnimationFrame(() => { fit(); draw(); fit2(); draw2(); }); }
    function fillPages() { const sel = $('#dPage2'), cur = sel.value; sel.innerHTML = '<option value="">— нет —</option>' + (st.titles || []).filter(t => t.n !== st.page).map(t => `<option value="${t.n}">${t.n}. ${esc(String(t.t).slice(0, 70))}</option>`).join(''); if (cur) sel.value = cur; }
    function enter() {
      if (!st.cv) { setMsg('Сначала откройте лист.'); return; }
      fillPages(); W.classList.add('drw-full'); $('.drw-fullbar', W).hidden = false; $('#dFull').hidden = true;
      // по умолчанию рядом — лист с экспликацией помещений
      if (!$('#dPage2').value && st.roomSrc && st.roomSrc !== st.page) { $('#dPage2').value = String(st.roomSrc); load2(st.roomSrc); }
      try { if (document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { }
      relayout();
    }
    function leave() { W.classList.remove('drw-full', 'drw-nopanel'); $('.drw-fullbar', W).hidden = true; $('#dFull').hidden = false;
      try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { } relayout(); W.scrollIntoView({ block: 'start' }); }
    $('#dFull').onclick = () => W.classList.contains('drw-full') ? leave() : enter();
    $('#dFullX').onclick = leave;
    $('#dPanel').onclick = () => { W.classList.toggle('drw-nopanel'); $('#dPanel').textContent = W.classList.contains('drw-nopanel') ? '⟨ панель' : '⟩ панель'; relayout(); };
    $('#dPage2').onchange = e => load2(e.target.value);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && W.classList.contains('drw-full') && !(st.tool === 'poly' && st.draft)) leave(); });
    document.addEventListener('fullscreenchange', () => { if (W.classList.contains('drw-full')) requestAnimationFrame(() => { draw(); draw2(); }); });
    window.addEventListener('resize', () => { if (W.classList.contains('drw-full')) requestAnimationFrame(() => { draw(); draw2(); }); });
    // второй лист: колесо — масштаб, перетаскивание — сдвиг
    cv2.addEventListener('wheel', e => { if (!v2.cv) return; e.preventDefault(); const r = cv2.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, k = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      v2.view.x = mx - (mx - v2.view.x) * k; v2.view.y = my - (my - v2.view.y) * k; v2.view.s *= k; draw2(); }, { passive: false });
    let dg = null; cv2.addEventListener('pointerdown', e => { dg = { x: e.clientX, y: e.clientY, vx: v2.view.x, vy: v2.view.y }; cv2.setPointerCapture(e.pointerId); cv2.style.cursor = 'grabbing'; });
    cv2.addEventListener('pointermove', e => { if (!dg) return; v2.view.x = dg.vx + e.clientX - dg.x; v2.view.y = dg.vy + e.clientY - dg.y; draw2(); });
    cv2.addEventListener('pointerup', () => { dg = null; cv2.style.cursor = 'grab'; });
    cv2.addEventListener('dblclick', () => { fit2(); draw2(); });
    window.DRAWING_FULL = { enter, leave, load2 };
  })();
  setTimeout(() => { restore(); }, 200);
  window.addEventListener('tab-shown', e => { if (e.detail === 'drw') { if (st.cv && !st.view.s) fit(); draw(); } });
  window.DRAWING = { setFrame: r => setFrame({ x: r[0], y: r[1], w: r[2] - r[0], h: r[3] - r[1] }), frameClusters: () => frameClusters(), frameCounts: () => frameCounts(), setRoomPoly: (i, P) => { st.selRoom = i; setPoly(P); }, roomAt, addSampleRect: (label, r) => { const bx = { x0: r[0], y0: r[1], x1: r[2], y1: r[3] }, bb = (st.mode === 'eui' && SYM.squareIn(st.ink, bx)) || SYM.cropIcon(st.ink, bx) || { x: r[0], y: r[1], w: r[2] - r[0], h: r[3] - r[1] }; const s = addSample(label, bb, null); s.man = true; drawSamples(); draw(); return s; }, st, results, autoRooms, frameInfo: () => frameCounts(), counts: () => counts() };
})();
