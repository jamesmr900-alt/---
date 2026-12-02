"""Фото товаров для артефакта (артефакт не грузит картинки с чужих сайтов) → пакеты zip без сжатия по ~2 МБ.
Фото сгруппированы по типу товара, чтобы варианты одного запроса чаще лежали в одном пакете.
В индексе — пакет, смещение и длина каждого файла: страница читает нужный кусок (Range) или пакет целиком.
  python3 scripts/build_photo_bundles.py <папка webp> <папка пакетов>   → <папка пакетов>/index.json (url пакетов заполняются после загрузки)
Фото: media.maytoni.ru/high/<p> из data/media/index.json → 448 px webp q72 (см. журнал CONTEXT.md)."""
import json, os, re, sys, struct, zipfile
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
cat = {x['a']: x for x in json.load(open('data/catalog.json'))}
fname = lambda a: re.sub(r'[^A-Za-z0-9._-]', '_', a) + '.webp'
arts = [a for a in cat if os.path.exists(os.path.join(src, fname(a)))]
arts.sort(key=lambda a: ((cat[a].get('t') or 'я'), cat[a].get('se') or '', a))
LIMIT = 2 * 1024 * 1024
bundles, cur, size = [], [], 0
for a in arts:
    s = os.path.getsize(os.path.join(src, fname(a)))
    if cur and size + s > LIMIT: bundles.append(cur); cur, size = [], 0
    cur.append(a); size += s
if cur: bundles.append(cur)
index = {'bundles': [], 'f': {}}
for b, group in enumerate(bundles):
    zp = os.path.join(dst, f'ph{b:02d}.zip')
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_STORED) as z:
        for a in group: z.write(os.path.join(src, fname(a)), fname(a))
    with open(zp, 'rb') as f, zipfile.ZipFile(zp) as z:
        name2art = {fname(a): a for a in group}
        for info in z.infolist():
            f.seek(info.header_offset); h = f.read(30)
            n, m = struct.unpack('<HH', h[26:30])
            index['f'][name2art[info.filename]] = [b, info.header_offset + 30 + n + m, info.file_size]
    index['bundles'].append(f'ph{b:02d}.zip')
json.dump(index, open(os.path.join(dst, 'index.json'), 'w'), separators=(',', ':'))
print(len(arts), 'фото,', len(bundles), 'пакетов')
