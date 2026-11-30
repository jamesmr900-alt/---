/* Окно «Форма трека»: рисунок формы и поля длин у каждой стороны. Формы — по возможностям системы
   (углы, Т, крест, круглые шинопроводы). TRACKSHAPE.open({system, value}) → Promise<{shape, sides, count, text} | null>. */
(function () {
  'use strict';
  const SHAPES = [
    { id: 'линия', need: () => true, sides: ['длина'] },
    { id: 'Г', need: c => c.L, sides: ['вертикаль', 'низ'] },
    { id: 'П', need: c => c.L, sides: ['левая', 'верх', 'правая'] },
    { id: 'прямоугольник', need: c => c.L, sides: ['верх и низ', 'бока'] },
    { id: 'Т', need: c => c.T, sides: ['левая часть', 'правая часть', 'ножка'] },
    { id: 'крест', need: c => c.X, sides: ['верх', 'право', 'низ', 'лево'] },
    { id: 'круг', need: c => c.circles.length, sides: ['диаметр, мм'] },
  ];
  const WHY = { 'Г': 'нет угловых коннекторов', 'П': 'нет угловых коннекторов', 'прямоугольник': 'нет угловых коннекторов', 'Т': 'нет Т-коннектора', 'крест': 'нет X-коннектора — соберите «Т» и отдельную линию', 'круг': 'нет круглых шинопроводов' };
  // рисунок: линии в координатах 0..300 × 0..220 и позиции полей (по индексу стороны)
  const GEO = {
    'линия': { p: ['M30 110H270'], in: [[150, 80]] },
    'Г': { p: ['M60 30V190H260'], in: [[20, 105], [160, 200]] },
    'П': { p: ['M50 190V30H250V190'], in: [[10, 110], [150, 0], [262, 110]] },
    'прямоугольник': { p: ['M50 40H250V180H50Z'], in: [[150, 6], [6, 110]] },
    'Т': { p: ['M30 40H270', 'M150 40V200'], in: [[80, 8], [220, 8], [168, 130]] },
    'крест': { p: ['M150 10V210', 'M30 110H270'], in: [[168, 30], [232, 80], [168, 170], [40, 80]] },
    'круг': { p: ['M150 30A80 80 0 1 1 149.9 30Z'], in: [[150, 104]] },
  };
  let css = false;
  function addCss() {
    if (css) return; css = true; const st = document.createElement('style');
    st.textContent = `.tsh-ov{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9500;display:flex;align-items:center;justify-content:center}
.tsh{background:#fff;border-radius:14px;padding:16px 18px;width:min(560px,94vw);box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px}
.tsh h3{margin:0 0 8px;font-size:17px}.tsh .shp{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.tsh .shp button{padding:6px 10px;border:1px solid #ccc;border-radius:8px;background:#fff;cursor:pointer}.tsh .shp button.on{background:#111;color:#fff;border-color:#111}
.tsh .shp button:disabled{opacity:.4;cursor:not-allowed}
.tsh .pic{position:relative;width:300px;height:230px;margin:0 auto 8px}.tsh .pic input{position:absolute;width:64px;transform:translate(-50%,0);padding:3px 4px;border:1px solid #888;border-radius:6px;text-align:center;font-size:14px;background:#fffbe6}
.tsh .pic select{position:absolute;transform:translate(-50%,0)}.tsh .mute{color:#777;font-size:12px}.tsh .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}`;
    document.head.appendChild(st);
  }
  function open(o = {}) {
    addCss();
    const caps = window.KITS && o.system ? KITS.trackCaps(o.system) : { L: true, T: true, X: true, circles: [] };
    const v0 = o.value || {}; let shape = v0.shape && SHAPES.find(s => s.id === v0.shape && s.need(caps)) ? v0.shape : 'линия';
    let vals = Object.assign({}, (v0.shape === shape ? v0.sides || [] : []));
    return new Promise(done => {
      const ov = document.createElement('div'); ov.className = 'tsh-ov';
      ov.innerHTML = `<div class="tsh" role="dialog"><h3>Форма трека</h3><div class="mute" style="margin-bottom:8px">${o.system ? 'Система: ' + o.system.replace(/^.*трековая система\s*/i, '') + '. ' : ''}Длины сторон — в метрах, от оси коннектора.</div>
        <div class="shp"></div><div class="pic"></div>
        <div class="row" style="margin:4px 0 10px"><label>Таких отдельных линий <input type="number" min="1" value="${+v0.count || 1}" class="tcnt" style="width:60px"></label><span class="mute tinfo"></span></div>
        <div class="row" style="justify-content:flex-end"><button class="b ghost sm tno">Отмена</button><button class="b sm tok">Сохранить</button></div></div>`;
      document.body.appendChild(ov);
      const $ = s => ov.querySelector(s);
      function drawShapes() {
        $('.shp').innerHTML = SHAPES.map(s => { const ok = s.need(caps); return `<button data-s="${s.id}" class="${s.id === shape ? 'on' : ''}" ${ok ? '' : 'disabled'} title="${ok ? '' : WHY[s.id] || ''}">${s.id}</button>`; }).join('');
        $('.shp').querySelectorAll('button').forEach(b => b.onclick = () => { if (b.disabled) return; read(); shape = b.dataset.s; vals = []; drawShapes(); drawPic(); });
      }
      function read() { $('.pic').querySelectorAll('[data-i]').forEach(i => { vals[+i.dataset.i] = i.value; }); }
      function drawPic() {
        const g = GEO[shape], sh = SHAPES.find(s => s.id === shape);
        let h = `<svg width="300" height="230" viewBox="0 0 300 230">${g.p.map(d => `<path d="${d}" fill="none" stroke="#222" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`;
        if (shape === 'круг') h += `<select data-i="0" style="left:150px;top:104px">${caps.circles.map(d => `<option value="${d}" ${+vals[0] === d ? 'selected' : ''}>Ø ${d} мм</option>`).join('')}</select>`;
        else h += g.in.map(([x, y], i) => `<input data-i="${i}" style="left:${x}px;top:${y}px" placeholder="${sh.sides[i]}" title="${sh.sides[i]}, м" value="${vals[i] || ''}" inputmode="decimal">`).join('');
        $('.pic').innerHTML = h;
        $('.tinfo').textContent = shape === 'крест' ? 'X-коннектор в центре' : shape === 'Т' ? 'Т-коннектор: перекладина из двух частей + ножка' : shape === 'круг' ? 'круглый шинопровод системы' : caps.radiusCorner && shape !== 'линия' ? 'углы — радиусными коннекторами' : '';
        const f = $('.pic').querySelector('input'); if (f) f.focus();
      }
      drawShapes(); drawPic();
      const close = v => { ov.remove(); document.removeEventListener('keydown', key); done(v); };
      const key = e => { if (e.key === 'Escape') close(null); if (e.key === 'Enter') $('.tok').click(); };
      document.addEventListener('keydown', key);
      $('.tno').onclick = () => close(null);
      ov.addEventListener('mousedown', e => { if (e.target === ov) close(null); });
      $('.tok').onclick = () => {
        read(); const sh = SHAPES.find(s => s.id === shape), n = shape === 'круг' ? 1 : sh.sides.length;
        const sides = Array.from({ length: n }, (_, i) => parseFloat(String(vals[i] || '').replace(',', '.')) || 0);
        if (sides.some(v => !(v > 0))) { $('.pic').querySelectorAll('input').forEach(i => { if (!(parseFloat(i.value.replace(',', '.')) > 0)) i.style.borderColor = '#d00'; }); return; }
        const count = Math.max(1, Math.round(+$('.tcnt').value || 1));
        close({ shape, sides, count, text: label({ shape, sides, count }) });
      };
    });
  }
  function label(v) {
    if (!v || !v.shape) return '';
    const s = v.shape === 'круг' ? `круг Ø${v.sides[0]} мм` : `${v.shape} ${v.sides.map(x => String(x).replace('.', ',')).join(' + ')} м`;
    return (v.count > 1 ? v.count + ' × ' : '') + s;
  }
  window.TRACKSHAPE = { open, label };
})();
