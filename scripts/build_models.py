"""Пакетная конвертация 3D-моделей медиабанка Maytoni в GLB для «План и 3D».
python scripts/build_models.py <Decor|Technical|Outdoor|Freya> [потоков]   (ONLY=рег.выражение/список артикулов — пересобрать выборочно)
Нужно (во временной папке C, см. ниже): npm i fbx2gltf obj2gltf @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp node-unrar-js,
туда же скопировать scripts/model_optimize.mjs как model_optimize_v2.mjs; распаковщик rar — /tmp/bars/unrar/x.mjs (node-unrar-js).
Результат — data/models/<артикул>.glb; дальше файлы кладутся в ветку models (jsDelivr), в main — только data/models/index.json."""
import json, os, sys, subprocess, shutil, glob, concurrent.futures as cf, time, urllib.request
REPO='/home/claude/---'; C='/tmp/work/conv'; W='/tmp/work/mb'; os.makedirs(W, exist_ok=True)
M=json.load(open(REPO+'/data/media/index.json')); CAT={x['a']:x for x in json.load(open(REPO+'/data/catalog.json'))}
group=sys.argv[1] if len(sys.argv)>1 else 'Decor'
if group=='Freya': arts=[a for a,m in M.items() if m.get('b')=='Freya' and m.get('mx')]
else: arts=[a for a,x in CAT.items() if x.get('g')==group and x.get('p') and M.get(a,{}).get('mx')]
arts=[a for a in arts if group!='Technical' or 'светильник' in (CAT.get(a,{}).get('t') or '').lower()]   # только светильники (шинопроводы, коннекторы, блоки — не нужны в 3D)
arts.sort(key=lambda a: 0 if ('рек' in (CAT.get(a,{}).get('t') or '') or 'Трековый' in (CAT.get(a,{}).get('n') or '')) else 1)   # трековые первыми
OUT=REPO+'/data/models'; ONLY=os.environ.get('ONLY'); FORCE=lambda a: bool(ONLY)
if ONLY: arts=[a for a in arts if a in ONLY.split(',')] if ',' in ONLY or ONLY in M else [a for a in arts if __import__('re').search(ONLY,a)]
log=open(f'{W}/log_{group}.jsonl','a')
def run(cmd, t=300): return subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=t)
def one(a):
    dst=f'{OUT}/{a}.glb'
    if os.path.exists(dst) and not FORCE(a): return 'skip'
    m=M[a]; x=CAT.get(a,{}); d=f'{W}/{a}'; shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    try:
        url='https://media.maytoni.ru/raw/'+m['mx'][0]; arc=d+'/a'+os.path.splitext(url)[1].lower()
        for t in range(3):
            try: urllib.request.urlretrieve(url, arc); break
            except Exception: time.sleep(3)
        if arc.endswith('.zip'): run(f'unzip -o -q "{arc}" -d "{d}/x"')
        else: run(f'cd /tmp/bars/unrar && node x.mjs "{arc}" "{d}/x"')
        for inner in [f for f in glob.glob(d+'/x/**/*', recursive=True) if f.lower().endswith(('.rar','.zip'))]:   # архив в архиве
            if inner.lower().endswith('.zip'): run(f'unzip -o -q "{inner}" -d "{inner}_x"')
            else: run(f'cd /tmp/bars/unrar && node x.mjs "{inner}" "{inner}_x"')
        fs=[f for f in glob.glob(d+'/x/**/*', recursive=True) if os.path.isfile(f)]
        fbx=[f for f in fs if f.lower().endswith('.fbx')]; obj=[f for f in fs if f.lower().endswith('.obj')]; glbs=[f for f in fs if f.lower().endswith(('.glb','.gltf'))]
        src=glbs[0] if glbs else None; raw=d+'/raw.glb'
        if not src and fbx:
            r=run(f'{C}/node_modules/fbx2gltf/bin/Linux/FBX2glTF -b -i "{max(fbx,key=os.path.getsize)}" -o "{d}/raw"'); src=raw if os.path.exists(raw) else None
        if not src and obj:
            r=run(f'node {C}/node_modules/obj2gltf/bin/obj2gltf.js -i "{max(obj,key=os.path.getsize)}" -o "{raw}" -b'); src=raw if os.path.exists(raw) else None
        if not src: log.write(json.dumps({'a':a,'err':'нет fbx/obj','files':[os.path.basename(f) for f in fs][:8]},ensure_ascii=False)+'\n'); return 'nosrc'
        dm=x.get('dm') or x.get('l') or 0; h=x.get('h') or 0
        for mv in ((10000, 4000) if group!='Technical' else (6000, 3000)):
            wall = '1' if ('WL' in a.upper() or (x.get('n') or M[a].get('n') or '').startswith('Настенный')) else '0'
            track = '1' if (x.get('n') or '').startswith('Трековый') else '0'
            r=run(f'cd {C} && TRACK={track} WALL={wall} node model_optimize_v2.mjs "{src}" "{d}/o.glb" {dm} {h} {mv}', 400)
            if os.path.exists(d+'/o.glb') and os.path.getsize(d+"/o.glb")<(200000 if group!="Technical" else 150000): break
        if not os.path.exists(d+'/o.glb'): log.write(json.dumps({'a':a,'err':'optimize','msg':(r.stderr or '')[-300:]},ensure_ascii=False)+'\n'); return 'fail'
        shutil.move(d+'/o.glb', dst); log.write(json.dumps({'a':a,'ok':os.path.getsize(dst),'info':r.stdout.strip()[-200:]},ensure_ascii=False)+'\n'); log.flush(); return 'ok'
    except Exception as e:
        log.write(json.dumps({'a':a,'err':str(e)[:200]})+'\n'); return 'fail'
    finally: shutil.rmtree(d, ignore_errors=True)
print(group, len(arts), flush=True)
with cf.ThreadPoolExecutor(int(sys.argv[2]) if len(sys.argv)>2 else 6) as ex:
    res=list(ex.map(one, arts))
print({k:res.count(k) for k in set(res)}, flush=True)
