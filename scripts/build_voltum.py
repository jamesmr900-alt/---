"""Каталог ЭУИ Voltum (серии S70 и S70 Metal) → data/voltum.json.
Изделия и состав (механизм + накладка/клавиша + модуль подсветки) — по таблицам каталога Voltum 2026 (стр. 141–165);
наличие цветов — по прайсу РРЦ Voltum (аргумент: *.xlsx прайса; или старый файл со списком артикулов).
Запуск: python scripts/build_voltum.py <РРЦ_Voltum_2026_NEW.xlsx> data/voltum.json
Артикул: VL + серия (S / SM) + категория + изделие + цвет (2 цифры)."""
import json, sys
if sys.argv[1].endswith('.xlsx'):
    sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); import voltum_price
    PRICE = {x['a']: x for x in voltum_price.items(sys.argv[1])}; codes = set(PRICE)
else:
    PRICE = {}; codes = set(l.strip() for l in open(sys.argv[1]) if l.strip() and not l.startswith('#'))
COLORS = {'01': 'белый глянцевый', '02': 'белый матовый', '03': 'кашемир', '04': 'шелк', '05': 'сталь', '06': 'титан', '07': 'графит', '08': 'черный матовый',
          '13': 'хлопок', '14': 'капучино', '15': 'деним', '16': 'серый', '09': 'латунь', '10': 'платина', '11': 'никель', '12': 'антрацит'}
S70 = ['01', '02', '03', '04', '05', '06', '07', '08', '13', '14', '15', '16']; MET = ['09', '10', '11', '12']
# id, название, тип для сопоставления, собранное изделие S70, механизм, накладка S70, накладка Metal, модуль подсветки, постов
P = [
 ('sock', 'Розетка с заземлением', 'socket', 'VLS0401', 'VLS0401M', 'VLS0006', 'VLSM0006', None),
 ('sock_sh', 'Розетка с заземлением и защитными шторками', 'socket', 'VLS0402', 'VLS0401M', 'VLS0007', 'VLSM0007', None),
 ('sock_lid', 'Розетка с заземлением, шторками и крышкой (IP40)', 'socket_wet', 'VLS0403', 'VLS0401M', 'VLS0008', 'VLSM0008', None),
 ('sock_usb_aa', 'Розетка с заземлением, шторками и USB A+A', 'socket_usb', 'VLS0404', 'VLS0404M', 'VLS0009', None, None),
 ('sock_usb_ac', 'Розетка с заземлением, шторками и USB A+C', 'socket_usb', 'VLS0405', 'VLS0405M', 'VLS0010', 'VLSM0010', None),
 ('rj45', 'Розетка компьютерная RJ45', 'data', 'VLS0601', 'VLS0601M', 'VLS0013', None, None),
 ('rj45x2', 'Розетка компьютерная двойная RJ45+RJ45', 'data2', 'VLS0602', 'VLS0602M', 'VLS0014', None, None),
 ('tv', 'Розетка телевизионная TV+SAT', 'tv', 'VLS0604', 'VLS0604M', 'VLS0016', None, None),
 ('tv_rj', 'Розетка телевизионная RJ45+TV', 'tvdata', 'VLS0607', 'VLS0607M', 'VLS0027', None, None),
 ('audio', 'Розетка акустическая 4-местная', 'audio', 'VLS0603', 'VLS0404M', 'VLS0015', None, None),
 ('sw1', 'Выключатель одноклавишный', 'sw1', 'VLS0101', 'VLS0101M', 'VLS0001', 'VLSM0001', None),
 ('sw2', 'Выключатель двухклавишный', 'sw2', 'VLS0201', 'VLS0201M', 'VLS0003', 'VLSM0003', None),
 ('sw3', 'Выключатель трехклавишный', 'sw3', 'VLS0301', 'VLS0301M', 'VLS0005', None, None),
 ('sw1_led', 'Выключатель одноклавишный с подсветкой', 'sw1_led', 'VLS0102', 'VLS0101M', 'VLS0002', 'VLSM0002', 'VLS080301'),
 ('sw2_led', 'Выключатель двухклавишный с подсветкой', 'sw2_led', 'VLS0202', 'VLS0201M', 'VLS0004', 'VLSM0004', 'VLS080401'),
 ('blind', 'Выключатель для жалюзи', 'blind', 'VLS0207', 'VLS0207M', 'VLS0025', None, None),
 ('card', 'Выключатель карточный', 'card', 'VLS0107', 'VLS0107M', 'VLS0026', None, 'VLS080301'),
 ('push1', 'Выключатель с самовозвратом (кнопка) одноклавишный', 'push1', 'VLS0106', 'VLS0106M', 'VLS0001', 'VLSM0001', None),
 ('push2', 'Выключатель с самовозвратом (кнопка) двухклавишный', 'push2', 'VLS0206', 'VLS0206M', 'VLS0003', 'VLSM0003', None),
 ('pass1', 'Переключатель проходной одноклавишный', 'pass1', 'VLS0103', 'VLS0103M', 'VLS0001', 'VLSM0001', None),
 ('pass1_led', 'Переключатель проходной одноклавишный с подсветкой', 'pass1_led', 'VLS0104', 'VLS0103M', 'VLS0002', 'VLSM0002', 'VLS080301'),
 ('pass2', 'Переключатель проходной двухклавишный', 'pass2', 'VLS0203', 'VLS0203M', 'VLS0003', 'VLSM0003', None),
 ('pass2_led', 'Переключатель проходной двухклавишный с подсветкой', 'pass2_led', 'VLS0204', 'VLS0203M', 'VLS0004', 'VLSM0004', 'VLS080401'),
 ('cross1', 'Переключатель перекрестный одноклавишный', 'cross1', 'VLS0105', 'VLS0105M', 'VLS0001', 'VLSM0001', None),
 ('cross1_clamp', 'Переключатель перекрестный одноклавишный, самозажимные клеммы', 'cross1', 'VLS0108', 'VLS0108M', 'VLS0001', 'VLSM0001', None),
 ('cross2', 'Переключатель перекрестный двухклавишный', 'cross2', 'VLS0205', 'VLS0205M', 'VLS0003', 'VLSM0003', None),
 ('dim', 'Светорегулятор поворотно-нажимной 600 Вт', 'dimmer', 'VLS0703', 'VLS0703M', 'VLS0020', None, None),
 ('thermo', 'Терморегулятор электронный для теплого пола', 'thermo', 'VLS0701', None, None, None, None),
 ('nightled', 'Подсветка светодиодная встраиваемая 3000К', 'nightlight', 'VLS0706', 'VLS0706M', 'VLS0023', None, None),
 ('nightpir', 'Подсветка светодиодная с датчиком движения', 'nightlight_pir', 'VLS0707', 'VLS0707M', 'VLS0024', None, None),
 ('pir', 'Датчик движения встраиваемый', 'motion', 'VLS0705', 'VLS0705M', 'VLS0022', None, None),
 ('hdmi', 'Розетка HDMI', 'hdmi', 'VLS0606', 'VLS0606M', 'VLS0029', None, None),
 ('tel', 'Розетка телефонная RJ11', 'tel', 'VLS0610', 'VLS0610M', 'VLS0013', None, None),
 ('blank', 'Заглушка с суппортом', 'blank', 'VLS0801', None, None, None, None),
 ('cable', 'Вывод для кабеля до 7 мм', 'cable', 'VLS0802', None, None, None, None),
]
def avail(base, cols): return [c for c in cols if base + c in codes]
items = []
for pid, name, typ, asm, mech, cov, covm, led in P:
    if cov and not covm and ('VLSM' + cov[3:] + '09') in codes: covm = 'VLSM' + cov[3:]   # металлические накладки — по прайсу
    it = {'id': pid, 'n': name, 'type': typ, 'asm': asm, 'mech': mech, 'cov': cov, 'covM': covm, 'led': led}
    it['cS'] = [c for c in S70 if asm + c in codes or (cov and cov + c in codes)]
    it['cA'] = avail(asm, S70)   # цвета, в которых есть собранное изделие
    it['cM'] = avail(covm, MET) if covm else []
    items.append(it)
# Серия M25 (артикулы VLM — по сайту voltum.ru): только собранные изделия, цвета 02 / 03 / 08
M25 = {'sw1': 'VLM0101', 'sw1_led': 'VLM0102', 'sw2': 'VLM0201', 'sw2_led': 'VLM0202', 'pass1': 'VLM0103', 'push1': 'VLM0106', 'sock': 'VLM0401', 'sock_sh': 'VLM0402', 'sock_lid': 'VLM0403', 'rj45': 'VLM0601', 'blank': 'VLM0801', 'cable': 'VLM0802'}
for it in items:
    b = M25.get(it['id'])
    if b: it['m25'] = b; it['cM25'] = [c for c in ['02', '03', '08'] if b + c in codes]
# Серия S80 (артикулы VLF): механизм + клавиша/накладка, пока только белый матовый (02); часть позиций «скоро в продаже»
S80 = {'sw1': ('VLF0101M', 'VLF0001'), 'sw1_led': ('VLF0102M', 'VLF0002'), 'pass1': ('VLF0103M', 'VLF0001'), 'pass1_led': ('VLF0104M', 'VLF0002'), 'cross1': ('VLF0105M', 'VLF0001'),
       'push1': ('VLF0106M', 'VLF0001'), 'sw2': ('VLF0201M', 'VLF0003'), 'sw2_led': ('VLF0202M', 'VLF0004'), 'pass2': ('VLF0203M', 'VLF0003'), 'pass2_led': ('VLF0204M', 'VLF0004'),
       'cross2': ('VLF0205M', 'VLF0003'), 'push2': ('VLF0206M', 'VLF0003'), 'blind': ('VLF0207M', None), 'sock': ('VLF0401M', 'VLF0006'), 'sock_sh': ('VLF0401M', 'VLF0007'),
       'rj45': ('VLF0601M', 'VLF0013'), 'rj45x2': ('VLF0602M', None), 'hdmi': ('VLF0606M', None), 'tv_rj': ('VLF0607M', None), 'cable': ('VLF0802M', None)}
for it in items:
    m = S80.get(it['id'])
    if m and m[0] in codes: it['s80'] = {'mech': m[0], 'cov': m[1], 'c': [c for c in ['02'] if m[1] and m[1] + c in codes]}
frames = {'plastic': {'n': 'Рамка пластиковая', 'base': 'VLS100', 'cols': S70}, 'glass': {'n': 'Рамка стеклянная', 'base': 'VLS110', 'cols': S70}, 'metal': {'n': 'Рамка металлическая', 'base': 'VLSM120', 'cols': MET}, 'm25': {'n': 'Рамка M25', 'base': 'VLM100', 'cols': ['02', '03', '08']}, 's80': {'n': 'Лицевая панель S80', 'base': 'VLF100', 'cols': ['02']}}
for f in frames.values():
    f['avail'] = {str(g): [c for c in f['cols'] if f'{f["base"]}{g}{c}' in codes] for g in range(1, 6)}
# цены РРЦ (None — «скоро в продаже») и статусы — для КП
prices = {a: x.get('p') for a, x in PRICE.items()}; status = {a: x['st'] for a, x in PRICE.items() if x.get('st') in ('Скоро в продаже', 'Акция')}
json.dump({'colors': COLORS, 'S70': S70, 'MET': MET, 'items': items, 'frames': frames, 'extra': {'kozhuh': 'VLS0806', 'tsensor': 'VLS0805', 'support2_s80': 'VLF1302'},
           'prices': prices, 'status': status, 'priceDate': next((x['src'] for x in PRICE.values()), '')},
          open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
for it in items: print(it['id'], len(it['cS']), len(it['cM']))
print({k: {g: len(v) for g, v in f['avail'].items()} for k, f in frames.items()})
