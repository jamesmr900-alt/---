"""Стартовый аналог Maytoni (1 самый похожий по фото) для декоративных образцов другого производителя в data/ext-pool.json.
Фото сравниваются моделью CLIP ViT-B/32 (open_clip, веса laion400m_e32 с GitHub mlfoundations/open_clip):
превью образцов (224 px, собраны в браузере вместе с выгрузкой сайта → /home/claude/clipwork/thumbs-<site>.json)
против фото Maytoni data/ph/ (эмбеддинги — /home/claude/clipwork/may_emb.npy, scripts: см. CONTEXT.md).
Кандидаты — светильники Maytoni того же типа в прайсе. К сходству фото добавляется совпадение цвета арматуры и близость числа ламп.
Аналог ставится лучшей доле образцов (по умолчанию 35%) и только при уверенном сходстве; остальное подбирают люди в игре.
  python3 scripts/seed_ext_visual.py <site> [доля]"""
import json, re, sys, base64, io
import numpy as np
site = sys.argv[1]; share = float(sys.argv[2]) if len(sys.argv) > 2 else 0.35
W = '/home/claude/clipwork/'
pool = json.load(open('data/ext-pool.json', encoding='utf-8'))
thumbs = json.load(open(W + f'thumbs-{site}.json'))
cat = {x['a']: x for x in json.load(open('data/catalog.json', encoding='utf-8')) if x.get('p') and x.get('st') != 'нет в прайсе 2026'}
arts = json.load(open(W + 'may_arts.json')); ME = np.load(W + 'may_emb.npy').astype('float32')
fname = lambda a: re.sub(r'[^A-Za-z0-9._-]', '_', a)
idx = {a: i for i, a in enumerate(arts)}

def mkind(x):
    t = (x.get('t') or '').lower()
    if x.get('g') not in ('Decor', 'Freya'): return None
    if 'подвес' in t or t == 'люстра': return 'подвесной'
    if 'настенн' in t or 'бра' in t: return 'настенный'
    if 'потолоч' in t: return 'потолочный'
    if 'настольн' in t: return 'настольный'
    if 'напольн' in t or 'торшер' in t: return 'напольный'
    return None
KEQ = {'подвесной': ('подвесной', 'потолочный'), 'потолочный': ('потолочный', 'подвесной')}
C = {}
for a, x in cat.items():
    k = mkind(x); i = idx.get(fname(a))
    if k and i is not None: C.setdefault(k, []).append((a, i))

def col(s):
    s = (s or '').lower()
    for k, v in [('черн', 'B'), ('black', 'B'), ('бел', 'W'), ('white', 'W'), ('латун', 'G'), ('золот', 'G'), ('gold', 'G'), ('бронз', 'BR'), ('хром', 'C'),
                 ('chrome', 'C'), ('никел', 'C'), ('серебр', 'C'), ('сер', 'GR')]:
        if k in s: return v
    return None
def lamps(s):
    m = re.search(r'ламп (\d+)', s or '') or re.search(r'(\d+)\s*[*x×]\s*(?:E|G|GU)', s or '', re.I); return int(m.group(1)) if m else None

import open_clip, torch
from PIL import Image
torch.set_num_threads(2)
model, _, pre = open_clip.create_model_and_transforms('ViT-B-32-quickgelu', pretrained='/home/claude/clip/vitb32.pt'); model.eval()
R = [r for r in pool if r['site'] == site and r['id'] in thumbs and r['kind'] in C and not (r.get('seed') and not r.get('seedAuto'))]
E = []
with torch.no_grad():
    for b in range(0, len(R), 64):
        x = torch.stack([pre(Image.open(io.BytesIO(base64.b64decode(thumbs[r['id']].split(',', 1)[1]))).convert('RGB')) for r in R[b:b + 64]])
        e = model.encode_image(x); E.append((e / e.norm(dim=-1, keepdim=True)).numpy())
E = np.concatenate(E) if E else np.zeros((0, 512))
res = []
for r, e in zip(R, E):
    cand = [c for k in KEQ.get(r['kind'], (r['kind'],)) for c in C.get(k, [])]
    ids = np.array([i for _, i in cand]); sim = ME[ids] @ e
    arm = col(re.search(r'арматура ([^,]+)', r['desc']).group(1) if 'арматура' in r['desc'] else r['name'] + ' ' + r['desc'])
    nl = lamps(r['desc'] + ' ' + r['name'])
    sc = sim.copy()
    for j, (a, _) in enumerate(cand):
        x = cat[a]; mc = col(x.get('col'))
        if arm and mc: sc[j] += 0.02 if arm == mc else -0.02
        if nl and x.get('nl'): sc[j] -= 0.004 * min(abs(nl - x['nl']), 6)
        if mkind(x) != r['kind']: sc[j] -= 0.015
    j = int(sc.argmax()); res.append((float(sc[j]), r, cand[j][0], float(sim[j])))
res.sort(key=lambda z: -z[0])
n = len([r for r in pool if r['site'] == site])
take = int(round(n * share)); floor = float(sys.argv[3]) if len(sys.argv) > 3 else 0.70
for r in pool:
    if r['site'] == site and r.get('seedAuto'): r['seed'] = []; r.pop('seedAuto', None)
chosen = [z for z in res[:take] if z[3] >= floor]
for s, r, a, _ in chosen: r['seed'] = [a]; r['seedAuto'] = True
json.dump(pool, open('data/ext-pool.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'{site}: образцов {n}, с превью {len(R)}, с аналогом {len(chosen)} ({len(chosen) * 100 // max(n, 1)}%), порог сходства фото {chosen[-1][3] if chosen else "-":.3}')
json.dump([{'s': round(s, 3), 'name': r['name'], 'desc': r['desc'], 'img': r['img'], 'id': r['id'], 'a': a, 'an': cat[a]['n']} for s, r, a, _ in chosen],
          open(W + f'seeded-{site}.json', 'w'), ensure_ascii=False)
