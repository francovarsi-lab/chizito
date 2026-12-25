/**
 * EL VUELO (motor puro, determinista, 60 Hz; sin three.js): el avión de papel sale del borde de la mesa, dobla la esquina, se mete
 * POR DEBAJO del mantel y entra en la caja del KIOSCO, en el piso.
 *
 * FÍSICA de planeador: no hay motor. La trompa abajo cambia altura por velocidad y la trompa arriba al revés; sin velocidad ENTRA
 * EN PÉRDIDA (cae de trompa hasta recuperarla). Doblar es inclinarse: cuesta altura. El PAPEL decide (chico = rápido y ágil;
 * servilleta = lenta y flota) y la CRIATURA también: pesada va más rápido y baja más; torcida, tira para ese lado.
 * Los AROS dan velocidad: alcanzan para llegar, pero salteando varios se termina en el piso.
 * Rumbo como en toda la aventura: adelante = (sen yaw, 0, −cos yaw).
 */
import { ROOM } from '../render/Room';

export type PaperId = 'selva' | 'servilleta';
export interface Paper {
  /** Hoja (m): ancho (envergadura) y largo. */
  w: number;
  l: number;
  /** Velocidad de crucero (m/s), planeo (metros que avanza por metro que baja), respuesta y máximo de la inclinación. */
  v0: number;
  glide: number;
  roll: number;
  bank: number;
}
export const PAPERS: Record<PaperId, Paper> = {
  selva: { w: 0.1, l: 0.125, v0: 0.7, glide: 6, roll: 7, bank: 0.95 },
  servilleta: { w: 0.15, l: 0.165, v0: 0.54, glide: 8.5, roll: 4, bank: 0.85 },
};

export const FLY = {
  dt: 1 / 60,
  g: 1.6,
  up: 0.7,
  down: 0.85,
  /** Por debajo de esta parte del crucero entra en pérdida; sale con `recover`. */
  stall: 0.55,
  recover: 0.85,
  boost: 0.32,
  max: 1.9,
  ringR: 0.14,
  crash: 60,
};

export interface Ring {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export type Solid =
  | { k: 'box'; id: string; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
  | { k: 'cyl'; id: string; x: number; z: number; r: number; y0: number; y1: number }
  /** Globo que sube y baja (`amp`, `ph`). */
  | { k: 'ball'; id: string; x: number; y: number; z: number; r: number; amp: number; ph: number };

export interface FlyWorld {
  paper: Paper;
  /** Crucero con ESTA criatura encima, y cuánto la tuerce el peso de costado (rad). */
  v0: number;
  bias: number;
  rings: Ring[];
  solids: Solid[];
  box: { x: number; z: number; w: number; h: number; d: number };
  start: Ring;
}
export interface FlyInput {
  lr: number;
  /** 1 = trompa arriba, −1 = abajo. */
  ud: number;
}
export type FlyEvent = { type: 'ring'; i: number } | { type: 'miss'; i: number } | { type: 'stall' | 'back' | 'end' } | { type: 'crash'; id: string };
export interface FlyState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  v: number;
  stalled: boolean;
  /** Próximo aro, cuántos pasó, desde cuál se vuelve (−1 = la mesa) y golpes. */
  next: number;
  got: number;
  from: number;
  crashes: number;
  t: number;
  frame: number;
  phase: 'fly' | 'crash' | 'end';
  events: FlyEvent[];
}

const T = ROOM.table;
/** El recorrido está medido desde el centro de la mesa. */
const CX = ROOM.cx;
const F = ROOM.floorY;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const ease = (k: number): number => 1 - Math.exp(-k * FLY.dt);

/** El recorrido: por delante de la mesa hacia la izquierda, la esquina, el costado, por debajo del mantel y afuera, a la caja. */
const PATH: [number, number, number][] = [
  [1.3, 0.02, 0.9],
  [0.25, 0, 1.02],
  [-0.85, -0.02, 0.88],
  [-1.95, -0.06, 1.02],
  [-2.95, -0.1, 0.8],
  [-3.4, -0.14, 0.02],
  [-3.4, -0.24, -0.95],
  [-3.12, -0.47, -1.75],
  [-2.3, -0.5, -2.15],
  [-1.15, -0.5, -2.1],
  [0, -0.5, -1.85],
  [1.05, -0.5, -1.4],
  [1.75, -0.51, -0.65],
  [1.95, -0.53, 0.2],
];

/** `load` = masa de la criatura / masa de referencia; `side` = cuánto se corre su centro de masa a la derecha (m). */
export function createFly(paper: Paper, load = 1, side = 0, blocks: { x: number; z: number; r: number; top: number }[] = []): FlyWorld {
  const start: Ring = { x: CX + 2.05, y: 0.07, z: T.zFront - 0.03, yaw: (-3 * Math.PI) / 4 };
  const box = { x: CX + 1.95, z: 0.86, w: 0.5, h: 0.38, d: 0.42 };
  const path = PATH.map(([x, y, z]): [number, number, number] => [x + CX, y, z]);
  const pts: [number, number, number][] = [[start.x, start.y, start.z], ...path, [box.x, F + 0.2, box.z + 0.2]];
  const rings = path.map(([x, y, z], i) => ({ x, y, z, yaw: Math.atan2(pts[i + 2][0] - pts[i][0], pts[i][2] - pts[i + 2][2]) }));
  const cyl = (id: string, x: number, z: number, r: number, y0: number, y1: number): Solid => ({ k: 'cyl', id, x: x + CX, z, r, y0, y1 });
  const ball = (x: number, y: number, z: number, amp: number, ph: number): Solid => ({ k: 'ball', id: 'globo', x: x + CX, y, z, r: 0.1, amp, ph });
  const wall = (id: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Solid => ({ k: 'box', id, x0, x1, y0, y1, z0, z1 });
  const far = 9;
  const m = 0.012;
  const y1 = 0.002;
  const solids: Solid[] = [
    wall('piso', -far, far, F - far, F, -far, far),
    wall('techo', -far, far, ROOM.ceilingY, far, -far, far),
    wall('pared', -far, CX - ROOM.sideX, -far, far, -far, far),
    wall('pared', CX + ROOM.sideX, far, -far, far, -far, far),
    wall('pared', -far, far, -far, far, -far, ROOM.backZ),
    wall('pared', -far, far, -far, far, ROOM.frontZ, far),
    wall('mesa', CX - T.halfW, CX + T.halfW, -0.03, y1, T.zBack, T.zFront),
    // El mantel que cuelga: por debajo se pasa.
    wall('mantel', CX - T.halfW - m, CX + T.halfW + m, -ROOM.clothDrop, y1, T.zFront, T.zFront + m),
    wall('mantel', CX - T.halfW - m, CX - T.halfW, -ROOM.clothDrop, y1, T.zBack, T.zFront),
    wall('mantel', CX + T.halfW, CX + T.halfW + m, -ROOM.clothDrop, y1, T.zBack, T.zFront),
    ...[-1, 1].flatMap((sx) => [T.zBack, T.zFront].map((z) => cyl('pata', sx * (T.halfW - T.legInset), z + (z < 0 ? 1 : -1) * T.legInset, 0.035, F, 0))),
    ball(0.78, 0, 0.95, 0.16, 0),
    ball(-0.3, 0, 0.86, 0.18, 2.1),
    ball(-1.4, -0.03, 1.02, 0.2, 4),
    ball(-3.42, -0.16, -0.46, 0.17, 1),
    // Debajo de la mesa: torres de cubos y chicles pegados que cuelgan.
    cyl('cubos', -1.72, -2.24, 0.06, F, -0.36),
    cyl('cubos', -0.5, -1.87, 0.06, F, -0.4),
    cyl('cubos', 0.56, -1.66, 0.06, F, -0.34),
    cyl('chicle', -2.72, -1.9, 0.02, -0.46, 0),
    cyl('chicle', -1.3, -1.8, 0.02, -0.5, 0),
    cyl('chicle', -0.1, -2.12, 0.02, -0.48, 0),
    cyl('chicle', 1.42, -1.04, 0.02, -0.5, 0),
    ...blocks.map((b) => cyl('cosa', b.x - CX, b.z, b.r, 0, b.top)),
    // La caja del kiosco, acostada con la boca hacia la mesa.
    wall('caja', box.x - box.w / 2 - 0.01, box.x - box.w / 2, F, F + box.h, box.z, box.z + box.d),
    wall('caja', box.x + box.w / 2, box.x + box.w / 2 + 0.01, F, F + box.h, box.z, box.z + box.d),
    wall('caja', box.x - box.w / 2, box.x + box.w / 2, F + box.h, F + box.h + 0.01, box.z, box.z + box.d),
  ];
  return { paper, v0: paper.v0 * clamp(Math.sqrt(load), 0.88, 1.3), bias: clamp(side / 0.012, -1, 1) * 0.22, rings, solids, box, start };
}

export function createFlight(o: FlyWorld): FlyState {
  const { x, y, z, yaw } = o.start;
  return { x, y, z, yaw, pitch: 0.1, bank: 0, v: o.v0 * 1.45, stalled: false, next: 0, got: 0, from: -1, crashes: 0, t: 0, frame: 0, phase: 'fly', events: [] };
}

export const ballY = (b: { y: number; amp: number; ph: number }, frame: number): number => b.y + b.amp * Math.sin(frame * 0.018 + b.ph);

/** Qué toca una bolita de radio `r` en ese punto (o null). */
export function flyHit(o: FlyWorld, x: number, y: number, z: number, r: number, frame: number): Solid | null {
  for (const s of o.solids) {
    let d: number;
    if (s.k === 'box') d = Math.hypot(x - clamp(x, s.x0, s.x1), y - clamp(y, s.y0, s.y1), z - clamp(z, s.z0, s.z1));
    else if (s.k === 'cyl') d = Math.hypot(Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r), y - clamp(y, s.y0, s.y1));
    else d = Math.hypot(x - s.x, y - ballY(s, frame), z - s.z) - s.r;
    if (d < r) return s;
  }
  return null;
}

export function stepFlight(p: FlyState, o: FlyWorld, inp: FlyInput): void {
  p.events = [];
  if (p.phase === 'end') return;
  p.frame++;
  p.t++;
  if (p.phase === 'crash') {
    if (p.t < FLY.crash) return;
    // Vuelve al último aro que pasó (o al borde de la mesa), ya volando.
    const b = p.from < 0 ? o.start : o.rings[p.from];
    Object.assign(p, { x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: 0.05, bank: 0, v: o.v0 * 1.45, stalled: false, next: p.from + 1, phase: 'fly', t: 0 });
    p.events.push({ type: 'back' });
    return;
  }
  const { paper, v0 } = o;
  const { dt, g } = FLY;
  p.bank += (inp.lr * paper.bank + o.bias - p.bank) * ease(paper.roll);
  p.yaw += ((g * Math.tan(p.bank)) / Math.max(p.v, 0.6 * v0)) * dt;
  if (p.stalled ? p.v > FLY.recover * v0 : p.v < FLY.stall * v0) {
    p.stalled = !p.stalled;
    if (p.stalled) p.events.push({ type: 'stall' });
  }
  // Suelto, el avión solo busca su planeo: con velocidad de más levanta la trompa; con poca, la baja.
  const g0 = Math.atan(1 / paper.glide);
  const trim = clamp(-g0 + 0.5 * (p.v / v0 - 1), -0.5, 0.28);
  const want = p.stalled ? -0.95 : trim + (inp.ud > 0 ? inp.ud * FLY.up : inp.ud * FLY.down);
  p.pitch += (want - p.pitch) * ease(p.stalled ? 3 : 4.5);
  const load = 1 / Math.cos(p.bank) ** 2;
  const drag = ((g * Math.sin(g0)) / (v0 * v0)) * (1 + 0.6 * (load - 1));
  p.v = clamp(p.v + (-g * Math.sin(p.pitch) - drag * p.v * p.v) * dt, 0.15 * v0, FLY.max * v0);
  const ox = p.x;
  const oz = p.z;
  const h = Math.cos(p.pitch) * p.v * dt;
  p.x += Math.sin(p.yaw) * h;
  p.z -= Math.cos(p.yaw) * h;
  p.y += Math.sin(p.pitch) * p.v * dt;

  for (let i = p.next; i < o.rings.length; i++) {
    const r = o.rings[i];
    const fx = Math.sin(r.yaw);
    const fz = -Math.cos(r.yaw);
    const a = (ox - r.x) * fx + (oz - r.z) * fz;
    const b = (p.x - r.x) * fx + (p.z - r.z) * fz;
    if (a > 0 || b <= 0) continue;
    const across = Math.hypot((p.x - r.x) * -fz + (p.z - r.z) * fx, p.y - r.y);
    if (across < FLY.ringR) {
      p.next = i + 1;
      p.from = i;
      p.got++;
      p.v = Math.min(FLY.max * v0, p.v + FLY.boost * v0 * 1.4);
      p.events.push({ type: 'ring', i });
    } else if (across < 0.9 && i === p.next) {
      p.next = i + 1;
      p.events.push({ type: 'miss', i });
    }
    break;
  }
  const q = o.box;
  if (Math.abs(p.x - q.x) < q.w / 2 && p.y < F + q.h && p.z > q.z + 0.06 && p.z < q.z + q.d) {
    p.phase = 'end';
    p.t = 0;
    p.events.push({ type: 'end' });
    return;
  }
  const hit = flyHit(o, p.x, p.y, p.z, paper.w * 0.28, p.frame);
  if (hit) {
    p.phase = 'crash';
    p.t = 0;
    p.crashes++;
    p.events.push({ type: 'crash', id: hit.id });
  }
}

/** Piloto para pruebas y capturas: apunta al próximo aro (o a la caja) y rodea lo que se le cruza. */
export function autopilot(p: FlyState, o: FlyWorld): FlyInput {
  const t = o.rings[p.next] ?? { x: o.box.x, y: F + 0.19, z: o.box.z + 0.15 };
  const dx = t.x - p.x;
  const dz = t.z - p.z;
  const dist = Math.hypot(dx, dz);
  let yaw = Math.atan2(dx, -dz);
  for (const s of o.solids) {
    if (s.k === 'box' || s.id === 'cosa') continue;
    const sx = s.x - p.x;
    const sz = s.z - p.z;
    const a = sx * Math.sin(yaw) - sz * Math.cos(yaw);
    const b = sx * Math.cos(yaw) + sz * Math.sin(yaw);
    if (a < 0 || a > Math.min(0.75, dist)) continue;
    if (s.k === 'ball' ? Math.abs(ballY(s, p.frame + (a / p.v) * 60) - p.y) > s.r + 0.08 : p.y > s.y1 + 0.05 || p.y < s.y0 - 0.05) continue;
    const need = s.r + 0.07;
    if (Math.abs(b) < need) yaw += (b > 0 ? -1 : 1) * Math.atan2(need - Math.abs(b), Math.max(a, 0.1));
  }
  const e = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw));
  const climb = Math.atan2(t.y - p.y, Math.max(dist, 0.15)) - p.pitch;
  return { lr: clamp(e * 3, -1, 1), ud: p.stalled ? 0 : clamp(climb * 2.5, -1, 1) };
}
