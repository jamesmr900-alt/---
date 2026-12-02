"""Характеристики драйверов с карточек maytoni.ru (data/drivers-site.txt) → дополняют data/drivers.json.
Формат файла: группы через « ~ »; «C:Pдрайвера:Pсветильника:мА:Vмин:Vмакс:dim:cct арт1,арт2» — драйвер тока;
«V:вольт:P:dim арт…» — питание постоянным напряжением (блок питания / управляемый блок, не драйвер).
Собирается из браузера (сайт не пускает запросы из песочницы). Таблица (build_drivers.py) главнее: её строки не перезаписываются."""
import json, sys
src = sys.argv[1] if len(sys.argv) > 1 else 'data/drivers-site.txt'
out = sys.argv[2] if len(sys.argv) > 2 else 'data/drivers.json'
D = json.load(open(out)); add = 0
f = lambda s: float(s) if s not in ('', None) else None
for g in open(src, encoding='utf-8').read().strip().split(' ~ '):
    key, arts = g.split(' ', 1); p = key.split(':')
    for a in arts.split(','):
        a = a.strip()
        if not a or a in D: continue
        if p[0] == 'C':
            dw, w, ma, v1, v2 = (f(x) for x in p[1:6])
            if not ma or ma > 2000 or (v2 and v2 < 5): continue      # явные ошибки карточек
            d = {'t': 'CC', 'vin': '220 В', 'vout': f'{v1:g}-{v2:g}V' if v1 else '', 'w': dw or w, 'ma': ma, 'src': 'maytoni.ru'}
            if v1: d['v'] = [v1, v2 or v1]
            if p[6] == '1': d['dim'] = 1
            if p[7] == '1': d['cct'] = 1
        else:
            v, w = f(p[1]), f(p[2])
            d = {'t': 'CV%d' % v, 'vin': '%g В' % v, 'vout': '%gV' % v, 'src': 'maytoni.ru'}
            if w: d['w'] = w
        D[a] = d; add += 1
json.dump(D, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('добавлено', add, 'всего', len(D))
