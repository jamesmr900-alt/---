"""Прайс РРЦ Voltum (ЭУИ: S70, S70 Metal, M25, S80) → позиции каталога (раздел g='Voltum').
Используется в build_catalog.py (если в папке прайсов есть *Voltum*.xlsx) и build_voltum.py (наличие артикулов и цветов).
Отдельно: python scripts/voltum_price.py <РРЦ_Voltum.xlsx> [data/catalog.json] — заменяет раздел Voltum в каталоге."""
import re, sys, json, openpyxl

def num(v):
    if v is None: return None
    if isinstance(v, (int, float)): return round(float(v), 2)
    m = re.search(r'\d+(?:[.,]\d+)?', str(v)); return round(float(m.group().replace(',', '.')), 2) if m else None

def s(v):
    if v is None: return None
    v = str(v).replace('\xa0', ' ').strip(); return None if v in ('', '-') else v

SER = {'S70': 'S70', 'S70 METAL': 'S70 Metal', 'M25': 'M25', 'S80': 'S80'}

def kind(n):
    for rx, k in [(r'^Механизм', 'Механизм'), (r'^Клавиш', 'Клавиша'), (r'^Накладк', 'Накладка'), (r'^Рамк', 'Рамка'), (r'^Лицев', 'Лицевая панель (рамка)'),
                  (r'^Модул', 'Модуль подсветки'), (r'^Суппорт', 'Суппорт'), (r'^Кожух', 'Кожух'), (r'^Датчик темп', 'Датчик температуры'),
                  (r'Терморегул', 'Терморегулятор'), (r'Светорегул', 'Светорегулятор'), (r'Датчик движ', 'Датчик движения'), (r'^Подсветк', 'Подсветка'),
                  (r'^Заглушк', 'Заглушка'), (r'^Вывод', 'Вывод кабеля'), (r'переключат', 'Переключатель'), (r'Выключат', 'Выключатель'), (r'Розетк', 'Розетка')]:
        if re.search(rx, n, re.I): return k
    return 'ЭУИ'

def items(path):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).active
    rows = list(ws.iter_rows(values_only=True)); hi = next(i for i, r in enumerate(rows) if r and r[1] == 'Артикул'); H = [s(h) for h in rows[hi]]
    date = next((s(r[2]) for r in rows[:hi] if r and s(r[0]) and 'действует' in s(r[0])), None)
    col = lambda r, name: r[H.index(name)] if name in H else None
    out = []
    for r in rows[hi + 1:]:
        a = s(col(r, 'Артикул'))
        if not a: continue
        n = s(col(r, 'Наименование')); price = col(r, 'РРЦ, руб.'); soon = isinstance(price, str) and 'скоро' in price.lower()
        it = dict(a=a, g='Voltum', n=n, c='ЭУИ', se=SER.get(s(col(r, 'Серия')) or '', s(col(r, 'Серия'))), t=kind(n or ''), col=s(col(r, 'Цвет')),
                  st='Скоро в продаже' if soon else s(col(r, 'Статус')), p=None if soon else num(price),
                  mat=s(col(r, 'Матариал корпуса') or col(r, 'Материал корпуса')), surf=s(col(r, 'Поверхность')), mount=s(col(r, 'Тип монтажа')),
                  h=num(col(r, 'Глубина')), l=num(col(r, 'Длина')), wd=num(col(r, 'Ширина')), ip=s(col(r, 'IP')), ean=s(col(r, 'Штрихкод')),
                  war=num(col(r, 'Гарантия')), stock=s(col(r, 'Остаток товара')), eta=s(col(r, 'Ожидаемый приход')), src=f'РРЦ Voltum {date or ""}'.strip())
        if it['ip']: m = re.search(r'\d{2}', it['ip']); it['ip'] = 'IP' + m.group() if m else it['ip']
        out.append({k: v for k, v in it.items() if v is not None})
    return out

if __name__ == '__main__':
    L = items(sys.argv[1]); dst = sys.argv[2] if len(sys.argv) > 2 else 'data/catalog.json'
    d = [x for x in json.load(open(dst)) if x.get('g') != 'Voltum']; d += L
    json.dump(d, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('Voltum:', len(L), 'позиций; с ценой', sum(1 for x in L if x.get('p')), '; скоро в продаже', sum(1 for x in L if x.get('st') == 'Скоро в продаже'), '→', dst, len(d))
