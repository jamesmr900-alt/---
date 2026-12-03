/* Обратная связь без ИИ: жалобы пользователей и примеры «значок / не значок» для «По чертежу».
   Сайт — /api/feedback (Upstash Redis), артефакт claude.ai — база db (коллекции reports, drwex). Копия жалоб — в localStorage. */
(function () {
  'use strict';
  const ART = !/vercel\.app$|^localhost$|^127\.|^$/.test(location.hostname);
  async function db() { try { return window.claude && claude.use ? await claude.use('db') : null; } catch (e) { return null; } }
  const who = () => { try { const u = JSON.parse(localStorage.getItem('maytoni_game_user')); return u && (u.nick || [u.first, u.last].filter(Boolean).join(' ')) || ''; } catch (e) { return ''; } };
  const tabNow = () => (location.hash || '').slice(1) || (document.querySelector('section[data-p]:not([hidden])') || {}).dataset?.p || '';

  /** Снимок того, что видит пользователь: вкладка, файл и лист «По чертежу», найденное, КП, последние сообщения Барсика (без вложений). */
  let context = function () {
    const c = { url: location.pathname + location.hash, tab: tabNow(), t: new Date().toISOString() };
    try { const D = window.DRAWING && DRAWING.st; if (D && D.cv) c.drawing = { file: D.fileName, page: D.page, mode: D.mode, samples: (D.samples || []).map((s, i) => ({ label: s.label.slice(0, 60), kind: s.kind, on: s.on, n: (D.dets || []).filter(d => d.ti === i).length, qty: s.qty })), rooms: (D.rooms || []).length, textDropped: D.textDropped || 0, learnDropped: D.learnDropped || 0 }; } catch (e) { }
    try { const k = MTUI.kp.get(); c.kp = { title: k.title, rows: k.rows.slice(0, 80).map(r => [r.room, r.a, r.qty]) }; } catch (e) { }
    try { const h = JSON.parse(localStorage.getItem('maytoni_chat_tools_v1') || localStorage.getItem('maytoni_chat_v1') || 'null');
      if (h && h.history) c.chat = h.history.slice(-8).map(m => ({ role: m.role, text: (typeof m.content === 'string' ? m.content : m.content.filter(b => b.type === 'text').map(b => b.text).join(' ')).slice(0, 1200) })); } catch (e) { }
    try { const s = localStorage.getItem('maytoni_tools_state_v1'); if (s) c.tools = s.slice(0, 12000); } catch (e) { }
    return c;
  }
  async function report(text) {
    const r = { kind: 'report', text: String(text || '').slice(0, 4000), who: who(), page: location.pathname, tab: tabNow(), ctx: JSON.stringify(context()).slice(0, 30000), t: Date.now() };
    try { const L = JSON.parse(localStorage.getItem('maytoni_reports_v1') || '[]'); L.push({ t: r.t, text: r.text }); localStorage.setItem('maytoni_reports_v1', JSON.stringify(L.slice(-50))); } catch (e) { }
    const d = await db();
    if (d) { await d.collection('reports').add(Object.assign({}, r, { kind: undefined })); return { ok: true, where: 'артефакт' }; }
    if (ART) return { ok: false, error: 'нет хранилища' };
    const res = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r) });
    const j = await res.json().catch(() => ({})); if (!res.ok || !j.ok) throw new Error(j.error || ('сервер ' + res.status)); return { ok: true, id: j.id, where: 'сайт' };
  }
  /** Примеры значков: [{v:256 чисел, w, h, pos, lbl, sk}] + файл и лист. */
  async function learn(items, meta = {}) {
    if (!items.length) return 0;
    const body = { kind: 'ex', items, f: meta.f || '', pg: meta.pg || 0, who: who() };
    const d = await db();
    if (d) { const t = Date.now(); for (const x of items) { try { await d.collection('drwex').add(Object.assign({ t, f: body.f, pg: body.pg, who: body.who }, x)); } catch (e) { } } EX && EX.push(...items.map(x => Object.assign({ t, f: body.f }, x))); return items.length; }
    if (ART) return 0;
    try { const r = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (r.ok) { EX && EX.push(...items.map(x => Object.assign({ t: Date.now(), f: body.f }, x))); return items.length; } } catch (e) { }
    return 0;
  }
  let EX = null, exP = null;
  function examples() {
    if (exP) return exP;
    exP = (async () => {
      const out = [], d = await db();
      if (d) { try { const s = await Promise.race([d.collection('drwex').orderBy('t', 'desc').limit(3000).get(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]); s.docs.forEach(x => out.push(x.data())); } catch (e) { } }
      else if (!ART) { try { const r = await fetch('/api/feedback?kind=ex'); if (r.ok) (await r.json()).items.forEach(x => out.push(x)); } catch (e) { } }
      EX = out.filter(x => Array.isArray(x.v) && x.v.length === 256); return EX;
    })();
    return exP;
  }
  /** Окно «Сообщить об ошибке»: просто текст в базу, без запроса к ИИ. */
  function openForm(prefill) {
    let w = document.getElementById('fbBox');
    if (!w) {
      const css = document.createElement('style');
      css.textContent = `#fbBox[hidden]{display:none!important}
#fbBox{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center}
#fbBox .fb{background:#fff;border-radius:14px;box-shadow:0 12px 44px rgba(0,0,0,.3);width:min(520px,calc(100vw - 24px));padding:16px 18px;font-size:14px;color:#222}
#fbBox h3{margin:0 0 6px;font-size:17px}#fbBox textarea{width:100%;box-sizing:border-box;min-height:130px;font:inherit;padding:8px;border:1px solid #ccc;border-radius:8px}
#fbBox .r{display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap}#fbBox .m{color:#777;font-size:12.5px}#fbBox button{font:inherit;padding:7px 14px;border-radius:8px;border:1px solid #17171a;cursor:pointer}
#fbBox .go{background:#17171a;color:#e6c88f}#fbBox .no{background:#fff}`;
      document.head.appendChild(css);
      w = document.createElement('div'); w.id = 'fbBox'; w.hidden = true;
      w.innerHTML = `<div class="fb"><h3>⚑ Сообщить об ошибке</h3><div class="m">Опишите, что делали, что ожидали и что получилось (неверный подбор, не нашёлся значок, ошибка Барсика…). Это не запрос к ИИ: жалоба сохранится в базу, её разберут и исправят.</div>
        <textarea id="fbText" placeholder="Например: лист 13, не нашлись двойные интернет-розетки «ИНТ»; Барсик предложил трек Exility без блоков питания…"></textarea>
        <label class="r m"><input type="checkbox" id="fbCtx" checked> приложить состояние страницы (вкладка, файл и лист чертежа, найденные значки, КП, последние сообщения Барсика)</label>
        <div class="r"><button class="go" id="fbSend">Отправить</button><button class="no" id="fbNo">Отмена</button><span class="m" id="fbMsg"></span></div></div>`;
      document.body.appendChild(w);
      w.onclick = e => { if (e.target === w) w.hidden = true; };
      w.querySelector('#fbNo').onclick = () => { w.hidden = true; };
      w.querySelector('#fbSend').onclick = async () => {
        const t = w.querySelector('#fbText').value.trim(), msg = w.querySelector('#fbMsg'); if (t.length < 3) { msg.textContent = 'Напишите, что не так.'; return; }
        const keep = context; if (!w.querySelector('#fbCtx').checked) context = () => ({ url: location.pathname + location.hash, tab: tabNow() });
        msg.textContent = 'Отправляю…';
        try { const r = await report(t); msg.textContent = r.ok ? 'Спасибо! Жалоба сохранена.' : 'Не удалось сохранить: ' + (r.error || ''); if (r.ok) { w.querySelector('#fbText').value = ''; setTimeout(() => { w.hidden = true; msg.textContent = ''; }, 1400); } }
        catch (e) { msg.textContent = 'Не удалось отправить: ' + e.message; }
        context = keep;
      };
      addEventListener('keydown', e => { if (e.key === 'Escape' && !w.hidden) w.hidden = true; });
    }
    w.hidden = false; if (prefill) w.querySelector('#fbText').value = prefill; setTimeout(() => w.querySelector('#fbText').focus(), 50);
  }
  window.FEEDBACK = { report, learn, examples, context: () => context(), openForm, get loaded() { return EX; } };
})();
