// 3D-модель из медиабанка → лёгкий GLB для «План и 3D»: убрать лишние объекты (лампа рядом, плоскости), привести к метрам
// по габаритам каталога, упростить сетку, сжать (meshopt), текстуры — webp 512.
// node scripts/model_optimize.mjs in.glb out.glb <диаметр_или_длина_мм> <высота_мм> [вершин=30000]
// Зависимости (ставятся отдельно): @gltf-transform/core, /extensions, /functions, meshoptimizer, sharp.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, getBounds, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { meshopt } from '@gltf-transform/functions';

const [, , IN, OUT, DMS, HS, VMAX] = process.argv;
const DM = +DMS || 0, H = +HS || 0, MAXV = +VMAX || 30000;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN), root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];

// 1) лишние объекты: оставить связную группу с наибольшим объёмом (по пересечению габаритов)
const meshNodes = []; scene.traverse(n => { if (n.getMesh()) { const b = getBounds(n); if (isFinite(b.min[0])) meshNodes.push({ n, b }); } });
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
console.log(JSON.stringify({ removed, unit: k, wall, rotY, size_m: sz.map(v => +(v * k).toFixed(3)), verts, ratio: +ratio.toFixed(3) }));
