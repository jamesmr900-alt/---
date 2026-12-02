"""Выгрузка каталога другого производителя (собирается в браузере заказчика: см. журнал CONTEXT.md) → data/ext-pool.json — образцы для игры «Найди похожий».
  python3 scripts/import_ext_site.py <выгрузка.json>
Формат выгрузки: {site, items: {slug: {n: название, i: путь картинки, c: категория сайта, d: характеристики}}}.
Образцы без подборки аналогов: варианты в игре подбираются по признакам, дальше учат люди. Курируемые образцы с подборкой — data/ext-refs.json."""
import json, re, sys, hashlib
src = json.load(open(sys.argv[1], encoding='utf-8'))
site = src['site']
IMG = {'odeonlightrussia.ru': 'https://odeonlightrussia.ru/image/cache/catalog/'}[site]
def kind(n, c):
    n = n.lower()
    if re.search(r'уличн|ландшафт|грунтов|прожектор', n): return None
    if re.search(r'трехфазн|трековый|шинопровод', n): return 'трековый'
    if re.search(r'встраиваем', n): return 'встраиваемый'
    if re.search(r'торшер', n) or c == 'torshery': return 'напольный'
    if re.search(r'настольн', n) or c == 'lampy': return 'настольный'
    if re.search(r'бра|настенн|подсветк', n) or c in ('bra-nastennye-svetilniki', 'podsvetki'): return 'настенный'
    if re.search(r'потолочн|спот', n) or c == 'spoty': return 'потолочный'
    if re.search(r'люстр|подвесн|каскад', n) or c == 'ljustry': return 'подвесной'
    return None
try: pool = json.load(open('data/ext-pool.json', encoding='utf-8'))
except FileNotFoundError: pool = []
have = {r['url'] for r in pool} | {r['url'] for r in json.load(open('data/ext-refs.json', encoding='utf-8'))}
add = 0
for slug, x in src['items'].items():
    k = kind(x.get('n', ''), x.get('c'))
    url = f'https://{site}/{slug}'
    if not k or not x.get('i') or url in have: continue
    have.add(url)
    d = re.sub(r'Общая мощность, Вт:\s*', 'мощность ', x.get('d', '')).replace('Стиль:', '').replace('Дизайн:', 'дизайн').strip()
    pool.append({'id': site.split('.')[0] + '-' + hashlib.md5(slug.encode()).hexdigest()[:8], 'site': site, 'name': x['n'].strip(), 'desc': d[:160],
                 'img': IMG + x['i'], 'url': url, 'kind': k, 'seed': []})
    add += 1
json.dump(pool, open('data/ext-pool.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print('добавлено', add, 'всего', len(pool), Counter(r['kind'] for r in pool))
