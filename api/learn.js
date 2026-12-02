// Vercel: общая память выборов аналогов (кнопка «Выбрать» в коллаже Барсика) — чтобы все пользователи сайта учили одного Барсика.
// Хранилище — Upstash Redis / Vercel KV (REST). Переменные окружения проекта Vercel:
//   UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN   (или KV_REST_API_URL + KV_REST_API_TOKEN — так их называет Vercel KV)
// Без них GET отдаёт пустой список, POST — 501: выборы тогда помнит только браузер пользователя.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = 'maytoni:analog_picks';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'content-type': 'application/json' };
const redis = async (...cmd) => {
  const r = await fetch(URL_, { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('redis ' + r.status); return (await r.json()).result;
};
const clean = e => {     // только ожидаемые поля и разумные длины — данные от посетителей
  const s = (v, n) => String(v ?? '').slice(0, n), arr = (v, n, m) => (Array.isArray(v) ? v : []).slice(0, n).map(x => s(x, m));
  return { t: Date.now(), ref: s(e.ref, 200), kind: s(e.kind, 40), toks: arr(e.toks, 20, 30), shown: arr(e.shown, 6, 40), chosen: e.chosen ? s(e.chosen, 40) : undefined, refArt: e.refArt ? s(e.refArt, 40) : undefined, src: e.src ? s(e.src, 10) : undefined, own: e.own ? true : undefined, pos: +e.pos || undefined, none: e.none ? true : undefined };
};
export async function OPTIONS() { return new Response(null, { headers: cors }); }
export async function GET() {
  if (!URL_ || !TOKEN) return new Response(JSON.stringify({ picks: [], storage: false }), { headers: cors });
  try { const L = await redis('LRANGE', KEY, 0, 4999); return new Response(JSON.stringify({ picks: L.map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean), storage: true }), { headers: Object.assign({ 'cache-control': 'max-age=60' }, cors) }); }
  catch (e) { return new Response(JSON.stringify({ picks: [], error: e.message }), { headers: cors }); }
}
export async function POST(req) {
  if (!URL_ || !TOKEN) return new Response(JSON.stringify({ ok: false, storage: false }), { status: 501, headers: cors });
  let e; try { e = await req.json(); } catch (er) { return new Response('{"ok":false}', { status: 400, headers: cors }); }
  const ev = clean(e); if (!ev.shown.length || (!ev.chosen && !ev.none)) return new Response('{"ok":false}', { status: 400, headers: cors });
  try { await redis('LPUSH', KEY, JSON.stringify(ev)); await redis('LTRIM', KEY, 0, 49999); return new Response('{"ok":true}', { headers: cors }); }
  catch (er) { return new Response(JSON.stringify({ ok: false, error: er.message }), { status: 502, headers: cors }); }
}
