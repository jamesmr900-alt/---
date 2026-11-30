"""Дополняет data/catalog.json полями лент и профилей из прайса Ledstrip (без полной пересборки):
led — светодиодов на метр, ledt — тип светодиодов, mw — макс. ширина ленты для профиля (ширина монтажной площадки).
Запуск: python scripts/augment_ledstrip.py <Ledstrip_2026_NEW.xlsx> [maytoni_catalog.xlsx]"""
import sys, json, re, openpyxl
cat = json.load(open('data/catalog.json')); by = {x['a']: x for x in cat}
wb = openpyxl.load_workbook(sys.argv[1], read_only=True); hdr = None; n = 0
for r in wb.worksheets[0].iter_rows(values_only=True):
    if r and 'Артикул' in r: hdr = list(r); continue
    if not hdr or not r or not r[0]: continue
    d = dict(zip(hdr, r)); x = by.get(str(d['Артикул']).strip())
    if not x: continue
    def num(v):
        m = re.search(r'\d+(?:[.,]\d+)?', str(v or '')); return float(m.group().replace(',', '.')) if m and str(v).strip() not in ('-', '—') else None
    led = num(d.get('Количество LED')); mw = num(d.get('Максимальная Ширина Светодиодной Ленты')); t = str(d.get('Тип Светодиодов') or '').strip()
    if '+' in str(d.get('Количество LED') or ''): led = sum(float(v) for v in re.findall(r'\d+', str(d['Количество LED'])))
    if led: x['led'] = led
    if mw: x['mw'] = mw
    if t and t not in ('-', '—'): x['ledt'] = t
    n += 1
# светодиодов на метр из строки каталога «60 шт/м», если в прайсе нет (только однозначные)
if len(sys.argv) > 2:
    wc = openpyxl.load_workbook(sys.argv[2], read_only=True)['Каталог']
    for r in wc.iter_rows(min_row=2, values_only=True):
        x = by.get(str(r[0])); 
        if not x or x.get('led') or x.get('g') != 'Ledstrip': continue
        v = set(re.findall(r'(\d{2,3})\s*шт/м', str(r[17] or '')))
        if len(v) == 1: x['led'] = float(v.pop())
json.dump(cat, open('data/catalog.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('rows', n, 'led', sum(1 for x in cat if x.get('led')), 'mw', sum(1 for x in cat if x.get('mw')))
