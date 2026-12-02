/* Вкладка «Управление»: подбор способа управления и оборудования (драйверы, диммеры, контроллеры, блоки питания, DALI, ZigBee, Wi-Fi, RF, TRIAC)
   на движке конфигуратора управления Maytoni (aurivio.github.io/smart-led). Источники берутся из КП или рабочего варианта. */
(function () {
  'use strict';
  const { $, esc, rub } = MTUI;
  const el = document.querySelector('section[data-p="ctl"]'); if (!el) return;
  const E = window.MaytoniEngine; if (!E) { el.innerHTML = '<div class="card">Модуль управления не загрузился.</div>'; return; }
  const OPT = {
    object: [['apartment', 'Квартира'], ['house', 'Частный дом'], ['room', 'Одна комната'], ['office', 'Офис'], ['restaurant', 'Ресторан, кафе'], ['retail', 'Магазин'], ['hotel', 'Отель'], ['commercial', 'Другой объект']],
    stage: [['before', 'до чистовой отделки'], ['finished', 'отделка завершена'], ['unknown', 'пока не знаю']],
    bus: [['approved', 'можно проложить'], ['existing', 'уже есть'], ['no', 'прокладка исключена'], ['unknown', 'пока не знаю']],
    internet: [['yes', 'есть'], ['no', 'нет'], ['unknown', 'пока не знаю']],
    budget: [['medium', 'средний'], ['low', 'минимальный'], ['high', 'выше среднего'], ['unknown', 'пока не знаю']],
    scenes: [['1-4', 'до 4 сцен'], ['5+', '5 и больше'], ['unknown', 'не нужны / не знаю']],
  };
  const CTL = [['wall', 'настенная панель'], ['remote', 'пульт'], ['phone', 'смартфон'], ['voice', 'голосовой помощник']];
  const sel = (id, list, v) => `<select id="${id}">${list.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  el.innerHTML = `
  <div class="card"><h3>Объект</h3>
    <div class="grid g4">
      <label>Тип объекта${sel('ctObj', OPT.object, 'apartment')}</label>
      <label>Стадия ремонта${sel('ctStage', OPT.stage, 'before')}</label>
      <label>Линия DALI (шина)${sel('ctBus', OPT.bus, 'approved')}</label>
      <label>Стабильный интернет${sel('ctNet', OPT.internet, 'yes')}</label>
      <label>Бюджет на управление${sel('ctBudget', OPT.budget, 'medium')}</label>
      <label>Сцены${sel('ctScenes', OPT.scenes, '1-4')}</label>
      <label style="grid-column:span 2">Как управлять<div class="row">${CTL.map(([k, t]) => `<label style="flex-direction:row;align-items:center;gap:4px;color:var(--ink)"><input type="checkbox" data-ctl="${k}" ${k === 'wall' || k === 'phone' ? 'checked' : ''} style="width:auto">${t}</label>`).join('')}</div></label>
    </div></div>
  <div class="card"><h3>Источники света</h3>
    <div class="row" style="margin-bottom:8px"><button class="b ghost" id="ctFromKp">Взять из КП / рабочего варианта</button><span class="mute" id="ctMsg">Светильники, ленты и треки группируются по помещениям. Тип питания берётся из таблицы драйверов: CC — драйвер тока; CV 12/24 В — диммер или блок питания DALI/TRIAC, а не драйвер; DOB (драйвер на плате) — диммируется TRIAC, если это указано в характеристиках, иначе только вкл/выкл реле нужного протокола.</span></div>
    <div class="scroll" style="max-height:none"><table class="t" id="ctTab"></table></div>
    <div class="row" style="margin-top:10px"><button class="b" id="ctGo">Подобрать управление</button></div></div>
  <div id="ctOut"></div>`;
  let sources = [], rooms = [], tracks = [], ev = null, chosen = 0, eqRows = [], DRV = {};
  fetch('data/drivers.json?v=' + (window.ASSET_V || '')).then(r => r.ok ? r.json() : {}).then(d => { DRV = d; window.MT_DRIVERS = d; }).catch(() => {});
  const is48 = c => /магнит|48|низковольт/i.test(c || '') || MT.catalog.some(p => MT.kind(p) === 'блок питания' && String(p.comp || '').split(/;\s*/).includes(c) && /48/.test(p.n || ''));
  const FEAT = [['dim', 'яркость'], ['cct', 'оттенок белого'], ['rgb', 'цвет']];
  const isExility = x => /EXILITY/i.test(x && x.c || '');
  // низковольтные 24 В системы (питание от блока 24 В): Flarity, Arity, Levity — трек 24 В (Basity — 48 В)
  const is24 = c => /(^|\s)(FLARITY|ARITY|LEVITY)(\s|$)/i.test(c || '');
  // 48 В MIX: Basity, Axity, Radity Dim Smart (…-4-…WTW, «Dim Smart»); Parity и обычные Radity — без диммирования
  const isRadity = x => /RADITY/i.test(x.c || '') || /\bRadity\b/.test(x.n || '');
  const mix48 = x => /BASITY|AXITY/i.test(x.c || '') && /светильник/i.test(x.t || x.n || '') || isRadity(x) && /Dim Smart/i.test(x.n || '');
  const nodim48 = x => /светильник/i.test(x.t || x.n || '') && (/PARITY/i.test(x.c || '') || isRadity(x) && !/Dim Smart/i.test(x.n || ''));
  const lowv24 = x => /Shelf/i.test(x.c || '') || /линейные светильники/i.test(x.se || '') || /собственного производства/i.test(x.c || '') && /линейн/i.test(x.n || '');
  /** Управляемый аналог светильника Exility / Exility X: та же серия (TR030…), мощность и цвет, с DSZ (ZigBee) или DD2 (DALI) в артикуле. */
  function ctlAnalog(a, tag) {
    if (new RegExp('-' + tag + '(-|$)').test(a)) return a;
    const m = a.match(/^(TR\d{3})-\d+-(\d+)W/); if (!m) return null;
    const col = (a.match(/-([A-Z]{1,3})$/) || [])[1], zoom = /-Z(-|$)/.test(a);
    const c = MT.catalog.filter(p => p.a.startsWith(m[1] + '-') && new RegExp('-' + tag + '(-|$)').test(p.a));
    if (!c.length) return null;
    const w = p => +((p.a.match(/^TR\d{3}-\d+-(\d+)W/) || [])[1] || 0);
    c.sort((p, q) => (Math.abs(w(p) - +m[2]) - Math.abs(w(q) - +m[2])) || ((p.a.endsWith('-' + col) ? 0 : 1) - (q.a.endsWith('-' + col) ? 0 : 1)) || ((/-Z(-|$)/.test(p.a) === zoom ? 0 : 1) - (/-Z(-|$)/.test(q.a) === zoom ? 0 : 1)));
    return c[0].a;
  }
  function fromRows(rows) {
    const rmap = new Map(), src = new Map();
    for (const r of rows) {
      const x = MT.get(r.a); if (!x || x.g === 'Voltum') continue;
      const k = MT.kind(x), f = MT.features(x), room = r.room || 'Помещение';
      if (MT.cls(x) === 'source' || ['комплектующие', 'аксессуар', 'профиль', 'блок питания', 'контроллер', 'диммер', 'пульт', 'шлюз', 'датчик', 'шинопровод', 'драйвер', 'панель управления', 'реле', 'усилитель', 'конвертер'].includes(k)) continue;
      if (!rmap.has(room)) rmap.set(room, 'r' + (rmap.size + 1));
      const key = room + '|' + r.a; let s = src.get(key);
      if (!s) {
        s = { id: 's' + (src.size + 1), roomId: rmap.get(room), room, a: x.a, name: `${x.a} · ${(x.n || '').slice(0, 50)}`, units: 0, unitPower: '', current: '', driversPer: '', ledV: '', voltage: '', length: '', wpm: '', features: ['onoff', 'dim'], phaseDim: 'unknown', neutral: 'unknown', wet: MT.normFor(room).id === 'bath' ? 'yes' : 'no', trackLamp: 'led', multiCct: '' };
        const lum = E.LUMS[x.a];
        if (k === 'лента') {
          const m = f.mode || 'mono'; s.kind = m === 'MIX' ? 'strip_cct' : m === 'RGB' ? 'strip_rgb' : m === 'RGBW' ? 'strip_rgbw' : 'strip_mono';
          if (m === 'MIX') s.features = ['onoff', 'dim', 'cct']; if (m === 'RGB' || m === 'RGBW') s.features = ['onoff', 'dim', 'rgb'];
          s.wpm = x.w || ''; s.voltage = f.volt ? f.volt.lo : 24; if (E.STRIPS[x.a]) s.stripSku = x.a; s._reel = (x.l || 5000) / 1000;
          const ml = String(r.note || '').match(/([\d.]+)\s*м/); s._len = ml ? +ml[1] : 0;
        } else if (mix48(x)) { s.kind = 'cct48'; s.unitPower = x.w || ''; s.system = x.c || ''; s.features = ['onoff', 'dim', 'cct']; s.name += ' · 48 В MIX (ШИМ, ЦТ направлением тока)'; }
        else if (nodim48(x)) { s.kind = 'track48nd'; s.unitPower = x.w || ''; s.system = x.c || ''; s.features = ['onoff']; s.name += ' · 48 В, только вкл/выкл'; }
        else if (k === 'трековый' || k === 'трековый подвесной') { s.kind = is24(x.c) ? 'track24' : is48(x.c) ? 'track48' : 'track230'; s.unitPower = x.w || ''; s.system = x.c || '';
          if (isExility(x)) { s.analogs = { DALI: ctlAnalog(x.a, 'DD2'), ZIGBEE: ctlAnalog(x.a, 'DSZ') }; s.name += ' · ' + (/EXILITY X/i.test(x.c) ? 'Exility X' : 'Exility'); } }
        // светильники 24 В без своего драйвера: Shelf, линейные светильники собственного производства (ССП) — как лента: блок питания / блок DALI
        else if (lowv24(x)) { s.kind = 'lowv'; s.voltage = 24; s.unitPower = x.w || ''; s.name += ' · 24 В — блок питания или управляемый блок, не драйвер'; }
        else if (DRV[x.a] && DRV[x.a].t !== 'CC') {
          const d = DRV[x.a];
          if (d.t === 'AC') {   // DOB: драйвер на плате, заменить нельзя
            const triac = x.dim === '+' || /triac|диммир/i.test(x.n + ' ' + (x.d || ''));
            if (triac) { s.kind = 'lamp'; s.phaseDim = 'yes'; s.name += ' · DOB, диммируется TRIAC'; }
            else { s.kind = 'led_fixed'; s.features = ['onoff']; s.name += ' · DOB — только вкл/выкл через реле'; }
            s.unitPower = d.w || x.w || '';
          } else { s.kind = 'lowv'; s.voltage = +d.t.slice(2); s.unitPower = d.w || x.w || ''; s.name += ` · питание CV ${s.voltage} В — диммер/блок питания, не драйвер`; }
        }
        else if (lum) { s.kind = lum.fixed ? 'led_fixed' : 'led_repl'; s.current = lum.i || ''; s.unitPower = lum.w || ''; s.driversPer = lum.n || 1; s.ledV = lum.v ? [].concat(lum.v).join('-') : ''; s.lumSku = x.a; }
        else if (f.cap) { s.kind = 'lamp'; s.unitPower = 8; s._nl = f.nl || 1; }
        else if (DRV[x.a]) { const d = DRV[x.a]; s.kind = 'led_repl'; s.current = d.ma || ''; s.unitPower = d.w || x.w || ''; s.driversPer = d.n || 1; s.ledV = d.v ? d.v.join('-') : ''; }
        else { s.kind = 'led_repl'; s.unitPower = x.w || ''; }
        src.set(key, s);
      }
      if (s.kind && s.kind.startsWith('strip_')) s.length = +(s._len || (+s.length || 0) + r.qty * s._reel).toFixed(1); else s.units += r.qty * (s._nl || 1);
    }
    rooms = [...rmap.entries()].map(([name, id]) => ({ id, name }));
    sources = [...src.values()];
  }
  function drawSrc() {
    if (!sources.length) { $('#ctTab').innerHTML = '<tr><td class="mute">Нажмите «Взять из КП» — или сначала соберите КП на других вкладках.</td></tr>'; return; }
    let h = '<tr><th>Помещение</th><th>Источник</th><th>Тип</th><th class="num">Шт / м</th><th class="num">Вт на шт / Вт/м</th><th class="num">Ток, мА</th><th>Что регулировать</th></tr>';
    sources.forEach((s, i) => {
      const isStrip = s.kind.startsWith('strip_');
      h += `<tr><td>${esc(s.room)}</td><td>${MTUI.img(MT.get(s.a), 30)} ${esc(s.name)}</td>
        <td><select data-i="${i}" data-f="kind">${Object.entries(E.KINDS).map(([k, v]) => `<option value="${k}"${k === s.kind ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select></td>
        <td class="num"><input data-i="${i}" data-f="${isStrip ? 'length' : 'units'}" value="${isStrip ? s.length : s.units}" style="width:60px"></td>
        <td class="num"><input data-i="${i}" data-f="${isStrip ? 'wpm' : 'unitPower'}" value="${isStrip ? s.wpm : s.unitPower}" style="width:60px"></td>
        <td class="num">${isStrip ? '—' : `<input data-i="${i}" data-f="current" value="${s.current}" style="width:60px" placeholder="?">`}</td>
        <td>${FEAT.map(([k, t]) => `<label style="flex-direction:row;align-items:center;gap:3px;color:var(--ink);display:inline-flex;margin-right:6px"><input type="checkbox" data-i="${i}" data-feat="${k}" ${s.features.includes(k) ? 'checked' : ''} style="width:auto">${t}</label>`).join('')}</td></tr>`;
    });
    if (tracks.length) h += `<tr><td colspan="7" style="background:#f6f4ef"><b>Трековые системы в проекте</b> — светильники на них учтены выше строками «трек»: ${tracks.map(t => `${esc(t.room)}: ${esc(t.c.replace(/^Магнитная трековая система\s*/i, ''))}${t.m ? ' — шинопровод ' + +t.m.toFixed(1) + ' м' : ''}${t.n ? ', светильников ' + t.n : ''}`).join('; ')}${sources.some(s => s.analogs) ? '. Светильники Exility / Exility X при управлении DALI или ZigBee заменяются на управляемые аналоги (DD2 — DALI, DSZ — ZigBee).' : ''}</td></tr>`;
    $('#ctTab').innerHTML = h;
    $('#ctTab').querySelectorAll('[data-f]').forEach(x => x.onchange = () => { sources[+x.dataset.i][x.dataset.f] = x.value; if (x.dataset.f === 'kind') drawSrc(); });
    $('#ctTab').querySelectorAll('[data-feat]').forEach(x => x.onchange = () => { const s = sources[+x.dataset.i]; s.features = ['onoff', ...FEAT.map(f => f[0]).filter(k => k === x.dataset.feat ? x.checked : s.features.includes(k))]; });
  }
  function project() {
    const controls = [...el.querySelectorAll('[data-ctl]')].filter(c => c.checked).map(c => c.dataset.ctl);
    const sc = $('#ctScenes').value;
    return { object: $('#ctObj').value, stage: $('#ctStage').value, bus: $('#ctBus').value, internet: $('#ctNet').value, budget: $('#ctBudget').value,
      controls: controls.length ? controls : ['unknown'], extras: sc === 'unknown' ? ['none'] : ['scenes'], scenes: sc, rooms, sources };
  }
  /** Рабочий вариант + то, что добавлено в КП сверх него (например, треки из «Комплектов»). */
  function allRows() {
    const kp = MTUI.kp.get().rows; if (!(window.PROJECT && PROJECT.data)) return kp;
    const pr = PROJECT.data.rows, have = new Map(); pr.forEach(r => { const k = (r.room || '') + '|' + r.a; have.set(k, (have.get(k) || 0) + (+r.qty || 0)); });
    const extra = []; kp.forEach(r => { const k = (r.room || '') + '|' + r.a, n = (+r.qty || 0) - (have.get(k) || 0); if (n > 0) { extra.push({ room: r.room, a: r.a, qty: n, note: '' }); have.set(k, (have.get(k) || 0) + n); } });
    return pr.concat(extra);
  }
  function trackSummary(rows) {
    const sys = new Map();
    rows.forEach(r => { const x = MT.get(r.a); if (!x) return; const k = MT.kind(x); if (!['шинопровод', 'трековый', 'трековый подвесной'].includes(k)) return;
      const key = (r.room || 'Помещение') + '|' + (x.c || 'трековая система'); const o = sys.get(key) || { room: r.room || 'Помещение', c: x.c || 'трековая система', m: 0, n: 0 };
      if (k === 'шинопровод') o.m += (+r.qty || 0) * ((x.l || 1000) / 1000); else o.n += +r.qty || 0; sys.set(key, o); });
    return [...sys.values()];
  }
  $('#ctFromKp').onclick = () => { const rows = allRows(); fromRows(rows); tracks = trackSummary(rows); drawSrc(); $('#ctMsg').textContent = `Источников: ${sources.length} в ${rooms.length} помещениях${window.PROJECT && PROJECT.data ? ` (рабочий вариант «${PROJECT.data.variant}»)` : ' (из КП)'}.`; };
  $('#ctGo').onclick = () => {
    if (!sources.length) $('#ctFromKp').click();
    if (!sources.length) return;
    try { ev = E.evaluate(project()); } catch (e) { $('#ctOut').innerHTML = `<div class="card note">Ошибка подбора: ${esc(e.message)}</div>`; return; }
    chosen = 0; zv = {}; render();
  };
  const li = arr => (arr || []).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('');
  // обычный блок питания 24 В (не управляемый): его заменяет блок DALI / TRIAC, если выбран вариант «управляемый блок»
  const plainPSU = (x, v) => x && MT.kind(x) === 'блок питания' && new RegExp('(^|\\D)' + (v || 24) + '\\s*[ВV]', 'i').test(x.n || '') && !/DALI|TRIAC|диммир|ZigBee|Wi-?Fi|DSZ|DD2|Smart|-DD-|-DS-/i.test((x.n || '') + ' ' + x.a);
  const managedV = v => v && (/^Источник напряжения .*(DALI|TRIAC)|диммируемый блок|управляемый блок/i.test((v.title || '') + ' ' + ((v.items || [])[0] || {}).type) || (v.items || []).some(it => it.managed));
  let zv = {};      // выбранный вариант по зонам: { zoneId: index }
  function itemRow(it, room, fl = {}) {
    const sku = (it.skus || []).find(a => MT.get(a)) || (it.skus || [])[0], x = sku && MT.get(sku);
    if (sku && !it.generic) eqRows.push({ room: room || '', a: sku, qty: it.qty || 1, note: it.type, replace: it.replace || null, psu: /^Блок питания \d/.test(it.type || ''), managed: !!(fl.managed || it.managed), zone: fl.zone || null, volt: fl.volt || null });
    return `<tr><td>${esc(room || 'Весь объект')}</td><td>${esc(it.type)}</td><td>${sku ? `<b>${esc(sku)}</b>${it.skus.length > 1 ? `<div class="mute">или ${esc(it.skus.slice(1, 4).join(', '))}</div>` : ''}` : '<span class="mute">по месту</span>'}</td>
      <td>${x ? esc((x.n || '').slice(0, 70)) : ''}</td><td class="num">${it.qty || 1}</td><td class="num">${x ? rub(x.p) : '—'}</td>
      <td class="mute">${esc([...(it.notes || []), ...(it.pending || [])].join(' '))}${it.issue ? `<div style="color:var(--bad)">${esc(it.issue)}</div>` : ''}</td></tr>`;
  }
  function render() {
    if (!ev.options.length) {
      $('#ctOut').innerHTML = `<div class="card"><h3>Решения без изменений условий нет</h3>${(ev.possible || []).length ? '<p>Возможно, если:</p><ul>' + ev.possible.map(p => `<li><b>${esc(p.title)}</b>: ${esc(p.changes.join('; '))}. ${esc(p.gain || '')}</li>`).join('') + '</ul>' : ''}${(ev.whyNot || []).length ? '<p>Почему не подошли:</p><ul>' + ev.whyNot.map(w => `<li><b>${esc(w.title)}</b>: ${esc(w.reasons.join(' '))}</li>`).join('') + '</ul>' : ''}</div>`; return;
    }
    const o = ev.options[chosen];
    let h = '<div class="card"><h3>Способы управления</h3><div class="grid g3">' + ev.options.map((x, i) => `<div class="card" data-o="${i}" style="margin:0;cursor:pointer;${i === chosen ? 'border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)' : ''}"><div class="big" style="font-size:18px">${esc(x.title)}</div>
      ${x.pros && x.pros.length ? `<ul style="margin:6px 0;padding-left:18px;font-size:13px">${li(x.pros)}</ul>` : ''}${x.cons && x.cons.length ? `<div class="mute">Минусы:</div><ul style="margin:4px 0;padding-left:18px;font-size:12px">${li(x.cons)}</ul>` : ''}${x.caveats && x.caveats.length ? `<div class="mute">Особенности:</div><ul style="margin:4px 0;padding-left:18px;font-size:12px">${li(x.caveats)}</ul>` : ''}</div>`).join('') + '</div>';
    if (o.pending && o.pending.length) h += `<div class="note" style="margin-top:8px"><b>Уточнить:</b><ul style="margin:4px 0 0;padding-left:18px">${li([...new Set(o.pending)])}</ul></div>`;
    let eq; try { eq = E.buildEquipment(project(), o); } catch (e) { $('#ctOut').innerHTML = h + `<div class="note">Ошибка подбора оборудования: ${esc(e.message)}</div></div>`; return; }
    eqRows = []; const zoneRoom = {}, zoneMan = {}, zoneVolt = {};
    let t = '<table class="t" style="margin-top:12px"><tr><th>Помещение</th><th>Что</th><th>Артикул</th><th>Наименование</th><th class="num">Кол-во</th><th class="num">РРЦ</th><th>Примечание</th></tr>';
    (eq.project || []).forEach(it => { t += itemRow(it, ''); });
    (eq.rooms || []).forEach(r => {
      (r.zones || []).forEach(z => { t += `<tr><td colspan="7" style="background:#f6f4ef"><b>${esc(r.name)}</b> · ${esc(z.name)} — ${esc(z.method || '')}${(z.pending || []).length ? ` <span class="mute">(${esc(z.pending.join(' '))})</span>` : ''}</td></tr>`;
        if ((z.items || []).some(it => /^Блок питания/.test(it.type || ''))) { zoneRoom[z.id] = r.name; zoneMan[z.id] = (z.items || []).some(it => it.managed); zoneVolt[z.id] = z.voltage || 24; }
        (z.items || []).forEach(it => { t += itemRow(it, r.name, { zone: z.id, volt: z.voltage || 24 }); });
        if ((z.variants || []).length) {
          const vi = Math.min(zv[z.id] || 0, z.variants.length - 1), v = z.variants[vi], man = managedV(v);
          t += `<tr><td></td><td colspan="6">${z.variants.length > 1 ? `<select data-zv="${esc(z.id)}">${z.variants.map((w, i) => `<option value="${i}"${i === vi ? ' selected' : ''}>${esc(w.title)}</option>`).join('')}</select>` : `<span class="mute">${esc(v.title)}</span>`}
            <span class="mute">${man ? ' — блок питания 24 В из КП будет заменён этим блоком' : ' — блок питания из КП остаётся (если его нет — добавим)'}</span></td></tr>`;
          zoneRoom[z.id] = r.name; zoneMan[z.id] = man; zoneVolt[z.id] = z.voltage || 24;
          (v.items || []).forEach(it => { t += itemRow(it, r.name, { zone: z.id, managed: man, volt: z.voltage || 24 }); }); } });
      (r.roomItems || []).forEach(it => { t += itemRow(it, r.name); });
    });
    t += '</table>';
    if (eq.dali) { const D = eq.dali; t += `<div class="note" style="margin-top:8px"><b>DALI:</b> адресов ${D.total}${D.unknown && D.unknown.length ? ` (+ не известно для: ${esc(D.unknown.join(', '))})` : ''}, групп ${D.groups} из ${D.glimit}. ` +
      (D.mode === 'repeater' && D.reps && D.reps.length ? `Ретрансляторы 721013: ${D.reps.map(r => `${esc(r.room)} — ${r.n} шт. на ${r.count} × «${esc(r.type)}»`).join('; ')}. Адресов после пересчёта: ${D.mainAfter} из ${D.limit} на мастер-контроллер.`
        : D.mode === 'lines' && D.lines.length > 1 ? `Линий DALI: ${D.lines.length} (${D.lines.map(l => l.rooms.join(', ') + ' — ' + l.addr + ' адр.').join('; ')}).` : D.over ? 'Превышен лимит 64 адресов / 16 групп.' : `В пределах ${D.limit} адресов на мастер-контроллер.`) + '</div>'; }
    h += t + `<div class="row" style="margin-top:10px"><button class="b" id="ctToKp">Оборудование управления → в КП</button><span class="mute">Позиции «по месту» и «уточнить» в КП не добавляются.</span></div></div>`;
    $('#ctOut').innerHTML = h;
    $('#ctOut').querySelectorAll('[data-o]').forEach(d => d.onclick = () => { chosen = +d.dataset.o; zv = {}; render(); });
    $('#ctOut').querySelectorAll('[data-zv]').forEach(sel => sel.onchange = () => { zv[sel.dataset.zv] = +sel.value; render(); });
    $('#ctToKp').onclick = e => { const all = eqRows.filter(r => MT.get(r.a)), repl = all.filter(r => r.replace); let rows = all.filter(r => !r.replace);
      // Блоки питания 24 В. Управляемый блок (DALI / TRIAC) ставится ВМЕСТО обычного блока из КП; диммер / контроллер — вместе с блоком из КП.
      const K0 = MTUI.kp.get(), rk = r => String(r || '').trim().toLowerCase() || 'помещение';
      const psuIn = (room, v) => K0.rows.filter(x => rk(x.room) === rk(room) && plainPSU(MT.get(x.a), v));
      const groups = [...new Set(Object.keys(zoneRoom).map(id => zoneRoom[id] + '|' + zoneVolt[id]))]; let removed = 0; const kept = [];
      for (const g of groups) {
        const [room, vs] = g.split('|'), v = +vs, zs = Object.keys(zoneRoom).filter(id => zoneRoom[id] === room && zoneVolt[id] === v), man = zs.filter(id => zoneMan[id]);
        const have = psuIn(room, v);
        if (man.length && man.length === zs.length && have.length) {      // все линии этого напряжения в помещении — на управляемых блоках: обычные блоки убираем
          const drop = new Set(have.map(x => x.a));
          for (let i = K0.rows.length - 1; i >= 0; i--) if (rk(K0.rows[i].room) === rk(room) && drop.has(K0.rows[i].a)) { MTUI.kp.remove(i); removed++; }
          if (window.PROJECT && PROJECT.data) PROJECT.data.rows = PROJECT.data.rows.filter(x => !(rk(x.room) === rk(room) && drop.has(x.a)));
        } else if (man.length && have.length) kept.push(room);
        // вариант «диммер / контроллер + блок»: блок из КП остаётся, второй не добавляем
        if (have.length) rows = rows.filter(r => !(r.psu && rk(r.room) === rk(room) && !r.managed && (r.volt || 24) === v));
      }
      // замена светильников Exility на управляемые аналоги — в КП и рабочем варианте
      const K = MTUI.kp.get(); let nr = 0;
      repl.forEach(r => { K.rows.forEach((x, i) => { if (x.a === r.replace && (x.room || 'Помещение') === (r.room || 'Помещение')) { MTUI.kp.update(i, { a: r.a }); nr++; } });
        if (window.PROJECT && PROJECT.data) PROJECT.data.rows.forEach(x => { if (x.a === r.replace && (x.room || 'Помещение') === (r.room || 'Помещение')) { x.a = r.a; x.note = (x.note ? x.note + '; ' : '') + 'управляемый аналог'; } }); });
      // позиции управления — в то же помещение, рядом с его светильниками (а не в конец списка)
      MTUI.kp.add(rows.map(r => ({ room: r.room, a: r.a, qty: r.qty, note: r.note })));
      if (window.PROJECT && PROJECT.data) { const PR = PROJECT.data.rows; rows.forEach(r => { const room = r.room ? MTUI.sameRoom(PR, r.room) : 'Весь объект'; const ex = PR.find(x => x.room === room && x.a === r.a && x.group === 'Управление');
        if (ex) ex.qty = (+ex.qty || 0) + (+r.qty || 1); else MTUI.insertByRoom(PR, { room, a: r.a, qty: r.qty, note: r.note, group: 'Управление' }); }); try { localStorage.setItem('maytoni_project_v1', JSON.stringify(PROJECT.data)); } catch (er) { } }
      e.target.textContent = `Добавлено: ${rows.length} поз.` + (nr ? `, заменено светильников: ${nr}` : '') + (removed ? `, убрано обычных блоков питания: ${removed} (их заменили управляемые)` : '');
      if (kept.length) MTUI.toast && MTUI.toast('В помещениях ' + kept.join(', ') + ' часть зон на управляемых блоках, часть — с диммером: обычные блоки питания оставлены, проверьте их количество.'); };
  }
  drawSrc();
  window.addEventListener('tab-shown', e => { if (e.detail === 'ctl' && !sources.length && (MTUI.kp.get().rows.length || (window.PROJECT && PROJECT.data))) $('#ctFromKp').click(); });
})();
