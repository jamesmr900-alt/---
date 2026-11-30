/* Схемы подключения в стиле sPlan инженера Maytoni: устройства (лицевые панели из vendor/devices), клеммы, провода по цветам, рамки, примечания, штамп.
   MT_SCHEME.render(spec) → { sheets: [{ title, svg }], errors, devices }; MT_SCHEME.pdf(spec) — многостраничный PDF (A4 альбом). */
(function () {
  'use strict';
  const DEV = window.MT_DEV || {}, DT = window.MT_DEV_TERMS || {};
  const BASE = 'vendor/devices/';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FONT = "Arial, 'DejaVu Sans', sans-serif";
  let ARL = null;   // библиотека Arlight: артикул → файл (только по прямой просьбе)
  fetch(BASE + 'index.json').then(r => r.json()).then(j => { ARL = j.arlight || {}; }).catch(() => { ARL = {}; });
  const SIZES = {};   // размеры картинок лицевых панелей
  function faceSize(file) {
    if (SIZES[file]) return SIZES[file];
    const im = new Image(); im.onload = () => { SIZES[file] = [im.naturalWidth, im.naturalHeight]; }; im.src = BASE + file;
    return null;
  }
  Object.values(DEV).forEach(d => faceSize(d.face));
  ['rotary-white', 'rotary-black', 'keypad-white'].forEach(p => faceSize('parts/' + p + '.png'));
  const KNOWN_WH = { 'maytoni/721008.png': [521, 536], 'maytoni/721010.png': [539, 543], 'maytoni/721012.png': [725, 367], 'maytoni/721013.png': [726, 391], 'maytoni/721017.png': [682, 314],
    'maytoni/721018.png': [156, 584], 'maytoni/721019.png': [578, 520], 'maytoni/721021.png': [530, 521], 'maytoni/721047.png': [691, 527], 'maytoni/725006.png': [1100, 98], 'maytoni/725015.png': [1100, 149],
    'maytoni/734006.png': [725, 305], 'maytoni/742002.png': [1044, 457], 'maytoni/771001.png': [721, 391], 'maytoni/821015.png': [325, 323], 'maytoni/MD003.png': [656, 479], 'maytoni/MD004.png': [656, 474],
    'maytoni/MSN002.png': [475, 343], 'parts/rotary-white.png': [600, 590], 'parts/rotary-black.png': [600, 631], 'parts/keypad-white.png': [480, 504] };
  const wh = f => SIZES[f] || KNOWN_WH[f] || [400, 300];

  /* ---------- цвета проводов ---------- */
  const COL = { L: '#8b4513', N: '#1565c0', PE: '#2e7d32', da1: '#ff4fa3', da2: '#26b5f0', plus: '#e53935', minus: '#111', p48: '#e0a800', cw: '#4fc3f7', ww: '#ff9800',
    r: '#e53935', g: '#43a047', b: '#1e88e5', w: '#9e9e9e', data: '#2e7d32', clk: '#1565c0', eth: '#607d8b', ctl: '#ff8c00', other: '#555' };
  const KIND_RU = { L: 'L', N: 'N', PE: 'PE', da1: 'DALI', da2: 'DALI', plus: '+', minus: '−', p48: '+48В', cw: 'CW', ww: 'WW', data: 'DATA', clk: 'CLK', eth: 'Ethernet', ctl: 'управление' };
  function kindOf(label, idx) {
    const s = String(label || '').toUpperCase().replace(/\s/g, '');
    if (/^(AC-?)?L\d?$|^OUT\d?$|^R\d[AB]$|^L\d$/.test(s)) return 'L';
    if (/^(AC-?)?N\d?$/.test(s)) return 'N';
    if (/^(PE|G|GND-PE|⏚)$/.test(s)) return 'PE';
    if (/^DA[+]?$|^DA1$|^DA3$|^DALI\+?$/.test(s)) return idx % 2 ? 'da2' : 'da1';
    if (/^DA[-2]$|^DA4$/.test(s)) return 'da2';
    if (/48V?\+|^\+48/.test(s)) return 'p48';
    if (/^(V\+|\+V|\+|\+24V|24V?\+|LED\+|DC\+|\+12V|DC48V\+)$/.test(s)) return 'plus';
    if (/^(V-|-V|-|−|GND|0V|24V?-|LED-|DC-|DC48V-|48V?-)$/.test(s)) return 'minus';
    if (/^CW-?$/.test(s)) return 'cw'; if (/^WW-?$/.test(s)) return 'ww';
    if (/^R-?$/.test(s)) return 'r'; if (/^G-$/.test(s)) return 'g'; if (/^B-?$/.test(s)) return 'b'; if (/^W-?$/.test(s)) return 'w';
    if (/DATA|^DI$|^DO$|^FDI$|^FDO$/.test(s)) return /^F/.test(s) ? 'clk' : 'data';
    if (/CLK/.test(s)) return 'clk';
    if (/ETH|ETHERNET|RJ45|LAN/.test(s)) return 'eth';
    if (/^(K\d|S\d|COM|PUSH|PUSHL|PUSHN|SW|IN\d?)$/.test(s)) return 'ctl';
    return 'other';
  }

  /* ---------- устройство → геометрия ---------- */
  const GEN_W = { mains: 120, arrow: 150, luminaire: 90, strip: 300, neon: 300, button: 70, breaker: 60, contactor: 90, router: 150, tablet: 120, track: 340, box: 180, sensor: 90, psu: 200 };
  function termsFrom(spec) {   // ["L","N"] или {top:[…],…} → [{id,label,side,at}]
    if (!spec) return [];
    const out = [], used = {};
    const push = (side, list) => list.forEach((t, i) => { const label = typeof t === 'string' ? t : t.label || t.id; let id = typeof t === 'string' ? t : t.id || t.label;
      used[id] = (used[id] || 0) + 1; if (used[id] > 1) id = id + used[id];
      out.push({ id, label, side, at: (i + 1) / (list.length + 1) }); });
    if (Array.isArray(spec)) push('bottom', spec); else for (const s of ['top', 'bottom', 'left', 'right']) if (spec[s]) push(s, spec[s]);
    // повторяющиеся подписи (DA, DA) получают id DA и DA2 — плюс синонимы DA1
    return out;
  }
  function makeDevice(d, opts, errors) {
    const art = String(d.article || '').trim(), up = art.toUpperCase();
    const cat = art && window.MT && MT.get ? MT.get(art) : null;
    const lib = DEV[up] || DEV[art], gen = DT[up] || DT[art];
    const RU = { luminaire: 'Светильник', strip: 'Лента', neon: 'Неон', track: 'Трек', psu: 'Блок питания', button: 'Кнопка', breaker: 'Автомат', contactor: 'Контактор', sensor: 'Датчик', module: 'Модуль' };
    const o = { id: d.id, art, d, label: d.label || (lib && lib.title) || (gen && gen.title) || (cat && cat.n) || RU[d.type] || '', terms: [], brand: d.brand || 'MAYTONI' };
    let type = d.type || (lib ? 'face' : gen ? (gen.panel ? 'panel' : gen.sensor ? 'sensor' : gen.psu ? 'psu' : 'module') : '');
    if (!type && cat) { const k = window.MT.kind ? MT.kind(cat) : ''; type = /блок питания/.test(k) ? 'psu' : /лента/.test(k) ? 'strip' : /трековый|шинопровод/.test(k) ? 'luminaire' : /светильник|встраиваем|накладн|подвес|настен|потолоч|прожектор|линейн/.test(k + ' ' + (cat.n || '').toLowerCase()) ? 'luminaire' : 'module'; }
    if (!type) type = 'box';
    // Arlight — только если разрешено
    if (type === 'module' && !lib && ARL && ARL[art] && opts.allow_arlight) { type = 'face'; o.face = ARL[art].file.replace(BASE, ''); o.brand = 'Arlight'; }
    if (/^arlight$/i.test(o.brand) && !opts.allow_arlight) { errors.push(`${d.id}: устройства Arlight — только по прямой просьбе (allow_arlight)`); o.brand = 'MAYTONI'; }
    o.type = type;
    if (type === 'face') {
      o.face = o.face || lib.face; const [iw, ih] = wh(o.face); o.w = d.w || (lib && lib.w) || 220; o.h = Math.round(o.w * ih / iw);
      o.terms = lib ? lib.terms.map(t => Object.assign({ label: t.id }, t)) : termsFrom(d.terms);
    } else if (type === 'panel') {
      o.face = 'parts/' + ((gen && gen.panel) || d.panel || 'rotary-white') + '.png'; o.w = d.w || 120; const [iw, ih] = wh(o.face); o.h = Math.round(o.w * ih / iw);
      o.terms = termsFrom(d.terms || gen.terms);
    } else {
      o.w = d.w || GEN_W[type] || 190;
      o.h = d.h || ({ mains: 60, arrow: 40, luminaire: 90, strip: 26, neon: 30, button: 70, breaker: 80, contactor: 90, router: 70, tablet: 90, track: 26, sensor: 70 }[type] || 0);
      const defTerms = { mains: { right: ['L', 'N', 'PE'] }, arrow: { left: ['in'] }, luminaire: { top: ['L', 'N'] }, strip: { left: ['+', '-'] }, neon: { left: ['L', 'N'] }, button: { bottom: ['1', '2'] },
        breaker: { top: ['1'], bottom: ['2'] }, contactor: { top: ['A1', '1'], bottom: ['A2', '2'] }, router: { bottom: ['ETH1', 'ETH2'] }, tablet: { bottom: [] }, track: { left: ['L', 'N', 'PE'] },
        sensor: { bottom: ['DA', 'DA'] }, psu: { left: ['L', 'N', 'G'], right: ['+', '-'] }, module: { bottom: ['L', 'N'] }, box: { bottom: [] } }[type] || { bottom: [] };
      o.terms = termsFrom(d.terms || (gen && gen.terms) || defTerms);
      if (['strip', 'neon', 'track'].includes(type)) { const n = Math.max(...['left', 'right'].map(s => o.terms.filter(t => t.side === s).length), 1); o.h = Math.max(o.h, n * 18 + 8); }
      if (!o.h) { const n = Math.max(...['left', 'right'].map(s => o.terms.filter(t => t.side === s).length), 2); o.h = Math.max(90, n * 22 + 30); }
      if (type === 'module' || type === 'psu') { const n = Math.max(...['top', 'bottom'].map(s => o.terms.filter(t => t.side === s).length), 0); o.w = Math.max(o.w, n * 30 + 30); }
      o.spec = d.spec || (gen && gen.spec) || '';
    }
    o.count = +d.count || 1;
    return o;
  }
  const TERM = 13, STUB = 18;
  function termPos(o, t) {   // точка подключения провода (снаружи клеммы)
    const x = o.x, y = o.y;
    if (t.side === 'top') return { x: x + o.w * t.at, y: y - TERM, dir: [0, -1] };
    if (t.side === 'bottom') return { x: x + o.w * t.at, y: y + o.h + TERM, dir: [0, 1] };
    if (t.side === 'left') return { x: x - TERM, y: y + o.h * t.at, dir: [-1, 0] };
    return { x: x + o.w + TERM, y: y + o.h * t.at, dir: [1, 0] };
  }
  function findTerm(o, ref) {
    const r = String(ref || '').trim(), R = r.toUpperCase();
    return o.terms.find(t => t.id === r) || o.terms.find(t => t.id.toUpperCase() === R) || o.terms.find(t => String(t.label).toUpperCase() === R)
      || (/^DA1$/.test(R) && o.terms.find(t => t.id === 'DA')) || (/^DA2$/.test(R) && o.terms.filter(t => /^DA/i.test(t.label)).slice(1)[0])
      || (/^(L|N)$/.test(R) && o.terms.find(t => String(t.label).toUpperCase() === 'AC-' + R)) || (R === 'PE' && o.terms.find(t => /^G$/i.test(t.id)))
      || (/^\+/.test(R) && o.terms.find(t => kindOf(t.label) === 'plus')) || (/^-/.test(R) && o.terms.find(t => kindOf(t.label) === 'minus'));
  }

  /* ---------- отрисовка устройств ---------- */
  function wrap(s, n) { const w = String(s).split(/\s+/), out = []; let cur = ''; for (const x of w) { if ((cur + ' ' + x).trim().length > n && cur) { out.push(cur); cur = x; } else cur = (cur + ' ' + x).trim(); } if (cur) out.push(cur); return out; }
  function drawDevice(o) {
    const { x, y, w, h } = o; let g = '';
    const shadow = o.count > 1 ? [2, 1].map(k => `<rect x="${x + k * 8}" y="${y - k * 8}" width="${w}" height="${h}" fill="#ddd" stroke="#999"/>`).join('') : '';
    g += shadow;
    if (o.face) g += `<image href="${BASE + o.face}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#222" stroke-width="1"/>`;
    else if (o.type === 'module' || o.type === 'box' && o.art) {
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#111" stroke="#000"/>`;
      g += `<text x="${x + w - 8}" y="${y + 16}" fill="#fff" font-size="12" font-weight="bold" text-anchor="end" letter-spacing="1">${esc(o.brand === 'Arlight' ? 'Arlight' : 'MAYTONI')}</text>`;
      const lines = [o.art, ...wrap(o.label, Math.max(14, Math.floor(w / 7.5))).slice(0, 3), o.spec].filter(Boolean);
      lines.forEach((l, i) => g += `<text x="${x + 8}" y="${y + 34 + i * 14}" fill="#fff" font-size="${i ? 10.5 : 12}" ${i ? '' : 'font-weight="bold"'}>${esc(l)}</text>`);
    } else if (o.type === 'psu') {
      const v = /48/.test(o.d.voltage || (DT[o.art] || {}).psu || o.label) ? '48' : o.d.voltage || '24';
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fafafa" stroke="#333" stroke-width="1.3"/>`;
      g += `<text x="${x + w / 2}" y="${y + h / 2 - 6}" font-size="13" font-weight="bold" text-anchor="middle">БЛОК ПИТАНИЯ DC${esc(v)}V</text>`;
      g += `<text x="${x + w / 2}" y="${y + h / 2 + 12}" font-size="11" text-anchor="middle">${esc(o.art || '')}${o.d.power ? ' · ' + esc(o.d.power) + ' Вт' : ''}</text>`;
      g += `<text x="${x + w - 6}" y="${y + 13}" font-size="9" text-anchor="end" letter-spacing="1" fill="#555">MAYTONI</text>`;
    } else if (o.type === 'luminaire') {
      const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) / 2 - 6;
      g += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff8e1" stroke="#333" stroke-width="1.5"/><path d="M${cx - r * .7} ${cy - r * .7}L${cx + r * .7} ${cy + r * .7}M${cx + r * .7} ${cy - r * .7}L${cx - r * .7} ${cy + r * .7}" stroke="#333" stroke-width="1.5"/>`;
    } else if (o.type === 'strip' || o.type === 'neon' || o.type === 'track') {
      const fill = o.type === 'track' ? '#222' : o.type === 'neon' ? '#ffe9b0' : 'url(#stripG)';
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.type === 'neon' ? h / 2 : 3}" fill="${fill}" stroke="#333"/>`;
      if (o.type === 'strip') for (let i = x + 12; i < x + w - 6; i += 16) g += `<rect x="${i}" y="${y + h / 2 - 4}" width="8" height="8" fill="#fff59d" stroke="#bfa400" stroke-width=".6"/>`;
      if (o.d.length) g += `<text x="${x + w / 2}" y="${y + h + 26}" font-size="11" text-anchor="middle">${esc(o.d.length)}</text>`;
    } else if (o.type === 'button') {
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#fff" stroke="#666"/><rect x="${x + 12}" y="${y + 12}" width="${w - 24}" height="${h - 24}" rx="4" fill="#f2f2f2" stroke="#999"/>`;
    } else if (o.type === 'breaker') {
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#333"/><path d="M${x + w / 2} ${y}V${y + h * .35}L${x + w * .8} ${y + h * .62}M${x + w / 2} ${y + h * .7}V${y + h}" stroke="#333" stroke-width="1.6" fill="none"/>`;
      g += `<text x="${x + w + 4}" y="${y + h / 2}" font-size="11">${esc(o.d.rating || 'QF')}</text>`;
    } else if (o.type === 'contactor') {
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#333"/><rect x="${x + 10}" y="${y + h * .35}" width="${w * .35}" height="${h * .3}" fill="none" stroke="#333"/>`;
      g += `<path d="M${x + w * .7} ${y + 6}V${y + h * .38}L${x + w * .86} ${y + h * .6}M${x + w * .7} ${y + h * .68}V${y + h - 6}" stroke="#333" stroke-width="1.4" fill="none"/><text x="${x + w / 2}" y="${y + h - 4}" font-size="10" text-anchor="middle">KM</text>`;
    } else if (o.type === 'router') {
      g += `<rect x="${x}" y="${y + 18}" width="${w}" height="${h - 18}" rx="6" fill="#eceff1" stroke="#455a64"/><path d="M${x + 20} ${y + 18}V${y}M${x + w - 20} ${y + 18}V${y}" stroke="#455a64" stroke-width="3"/>`;
      g += `<text x="${x + w / 2}" y="${y + h / 2 + 14}" font-size="12" text-anchor="middle">Роутер</text>`;
    } else if (o.type === 'tablet') {
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#263238"/><rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 16}" rx="3" fill="#90caf9"/><text x="${x + w / 2}" y="${y + h / 2 + 4}" font-size="11" text-anchor="middle">Maytoni Smart</text>`;
    } else if (o.type === 'sensor') {
      g += `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h / 2 - 2}" fill="#fff" stroke="#333"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h / 4}" fill="#e0e0e0" stroke="#777"/>`;
    } else if (o.type === 'mains') {
      g += `<text x="${x + w - 40}" y="${y - 6}" font-size="14" font-weight="bold" text-anchor="end">~230В</text>`;
      o.terms.forEach(t => { const p = termPos(o, t); g += `<path d="M${x} ${p.y}H${p.x - 4}" stroke="${COL[kindOf(t.label)] || '#333'}" stroke-width="2.5"/><text x="${x - 4}" y="${p.y + 4}" font-size="12" text-anchor="end">${esc(t.label)}</text>`; });
      g += `<path d="M${x + 4} ${y}V${y + h}" stroke="#333" stroke-width="2"/>`;
      return g;
    } else if (o.type === 'arrow') {
      const p = termPos(o, o.terms[0]);
      g += `<path d="M${x} ${y + h / 2}H${x + w - 14}" stroke="#333" stroke-width="2"/><path d="M${x + w - 16} ${y + h / 2 - 7}L${x + w} ${y + h / 2}L${x + w - 16} ${y + h / 2 + 7}Z" fill="#333"/>`;
      wrap(o.label, 26).slice(0, 3).forEach((l, i) => g += `<text x="${x + w + 6}" y="${y + h / 2 + 4 + i * 13}" font-size="11.5">${esc(l)}</text>`);
      return g;
    } else {   // box без артикула
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#fff" stroke="#333"/>`;
      wrap(o.label, Math.floor(w / 7)).slice(0, 4).forEach((l, i) => g += `<text x="${x + w / 2}" y="${y + 22 + i * 14}" font-size="11" text-anchor="middle">${esc(l)}</text>`);
    }
    // клеммы
    for (const t of o.terms) {
      const p = termPos(o, t), hz = t.side === 'left' || t.side === 'right';
      const cx = hz ? (t.side === 'left' ? o.x - TERM : o.x + o.w) : p.x - TERM / 2, cy = hz ? p.y - TERM / 2 : (t.side === 'top' ? o.y - TERM : o.y + o.h);
      if (!o.face) g += `<rect x="${cx}" y="${cy}" width="${TERM}" height="${TERM}" fill="#3c9a3c" stroke="#1b5e20"/><circle cx="${cx + TERM / 2}" cy="${cy + TERM / 2}" r="3" fill="#cfd8dc" stroke="#455a64" stroke-width=".7"/>`;
      else g += `<rect x="${cx + 2}" y="${cy + 2}" width="${TERM - 4}" height="${TERM - 4}" fill="#9e9e9e" stroke="#424242"/>`;
      {
        const lx = t.side === 'left' ? cx - 3 : t.side === 'right' ? cx + TERM + 3 : p.x, ly = t.side === 'top' ? cy - 3 : t.side === 'bottom' ? cy + TERM + 10 : p.y - 6;
        const anchor = t.side === 'left' ? 'end' : t.side === 'right' ? 'start' : 'middle';
        const same = o.terms.filter(z => z.side === t.side).length, span = (t.side === 'left' || t.side === 'right' ? o.h : o.w) / (same + 1), fs = Math.max(6.5, Math.min(9.5, span * 0.75));
        g += `<text x="${lx}" y="${ly}" font-size="${fs.toFixed(1)}" text-anchor="${anchor}" fill="${o.face ? '#666' : '#333'}">${esc(t.label)}</text>`;
      }
    }
    return g;
  }
  function headOf(o) {
    const big = ['arrow', 'mains'].includes(o.type) ? '' : [o.art, o.d.title || (['router', 'tablet', 'box'].includes(o.type) ? '' : o.label)].filter(Boolean).join('  ');
    return { text: big, y: o.y - (o.terms.some(t => t.side === 'top') ? 46 : 12), w: big.length * 8.2 };
  }
  function deviceHead(o) {
    const hd = headOf(o);
    let s = '';
    if (hd.text) s += `<text x="${o.x}" y="${hd.y}" font-size="14" font-weight="bold">${esc(hd.text)}</text>`;
    if (o.d.name) s += `<text x="${o.x}" y="${o.y + o.h + (o.terms.some(t => t.side === 'bottom') ? 42 : 18)}" font-size="11.5" font-style="italic">${esc(o.d.name)}</text>`;
    if (o.count > 1) s += `<g><rect x="${o.x + o.w - 30}" y="${o.y + o.h - 9}" width="56" height="18" rx="9" fill="#c62828"/><text x="${o.x + o.w - 2}" y="${o.y + o.h + 4}" font-size="11.5" font-weight="bold" fill="#fff" text-anchor="middle">× ${o.count}</text></g>`;
    if (o.d.range) s += `<text x="${o.x + o.w / 2}" y="${o.y + o.h + 58}" font-size="12" text-anchor="middle" fill="#c62828">${esc(o.d.range)}</text>`;
    return s;
  }

  /* ---------- раскладка ---------- */
  function layout(devs) {
    const anyPos = devs.some(o => o.d.x != null && o.d.y != null);
    const rows = {};
    devs.forEach((o, i) => { const r = o.d.row != null ? +o.d.row : anyPos ? 0 : Math.floor(i / 4); (rows[r] = rows[r] || []).push(o); });
    const padX = o => (o.terms.some(t => t.side === 'left') ? 60 : 20) + (o.type === 'mains' ? 40 : 0), padR = o => (o.terms.some(t => t.side === 'right') ? 60 : 20) + (o.type === 'arrow' ? 170 : 0);
    let y = 150; const widths = [];
    const keys = Object.keys(rows).map(Number).sort((a, b) => a - b);
    for (const r of keys) { const list = rows[r].sort((a, b) => (a.d.col ?? 0) - (b.d.col ?? 0)); widths.push(list.reduce((s, o) => s + padX(o) + o.w + padR(o) + 90, 0)); }
    const W = Math.max(1500, ...widths);
    keys.forEach((r, k) => {
      const list = rows[r]; let x = 60 + Math.max(0, (W - widths[k]) / 2);
      const top = Math.max(...list.map(o => o.terms.some(t => t.side === 'top') ? 70 : 40)), hmax = Math.max(...list.map(o => o.h));
      for (const o of list) {
        if (o.d.x != null && o.d.y != null) { o.x = +o.d.x; o.y = +o.d.y; continue; }
        x += padX(o); o.x = x; o.y = y + top + (hmax - o.h) / 2; x += o.w + padR(o) + 90;
      }
      y += top + hmax + 150;
    });
    return { W: W + 120, H: y };
  }

  /* ---------- провода ---------- */
  function route(a, b, k) {
    const off = (k % 7) * 7;
    const A = { x: a.x + a.dir[0] * (STUB + off), y: a.y + a.dir[1] * (STUB + off) }, B = { x: b.x + b.dir[0] * (STUB + off), y: b.y + b.dir[1] * (STUB + off) };
    const pts = [a, A];
    const va = a.dir[0] === 0, vb = b.dir[0] === 0;
    if (va && vb) { const ym = (A.y + B.y) / 2 + off; pts.push({ x: A.x, y: ym }, { x: B.x, y: ym }); }
    else if (!va && !vb) { const xm = (A.x + B.x) / 2 + off; pts.push({ x: xm, y: A.y }, { x: xm, y: B.y }); }
    else if (va) pts.push({ x: A.x, y: B.y }); else pts.push({ x: B.x, y: A.y });
    pts.push(B, b);
    return pts;
  }
  /* Трассировка по сетке (A*): провода огибают устройства, не идут друг по другу, минимум поворотов. */
  function makeRouter(devs, W, H) {
    const C = 8, gw = Math.ceil(W / C) + 4, gh = Math.ceil(H / C) + 4, N = gw * gh;
    const block = new Uint8Array(N), used = new Uint8Array(N), ucol = new Array(N);
    const cell = (x, y) => [Math.max(0, Math.min(gw - 1, Math.round(x / C))), Math.max(0, Math.min(gh - 1, Math.round(y / C)))];
    for (const o of devs) {
      const pad = TERM + 4, [x0, y0] = cell(o.x - pad, o.y - pad), [x1, y1] = cell(o.x + o.w + pad, o.y + o.h + pad);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) block[j * gw + i] = 1;
      const hd = headOf(o); if (hd.text) { const [a0, b0] = cell(o.x - 4, hd.y - 16), [a1, b1] = cell(o.x + hd.w, hd.y + 4); for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) block[j * gw + i] = 1; }
    }
    const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
    return function (a, b, col) {
      const A = { x: a.x + a.dir[0] * STUB, y: a.y + a.dir[1] * STUB }, B = { x: b.x + b.dir[0] * STUB, y: b.y + b.dir[1] * STUB };
      const [sx, sy] = cell(A.x, A.y), [tx, ty] = cell(B.x, B.y), S = sy * gw + sx, T = ty * gw + tx;
      const d0 = a.dir[0] === 1 ? 0 : a.dir[1] === 1 ? 1 : a.dir[0] === -1 ? 2 : 3;
      const G = new Float32Array(N * 4).fill(1e9), from = new Int32Array(N * 4).fill(-1);
      const heap = [], push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      const h = c => Math.abs(c % gw - tx) + Math.abs(((c / gw) | 0) - ty);
      G[S * 4 + d0] = 0; push(S * 4 + d0, h(S));
      let end = -1, it = 0;
      while (heap.length && it++ < 400000) {
        const [f, k] = pop(), c = k >> 2, d = k & 3, g = G[k]; if (f - h(c) > g + 1e-3) continue;
        if (c === T) { end = k; break; }
        const cx = c % gw, cy = (c / gw) | 0;
        for (let nd = 0; nd < 4; nd++) {
          if (nd === ((d + 2) & 3)) continue;
          const nx = cx + DX[nd], ny = cy + DY[nd]; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const nc = ny * gw + nx; if (block[nc] && nc !== T) continue;
          const cost = 1 + (nd !== d ? 6 : 0) + (used[nc] ? (ucol[nc] === col ? 0.2 : 4 * used[nc]) : 0);
          const nk = nc * 4 + nd, ng = g + cost; if (ng < G[nk]) { G[nk] = ng; from[nk] = k; push(nk, ng + h(nc)); }
        }
      }
      if (end < 0) return null;
      const cells = []; for (let k = end; k >= 0; k = from[k]) cells.push(k >> 2); cells.reverse();
      cells.forEach(c => { used[c] = Math.min(250, used[c] + 1); ucol[c] = col; });
      const P = cells.map(c => ({ x: (c % gw) * C, y: ((c / gw) | 0) * C }));
      const pts = [a, { x: A.x, y: A.y }];
      // от отвода к сетке — без косых: сначала по направлению отвода, потом поперёк
      const first = P[0]; if (a.dir[0] === 0) pts.push({ x: A.x, y: first.y }); else pts.push({ x: first.x, y: A.y });
      pts.push(...P);
      const lastP = P[P.length - 1]; if (b.dir[0] === 0) pts.push({ x: B.x, y: lastP.y }); else pts.push({ x: lastP.x, y: B.y });
      pts.push({ x: B.x, y: B.y }, b);
      // убрать лишние точки на прямой
      const out = [pts[0]];
      for (let i = 1; i < pts.length - 1; i++) { const p = out[out.length - 1], q = pts[i], r = pts[i + 1];
        if ((Math.abs(p.x - q.x) < .01 && Math.abs(q.x - r.x) < .01) || (Math.abs(p.y - q.y) < .01 && Math.abs(q.y - r.y) < .01)) continue; if (Math.abs(p.x - q.x) < .01 && Math.abs(p.y - q.y) < .01) continue; out.push(q); }
      out.push(pts[pts.length - 1]);
      return out;
    };
  }
  const pathD = pts => 'M' + pts.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');

  /* ---------- лист ---------- */
  function sheetSVG(sh, n, total, spec, opts, errors) {
    const devs = (sh.devices || []).map((d, i) => makeDevice(Object.assign({ id: d.id || 'D' + (i + 1) }, d), opts, errors));
    const byId = {}; devs.forEach(o => byId[o.id] = o);
    const box = layout(devs), router = makeRouter(devs, Math.max(box.W, 1500) + 200, box.H + 200);
    let wires = '', labels = '';
    const daIdx = {};
    (sh.wires || []).forEach((w, k) => {
      const [fa, ft] = String(w.from || '').split('.'), [ta, tt] = String(w.to || '').split('.');
      const A = byId[fa], B = byId[ta];
      if (!A || !B) { errors.push(`лист ${n}: провод ${w.from} → ${w.to}: нет устройства ${!A ? fa : ta}`); return; }
      const t1 = findTerm(A, ft), t2 = findTerm(B, tt);
      if (!t1 || !t2) { errors.push(`лист ${n}: провод ${w.from} → ${w.to}: нет клеммы ${!t1 ? ft + ' у ' + fa + ' (есть: ' + A.terms.map(t => t.id).join(', ') + ')' : tt + ' у ' + ta + ' (есть: ' + B.terms.map(t => t.id).join(', ') + ')'}`); return; }
      let kind = w.kind || kindOf(t1.label);
      if (kind === 'other') kind = kindOf(t2.label);
      if (/^da/.test(kind) && !w.kind) { const ix = A.terms.filter(t => /^DA/i.test(t.label) || /^DA/i.test(t.id)).indexOf(t1); kind = ix >= 0 ? (ix % 2 ? 'da2' : 'da1') : kind; }
      const col = w.color || COL[kind] || COL.other, pa = termPos(A, t1), pb = termPos(B, t2);
      const pts = router(pa, pb, col) || route(pa, pb, k);
      const dash = kind === 'PE' ? ' stroke-dasharray="10 5"' : w.dashed ? ' stroke-dasharray="7 5"' : '';
      wires += `<path d="${pathD(pts)}" fill="none" stroke="${col}" stroke-width="${kind === 'eth' ? 3.5 : 2.2}" stroke-linejoin="round"${dash}/>`;
      if (kind === 'PE') wires += `<path d="${pathD(pts)}" fill="none" stroke="#f9d71c" stroke-width="1.2" stroke-dasharray="10 5" stroke-dashoffset="10"/>`;
      [pts[0], pts[pts.length - 1]].forEach(p => wires += `<circle cx="${p.x}" cy="${p.y}" r="2.6" fill="${col}"/>`);
      if (w.label) { let m = 1, best = -1; for (let j = 1; j < pts.length; j++) { const L = Math.abs(pts[j].x - pts[j - 1].x) + Math.abs(pts[j].y - pts[j - 1].y); if (L > best) { best = L; m = j; } } const p = pts[m - 1], q = pts[m]; labels += `<text x="${(p.x + q.x) / 2 + 4}" y="${(p.y + q.y) / 2 - 5}" font-size="11" fill="#333" font-style="italic">${esc(w.label)}</text>`; }
    });
    let frames = '';
    (sh.frames || []).forEach(f => {
      const list = (f.devices || []).map(id => byId[id]).filter(Boolean); if (!list.length) return;
      const x0 = Math.min(...list.map(o => o.x)) - 60, y0 = Math.min(...list.map(o => o.y)) - 70, x1 = Math.max(...list.map(o => o.x + o.w)) + 60, y1 = Math.max(...list.map(o => o.y + o.h)) + 60;
      frames += `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="${f.color || '#7b1fa2'}" stroke-width="1.6" stroke-dasharray="12 6" rx="6"/><text x="${x0 + 8}" y="${y0 + 18}" font-size="13" font-weight="bold" fill="${f.color || '#7b1fa2'}">${esc(f.title || '')}</text>`;
    });
    let devG = devs.map(o => drawDevice(o) + deviceHead(o)).join('');
    // примечания, итоги, легенда, штамп
    const W = Math.max(box.W, 1500), stampH = 150, notesH = ((sh.notes || []).length + (sh.warnings || []).length) * 18 + ((sh.summary || []).length ? (sh.summary.length * 17 + 24) : 0);
    let H = Math.max(box.H + Math.max(stampH, notesH) + 60, Math.round(W / 1.414));
    const by = H - stampH - 30;
    let foot = '';
    let ny = box.H + 10;
    if (ny > by - notesH) { H += notesH; }
    (sh.warnings || []).forEach(t => { foot += `<text x="60" y="${ny}" font-size="13" font-style="italic" fill="#c62828">${esc(t)}</text>`; ny += 18; });
    (sh.notes || []).forEach(t => { foot += `<text x="60" y="${ny}" font-size="12.5" fill="#333">${esc(t)}</text>`; ny += 18; });
    if ((sh.summary || []).length) { const h = sh.summary.length * 17 + 16, w = Math.max(...sh.summary.map(s => String(s).length)) * 7.2 + 30;
      foot += `<rect x="60" y="${ny}" width="${w}" height="${h}" fill="#fff59d" stroke="#f9a825"/>` + sh.summary.map((s, i) => `<text x="74" y="${ny + 20 + i * 17}" font-size="12.5" font-weight="bold">${esc(s)}</text>`).join(''); ny += h + 10; }
    // легенда цветов
    const used = [...new Set((wires.match(/stroke="(#[0-9a-f]{3,6})"/g) || []).map(s => s.slice(8, -1)))];
    const legend = Object.entries(COL).filter(([k, c]) => used.includes(c) && KIND_RU[k]).filter((v, i, a) => a.findIndex(z => z[1] === v[1]) === i);
    let leg = legend.map(([k, c], i) => `<path d="M${60 + i * 105} 112H${90 + i * 105}" stroke="${c}" stroke-width="3"/><text x="${95 + i * 105}" y="116" font-size="11">${esc(KIND_RU[k])}</text>`).join('');
    const st = Object.assign({}, spec.stamp || {}), sx = W - 560, sy = H - stampH - 20;
    const fld = [['Объект:', st.object || spec.title || ''], [`Часть ${n}.`, sh.title || ''], ['Город:', st.city || ''], ['Клиент:', st.client || ''], ['Подготовил:', st.author || ''], ['Должность:', st.position || ''], ['Контакты:', st.contacts || '']];
    let stamp = `<rect x="${sx}" y="${sy}" width="540" height="${stampH}" fill="#eeeeee" stroke="#9e9e9e"/>` + fld.map(([k, v], i) => `<text x="${sx + 12}" y="${sy + 22 + i * 19}" font-size="12.5" font-weight="bold" fill="#8b1a1a">${esc(k)}</text><text x="${sx + 105}" y="${sy + 22 + i * 19}" font-size="12.5" font-style="italic">${esc(v)}</text>`).join('')
      + `<text x="${sx + 528}" y="${sy + stampH - 8}" font-size="10" text-anchor="end" fill="#777">Лист ${n} из ${total}</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">
<defs><linearGradient id="stripG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fffde7"/><stop offset="1" stop-color="#ffe082"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="#fff"/>
<text x="60" y="62" font-size="24" font-weight="bold">${esc(sh.title || spec.title || 'Схема подключения')}</text>
${sh.subtitle ? `<text x="60" y="88" font-size="14" fill="#555">${esc(sh.subtitle)}</text>` : ''}${leg}
${frames}<g>${wires}</g>${devG}${labels}${foot}${stamp}</svg>`;
    return { title: sh.title || '', svg, devices: devs.map(o => ({ id: o.id, article: o.art || undefined, look: o.face ? 'лицевая панель из библиотеки' : o.type, terminals: o.terms.map(t => t.id) })) };
  }

  function render(spec, opts = {}) {
    const errors = [], sheets = (spec.sheets || []).map((sh, i, a) => sheetSVG(sh, i + 1, a.length, spec, Object.assign({ allow_arlight: !!spec.allow_arlight }, opts), errors));
    return { sheets, errors };
  }

  /* ---------- PDF / PNG ---------- */
  const dataUrlCache = {};
  async function inlineImages(svg) {
    const hrefs = [...new Set((svg.match(/href="(vendor\/devices\/[^"]+)"/g) || []).map(s => s.slice(6, -1)))];
    for (const h of hrefs) if (!dataUrlCache[h]) {
      const b = await (await fetch(h)).blob();
      dataUrlCache[h] = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
    }
    return svg.replace(/href="(vendor\/devices\/[^"]+)"/g, (m, h) => `href="${dataUrlCache[h]}"`);
  }
  async function toCanvas(svg, scale = 2) {
    const full = await inlineImages(svg), m = full.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), W = +m[1], H = +m[2];
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(full);
    await img.decode();
    const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  async function pdf(spec, name) {
    if (!window.jspdf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    const r = render(spec), doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    for (let i = 0; i < r.sheets.length; i++) {
      const c = await toCanvas(r.sheets[i].svg, 2), k = Math.min(297 / c.width, 210 / c.height), w = c.width * k, h = c.height * k;
      if (i) doc.addPage('a4', 'landscape');
      doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', (297 - w) / 2, (210 - h) / 2, w, h);
    }
    const fn = (name || spec.title || 'Схема подключения').replace(/[\\/:*?"<>|]/g, '_') + '.pdf', blob = doc.output('blob');
    if (window.MTUI && MTUI.saveFile && await MTUI.saveFile(fn, blob)) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function png(svg, name) {
    const c = await toCanvas(svg, 2), blob = await new Promise(ok => c.toBlob(ok, 'image/png')), fn = (name || 'Схема').replace(/[\\/:*?"<>|]/g, '_') + '.png';
    if (window.MTUI && MTUI.saveFile && await MTUI.saveFile(fn, blob)) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function library(opts = {}) {
    const out = Object.entries(DEV).map(([a, d]) => ({ article: a, title: d.title, look: 'лицевая панель', terminals: d.terms.map(t => t.id + (t.label && t.label !== t.id ? `(${t.label})` : '') + '@' + t.side) }))
      .concat(Object.entries(DT).map(([a, d]) => ({ article: a, title: d.title, look: d.panel ? 'панель' : 'чёрный модуль MAYTONI', terminals: termsFrom(d.terms).map(t => t.id + '@' + t.side) })));
    if (opts.allow_arlight && ARL) out.push({ arlight: Object.keys(ARL).length + ' лицевых панелей Arlight (артикул → картинка); клеммы задавай в terms' });
    return out;
  }
  window.MT_SCHEME = { render, pdf, png, library, kindOf, COL };
})();
