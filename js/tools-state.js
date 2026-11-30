/* Снимок состояния «Инструментов» для ИИ-ассистента (страница index.html читает его из localStorage).
   Пишется раз в 2 с, если что-то изменилось: рабочий вариант, «По чертежу», «КП Maytoni», «ЭУИ Voltum», «Подбор с нуля», светорасчёты. */
(function () {
  'use strict';
  const KEY = 'maytoni_tools_state_v1';
  const safe = f => { try { return f(); } catch (e) { return { error: String(e && e.message || e) }; } };
  const nm = a => { const x = window.MT && MT.get(a); return x ? x.n : undefined; };

  function drawing() {
    const D = window.DRAWING; if (!D || !D.st) return null;
    const st = D.st; if (!st.samples || (!st.samples.length && !st.dets.length)) return null;
    const c = D.counts ? D.counts() : {}, title = (st.titles || []).find(t => t.n === st.page);
    const samples = st.samples.map((s, i) => ({ i, label: s.label, kind: s.kind || (s.frame ? 'рамка' : ''), legend_qty: s.qty ?? undefined, on: !!s.on }));
    const by_room = {};
    for (const r in c) { by_room[r] = {}; for (const i in c[r]) { const s = st.samples[i]; if (s && s.on) by_room[r][s.label] = c[r][i]; } }
    for (const k in st.manual || {}) { const [r, i] = k.split('|'), s = st.samples[+i], v = st.manual[k]; if (s && v !== '' && v != null) { (by_room[r] = by_room[r] || {})[s.label] = +v; } }
    const totals = {}; Object.values(by_room).forEach(o => Object.entries(o).forEach(([l, n]) => totals[l] = (totals[l] || 0) + n));
    const frames = safe(() => st.samples.some(s => s.kind === 'eui') && D.frameCounts ? D.frameCounts() : undefined);
    return { file: st.fileName || '', sheet: st.page, sheet_title: title ? title.t : '', mode: st.mode, rooms: (st.rooms || []).map(r => ({ name: r.name, area: r.area, floor: r.floor })),
      samples, by_room, totals, frames_by_room: frames };
  }
  function kpm() {
    const K = window.KPM; if (!K || !K.types || !K.types.length) return null;
    return { types: K.types.map(t => ({ label: t.label, article: t.a, name: nm(t.a), lamp: t.lamp || undefined })), counts_by_room: K.counts };
  }
  function voltum() {
    const V = window.VOLTUM; if (!V || !V.rows || !V.rows.length) return null;
    return { rows: V.rows.map(r => ({ room: r.room, type: r.type, qty: r.qty, mechanism: r.id })), frames: V.frames };
  }
  function wizard() {
    const w = window.TS && TS.wizard; if (!w || !w.res) return null;
    return { rooms: w.rooms.map(r => { const o = {}; for (const k in r) if (!/^_/.test(k) && r[k] !== '' && r[k] != null && typeof r[k] !== 'object') o[k] = r[k]; return o; }),
      variants: Object.fromEntries(Object.entries(w.res).map(([k, v]) => [k, { total_rub: Math.round(v.total || 0), positions: v.rows.length, notes: v.notes.slice(0, 30) }])) };
  }
  function project() {
    const d = window.TS && TS.project; if (!d) return null;
    return { variant: d.variant, rooms: d.rooms.map(r => ({ name: r.name, L: r.L, W: r.W, H: r.H, S: r.S, calc: r._calc || undefined })),
      rows: d.rows.map(r => ({ room: r.room, article: r.a, qty: r.qty, group: r.group, note: r.note })) };
  }
  function calcs() { const c = window.TS && TS.calcs; return c && c.length ? c.map(x => x.summary) : null; }
  function tab() { const b = document.querySelector('#tabs button.on'); return b ? b.textContent.replace(/\s*\d+$/, '').trim() : ''; }

  let last = '';
  function snap() {
    const s = { tab: tab(), project: safe(project), drawing: safe(drawing), kpm: safe(kpm), voltum: safe(voltum), wizard: safe(wizard), calcs: safe(calcs),
      rules: window.TS && TS.rules || null };
    const j = JSON.stringify(s); if (j === last) return; last = j;
    try { localStorage.setItem(KEY, JSON.stringify(Object.assign({ at: new Date().toISOString() }, s))); } catch (e) { }
  }
  setInterval(snap, 2000);
  window.addEventListener('pagehide', snap);
  document.addEventListener('visibilitychange', () => { if (document.hidden) snap(); });

  // ассистент мог поменять рабочий вариант в другой вкладке — подхватить без перезаписи
  window.addEventListener('storage', e => { if (e.key === 'maytoni_project_v1' && window.PROJECT) PROJECT.restore(); });
  window.TOOLS_STATE = { snap };
})();
