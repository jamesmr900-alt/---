"""Сборка data/catalog.json из прайс-листов Maytoni (РРЦ *_2026_NEW.xlsx) и maytoni_catalog.xlsx.
Запуск:  python scripts/build_catalog.py <папка_с_прайсами> data/catalog.json
Имена файлов ищутся по шаблонам ниже — при новых прайсах поправьте шаблоны."""
import pandas as pd, json, glob, re, math
import sys
U=(sys.argv[1] if len(sys.argv)>1 else '.').rstrip('/')+'/'
def f(p): return glob.glob(U+p)[0]
src={'Technical':f('*Technical_2026_NEW.xlsx'),'Decor':f('*____Maytoni_2026_NEW.xlsx'),'Outdoor':f('*Outdoor_2026_NEW.xlsx'),
     'Ledstrip':f('*Ledstrip_2026_NEW.xlsx'),'Control':f('*Lighting_control_2026_NEW.xlsx'),'Voltega':f('*Voltega_2026_NEW.xlsx')}
if glob.glob(U+'*Freya_2026_NEW*.xlsx'): src['Freya']=f('*Freya_2026_NEW*.xlsx')   # Freya — свой прайс (декоративный свет)
def num(v):
    if v is None or (isinstance(v,float) and math.isnan(v)): return None
    if isinstance(v,(int,float)): return round(float(v),2)
    m=re.search(r'\d+(?:[.,]\d+)?',str(v)); return round(float(m.group().replace(',','.')),2) if m else None
def s(v):
    if v is None or (isinstance(v,float) and math.isnan(v)): return None
    v=str(v).strip(); return v or None
out={}
for cat,p in src.items():
    d=pd.read_excel(p,header=3,dtype={'Артикул':str})
    for _,r in d.iterrows():
        a=s(r.get('Артикул'))
        if not a or re.search(r'[а-яА-ЯёЁ]', a): continue   # строки-разделы прайса («Хрусталь», «Лофт») — не артикулы
        if 'Бренд' in r and s(r['Бренд']) is None: continue
        g=lambda *ks: next((r[k] for k in ks if k in r and s(r[k]) is not None),None)
        it=dict(a=a,g=cat,n=s(g('Полное наименование','Наименование (тип)')),c=s(g('Коллекция')),se=s(g('Серия')),
            t=s(g('Тип светильника','Тип продукта','Наименование (тип)')),col=s(g('Цвет','Цвет араматуры','Цвет свечения')),
            st=s(g('Статус')),p=num(g('РРЦ, руб.','РРЦ, шт','РРЦ')),pm=num(g('РРЦ, м')),
            w=num(g('Мощность','Мощность, W','Выходная мощность')),lm=num(g('Световой Поток','Световой поток, Лм')),
            k=s(g('Цветовая температура','Цветовая температура, K','Цветовая температура, К')),ang=num(g('Угол рассеивания')),
            ip=s(g('IP','Класс IP')),cap=s(g('Цоколь')),dim=s(g('Диммирование','Диммируемая')),ctl=s(g('Управление')),
            h=num(g('Высота','Высота, мм','Высота мм')),l=num(g('Длина','Длина мм','Глубина')),wd=num(g('Ширина','Ширина мм')),dm=num(g('Диаметр','Диаметр, мм','Диаметр мм')),
            cri=num(g(' CRI')),led=num(g('Количество LED')),mw=num(g('Максимальная Ширина Светодиодной Ленты')),ledt=s(g('Тип Светодиодов')),nl=num(g('Кол-во','Кол-во источников света')),comp=s(g('Совместимость')),acc=s(g('Комплектующие')),v=s(g('Выходное напряжение','Питание, В')),i=s(g('Выходной ток')))
        if not it.get('n'):
            it['n']=' '.join(str(v) for v in [it.get('t'),it.get('se'),(f"{int(it['nl'])}*{it['cap']}" if it.get('nl') and it.get('cap') else it.get('cap')),it.get('col')] if v)
        out[a]={k:v for k,v in it.items() if v is not None}
c=pd.read_excel(f('*maytoni_catalog.xlsx'),sheet_name=0,dtype={'Артикул':str})
add=0
for _,r in c.iterrows():
    a=s(r['Артикул']); 
    if not a: continue
    it=out.get(a)
    m={'w':'Мощность, Вт','lm':'Световой поток, лм (лм/м для лент)','k':'Цвет. темп., K','ang':'Угол, °','ip':'IP','cri':'CRI'}
    if it is None:
        it=dict(a=a,g='Catalog',t=s(r['Тип']),se=s(r['Серия']),col=s(r['Цвет/отделка']),st='нет в прайсе 2026'); out[a]=it; add+=1
    for k,col in m.items():
        if k not in it:
            v=r[col]; v=(num(v) if k in('w','lm','ang','cri') else s(v))
            if v is not None: it[k]=v
    if 'ds' not in it and s(r['Описание серии']): it['ds']=s(r['Описание серии'])[:200]
print(len(out),'added',add)
d=list(out.values())
for x in d:
    x.pop('ds',None)
    for k in list(x):
        v=x[k]
        if isinstance(v,str):
            v=v.replace('\xa0',' ').strip(); x[k]=v
            if v in('-','—','0','nan',''): del x[k]
    if 'ang' not in x and x.get('n'):
        m=re.search(r'(\d{2,3})\s*°',x['n'])
        if m: x['ang']=float(m.group(1))
    if 'lm' not in x and x.get('n'):
        m=re.search(r'(\d{3,5})\s*[Лл]м',x['n'])
        if m: x['lm']=float(m.group(1))
    if 'ip' in x:
        m=re.search(r'\d{2}',str(x['ip'])); x['ip']='IP'+m.group() if m else x['ip']
    if 'k' in x and re.fullmatch(r'\d+\.0',str(x['k'])): x['k']=str(x['k'])[:-2]
# новинки без названия в прайсе
for x in d:
    if x['a'] in ('TRA034DR-300W-DD-W','TRA034DR-300W-DD-B') and not x.get('n'):
        x['n']='Источник напряжения встраиваемый Exility 48В, 300Вт универсальный, '+('белый' if x['a'].endswith('W') else 'черный')
        x.setdefault('c','Блоки питания 48В'); x.setdefault('comp','Магнитная трековая система 23мм EXILITY')
# Radity Dim Smart: блок питания 48 В со встроенным управлением ZigBee (светильники Dim Smart, Basity, Axity — ШИМ и ЦТ направлением тока)
for x in d:
    if x['a'].startswith('TRA086DR-') and '-DSZ-' in x['a'] and not x.get('n'):
        w = x['a'].split('-')[1].replace('W', ''); x['n'] = f'Источник напряжения встраиваемый Radity 48В, {w}Вт, Dim Smart ZigBee, ' + ('белый' if x['a'].endswith('W') else 'черный')
        x.setdefault('c', 'Блоки питания 48В'); x.setdefault('comp', 'Магнитная трековая система 25мм RADITY'); x.setdefault('w', float(w)); x.setdefault('v', 'DC 48 В')
# DALI: 721013 — ретранслятор (адреса), 721014 — усилитель длины шины (в прайсе ошибочно как источник напряжения)
for x in d:
    if x['a']=='721013': x.update(n='Ретранслятор DALI — устройства за ним занимают один адрес (до 64 на выход)', t='усилитель', se='DALI', c='DALI'); x.pop('w',None)
    if x['a']=='721014': x.update(n='Усилитель DALI для увеличения длины шины', t='усилитель', se='DALI', c='DALI'); x.pop('w',None)
# товары с сайта maytoni.ru, которых нет в прайсах 2026 (добавлены по просьбе заказчика)
EXTRA = [{"a": "C038WL-L3B3K1", "g": "Decor", "n": "Настенный светильник (бра) Mirax встраиваемый - Черный", "c": "Modern", "se": "Mirax", "t": "Настенный светильник (бра)", "col": "Черный", "st": "Матрица", "p": 6490, "w": 3, "h": 87.5, "l": 41.3, "wd": 79.5, "lm": 200, "k": "3000", "ang": 23, "ip": "IP20", "cri": 96, "i": 1, "mat": "Металл", "note": "Встраиваемое бра с минимальной толщиной основания: монтаж в бетон, ГКЛ и «тихие» стены из ткани, всё для монтажа в комплекте. Поворотный спот, кнопка на корпусе. Драйвер 3 Вт 650 мА. Источник: maytoni.ru (03.12.2026)"}]
for e in EXTRA:
    if not any(x['a'] == e['a'] for x in d): d.append(dict(e))
dst=sys.argv[2] if len(sys.argv)>2 else 'data/catalog.json'
# цены с сайта maytoni.ru для позиций, которых нет в прайсах 2026 или они там без цены (data/site-prices.json; собирается со страниц товаров)
import os
SITE = 'data/site-prices.json'
if os.path.exists(SITE):
    NRM = lambda v: re.sub(r'[^a-z0-9а-я]', '', v.lower()); sp = json.load(open(SITE)); byn = {}
    for x in d: byn.setdefault(NRM(x['a']), []).append(x)
    for e in sp['items']:
        xs = byn.get(NRM(e['a'])) or []
        if any(y.get('p') and y.get('g') != 'Catalog' for y in xs): continue   # уже есть в прайсе (под другим написанием артикула)
        x = next((y for y in xs if y['a'] == e['a']), xs[0] if xs else None)
        if x is None: x = {'a': e['a'], 'g': 'Catalog'}; d.append(x)
        x['p'] = e['p']; x['st'] = 'цена с сайта ' + sp['date']
        if e.get('n'): x['n'] = e['n']
        if x.get('g') == 'Catalog':
            a = e['a'].upper(); x['g'] = 'Decor' if re.match(r'(DIA|H\d|MOD|P\d|C\d{3}[A-Z]{2}-\d)', a) else 'Control' if re.match(r'(71\d{4}|72\d{4})$', a) else 'Technical'
# поля, которых нет в новых прайсах (фото i/ph, комплектность, из прежних прайсов и maytoni_catalog), берутся из прежнего каталога;
# позиции, которых нет нигде, остаются как «снят с прайса» (старые КП и проекты их находят)
if os.path.exists(dst):
    KEEP = {'i', 'ph', 'acc', 'comp', 'v', 'mat', 'ang', 'lm', 'led', 'ledt', 'mw', 'nl', 'h', 'l', 'wd', 'dm', 'cap', 'cri', 'w', 'k', 'ip', 't', 'dim', 'c', 'n', 'note', 'se', 'col', 'surf', 'mount'}
    prev = {x['a']: x for x in json.load(open(dst)) if x.get('g') != 'Voltum'}; have = {x['a'] for x in d}
    for x in d:
        o_ = prev.get(x['a'])
        if o_:
            for k in KEEP:
                if k not in x and k in o_: x[k] = o_[k]
    for a, o_ in prev.items():
        if a not in have: y = {k: v for k, v in o_.items() if k in KEEP or k in ('a', 'se')}; y.update(g='Catalog', st='снят с прайса'); d.append(y)
# ЭУИ Voltum: свой прайс РРЦ (scripts/voltum_price.py); нет файла в папке — раздел берётся из прежнего каталога
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
vf=glob.glob(U+'*Voltum*.xlsx')
if vf:
    import voltum_price; d=[x for x in d if x.get('g')!='Voltum']+voltum_price.items(vf[0])
elif os.path.exists(dst):
    d=[x for x in d if x.get('g')!='Voltum']+[x for x in json.load(open(dst)) if x.get('g')=='Voltum']
json.dump(d,open(dst,'w'),ensure_ascii=False,separators=(',',':'))
print('saved',dst,len(d))
