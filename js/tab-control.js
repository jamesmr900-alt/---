/* Вкладка «Управление»: подбор способа управления и оборудования (драйверы, диммеры, контроллеры, блоки питания, DALI, ZigBee, Wi-Fi, RF, TRIAC)
   на движке конфигуратора управления Maytoni (aurivio.github.io/smart-led). Источники берутся из КП или рабочего варианта. */
(function () {
  'use strict';
  const { $, esc, rub } = MTUI;
  const el = document.querySelector('section[data-p="ctl"]'); if (!el) return;
  const E = window.MaytoniEngine; if (!E) { el.innerHTML = '<div class="card">Модуль управления не загрузился.</div>'; return; }
  /* Протоколы: подбор по одному протоколу; «не знаю» — окно с наводящими вопросами, по ответам — рекомендуемый протокол. */
  const PROTOS = [['ZIGBEE', 'ZigBee'], ['WIFI', 'Wi-Fi'], ['DALI', 'DALI'], ['TRIAC', 'TRIAC'], ['RF', 'RF (пульт)'], ['PUSH', 'Push-dim (кнопка)']];
  const PNAME = Object.fromEntries(PROTOS.concat([['BT', 'Bluetooth']]));
  const COST = ['TRIAC', 'PUSH', 'RF', 'WIFI', 'ZIGBEE', 'DALI'];       // от дешёвого к дорогому — при равенстве рекомендуется самый бюджетный
  el.innerHTML = `
  <div class="card"><h3>Протокол управления</h3>
    <div class="row" style="align-items:flex-end;gap:12px">
      <label style="min-width:280px">Протокол<select id="ctProto"><option value="">не знаю — подобрать по вопросам</option>${PROTOS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <button class="b ghost" id="ctAsk">Ответить на вопросы</button>
      <span class="mute" id="ctRec"></span>
    </div>
    <div class="mute" style="margin-top:6px">Bluetooth подключается сам для треков 48 В MIX (Axity, Basity, Radity Dim Smart), если остальное — на Wi-Fi. Протокол можно поменять и после подбора.</div></div>
  <div class="card"><h3>Источники света</h3>
    <div class="row" style="margin-bottom:8px"><button class="b ghost" id="ctFromKp">Взять из КП / рабочего варианта</button><span class="mute" id="ctMsg">Светильники, ленты и треки группируются по помещениям. Тип питания берётся из таблицы драйверов: CC — драйвер тока; CV 12/24 В — диммер или блок питания DALI/TRIAC, а не драйвер; DOB (драйвер на плате) — диммируется TRIAC, если это указано в характеристиках, иначе только вкл/выкл реле нужного протокола.</span></div>
    <div class="scroll" style="max-height:none"><table class="t" id="ctTab"></table></div>
    <div class="row" style="margin-top:10px"><button class="b" id="ctGo">Подобрать управление</button></div></div>
  <div id="ctOut"></div>
  <div id="ctQ" style="position:fixed;inset:0;z-index:9000;background:rgba(20,20,20,.45);display:none;align-items:center;justify-content:center">
    <div class="card" style="max-width:560px;width:calc(100% - 32px);margin:0;max-height:90vh;overflow:auto">
      <div class="row" style="justify-content:space-between"><span class="mute" id="ctQn"></span><button class="b ghost sm" id="ctQx">✕</button></div>
      <div id="ctQb"></div>
      <div class="row" style="margin-top:12px;justify-content:space-between"><button class="b ghost" id="ctQback">← Назад</button><span><button class="b ghost" id="ctQskip">Пропустить</button> <button class="b" id="ctQnext">Дальше</button></span></div>
    </div></div>`;
  let sources = [], rooms = [], tracks = [], eqRows = [], DRV = {};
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
  /* ---------- Вопросы для «не знаю протокол» ---------- */
  let ans = {}, rec = null, recWhy = '', cur = null;
  const Q = [
    { id: 'how', multi: true, q: 'Как вы хотите включать и регулировать свет каждый день?', hint: 'Можно выбрать несколько.',
      o: [['wall', 'Выключатель или поворотный диммер на стене'], ['remote', 'Пульт'], ['phone', 'Смартфон'], ['voice', 'Голосом (Алиса, Маруся, Siri…)'], ['auto', 'Автоматически: датчики, расписание']] },
    { id: 'eco', q: 'Есть ли уже умный дом или умная колонка?',
      o: [['yandex', 'Яндекс (Алиса)'], ['sber', 'Сбер (Салют)'], ['apple', 'Apple Home'], ['ha', 'Home Assistant'], ['pro', 'Система от интегратора (KNX, Wiren Board и т. п.)'], ['none', 'Нет']],
      skip: () => !smartWanted() },
    { id: 'wires', q: 'Можно ли ещё проложить провода в стенах и потолке?', hint: 'DALI нужны 2 дополнительных провода к каждому светильнику или блоку питания.',
      o: [['yes', 'Да, стены открыты'], ['no', 'Нет, ремонт готов']] },
    { id: 'scale', q: 'Сколько света нужно управлять?', o: [['room', 'Одна комната, 1–3 группы'], ['flat', 'Квартира'], ['house', 'Большой дом, много групп']] },
    { id: 'group', q: 'Сколько светильников будет включаться и регулироваться вместе, одной группой?', hint: 'Группа — светильники, которые всегда горят одинаково: например, все споты в гостиной.',
      o: [['s', 'До 10'], ['m', '10–64'], ['l', 'Больше 64']] },
    { id: 'color', q: 'Нужно ли менять цвет света?', o: [['dim', 'Нет, только яркость'], ['cct', 'Тёплый ↔ холодный белый'], ['rgb', 'Цветной (RGB)']] },
    { id: 'offline', q: 'Свет должен работать без интернета?', o: [['must', 'Обязательно'], ['want', 'Желательно'], ['any', 'Неважно']], skip: () => !smartWanted() },
    { id: 'scenes', q: 'Нужны ли сценарии: «Кино», «Ночь», «Всё выключить» одной кнопкой?', o: [['yes', 'Да'], ['no', 'Нет']], skip: () => smartWanted() },
    { id: 'who', q: 'Кто будет настраивать систему?', hint: 'DALI настраивает специалист: адреса, группы, сцены.', o: [['self', 'Сам, через приложение'], ['pro', 'Электрик или интегратор']],
      skip: () => !alive().includes('DALI') },
    { id: 'budget', q: 'Бюджет на управление?', o: [['low', 'Как можно дешевле'], ['mid', 'Средний'], ['high', 'Неважно, нужно лучшее']], skip: () => close2().length < 2 },
  ];
  const smartWanted = () => (ans.how || []).some(x => ['phone', 'voice', 'auto'].includes(x));
  /** Оценки протоколов по ответам: null — не подходит. */
  function scores() {
    const S = { TRIAC: 1, PUSH: 1, RF: 1, WIFI: 2, ZIGBEE: 3, DALI: 2 }, why = {}, out = (k, r) => { if (S[k] !== null) { S[k] = null; why[k] = r; } }, add = (k, v) => { if (S[k] !== null) S[k] += v; };
    const how = ans.how || [];
    if (smartWanted()) { ['TRIAC', 'PUSH', 'RF'].forEach(k => out(k, 'нет смартфона и голоса')); }
    else if (how.length) {
      if (how.includes('wall')) { add('TRIAC', 3); add('PUSH', 2); add('DALI', 1); } else { out('TRIAC', 'только с настенного диммера'); out('PUSH', 'только с настенной кнопки'); }
      if (how.includes('remote')) { add('RF', 3); add('ZIGBEE', 1); } else add('RF', -1);
      add('WIFI', -2); add('ZIGBEE', -1);
    }
    const eco = ans.eco; if (eco === 'yandex' || eco === 'sber' || eco === 'apple') { add('ZIGBEE', 2); add('WIFI', 1); } else if (eco === 'ha') { add('ZIGBEE', 2); add('DALI', 1); } else if (eco === 'pro') add('DALI', 3);
    if (ans.wires === 'no') out('DALI', 'провода уже не проложить'); else if (ans.wires === 'yes') add('DALI', 1);
    if (ans.scale === 'room') add('DALI', -2); else if (ans.scale === 'house') { add('DALI', 2); add('WIFI', -2); }
    if (ans.group === 'm' || ans.group === 'l') { out('TRIAC', 'больше 10 светильников в группе'); out('RF', 'больше 10 светильников в группе'); add('WIFI', -2); }
    if (ans.group === 'm') add('PUSH', -1); if (ans.group === 'l') { out('PUSH', 'больше 64 светильников на кнопку'); add('DALI', 1); }
    if (ans.color === 'cct' || ans.color === 'rgb') { out('TRIAC', 'TRIAC меняет только яркость'); out('PUSH', 'кнопка push-dim меняет только яркость'); }
    if (ans.offline === 'must') out('WIFI', 'Wi-Fi зависит от интернета'); else if (ans.offline === 'want') add('WIFI', -2);
    if (ans.scenes === 'yes') { out('TRIAC', 'нет сценариев'); out('PUSH', 'нет сценариев'); add('RF', -1); }
    if (ans.who === 'self') add('DALI', -2); else if (ans.who === 'pro') add('DALI', 1);
    // светильники из КП: протокол, который не управляет частью источников, — ниже
    if (sources.length) for (const k of Object.keys(S)) { if (S[k] === null) continue; try { const r = E.check(params(k === 'PUSH' ? 'DALI' : k), k === 'PUSH' ? 'DALI' : k); if (r.zones.some(z => z.status === 'decide')) add(k, -2); } catch (e) { } }
    return { S, why };
  }
  const alive = () => { const { S } = scores(); return Object.keys(S).filter(k => S[k] !== null); };
  const close2 = () => { const { S } = scores(), ks = Object.keys(S).filter(k => S[k] !== null), b = Math.max(...ks.map(k => S[k])); return ks.filter(k => S[k] >= b - 1); };
  function decide() {
    const { S, why } = scores(); let ks = Object.keys(S).filter(k => S[k] !== null);
    if (!ks.length) return { p: 'ZIGBEE', why: 'Ни один протокол не подошёл по всем ответам — ближе всего ZigBee.' };
    const b = Math.max(...ks.map(k => S[k])), tol = ans.budget === 'high' ? 0 : ans.budget === 'low' ? 2 : 1;
    const near = ks.filter(k => S[k] >= b - tol).sort((x, y) => ans.budget === 'high' ? S[y] - S[x] || COST.indexOf(y) - COST.indexOf(x) : COST.indexOf(x) - COST.indexOf(y));
    const p = near[0];
    const R = { ZIGBEE: 'управление со смартфона и голосом, сценарии, работает без облака через хаб', WIFI: 'смартфон и голос без хаба — для небольшого числа групп', DALI: 'проводная система для большого объекта: надёжно, без интернета, много групп и сцен',
      TRIAC: 'простой поворотный диммер на стене, только яркость — самый бюджетный', RF: 'пульт и настенные панели без проводов управления', PUSH: 'обычная кнопка на стене: нажатие — вкл/выкл, удержание — яркость; хорошее диммирование без контроллера' };
    const alt = near.slice(1).map(k => PNAME[k]); const gone = Object.entries(why).slice(0, 3).map(([k, r]) => PNAME[k] + ' — ' + r);
    return { p, why: R[p] + (alt.length ? '. Подходит и ' + alt.join(', ') + ', но ' + PNAME[p] + (ans.budget === 'high' ? ' лучше по ответам' : ' дешевле') : '') + (gone.length ? '. Не подошли: ' + gone.join('; ') + '.' : '.') };
  }
  let qi = 0; const qs = () => Q.filter(q => !(q.skip && q.skip()));
  function qOpen() { qi = 0; $('#ctQ').style.display = 'flex'; qDraw(); }
  function qClose() { $('#ctQ').style.display = 'none'; }
  function qDraw() {
    const list = qs(); if (qi >= list.length) return qFinish();
    const q = list[qi]; q.pre = '';
    // подсказка из КП: самая большая группа, есть ли «тёплый/холодный»
    if (sources.length && q.id === 'group') { const g = sources.filter(x => !String(x.kind).startsWith('strip_')).sort((a, b) => b.units - a.units)[0];
      if (g) { q.pre = `По КП самая большая группа — ${g.units} шт. (${g.room}: ${g.a}).`; if (ans.group === undefined) ans.group = g.units > 64 ? 'l' : g.units > 10 ? 'm' : 's'; } }
    if (sources.length && q.id === 'color') { const c = sources.filter(x => x.features.includes('cct')).length, rg = sources.filter(x => x.features.includes('rgb')).length;
      if (c || rg) { q.pre = `В КП ${c ? 'с изменением оттенка белого — ' + c + ' поз.' : ''}${c && rg ? ', ' : ''}${rg ? 'цветных — ' + rg + ' поз.' : ''}`; if (ans.color === undefined) ans.color = rg ? 'rgb' : 'cct'; } }
    const v = ans[q.id];
    $('#ctQn').textContent = `Вопрос ${qi + 1} из ${list.length}`;
    $('#ctQb').innerHTML = `<h3 style="margin:8px 0 4px">${esc(q.q)}</h3>${q.hint ? `<div class="mute" style="margin-bottom:8px">${esc(q.hint)}</div>` : ''}
      ${q.pre ? `<div class="note" style="margin-bottom:8px">${esc(q.pre)}</div>` : ''}
      <div style="display:flex;flex-direction:column;gap:6px">${q.o.map(([k, t]) => `<label style="flex-direction:row;align-items:center;gap:8px;color:var(--ink);border:1px solid var(--line,#ddd);border-radius:8px;padding:8px 10px;cursor:pointer">
        <input type="${q.multi ? 'checkbox' : 'radio'}" name="ctq" value="${k}" ${q.multi ? ((v || []).includes(k) ? 'checked' : '') : v === k ? 'checked' : ''} style="width:auto">${esc(t)}</label>`).join('')}</div>`;
    $('#ctQback').style.visibility = qi ? 'visible' : 'hidden';
    if (!q.multi) $('#ctQb').querySelectorAll('input').forEach(i => i.onclick = () => { ans[q.id] = i.value; qi++; setTimeout(qDraw, 120); });
  }
  function qTake() { const list = qs(), q = list[qi]; if (!q) return; const sel = [...$('#ctQb').querySelectorAll('input:checked')].map(i => i.value); if (q.multi) { if (sel.length) ans[q.id] = sel; else delete ans[q.id]; } else if (sel.length) ans[q.id] = sel[0]; }
  function qFinish() {
    qClose(); const d = decide(); rec = d.p; recWhy = d.why; cur = rec;
    $('#ctRec').innerHTML = `Рекомендуется: <b>${esc(PNAME[rec])}</b>`;
    if (sources.length || MTUI.kp.get().rows.length) $('#ctGo').click();
  }
  /** Параметры движка для протокола (без старых полей «стадия», «сцены» и т. п. — они выводятся из ответов). */
  function params(proto) {
    const how = proto === 'PUSH' ? ['wall'] : ans.how || [], controls = how.length ? [...new Set(how.map(x => x === 'auto' ? 'phone' : x))]
      : proto === 'TRIAC' || proto === 'PUSH' ? ['wall'] : proto === 'RF' ? ['remote', 'wall'] : ['wall', 'phone'];
    const sc = ans.scenes === 'no' ? 'unknown' : '1-4';
    return { object: ans.scale === 'room' ? 'room' : ans.scale === 'house' ? 'house' : 'apartment', stage: ans.wires === 'no' && proto !== 'PUSH' ? 'finished' : 'before', bus: ans.wires === 'no' && proto !== 'PUSH' ? 'no' : 'approved',
      internet: 'yes', budget: ans.budget === 'low' ? 'low' : ans.budget === 'high' ? 'high' : 'medium', controls, extras: sc === 'unknown' ? ['none'] : ['scenes'], scenes: sc, rooms, sources };
  }
  const project = () => params(cur || 'ZIGBEE');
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
  $('#ctProto').onchange = () => { const v = $('#ctProto').value; if (!v) { qOpen(); return; } ans = {}; rec = v; recWhy = 'выбран вручную'; cur = v; $('#ctRec').innerHTML = ''; if (sources.length) $('#ctGo').click(); };
  $('#ctAsk').onclick = () => { $('#ctProto').value = ''; qOpen(); };
  $('#ctQx').onclick = qClose; $('#ctQ').onclick = e => { if (e.target.id === 'ctQ') qClose(); };
  $('#ctQnext').onclick = () => { qTake(); qi++; qDraw(); };
  $('#ctQskip').onclick = () => { const q = qs()[qi]; if (q) delete ans[q.id]; qi++; qDraw(); };
  $('#ctQback').onclick = () => { qTake(); qi = Math.max(0, qi - 1); qDraw(); };
  $('#ctGo').onclick = () => {
    if (!sources.length) $('#ctFromKp').click();
    if (!sources.length) return;
    if (!cur) { const v = $('#ctProto').value; if (v) { rec = v; cur = v; } else { qOpen(); return; } }
    zv = {}; render();
  };
  /** Подбор по одному протоколу: зоны, которые им не управляются, — на местное управление (RF / TRIAC / выключатель); Wi-Fi + треки 48 В MIX — Bluetooth. */
  function optionFor(k) {
    const base = k === 'PUSH' ? 'DALI' : k, p = params(k); p.zoneFix = {};
    if (k === 'WIFI') sources.forEach(s => { if (s.kind === 'cct48' && s.features.some(f => f === 'dim' || f === 'cct')) p.zoneFix[s.id] = 'BT'; });
    let r = E.check(p, base);
    r.zones.filter(z => z.status === 'decide').forEach(z => { const c = (z.choices || []).find(c => c.type === 'local'); if (c) p.zoneFix[z.id] = c.value; });
    if (Object.keys(p.zoneFix).length) r = E.check(p, base);
    return { r, p };
  }
  // Push-dim: те же драйверы и управляемые блоки, что у DALI, но без мастер-контроллера и шины — кнопка с самовозвратом на клеммы DA (≤ 20 драйверов на кнопку)
  const PUSH_OK = /^(721019|721029|721030|721031|725007|725009|220210|020210|811003|721001|771004|771005)$/;
  function pushify(eq) {
    eq.project = (eq.project || []).filter(it => !/Мастер-контроллер|Конвертер Wi-Fi \/ RF – DALI|Релейный модуль DALI/.test(it.type));
    eq.project.unshift({ type: 'Кнопка без фиксации (звонковая клавиша) — по одной на группу', skus: [], qty: 1, generic: true, notes: ['Короткое нажатие — вкл/выкл, удержание — яркость. Фаза L через кнопку на клемму DA (Push L). Провод от кнопки ≤ 20 м, не рядом с силовыми.'], pending: [] });
    (eq.rooms || []).forEach(r => {
      r.roomItems = (r.roomItems || []).filter(it => !/Ретранслятор DALI/.test(it.type));
      (r.zones || []).forEach(z => {
        z.method = 'Push-dim'; z.items = (z.items || []).map(it => /^Канал релейного модуля DALI/.test(it.type) ? { type: 'Обычный настенный выключатель', skus: [], qty: 1, generic: true, notes: ['Только вкл/выкл — push-dim здесь нет.'], pending: [] } : it);
        const all = (z.items || []).concat(...(z.variants || []).map(v => v.items || []));
        all.forEach(it => { const sku = (it.skus || [])[0]; if (sku && /DALI|DT6|DT8|драйвер|Источник напряжения|блок питания DALI/i.test(it.type) && !PUSH_OK.test(sku)) it.issue = 'Уточните вход push-dim 220 В у ' + sku + ' (есть у 721029/721030/721031, 725007/725009, 721019).'; });
        const n = all.filter(it => /драйвер|DALI|DT6|DT8|Источник напряжения/i.test(it.type)).reduce((a, it) => a + (it.qty || 1), 0);
        if (n > 20) { r.roomItems.push({ type: 'Источник питания шины DALI — для кнопок на ' + n + ' устройств', skus: ['721012'], qty: 1, notes: ['На одну кнопку push-dim — не больше 20 драйверов; больше — через конвертер кнопок 721047.'], pending: [] },
          { type: 'Конвертер кнопок PD → DALI (4 входа)', skus: ['721047'], qty: Math.ceil(n / 64), notes: ['До 64 устройств на конвертер, кнопки — на входы K1–K4.'], pending: [] }); }
        z.notes = (z.notes || []).concat(['Управление кнопкой push-dim: до 20 драйверов на кнопку.']); });
    });
    eq.dali = null; return eq;
  }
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
    const { r, p } = optionFor(cur), o = r.option;
    const stat = Object.fromEntries(PROTOS.map(([k]) => { try { const x = k === cur ? r : E.check(params(k), k === 'PUSH' ? 'DALI' : k); return [k, x.blocks.map(b => b.reason)]; } catch (e) { return [k, []]; } }));
    let h = '<div class="card"><h3>Протокол</h3><div class="row" style="flex-wrap:wrap;gap:8px">' + PROTOS.map(([k, t]) => `<button class="b ${k === cur ? '' : 'ghost'}" data-pr="${k}" title="${esc(stat[k].join(' '))}" style="${stat[k].length && k !== cur ? 'opacity:.55' : ''}">${esc(t)}${k === rec ? ' · <b>рекомендуется</b>' : ''}</button>`).join('') + '</div>';
    if (rec && recWhy && cur === rec && recWhy !== 'выбран вручную') h += `<div class="mute" style="margin-top:6px">${esc(PNAME[rec])}: ${esc(recWhy)}</div>`;
    const fixed = r.zones.filter(z => z.status === 'fixed'), dec = r.zones.filter(z => z.status === 'decide');
    const msgs = [...r.blocks.map(b => '⛔ ' + b.reason), ...r.warnings.map(w => '⚠ ' + w.text + (w.hint ? ' — ' + w.hint : '')), ...r.infos.map(i => i.text + (i.hint ? ' — ' + i.hint : '')), ...r.pendings.map(x => 'Уточнить: ' + x.text)];
    if (fixed.length) msgs.push('Не управляются по ' + PNAME[cur] + ', поэтому отдельно: ' + fixed.map(z => z.name + ' — ' + (PNAME[z.method] || E.TITLES[z.method] || z.method)).join('; '));
    if (dec.length) msgs.push('⚠ Без решения: ' + dec.map(z => z.name + ' (' + z.reason + ')').join('; '));
    if (msgs.length) h += `<ul style="margin:8px 0 0;padding-left:18px;font-size:13px">${li(msgs)}</ul>`;
    let eq; try { eq = E.buildEquipment(p, o); if (cur === 'PUSH') eq = pushify(eq); } catch (e) { $('#ctOut').innerHTML = h + `<div class="note">Ошибка подбора оборудования: ${esc(e.message)}</div></div>`; return; }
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
    $('#ctOut').querySelectorAll('[data-pr]').forEach(d => d.onclick = () => { cur = d.dataset.pr; zv = {}; render(); });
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
