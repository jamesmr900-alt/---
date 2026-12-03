"""Выгрузка каталога другого производителя (собирается в браузере заказчика: см. журнал CONTEXT.md) → data/ext-pool.json — образцы для игры «Найди похожий».
  python3 scripts/import_ext_site.py <выгрузка.json>
Формат выгрузки: {site, items: {slug: {n: название, i: путь картинки, c: категория сайта, d: характеристики}}}.
Образцы без подборки аналогов: варианты в игре подбираются по признакам, дальше учат люди. Курируемые образцы с подборкой — data/ext-refs.json."""
import json, re, sys, hashlib
src = json.load(open(sys.argv[1], encoding='utf-8'))
site = src['site']
from urllib.parse import quote
IMG = {'odeonlightrussia.ru': 'https://odeonlightrussia.ru/image/cache/catalog/', 'arlight.ru': 'https://arlight.ru',
       'crystallux.ru': 'https://crystallux.ru', 'loftdesigne.ru': '', 'lampsshop.ru': ''}[site]
URL = {'odeonlightrussia.ru': 'https://odeonlightrussia.ru/{}', 'arlight.ru': 'https://arlight.ru/catalog/product/{}/',
       'crystallux.ru': 'https://crystallux.ru{}', 'loftdesigne.ru': 'https://loftdesigne.ru{}', 'lampsshop.ru': 'https://lampsshop.ru{}'}[site]
KEYS = ['Коллекция', 'Стиль', 'Высота изделия, мм', 'Высота цепи/троса, мм', 'Высота с цепью/тросом, мм', 'Диаметр, мм', 'Длина, мм', 'Ширина, мм',
        'Цоколь', 'Количество лампочек:', 'Мощность лампочек, Вт', 'Рекомендации', 'IP', 'Материал арматуры', 'Покрытие арматуры', 'Цвет арматуры',
        'Материал абажура/плафона/рассеивателя', 'Цвет абажура/плафона/рассеивателя', 'Пульт', 'Тип', 'Степень защиты', 'Площадь освещения',
        'Мощность ламп', 'Количество ламп', 'Материал', 'Цвет', 'Диаметр', 'Высота', 'Ширина', 'Длина', 'Глубина', 'Вес']
KRE = re.compile(r'(?:^|\s)(' + '|'.join(re.escape(k) for k in sorted(KEYS, key=len, reverse=True)) + r')\s*—?\s*')
def props(d):
    """«Ключ — значение» / «Ключ значение» → краткое описание: стиль, цвет и материал арматуры и плафона, лампы, размеры."""
    ms = list(KRE.finditer(d)); P = {}
    for i, m in enumerate(ms):
        v = d[m.end(): ms[i + 1].start() if i + 1 < len(ms) else len(d)].strip(' —:')
        P.setdefault(m.group(1).rstrip(':'), v[:40])
    out = []
    for k, lab in [('Стиль', ''), ('Цвет арматуры', 'арматура'), ('Материал арматуры', ''), ('Материал абажура/плафона/рассеивателя', 'плафон'),
                   ('Цвет абажура/плафона/рассеивателя', ''), ('Материал', ''), ('Цвет', 'цвет'), ('Количество лампочек', 'ламп'), ('Количество ламп', 'ламп'),
                   ('Цоколь', ''), ('Диаметр, мм', 'Ø'), ('Диаметр', 'Ø'), ('Высота изделия, мм', 'h'), ('Высота', 'h')]:
        v = P.get(k)
        if v and v.lower() not in ('нет', '-'): out.append((lab + ' ' + v).strip())
    return ', '.join(dict.fromkeys(out))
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
    if site == 'loftdesigne.ru': return {'podvesnoi-svet': 'подвесной', 'bra': 'настенный', 'torsery': 'напольный', 'nastolnyi-svet': 'настольный'}.get(c)
    n = n.lower()
    if site == 'lampsshop.ru':
        c = {'liustry': 'ljustry', 'bra': 'bra-nastennye-svetilniki', 'nastolnye-lampy': 'lampy', 'torsery': 'torshery'}.get(c, c)
        if re.search(r'встраиваем|трековый|шинопровод|уличн|ландшафт|грунтов|прожектор|лента|профиль|блок питания', n): return None
    if site == 'crystallux.ru' and re.search(r'база|абажур|комплектующ|аксессуар|лампа\b', n): return None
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
MAY = {x['a'] for x in json.load(open('data/catalog.json', encoding='utf-8'))}
thumbs = {}  # превью 224 px из браузера → для подбора аналогов по фото (scripts/seed_ext_visual.py)
have = {r['url'] for r in pool} | {r['url'] for r in json.load(open('data/ext-refs.json', encoding='utf-8'))}
add = 0
for slug, x in src['items'].items():
    k = kind(x.get('n', ''), x.get('c'))
    url = URL.format(slug)
    if site == 'lampsshop.ru':  # Maytoni/Freya в магазине — не образцы; картинки — через их оптимизатор (сервер :8443 не всегда отвечает)
        if x.get('g') in MAY or re.search(r'maytoni|freya', x.get('n', ''), re.I): continue
        x = {**x, 'i': ('https://lampsshop.ru' + x['i']) if x['i'].startswith('/') else 'https://lampsshop.ru/_next/image?url=' + quote(x['i'], safe='') + '&w=384&q=75'} if x.get('i') else x  # /media/… — напрямую (оптимизатор отвечает 400)
    im = IMG + (quote(x['i'], safe='/:%') if site == 'crystallux.ru' else x.get('i', ''))
    if not k or not x.get('i') or url in have or im in imgs: continue
    have.add(url); imgs.add(im)  # одна позиция на фото (варианты ЦТ/цвета с одной картинкой — один образец)
    nm = re.sub(r'^Фото #\d+ товара\s*(INTELLIGENT ARLIGHT\s*)?', '', x['n'].strip())
    if site == 'crystallux.ru':  # в карточке перед названием бывает описание коллекции
        nm = re.sub(r'\bЕсть видео\b', '', nm).strip()
        m = re.search(r'([A-Z0-9][A-Z0-9 .,+\-/&\'()]*?\s+(?:Люстра|Светильник|Бра|Торшер|Настольн|Лампа|Потолочн|Подвес)[^.!?]*?Crystal Lux)\s*$', nm)
        nm = m.group(1).strip() if m else nm[-90:]
    if site == 'arlight.ru':
        m = re.match(r'(.*?)\s*\(Arlight,?\s*(.*)\)\s*$', nm)
        if m: nm, x = m.group(1), {**x, 'd': (m.group(2) + ' ' + x.get('d', '')).strip()}
    if site in ('crystallux.ru', 'loftdesigne.ru', 'lampsshop.ru'): x = {**x, 'd': props(x.get('d', ''))}
    d = re.sub(r'Общая мощность, Вт:\s*', 'мощность ', x.get('d', '')).replace('Стиль:', '').replace('Дизайн:', 'дизайн').strip()
    pid = site.split('.')[0] + '-' + hashlib.md5(slug.encode()).hexdigest()[:8]
    if x.get('t'): thumbs[pid] = x['t']
    pool.append({'id': pid, 'site': site, 'name': nm, 'desc': d[:160],
                 'img': im, 'url': url, 'kind': k, 'seed': []})
    add += 1
if thumbs:
    import os; os.makedirs('/home/claude/clipwork', exist_ok=True)
    json.dump(thumbs, open(f'/home/claude/clipwork/thumbs-{site}.json', 'w'))
json.dump(pool, open('data/ext-pool.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print('добавлено', add, 'всего', len(pool), Counter(r['kind'] for r in pool))
