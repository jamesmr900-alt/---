/* Разбор чужого/своего КП из файла (Excel, CSV, PDF) → строки по помещениям и группам.
   KPIMPORT.fromFile(file) → {format, title, rows:[{room, group, variant, a, code, text, qty}], share}
   a — артикул Maytoni (если найден в каталоге), code — артикул из файла, text — наименование + характеристики. */
(function () {
  'use strict';
  const num = v => parseFloat(String(v).replace(/\s| /g, '').replace(',', '.'));
  const art = tok => { const t = String(tok || '').trim().replace(/[()«»"]/g, ''); if (t.length < 3 || !/\d/.test(t)) return null; const x = MT.get(t); return x ? x.a : null; };
  /** первый токен, похожий на артикул Maytoni, в строке */
  const findArt = s => { const first = String(s).split(/[,;|]/)[0].trim(); const a0 = art(first); if (a0) return a0;
    for (const tok of String(s).split(/[\s,;|]+/)) { const a = art(tok); if (a) return a; } return null; };

  /* ---------- PDF: КП Maytoni (CRM, «NoFL00-…»): «N Помещение. Группа[. Вариант k]», затем имя, артикул, …, «Кол-во: N» ---------- */
  function maytoniPdf(lines) {
    const rows = []; let room = '', group = '', variant = 0, name = '', cur = null, specs = [];
    const HEAD = /^(\d{1,3})\s+([^.]{2,60})\.\s*(.+?)\s*$/;
    for (const raw of lines) {
      const l = raw.trim(); if (!l) continue;
      if (/^Итого|^www\.|^Коммерческое предложение|^Заказчик|^Объект|^Подготовил/i.test(l)) continue;
      const h = l.match(HEAD);
      if (h && !/Кол-во|Цена|Сумма|Мощность/.test(l)) { room = h[2].trim(); const g = h[3].replace(/\.$/, ''); const v = g.match(/^(.*?)\.?\s*Вариант\s*(\d+)$/i);
        group = (v ? v[1] : g).trim(); variant = v ? +v[2] : 0; cur = null; continue; }
      if (!/\s/.test(l) && art(l)) { cur = { a: art(l), code: l, name, specs: [] }; continue; }
      const q = l.match(/Кол-во:\s*([\d\s.,]+)/i);
      if (q && cur) { const n = num(q[1]); if (n > 0) rows.push({ room, group, variant, a: cur.a, code: cur.code, text: cur.name, qty: n }); cur = null; continue; }
      if (cur) cur.specs.push(l); else name = l;
    }
    return rows;
  }
  /* ---------- PDF: чужой КП. Сначала карточки «ПОМЕЩЕНИЕ … / Артикул … / Количество N шт», иначе таблица «код / описание / N в наличии qty цена сумма» ---------- */
  function foreignPdf(lines) {
    const rows = []; let room = '', prev = '', cur = null;
    for (const raw of lines) {
      const l = raw.trim(); if (!l) continue;
      let m;
      if ((m = l.match(/^(?:ПОМЕЩЕНИЕ|Помещение:?)\s+(.+)$/))) { room = m[1].trim(); cur = null; continue; }
      if ((m = l.match(/^Артикул:?\s+(\S+)/i))) { cur = { code: m[1], name: prev, specs: [] }; continue; }
      if ((m = l.match(/^Количество:?\s*([\d\s.,]+)/i)) && cur) { rows.push({ room, group: '', variant: 0, a: art(cur.code), code: cur.code, text: [cur.name, ...cur.specs].join(', '), qty: num(m[1]) }); cur = null; continue; }
      if (cur && !/^(Цена|Гарантия|Сумма)/i.test(l)) { const kv = l.match(/^(Отделка|Мощность|Управление|Температура|Цветопередача|Подключение|Влагозащита|Цвет|Размер|Длина|Диаметр|Угол|Световой поток|Цоколь|Напряжение)\s+(.+)$/i); if (kv) cur.specs.push(kv[2]); }
      prev = l;
    }
    if (rows.length) return rows;
    // таблица: строка-код (без пробелов, с точками/дефисами и цифрами), затем строка с номером, количеством и ценами
    let code = '', desc = [];
    for (const raw of lines) {
      const l = raw.trim(); if (!l) continue;
      if (/^[A-Za-z0-9][A-Za-z0-9.\-_/()]{3,}$/.test(l) && /\d/.test(l)) { code = l; desc = []; continue; }
      const m = code && l.match(/^\d{1,3}\s+(.*?)\s*(?:в наличии|под заказ|\d+\s*(?:дн|нед)[^\s]*)?\s+(\d+[\d\s]*)\s+[\d\s]+₽/);
      if (m) { const nm = m[1] || desc[0] || ''; rows.push({ room: '', group: '', variant: 0, a: art(code), code, text: [desc[0] || nm, nm !== desc[0] ? nm : ''].filter(Boolean).join(', '), qty: num(m[2]) }); code = ''; continue; }
      if (code) desc.push(l);
    }
    return rows;
  }
  function fromLines(lines) {
    const isMt = lines.some(l => /maytoni|Коммерческое предложение No?FL\d/i.test(l)) && lines.some(l => /Кол-во:\s*\d/.test(l));
    const rows = isMt ? maytoniPdf(lines) : foreignPdf(lines);
    const title = (lines.find(l => /Коммерческое предложение|КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ/.test(l)) || '').replace(/\s*Подготовил:.*$/, '').trim();
    return { rows, title, format: isMt ? 'Maytoni PDF' : 'PDF' };
  }
  /* ---------- Excel / CSV ---------- */
  function fromWorkbook(wb) {
    const mt = MT.kpFromSheet(XLSX, wb).filter(r => MT.get(r.a));
    if (mt.length) return { rows: mt.map(r => ({ room: r.room || '', group: r.group || '', variant: 0, a: MT.get(r.a).a, code: r.a, text: MT.get(r.a).n, qty: r.qty })), format: 'Excel (артикул + кол-во)' };
    const rows = []; let title = '';
    for (const sn of wb.SheetNames) {
      const a = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
      let hi = -1, cn = -1, cq = -1, ca = -1, cr = -1;
      for (let i = 0; i < Math.min(a.length, 40); i++) {
        const r = a[i].map(v => String(v).toLowerCase().trim());
        const n = r.findIndex(v => /наимен|описан|товар|номенклат|позиц/.test(v)), q = r.findIndex(v => /^кол|количеств/.test(v));
        if (!title) { const t = a[i].find(v => /коммерческое предложение|подготовлено|№\s*\d+/i.test(String(v))); if (t) title = String(t).trim(); }
        if ((n >= 0 || r.some(v => /артикул|код/.test(v))) && q >= 0) { hi = i; cn = n; cq = q; ca = r.findIndex(v => /артикул|^код/.test(v)); cr = r.findIndex(v => /помещ|зона|комнат/.test(v)); break; }
      }
      if (hi < 0) continue;
      let room = '';
      for (let i = hi + 1; i < a.length; i++) {
        const r = a[i], name = cn >= 0 ? String(r[cn] || '').trim() : '', code0 = ca >= 0 ? String(r[ca] || '').trim() : '', q = num(r[cq]);
        const filled = r.filter(v => String(v).trim());
        if (cr >= 0 && String(r[cr]).trim()) room = String(r[cr]).trim();
        if (!(q > 0)) { if (filled.length === 1 && String(filled[0]).length < 60 && !/всего|итого|сумм/i.test(filled[0])) room = String(filled[0]).trim(); continue; }
        if (!name && !code0) continue;
        const code = code0 || name.split(/,\s*/)[0].trim();
        const a1 = art(code) || findArt(name);
        rows.push({ room, group: '', variant: 0, a: a1, code, text: name || code, qty: q });
      }
    }
    return { rows, title, format: 'Excel' };
  }
  async function fromFile(f) {
    let r;
    if (/\.pdf$/i.test(f.name)) r = fromLines(await MTUI.pdfLines(f));
    else if (/\.txt$/i.test(f.name)) r = fromLines((await f.text()).split(/\r?\n/));
    else r = fromWorkbook(XLSX.read(await f.arrayBuffer(), { type: 'array' }));
    r.rows.forEach(x => { if (!x.room) x.room = 'Без помещения'; });
    r.share = r.rows.length ? r.rows.filter(x => x.a).length / r.rows.length : 0;
    r.name = f.name; r.title = r.title || f.name.replace(/\.[^.]+$/, '');
    r.kind = r.share >= 0.5 ? 'maytoni' : 'foreign';
    return r;
  }
  window.KPIMPORT = { fromFile, fromLines, fromWorkbook };
})();
