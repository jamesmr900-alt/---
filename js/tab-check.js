/* Дополнение вкладки «Проверка КП»: проверка по правилам комплектации и сравнение двух КП. */
(function () {
  'use strict';
  const { $, esc, rub } = MTUI;
  const sec = document.querySelector('section[data-p="chk"]'); if (!sec) return;
  const box = document.createElement('div');
  box.innerHTML = `
  <div class="card"><h3>Проверка по правилам комплектации</h3>
    <div class="row"><button class="b" id="rGo">Проверить текущее КП</button>
      <label class="b ghost" style="display:inline-flex;flex-direction:row;cursor:pointer;color:var(--ink)">или файл КП<input type="file" id="rFile" accept=".xlsx,.xls,.csv" hidden></label>
      <span class="mute">Влажные зоны и IP, лампы к цокольным светильникам, угол ламп в утопленных, модули в накладных, лента и блоки питания, трек одной системы, протоколы, DALI, статусы прайса.</span></div>
    <div id="rOut" style="margin-top:10px"></div></div>
  <div class="card"><h3>Сравнение двух КП</h3>
    <div class="grid g2">
      <label>КП «было»<select id="cmpA"><option value="kp">текущее КП</option><option value="file">из файла…</option></select><input type="file" id="cmpAf" accept=".xlsx,.xls,.csv" hidden></label>
      <label>КП «стало»<select id="cmpB"><option value="file">из файла…</option><option value="kp">текущее КП</option></select><input type="file" id="cmpBf" accept=".xlsx,.xls,.csv" hidden></label>
    </div>
    <div class="row" style="margin-top:8px"><button class="b" id="cmpGo">Сравнить</button><span class="mute" id="cmpMsg"></span></div>
    <div id="cmpOut" style="margin-top:10px"></div></div>`;
  sec.appendChild(box);
  /* ---- КП из файла: Maytoni (Excel, PDF «NoFL00-…») — по помещениям и группам → проверка; чужой КП → «Аналоги» ---- */
  const imp = document.createElement('div'); imp.className = 'card'; imp.id = 'impCard';
  imp.innerHTML = `<h3>Проверка КП из файла</h3>
    <div class="row"><label class="b" style="display:inline-flex;flex-direction:row;cursor:pointer">📎 Загрузить КП (Excel, PDF)<input type="file" id="iFile" accept=".xlsx,.xls,.csv,.pdf,.txt" hidden></label>
    <span class="mute" id="iMsg">КП Maytoni (Excel со строками «артикул, наименование — кол-во» или PDF из CRM по помещениям) разбирается по помещениям и группам и проверяется. КП другого производителя откроется во вкладке «Аналоги»: по каждой позиции — 4 варианта Maytoni, затем проверка и рабочий вариант.</span></div>
    <div id="iOut" style="margin-top:10px"></div>`;
  sec.insertBefore(imp, sec.firstChild);
  let cur = null;
  const rowsOf = d => d.rows.filter(r => r.a && (d.allVar || !r.variant || r.variant === 1)).map(r => ({ room: r.room, a: r.a, qty: r.qty, group: [r.group, r.variant ? 'Вариант ' + r.variant : ''].filter(Boolean).join('. '), note: r.note || '' }));
  function toWork(rows, title) {
    if (!rows.length) return MTUI.toast('Нет позиций');
    if (!window.WIZ || !WIZ.importAI({ rows, title, key: 'из файла', at: Date.now() })) return MTUI.toast('Не удалось открыть в «Подборе с нуля»');
    window.showTab && showTab('wiz');
    setTimeout(() => { const b = document.querySelector('#wToKp'); if (b) b.click(); MTUI.toast('КП «' + title + '» — рабочий вариант (вкладка «Подбор с нуля»)'); }, 80);
  }
  function toAnalogs(d, list) {
    const ta = document.querySelector('#aList'); if (!ta) return;
    ta.value = list.map(r => `${(r.text || r.code).replace(/\s+/g, ' ').slice(0, 220)}${r.code && !(r.text || '').includes(r.code) ? ' (' + r.code + ')' : ''} ${r.qty} шт | ${r.room}`).join('\n');
    const m = document.querySelector('#aMsg'); m.dataset.src = d.title; m.textContent = `${d.title}: ${list.length} поз. другого производителя — выберите варианты и нажмите «→ Проверка КП» или «→ Рабочий вариант».`;
    window.showTab && showTab('an'); document.querySelector('#aListGo').click();
  }
  function load(d) {
    cur = d; d.allVar = !!d.allVar;
    if (d.kind === 'foreign') { $('#iMsg').textContent = `${d.title}: КП другого производителя (${d.rows.length} поз.) — открыт подбор аналогов.`; return toAnalogs(d, d.rows); }
    window.showTab && showTab('chk');
    const vars = d.rows.some(r => r.variant > 1), other = d.rows.filter(r => !r.a), rows = rowsOf(d);
    const by = {}; rows.forEach(r => { const k = r.room; (by[k] = by[k] || {}); (by[k][r.group || '—'] = by[k][r.group || '—'] || []).push(r); });
    const { total } = MT.priceKP(rows);
    let h = `<div class="kpi" style="margin-bottom:8px"><div><span class="mute">Файл</span><b style="font-size:14px">${esc(d.title)}</b></div><div><span class="mute">Помещений</span><b>${Object.keys(by).length}</b></div><div><span class="mute">Позиций Maytoni</span><b>${rows.length}</b></div><div><span class="mute">По РРЦ</span><b>${rub(total)}</b></div></div>`;
    if (vars) h += `<label style="flex-direction:row;gap:6px;align-items:center;margin-bottom:6px"><input type="checkbox" id="iAllVar" ${d.allVar ? 'checked' : ''} style="width:auto"> учитывать все варианты (по умолчанию — только «Вариант 1» и позиции без вариантов)</label>`;
    if (other.length) h += `<div class="note" style="margin-bottom:8px">Не найдено в каталоге Maytoni: ${other.length} поз. (${other.slice(0, 4).map(r => esc(r.code)).join(', ')}${other.length > 4 ? '…' : ''}). <button class="b ghost sm" id="iOther">Подобрать аналоги</button></div>`;
    h += `<div class="row" style="margin-bottom:8px"><button class="b" id="iChk">Проверить по правилам</button><button class="b ghost" id="iKp">Заменить текущее КП</button><button class="b ghost" id="iWork">Сделать рабочим вариантом</button></div>`;
    h += '<div class="scroll" style="max-height:520px"><table class="t"><tr><th></th><th>Помещение / группа</th><th>Артикул</th><th>Наименование</th><th class="num">Шт</th><th class="num">РРЦ</th></tr>' +
      Object.entries(by).map(([room, gs]) => `<tr><td colspan="6" style="background:#f6f3ec"><b>${esc(room)}</b></td></tr>` + Object.entries(gs).map(([g, list]) => list.map((r, i) => { const x = MT.get(r.a);
        return `<tr><td>${MTUI.img(x, 32)}</td><td class="mute">${i ? '' : esc(g)}</td><td><b>${esc(r.a)}</b></td><td>${esc(x ? x.n : '')}</td><td class="num">${r.qty}</td><td class="num">${rub((x && x.p || 0) * r.qty)}</td></tr>`; }).join('')).join('')).join('') + '</table></div>';
    $('#iOut').innerHTML = h;
    const re = () => load(d);
    if (vars) $('#iAllVar').onchange = e => { d.allVar = e.target.checked; re(); };
    if (other.length) $('#iOther').onclick = () => toAnalogs(d, other);
    $('#iChk').onclick = () => { showRules(rowsOf(d)); $('#rOut').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    $('#iKp').onclick = () => { MTUI.kp.set(rowsOf(d), d.title); MTUI.toast('Текущее КП заменено: ' + rowsOf(d).length + ' поз.'); };
    $('#iWork').onclick = () => toWork(rowsOf(d), d.title);
    MTUI.TS.imported = { title: d.title, format: d.format, rows: rows.length, other: other.length };
    if (d.fromAnalogs || d.autoCheck !== false) showRules(rows);
  }
  $('#iFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; e.target.value = ''; $('#iMsg').textContent = 'читаю ' + f.name + '…';
    try { const d = await KPIMPORT.fromFile(f); if (!d.rows.length) { $('#iMsg').textContent = 'Не нашёл в файле позиций (артикул/наименование + количество).'; return; }
      $('#iMsg').textContent = `${f.name}: ${d.format}, ${d.rows.length} поз.${d.kind === 'foreign' ? ' — другой производитель' : ''}`; load(d); }
    catch (er) { $('#iMsg').textContent = 'Не удалось прочитать: ' + er.message; } };
  window.CHKIMPORT = { load, toWork, fromFile: async f => { const d = await KPIMPORT.fromFile(f); load(d); return d; }, get current() { return cur; } };
  const LV = { error: ['bad', 'ошибка'], warn: ['new', 'внимание'], info: ['', 'заметка'] };
  function showRules(rows) {
    const res = KITS.kpRuleCheck(rows); MTUI.TS.rules = res;
    if (!rows.length) { $('#rOut').innerHTML = '<p class="mute">КП пустое.</p>'; return; }
    if (!res.length) { $('#rOut').innerHTML = '<div class="note">Замечаний нет ✓</div>'; return; }
    const by = {}; res.forEach(r => (by[r.room] = by[r.room] || []).push(r));
    const cnt = l => res.filter(r => r.level === l).length;
    $('#rOut').innerHTML = `<p><span class="pill bad">ошибок: ${cnt('error')}</span> <span class="pill new">внимание: ${cnt('warn')}</span> <span class="pill">заметок: ${cnt('info')}</span></p>` +
      Object.entries(by).map(([room, list]) => `<div style="margin-bottom:8px"><b>${esc(room)}</b><br>${list.sort((a, b) => ['error', 'warn', 'info'].indexOf(a.level) - ['error', 'warn', 'info'].indexOf(b.level)).map(r => `<span class="pill ${LV[r.level][0]}">${LV[r.level][1]}</span> ${esc(r.text)}`).join('<br>')}</div>`).join('');
  }
  $('#rGo').onclick = () => showRules(MTUI.kp.get().rows);
  $('#rFile').onchange = async e => { const f = e.target.files[0]; if (f) showRules(await MTUI.readKPFile(f)); e.target.value = ''; };
  const files = {};
  ['A', 'B'].forEach(k => { $('#cmp' + k).onchange = () => { if ($('#cmp' + k).value === 'file') $('#cmp' + k + 'f').click(); };
    $('#cmp' + k + 'f').onchange = async e => { const f = e.target.files[0]; if (f) { files[k] = { name: f.name, rows: await MTUI.readKPFile(f) }; $('#cmpMsg').textContent = `${k === 'A' ? 'Было' : 'Стало'}: ${f.name} (${files[k].rows.length} строк)`; } }; });
  const src = k => $('#cmp' + k).value === 'kp' ? MTUI.kp.get().rows : files[k] ? files[k].rows : null;
  $('#cmpGo').onclick = () => {
    const A = src('A'), B = src('B');
    if (!A || !B) { $('#cmpMsg').textContent = 'Выберите оба КП (для файла — нажмите и выберите файл).'; if (!B && $('#cmpB').value === 'file') $('#cmpBf').click(); return; }
    const r = KITS.kpCompare(A, B); MTUI.TS.compare = r;
    const tag = { 'добавлено': 'ok', 'убрано': 'bad', 'изменено': 'new', 'без изменений': '' };
    $('#cmpOut').innerHTML = `<div class="kpi" style="margin-bottom:8px"><div><span class="mute">Было</span><b>${rub(r.ta)}</b></div><div><span class="mute">Стало</span><b>${rub(r.tb)}</b></div><div><span class="mute">Разница</span><b style="color:${r.d > 0 ? 'var(--bad)' : 'var(--ok)'}">${r.d > 0 ? '+' : ''}${rub(r.d)}</b></div></div>` +
      '<div class="scroll"><table class="t"><tr><th></th><th>Артикул</th><th>Наименование</th><th class="num">Было, шт</th><th class="num">Стало, шт</th><th class="num">РРЦ</th><th class="num">Разница, ₽</th><th></th></tr>' +
      r.lines.map(l => `<tr><td>${MTUI.img(MT.get(l.a), 34)}</td><td>${esc(l.a)}</td><td>${esc(l.n)}</td><td class="num">${l.qa || '—'}</td><td class="num">${l.qb || '—'}</td><td class="num">${rub(l.p)}</td><td class="num">${l.d ? (l.d > 0 ? '+' : '') + rub(l.d) : '—'}</td><td><span class="pill ${tag[l.status]}">${l.status}</span></td></tr>`).join('') + '</table></div>';
  };
})();
