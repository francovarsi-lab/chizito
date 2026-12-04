// Cara de preocupado (src/adventure/face.ts, `planFace`): lee boca, ojos, cejas y pelo de la cara de ketchup y la deforma.
// Usa la criatura de ejemplo (cara ENOJADA de varios trazos) y dos caras sintéticas. Uso: node scripts/face-test.mjs
import { createServer } from 'vite';
import fs from 'node:fs';
globalThis.location ??= new URL('http://localhost/'); // config.ts lee la URL al importarse
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { planFace } = await server.ssrLoadModule('/src/adventure/face.ts');
  // Misma proyección que worriedFace: cilíndricas alrededor del eje X, ángulo × radio medio = x.
  const project = (file) => {
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ks = d.pieces.filter((p) => p.type === 'ketchup' && p.parentId === 'root');
    let ny = 0, nz = 0;
    for (const k of ks) for (let i = 0; i + 2 < k.params.normals.length; i += 3) { ny += k.params.normals[i + 1]; nz += k.params.normals[i + 2]; }
    const L = Math.hypot(ny, nz); ny /= L; nz /= L;
    const ry = -nz, rz = ny;
    const raw = ks.map((k) => { const P = k.params.points, o = []; for (let i = 0; i + 2 < P.length; i += 3) o.push({ th: Math.atan2(P[i + 1] * ry + P[i + 2] * rz, P[i + 1] * ny + P[i + 2] * nz), rho: Math.hypot(P[i + 1], P[i + 2]), y: P[i] }); return o; });
    const R = raw.flat().reduce((a, p) => a + p.rho, 0) / raw.flat().length;
    return raw.map((s) => s.map((p) => ({ x: p.th * R, y: p.y })));
  };
  const mid = (pts) => pts.reduce((a, p) => a + p.x, 0) / pts.length;
  // Lado de adentro de la ceja (el más cercano al centro de la cara) más alto que el de afuera.
  const innerUp = (pts, cx) => {
    const s = [...pts].sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx));
    return s[0].y - s[s.length - 1].y;
  };
  // Comisuras respecto del centro de la boca (negativo = hacia abajo).
  const corners = (pts) => {
    const xs = pts.map((p) => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs), c = (x0 + x1) / 2, w = (x1 - x0) / 2;
    const ends = pts.filter((p) => Math.abs(p.x - c) > 0.7 * w), center = pts.filter((p) => Math.abs(p.x - c) < 0.3 * w);
    const my = (a) => a.reduce((s, p) => s + p.y, 0) / a.length;
    return my(ends) - my(center);
  };

  console.log('Criatura de ejemplo (cara enojada):');
  const S = project('public/assets/creatures/criatura-20261011-1623.json');
  const p = planFace(S);
  ok(p.role[8] === 'mouth' && p.role[9] === 'mouth', `boca = trazo 8 con la lengua 9 (${p.role[8]}, ${p.role[9]})`);
  ok(p.role[0] === 'brow' && p.role[1] === 'brow', `cejas = trazos 0 y 1 (${p.role[0]}, ${p.role[1]})`);
  ok(p.role[10] === 'hair', `el trazo de arriba es pelo, no ceja (${p.role[10]})`);
  ok([2, 3, 4, 5, 6, 7].every((i) => p.role[i] === 'eye' || (i === 4 && p.role[i] === 'eye')), `ojos = trazos 2–7 (${p.role.slice(2, 8)})`);
  const cx = (mid(S[2]) + mid(S[7])) / 2;
  for (const b of [0, 1]) {
    ok(innerUp(S[b], cx) < 0, `ceja ${b}: enojada al principio (adentro abajo)`);
    ok(innerUp(p.target[b], cx) > 0.0008, `ceja ${b}: preocupada (adentro arriba ${(innerUp(p.target[b], cx) * 1000).toFixed(2)} mm)`);
  }
  // Boca abierta (triángulo): más angosta y más alta, y las puntas de los costados bajan respecto de arriba.
  const box = (pts) => { const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y); return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), top: Math.max(...ys) }; };
  const sides = (pts) => { const s = [...pts].sort((a, b) => a.x - b.x); return (s[0].y + s[s.length - 1].y) / 2 - box(pts).top; };
  const m0 = S[8], m1 = p.target[8];
  ok(box(m1).w < box(m0).w && box(m1).h > box(m0).h, 'boca abierta: más angosta y más alta');
  ok(sides(m1) < sides(m0) - 0.0003, `boca: los costados bajan (${(sides(m0) * 1000).toFixed(2)} → ${(sides(m1) * 1000).toFixed(2)} mm)`);
  ok(p.target[10].every((q, i) => q.x === S[10][i].x && q.y === S[10][i].y), 'el pelo no se mueve');
  // El ojo de varios trazos se agranda entero (alrededor de UN centro): el puntito 4 se aleja del centro del ojo, no queda quieto.
  ok(Math.hypot(p.target[4][0].x - S[4][0].x, p.target[4][0].y - S[4][0].y) > 1e-5, 'el ojo de varios trazos se mueve como un rasgo');

  console.log('Cara clásica sintética (dos puntitos, sonrisa):');
  const dot = (x, y) => Array.from({ length: 6 }, (_, i) => ({ x: x + 0.0006 * Math.cos(i), y: y + 0.0006 * Math.sin(i) }));
  const smile = Array.from({ length: 11 }, (_, i) => { const u = i / 10 - 0.5; return { x: u * 0.008, y: 0.004 + 0.008 * u * u }; });
  const q = planFace([dot(-0.003, 0.013), dot(0.003, 0.013), smile]);
  ok(q.role[2] === 'mouth' && q.role[0] === 'eye' && q.role[1] === 'eye', `roles (${q.role})`);
  ok(q.added.length === 2, 'sin cejas: le agrega dos');
  for (const a of q.added) ok(innerUp(a.target, 0) > 0.0005, 'ceja agregada en "/ \\"');
  ok(corners(smile) > 0 && corners(q.target[2]) < 0, 'la sonrisa pasa a comisuras abajo');

  console.log('Cejas planas y una sola ceja:');
  const line = (x0, x1, y) => Array.from({ length: 8 }, (_, i) => ({ x: x0 + (x1 - x0) * i / 7, y }));
  const r = planFace([dot(-0.003, 0.012), dot(0.003, 0.012), line(-0.0045, -0.0015, 0.0155), line(0.0015, 0.0045, 0.0155), line(-0.003, 0.003, 0.004)]);
  ok(r.role[2] === 'brow' && r.role[3] === 'brow', `cejas planas detectadas (${r.role})`);
  ok(innerUp(r.target[2], 0) > 0.0008 && innerUp(r.target[3], 0) > 0.0008, 'cejas planas → "/ \\"');
  const u = planFace([dot(-0.003, 0.012), dot(0.003, 0.012), line(-0.005, 0.005, 0.0155), line(-0.003, 0.003, 0.004)]);
  ok(u.role[2] === 'brow', `una sola ceja (${u.role})`);
  const peak = (pts) => { const c = pts.filter((p) => Math.abs(p.x) < 0.0015), e = pts.filter((p) => Math.abs(p.x) > 0.0035); return c.reduce((a, p) => a + p.y, 0) / c.length - e.reduce((a, p) => a + p.y, 0) / e.length; };
  ok(peak(u.target[2]) > 0.001, 'una sola ceja → sube al medio');
} finally {
  await server.close();
}
console.log(`\n${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
