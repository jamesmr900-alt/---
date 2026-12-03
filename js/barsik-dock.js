/* Окошко ассистента «Барсик» внизу страницы «Инструменты»: index.html?embed=1 в iframe (тот же сайт — ассистент видит и правит страницу). */
(function () {
  'use strict';
  const KEY = 'maytoni_dock_v1';
  let st = { open: false, w: 400, h: 600 }; try { Object.assign(st, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
  const css = document.createElement('style');
  css.textContent = `.bd-btn{position:fixed;right:18px;bottom:18px;z-index:9300;display:flex;align-items:center;gap:8px;background:#17171a;color:#e6c88f;border:0;border-radius:26px;padding:11px 16px 11px 12px;font:inherit;font-size:15px;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.28)}
.bd-btn i{font-style:normal;font-size:20px}.bd-btn:hover{background:#2a2a2e}
.bd{position:fixed;right:18px;bottom:18px;z-index:9300;background:#fff;border-radius:14px;box-shadow:0 12px 44px rgba(0,0,0,.3);display:flex;flex-direction:column;overflow:hidden;min-width:300px;min-height:340px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px)}
.bd-h{display:flex;align-items:center;gap:8px;background:#17171a;color:#e6c88f;padding:7px 8px 7px 12px;font-size:14px;cursor:default;user-select:none}
.bd-h b{flex:1}.bd-h button{background:none;border:0;color:#bbb;font-size:16px;cursor:pointer;padding:2px 6px;border-radius:6px}.bd-h button:hover{background:#333;color:#fff}
.bd[hidden],.bd-btn[hidden]{display:none!important}.bd iframe{flex:1;border:0;width:100%}.bd-rs{position:absolute;left:0;top:0;width:14px;height:14px;cursor:nwse-resize;z-index:2}`;
  document.head.appendChild(css);
  const btn = document.createElement('button'); btn.className = 'bd-btn'; btn.id = 'barsikBtn'; btn.innerHTML = '<i>🐱</i>Барсик — спросить'; btn.title = 'Ассистент с ИИ: подскажет, покажет, поправит подбор на этой странице';
  const box = document.createElement('div'); box.className = 'bd'; box.id = 'barsikDock'; box.hidden = true;
  box.innerHTML = `<div class="bd-rs" title="Потяните, чтобы изменить размер"></div><div class="bd-h"><span>🐱</span><b>Барсик · помощник</b><button data-a="bug" title="Сообщить об ошибке (без ИИ — жалоба сохранится в базу и будет разобрана)">⚑</button><button data-a="full" title="Перейти на полную страницу ассистента">⤢</button><button data-a="min" title="Свернуть">—</button></div>`;
  document.body.append(btn, box);
  let frame = null;
  function size() { box.style.width = Math.min(st.w, innerWidth - 24) + 'px'; box.style.height = Math.min(st.h, innerHeight - 24) + 'px'; }
  function open() {
    if (!frame) { frame = document.createElement('iframe'); frame.src = 'index.html?embed=1' + (window.ASSET_V ? '&v=' + window.ASSET_V : ''); frame.title = 'Барсик'; frame.allow = 'fullscreen'; frame.setAttribute('allowfullscreen', ''); box.appendChild(frame); }
    box.hidden = false; btn.hidden = true; st.open = true; save(); size();
    setTimeout(() => { try { frame.contentDocument.querySelector('#inp').focus(); } catch (e) { } }, 300);
  }
  function close() { box.hidden = true; btn.hidden = false; st.open = false; save(); }
  btn.onclick = open;
  box.querySelector('[data-a=min]').onclick = close;
  box.querySelector('[data-a=bug]').onclick = () => window.FEEDBACK && FEEDBACK.openForm();
  box.querySelector('[data-a=full]').onclick = () => { location.href = 'index.html'; };
  // размер — за левый верхний угол
  box.querySelector('.bd-rs').onpointerdown = e => {
    e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, w0 = box.offsetWidth, h0 = box.offsetHeight;
    if (frame) frame.style.pointerEvents = 'none';
    const mv = ev => { st.w = Math.max(300, w0 + x0 - ev.clientX); st.h = Math.max(340, h0 + y0 - ev.clientY); size(); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (frame) frame.style.pointerEvents = ''; save(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  addEventListener('resize', () => { if (!box.hidden) size(); });
  // чертёж или 3D на весь экран — окошко Барсика прячется (и кнопка, и открытое окно), по выходу — возвращается как было
  let hideFs = false, rafQ = 0;
  function fsCheck() { rafQ = 0; const fe = document.fullscreenElement;
    const h = !!((fe && fe !== document.documentElement && fe !== document.body) || document.querySelector('.drw-full, .mt3d-full'));
    if (h === hideFs) return; hideFs = h; btn.style.visibility = box.style.visibility = h ? 'hidden' : ''; }
  const fsQ = () => { if (!rafQ) rafQ = requestAnimationFrame(fsCheck); };
  document.addEventListener('fullscreenchange', fsQ);
  new MutationObserver(fsQ).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  window.BARSIK = { open, close, get frame() { return frame; } };
  if (st.open) open();
})();
