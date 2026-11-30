"""Индекс медиабанка Maytoni (media.maytoni.ru) → data/media/index.json.
1) Выгрузить список файлов (открытый API, 20 на страницу):
     python scripts/build_media_index.py crawl /tmp/media_idx
2) Собрать индекс:  python scripts/build_media_index.py build /tmp/media_idx data/media/index.json
p, g, d — путь превью: https://media.maytoni.ru/{thumb|low|high}/<путь> (200 / 1000 / 2000 px); остальное — путь оригинала после https://media.maytoni.ru/raw/.
По артикулу: n — название, b — бренд, s — серия, p — главное фото, g — ещё фото, d — габаритный чертёж,
ies/ldt — фотометрия, mx/skp — 3D-модели (3ds Max / SketchUp, архивы), pdf — инструкция, v — видео 360."""
import sys, os, json, glob, re, time, urllib.request, concurrent.futures as cf
API = 'https://media.maytoni.ru/api/frontend/v1/catalog/all-paginated?page=%d'
RAW = 'https://media.maytoni.ru/raw/'

def crawl(out, threads=32):
    os.makedirs(out, exist_ok=True)
    last = json.loads(urllib.request.urlopen(API % 1, timeout=60).read())['response']['lastPage']
    def get(p):
        f = f'{out}/{p:05d}.json'
        if os.path.exists(f) and os.path.getsize(f) > 100: return 0
        for t in range(5):
            try:
                d = urllib.request.urlopen(API % p, timeout=60).read(); json.loads(d); open(f, 'wb').write(d); return 1
            except Exception: time.sleep(2 + 3 * t)
        return -1
    with cf.ThreadPoolExecutor(threads) as ex: r = list(ex.map(get, range(1, last + 1)))
    print('pages', last, 'new', r.count(1), 'failed', r.count(-1))

PHOTO = ['Общая 3D-визуализация продукта в полном размере на белом фоне', 'Общий кадр продукта в полном размере на белом фоне',
         'Общая 3D-визуализация продукта в полном размере в отличном ракурсе 3/4', 'Общий кадр продукта в полном размере в отличном ракурсе 3/4',
         '3D-визуализация товара электроустановки фронтально', 'Общая 3D-визуализация продукта в полном размере на сером фоне', 'Общий кадр продукта в полном размере на сером фоне']
GALLERY = re.compile(r'ракурсе 3/4|свечени|крупным планом|Имиджев|Интерьерн|в повороте', re.I)

def rel(u): return u.replace(RAW, '') if u else None
def prev(it):   # путь превью (одинаковый для thumb/low/high)
    a = it.get('additionalSizeUrls') or {}; u = a.get('thumb') or a.get('low') or ''
    m = re.match(r'https://media\.maytoni\.ru/(?:thumb|low|high)/(.+)', u); return m.group(1) if m else None

def build(src, dst):
    items = []
    for f in sorted(glob.glob(src + '/*.json')):
        items += json.load(open(f))['response']['items']
    by = {}
    for it in items:
        pr = it.get('product') or {}
        a = (pr.get('vendorCode') or '').strip()
        if not a: continue
        o = by.setdefault(a, {'n': pr.get('name'), 'b': (pr.get('brand') or {}).get('name'), 's': (pr.get('series') or {}).get('name'), '_ph': {}, 'g': [], 'ies': [], 'ldt': []})
        nm, ty, u = it.get('name') or '', (it.get('type') or '').lower(), it.get('url')
        if 'CMYK' in nm or not u: continue
        has_prev = bool(it.get('additionalSizeUrls'))
        base = nm.replace('.jpeg', '').replace('.tiff', '')
        if has_prev and base in PHOTO and prev(it): o['_ph'].setdefault(PHOTO.index(base), prev(it))
        elif has_prev and GALLERY.search(nm) and len(o['g']) < 6 and prev(it): o['g'].append(prev(it))
        if nm.startswith('Габаритный чертеж на белом фоне') and has_prev and prev(it): o.setdefault('d', prev(it))
        if ty == 'ies' and len(o['ies']) < 2: o['ies'].append(rel(u))
        if ty == 'ldt' and len(o['ldt']) < 2: o['ldt'].append(rel(u))
        if nm.startswith('3D модель 3ds'): o.setdefault('mx', [rel(u), it.get('size')])
        if nm.startswith('3D модель skp'): o.setdefault('skp', [rel(u), it.get('size')])
        if ty == 'pdf' and 'Инструкция' in nm: o.setdefault('pdf', rel(u))
        if ty == 'mp4' and '360' in nm: o.setdefault('v', rel(u))
    out = {}
    for a, o in by.items():
        ph = o.pop('_ph')
        if ph: o['p'] = ph[min(ph)]
        o['g'] = [g for g in o['g'] if g != o.get('p')][:4]
        out[a] = {k: v for k, v in o.items() if v}
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    st = lambda k: sum(1 for o in out.values() if k in o)
    print('files', len(items), 'articles', len(out), 'photo', st('p'), 'drawing', st('d'), 'ies', st('ies'), 'ldt', st('ldt'), '3ds', st('mx'), 'skp', st('skp'), 'pdf', st('pdf'),
          'brands', {b: sum(1 for o in out.values() if o.get('b') == b) for b in set(o.get('b') for o in out.values())})

if __name__ == '__main__':
    if sys.argv[1] == 'crawl': crawl(sys.argv[2])
    else: build(sys.argv[2], sys.argv[3])
