"""Стартовый аналог Maytoni (1 самый близкий) для позиций другого производителя в data/ext-pool.json — по параметрам:
лента (В, Вт/м, ЦТ, IP, COB/SMD), блок питания (В, Вт ≥ нужной, IP, DALI), профиль (ширина, угловой/прямой),
светильники (тип монтажа, Вт ±35%, ЦТ, цвет корпуса, круг/квадрат, IP).
Аналог ставится, только если ключевые параметры совпадают; остальное подбирают люди в игре.
  python3 scripts/seed_ext_tech.py [site]"""
import json, re, sys
from collections import Counter
site = sys.argv[1] if len(sys.argv) > 1 else 'arlight.ru'
cat = [x for x in json.load(open('data/catalog.json', encoding='utf-8')) if x.get('p') and x.get('st') != 'нет в прайсе 2026']
pool = json.load(open('data/ext-pool.json', encoding='utf-8'))
num = lambda s: float(s.replace(',', '.'))

def cct(s):
    s = str(s).lower()
    if re.search(r'rgbw|rgb\+', s): return 'rgbw'
    if 'rgb' in s: return 'rgb'
    if re.search(r'mix|\bcct\b|2700-6500|3000-6500|\btw\b|dtw|2700-', s): return 'mix'
    m = re.search(r'(?:warm|day|white|cool|neutral)\s*(\d{4})', s) or re.search(r'(\d{4})\s*[kк]\b', s) or re.search(r'^(\d{4})$', s)
    if m: return int(m.group(1))
    if re.search(r'warm white|теплый', s): return 3000
    if re.search(r'day white|нейтральн', s): return 4000
    return None
def ip(s):
    m = re.search(r'IP\s*(\d{2})', str(s), re.I); return int(m.group(1)) if m else 20
def volt(s):
    m = re.search(r'(\d{2,3})\s*(V|В)(?![a-zа-я])', s); return int(m.group(1)) if m else None
def watt(s, per_m=False):
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*(?:W/m|Вт/м)', s) if per_m else re.search(r'(\d+(?:[.,]\d+)?)\s*(?:W|Вт)(?![a-zа-я/])', s)
    return num(m.group(1)) if m else None
def ecolor(s):
    m = re.search(r'\((BK|WH|GD|BLACK|WHITE|GOLD|Black|White)', s)
    t = (m.group(1) if m else '').upper()
    return 'B' if t.startswith('B') else 'W' if t.startswith('W') else 'G' if t.startswith('G') else None
def mcolor(x):
    c = (x.get('col') or '').lower()
    return 'B' if 'черн' in c else 'W' if 'бел' in c else 'G' if re.search('золот|латун', c) else None
def square(s): return bool(re.search(r'-S\d|SQ|SQUARE|квадрат', s))

def mkind(x):
    n, t = x.get('n') or '', (x.get('t') or '').lower()
    if re.search(r'уличн|комплектующ|коннектор|аксессуар', n + t, re.I): return None
    if re.match(r'TRA|O\d', x['a']) and 'DR' not in x['a']: return None
    if n.startswith('Светодиодная лента'): return 'лента'
    if re.match(r'(Блок питания|Источник напряжения)', n) and not re.search(r'-D[DS]-', x['a']): return 'блок питания'
    if re.match(r'Алюминиевый профиль', n): return 'профиль'
    if 'светильник' not in t + n.lower(): return None
    if 'трековый' in t + n.lower(): return 'трековый'
    if 'встраиваем' in t: return 'встраиваемый'
    if re.search(r'потолочн|накладн', t): return 'накладной'
    if 'подвесн' in t: return 'подвесной'
    return None
M = {}
for x in cat:
    k = mkind(x)
    if k: M.setdefault(k, []).append(x)
EK = {'лента': 'лента', 'блок питания': 'блок питания', 'профиль': 'профиль', 'встраиваемый': 'встраиваемый',
      'потолочный': 'накладной', 'трековый': 'трековый', 'подвесной': 'подвесной'}

def best(r):
    k = EK.get(r['kind'])
    if not k or k not in M: return None
    n = r['name'] + ' ' + r.get('desc', '')
    if k == 'трековый' and not n.startswith('Светильник'): return None
    sc = []
    for x in M[k]:
        xn = x.get('n') or ''; s = 0
        if k == 'лента':
            a, b = cct(n), cct(x.get('k') or xn)
            if a is None or a != b or re.search(r'SPI|-PX|DMX', n): continue
            va = volt(n)
            if not va or va != volt(xn): continue
            if (ip(n) >= 65) != (ip(x.get('ip')) >= 65): continue
            if ('COB' in n.upper()) != ('COB' in (xn + str(x.get('ledt'))).upper()): s -= 2
            wa, wb = watt(n, True), x.get('w')
            if not wa or not wb: continue
            s -= abs(wa - wb) / wa * 4
        elif k == 'блок питания':
            va = volt(n)
            if not va or va != volt(xn): continue
            wa, wb = watt(n), x.get('w') or watt(xn)
            if not wa or not wb or wb < wa * 0.95: continue
            s -= (wb - wa) / wa * 2
            if (ip(n) >= 65) != (ip(x.get('ip')) >= 65): s -= 1.5
            if bool(re.search('dali', n, re.I)) != bool(re.search('dali', xn, re.I)): continue
        elif k == 'профиль':
            mw = re.search(r'W(\d{2})', n); mb = re.search(r'(\d{2})\s*[xх]\s*(\d{1,2})', xn)
            if not mw or not mb: continue
            s -= abs(int(mw.group(1)) - int(mb.group(1))) / 4
            if bool(re.search(r'угл|corner', n, re.I)) != bool(re.search('углов', xn, re.I)): continue
            if bool(re.search(r'BUILT|ВСТР|-IN', n, re.I)) != bool(re.search('встраив', xn, re.I)): s -= 0.8
        else:
            if not x.get('k'): continue  # у образцов — встроенный LED; лампочные светильники не аналог
            lv = bool(re.search(r'xility|evity|adity|larity|asity|xity|arity', xn))
            if k == 'трековый' and lv != bool(re.search(r'\bMAG|48V|24V', n)): continue
            wa, wb = watt(n), x.get('w')
            if not wa or not wb or abs(wa - wb) > wa * 0.35: continue
            s -= abs(wa - wb) / wa * 2
            a, b = cct(n), cct(x.get('k') or xn)
            if a and b and a != b: continue
            ca, cb = ecolor(n), mcolor(x)
            if ca and cb and ca != cb: continue
            if square(n) != square(xn + ' ' + x['a']): s -= 0.8
            if (ip(n) >= 44) != (ip(x.get('ip')) >= 44): s -= 1
        sc.append((s, x['a']))
    if not sc: return None
    sc.sort(reverse=True)
    return sc[0][1] if sc[0][0] >= -1.2 else None

cnt, tot = Counter(), Counter()
for r in pool:
    if r['site'] != site: continue
    tot[r['kind']] += 1
    if r.get('seed') and not r.get('seedAuto'): continue
    r.pop('seedAuto', None); r['seed'] = []
    a = best(r)
    if a: r['seed'] = [a]; r['seedAuto'] = True; cnt[r['kind']] += 1
json.dump(pool, open('data/ext-pool.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
n, s = sum(tot.values()), sum(cnt.values())
print(f'{site}: с аналогом {s} из {n} ({s * 100 // max(n, 1)}%)', dict(cnt), '| всего по типам', dict(tot))
print({k: len(v) for k, v in M.items()})
