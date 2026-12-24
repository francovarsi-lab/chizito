/**
 * LA BAJADA de la torta (motor puro, determinista, 60 Hz; sin three.js): el costado que da a la mesa se derritió y es una MONTAÑA
 * de yogur y bizcochuelo que baja en S hasta el bowl. Coordenadas: `s` a lo largo del eje de la pista, `w` hacia el costado.
 *
 * FÍSICA de esquí: la pendiente real del terreno (`ground`) tira; los esquís resbalan a lo largo (rozamiento bajo) y se clavan de
 * costado (canto), así que cruzarse frena y apuntar para abajo acelera. ← → giran, ↓ se agacha (menos freno), ↑ frena en cuña,
 * ESPACIO salta. Vuela solo donde el piso se le va. La LLAMA de la vela es la vida: cada choque la achica, cada puerta de
 * banderines la aviva; si se apaga, vuelve a la última puerta.
 */

export type RockKind = 'frutilla' | 'arandano' | 'almendra' | 'menta' | 'bizcocho' | 'naranja' | 'cosa';

export interface Rock {
  s: number;
  w: number;
  r: number;
  /** Alto: saltando más que esto no se la choca. */
  h: number;
  kind: RockKind;
  /** Rueda de lado a lado: cuánto y con qué fase (0 = quieta). */
  roll: number;
  ph: number;
}

export interface SlopeSpec {
  from: [number, number];
  to: [number, number];
  /** Alto de la cima. */
  top: number;
  seed: number;
  /** Cosas de la mesa (mundo): las que asoman del yogur son obstáculos. */
  blocks?: { x: number; z: number; r: number; top: number }[];
}

export interface Slope {
  len: number;
  /** Punto del eje a la altura `s` y su dirección (unitaria). */
  axis(s: number): { x: number; z: number; tx: number; tz: number };
  at(s: number, w: number): { x: number; z: number };
  half(s: number): number;
  /** Alto del terreno (con badenes, rampas y el borde que cae a la mesa). */
  ground(s: number, w: number): number;
  /** Línea por la que se puede bajar sin chocar nada quieto. */
  safe(s: number): number;
  rocks: Rock[];
  gates: { s: number; w: number }[];
  ramps: { s: number; w: number }[];
}

export interface SlopeInput {
  lr: number;
  tuck?: boolean;
  brake?: boolean;
  jump?: boolean;
}

export type SlopeEvent = { type: 'jump' | 'ramp' | 'land' | 'gate' | 'out' | 'end' } | { type: 'hit'; i: number };

export interface SlopeState {
  s: number;
  w: number;
  vs: number;
  vw: number;
  /** Hacia dónde apuntan los esquís (0 = pista abajo, + = hacia +w). */
  yaw: number;
  y: number;
  vy: number;
  air: boolean;
  /** Llama de la vela, 0…1. */
  flame: number;
  tumble: number;
  safeT: number;
  gate: number;
  hits: number;
  frame: number;
  phase: 'ski' | 'end';
  events: SlopeEvent[];
}

export const SLOPE = {
  dt: 1 / 60,
  /** Gravedad de la pista (a escala: con 9,8 un bicho de 5 cm baja en dos segundos) y la del salto. */
  g: 1,
  fall: 2.2,
  /** El yogur también corre: lo lleva un poco aunque sea plano. */
  flow: 0.25,
  drag: 1.9,
  tuckDrag: 1.35,
  brakeDrag: 5,
  /** Cuánto se clava el canto (1/s) y qué parte de esa velocidad se vuelve avance. */
  edge: 7,
  carve: 0.55,
  turn: 3.4,
  maxYaw: 1.15,
  center: 1.1,
  jump: 0.42,
  ramp: 0.5,
  body: 0.011,
  hit: 0.4,
  tumble: 42,
  invul: 70,
  gateHalf: 0.05,
  gateFlame: 0.3,
  waves: 1.5,
  sway: 0.32,
  /** Radio y alto de cada cosa. */
  rock: { frutilla: [0.015, 0.03], arandano: [0.012, 0.019], almendra: [0.013, 0.014], menta: [0.011, 0.05], bizcocho: [0.036, 0.05], naranja: [0.03, 0.055] } as Record<Exclude<RockKind, 'cosa'>, [number, number]>,
};

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smooth = (x: number, a = 0, b = 1): number => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export function createSlope(o: SlopeSpec): Slope {
  let seed = o.seed >>> 0 || 7;
  const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const [ax, az] = o.from;
  const D = Math.hypot(o.to[0] - ax, o.to[1] - az);
  const dx = (o.to[0] - ax) / D;
  const dz = (o.to[1] - az) / D;
  // Eje en S (dos o tres curvas), recorrido por largo de arco con una tabla.
  const raw = (t: number): [number, number] => {
    const off = SLOPE.sway * Math.sin(t * Math.PI * 2 * SLOPE.waves) * smooth(t, 0, 0.2);
    return [ax + dx * D * t - dz * off, az + dz * D * t + dx * off];
  };
  const N = 400;
  const cum = [0];
  for (let i = 1; i <= N; i++) {
    const [x0, z0] = raw((i - 1) / N);
    const [x1, z1] = raw(i / N);
    cum.push(cum[i - 1] + Math.hypot(x1 - x0, z1 - z0));
  }
  const len = cum[N];
  const tOf = (s: number): number => {
    const v = clamp(s, 0, len);
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] <= v) lo = m;
      else hi = m;
    }
    return (lo + (v - cum[lo]) / (cum[hi] - cum[lo])) / N;
  };
  const axis = (s: number): { x: number; z: number; tx: number; tz: number } => {
    const t = tOf(s);
    const [x, z] = raw(t);
    const [x0, z0] = raw(Math.max(0, t - 0.004));
    const [x1, z1] = raw(Math.min(1, t + 0.004));
    const l = Math.hypot(x1 - x0, z1 - z0);
    return { x, z, tx: (x1 - x0) / l, tz: (z1 - z0) / l };
  };
  const at = (s: number, w: number): { x: number; z: number } => {
    const a = axis(s);
    return { x: a.x - a.tz * w, z: a.z + a.tx * w };
  };
  const half = (s: number): number => 0.12 + 0.2 * smooth(s / len, 0.02, 0.45);
  const p1 = rnd() * 6;
  const p2 = rnd() * 6;
  const safe = (s: number): number => half(s) * smooth(s, 0.1, 0.5) * (0.5 * Math.sin(s * 5.2 + p1) + 0.2 * Math.sin(s * 11.5 + p2));
  const height = (s: number): number => o.top * Math.pow(1 - clamp(s / len, 0, 1), 1.25);
  const ramps = [0.3, 0.55, 0.78].map((k) => ({ s: k * len, w: safe(k * len) }));
  const ground = (s: number, w: number): number => {
    const h = height(s);
    const W = half(s);
    const a = Math.abs(w);
    const env = smooth(s, 0.15, 0.5) * smooth(len - s, 0.1, 0.5);
    let y = h + 0.012 * smooth(len - s, 0, 0.15) + 0.014 * Math.sin((s * Math.PI * 2) / 0.6) * env;
    // Valle: las orillas suben (lo devuelven a la pista); más allá del borde, la pared cae hasta la mesa.
    y += 0.075 * Math.pow(Math.min(1, a / W), 3) * smooth(s, 0.05, 0.4) * smooth(len - s, 0, 0.6);
    for (const r of ramps) if (s > r.s - 0.1 && s <= r.s && Math.abs(w - r.w) < 0.07) y += 0.028 * smooth(s, r.s - 0.1, r.s) * smooth(0.07 - Math.abs(w - r.w), 0, 0.02);
    return a > W ? y * (1 - smooth(a - W, 0, 0.05 + 0.2 * (h / o.top))) : y;
  };
  const gates = [0.13, 0.24, 0.38, 0.5, 0.63, 0.72, 0.87].map((k) => ({ s: k * len, w: safe(k * len) }));
  const rocks: Rock[] = [];
  const put = (kind: Exclude<RockKind, 'cosa'>, s: number, w: number, roll = 0): void => {
    const k = 0.85 + rnd() * 0.35;
    const [r, h] = SLOPE.rock[kind];
    rocks.push({ s, w, r: r * k, h: h * k, kind, roll, ph: rnd() * 6 });
  };
  // Lo que ya estaba en la mesa y asoma del yogur.
  for (const b of o.blocks ?? []) {
    let best = { d: 1e9, s: 0, w: 0 };
    for (let s = 0; s <= len; s += 0.02) {
      const a = axis(s);
      const along = (b.x - a.x) * a.tx + (b.z - a.z) * a.tz;
      const w = -(b.x - a.x) * a.tz + (b.z - a.z) * a.tx;
      if (Math.abs(along) < best.d) best = { d: Math.abs(along), s, w };
    }
    const g = ground(best.s, best.w);
    if (best.d < 0.03 && best.s > 0.2 && Math.abs(best.w) < half(best.s) && b.top > g + 0.008) rocks.push({ s: best.s, w: best.w, r: b.r, h: b.top - g, kind: 'cosa', roll: 0, ph: 0 });
  }
  // Después de cada rampa, un derrumbe de arándanos y almendras de lado a lado: se pasa volando (por la rampa o saltando).
  const walls = ramps.map((r) => r.s + 0.06);
  const jit = (k: number): number => Math.abs((Math.sin(k * 127.1) * 43758.5) % 1);
  for (const s of walls) for (let w = -half(s) * 0.92, i = 1; w < half(s) * 0.92; w += 0.021 + 0.006 * jit(i), i++) {
    const k = 0.75 + 0.6 * jit(i + 9);
    const kind = jit(i + 40) < 0.78 ? 'arandano' : 'almendra';
    const [r, h] = SLOPE.rock[kind];
    rocks.push({ s: s + (jit(i + 20) - 0.5) * 0.024, w, r: r * k, h: h * Math.min(1, k), kind, roll: 0, ph: jit(i + 60) * 6 });
  }
  // Las que ruedan de lado a lado.
  const rolls = [0.44, 0.67, 0.93].map((k) => k * len);
  for (const s of rolls) put('naranja', s, 0, half(s) * 0.45);
  const kinds: Exclude<RockKind, 'cosa' | 'naranja'>[] = ['frutilla', 'frutilla', 'arandano', 'almendra', 'menta', 'menta', 'bizcocho'];
  for (let s = 0.42; s < len - 0.25; s += 0.085) {
    if ([...walls, ...rolls].some((x) => Math.abs(x - s) < 0.11) || ramps.some((r) => s > r.s - 0.16 && s < r.s + 0.32)) continue;
    const n = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const kind = kinds[Math.floor(rnd() * kinds.length)];
      const ss = s + (rnd() - 0.5) * 0.05;
      const w = (rnd() * 2 - 1) * half(ss) * 0.95;
      const r = SLOPE.rock[kind][0] * 1.2;
      // La línea segura queda libre (con lugar para doblar) y las cosas no se pisan entre sí ni con las puertas.
      if ([-0.05, 0, 0.05].some((d) => Math.abs(w - safe(ss + d)) < r + 0.042)) continue;
      if (rocks.some((q) => Math.hypot(q.s - ss, q.w - w) < q.r + r + 0.01) || gates.some((g) => Math.hypot(g.s - ss, g.w - w) < 0.09 + r)) continue;
      put(kind, ss, w);
    }
  }
  return { len, axis, at, half, ground, safe, rocks, gates, ramps };
}

/** Dónde está una cosa ahora (las que ruedan van y vienen). */
export const rockW = (r: Rock, frame: number): number => (r.roll ? r.roll * Math.sin(frame * 0.022 + r.ph) : r.w);

export function createSlopeRun(o: Slope): SlopeState {
  const s = 0.06;
  return { s, w: 0, vs: 0.05, vw: 0, yaw: 0, y: o.ground(s, 0), vy: 0, air: false, flame: 1, tumble: 0, safeT: 0, gate: -1, hits: 0, frame: 0, phase: 'ski', events: [] };
}

export function stepSlope(p: SlopeState, o: Slope, inp: SlopeInput): void {
  const S = SLOPE;
  const dt = S.dt;
  p.events = [];
  if (p.phase === 'end') return;
  p.frame++;
  if (p.safeT > 0) p.safeT--;
  const free = p.tumble <= 0;
  if (!free) p.tumble--;
  const lr = free ? clamp(inp.lr, -1, 1) : 0;
  p.yaw = clamp(p.yaw + (lr ? lr * S.turn * (p.air ? 0.35 : 1) : -p.yaw * S.center) * dt, -S.maxYaw, S.maxYaw);
  if (!p.air) {
    const e = 0.004;
    const gs = (o.ground(p.s + e, p.w) - o.ground(p.s - e, p.w)) / (2 * e);
    const gw = (o.ground(p.s, p.w + e) - o.ground(p.s, p.w - e)) / (2 * e);
    // Una rampa (pendiente fuerte hacia arriba) no lo clava: la sube con el envión.
    p.vs += (-S.g * Math.min(gs, 0.1) + S.flow) * dt;
    p.vw += -S.g * clamp(gw, -1.2, 1.2) * dt;
    const c = Math.cos(p.yaw);
    const n = Math.sin(p.yaw);
    let along = p.vs * c + p.vw * n;
    let side = -p.vs * n + p.vw * c;
    const lost = side * (1 - Math.exp(-S.edge * dt));
    side -= lost;
    along += Math.abs(lost) * S.carve * Math.abs(n);
    const drag = !free ? S.drag * 1.6 : inp.brake ? S.brakeDrag : inp.tuck ? S.tuckDrag : S.drag;
    along *= Math.exp(-drag * dt);
    p.vs = along * c - side * n;
    p.vw = along * n + side * c;
    if (inp.jump && free) {
      p.vy = Math.max(p.vy, 0) + S.jump;
      p.air = true;
      p.events.push({ type: 'jump' });
    }
  }
  const s0 = p.s;
  const g0 = o.ground(p.s, p.w);
  p.s = Math.max(0.02, p.s + p.vs * dt);
  p.w += p.vw * dt;
  const W = o.half(p.s) * 1.02;
  if (Math.abs(p.w) > W) {
    p.w = Math.sign(p.w) * W;
    p.vw *= -0.3;
  }
  const gy = o.ground(p.s, p.w);
  for (const r of o.ramps)
    if (!p.air && s0 <= r.s && p.s > r.s && Math.abs(p.w - r.w) < 0.065) {
      p.vy = S.ramp + p.vs * 0.5;
      p.air = true;
      p.events.push({ type: 'ramp' });
    }
  if (p.air) {
    p.vy -= S.fall * dt;
    p.y += p.vy * dt;
    if (p.y <= gy) {
      p.y = gy;
      p.air = false;
      p.vy = 0;
      p.events.push({ type: 'land' });
    }
  } else {
    // Sigue el terreno; si el piso se va más rápido que la caída libre, vuela.
    const next = p.y + p.vy * dt - S.fall * dt * dt;
    p.vy = (gy - g0) / dt;
    if (next > gy + 0.003) {
      p.y = next;
      p.vy = 0;
      p.air = true;
    } else p.y = gy;
  }
  for (let i = 0; i < o.rocks.length; i++) {
    const r = o.rocks[i];
    if (Math.abs(r.s - p.s) > 0.1 || p.safeT > 0 || p.y - gy > r.h * 0.75) continue;
    const ds = p.s - r.s;
    const dw = p.w - rockW(r, p.frame);
    const d = Math.hypot(ds, dw);
    const min = r.r + S.body;
    if (d >= min) continue;
    // Rebota para el lado de afuera de la cosa y rueda.
    const ns = d > 1e-5 ? ds / d : -1;
    const nw = d > 1e-5 ? dw / d : 0;
    const vn = p.vs * ns + p.vw * nw;
    p.vs = (p.vs - vn * ns) * 0.35 + ns * 0.05;
    p.vw = (p.vw - vn * nw) * 0.35 + (nw || 1) * 0.12;
    p.s += ns * (min - d);
    p.w += nw * (min - d);
    p.tumble = S.tumble;
    p.safeT = S.invul;
    p.hits++;
    p.flame = Math.max(0, p.flame - S.hit);
    p.events.push({ type: 'hit', i });
    break;
  }
  o.gates.forEach((g, i) => {
    if (i <= p.gate || p.s < g.s) return;
    p.gate = i;
    if (Math.abs(p.w - g.w) > S.gateHalf) return;
    p.flame = Math.min(1, p.flame + S.gateFlame);
    p.vs += 0.07;
    p.events.push({ type: 'gate' });
  });
  if (p.flame <= 0) {
    // Se apagó: vuelve a la última puerta (o arriba de todo) con la vela prendida de nuevo.
    const g = o.gates[p.gate] ?? { s: 0.06, w: 0 };
    Object.assign(p, { s: g.s, w: g.w, vs: 0.05, vw: 0, yaw: 0, vy: 0, air: false, flame: 0.75, tumble: 0, safeT: S.invul, y: o.ground(g.s, g.w) });
    p.events.push({ type: 'out' });
  }
  if (p.s >= o.len - 0.03) {
    p.phase = 'end';
    p.events.push({ type: 'end' });
  }
}
