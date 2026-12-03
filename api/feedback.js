// Vercel: обратная связь без ИИ.
//  kind=report — жалобы пользователей на ошибки (кнопка «⚑ Сообщить об ошибке» у Барсика): текст + снимок состояния страницы.
//  kind=ex     — примеры «это значок / это не значок» из «По чертежу», подтверждённые передачей в «ЭУИ Voltum» / «КП Maytoni».
// Хранилище — тот же Upstash Redis, что у игры (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN или KV_REST_API_*).
// Чтение жалоб: GET /api/feedback?kind=report[&key=FEEDBACK_KEY] — если в Vercel задан FEEDBACK_KEY, без ключа жалобы не отдаются.
// Отметить жалобу разобранной: POST {kind:'resolve', id, note, key}.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const RKEY = 'maytoni:reports', XKEY = 'maytoni:drw_ex', DKEY = 'maytoni:reports_done', ADMIN = process.env.FEEDBACK_KEY || '';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'content-type': 'application/json; charset=utf-8' };
const J = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: Object.assign({}, cors, h) });
const redis = async (...cmd) => {
  const r = await fetch(URL_, { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('redis ' + r.status); return (await r.json()).result;
};
const s = (v, n) => String(v ?? '').slice(0, n);
const parse = L => L.map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
function cleanEx(e, base) {
  const v = (Array.isArray(e.v) ? e.v : []).slice(0, 256).map(x => Math.max(-1000, Math.min(1000, Math.round(+x || 0))));
  if (v.length !== 256) return null;
  return { t: base.t, v, w: Math.round(+e.w || 0), h: Math.round(+e.h || 0), pos: e.pos ? 1 : 0, lbl: s(e.lbl, 80), sk: s(e.sk, 8), f: s(e.f || base.f, 120), pg: +e.pg || +base.pg || 0, who: s(base.who, 40) || undefined };
}
export async function OPTIONS() { return new Response(null, { headers: cors }); }
export async function GET(req) {
  const q = new URL(req.url).searchParams, kind = q.get('kind') || 'ex';
  if (!URL_ || !TOKEN) return J({ items: [], storage: false });
  try {
    if (kind === 'report') {
      if (ADMIN && q.get('key') !== ADMIN) return J({ error: 'нужен ключ: ?key=…' }, 403);
      const [L, done] = await Promise.all([redis('LRANGE', RKEY, 0, 999), redis('HGETALL', DKEY)]);
      const D = {}; for (let i = 0; i + 1 < (done || []).length; i += 2) D[done[i]] = done[i + 1];
      const items = parse(L).map(r => Object.assign(r, D[r.id] ? { done: D[r.id] } : {}));
      return J({ items: q.get('open') ? items.filter(r => !r.done) : items, storage: true, total: items.length, open: items.filter(r => !r.done).length });
    }
    const L = await redis('LRANGE', XKEY, 0, 4999);
    return J({ items: parse(L), storage: true }, 200, { 'cache-control': 'max-age=120' });
  } catch (e) { return J({ items: [], error: e.message }); }
}
export async function POST(req) {
  if (!URL_ || !TOKEN) return J({ ok: false, storage: false }, 501);
  let e; try { e = await req.json(); } catch (er) { return J({ ok: false }, 400); }
  try {
    if (e.kind === 'report') {
      const text = s(e.text, 4000).trim(); if (text.length < 3) return J({ ok: false, error: 'пустая жалоба' }, 400);
      const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), text, who: s(e.who, 60) || undefined, page: s(e.page, 200), tab: s(e.tab, 40), ctx: s(typeof e.ctx === 'string' ? e.ctx : JSON.stringify(e.ctx || {}), 30000), ua: s(req.headers.get('user-agent'), 160) };
      await redis('LPUSH', RKEY, JSON.stringify(r)); await redis('LTRIM', RKEY, 0, 4999);
      return J({ ok: true, id: r.id });
    }
    if (e.kind === 'ex') {
      const base = { t: Date.now(), f: e.f, pg: e.pg, who: e.who }, items = (Array.isArray(e.items) ? e.items : []).slice(0, 300).map(x => cleanEx(x, base)).filter(Boolean);
      if (!items.length) return J({ ok: false }, 400);
      await redis('LPUSH', XKEY, ...items.map(x => JSON.stringify(x))); await redis('LTRIM', XKEY, 0, 19999);
      return J({ ok: true, n: items.length });
    }
    if (e.kind === 'resolve') {
      if (ADMIN && e.key !== ADMIN) return J({ ok: false, error: 'нужен ключ' }, 403);
      await redis('HSET', DKEY, s(e.id, 40), s(e.note || 'разобрано', 300)); return J({ ok: true });
    }
    return J({ ok: false, error: 'kind' }, 400);
  } catch (er) { return J({ ok: false, error: er.message }, 502); }
}
