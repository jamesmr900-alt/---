// 3D-модель из медиабанка → лёгкий GLB для «План и 3D»: убрать лишние объекты (лампа рядом, плоскости), привести к метрам
// по габаритам каталога, упростить сетку, сжать (meshopt), текстуры — webp 512.
// node scripts/model_optimize.mjs in.glb out.glb <диаметр_или_длина_мм> <высота_мм> [вершин=30000]
// Зависимости (ставятся отдельно): @gltf-transform/core, /extensions, /functions, meshoptimizer, sharp.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, getBounds, flatten, join, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { meshopt } from '@gltf-transform/functions';

const [, , IN, OUT, DMS, HS, VMAX] = process.argv;
const DM = +DMS || 0, H = +HS || 0, MAXV = +VMAX || 30000;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN), root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];

let cut = 0;
if (process.env.TRACK === '1') {
  const A = getBounds(scene), hx = Math.max(A.max[0] - A.min[0], A.max[2] - A.min[2]), top = A.max[1], H = A.max[1] - A.min[1];
  // 0а) шинопровод внутри общей сетки: разбить на связные куски по треугольникам и выкинуть длинные тонкие у верха
  scene.traverse(n => { const mesh = n.getMesh(); if (!mesh) return; const m = n.getWorldMatrix();
    for (const p of mesh.listPrimitives()) { const P = p.getAttribute('POSITION'), I = p.getIndices(); if (!P || !I) continue;
      const nv = P.getCount(), par = new Int32Array(nv).map((_, i) => i), f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
      const idx = I.getArray(); for (let t = 0; t < idx.length; t += 3) { const a = f(idx[t]), b = f(idx[t + 1]), c = f(idx[t + 2]); par[b] = a; par[f(c)] = a; }
      // склеить совпадающие по координатам вершины (швы UV)
      const key = new Map(), v = [0, 0, 0]; for (let i = 0; i < nv; i++) { P.getElement(i, v); const k = v.map(x => Math.round(x * 1e4)).join(','); if (key.has(k)) { const a = f(key.get(k)), b = f(i); if (a !== b) par[b] = a; } else key.set(k, i); }
      const bb = new Map(); for (let i = 0; i < nv; i++) { P.getElement(i, v); const x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], z = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14];
        const r = f(i); let b = bb.get(r); if (!b) bb.set(r, b = [x, y, z, x, y, z]); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], y); b[5] = Math.max(b[5], z); }
      const bad = new Set(); for (const [r, b] of bb) { const ex = Math.max(b[3] - b[0], b[5] - b[2]), ey = b[4] - b[1]; if (ex >= 0.6 * hx && ey <= 0.3 * ex && b[4] >= top - 0.12 * H) bad.add(r); }
      if (!bad.size || bad.size === bb.size) continue;
      // остаток должен быть заметно короче шинопровода
      let rx0 = 1e9, rx1 = -1e9, rz0 = 1e9, rz1 = -1e9; for (const [r, b] of bb) if (!bad.has(r)) { rx0 = Math.min(rx0, b[0]); rx1 = Math.max(rx1, b[3]); rz0 = Math.min(rz0, b[2]); rz1 = Math.max(rz1, b[5]); }
      if (Math.max(rx1 - rx0, rz1 - rz0) >= 0.6 * hx) continue;
      const keep = []; for (let t = 0; t < idx.length; t += 3) if (!bad.has(f(idx[t]))) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      I.setArray(nv > 65535 ? new Uint32Array(keep) : new Uint16Array(keep)); compactPrimitive(p); cut += bad.size; } });
  const cand = []; scene.traverse(n => { if (!n.getMesh()) return; const b = getBounds(n); if (!isFinite(b.min[0])) return;
    const ex = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]), ey = b.max[1] - b.min[1];
    if (ex >= 0.6 * hx && ey <= 0.3 * ex && b.max[1] >= top - 0.12 * H) cand.push(n); });
  let left = 0; scene.traverse(n => { if (n.getMesh() && !cand.includes(n)) left++; });
  // убирать, только если сам светильник заметно короче куска шинопровода (линейные трековые — не трогать)
  const rest = []; scene.traverse(n => { if (n.getMesh() && !cand.includes(n)) rest.push(getBounds(n)); });
  const rx = rest.length ? Math.max(Math.max(...rest.map(b => b.max[0])) - Math.min(...rest.map(b => b.min[0])), Math.max(...rest.map(b => b.max[2])) - Math.min(...rest.map(b => b.min[2]))) : 0;
  const cx = Math.min(...cand.map(n => { const b = getBounds(n); return Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]); }));
  if (cand.length && left && rx < 0.6 * cx) cand.forEach(n => n.setMesh(null));
}
// 1) лишние объекты: оставить связную группу с наибольшим объёмом (по пересечению габаритов)
const meshNodes = []; scene.traverse(n => { if (n.getMesh()) { const b = getBounds(n); if (isFinite(b.min[0])) meshNodes.push({ n, b }); } });
// 0) трековые (TRACK=1): в модели часто есть кусок шинопровода — убрать (длинная тонкая деталь у верха модели)
const all = getBounds(scene), diag = Math.hypot(...[0, 1, 2].map(i => all.max[i] - all.min[i])) || 1, pad = diag * 0.02;
const par = meshNodes.map((_, i) => i), f = i => par[i] === i ? i : (par[i] = f(par[i]));
const hit = (a, b) => [0, 1, 2].every(i => a.min[i] - pad <= b.max[i] && b.min[i] - pad <= a.max[i]);
for (let i = 0; i < meshNodes.length; i++) for (let j = i + 1; j < meshNodes.length; j++) if (hit(meshNodes[i].b, meshNodes[j].b)) par[f(i)] = f(j);
const vol = b => [0, 1, 2].reduce((v, i) => v * Math.max(1e-9, b.max[i] - b.min[i]), 1), groups = {};
meshNodes.forEach((m, i) => { const g = f(i); (groups[g] = groups[g] || []).push(m); });
const ext = list => { const mn = [1e18, 1e18, 1e18], mx = [-1e18, -1e18, -1e18]; list.forEach(({ b }) => { for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], b.min[i]); mx[i] = Math.max(mx[i], b.max[i]); } }); return { min: mn, max: mx }; };
const best = Object.values(groups).sort((a, b) => vol(ext(b)) - vol(ext(a)))[0] || [];
let removed = 0; for (const m of meshNodes) if (!best.includes(m)) { m.n.setMesh(null); removed++; }
const bb = ext(best), sz = [0, 1, 2].map(i => bb.max[i] - bb.min[i]);

// 2) единицы → метры по габаритам каталога (ширина/диаметр, иначе высота), иначе по порядку величины
const width = Math.max(sz[0], sz[2]), cand = [1, 0.01, 0.001];
let k;
const near = (v, want) => Math.abs(Math.log(v / want));
if (DM > 0 && width > 0) k = cand.sort((a, b) => near(a * width, DM / 1000) - near(b * width, DM / 1000))[0];
else if (H > 0 && sz[1] > 0) k = cand.sort((a, b) => near(a * sz[1], H / 1000) - near(b * sz[1], H / 1000))[0];
else { const e = Math.max(...sz); k = e > 400 ? 0.001 : e > 4 ? 0.01 : 1; }
// 2б) настенные (WALL=1): найти сторону крепления (плоская площадка — больше всего вершин у края габарита) и развернуть её назад (−Z), к стене
let rotY = 0, wall = process.env.WALL === '1';
if (wall) {
  const cnt = { '+x': 0, '-x': 0, '+z': 0, '-z': 0 }, tol = [sz[0] * 0.03, 0, sz[2] * 0.03];
  for (const { n } of best) { const m = n.getWorldMatrix(), mesh = n.getMesh(); if (!mesh) continue;
    for (const p of mesh.listPrimitives()) { const A = p.getAttribute('POSITION'); if (!A) continue; const v = [0, 0, 0];
      for (let i = 0; i < A.getCount(); i++) { A.getElement(i, v); const x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], z = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14];
        if (x >= bb.max[0] - tol[0]) cnt['+x']++; if (x <= bb.min[0] + tol[0]) cnt['-x']++; if (z >= bb.max[2] - tol[2]) cnt['+z']++; if (z <= bb.min[2] + tol[2]) cnt['-z']++; } } }
  const side = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
  rotY = { '-z': 0, '+z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[side];   // поворот вокруг Y, чтобы крепление ушло в −Z
}
const wrap = doc.createNode('maytoni-root').setScale([k, k, k]).setTranslation([-(bb.min[0] + bb.max[0]) / 2 * k, -bb.max[1] * k, -(bb.min[2] + bb.max[2]) / 2 * k]);
for (const c of scene.listChildren()) { scene.removeChild(c); wrap.addChild(c); }
const rot = doc.createNode('maytoni-rot').setRotation([0, Math.sin(rotY / 2), 0, Math.cos(rotY / 2)]); rot.addChild(wrap);
// у настенных начало координат — на стене (задняя плоскость), по центру сверху
const depth = (rotY === 0 || rotY === Math.PI ? sz[2] : sz[0]) * k;
const top = doc.createNode('maytoni-top').setTranslation([0, 0, wall ? depth / 2 : 0]); top.addChild(rot);
scene.addChild(top);
scene.setExtras({ maytoni: { meters: true, unit: k, wall } });   // для viz3d: модель уже в метрах, верх по центру в (0,0,0)

// 3) упрощение и сжатие
let verts = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) verts += p.getAttribute('POSITION') ? p.getAttribute('POSITION').getCount() : 0;
const ratio = Math.min(1, MAXV / Math.max(1, verts));
await doc.transform(prune(), dedup(), flatten(), join(), weld(),
  ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 })] : []),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+process.env.TEX || 256, +process.env.TEX || 256], quality: 70 }), prune(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, doc);
console.log(JSON.stringify({ railCut: cut, removed, unit: k, wall, rotY, size_m: sz.map(v => +(v * k).toFixed(3)), verts, ratio: +ratio.toFixed(3) }));
