// Vercel: картинки образцов игры «Найди похожий» с сайтов других производителей (data/ext-refs.json).
// Сайты часто не отдают картинки на чужие страницы (защита от хотлинка) — берём их сервером. Только перечисленные хосты и только изображения.
const HOSTS = ['odeonlightrussia.ru', 'crystallux.ru', 'loftdesigne.ru', 'lampsshop.ru', 'arlight.ru'];
export async function GET(req) {
  const u = new URL(req.url).searchParams.get('u') || '';
  let t; try { t = new URL(u); } catch (e) { return new Response('bad url', { status: 400 }); }
  if (t.protocol !== 'https:' || !HOSTS.some(h => t.hostname === h || t.hostname.endsWith('.' + h))) return new Response('forbidden', { status: 403 });
  const r = await fetch(t.href, { headers: { 'user-agent': 'Mozilla/5.0 (maytoni-komplektator)', referer: t.origin + '/' } });
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\//.test(ct)) return new Response('upstream ' + r.status, { status: r.ok ? 415 : r.status });
  return new Response(r.body, { status: 200, headers: { 'content-type': ct, 'cache-control': 'public, max-age=86400, s-maxage=2592000', 'access-control-allow-origin': '*' } });
}
