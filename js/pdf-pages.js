/* Листы приложенных PDF для Барсика (одинаково в режиме API и в артефакте).
   Файл хранится в памяти и в IndexedDB (переживает перезагрузку страницы), модель получает «оглавление»
   по всем листам и сама запрашивает нужные: лист целиком, увеличенный фрагмент, текст с координатами.
   API: PDFPAGES.add(file) → info; outline(name); pick(name, k); find(name, q); render(name, page, region) → Blob;
        words(name, page, region); tool(input) → { text, images:[Blob] } для инструмента pdf_pages. */
window.PDFPAGES = (() => {
  const docs = new Map();           // name → { buf, n, pages: [{ text, items: [{s,x,y}] , w, h }], pdf }
  const KW = [[/план\s+(освещ|светильн)|светильник/i, 4], [/экспликац|спецификац|ведомост/i, 3], [/подсветк|led|лент|трасс|неон/i, 3], [/щит|щуо|однолин|принципиальн/i, 2], [/dali|диммер|драйвер|блок\s*питан|реле/i, 2], [/потолк|развертк|звонков|кнопк|выключател/i, 1]];
  // кириллица cp1251, прочитанная как Latin-1 (бывает в PDF из старых САПР): «Ïëàí» → «План»
  const CP = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя';
  const fix = t => !/[\u00C0-\u00FF]{2,}/.test(t) || /[\u0400-\u04FF]/.test(t) ? t : t.replace(/[\u00A8\u00B8\u00C0-\u00FF]/g, c => { const o = c.charCodeAt(0); return o === 0xA8 ? 'Ё' : o === 0xB8 ? 'ё' : CP[o - 0xC0]; });
  async function lib() {
    if (!window.pdfjsLib) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'vendor/pdf.min.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; return pdfjsLib;
  }
  /* ---- IndexedDB: последние 5 файлов ---- */
  const idb = () => new Promise((ok, no) => { const r = indexedDB.open('maytoni_pdf', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function idbPut(name, buf) { try { const db = await idb(); const tx = db.transaction('f', 'readwrite'), st = tx.objectStore('f'); st.put({ buf, t: Date.now() }, name);
    const keys = await new Promise(ok => { const q = st.getAllKeys(); q.onsuccess = () => ok(q.result); });
    if (keys.length > 5) { const all = await Promise.all(keys.map(k => new Promise(ok => { const q = st.get(k); q.onsuccess = () => ok([k, q.result && q.result.t || 0]); }))); all.sort((a, b) => a[1] - b[1]).slice(0, keys.length - 5).forEach(([k]) => st.delete(k)); } } catch (e) { } }
  async function idbAll() { try { const db = await idb(); const st = db.transaction('f').objectStore('f');
    return await new Promise(ok => { const out = []; const c = st.openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return ok(out); out.push([cur.key, cur.value.buf]); cur.continue(); }; c.onerror = () => ok(out); }); } catch (e) { return []; } }

  async function open(name, buf) {
    const L = await lib(), pdf = await L.getDocument({ data: buf.slice(0) }).promise, pages = [];
    for (let p = 1; p <= pdf.numPages && p <= 300; p++) {
      const pg = await pdf.getPage(p), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent(), items = [];
      for (const it of tc.items) { const s = fix((it.str || '').trim()); if (!s) continue; const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]); items.push({ s, x: +(x / vp.width).toFixed(4), y: +(y / vp.height).toFixed(4) }); }
      pages.push({ text: items.map(i => i.s).join(' '), items, w: vp.width, h: vp.height });
    }
    const d = { buf, n: pdf.numPages, pages, pdf }; docs.set(name, d); return d;
  }
  async function add(file) { const buf = await file.arrayBuffer(); const d = await open(file.name, buf); idbPut(file.name, buf); return info(file.name, d); }
  const ready = (async () => { for (const [k, buf] of await idbAll()) if (!docs.has(k)) { try { await open(k, buf); } catch (e) { } } })();
  async function get(name) { await ready; if (name && docs.has(name)) return [name, docs.get(name)];
    const ks = [...docs.keys()]; const k = name ? ks.find(x => x.toLowerCase().includes(String(name).toLowerCase())) : ks[ks.length - 1];
    if (!k) throw new Error(name ? 'нет файла ' + name + '. Есть: ' + (ks.join(', ') || 'ничего — попроси приложить PDF заново') : 'PDF не приложен'); return [k, docs.get(k)]; }
  const score = t => KW.reduce((s, [re, w]) => s + (re.test(t) ? w : 0), 0);
  const tags = t => [['план света', /план\s+(освещ|светильн|расстановки\s+(светил|освет)|маркировки\s+освет|подключения\s+освет)|потолка/i], ['светильники', /светильник|осветительн/i], ['экспликация', /экспликац/i], ['спецификация', /спецификац|ведомост/i], ['потолки', /потолк/i], ['подсветка/лента', /подсветк|лент|led|трасс/i], ['развертка', /развертк|развёртк/i], ['выключатели', /звонков|кнопк|выключател/i], ['щит', /щит|щуо|однолин/i], ['DALI', /dali/i]].filter(([, re]) => re.test(t)).map(([n]) => n);
  const TITLE = /^(план|схема|развёртк|ведомость светильник|принципиальн|однолинейн|спецификац|ведомост|общие данные|развертк|разрез|фасад|узел|щит|экспликац|таблица|структурн)/i;
  function sheetTitle(p) { // название листа: строка штампа «План…/Схема…», иначе — самая длинная содержательная строка
    const its = p.items.map(i => i.s).filter(s => s.length > 6 && !/^\d+[.)]\s/.test(s) && !/подп\.|инв\.|взам\.|кол\.уч|№\s*док/i.test(s));
    const c = its.filter(s => TITLE.test(s)).sort((a, b) => b.length - a.length);
    return (c[0] || its.sort((a, b) => b.length - a.length)[0] || p.text.slice(0, 90)).slice(0, 110);
  }
  // Ведомость листов («8 Принципиальная электрическая схема для щита ЩУО1 (1 этаж)») → названия по номерам страниц
  function contents(d) {
    for (const p of d.pages.slice(0, 5)) {
      if (!/ведомость|наименование/i.test(p.text)) continue;
      const rows = []; const re = /(?:^|\s)(\d{1,3})\s+([А-ЯЁ][^]{8,160}?)(?=\s+\d{1,3}\s+[А-ЯЁ]|\s*$)/g; let m;
      while ((m = re.exec(p.text))) { const n = +m[1]; if (n >= 1 && n <= d.n + 3 && /[а-яё]{4}/i.test(m[2])) rows.push([n, m[2].trim()]); }
      if (rows.length < 4) continue;
      // сдвиг «номер листа → страница»: проверяем совпадение слов названия с текстом страницы
      const words = t => t.toLowerCase().match(/[а-яё]{5,}/g) || [];
      let best = [0, -1]; for (let off = -3; off <= 3; off++) { let sc = 0; for (const [n, t] of rows) { const pg = d.pages[n + off - 1]; if (pg) { const low = pg.text.toLowerCase(); sc += words(t).filter(w => low.includes(w)).length; } } if (sc > best[1]) best = [off, sc]; }
      const map = {}; for (const [n, t] of rows) if (!map[n + best[0]]) map[n + best[0]] = t.slice(0, 110); return map;
    }
    return {};
  }
  function info(name, d) { return { file: name, pages: d.n }; }
  async function outline(name) { const [k, d] = await get(name);
    return `Оглавление PDF «${k}» (${d.n} стр.; лист целиком, увеличенный фрагмент и текст с координатами — инструмент pdf_pages):\n` +
      (d.toc = d.toc || contents(d), d.pages.map((p, i) => { const t = tags(d.toc[i + 1] ? d.toc[i + 1] + ' ' + (/подсветк|лент|led/i.test(p.text) ? 'подсветка' : '') : p.text); return `стр. ${i + 1}: ${d.toc[i + 1] || sheetTitle(p)}${t.length ? ' [' + t.join(', ') + ']' : ''}`; }).join('\n')); }
  const TW = [[/план\s+(освещ|светильн|расстановки\s+(светил|освет)|маркировки\s+освет|подключения\s+освет|электрик)|светотехн|осветительн/i, 10], [/подсветк|светодиодн|led|лент|неон/i, 9], [/экспликац/i, 8], [/(спецификац|ведомост)[^]*(светил|осветит)|светильник/i, 8], [/однолинейн/i, 7], [/потолк/i, 5], [/звонков|кнопк|выключател/i, 4], [/развертк|развёртк/i, 3], [/щуо|щит\s+управлени|управлени[ея]\s+освещ|dali/i, 2], [/спецификац|ведомост/i, 1]];
  async function pick(name, k) { const [, d] = await get(name); d.toc = d.toc || contents(d);
    const sc = (p, i) => { const t = d.toc[i + 1] || sheetTitle(p); return TW.reduce((s, [re, w]) => s + (re.test(t) ? w : 0), 0) * 3 + score(p.text) + (p.items.length > 40 ? 0.5 : 0); };
    return d.pages.map((p, i) => [i + 1, sc(p, i)]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, k).map(x => x[0]).sort((a, b) => a - b); }
  async function find(name, q) { const [k, d] = await get(name), ws = String(q || '').toLowerCase().split(/[\s,;|]+/).filter(Boolean);
    const hits = d.pages.map((p, i) => { const low = p.text.toLowerCase(), n = ws.filter(w => low.includes(w)).length; if (!n) return null;
      const at = low.indexOf(ws.find(w => low.includes(w))); return { page: i + 1, matched: n, title: (d.toc || (d.toc = contents(d)))[i + 1] || sheetTitle(p), snippet: p.text.slice(Math.max(0, at - 60), at + 140) }; }).filter(Boolean);
    return { file: k, query: q, pages: hits.sort((a, b) => b.matched - a.matched || a.page - b.page).slice(0, 15) }; }
  const clampR = r => { if (!r) return null; let { x0 = 0, y0 = 0, x1 = 1, y1 = 1 } = r; [x0, x1] = [Math.max(0, Math.min(x0, x1)), Math.min(1, Math.max(x0, x1))]; [y0, y1] = [Math.max(0, Math.min(y0, y1)), Math.min(1, Math.max(y0, y1))];
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return null; return { x0, y0, x1, y1 }; };
  async function render(name, page, region, side = 1568) {
    const [, d] = await get(name); if (!(page >= 1 && page <= d.n)) throw new Error('нет страницы ' + page + ' (всего ' + d.n + ')');
    if (!d.pdf) d.pdf = await (await lib()).getDocument({ data: d.buf.slice(0) }).promise;
    const r = clampR(region) || { x0: 0, y0: 0, x1: 1, y1: 1 }, pg = await d.pdf.getPage(page), v1 = pg.getViewport({ scale: 1 });
    const rw = (r.x1 - r.x0) * v1.width, rh = (r.y1 - r.y0) * v1.height, sc = Math.min(8, side / Math.max(rw, rh)), vp = pg.getViewport({ scale: sc });
    const c = document.createElement('canvas'); c.width = Math.round(rw * sc); c.height = Math.round(rh * sc); const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(-r.x0 * vp.width, -r.y0 * vp.height);
    await pg.render({ canvasContext: g, viewport: vp }).promise; g.setTransform(1, 0, 0, 1, 0, 0);
    // шкала координат листа (0–1) по краям — чтобы модель могла попросить увеличенный фрагмент region
    g.font = '12px sans-serif'; g.fillStyle = 'rgba(200,0,0,.85)'; g.strokeStyle = 'rgba(200,0,0,.5)';
    const step = (r.x1 - r.x0) > 0.5 ? 0.1 : (r.x1 - r.x0) > 0.2 ? 0.05 : 0.01;
    for (let v = Math.ceil(r.x0 / step) * step; v <= r.x1 + 1e-9; v += step) { const x = (v - r.x0) / (r.x1 - r.x0) * c.width; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 8); g.stroke(); g.fillText(v.toFixed(2), Math.min(x + 2, c.width - 30), 20); }
    for (let v = Math.ceil(r.y0 / step) * step; v <= r.y1 + 1e-9; v += step) { const y = (v - r.y0) / (r.y1 - r.y0) * c.height; g.beginPath(); g.moveTo(0, y); g.lineTo(8, y); g.stroke(); g.fillText(v.toFixed(2), 10, Math.max(y - 2, 12)); }
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
  }
  async function words(name, page, region, max = 400) { const [, d] = await get(name), p = d.pages[page - 1]; if (!p) throw new Error('нет страницы ' + page);
    const r = clampR(region) || { x0: 0, y0: 0, x1: 1, y1: 1 }; const it = p.items.filter(i => i.x >= r.x0 && i.x <= r.x1 && i.y >= r.y0 && i.y <= r.y1);
    return { page, region: r, total: it.length, items: it.slice(0, max).map(i => [i.s, i.x, i.y]), note: it.length > max ? 'показаны первые ' + max + ' — сузь region' : undefined }; }
  // Инструмент pdf_pages: find → номера листов; pages → картинки листов; region → увеличенный фрагмент; words → подписи с координатами
  async function tool(i) {
    const [k, d] = await get(i.file), out = { file: k, pages_total: d.n }, images = [], cap = [];
    if (i.outline) out.outline = await outline(k);
    if (i.find) out.found = (await find(k, i.find)).pages;
    const pages = (Array.isArray(i.pages) ? i.pages : i.page ? [i.page] : []).map(Number).filter(p => p >= 1 && p <= d.n).slice(0, i.region ? 2 : 4);
    for (const p of pages) {
      images.push(await render(k, p, i.region)); cap.push(`стр. ${p}${i.region ? ' фрагмент ' + JSON.stringify(clampR(i.region)) : ' целиком'}`);
      if (i.words) (out.words = out.words || []).push(await words(k, p, i.region));
    }
    if (images.length) out.images = cap.join('; ') + '. По краям картинок — шкала координат листа 0–1 (для region).';
    if (!i.find && !pages.length && !i.outline) out.hint = 'укажи find (слова), pages (номера) или outline: true';
    return { out, images };
  }
  return { add, outline, pick, find, render, words, tool, ready, has: () => docs.size > 0, names: () => [...docs.keys()] };
})();
