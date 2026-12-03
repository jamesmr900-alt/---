// Vercel: рейтинг игры «Найди похожий» — участники, баллы, проценты «ответили так же», Match.
// Хранилище — тот же Upstash Redis, что и /api/learn (UPSTASH_REDIS_REST_URL/TOKEN или KV_REST_API_URL/TOKEN).
// Ключи:  g:nick  hash  ник(нижний регистр) → {"nick","name"}
//         g:ans:<образец>  hash  ник → выбор (артикул Maytoni или "-" = «ни один не похож»)
//         g:usr:<ник>      hash  образец → выбор
//         g:lb, g:lb:<день>  zset  ник → баллы;   g:cnt, g:cnt:<день>  hash  ник → число ответов
// Баллы: выбор из 4 — 1, свой вариант — 3, «ни один» — 0; +2, если ответили ≥3 других и больше половины из них выбрали то же.
// Один образец засчитывается человеку один раз (первый ответ).
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'content-type': 'application/json' };
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: cors });
const pipe = async cmds => {
  if (!cmds.length) return [];
  const r = await fetch(URL_ + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('redis ' + r.status);
  return (await r.json()).map(x => x.result);
};
const day = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' });   // 2026-12-03 по Москве
const key = s => String(s || '').trim().toLowerCase().slice(0, 24);
const pairs = a => { const o = {}; for (let i = 0; a && i < a.length; i += 2) o[a[i]] = a[i + 1]; return o; };
const NICK = /^[A-Za-zА-Яа-яЁё0-9_.\- ]{2,24}$/, NAME = /^[A-Za-zА-Яа-яЁё\-' ]{2,40}$/;

async function profiles(nicks) {
  if (!nicks.length) return {};
  const [raw] = await pipe([['HMGET', 'g:nick', ...nicks]]);
  const o = {}; nicks.forEach((n, i) => { try { o[n] = JSON.parse(raw[i]); } catch (e) { o[n] = { nick: n, name: '' }; } }); return o;
}
async function board(z, c, me) {
  const [top, rank, myScore] = await pipe([['ZREVRANGE', z, 0, 9, 'WITHSCORES'], ['ZREVRANK', z, me || '~'], ['ZSCORE', z, me || '~']]);
  const ids = []; for (let i = 0; i < top.length; i += 2) ids.push(top[i]);
  const all = [...new Set([...ids, ...(me ? [me] : [])])];
  const [cnt] = all.length ? await pipe([['HMGET', c, ...all]]) : [[]];
  const cn = {}; all.forEach((n, i) => cn[n] = +cnt[i] || 0);
  const pr = await profiles(all);
  const row = (n, s, place) => ({ place, nick: pr[n].nick, name: pr[n].name, points: +s, answers: cn[n], me: n === me });
  return { top: ids.map((n, i) => row(n, top[i * 2 + 1], i + 1)), me: me && rank != null ? row(me, myScore, rank + 1) : null };
}

export async function OPTIONS() { return new Response(null, { headers: cors }); }

export async function GET(req) {
  if (!URL_ || !TOKEN) return J({ storage: false });
  const q = new URL(req.url).searchParams, me = key(q.get('nick'));
  try {
    if (q.get('op') === 'done') {    // какие из образцов (набор дня) человек уже оценил — прогресс не теряется при смене устройства / очистке браузера
      const refs = String(q.get('refs') || '').split(',').filter(Boolean).slice(0, 40);
      if (!me || !refs.length) return J({ done: [] });
      const [v] = await pipe([['HMGET', 'g:usr:' + me, ...refs]]);
      return J({ done: refs.filter((r, i) => v[i] != null) });
    }
    if (q.get('op') === 'match') {
      if (!me) return J({ match: [] });
      const [mine] = await pipe([['HGETALL', 'g:usr:' + me]]);
      const M = pairs(mine), refs = Object.keys(M).slice(-1500), T = {};
      for (let i = 0; i < refs.length; i += 200) {
        const res = await pipe(refs.slice(i, i + 200).map(r => ['HGETALL', 'g:ans:' + r]));
        res.forEach((a, j) => { const ref = refs[i + j], P = pairs(a); for (const n in P) { if (n === me) continue; const t = T[n] || (T[n] = [0, 0]); t[0]++; if (P[n] === M[ref]) t[1]++; } });
      }
      const L = Object.entries(T).filter(([, t]) => t[0] >= 10).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0] || b[1][0] - a[1][0]).slice(0, 3);
      const pr = await profiles(L.map(x => x[0]));
      return J({ mine: refs.length, match: L.map(([n, t]) => ({ nick: pr[n].nick, name: pr[n].name, common: t[0], same: t[1], pct: Math.round(t[1] * 100 / t[0]) })) });
    }
    const d = day();
    const [today, all] = await Promise.all([board('g:lb:' + d, 'g:cnt:' + d, me), board('g:lb', 'g:cnt', me)]);
    return J({ day: d, today, all });
  } catch (e) { return J({ error: e.message }, 502); }
}

export async function POST(req) {
  if (!URL_ || !TOKEN) return J({ ok: false, storage: false }, 501);
  let b; try { b = await req.json(); } catch (e) { return J({ ok: false }, 400); }
  try {
    if (b.op === 'reg') {      // ник уникален; тот же ник + то же имя — вход с другого устройства
      const nick = String(b.nick || '').trim(), name = String(b.name || '').trim().replace(/\s+/g, ' ');
      if (!NICK.test(nick) || !NAME.test(name) || name.split(' ').length < 2) return J({ ok: false, error: 'Нужны имя, фамилия и ник (2–24 знака)' }, 400);
      const k = key(nick), [set] = await pipe([['HSETNX', 'g:nick', k, JSON.stringify({ nick, name })]]);
      if (!set) { const [cur] = await pipe([['HGET', 'g:nick', k]]); const c = JSON.parse(cur); if (c.name.toLowerCase() !== name.toLowerCase()) return J({ ok: false, error: `Ник «${c.nick}» уже занят — придумайте другой` }, 409); return J({ ok: true, nick: c.nick, name: c.name, back: true }); }
      return J({ ok: true, nick, name });
    }
    if (b.op === 'ans') {
      const me = key(b.nick), ref = String(b.ref || '').slice(0, 80), none = !b.choice || b.choice === '-', choice = none ? '-' : String(b.choice).slice(0, 40);
      if (!me || !ref) return J({ ok: false }, 400);
      const d = day(), [prof, prev, others] = await pipe([['HGET', 'g:nick', me], ['HGET', 'g:usr:' + me, ref], ['HGETALL', 'g:ans:' + ref]]);
      if (!prof) return J({ ok: false, error: 'Сначала представьтесь' }, 403);
      const O = pairs(others); delete O[me];
      const n = Object.keys(O).length, same = Object.values(O).filter(v => v === choice).length;
      if (prev != null) return J({ ok: true, repeat: true, points: 0, others: n, same });
      const base = none ? 0 : b.own ? 3 : 1, bonus = !none && n >= 3 && same / n > 0.5 ? 2 : 0, pts = base + bonus;
      const cmds = [['HSET', 'g:ans:' + ref, me, choice], ['HSET', 'g:usr:' + me, ref, choice], ['HINCRBY', 'g:cnt', me, 1], ['HINCRBY', 'g:cnt:' + d, me, 1], ['EXPIRE', 'g:cnt:' + d, 172800],
        ['ZINCRBY', 'g:lb', pts, me], ['ZINCRBY', 'g:lb:' + d, pts, me], ['EXPIRE', 'g:lb:' + d, 172800]];
      const res = await pipe(cmds);
      return J({ ok: true, points: pts, base, bonus, others: n, same, total: +res[5] });
    }
    return J({ ok: false }, 400);
  } catch (e) { return J({ ok: false, error: e.message }, 502); }
}
