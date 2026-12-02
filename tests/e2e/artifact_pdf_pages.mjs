// Барсик в артефакте: PDF → оглавление + листы по содержанию; pdf_pages → картинки следующим сообщением.
// node tests/e2e/artifact_pdf_pages.mjs <pdf> [maxTools]
import { chromium } from 'playwright';
const PDF = process.argv[2], MAX = +process.argv[3] || 16;
const b = await chromium.launch(); const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.addInitScript(MAX => {
  window.__log = [];
  window.claude = { use: async n => { if (n !== 'sample') return null; let call = 0; const f = async (input, opts) => {
    call++; const last = input[input.length - 1].content;
    window.__log.push({ call, tier: opts.modelTier, images: (opts.images || []).length, tools: opts.tools.length, lastHead: String(last).slice(0, 400) });
    const T = Object.fromEntries(opts.tools.map(t => [t.name, t]));
    const run = (n, a) => T[n] ? T[n].execute(a) : T.more_tools.execute({ tool: n, args: a });
    if (call === 1) {
      const r1 = await run('pdf_pages', { find: 'ЩУО однолинейная' });
      const r2 = await run('pdf_pages', { pages: [25], words: true });
      const r3 = await run('pdf_pages', { pages: [25], region: { x0: 0.2, y0: 0.2, x1: 0.5, y1: 0.5 }, words: true });
      window.__log.push({ r1: r1.slice(0, 600), r2: r2.slice(0, 300), r3: r3.slice(-300) });
      opts.onText({ text: 'Смотрю…' }); return { text: 'Смотрю…', truncated: false };
    }
    opts.onText({ text: 'Готово, вижу ' + (opts.images || []).length + ' картинки' }); return { text: 'Готово', truncated: false }; };
    f.limits = async () => ({ tools: { maxCount: MAX }, images: { maxCount: 8 } }); return f; } };
}, MAX);
await p.goto('http://localhost:8790/index.html'); await p.waitForSelector('#inp'); await p.waitForTimeout(2500);
await p.setInputFiles('#file', PDF); await p.waitForTimeout(500);
await p.fill('#inp', 'Сделай КП подсветки по ЭОМ'); await p.click('#send');
await p.waitForFunction(() => window.__log.filter(x => x.call).length >= 2, null, { timeout: 120000 }).catch(() => console.log('timeout'));
await p.waitForTimeout(800);
console.log(JSON.stringify(await p.evaluate(() => window.__log), null, 1));
console.log(await p.evaluate(() => [...document.querySelectorAll('.msgs > *')].slice(-5).map(e => e.textContent.trim().slice(0, 160))));
await b.close();
