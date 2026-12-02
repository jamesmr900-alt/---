"""Выгрузка каталога другого производителя (собирается в браузере заказчика: см. журнал CONTEXT.md) → data/ext-pool.json — образцы для игры «Найди похожий».
  python3 scripts/import_ext_site.py <выгрузка.json>
Формат выгрузки: {site, items: {slug: {n: название, i: путь картинки, c: категория сайта, d: характеристики}}}.
Образцы без подборки аналогов: варианты в игре подбираются по признакам, дальше учат люди. Курируемые образцы с подборкой — data/ext-refs.json."""
import json, re, sys, hashlib
src = json.load(open(sys.argv[1], encoding='utf-8'))
site = src['site']
IMG = {'odeonlightrussia.ru': 'https://odeonlightrussia.ru/image/cache/catalog/', 'arlight.ru': 'https://arlight.ru'}[site]
URL = {'odeonlightrussia.ru': 'https://odeonlightrussia.ru/{}', 'arlight.ru': 'https://arlight.ru/catalog/product/{}/'}[site]
def kind_arlight(n, c):
    s = n.lower()
    if re.search(r'уличн|грунт|ландшафт|прожектор|архитектурн|street|outdoor', s) or c == 'naruzhnoe-osveshhenie-63': return None
    if 'лента' in s and 'профил' not in s: return 'лента'
    if re.search(r'блок питания|источник', s): return 'блок питания'
    if s.startswith('профиль'): return 'профиль'
    if re.search(r'контроллер|диммер|усилител|панель|пульт|конвертер|декодер|шлюз|датчик', s): return 'контроллер'
    if not re.search(r'светильник|лампа|трек|шинопровод|спот', s): return None
    if re.search(r'шинопровод|^трек ', s): return 'шинопровод'
    if 'track' in s or 'трек' in s: return 'трековый'
    if re.search(r'built|встраив|-in-|recessed', s): return 'встраиваемый'
    if re.search(r'wall|настенн|бра', s): return 'настенный'
    if re.search(r'hang|suspen|подвес', s): return 'подвесной'
    if re.search(r'surface|\bsp-|-sp-|накладн|ceiling|потолоч', s): return 'потолочный'
    return None
def kind(n, c):
    if site == 'arlight.ru': return kind_arlight(n, c)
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
imgs = {r['img'] for r in pool}
have = {r['url'] for r in pool} | {r['url'] for r in json.load(open('data/ext-refs.json', encoding='utf-8'))}
add = 0
for slug, x in src['items'].items():
    k = kind(x.get('n', ''), x.get('c'))
    url = URL.format(slug)
    if not k or not x.get('i') or url in have or IMG + x['i'] in imgs: continue
    have.add(url); imgs.add(IMG + x['i'])  # одна позиция на фото (варианты ЦТ/цвета с одной картинкой — один образец)
    nm = re.sub(r'^Фото #\d+ товара\s*(INTELLIGENT ARLIGHT\s*)?', '', x['n'].strip())
    if site == 'arlight.ru':
        m = re.match(r'(.*?)\s*\(Arlight,?\s*(.*)\)\s*$', nm)
        if m: nm, x = m.group(1), {**x, 'd': (m.group(2) + ' ' + x.get('d', '')).strip()}
    d = re.sub(r'Общая мощность, Вт:\s*', 'мощность ', x.get('d', '')).replace('Стиль:', '').replace('Дизайн:', 'дизайн').strip()
    pool.append({'id': site.split('.')[0] + '-' + hashlib.md5(slug.encode()).hexdigest()[:8], 'site': site, 'name': nm, 'desc': d[:160],
                 'img': IMG + x['i'], 'url': url, 'kind': k, 'seed': []})
    add += 1
json.dump(pool, open('data/ext-pool.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print('добавлено', add, 'всего', len(pool), Counter(r['kind'] for r in pool))
