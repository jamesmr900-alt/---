// Vercel: прокси к медиабанку Maytoni (media.maytoni.ru) — фото, чертежи, IES/LDT для страниц сайта (canvas, светорасчёт).
// Медиабанк не отдаёт CORS-заголовки, поэтому браузер не может читать файлы напрямую. Только этот хост, только чтение.
export async function GET(req) {
  const u = new URL(req.url).searchParams.get('u') || '';
  let t; try { t = new URL(u); } catch (e) { return new Response('bad url', { status: 400 }); }
  if (t.hostname !== 'media.maytoni.ru' || !/^\/(thumb|low|high|raw)\//.test(t.pathname)) return new Response('forbidden', { status: 403 });
  if (/^\/raw\//.test(t.pathname) && !/\.(ies|ldt|csv|pdf|jpg|jpeg|png)$/i.test(t.pathname)) return new Response('only previews, IES/LDT, CSV, PDF', { status: 403 });
  let r = await fetch(t.href, { headers: { 'user-agent': 'maytoni-komplektator' } });
  for (let k = 0; k < 3 && r.status >= 500; k++) { await new Promise(ok => setTimeout(ok, 1500)); r = await fetch(t.href, { headers: { 'user-agent': 'maytoni-komplektator' } }); }   // превью генерируется по запросу — первый ответ бывает 502
  if (!r.ok) return new Response('upstream ' + r.status, { status: r.status });
  const h = new Headers({ 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=86400, s-maxage=2592000', 'content-type': r.headers.get('content-type') || 'application/octet-stream' });
  return new Response(r.body, { status: 200, headers: h });
}
