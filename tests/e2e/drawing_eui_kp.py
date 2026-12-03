"""Лист ЭУИ → «По чертежу» → «ЭУИ Voltum» → артикулы; сверка с КП комплектатора.
python tests/e2e/drawing_eui_kp.py <pdf> <лист> <цвет 08|04…> <kp.json {артикул: кол-во}> [JS до поиска, напр. область]"""
import asyncio, sys, json, collections
from playwright.async_api import async_playwright
PDF, PAGE, COL, KP = sys.argv[1:5]; PRE = sys.argv[5] if len(sys.argv) > 5 else ''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1500, 'height': 1000})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8790/tools.html#drw'); await pg.wait_for_function('window.DRAWING && window.VOLTUM && VOLTUM.catalog', timeout=30000)
        await pg.evaluate("localStorage.setItem('maytoni_help_v1', JSON.stringify({off:true}))")
        await pg.set_input_files('#dPdf', PDF)
        await pg.wait_for_function("/Листов:|Не удалось/.test(document.querySelector('#dMsg').textContent)", timeout=300000)
        await pg.select_option('#dPage', PAGE); await pg.click('#dOpen')
        await pg.wait_for_function("/Лист \\d+:|Не удалось/.test(document.querySelector('#dMsg').textContent)", timeout=300000)
        print(await pg.inner_text('#dMsg'))
        if PRE: print('PRE', await pg.evaluate(PRE))
        await pg.click('#dFind')
        await pg.wait_for_function("/Найдено значков|Найдено по маркам|не удался/.test(document.querySelector('#dMsg').textContent)", timeout=600000)
        print('MSG', (await pg.inner_text('#dMsg'))[:300])
        print(await pg.evaluate("DRAWING.st.samples.map((s,i)=>(s.on?'':'[off]')+(s.mark?s.mark+' ':'')+s.label.slice(0,30)+' ['+s.vid+(s.posts>1?' ×'+s.posts+'п':'')+']: '+DRAWING.st.dets.filter(d=>d.ti===i&&!d.off).length+(s.qty!=null?'/'+s.qty:'')).join('\\n')"))
        print('rooms', await pg.evaluate("DRAWING.st.rooms.map(r=>r.name).join(', ')"))
        if not await pg.query_selector('#dToV'): print('no dToV'); await b.close(); return
        await pg.click('#dToV'); await pg.wait_for_timeout(500)
        print('frames', await pg.evaluate("JSON.stringify(VOLTUM.frames)"))
        await pg.select_option('#vSer', 'S70'); await pg.evaluate("document.querySelector('#vSer').dispatchEvent(new Event('change'))")
        await pg.select_option('#vCol', COL); await pg.evaluate("document.querySelector('#vCol').dispatchEvent(new Event('change'))")
        try: await pg.select_option('#vFrCol', COL)
        except Exception as e: print('frcol', e)
        await pg.click('#vGo'); await pg.wait_for_timeout(500)
        rows = await pg.evaluate("[...document.querySelectorAll('#vOut table tr')].slice(1).map(tr=>[...tr.cells].map(c=>c.textContent.trim()))")
        warn = await pg.evaluate("[...document.querySelectorAll('#vOut li, #vOut .warn')].map(x=>x.textContent).slice(0,12)")
        got = collections.Counter(); room = ''
        for r in rows:
            if len(r) < 4 or not r[1].startswith('VL'): continue
            got[r[1]] += int(r[3])
        kp = json.load(open(KP)); keys = sorted(set(kp) | set(got))
        ok = 0
        for k in keys:
            mark = '✓' if kp.get(k, 0) == got.get(k, 0) else '✗'; ok += mark == '✓'
            print(f'{mark} {k}: сайт {got.get(k,0)} / КП {kp.get(k,0)}')
        print(f'СОВПАЛО {ok}/{len(keys)}; изделий сайт {sum(got.values())} / КП {sum(kp.values())}')
        print('warn', warn); print('errs', errs[:3]); await b.close()
asyncio.run(main())
