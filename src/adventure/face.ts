/**
 * CARA DE PREOCUPADO para la caída: interpreta la cara que el jugador le dibujó con ketchup (trazos sobre el chizito) y la
 * deforma. Sólo cuentan los trazos hechos sobre el chizito raíz. Cómo los lee (`planFace`, en el plano de la cara: x a lo
 * ancho, y a lo largo del chizito, que parado es "arriba"):
 * - BOCA: el trazo más bajo, con lo que tenga adentro (dientes, lengua). Se le doblan las comisuras hacia abajo; si es una
 *   línea, además tiembla (onda); si es abierta (cerrada o con algo adentro), se angosta y se estira hacia abajo ("¡oh, no!").
 * - CEJAS: trazos alargados (en cualquier ángulo hasta ~65°) con un ojo debajo. Quedan en "/ \" (el lado de adentro arriba)
 *   PARTAN DE DONDE PARTAN: unas cejas enojadas "\ /" se dan vuelta. Una sola ceja que cruza los dos ojos se levanta al medio.
 *   Si no dibujó cejas pero hay dos ojos, se le agregan dos cejas preocupadas mientras cae.
 * - PELO: lo alargado que queda arriba de las cejas (o arriba de dos ojos a la vez) no se toca.
 * - OJOS: el resto de lo de arriba, agrupado en rasgos (un ojo hecho de varios trazos se mueve entero); se agrandan un poco.
 *   Uno al medio y más abajo que los demás es la nariz: queda igual.
 * Límite honesto: está pensado para la cara clásica (ojos arriba, boca abajo, cejas opcionales). Un dibujo raro (espirales,
 * la cara de costado, todo encimado en un solo trazo) se deforma igual pero puede no leerse tan claro.
 * Cada trazo se rehace con el mismo generador del ketchup en 3 pasos (de la cara original a la preocupada); se cambian las
 * geometrías (mismo material: no compila nada nuevo). `dispose` deja todo como estaba. Prueba: `node scripts/face-test.mjs`.
 */
import * as THREE from 'three';
import { createKetchupStroke } from '../assets/procedural/ketchup';
import { markHero } from '../render/ContactShadow';
import type { Construction } from '../model/Construction';

export interface WorriedFace {
  /** Hacia dónde mira la cara (marco del chizito raíz, perpendicular a su eje largo X). */
  normal: THREE.Vector3;
  /** 0 = la cara que dibujó, 1 = preocupada. */
  set(t: number): void;
  dispose(): void;
}

export interface P2 { x: number; y: number }
export type FaceRole = 'mouth' | 'eye' | 'brow' | 'hair' | 'other';
export interface FacePlan {
  role: FaceRole[];
  /** Forma preocupada de cada trazo (mismos puntos, movidos). */
  target: P2[][];
  /** Cejas que se agregan (si no dibujó): puntos, forma final y el trazo del ojo que tienen debajo. */
  added: { pts: P2[]; target: P2[]; near: number }[];
}

interface Box { x0: number; x1: number; y0: number; y1: number; cx: number; cy: number; w: number; h: number }
interface Shape { pts: P2[]; box: Box; closed: boolean; elong: number; dir: P2; len: number }

const STEPS = [0.34, 0.67, 1];
const BROW_SLOPE = -0.45; // la ceja baja hacia afuera ~26°

/** Lee la cara de ketchup del chizito y prepara la versión preocupada. Null si no hay cara sobre el chizito. */
export function worriedFace(c: Construction): WorriedFace | null {
  const root = c.root;
  const nodes = [...c.nodes.values()].filter((n) => n.data.type === 'ketchup' && n.parent === root);
  if (!nodes.length) return null;
  // Normal de la cara: el promedio de las normales de los trazos, sin la componente del eje largo.
  const n = new THREE.Vector3();
  for (const nd of nodes) {
    const N = (nd.data.params?.normals as number[] | undefined) ?? [];
    for (let i = 0; i + 2 < N.length; i += 3) n.add(new THREE.Vector3(0, N[i + 1], N[i + 2]));
  }
  if (n.length() < 1e-6) return null;
  n.normalize();
  const r = new THREE.Vector3(0, -n.z, n.y); // X × n: la derecha de quien mira la cara
  // Cada punto en cilíndricas alrededor del eje: ángulo × radio medio = x en el plano de la cara, el eje = y.
  let rhoSum = 0;
  let cnt = 0;
  const strokes = nodes.map((nd) => {
    const P = (nd.data.params?.points as number[] | undefined) ?? [];
    const N = (nd.data.params?.normals as number[] | undefined) ?? [];
    const mesh = (nd.object.children.find((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh | undefined) ?? null;
    const s = { mesh, orig: mesh?.geometry ?? null, seed: nd.data.seed, rho: [] as number[], theta: [] as number[], nrm: [] as THREE.Vector3[], y: [] as number[] };
    for (let i = 0; i + 2 < P.length; i += 3) {
      const rad = Math.hypot(P[i + 1], P[i + 2]);
      s.rho.push(rad);
      s.theta.push(Math.atan2(P[i + 1] * r.y + P[i + 2] * r.z, P[i + 1] * n.y + P[i + 2] * n.z));
      s.nrm.push(new THREE.Vector3(N[i] ?? 0, N[i + 1] ?? 1, N[i + 2] ?? 0));
      s.y.push(P[i]);
      rhoSum += rad;
      cnt++;
    }
    return s;
  });
  const R = rhoSum / Math.max(1, cnt);
  const plan = planFace(strokes.map((s) => s.y.map((y, i) => ({ x: s.theta[i] * R, y }))));

  // Puntos y normales del trazo (marco del chizito) para una forma en el plano de la cara.
  const params = (s: (typeof strokes)[number], shape: P2[]): { points: number[]; normals: number[] } => {
    const points: number[] = [];
    const normals: number[] = [];
    shape.forEach((q, i) => {
      const th = q.x / R;
      const dir = new THREE.Vector3().copy(n).multiplyScalar(Math.cos(th)).addScaledVector(r, Math.sin(th));
      points.push(q.y, dir.y * s.rho[i], dir.z * s.rho[i]);
      // La normal gira alrededor del eje lo mismo que se movió el punto.
      const d = th - s.theta[i];
      const n0 = s.nrm[i];
      normals.push(n0.x, n0.y * Math.cos(d) - n0.z * Math.sin(d), n0.y * Math.sin(d) + n0.z * Math.cos(d));
    });
    return { points, normals };
  };
  const lerp = (a: P2[], b: P2[], t: number): P2[] => a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * t, y: p.y + (b[i].y - p.y) * t }));

  // Geometrías de cada paso (se arman una vez, al entrar a la aventura).
  const steps = new Map<(typeof strokes)[number], THREE.BufferGeometry[]>();
  strokes.forEach((s, k) => {
    if (!s.mesh || plan.role[k] === 'other' || plan.role[k] === 'hair') return;
    const from = s.y.map((y, i) => ({ x: s.theta[i] * R, y }));
    steps.set(s, STEPS.map((t) => createKetchupStroke(s.seed, params(s, lerp(from, plan.target[k], t))).geometry));
  });
  const extra = plan.added.map((a, k) => {
    const near = strokes[a.near];
    const rho = near.rho.reduce((acc, v) => acc + v, 0) / Math.max(1, near.rho.length);
    const theta = a.pts.map((p) => p.x / R);
    const s = { ...near, seed: near.seed + 77 + k, rho: a.pts.map(() => rho), theta, nrm: theta.map((t) => new THREE.Vector3().copy(n).multiplyScalar(Math.cos(t)).addScaledVector(r, Math.sin(t))) };
    const m = createKetchupStroke(s.seed, params(s, a.target));
    m.visible = false;
    root.object.add(m);
    markHero(m);
    // Las cejas agregadas aparecen ya inclinadas, pero crecen desde el medio en los pasos.
    const cx = a.target.reduce((acc, p) => acc + p.x, 0) / a.target.length;
    const cy = a.target.reduce((acc, p) => acc + p.y, 0) / a.target.length;
    const geos = STEPS.map((t) => createKetchupStroke(s.seed, params(s, a.target.map((q) => ({ x: cx + (q.x - cx) * (0.4 + 0.6 * t), y: cy + (q.y - cy) * (0.4 + 0.6 * t) })))).geometry);
    m.geometry.dispose();
    return { m, geos };
  });
  if (!steps.size && !extra.length) return null;
  let cur = -2;
  return {
    normal: n.clone(),
    set(t: number): void {
      const k = t < 0.17 ? -1 : t < 0.5 ? 0 : t < 0.83 ? 1 : 2;
      if (k === cur) return;
      cur = k;
      for (const [s, geos] of steps) s.mesh!.geometry = k < 0 ? s.orig! : geos[k];
      for (const e of extra) {
        e.m.visible = k >= 0;
        if (k >= 0) e.m.geometry = e.geos[k];
      }
    },
    dispose(): void {
      for (const [s, geos] of steps) {
        s.mesh!.geometry = s.orig!;
        geos.forEach((g) => g.dispose());
      }
      for (const e of extra) {
        e.m.removeFromParent();
        e.geos.forEach((g) => g.dispose());
      }
      steps.clear();
    },
  };
}

/** Qué es cada trazo (boca, ojo, ceja, pelo) y cómo queda preocupado. Puro: sólo puntos 2D en metros. */
export function planFace(strokes: P2[][]): FacePlan {
  const S = strokes.map(shapeOf);
  const all = S.map((_, i) => i);
  const role: FaceRole[] = S.map(() => 'other');
  const target = S.map((s) => s.pts.map((p) => ({ ...p })));
  const plan: FacePlan = { role, target, added: [] };
  const size = (i: number): number => Math.max(S[i].box.w, S[i].box.h);
  const real = all.filter((i) => size(i) > 0.0006);
  if (!real.length) return plan;
  const y0 = Math.min(...real.map((i) => S[i].box.y0));
  const H = Math.max(...real.map((i) => S[i].box.y1)) - y0 || 1e-3;

  // BOCA: lo más bajo (entre los dos más bajos, el más ancho si están a la misma altura) y lo que tenga adentro.
  let mouth: number[] = [];
  if (S.length === 1) {
    if (S[0].box.w > 1.5 * S[0].box.h) mouth = [0];
  } else {
    const byY = [...real].sort((a, b) => S[a].box.cy - S[b].box.cy);
    let m = byY[0];
    if (byY[1] !== undefined && S[byY[1]].box.cy - S[m].box.cy < 0.12 * H && S[byY[1]].box.w > S[m].box.w * 1.5) m = byY[1];
    if (S[m].box.cy <= y0 + 0.55 * H) {
      const mb = S[m].box;
      const ex = 0.2 * size(m);
      mouth = all.filter((i) => i === m || (size(i) <= size(m) && S[i].box.cx > mb.x0 - ex && S[i].box.cx < mb.x1 + ex && S[i].box.cy > mb.y0 - ex && S[i].box.cy < mb.y1 + ex));
    }
  }
  for (const i of mouth) role[i] = 'mouth';
  const mTop = mouth.length ? Math.max(...mouth.map((i) => S[i].box.y1)) : -Infinity;
  const upper = all.filter((i) => role[i] !== 'mouth' && S[i].box.cy > mTop + 0.05 * H);

  // CEJAS: alargadas con algo debajo. Una alargada con una ceja debajo es PELO.
  const xo = (a: Box, b: Box): boolean => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > -0.0004;
  const below = (i: number, j: number): boolean => S[j].box.cy < S[i].box.cy && xo(S[i].box, S[j].box);
  const cand = upper.filter((i) => !S[i].closed && S[i].elong > 2.5 && S[i].len > 0.0022 && Math.abs(Math.atan2(S[i].dir.y, Math.abs(S[i].dir.x))) < 1.15);
  const plain = upper.filter((i) => !cand.includes(i));
  const hair = cand.filter((i) => cand.some((j) => j !== i && below(i, j) && plain.some((k) => below(j, k))));
  const brows = cand.filter((i) => !hair.includes(i) && plain.some((k) => below(i, k)));
  for (const i of upper) if (!brows.includes(i) && !hair.includes(i) && brows.some((b) => S[i].box.cy > S[b].box.y1 && xo(S[i].box, S[b].box))) hair.push(i);

  // OJOS: el resto, agrupado en rasgos (trazos que se tocan o casi).
  const gap = (a: Box, b: Box): number => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1, 0);
  const groups: number[][] = [];
  for (const i of upper.filter((k) => !brows.includes(k) && !hair.includes(k))) {
    const touching = groups.filter((g) => g.some((j) => gap(S[i].box, S[j].box) < 0.0008));
    for (const g of touching) groups.splice(groups.indexOf(g), 1);
    groups.push([i, ...touching.flat()]);
  }
  let eyes = groups.map((g) => ({ g, box: boxOf(g.flatMap((i) => S[i].pts)) }));
  // Sin cejas, lo que queda arriba de dos ojos a la vez también es pelo.
  for (const e of [...eyes]) {
    if (eyes.filter((o) => o !== e && o.box.cy < e.box.cy && xo(e.box, o.box)).length >= 2) {
      eyes = eyes.filter((o) => o !== e);
      hair.push(...e.g);
    }
  }
  if (eyes.length >= 3) {
    const mid = eyes.reduce((a, e) => a + e.box.cx, 0) / eyes.length;
    const nose = [...eyes].sort((a, b) => Math.abs(a.box.cx - mid) - Math.abs(b.box.cx - mid))[0];
    if (eyes.every((e) => e === nose || e.box.cy > nose.box.cy)) eyes = eyes.filter((e) => e !== nose);
  }
  for (const i of hair) role[i] = 'hair';
  for (const i of brows) role[i] = 'brow';
  for (const e of eyes) for (const i of e.g) role[i] = 'eye';

  const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
  const midX = eyes.length ? mean(eyes.map((e) => e.box.cx)) : brows.length ? mean(brows.map((i) => S[i].box.cx)) : mean(all.map((i) => S[i].box.cx));
  for (const e of eyes) for (const i of e.g) target[i] = S[i].pts.map((p) => ({ x: e.box.cx + (p.x - e.box.cx) * 1.2, y: e.box.cy + (p.y - e.box.cy) * 1.2 }));
  for (const b of brows) {
    const s = S[b];
    const uni = eyes.length >= 2 ? eyes.filter((e) => e.box.cx > s.box.x0 && e.box.cx < s.box.x1).length >= 2 : Math.abs(s.box.cx - midX) < 0.2 * s.box.w;
    target[b] = uni ? worriedUnibrow(s) : worriedBrow(s, Math.sign(s.box.cx - midX) || 1, midX);
  }
  if (mouth.length) {
    const f = frown(mouth.flatMap((i) => S[i].pts), mouth.length > 1 || mouth.some((i) => S[i].closed));
    for (const i of mouth) target[i] = S[i].pts.map(f);
  }

  // Sin cejas pero con un ojo de cada lado: se le agregan cejas preocupadas (sólo durante la caída).
  if (!brows.length && eyes.length >= 2) {
    const sorted = [...eyes].sort((a, b) => a.box.cx - b.box.cx);
    for (const e of [sorted[0], sorted[sorted.length - 1]]) {
      const bw = Math.max(0.0035, e.box.w * 1.15);
      const y = e.box.y1 + Math.max(0.0022, e.box.h * 0.6);
      const pts = Array.from({ length: 7 }, (_, i) => {
        const u = i / 6 - 0.5;
        return { x: e.box.cx + u * bw, y: y + 0.12 * bw * (0.25 - u * u) };
      });
      plan.added.push({ pts, target: worriedBrow(shapeOf(pts), Math.sign(e.box.cx - midX) || 1, midX), near: e.g[0] });
    }
  }
  return plan;
}

function boxOf(pts: P2[]): Box {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  if (!pts.length) x0 = x1 = y0 = y1 = 0;
  return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

/** Caja, si es cerrada y su eje principal (dirección, largo y cuán alargado es). */
function shapeOf(pts: P2[]): Shape {
  const box = boxOf(pts);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const big = Math.max(box.w, box.h);
  const ends = pts.length > 1 ? Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) : 0;
  const closed = pts.length >= 4 && big > 0.002 && ends < 0.35 * big && len > 2.2 * big;
  const mx = pts.reduce((a, p) => a + p.x, 0) / Math.max(1, pts.length);
  const my = pts.reduce((a, p) => a + p.y, 0) / Math.max(1, pts.length);
  let a = 0, b = 0, c = 0;
  for (const p of pts) {
    a += (p.x - mx) ** 2;
    b += (p.x - mx) * (p.y - my);
    c += (p.y - my) ** 2;
  }
  const ang = 0.5 * Math.atan2(2 * b, a - c);
  const dir = { x: Math.cos(ang), y: Math.sin(ang) };
  const half = Math.hypot((a - c) / 2, b);
  const l1 = (a + c) / 2 + half, l2 = Math.max((a + c) / 2 - half, 1e-14);
  const proj = pts.map((p) => (p.x - mx) * dir.x + (p.y - my) * dir.y);
  return { pts, box, closed, elong: Math.sqrt(l1 / l2), dir, len: pts.length ? Math.max(...proj) - Math.min(...proj) : 0 };
}

/** Ceja preocupada: queda en "/ \" (baja hacia afuera BROW_SLOPE) venga como venga, se levanta un poco y se arrima al medio. */
function worriedBrow(s: Shape, side: number, midX: number): P2[] {
  const d = s.dir.x * side < 0 ? { x: -s.dir.x, y: -s.dir.y } : s.dir; // hacia afuera
  const rot = side * (BROW_SLOPE - Math.atan2(d.y, Math.abs(d.x)));
  const c = Math.cos(rot), sn = Math.sin(rot);
  const { cx, cy } = s.box;
  const lift = 0.22 * s.len;
  const inward = (midX - cx) * 0.12;
  return s.pts.map((p) => {
    const dx = p.x - cx, dy = p.y - cy;
    return { x: cx + inward + dx * c - dy * sn, y: cy + lift + dx * sn + dy * c };
  });
}

/** Una sola ceja que cruza los dos ojos: se aplana y sube al medio ("/\"). */
function worriedUnibrow(s: Shape): P2[] {
  const { cx, cy, w } = s.box;
  return s.pts.map((p) => ({ x: p.x, y: cy + (p.y - cy) * 0.3 + w * (0.05 + 0.3 * (0.5 - Math.abs((p.x - cx) / w))) }));
}

/** Boca preocupada: comisuras hacia abajo (y onda si es una línea; si es abierta, más angosta y alta). */
function frown(pts: P2[], open: boolean): (p: P2) => P2 {
  const { cx, cy, w } = boxOf(pts);
  if (w < 1e-4) return (p) => ({ ...p });
  const Uf = (p: P2): number => ((p.x - cx) / (w / 2)) ** 2;
  const U = pts.map(Uf);
  const mU = U.reduce((a, v) => a + v, 0) / U.length;
  const mY = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  let cov = 0, varU = 0;
  U.forEach((u, i) => {
    cov += (u - mU) * (pts[i].y - mY);
    varU += (u - mU) ** 2;
  });
  // b > 0: sonríe (las comisuras arriba). La preocupada las baja, por lo menos un 12–16 % del ancho.
  const b = varU > 1e-12 ? cov / varU : 0;
  const bt = -Math.max(Math.abs(b) * (open ? 0.8 : 1), (open ? 0.12 : 0.16) * w);
  return (p) => {
    let y = p.y + (bt - b) * (Uf(p) - mU);
    let x = p.x;
    if (open) {
      x = cx + (p.x - cx) * 0.85;
      y = cy + (y - cy) * 1.25;
    } else y += 0.06 * w * Math.sin(((p.x - cx) / (w / 2)) * Math.PI * 1.5);
    return { x, y };
  };
}
