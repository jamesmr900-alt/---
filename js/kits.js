/* Maytoni — калькуляторы комплектов и мастер подбора (без нейросети).
   Лента (лента + профиль + аксессуары + блок питания + управление), трековая система, DALI,
   проверка КП по правилам, сравнение двух КП, подбор «с нуля» по помещениям, разбор экспликации. */
(function (root) {
  'use strict';
  const MT = root.MT || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е');
  const all = () => MT.catalog.filter(MT.inPrice);
  const nameOf = x => x.n || x.a;
  const okStatus = x => x.st !== 'нет в прайсе 2026';
  const colorOk = (x, col) => !col || norm(x.col || x.n).includes(norm(col).slice(0, 4)) || (norm(col).startsWith('сереб') && /серебр|алюмин/.test(norm(x.col)));
  /** Выбор по уровню цены: бюджет — самый доступный, средний — середина, премиум — верхняя треть.
      Для «среднего» и «премиума» предпочитаются позиции не из распродажи. */
  function pickTier(list, tier, price = x => x.p) {
    if (!list.length) return null;
    let L = list.slice().sort((a, b) => price(a) - price(b));
    if (tier !== 'бюджет') { const main = L.filter(x => x.st !== 'Акция'); if (main.length) L = main; }
    const i = tier === 'премиум' ? Math.floor((L.length - 1) * 0.8) : tier === 'средний' ? Math.floor((L.length - 1) / 2) : 0;
    return L[i];
  }
  const packOf = x => +((nameOf(x).match(/(\d+)\s*шт/i) || [])[1] || 1);
  const row = (x, qty, note, group) => ({ a: x.a, qty: Math.max(1, Math.round(qty)), n: nameOf(x), p: x.p, note: note || '', group: group || '' });

  /* ================= Лента ================= */
  const MAX_RUN = { 12: 5, 24: 10, 48: 20, 220: 50, 230: 50 };   // м на одну точку питания
  const PROFILE_SE = {
    'накладной': /^накладной профиль/i, 'угловой': /^накладной профиль/i, 'встраиваемый': /^встраиваемый с/i, 'в пол': /^встраиваемый в пол/i,
    'подвесной': /подвесной профиль/i, 'натяжной': /натяжного потолка/i, 'плинтус': /плинтус/i };
  function stripMode(x) { const f = MT.features(x); return f.mode || 'mono'; }
  function stripCandidates(o) {
    return all().filter(x => /^светодиодная лента/i.test(nameOf(x))).filter(x => {
      const f = MT.features(x);
      if (!f.volt || f.volt.lo !== (o.volt >= 200 ? 230 : o.volt)) return false;
      const ip = f.ip || 20; if (o.ip >= 44 ? ip < 44 : ip > 33) return false;
      const m = f.mode || 'mono'; if (m !== (o.mode || 'mono')) return false;
      if ((o.mode || 'mono') === 'mono' && o.cct && f.cct !== +o.cct) return false;
      return x.w > 0 && x.l > 0;
    });
  }
  /* ---------- Лента в профиле: ширина и «точки» ----------
     Ширина ленты ≤ ширины монтажной площадки профиля (mw из прайса Ledstrip, «Максимальная ширина светодиодной ленты»).
     Расстояние «светодиод → рассеиватель» ≥ шага светодиодов (1000 / светодиодов на метр), иначе видны точки.
     Глубина «площадка → паз рассеивателя»: PROFILE_DEPTH (если известна) или оценка по высоте профиля (h − 1,5 мм). */
  const PROFILE_DEPTH = {};   // артикул профиля → мм от монтажной площадки до паза рассеивателя (уточнённые данные)
  function stripPitch(x) {
    if (!x) return null;
    const cob = /COB|CSP/i.test((x.ledt || '') + ' ' + nameOf(x));
    if (x.led) return { led: x.led, pitch: +(1000 / x.led).toFixed(1), cob, est: false };
    if (cob) return { led: 480, pitch: 2.1, cob, est: true };
    const t = String(x.ledt || (nameOf(x).match(/\b(2835|5050|2216|2022|3838|5730)\b/) || [])[1] || ''), w = x.w || 0;
    const per = { '5050': 0.24, '2835': 0.08, '2216': 0.05, '2022': 0.05, '3838': 0.2 }[t] || 0.08;
    const grid = t === '5050' ? [30, 60, 72, 96] : [60, 120, 180, 240, 300];
    const led = grid.reduce((b, v) => Math.abs(v - w / per) < Math.abs(b - w / per) ? v : b, grid[0]);
    return { led, pitch: +(1000 / led).toFixed(1), cob, est: true };
  }
  function profileFit(prof, strip) {
    if (!prof || !strip) return null;
    const sw = strip.wd || 8, sh = strip.h || 2, mw = prof.mw || (prof.wd ? Math.max(0, prof.wd - 3) : 0);
    const depth = PROFILE_DEPTH[prof.a] || (prof.h ? Math.max(0, prof.h - 1.5) : 0), dist = +(depth - sh).toFixed(1);
    const pt = stripPitch(strip), fits = !mw || sw <= mw + 0.05;
    return { strip_width: sw, platform_width: mw || null, platform_est: !prof.mw, fits, depth: +depth.toFixed(1), depth_est: !PROFILE_DEPTH[prof.a],
      led_to_diffuser: dist, led_pitch: pt.pitch, leds_per_m: pt.led, pitch_est: pt.est, cob: pt.cob, dots: !pt.cob && dist < pt.pitch,
      text: `${prof.a}: лента ${sw} мм ${fits ? '≤' : '>'} площадки ${mw || '?'} мм${prof.mw ? '' : ' (оценка)'}; от светодиода до рассеивателя ≈${dist} мм, шаг светодиодов ${pt.pitch} мм${pt.est ? ' (оценка)' : ''}` +
        (pt.cob ? ' — COB, точек не видно' : dist < pt.pitch ? ' — будут заметны точки светодиодов (зернистость)' : ' — линия будет ровной') };
  }
  function packPieces(pieces, reel) {   // раскрой отрезков по катушкам (first-fit decreasing)
    const bins = [];
    for (const p of pieces.slice().sort((a, b) => b - a)) { const b = bins.find(v => v + p <= reel + 1e-6); if (b !== undefined) bins[bins.indexOf(b)] += p; else bins.push(p); }
    return bins;
  }
  function profileKey(x) {
    const n = nameOf(x); const keys = [];
    const code = n.match(/ALM(-?)(\d{3,4}[A-Z]?)/i); if (code) keys.push('alm' + code[1] + code[2].toLowerCase());
    const sz = n.match(/(\d{1,2})\s*[x×х]\s*(\d{1,2})(?!\d)/i); if (sz) keys.push((+sz[1]) + 'x' + (+sz[2]));
    return keys;
  }
  function accessoryFor(prof, re, col) {
    const keys = profileKey(prof); if (!keys.length) return null;
    const tests = keys.map(k => k.startsWith('alm') ? new RegExp(k + '(?![0-9])', 'i') : new RegExp('(?:^|[^0-9])0*' + k.replace('x', '\\s*x\\s*0*') + '(?![0-9])', 'i'));
    const pool = all().filter(x => x.g === 'Ledstrip' && re.test(nameOf(x)) && /для профил/i.test(nameOf(x)));
    const nm = x => nameOf(x).replace(/[×х]/g, 'x');
    const order = keys.map((k, i) => [k.startsWith('alm') ? 1 : 0, tests[i]]).sort((a, b) => a[0] - b[0]);   // сначала по размеру, потом по коду
    for (const [, t] of order) { const c = pool.filter(x => t.test(nm(x))); if (c.length) return c.find(x => colorOk(x, col)) || c[0]; }
    return null;
  }
  const RC = { power: (x, volt) => { const m = nameOf(x).match(/(\d+)\s*Вт\s*\/\s*(\d+)\s*Вт(?:\s*\/\s*(\d+)\s*Вт)?/i);
    if (m) return volt <= 12 ? +m[1] : volt <= 24 ? +m[2] : +(m[3] || m[2]); return x.w || 0; } };
  /** Подсветка лентой.
      o: {segments:[{name,len}], volt, mode:'mono'|'MIX'|'RGB'|'RGBW', cct, wpm, ip, tier, profile, profileColor, control:'none'|'RF'|'Wi-Fi'|'Zigbee'|'DALI'|'TRIAC', room} */
  function lentaCalc(o) {
    const tier = o.tier || 'средний', warn = [], rows = [], room = o.room || '';
    const segs = (o.segments || []).filter(s => +s.len > 0).map(s => ({ name: s.name || '', len: +s.len }));
    if (!segs.length) return { error: 'Укажите длины участков подсветки' };
    let cand = stripCandidates(o);
    if (!cand.length) return { error: `Нет ленты: ${o.volt} В, ${o.mode || 'одноцветная'}${(o.mode || 'mono') === 'mono' ? ' ' + o.cct + 'K' : ''}, IP${o.ip}. Измените параметры.` };
    if (o.wpm) { const best = Math.min(...cand.map(x => Math.abs(x.w - o.wpm))); cand = cand.filter(x => Math.abs(x.w - o.wpm) <= best + 0.5); }
    const strip = pickTier(cand, tier, x => x.p / (x.l / 1000));
    const reel = strip.l / 1000, runV = MAX_RUN[o.volt] || 10;
    const pieces = []; segs.forEach(s => { let r = s.len; while (r > 1e-6) { const p = Math.min(r, reel); pieces.push(p); r -= p; } });
    const feeds = segs.reduce((t, s) => t + Math.ceil(s.len / runV - 1e-9), 0);
    const bins = packPieces(pieces, reel), total = segs.reduce((t, s) => t + s.len, 0), P = total * strip.w;
    rows.push(row(strip, bins.length, `${total.toFixed(1)} м, катушка ${reel} м; раскрой: ${bins.map(b => b.toFixed(1)).join(' + ')} м`, 'Лента'));
    if (feeds > segs.length) warn.push(`Участки длиннее ${runV} м при ${o.volt} В: нужно ${feeds} точек подключения питания (провод от блока питания к каждой части, чтобы не было падения яркости).`);
    // блок питания и управление
    const need = P * 1.25, volt = o.volt >= 200 ? 230 : +o.volt, ctrl = o.control || 'none', mode = o.mode || 'mono';
    const psuAll = all().filter(x => MT.kind(x) === 'блок питания' && !/аварийн|шины dali/i.test(nameOf(x))).filter(x => { const f = MT.features(x); return f.volt && f.volt.lo === volt && f.volt.hi === volt && x.w > 0; });
    const psuIP = x => { const ip = MT.features(x).ip || 20; return o.ip >= 44 ? true : ip <= 67; };
    let psuRows = [], psuW = 0, dalipsu = false;
    if (volt !== 230) {
      let base = psuAll.filter(psuIP);
      if (ctrl === 'DALI' && (mode === 'mono' || mode === 'MIX')) {
        const dt = mode === 'mono' ? /dt6/i : /dt8/i, d = base.filter(x => /dali/i.test(nameOf(x)) && dt.test(nameOf(x)));
        if (d.length) { base = d; dalipsu = true; }
      }
      if (!dalipsu) base = base.filter(x => !/dali/i.test(nameOf(x)));
      if (!base.length) warn.push(`Нет блока питания ${volt} В в прайсе.`);
      else {
        const maxW = Math.max(...base.map(x => x.w)), n = Math.max(1, Math.ceil(need / maxW)), per = need / n;
        const fit = base.filter(x => x.w >= per), psu = pickTier(fit.filter(x => x.w <= Math.min(...fit.map(v => v.w)) * 1.5), tier === 'премиум' ? 'средний' : tier) || pickTier(fit, 'бюджет');
        psuRows.push(row(psu, n, `нагрузка ${Math.round(P)} Вт ×1,25 = ${Math.round(need)} Вт${n > 1 ? `, ${n} блока по ${Math.round(per)} Вт` : ''}`, 'Питание'));
        psuW = psu.w * n;
      }
    }
    rows.push(...psuRows);
    if (ctrl !== 'none' && !dalipsu) {
      const ch = { mono: 1, MIX: 2, RGB: 3, RGBW: 4 }[mode];
      const PR = { RF: null, 'Wi-Fi': 'Wi-Fi', Zigbee: 'Zigbee', DALI: 'DALI', TRIAC: 'TRIAC' }[ctrl];
      const cands = all().filter(x => ['контроллер', 'диммер'].includes(MT.kind(x)) && x.g === 'Control').filter(x => {
        const f = MT.features(x), n = nameOf(x);
        if (PR ? !f.proto.has(PR) : (f.proto.has('DALI') || f.proto.has('Zigbee') || f.proto.has('Wi-Fi') || f.proto.has('TRIAC') || /мастер|union|bluetooth|spi/i.test(n))) return false;
        const fm = f.mode || (/монохром|dim/i.test(n) ? 'mono' : MT.kind(x) === 'диммер' ? 'mono' : null);
        if (mode === 'mono' ? fm && fm !== 'mono' && !/dim/i.test(n) : !(fm === mode || (mode === 'MIX' && /cct|mix/i.test(n)) || (mode === 'RGBW' && /rgbw|\+w/i.test(n)) || (mode === 'RGB' && /rgb/i.test(n) && !/\+w|rgbw/i.test(n)))) return false;
        if (f.volt && volt !== 230 && (f.volt.lo > volt || f.volt.hi < volt)) return false;
        return /DIN|мастер/i.test(n) ? false : true;
      });
      if (!cands.length) warn.push(`Нет контроллера ${ctrl} для режима ${mode} — подберите вручную.`);
      else {
        const withP = cands.map(x => ({ x, w: RC.power(x, volt) })).filter(v => v.w > 0);
        const fit = withP.filter(v => v.w >= P); const pool = (fit.length ? fit : withP.length ? withP : cands.map(x => ({ x, w: 0 })));
        const c = pickTier(pool.map(v => v.x), tier === 'премиум' ? 'средний' : 'бюджет');
        const cw = RC.power(c, volt) || P, n = Math.max(1, Math.ceil(P / cw));
        rows.push(row(c, n, `${ctrl === 'RF' ? 'радиопульт' : ctrl}, ${ch} кан., до ${Math.round(cw)} Вт при ${volt} В`, 'Управление'));
        if (ctrl === 'RF') {
          const mw = mode === 'mono' ? /монохром/i : mode === 'MIX' ? /mix/i : mode === 'RGB' ? /rgb(?!-mix)/i : /rgbw/i;
          const pult = all().filter(x => MT.kind(x) === 'пульт' && mw.test(nameOf(x)) && /светодиодной ленты/i.test(nameOf(x)));
          const pp = pickTier(pult, 'бюджет'); if (pp) rows.push(row(pp, 1, 'пульт к контроллеру', 'Управление')); else warn.push('Пульт к контроллеру подберите вручную.');
        }
        if (ctrl === 'Zigbee') { const hub = all().find(x => /ХАБ|хаб/.test(nameOf(x))); if (hub) rows.push(row(hub, 1, 'центр управления (если ещё нет)', 'Управление')); }
      }
    }
    if (dalipsu) warn.push('Блок питания с DALI: нужен мастер-контроллер и питание шины DALI (вкладка DALI).');
    // профиль
    let prof = null;
    if (o.profile && o.profile !== 'none') {
      const re = PROFILE_SE[o.profile];
      let pc = all().filter(x => x.g === 'Ledstrip' && MT.kind(x) === 'профиль' && re.test(x.se || '') && x.l >= 1000 && /профиль/i.test(nameOf(x)));
      if (o.profile === 'угловой') pc = pc.filter(x => /углов/i.test(nameOf(x))); else if (o.profile === 'накладной') pc = pc.filter(x => !/углов/i.test(nameOf(x)));
      { const std = pc.filter(x => !/изгиб|радиус|гибк|неон/i.test(nameOf(x))); if (std.length) pc = std; }
      const byCol = pc.filter(x => colorOk(x, o.profileColor)); if (byCol.length) pc = byCol; else if (o.profileColor) warn.push(`Профиля цвета «${o.profileColor}» нет — взят другой цвет.`);
      if (strip.wd) { const w = pc.filter(x => profileFit(x, strip).fits); if (w.length) pc = w; else warn.push(`Профиля этого типа под ленту шириной ${strip.wd} мм нет — проверьте ширину монтажной площадки.`); }
      { const smooth = pc.filter(x => !profileFit(x, strip).dots); if (smooth.length) pc = smooth; }   // без «точек», если есть такой профиль
      prof = pickTier(pc, tier);
      if (!prof) warn.push('Профиль такого типа не найден.');
      if (prof) { const f = profileFit(prof, strip); if (!f.fits) warn.push(`Лента ${f.strip_width} мм шире монтажной площадки профиля ${prof.a} (${f.platform_width} мм).`);
        if (f.dots) warn.push(`Зернистость: ${f.text}. Решение — профиль глубже, лента COB или с большей плотностью светодиодов, опаловый рассеиватель.`); }
      if (prof) {
        const pl = prof.l / 1000, n = segs.reduce((t, s) => t + Math.ceil(s.len / pl), 0);
        rows.push(row(prof, n, `по ${pl} м, ${segs.length} уч.`, 'Профиль'));
        const ec = accessoryFor(prof, /заглуш/i, o.profileColor); const needEC = segs.length * 2;
        if (ec) rows.push(row(ec, Math.ceil(needEC / packOf(ec)), `${needEC} заглушек`, 'Профиль')); else warn.push('Заглушки к профилю: проверьте комплектацию (в прайсе не найдены по коду профиля).');
        const mt = accessoryFor(prof, /креплен/i, o.profileColor); const needMT = segs.reduce((t, s) => t + Math.ceil(s.len / 0.6) + 1, 0);
        if (mt) rows.push(row(mt, Math.ceil(needMT / packOf(mt)), `${needMT} креплений (шаг ~0,6 м)`, 'Профиль'));
        const df = accessoryFor(prof, /рассеив/i, 'бел') ; const totalProf = n * pl;
        if (df) rows.push(row(df, Math.ceil(totalProf / (df.l / 1000 || 2)), `рассеиватель на ${totalProf.toFixed(1)} м`, 'Профиль'));
        else warn.push('Рассеиватель: проверьте, входит ли он в комплект профиля.');
      }
    }
    if (o.ip >= 44 && (MT.features(rows.find(r => r.group === 'Питание') ? MT.get(rows.find(r => r.group === 'Питание').a) : {}).ip || 20) < 44) warn.push('Блок питания IP20 — ставьте его вне влажной зоны.');
    return { rows: rows.map(r => Object.assign(r, { room })), warn, info: { strip: strip.a, wpm: strip.w, total, P: Math.round(P), psuW, load: psuW ? Math.round(P / psuW * 100) : null, reels: bins.length, pieces } };
  }

  /* ================= Трековая система ================= */
  function trackSystems() {
    const s = {}; all().filter(x => MT.kind(x) === 'шинопровод' && x.c).forEach(x => { s[x.c] = (s[x.c] || 0) + 1; });
    return Object.keys(s).sort();
  }
  /** Напряжение трековой системы: 48 В — Exility, Exility X (Mini); 24 В — Levity, Flarity, Arity; остальные — по светильникам и блокам системы; 0 — сеть 230 В. */
  const SYSV = [['EXILITY X', 48], ['EXILITY MINI', 48], ['EXILITY IP', 48], ['EXILITY', 48], ['LEVITY', 24], ['FLARITY', 24], ['ARITY', 24]];
  // Exility (23 мм): встраиваемые блоки — только универсальные TRA034DR-…-DD (с управлением и без); TRX034DR4 сняты с производства
  const BUILTIN_ONLY = [[/23мм EXILITY$/i, ['TRA034DR-100W-DD-W', 'TRA034DR-200W-DD-W', 'TRA034DR-300W-DD-W', 'TRA034DR-100W-DD-B', 'TRA034DR-200W-DD-B', 'TRA034DR-300W-DD-B']]];
  const RETIRED = /^TRX034DR4/i;
  function sysVolt(sys, parts) {
    const k = SYSV.find(([n]) => new RegExp('\\b' + n + '$', 'i').test(sys)); if (k) return k[1];
    if (/UNITY|TRINITY|AXITY/i.test(sys)) return 0;
    const cnt = {}; (parts || systemParts(sys)).forEach(x => { const m = nameOf(x).match(/\b(24|48)\s*В(?!т)/); if (m) cnt[m[1]] = (cnt[m[1]] || 0) + 1; });
    all().filter(x => MT.kind(x) === 'блок питания' && String(x.comp || '').split(/;\s*/).includes(sys)).forEach(x => { const m = nameOf(x).match(/\b(24|48)\s*В(?!т)/); if (m) cnt[m[1]] = (cnt[m[1]] || 0) + 3; });
    const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; return best ? +best[0] : 0;
  }
  function systemParts(sys) { return all().filter(x => x.c === sys); }
  /** o: {system, mount:'накладной'|'подвесной'|'встраиваемый'|'натяжной', color, runs:[м], L, T, X, fixtures:[{a,qty}], auto:{count, cct, w}, tier, room} */
  function trackCalc(o) {
    const tier = o.tier || 'средний', warn = [], rows = [], parts = systemParts(o.system), room = o.room || '';
    if (!parts.length) return { error: 'Выберите трековую систему' };
    const inb = /встраив/i, wantIn = o.mount === 'встраиваемый';   // в натяжной потолок — обычный шинопровод в профиле для натяжного потолка
    const hang = /подвесн|кругл/i, wantHang = o.mount === 'подвесной';
    const hangOnly = n => hang.test(n) && !/накладн/i.test(n);   // «накладной/подвесной» годится и для накладного монтажа
    const mountOk = x => { const n = nameOf(x); if (wantIn) return (inb.test(n) || !/накладн/i.test(n)) && !hang.test(n); if (wantHang) return !inb.test(n); return !inb.test(n) && !hangOnly(n); };
    let col = o.color;
    // комплектующие — в цвет шинопровода; если такого цвета нет — нейтральные (серый/алюминий/прозрачный, скрытые внутри), а не другого декоративного цвета
    const NEUTRAL = /сер|алюмин|прозрач|металл|без цвет|^$/i;
    const byColor = c => { const k = c.filter(x => colorOk(x, col)); if (k.length) return k; const nt = c.filter(x => NEUTRAL.test(norm(x.col))); if (nt.length) { colorMiss.push(...nt); return nt; } if (c.length) colorMiss.push(...c); return c; };
    const colorMiss = [];
    const pick = (re, not, kinds = ['комплектующие', 'аксессуар']) => {
      let c = parts.filter(x => kinds.includes(MT.kind(x)) && re.test(nameOf(x)) && !(not && not.test(nameOf(x))));
      const m = c.filter(mountOk); if (m.length) c = m;
      if (wantHang) { const h = c.filter(x => hang.test(nameOf(x))); if (h.length) c = h; }
      if (gkl) { const g = c.filter(x => !/ГКЛ/i.test(nameOf(x)) || nameOf(x).replace(/\s/g, '').includes(gkl)); if (g.length) c = g; }   // под тот же ГКЛ, что шинопровод (9,5 / 12,5 мм)
      return pickTier(byColor(c), 'бюджет');
    };
    let gkl = '';
    let rails = parts.filter(x => MT.kind(x) === 'шинопровод' && x.l >= 500 && !/кругл|полукруг|дуг|радиусн/i.test(nameOf(x)));
    if (o.mount !== 'натяжной') { const r0 = rails.filter(x => !/натяжн|ПВХ/i.test(nameOf(x))); if (r0.length) rails = r0; }
    const rm = rails.filter(mountOk); if (rm.length) rails = rm; else warn.push(`В системе нет шинопровода для монтажа «${o.mount}» — взят другой.`);
    if (wantIn) { const r2 = rails.filter(x => !/шпаклев/i.test(nameOf(x))); if (r2.length) rails = r2; }
    if (wantHang) { const r2 = rails.filter(x => hang.test(nameOf(x))); if (r2.length) rails = r2; }
    if (!col) { const r0 = pickTier(rails.filter(x => x.l >= 1500).length ? rails.filter(x => x.l >= 1500) : rails, 'бюджет'); col = r0 && r0.col || ''; }   // цвет не задан — по шинопроводу, и дальше всё в этот цвет
    const rc = rails.filter(x => colorOk(x, col)); if (rc.length) rails = rc; else if (col) { warn.push(`Шинопровода цвета «${col}» нет — взят ${rails[0].col}.`); col = pickTier(rails, 'бюджет').col; rails = rails.filter(x => colorOk(x, col)); }
    if (wantIn) { const g = rails.map(x => (nameOf(x).match(/ГКЛ\s*(\d+,\d)\s*мм/i) || [])[1]).filter(Boolean); if (g.length) { gkl = o.gkl && g.includes(String(o.gkl).replace('.', ',')) ? String(o.gkl).replace('.', ',') : g.includes('12,5') ? '12,5' : g[0]; const r2 = rails.filter(x => nameOf(x).includes(gkl)); if (r2.length) rails = r2; gkl = gkl + 'мм'; } }
    const lens = {}; rails.forEach(x => { const L = Math.round(x.l / 500) * 0.5; if (!lens[L] || lens[L].p > x.p) lens[L] = x; });
    const sizes = Object.keys(lens).map(Number).sort((a, b) => b - a);
    if (!sizes.length) return { error: 'В системе нет шинопроводов' };
    // отдельные линии (не соединённые между собой): lines: [{runs:[м], L, T, X, w}] — у каждой своё питание; без lines — одна линия из runs
    const lines = (o.lines && o.lines.length ? o.lines : [{ runs: o.runs, L: o.L, T: o.T, X: o.X }])
      .map(l => ({ runs: (l.runs || (l.length ? [l.length] : [])).map(Number).filter(v => v > 0), L: +l.L || 0, T: +l.T || 0, X: +l.X || 0, w: +l.w || 0, name: l.name || '', circle: +l.circle || 0 })).filter(l => l.runs.length || l.circle);
    if (!lines.length) return { error: 'Укажите длины линий трека' };
    const runs = lines.flatMap(l => l.runs), nL = lines.reduce((t, l) => t + l.L, 0), nT = lines.reduce((t, l) => t + l.T, 0), nX = lines.reduce((t, l) => t + l.X, 0);
    const used = {}; let joins = 0, cut = [];
    runs.forEach(r => { let rem = r, n = 0;
      const TOL = 0.08;   // ±8 см: 2060 мм по проекту = шинопровод 2 м (+ торцевые заглушки), не 2 м + 1 м
      while (rem > TOL) { let s;
        if (rem <= sizes[0] + TOL) s = sizes.slice().reverse().find(v => v >= rem - TOL);   // остаток — одним куском (с подрезкой)
        else s = sizes.find(v => v <= rem + TOL);
        if (s === undefined) s = sizes[sizes.length - 1];
        if (s > rem + TOL) cut.push(`${s} м → отрезать до ${rem.toFixed(2)} м`); used[s] = (used[s] || 0) + 1; rem -= s; n++; }
      joins += Math.max(0, n - 1); });
    Object.entries(used).forEach(([s, n]) => rows.push(row(lens[s], n, `${s} м`, 'Шинопровод')));
    // круглые шинопроводы (диаметр, мм) — ближайший по диаметру из системы, в цвет
    const circRails = parts.filter(x => MT.kind(x) === 'шинопровод' && /кругл|полукруг|радиусн[а-я]* шинопровод|дуг/i.test(nameOf(x)) && !/набор|основани/i.test(nameOf(x)));
    lines.filter(l => l.circle).forEach(l => {
      let c = circRails.filter(x => colorOk(x, col)); if (!c.length) c = circRails;
      const dmOf = x => x.dm || +((nameOf(x).match(/(\d{3,4})\s*мм/) || [])[1] || 0);
      const best = c.slice().sort((a, b) => Math.abs(dmOf(a) - l.circle) - Math.abs(dmOf(b) - l.circle) || a.p - b.p)[0];
      if (!best) { warn.push(`Круглого шинопровода в системе нет — круг Ø${l.circle} мм не собрать.`); l.len = 0; return; }
      if (Math.abs(dmOf(best) - l.circle) > 50) warn.push(`Круг Ø${l.circle} мм: ближайший шинопровод Ø${dmOf(best)} мм.`);
      l.len = +(Math.PI * dmOf(best) / 1000).toFixed(2); l.circleItem = best;
      rows.push(row(best, 1, `круг Ø${dmOf(best)} мм`, 'Шинопровод'));
    });
    const total = runs.reduce((a, b) => a + b, 0) + lines.reduce((t, l) => t + (l.circle ? l.len || 0 : 0), 0);
    lines.forEach(l => { if (!l.circle) l.len = l.runs.reduce((a, b) => a + b, 0); });
    // заглушки: если в комплекте шинопровода уже есть заглушки (поле «Комплектующие» прайса) — отдельно не нужны
    const capsIncluded = Object.keys(used).some(sz => /заглушк/i.test(lens[sz].acc || '')), feedIncluded = Object.keys(used).every(sz => /ввод/i.test(lens[sz].acc || ''));
    const add = (x, n, note, missMsg) => { if (!n) return; if (x) { const pk = packOf(x); rows.push(row(x, Math.ceil(n / pk), pk > 1 ? `${note}: нужно ${n} шт, в упаковке ${pk}` : note, 'Комплектующие')); } else warn.push(missMsg); };
    add(pick(/коннектор\s+прямой|прямой\s+коннектор|соединитель\s+прямой/i, /питани/i), joins, 'стыки шинопровода', 'Прямой коннектор в системе не найден.');
    add(pick(/l-образн|угловой\s+коннектор|коннектор\s+угловой|угол-соединитель|угловой\s+соединитель/i, /питани|внутренн|(?:45|135)\s*°|радиус|профил|вертикал/i) || pick(/радиусн[а-я]*\s+коннектор/i, /питани/i), nL, 'углы 90°', 'L-коннектор (угол) в системе не найден.');
    add(pick(/[тt]-образн/i, /питани/i), nT, 'Т-соединения', 'T-коннектор в системе не найден.');
    // Exility, Exility X, Levity, Basity: механический коннектор не передаёт питание — к каждому нужен коннектор питания того же вида.
    // Unity, Trinity, Axity: коннектор сразу и механический, и питания (2 в 1) — ничего не добавляем.
    const sepPower = !/UNITY|TRINITY|AXITY/i.test(o.system) && parts.some(x => /коннектор\s+питани|коннектор\s+питани/i.test(nameOf(x)) && !/ввод/i.test(nameOf(x)));
    if (sepPower) {
      const pc = (re, not) => { const all = parts.filter(x => ['комплектующие', 'аксессуар'].includes(MT.kind(x)) && re.test(nameOf(x)) && !/ввод|радиус/i.test(nameOf(x)) && !(not && not.test(nameOf(x))));
        let c = all.filter(x => !/гибк/i.test(nameOf(x))); if (!c.length) c = all; return pickTier(byColor(c), 'бюджет'); };
      // через угол — гибкий коннектор питания (как TRA034CPC-42B-15-1), если есть в цвет
      const pcFlex = (re, not) => { const all = parts.filter(x => ['комплектующие', 'аксессуар'].includes(MT.kind(x)) && re.test(nameOf(x)) && !/ввод|радиус/i.test(nameOf(x)) && !(not && not.test(nameOf(x))));
        const f = byColor(all.filter(x => /гибк/i.test(nameOf(x)))); return pickTier(f.length && f.some(x => colorOk(x, col)) ? f : byColor(all), 'бюджет'); };
      add(pc(/коннектор\s+питания\s+прям|прям[а-я]*\s+коннектор\s+питания/i), joins, 'питание через стык (к каждому прямому коннектору)', 'Прямой коннектор питания в системе не найден — без него соседний отрезок шинопровода не получит питание.');
      add(pcFlex(/коннектор\s+питания\s+углов|углов[а-я]*\s+коннектор\s+питания/i, /внутренн/i), nL, 'питание через угол (к каждому угловому коннектору)', 'Угловой коннектор питания в системе не найден — проверьте, как передать питание через угол.');
      add(pc(/коннектор\s+питания\s+[тt]-?\s*образн|[тt]-?\s*образн[а-я]*\s+коннектор\s+питания/i), nT, 'питание через Т-соединение', 'Т-образный коннектор питания в системе не найден.');
    }
    add(pick(/[хx]-образн/i, /питани/i), nX, 'X-соединения', 'X-коннектор в системе не найден.');
    if (o.mount === 'подвесной') add(pick(/подвес|трос/i, /светильник|заглуш|коннектор/i, ['комплектующие', 'аксессуар', 'подвесной']), runs.reduce((t, r) => t + Math.ceil(r / 1.5) + 1, 0), 'подвес каждые ~1,5 м', 'Подвесы в системе не найдены.');
    if (o.mount === 'натяжной') { const pr = parts.filter(x => MT.kind(x) === 'профиль' && /натяжн/i.test(nameOf(x)));
      if (pr.length) { const p = pickTier(pr, 'бюджет'); rows.push(row(p, runs.reduce((t, r) => t + Math.ceil(r / (p.l / 1000 || 2)), 0), 'профиль для натяжного потолка', 'Комплектующие')); }
      else warn.push('Профиль для натяжного потолка в системе не найден.'); }
    // светильники
    let fixW = 0;
    for (const f of o.fixtures || []) { const x = MT.get(f.a); if (!x) { warn.push(`Нет артикула ${f.a}`); continue; }
      if (x.c !== o.system) warn.push(`${x.a} — из другой системы (${x.c || '?'}).`);
      rows.push(row(x, f.qty, '', 'Светильники')); fixW += (x.w || 0) * f.qty; }
    if (o.auto && o.auto.count > 0) {
      let fx = parts.filter(x => MT.kind(x) === 'трековый' && colorOk(x, col));
      if (o.auto.cct) { const k = fx.filter(x => MT.features(x).cct === +o.auto.cct); if (k.length) fx = k; }
      if (o.auto.w) { const best = Math.min(...fx.map(x => Math.abs((x.w || 0) - o.auto.w))); fx = fx.filter(x => Math.abs((x.w || 0) - o.auto.w) <= best + 2); }
      const x = pickTier(fx, tier); if (x) { rows.push(row(x, o.auto.count, 'подобран автоматически', 'Светильники')); fixW += (x.w || 0) * o.auto.count; } else warn.push('Трековый светильник с такими параметрами не найден.');
    }
    // питание: низковольтные системы (48 В: Exility, Exility X; 24 В: Levity, Flarity, Arity…) — встраиваемый блок на КАЖДУЮ линию
    // (без ввода питания) или ввод питания на каждую линию + выносные блоки (один блок может питать несколько линий, если хватает мощности)
    const V = sysVolt(o.system, parts);
    const lineW = l => l.w || (fixW && total ? fixW * l.len / total : 0);   // мощность линии: задана или пропорционально длине
    let mode = 'сеть';
    if (V) {
      const psV = x => +((nameOf(x).match(/(\d{2})\s*В(?!т)/) || String(x.c || '').match(/(\d{2})\s*В/) || [])[1] || 0);
      const proto = x => /dali|zigbee|smart|wi-?fi|\brf\b|triac|-DD|-DS|диммир/i.test(x.a + ' ' + nameOf(x));
      const only = BUILTIN_ONLY.find(([re]) => re.test(o.system));
      let builtIn = only ? only[1].map(a => MT.get(a)).filter(x => x && MT.inPrice(x))
        : all().filter(x => MT.kind(x) === 'блок питания' && psV(x) === V && /встраив/i.test(nameOf(x)) && String(x.comp || '').split(/;\s*/).includes(o.system) && !/аварийн/i.test(nameOf(x)) && !RETIRED.test(x.a));
      let remote = all().filter(x => MT.kind(x) === 'блок питания' && psV(x) === V && !proto(x) && !RETIRED.test(x.a) && !/встраив|аварийн|[A-Z][a-z]+ity\b/i.test(nameOf(x)) && (o.wet ? true : !/IP\s*6\d/.test(nameOf(x))));
      mode = o.psu && o.psu !== 'авто' ? o.psu : (builtIn.length && o.mount !== 'подвесной' ? 'встраиваемый' : 'выносной');
      if (mode === 'встраиваемый' && !builtIn.length) { mode = 'выносной'; warn.push(`Встраиваемого в шинопровод блока ${V} В для системы нет — ввод питания и выносной блок.`); }
      if (mode === 'выносной' && !remote.length && builtIn.length) { mode = 'встраиваемый'; warn.push(`Выносного блока ${V} В без протокола не нашлось — встраиваемые блоки.`); }
      if (mode === 'встраиваемый' && !only) { const pr = o.protocol, byP = pr === 'DALI' ? builtIn.filter(x => /dali|-DD/i.test(x.a + nameOf(x))) : pr === 'Zigbee' ? builtIn.filter(x => /smart|-DS/i.test(x.a + nameOf(x))) : builtIn.filter(x => !proto(x)); if (byP.length) builtIn = byP; }
      { const c1 = builtIn.filter(x => colorOk(x, col)); if (c1.length) builtIn = c1; const c2 = remote.filter(x => colorOk(x, col)); if (c2.length) remote = c2; }
      if (!fixW) warn.push(`Система ${V} В: мощность блоков рассчитается, когда будут выбраны светильники${mode === 'встраиваемый' ? ' (сейчас — минимальный блок на линию)' : ''}.`);
      if (mode === 'встраиваемый') {
        const byW = builtIn.slice().sort((a, b) => a.w - b.w || a.p - b.p), maxW = byW.length ? byW[byW.length - 1].w : 0, cnt = new Map(), det = [];
        lines.forEach((l, i) => { const need = lineW(l) * 1.2; let n = 1, p = byW.find(x => x.w >= need);
          if (!p) { n = Math.ceil(need / maxW); p = byW.find(x => x.w >= need / n) || byW[byW.length - 1]; warn.push(`Линия ${l.name || i + 1} (${l.len} м, ≈${Math.round(lineW(l))} Вт): больше одного встраиваемого блока — ${n} шт; разделите линию на ${n} участка по питанию (между участками — механический коннектор без коннектора питания).`); }
          cnt.set(p.a, (cnt.get(p.a) || 0) + n); det.push(`${l.name || 'линия ' + (i + 1)} ${l.len} м ≈${Math.round(lineW(l))} Вт → ${n > 1 ? n + '×' : ''}${p.w} Вт`); });
        for (const [a, n] of cnt) rows.push(row(MT.get(a), n, `встраиваемый в шинопровод ${V} В — по одному на каждую отдельную линию: ${det.join('; ')}`, 'Питание'));
        warn.push(`Встраиваемые блоки: на каждую отдельную (не соединённую с другими) линию шинопровода — свой блок, ввод питания не нужен. Линий: ${lines.length}.`);
      } else {
        const need = fixW * 1.2, ws = remote.map(x => x.w || 0).filter(Boolean);
        if (ws.length && need > 0) {
          const maxW = Math.max(...ws), n = Math.ceil(need / maxW), per = need / n, fit = remote.filter(x => (x.w || 0) >= per);
          const p = pickTier(fit.filter(x => x.w <= Math.min(...fit.map(v => v.w)) * 1.5), 'бюджет') || pickTier(fit, 'бюджет');
          rows.push(row(p, n, `выносной ${V} В: светильники ${Math.round(fixW)} Вт ×1,2 = ${Math.round(need)} Вт${n > 1 ? `, ${n} блока по ≤${Math.round(per)} Вт` : ''}; один блок может питать несколько линий через их вводы`, 'Питание'));
          warn.push(`Выносной блок ${V} В ставится в доступном месте (ниша, шкаф); к каждой отдельной линии — свой ввод питания (${lines.length} шт).`);
        } else if (!ws.length) warn.push(`Блок питания ${V} В для системы подберите вручную.`);
      }
      // ограничения Exility: ≤ 20 м и ≤ 400 Вт на одну соединённую систему
      if (/EXILITY/i.test(o.system)) lines.forEach((l, i) => { if (l.len > 20) warn.push(`Линия ${l.name || i + 1}: ${l.len} м > 20 м — нужен второй ввод питания / второй блок.`); if (lineW(l) > 400) warn.push(`Линия ${l.name || i + 1}: ≈${Math.round(lineW(l))} Вт > 400 Вт на одну систему — разделите по питанию.`); });
    }
    // ввод питания — на каждую отдельную линию, если нет встраиваемого блока (для 230 В — всегда)
    let feedN = 0;
    if (feedIncluded && mode !== 'встраиваемый') warn.push('Ввод питания отдельно не нужен: он в комплекте с каждым шинопроводом.');
    else if (mode !== 'встраиваемый') { const feed = pick(/ввод\s+питани|токоподвод/i, /профил|блок/i) || pick(/коннектор\s+питани/i, /профил|углов|прям|[тt]-?\s*образн/i);
      feedN = feed ? lines.length : 0; add(feed, lines.length, `подключение к сети — по одному на каждую отдельную линию (${lines.length})`, 'Ввод питания в системе не найден — проверьте.'); }
    // заглушки
    const ends = Math.max(0, lines.reduce((t, l) => t + 2 * l.runs.length - 2 * l.L - 3 * l.T - 4 * l.X, 0) - feedN);
    if (capsIncluded) { if (ends) warn.push('Заглушки отдельно не нужны: они идут в комплекте с каждым шинопроводом.'); }
    else add(pick(/заглуш/i, /профил/i), ends, 'свободные концы', 'Заглушки в системе не найдены — проверьте.');
    if (cut.length) warn.push('Подрезка шинопровода: ' + cut.join('; ') + '.');
    const miss = [...new Set(colorMiss.filter(x => rows.some(r => r.a === x.a)).map(x => `${x.a} (${x.col || 'без цвета'})`))];
    if (miss.length) warn.push(`В цвет «${col}» нет: ${miss.join(', ')} — взят нейтральный/доступный цвет (обычно скрыт внутри шинопровода).`);
    warn.push('Проверьте по каталогу системы: способ крепления к потолку, тип ввода питания и совместимость с выбранными светильниками.');
    return { rows: rows.map(r => Object.assign(r, { room })), warn, info: { feed_in_rail: feedIncluded, total, lines: lines.length, joins, ends, fixW: Math.round(fixW), volt: V || 230, color: col, psu: mode, caps_in_rail: capsIncluded } };
  }


  /** Форма трека → линии и углы. shape: 'линия'|'Г'|'П'|'квадрат'; sides: [a, b, c] м */
  /** Форма трека → {runs, L, T, X, circle, lines}. sides — длины сторон в м (для круга — диаметр, мм или м); count — сколько таких отдельных линий. */
  function trackShape(shape, sides, count = 1) {
    const s = (sides || []).map(Number).filter(v => v > 0);
    if (!s.length) return null;
    const a = s[0], b = s[1] || s[0], c = s[2] || s[0], d = s[3] || s[1] || s[0];
    let g;
    if (shape === 'Г') g = { runs: [a, b], L: 1 };
    else if (shape === 'П') g = { runs: [a, b, c], L: 2 };
    else if (shape === 'квадрат' || shape === 'прямоугольник') g = { runs: [a, b, a, b], L: 4 };
    else if (shape === 'Т') g = { runs: [a, b, c], T: 1 };            // перекладина из двух частей + ножка
    else if (shape === 'крест') g = { runs: [a, b, c, d], X: 1 };      // 4 луча от X-коннектора
    else if (shape === 'круг') g = { runs: [], circle: a > 20 ? a : a * 1000 };   // диаметр, мм
    else g = { runs: [a] };
    g = Object.assign({ L: 0, T: 0, X: 0 }, g);
    g.lines = Array.from({ length: Math.max(1, +count || 1) }, () => ({ runs: g.runs.slice(), L: g.L, T: g.T, X: g.X, circle: g.circle }));
    return g;
  }
  /** Что умеет система: углы, Т, крест, круглые шинопроводы (диаметры, мм). */
  function trackCaps(system) {
    const P = systemParts(system).filter(x => MT.inPrice(x)), n = x => nameOf(x);
    const has = re => P.some(x => re.test(n(x)) && !/питани/i.test(n(x)));
    const circles = [...new Set(P.filter(x => MT.kind(x) === 'шинопровод' && /кругл|полукруг|радиусн[а-я]* шинопровод|дуг/i.test(n(x))).map(x => x.dm || +((n(x).match(/(\d{3,4})\s*мм/) || [])[1] || 0)).filter(Boolean))].sort((a, b) => a - b);
    const L = has(/углов[а-я]*\s+коннектор|коннектор\s+углов|l-образн|угол-соединитель|угловой\s+соединитель/i), Rc = has(/радиусн[а-я]*\s+коннектор/i);
    return { L: L || Rc, radiusCorner: !L && Rc, T: has(/[тt]-образн/i), X: has(/[хx]-образн|крестов/i), circles };
  }
  /** Светильник выбранной системы: цвет, цветовая температура, протокол управления, уровень цены. */
  function trackFixture(system, col, cct, protocol, tier, pref = {}) {
    let fx = systemParts(system).filter(x => MT.kind(x) === 'трековый' && MT.inPrice(x));
    const c = fx.filter(x => colorOk(x, col)); if (c.length) fx = c;
    const P = protocol === 'Zigbee' ? /zigbee/i : protocol === 'DALI' ? /dali/i : null;
    if (P) { const p = fx.filter(x => P.test(nameOf(x))); if (p.length) fx = p; }
    else { const p = fx.filter(x => !/zigbee|dali|smart/i.test(nameOf(x))); if (p.length) fx = p; }
    if (cct && !P) { const k = fx.filter(x => MT.features(x).cct === +cct); if (k.length) fx = k; }
    const withF = fx.filter(x => ledFlux(x) > 0); if (withF.length) fx = withF;
    if (pref.beamMin) { const b = fx.filter(x => (x.ang || MT.photometryFor(x.a)?.beam || 0) >= pref.beamMin); if (b.length) fx = b; }
    return pickTier(fx, tier);
  }

  /* ================= DALI ================= */
  /** o: {devices, sensors, panels, master:'smart'|'basic'|'none'} */
  function daliCalc(o) {
    const rows = [], warn = [], addr = (+o.devices || 0) + (+o.sensors || 0) + (+o.panels || 0);
    if (!addr) return { error: 'Укажите количество DALI-устройств' };
    const lines = Math.ceil(addr / 64);
    const busPSU = pickTier(all().filter(x => /источник питания шины dali/i.test(nameOf(x))), 'бюджет');
    let master = null;
    if (o.master === 'smart') master = all().find(x => /мастер-контроллер smart dali/i.test(nameOf(x)));
    if (o.master === 'basic') master = all().find(x => /мастер-контроллер dali/i.test(nameOf(x)) && !/smart/i.test(nameOf(x)));
    if (master) rows.push(row(master, lines, `по одному на линию (${lines} лин.)`, 'DALI'));
    if (busPSU) rows.push(row(busPSU, lines, 'питание шины на каждую линию', 'DALI'));
    else warn.push('Источник питания шины DALI не найден.');
    warn.push(`Адресов: ${addr} → линий DALI: ${lines} (до 64 адресов на линию, до 250 мА на шину).`);
    if (master) warn.push('Уточните по паспорту мастер-контроллера, есть ли в нём встроенное питание шины — тогда отдельный источник не нужен.');
    return { rows, warn, info: { addr, lines } };
  }

  /* ================= Проверка КП по правилам ================= */
  const COLW = /(?<![а-яa-z])(черн[а-я]*|бел[а-я]*|сер[а-я]*|золот[а-я]*|латун[а-я]*|платин[а-я]*|хром[а-я]*|никел[а-я]*|бронз[а-я]*|медн[а-я]*|графит[а-я]*|матов[а-я]*|глянц[а-я]*|серебр[а-я]*)(?![а-яa-z])/gi;
  const stripCol = n => norm(n).replace(COLW, '').replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  /** Тот же товар в другом цвете (по названию без цвета, в той же системе). */
  function variantIn(x, col) { const k = stripCol(nameOf(x)); return all().find(y => y.a !== x.a && y.c === x.c && stripCol(nameOf(y)) === k && colorOk(y, col)) || null; }
  function kpRuleCheck(rows) {
    const out = [], by = new Map();
    rows.forEach(r => { const x = MT.get(r.a); const k = r.room || '—'; if (!by.has(k)) by.set(k, []); by.get(k).push({ r, x }); });
    const W = (room, level, text) => out.push({ room, level, text });
    for (const [room, list] of by) {
      const bath = MT.normFor(room).id === 'bath';
      for (const { r, x } of list) {
        if (!x) { W(room, 'error', `${r.a}: нет в каталоге Maytoni`); continue; }
        if (!x.p) W(room, 'warn', `${x.a}: нет цены в прайсе 2026 — проверьте наличие`);
        if (x.st === 'Акция') W(room, 'info', `${x.a}: статус «Акция» (распродажа) — проверьте остаток`);
      }
      const items = list.filter(v => v.x), lum = items.filter(v => ['tech', 'decor'].includes(MT.cls(v.x)) && !['комплектующие', 'аксессуар', 'профиль', 'шинопровод', 'лента'].includes(MT.kind(v.x)));
      // лента в профиле: ширина площадки и «точки»
      { const st = items.filter(v => /^светодиодная лента/i.test(nameOf(v.x))), pr = items.filter(v => MT.kind(v.x) === 'профиль' && v.x.g === 'Ledstrip');
        if (st.length && pr.length) for (const a of st) for (const b of pr) { const f = profileFit(b.x, a.x);
          if (!f.fits) W(room, 'error', `${a.x.a} (${f.strip_width} мм) не помещается в профиль ${b.x.a}: площадка ${f.platform_width} мм`);
          else if (f.dots) W(room, 'warn', `Зернистость: ${a.x.a} в ${b.x.a} — до рассеивателя ≈${f.led_to_diffuser} мм < шага светодиодов ${f.led_pitch} мм; предупредите клиента или возьмите COB / профиль глубже`); } }
      // трековые системы: комплектующие в цвет шинопровода
      const railC = items.filter(v => MT.kind(v.x) === 'шинопровод' && v.x.c).filter((v, i, A) => A.findIndex(w => w.x.c === v.x.c && w.x.col === v.x.col) === i);
      for (const rv of railC) {
        const col = rv.x.col; if (!col) continue;
        items.filter(v => v.x.c === rv.x.c && ['комплектующие', 'аксессуар', 'шинопровод'].includes(MT.kind(v.x)) && v.x.col && !colorOk(v.x, col)).forEach(v => {
          const alt = variantIn(v.x, col);
          if (alt) W(room, 'error', `${v.x.a} (${v.x.col}) — не в цвет шинопровода ${rv.x.a} (${col}); нужен ${alt.a}`);
          else if (!/сер|алюмин|прозрач/i.test(v.x.col)) W(room, 'warn', `${v.x.a} (${v.x.col}) — не в цвет шинопровода ${rv.x.a} (${col}); в цвет «${col}» такого нет`);
        });
      }
      if (bath) lum.forEach(v => { const ip = MT.features(v.x).ip || 20; if (ip < 44) W(room, 'error', `${v.x.a}: IP${ip} во влажном помещении — нужен IP44 и выше`); });
      const cols = [...new Set(lum.map(v => MT.features(v.x).col).filter(Boolean))];
      if (cols.length > 1) W(room, 'info', `Разные цвета корпусов: ${cols.join(', ')} — проверьте, что так задумано`);
      // источники к цокольным светильникам
      const capNeed = {}, capHave = {};
      lum.forEach(v => { const f = MT.features(v.x); if (f.cap && !/встроен/i.test(nameOf(v.x))) capNeed[f.cap] = (capNeed[f.cap] || 0) + v.r.qty * (f.nl || 1); });
      items.filter(v => MT.cls(v.x) === 'source').forEach(v => { const f = MT.features(v.x); const c = f.cap || (MT.kind(v.x) === 'модуль' ? 'GU10' : null); if (c) capHave[c] = (capHave[c] || 0) + v.r.qty; });
      Object.entries(capNeed).forEach(([c, n]) => { const h = capHave[c] || 0; if (h < n) W(room, h ? 'warn' : 'info', `Цоколь ${c}: светильникам нужно ${n} ламп, в КП ${h}`); });
      // узкий угол в утопленных, модули в накладных
      const deep = lum.some(v => MT.fixtureProfile(v.x).mount === 'deep');
      items.filter(v => MT.cls(v.x) === 'source').forEach(v => { const a = v.x.ang || 0;
        if (deep && a > 60) W(room, 'warn', `${v.x.a}: угол ${a}° в утопленном светильнике — до половины света останется в корпусе, нужна лампа 38–40° или модуль до 60°`);
        if (MT.kind(v.x) === 'модуль' && lum.some(l => ['подвесной', 'накладной', 'потолочный', 'настенный'].includes(MT.kind(l.x)) && MT.features(l.x).cap === 'GU10') && !lum.some(l => MT.kind(l.x) === 'встраиваемый'))
          W(room, 'warn', `${v.x.a}: модуль — только для встраиваемых светильников, в накладные и подвесные нужна лампа`); });
      // лента и блоки питания
      const strips = items.filter(v => MT.kind(v.x) === 'лента' && /светодиодная лента/i.test(nameOf(v.x)));
      const psus = items.filter(v => MT.kind(v.x) === 'блок питания' && !/встраив[а-я]* Exility|встраиваем[а-я]* в шинопровод/i.test(nameOf(v.x)) && !/ity\b/i.test(v.x.c || '') && !(/(48|24)\s*В/.test(nameOf(v.x)) && /встраив/i.test(nameOf(v.x))));   // блоки трека не в счёт
      if (strips.length) {
        const P = strips.reduce((t, v) => t + (v.x.w || 0) * (v.x.l || 5000) / 1000 * v.r.qty, 0), Pp = psus.reduce((t, v) => t + (v.x.w || 0) * v.r.qty, 0);
        const sv = new Set(strips.map(v => (MT.features(v.x).volt || {}).lo)), pv = new Set(psus.map(v => (MT.features(v.x).volt || {}).lo));
        if (!psus.length && ![...sv].some(v => v >= 200)) W(room, 'error', `Лента без блока питания (≈${Math.round(P)} Вт, если вся катушка в работе)`);
        else if (Pp && Pp < P * 1.1) W(room, 'info', `Блоки питания ${Math.round(Pp)} Вт < лента ≈${Math.round(P)} Вт (при полной длине катушек) — проверьте фактическую длину и запас 20–30%`);
        [...sv].forEach(v => { if (psus.length && v < 200 && !pv.has(v)) W(room, 'error', `Лента ${v} В, а блоки питания ${[...pv].join('/')} В`); });
      }
      // трек
      const rails = items.filter(v => MT.kind(v.x) === 'шинопровод'), tfx = items.filter(v => ['трековый', 'трековый подвесной'].includes(MT.kind(v.x)));
      const sys = new Set(rails.map(v => v.x.c));
      tfx.forEach(v => { if (sys.size && !sys.has(v.x.c)) W(room, 'error', `${v.x.a}: светильник системы «${v.x.c}», а шинопровод — «${[...sys].join(', ')}»`); });
      const builtPsu = items.filter(v => MT.kind(v.x) === 'блок питания' && /встраив/i.test(nameOf(v.x)) && /ity\b|шинопровод/i.test(nameOf(v.x) + ' ' + (v.x.comp || '')));
      const feeds = items.filter(v => /ввод\s+питани|токоподвод/i.test(nameOf(v.x)));
      if (rails.length && !feeds.length && !builtPsu.length && !rails.every(v => /ввод/i.test(v.x.acc || ''))) W(room, 'warn', 'Шинопровод без питания: нужен встраиваемый блок на каждую линию или ввод питания (+ выносной блок)');
      if (builtPsu.length && feeds.length) W(room, 'warn', `И встраиваемые блоки (${builtPsu.reduce((t, v) => t + v.r.qty, 0)} шт), и вводы питания (${feeds.reduce((t, v) => t + v.r.qty, 0)} шт): нужно что-то одно — встраиваемый блок на каждую отдельную линию ЛИБО ввод на каждую линию + выносной блок`);
      { const caps = items.filter(v => /заглушк/i.test(nameOf(v.x)) && rails.some(rv => rv.x.c === v.x.c && /заглушк/i.test(rv.x.acc || '')) && !/профил/i.test(nameOf(v.x)));
        caps.forEach(v => W(room, 'info', `${v.x.a}: заглушки уже в комплекте шинопровода (${rails[0].x.acc}) — отдельно не нужны`)); }
      { const joinsC = items.filter(v => /коннектор\s+прям/i.test(nameOf(v.x)) && !/питани/i.test(nameOf(v.x))).reduce((t, v) => t + v.r.qty * (+(nameOf(v.x).match(/(\d)\s*шт/) || [0, 1])[1]), 0),
          pcs = items.filter(v => /коннектор\s+питания\s+прям/i.test(nameOf(v.x))).reduce((t, v) => t + v.r.qty, 0);
        if (joinsC && /EXILITY|LEVITY|BASITY/i.test(rails[0] ? rails[0].x.c : '') && pcs < joinsC - 1) W(room, 'warn', `Exility: к каждому прямому коннектору нужен коннектор питания — прямых коннекторов ≈${joinsC} шт, коннекторов питания ${pcs}`); }
      if (tfx.length && !rails.length) W(room, 'info', 'Трековые светильники без шинопровода в этом помещении');
      // протоколы
      const ctl = items.filter(v => ['диммер', 'контроллер', 'блок питания', 'драйвер', 'датчик', 'панель управления'].includes(MT.kind(v.x)));
      const protos = new Set(); ctl.forEach(v => MT.features(v.x).proto.forEach(p => ['DALI', 'TRIAC', 'Zigbee', 'Wi-Fi', '0-10V', 'KNX'].includes(p) && protos.add(p)));
      if (protos.size > 1) W(room, 'warn', `В помещении разные протоколы управления: ${[...protos].join(', ')} — проверьте, что группы не смешаны`);
    }
    const allItems = rows.map(r => MT.get(r.a)).filter(Boolean);
    const dali = allItems.some(x => MT.features(x).proto.has('DALI') && ['диммер', 'контроллер', 'блок питания', 'драйвер'].includes(MT.kind(x)));
    if (dali && !allItems.some(x => /шины dali|мастер-контроллер/i.test(nameOf(x)))) W('Весь объект', 'warn', 'Есть DALI-устройства, но нет мастер-контроллера и питания шины DALI');
    return out;
  }

  /** Сравнение двух КП по артикулам. */
  function kpCompare(A, B) {
    const agg = rows => { const m = new Map(); rows.forEach(r => { m.set(r.a, (m.get(r.a) || 0) + (+r.qty || 0)); }); return m; };
    const a = agg(A), b = agg(B), keys = [...new Set([...a.keys(), ...b.keys()])];
    let ta = 0, tb = 0;
    const lines = keys.map(k => { const x = MT.get(k), p = x && x.p || 0, qa = a.get(k) || 0, qb = b.get(k) || 0; ta += qa * p; tb += qb * p;
      return { a: k, n: x ? nameOf(x) : '—', p, qa, qb, sa: qa * p, sb: qb * p, d: (qb - qa) * p, status: !qa ? 'добавлено' : !qb ? 'убрано' : qa !== qb ? 'изменено' : 'без изменений' }; });
    lines.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
    return { lines, ta, tb, d: tb - ta };
  }

  /* ================= Подбор «с нуля» ================= */
  const VARIANTS = ['бюджет', 'средний', 'премиум'];
  function lampFor(cap, cct) {
    const L = all().filter(x => x.g === 'Voltega' && MT.kind(x) === 'лампа' && MT.features(x).cap === cap && (!cct || MT.features(x).cct === +cct));
    return pickTier(L.filter(x => x.st !== 'Акция').length ? L.filter(x => x.st !== 'Акция') : L, 'бюджет');
  }
  function decorFor(kindName, col, tier, opt = {}) {
    let c = all().filter(x => MT.kind(x) === kindName && ['Decor', 'Technical'].includes(x.g) && x.p > 0 && /светильник|бра/i.test(nameOf(x)) && !/трек/i.test(x.c || ''));
    if (opt.single) c = c.filter(x => (MT.features(x).nl || 1) === 1);
    if (opt.maxD) c = c.filter(x => !x.dm || x.dm <= opt.maxD);
    const k = c.filter(x => colorOk(x, col)); if (k.length) c = k;
    if (opt.led) { const l = c.filter(x => !MT.features(x).cap); if (l.length) c = l; }
    return pickTier(c, tier);
  }
  /* Назначение ленты → параметры подбора. Профиль подбирается только для световой линии (без него линии нет). */
  const STRIP_USE = {
    'карниз': { label: 'закарнизная подсветка', wpm: 9.6 },
    'кухня': { label: 'рабочая поверхность кухни', wpm: 14.4, cct: 4000 },
    'ниша': { label: 'ниши и полки', wpm: 4.8 },
    'линия': { label: 'световая линия', wpm: 14.4, profile: true },
    'парящий': { label: 'парящий потолок / контур', wpm: 9.6 },
    'ступени': { label: 'ступени, пол', wpm: 4.8 },
    'ванная': { label: 'влажная зона', wpm: 9.6, ip: 65 },
  };
  const STRETCH_FRAMELESS = ['Neo', 'Intro', 'Intro 2.0'];
  const isTRS = x => /TRS/.test(x.a);
  const isStretchFL = x => STRETCH_FRAMELESS.includes(x.se) && /светильник/i.test(nameOf(x));
  const ledFlux = x => { const ph = MT.photometryFor(x.a); return ph && ph.flux ? ph.flux : x.lm || 0; };
  /** room: {name, L, W, S, H, ceiling, mount, model, frameless, color, table, island, stripUse, strip, track, trackMount, bra, accentColor} → строки варианта */
  function roomKit(room, tier, glob = {}) {
    const rows = [], notes = [], name = room.name || 'Помещение';
    let L = +room.L, W = +room.W; const S = +room.S; if (!(L > 0 && W > 0) && S > 0) { L = Math.sqrt(S * 1.3); W = S / L; }
    if (!(L > 0 && W > 0)) return { rows, notes: ['нет размеров'], calc: null };
    const H = +room.H || 2.75, nr = MT.normFor(name), bath = nr.id === 'bath', col = room.color || glob.color || 'белый', cct = +(glob.cct || 3000);
    const R = { L: Math.max(L, W), W: Math.min(L, W), H, E: nr.E, Ke: 0.8, rp: 0.7, rc: 0.5, rr: 0.2 };
    const S0 = R.L * R.W; let Eextra = 0; const extraNote = [];
    // ---- трековая система: форма и стороны, светильники системы — по освещённости ----
    const shape = room.trackShape && room.trackShape !== 'нет' ? room.trackShape : (+room.track > 0 ? 'линия' : null);
    if (shape) {
      const sides = String(room.trackSides || room.track || '').split(/[,;\s]+/).map(v => parseFloat(v.replace(',', '.'))).filter(v => v > 0);
      const geo = trackShape(shape, sides, +room.trackCount || 1);
      if (!geo) notes.push('трек: укажите длины сторон');
      else {
        const tm = room.trackMount && room.trackMount !== 'авто' ? room.trackMount : (room.ceiling === 'ГКЛ' ? 'встраиваемый' : room.ceiling === 'натяжной' ? 'натяжной' : 'накладной');
        const sys = glob.trackSystem || trackSystems().find(x => /EXILITY$/.test(x)) || trackSystems()[0];
        const tcol = col === 'черный' ? 'черн' : col === 'белый' ? 'бел' : col;
        const tf = trackFixture(sys, tcol, cct, glob.control, tier);
        const total = geo.lines.reduce((t, l) => t + (l.circle ? Math.PI * l.circle / 1000 : l.runs.reduce((x, y) => x + y, 0)), 0);
        let fixtures = [], nT = 0;
        if (tf) {
          const ph = MT.photometryFor(tf.a), F = ledFlux(tf), curve = ph ? ph.curve : MT.beamCurve(tf.ang || 36);
          const e = MT.estimate(curve, R, F), nMax = Math.max(1, Math.floor(total / 0.35)), nMinT = Math.max(2, Math.ceil(total / 1.2));
          nT = +room.nTrack > 0 ? Math.round(+room.nTrack) : Math.min(nMax, Math.max(nMinT, e.N)); Eextra += e.En(nT); fixtures = [{ a: tf.a, qty: nT }];
          extraNote.push(`трек ${nT} × ${tf.a}${+room.nTrack > 0 ? ' (вручную)' : ''} ≈ ${Math.round(e.En(nT))} лк`);
        } else notes.push(`трек: в системе «${sys}» нет светильника цвета «${col}»${glob.control && glob.control !== 'none' ? ' с управлением ' + glob.control : ''}`);
        const tr = trackCalc({ system: sys, mount: tm, color: tcol, lines: geo.lines, fixtures, tier, protocol: glob.control, psu: glob.trackPsu, wet: bath, room: name });
        if (tr.rows) tr.rows.forEach(r => rows.push({ a: r.a, qty: r.qty, note: r.note + (r.group === 'Светильники' ? ' — по освещённости' : ''), group: `Трек (${shape}, ${tm})` })); else notes.push(tr.error);
        (tr.warn || []).filter(w => !/Проверьте по каталогу|из другой системы/.test(w)).forEach(w => notes.push('трек: ' + w));
      }
    }
    // ---- лента по назначению (учитывается в освещённости: ~30% потока на рабочую плоскость) ----
    if (+room.strip > 0) {
      const u = STRIP_USE[room.stripUse] || STRIP_USE['карниз'];
      const prof = u.profile ? (room.ceiling === 'натяжной' ? 'натяжной' : room.ceiling === 'бетон' ? 'накладной' : 'встраиваемый') : 'none';
      const lr = lentaCalc({ segments: [{ name: u.label, len: +room.strip }], volt: 24, mode: 'mono', cct: u.cct || cct, wpm: u.wpm, ip: bath || u.ip ? 65 : 20, tier, profile: prof, profileColor: col === 'черный' ? 'черн' : 'серебр', control: glob.control && glob.control !== 'none' ? (glob.control === 'TRIAC' ? 'TRIAC' : glob.control) : 'none', room: name });
      if (lr.rows) { lr.rows.forEach(r => rows.push({ a: r.a, qty: r.qty, note: r.note, group: 'Подсветка: ' + u.label }));
        const sx = MT.get(lr.info.strip), lmm = sx && sx.lm ? sx.lm : (sx && sx.w ? sx.w * 90 : 0);
        if (lmm && ['линия', 'карниз', 'парящий'].includes(room.stripUse || 'карниз')) { const eS = lmm * +room.strip * (u.profile ? 0.45 : 0.3) * 0.8 / S0; Eextra += eS; extraNote.push(`лента ≈ ${Math.round(eS)} лк`); } }
      else notes.push(lr.error);
      if (!u.profile) notes.push(`лента (${u.label}): профиль не подбирался — выберите его на вкладке «Комплекты» по месту монтажа`);
    }
    const needGeneral = R.E - Eextra;
    if (Eextra > 0) notes.push(`учтено в освещённости: ${extraNote.join(', ')}` + (needGeneral <= R.E * 0.1 ? ' — этого достаточно, отдельный общий свет не нужен' : ` — общий свет добирает ${Math.round(needGeneral)} лк`));
    const hasExtra = Eextra > 0;
    if (hasExtra) R.E = Math.max(needGeneral, 0);
    // ---- общий свет: тип монтажа, безрамочность, модель, LED / сменная лампа ----
    const surface = room.mount === 'накладной' || (room.mount !== 'встраиваемый' && room.ceiling === 'бетон');
    const frameless = !!room.frameless && !surface;
    if (room.frameless && surface) notes.push('безрамочный монтаж возможен только во встраиваемых светильниках — для накладных не учитывается');
    const forced = room.model ? MT.get(String(room.model).trim()) : null;
    if (room.model && !forced) notes.push(`артикул «${room.model}» не найден в каталоге — модель подобрана автоматически`);
    let f = forced, mode = '';
    if (!f) {
      let fx = all().filter(x => x.g === 'Technical' && (MT.features(x).nl || 1) === 1 && !/трек|магнит/i.test(x.c || '') && /светильник/i.test(nameOf(x)) && (surface ? ['накладной', 'потолочный'].includes(MT.kind(x)) : MT.kind(x) === 'встраиваемый'));
      if (!surface) {
        if (frameless && room.ceiling === 'ГКЛ') { fx = fx.filter(isTRS); mode = 'безрамочные под шпаклёвку (TRS)'; }
        else if (frameless && room.ceiling === 'натяжной') { fx = fx.filter(isStretchFL); mode = 'безрамочные в натяжной потолок (Neo, Intro, Intro 2.0)'; }
        else { fx = fx.filter(x => !isTRS(x) && !isStretchFL(x)); if (frameless) notes.push('безрамочный монтаж — для ГКЛ или натяжного потолка; подобраны обычные встраиваемые'); }
      }
      if (bath) fx = fx.filter(x => (MT.features(x).ip || 20) >= 44);
      const fc = fx.filter(x => colorOk(x, col)); if (fc.length) fx = fc;
      const caps = fx.filter(x => ['GU10', 'GX53'].includes(MT.features(x).cap));
      const leds = fx.filter(x => !MT.features(x).cap && ledFlux(x) > 0 && (!MT.features(x).cct || MT.features(x).cct === cct || MT.features(x).cct === 'сменная'));
      // премиум — при прочих равных светильники со встроенным LED; бюджет и средний — под сменную лампу
      const pool = tier === 'премиум' ? (leds.length ? leds : caps) : (caps.length ? caps : leds);
      f = pickTier(pool, tier);
      if (!f && frameless) notes.push('нет безрамочных светильников по условиям (цвет, IP) — снимите галочку или смените цвет');
    }
    if (forced && bath && (MT.features(forced).ip || 20) < 44) notes.push(`${forced.a}: IP${MT.features(forced).ip || 20} во влажном помещении — нужен IP44+`);
    let calc = null;
    const manN = +room.nGeneral > 0 ? Math.round(+room.nGeneral) : 0;
    if (f && !manN && hasExtra && needGeneral <= nr.E * 0.1) { f = null; calc = { E: Math.round(Eextra), n: 0, src: '—', fixture: 'трек / лента', norm: nr.E }; }
    else if (f) {
      const nMin = hasExtra ? 1 : Math.max(1, Math.round(R.L / 1.5)) * Math.max(1, Math.round(R.W / 1.5));   // шаг ~1–1,5 м
      const ph = MT.photometryFor(f.a), cap = MT.features(f).cap, tag = mode ? `, ${mode}` : '';
      if (!cap) {   // встроенный LED: поток и кривая — из КСС производителя или каталога
        const F = ledFlux(f), curve = ph ? ph.curve : MT.beamCurve(f.ang || 60);
        if (F) { const e = MT.estimate(curve, R, F), n = manN || Math.max(e.N, hasExtra ? 1 : Math.ceil(nMin * 0.7));
          rows.push({ a: f.a, qty: n, note: `общий свет${manN ? ' (количество задано вручную)' : ''}, ${nr.E} лк, встроенный LED ${Math.round(F)} лм${ph ? ' (КСС)' : ''}${tag}`, group: 'Общий свет' });
          calc = { E: Math.round(e.En(n) + Eextra), n, src: 'встроенный LED', fixture: f.a, norm: nr.E }; }
        else notes.push(`${f.a}: нет данных о потоке — посчитайте на вкладке «Светорасчёт»`);
      } else {
        const prof = MT.fixtureProfile(f); prof.cap = cap; if (cap === 'GX53') prof.mount = 'gx53'; else if (surface && !forced) prof.mount = 'shallow';
        if (ph) { prof.curve = ph.curve; prof.lor = ph.LOR; }
        let pk = MT.pickSource(prof, R, { existing: manN || (hasExtra ? 0 : nMin), minShare: 1 });
        if (pk && manN) { pk = Object.assign({}, pk.options.filter(o => o.Nreq <= manN).sort((a, b) => a.src.lm - b.src.lm)[0] || pk.options.slice().sort((a, b) => b.src.lm - a.src.lm)[0]); pk.n = manN; pk.E = MT.estimate(pk.curve, R, pk.F).En(manN); }
        if (pk) {
          rows.push({ a: f.a, qty: pk.n, note: `общий свет${manN ? ' (количество задано вручную)' : ''}, ${nr.E} лк${tag}`, group: 'Общий свет' });
          rows.push({ a: pk.src.a, qty: pk.n, note: `${pk.src.lm} лм, ${pk.src.ang}°`, group: 'Общий свет' });
          calc = { E: Math.round(pk.E + Eextra), n: pk.n, src: pk.src.a, fixture: f.a, norm: nr.E };
        } else notes.push(`${f.a}: для цоколя ${cap} нет подходящих ламп в списке — подберите на вкладке «Светорасчёт»`);
      }
    } else if (!calc) notes.push('не найден светильник общего света по условиям');
    if (f && room.ceiling === 'натяжной' && !surface && !(frameless && isStretchFL(f))) notes.push('натяжной потолок: под встраиваемые нужны закладные платформы (в ассортименте Maytoni их нет)');
    // ---- подвесы над столом / островом ----
    for (const [key, label] of [['table', 'над столом'], ['island', 'над островом']]) {
      const len = +room[key]; if (!(len > 0)) continue;
      const n = Math.max(1, Math.round(len / 0.6)), p = decorFor('подвесной', room.accentColor || col, tier, { single: true, maxD: 400, led: tier === 'премиум' });
      if (p) { rows.push({ a: p.a, qty: n, note: `${label} ${len} м`, group: 'Декоративный свет' });
        const fp = MT.features(p); if (fp.cap) { const lp = lampFor(fp.cap, cct); if (lp) rows.push({ a: lp.a, qty: n * (fp.nl || 1), note: 'лампы к подвесам', group: 'Декоративный свет' }); } }
    }
    // ---- бра ----
    if (+room.bra > 0) { const b = decorFor('настенный', room.accentColor || col, tier, { led: tier === 'премиум' });
      if (b) { rows.push({ a: b.a, qty: +room.bra, note: 'бра', group: 'Декоративный свет' }); const fb = MT.features(b);
        if (fb.cap) { const lp = lampFor(fb.cap, cct); if (lp) rows.push({ a: lp.a, qty: +room.bra * (fb.nl || 1), note: 'лампы к бра', group: 'Декоративный свет' }); } } }
    return { rows: rows.map(r => Object.assign(r, { room: name })), notes, calc };
  }
  function wizard(rooms, glob = {}) {
    const out = {};
    for (const t of VARIANTS) {
      const rows = [], notes = [], calcs = [];
      rooms.forEach(r => { const k = roomKit(r, t, glob); k.rows.forEach(x => { if (/ХАБ/i.test(nameOf(MT.get(x.a) || {})) && rows.some(y => y.a === x.a)) return; rows.push(x); }); k.notes.forEach(n => notes.push(`${r.name}: ${n}`)); if (k.calc) calcs.push(Object.assign({ room: r.name }, k.calc)); });
      const pr = MT.priceKP(rows); out[t] = { rows, notes, calcs, total: pr.total };
    }
    return out;
  }

  /* ================= Экспликация из текста PDF ================= */
  function explication(lines) {
    const out = [], seen = new Set();
    const re = /(?:^|\s)(\d{1,2}[.,]\d{1,2}|\d{1,2})\.?\s+([А-ЯЁа-яё][А-ЯЁа-яё0-9 \-\/().,№]{1,48}?)\s+(\d{1,3}[.,]\d{1,2})(?:\s*(?:м²|м2|кв\.?\s*м))?(?=\s|$)/g;
    for (const l of lines) {
      let m; re.lastIndex = 0;
      while ((m = re.exec(l))) {
        const name = m[2].trim().replace(/\s{2,}/g, ' '), area = parseFloat(m[3].replace(',', '.'));
        if (!(area > 0.8 && area < 400) || /общая|итого|всего|площад|масштаб|лист|дата|этаж|план|экспликац|отметк|уровень|^н\b/i.test(name) || name.length < 3 || /^(м|мм|см|м2|м²)(\s|$)/i.test(name) || /\d[.,]?\d*\s*м(\s|$)/.test(name)) continue;
        const key = m[1] + name; if (seen.has(key)) continue; seen.add(key);
        out.push({ num: m[1].replace(',', '.'), name, area });
      }
    }
    return out;
  }

  const KITS = { trackCaps, stripPitch, profileFit, variantIn, lampFor, decorFor, trackShape, trackFixture, STRIP_USE, pickTier, lentaCalc, trackSystems, trackCalc, daliCalc, kpRuleCheck, kpCompare, roomKit, wizard, explication, VARIANTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = KITS; else root.KITS = KITS;
})(typeof window !== 'undefined' ? window : globalThis);
