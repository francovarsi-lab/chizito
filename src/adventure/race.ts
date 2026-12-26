import { ROOM } from '../render/Room';

/**
 * LA CARRERA A LA COCINA (motor puro, 60 Hz, sin three; lo dibuja `raceMode.ts`). Por el piso, tres vueltas a una pista de papel crepé
 * que pasa por debajo de la mesa, contra los tres rivales. Acelera solo: ← → doblan, ↓ frena y ESPACIO (mantenido) DERRAPA; soltar
 * después de un derrape largo da un TURBO, y el que toca a otro con turbo lo hace trompear. El aceite acelera, el ketchup y el brócoli
 * que se le cae al nene hacen trompear, los ladrillitos frenan y fuera del papel se va lento. Las RUEDAS cambian el manejo (`WHEELS`).
 */

const F = ROOM.floorY;
const cx = ROOM.cx;

/** Eje de la pista (vuelta cerrada): recta del frente hacia la puerta de la cocina, alrededor de la pata, por debajo de la mesa y vuelta. */
const PATH: [number, number][] = [
  [2.2, 0.62], [1.1, 0.66], [0, 0.6], [-1.1, 0.68], [-2.2, 0.66], [-3.05, 0.66], [-3.4, 0.14], [-3.35, -0.7], [-3.1, -1.4], [-2.3, -1.65],
  [-1.5, -1.25], [-0.8, -0.75], [0, -0.9], [0.45, -1.6], [1.1, -2.15], [1.9, -1.9], [2.5, -1.3], [3.05, -1.05], [3.39, -0.55], [3.39, 0.08], [3.04, 0.62],
];

export interface Wheel {
  /** Velocidad punta, arranque, cuánto dobla y cuánto agarra (1 = parejo), peso al chocar. */
  max: number;
  acc: number;
  turn: number;
  grip: number;
  mass: number;
  /** El ketchup no la hace trompear. */
  steady?: boolean;
}
export const WHEELS: Record<string, Wheel> = {
  aceituna: { max: 1, acc: 1.15, turn: 1.08, grip: 1.35, mass: 1 }, // redondita: agarra
  papita: { max: 1.08, acc: 0.9, turn: 1, grip: 0.8, mass: 0.9 }, // grande y finita: vuela y patina
  nacho: { max: 1.01, acc: 1.35, turn: 1.18, grip: 0.95, mass: 0.9 }, // triángulo: a los saltos, sale como tiro
  'palito-selva': { max: 0.99, acc: 0.85, turn: 0.95, grip: 1.15, mass: 2.4, steady: true }, // aplanadora: empuja
};
/** Ruedas distintas en cada pie: el promedio. */
export const wheelOf = (types: string[]): Wheel => {
  const w = types.map((t) => WHEELS[t]).filter(Boolean);
  if (!w.length) return WHEELS.aceituna;
  const avg = (k: 'max' | 'acc' | 'turn' | 'grip' | 'mass'): number => w.reduce((a, x) => a + x[k], 0) / w.length;
  return { max: avg('max'), acc: avg('acc'), turn: avg('turn'), grip: avg('grip'), mass: avg('mass'), steady: w.every((x) => x.steady) };
};

export const RACE = {
  dt: 1 / 60,
  laps: 3,
  half: 0.2,
  /** Hasta dónde se puede ir del eje (más allá, un tope blando). */
  wall: 0.33,
  max: 0.98,
  acc: 1.5,
  brake: 2.6,
  offTrack: 0.5,
  turn: 2.15,
  /** Derrape: dobla más, agarra menos, y carga el turbo (cuadros para el chico y el grande). */
  drift: { turn: 1.5, grip: 0.42, small: 34, big: 80 },
  grip: 8,
  boost: { k: 1.42, small: 38, big: 74, pad: 48 },
  spin: 52,
  safe: 80,
  r: 0.036,
  count: 200,
} as const;

export type RaceEvent =
  | { type: 'go' | 'finish' | 'over' }
  | { type: 'count'; n: number }
  | { type: 'lap' | 'spin' | 'pad' | 'bump' | 'drift'; i: number; n?: number }
  | { type: 'turbo'; i: number; big: boolean }
  | { type: 'touch'; i: number; j: number }
  | { type: 'drop' | 'land'; k: number };

export interface Racer {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  /** Lugar en la vuelta (m), distancia total corrida y a qué distancia del eje. */
  s: number;
  run: number;
  w: number;
  drift: number; // −1, 0, 1
  charge: number;
  boost: number;
  spin: number;
  safe: number;
  /** Cuadro en que llegó (0 = todavía corre) y puesto. */
  done: number;
  place: number;
  wheel: Wheel;
  /** Volante suavizado (−1..1). */
  steer: number;
}
export interface RaceInput {
  lr: number;
  brake?: boolean;
  drift?: boolean;
}
export interface Track {
  len: number;
  at(s: number): { x: number; z: number; tx: number; tz: number };
  /** Curvatura (1/m, + = dobla a la derecha). */
  bend(s: number): number;
  near(x: number, z: number, s: number): { s: number; w: number };
  point(s: number, w: number): [number, number];
  pads: { s: number; w: number }[];
  puddles: { s: number; w: number; r: number }[];
  bricks: { s: number; w: number; yaw: number; c: number }[];
  /** Brócolis que se caen: cada `every` cuadros, con sombra que avisa. */
  drops: { s: number; w: number; every: number; ph: number }[];
}
/** Ciclo de cada brócoli que cae: avisa, cae y queda en el piso hasta que rueda afuera. */
export const DROP = { warn: 70, lie: 170 };

export function createTrack(): Track {
  // Catmull-Rom cerrada, muestreada pareja.
  const n = PATH.length;
  const P = (i: number): [number, number] => PATH[((i % n) + n) % n];
  const raw: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      const f = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      raw.push([cx + f(0), f(1)]);
    }
  const cum = [0];
  raw.forEach((p, i) => cum.push(cum[i] + Math.hypot(raw[(i + 1) % raw.length][0] - p[0], raw[(i + 1) % raw.length][1] - p[1])));
  const len = cum[raw.length];
  const N = Math.round(len / 0.02);
  const X = new Float64Array(N);
  const Z = new Float64Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    const s = (i / N) * len;
    while (cum[j + 1] < s) j++;
    const k = (s - cum[j]) / (cum[j + 1] - cum[j]);
    const [a, b] = [raw[j], raw[(j + 1) % raw.length]];
    X[i] = a[0] + (b[0] - a[0]) * k;
    Z[i] = a[1] + (b[1] - a[1]) * k;
  }
  const ix = (i: number): number => ((i % N) + N) % N;
  const at = (s: number): { x: number; z: number; tx: number; tz: number } => {
    const u = (s / len) * N;
    const i = Math.floor(u);
    const k = u - i;
    const [a, b, p, q] = [ix(i), ix(i + 1), ix(i - 2), ix(i + 3)];
    const [tx, tz] = [X[q] - X[p], Z[q] - Z[p]];
    const l = Math.hypot(tx, tz) || 1;
    return { x: X[a] + (X[b] - X[a]) * k, z: Z[a] + (Z[b] - Z[a]) * k, tx: tx / l, tz: tz / l };
  };
  const bend = (s: number): number => {
    const a = at(s - 0.08);
    const b = at(s + 0.08);
    return Math.asin(Math.max(-1, Math.min(1, a.tx * b.tz - a.tz * b.tx))) / 0.16;
  };
  return {
    len,
    at,
    bend,
    /** Sólo se busca cerca de donde estaba: nadie gana una vuelta cortando camino. */
    near(x, z, s) {
      const i0 = Math.round((s / len) * N);
      let best = 1e9;
      let bi = i0;
      for (let i = i0 - 14; i <= i0 + 14; i++) {
        const d = (X[ix(i)] - x) ** 2 + (Z[ix(i)] - z) ** 2;
        if (d < best) (best = d), (bi = i);
      }
      const c = at((ix(bi) / N) * len);
      const along = (x - c.x) * c.tx + (z - c.z) * c.tz;
      return { s: (((ix(bi) / N) * len + along) % len + len) % len, w: -(x - c.x) * c.tz + (z - c.z) * c.tx };
    },
    point(s, w) {
      const c = at(s);
      return [c.x - c.tz * w, c.z + c.tx * w];
    },
    pads: [0.11, 0.37, 0.62, 0.86].map((k, i) => ({ s: k * len, w: [0.07, -0.08, 0.08, -0.05][i] })),
    puddles: [0.24, 0.5, 0.74].map((k, i) => ({ s: k * len, w: [0.08, -0.07, 0.06][i], r: 0.062 })),
    bricks: [0.055, 0.277, 0.31, 0.44, 0.56, 0.68, 0.8, 0.93].map((k, i) => ({ s: k * len, w: [-0.1, 0.11, -0.02, 0.1, -0.12, 0.03, -0.11, 0.08][i], yaw: i * 1.3, c: i })),
    drops: [0.03, 0.2, 0.78, 0.9].map((k, i) => ({ s: k * len, w: [0.03, -0.05, 0.05, -0.08][i], every: 420, ph: i * 97 })),
  };
}
/** Dónde está la línea de llegada en la vuelta: al final de la recta del frente, con la puerta de la cocina adelante. */
export const LINE = 0.187;

/** Estado de un brócoli que cae: 0..1 avisando (sombra que crece), o en el piso. */
export const dropAt = (d: Track['drops'][number], frame: number): { warn: number; down: boolean } => {
  const t = (frame + d.ph) % d.every;
  return { warn: t < DROP.warn ? t / DROP.warn : 0, down: t >= DROP.warn && t < DROP.warn + DROP.lie };
};

export interface RaceState {
  frame: number;
  /** Cuadros que faltan para largar. */
  count: number;
  cars: Racer[];
  events: RaceEvent[];
  phase: 'count' | 'race' | 'over';
}
export const lineS = (t: Track): number => LINE * t.len;

/** `me` = 0. Largan en dos filas, él atrás (hay que pasarlos). */
export function createRace(t: Track, wheels: Wheel[]): RaceState {
  const cars = wheels.map((wheel, i): Racer => {
    const back = 0.12 + (i === 0 ? 0.24 : ((i - 1) % 3) * 0.08);
    const w = i === 0 ? 0 : [-0.12, 0, 0.12][(i - 1) % 3];
    const s = lineS(t) - back;
    const c = t.at(s);
    const [x, z] = t.point(s, w);
    return { x, z, vx: 0, vz: 0, yaw: Math.atan2(c.tx, -c.tz), s, run: -back, w, drift: 0, charge: 0, boost: 0, spin: 0, safe: 0, done: 0, place: i || wheels.length, wheel, steer: 0 };
  });
  return { frame: 0, count: RACE.count, cars, events: [], phase: 'count' };
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Vuelta en la que va (1..laps). */
export const lapOf = (c: Racer, t: Track): number => clamp(Math.floor(c.run / t.len) + 1, 1, RACE.laps);

export function stepRace(r: RaceState, t: Track, inputs: RaceInput[], pace: number[] = []): void {
  r.events = [];
  r.frame++;
  if (r.phase === 'count') {
    if (r.count % 60 === 0 && r.count >= 60) r.events.push({ type: 'count', n: r.count / 60 });
    if (--r.count <= 0) {
      r.phase = 'race';
      r.events.push({ type: 'go' });
    }
    return;
  }
  const dt = RACE.dt;
  r.cars.forEach((c, i) => {
    const u = c.done ? { lr: autoSteer(c, t, 0), brake: c.run > t.len * RACE.laps + 0.9 } : inputs[i] ?? { lr: 0 };
    const W = c.wheel;
    const f = [Math.sin(c.yaw), -Math.cos(c.yaw)];
    let vf = c.vx * f[0] + c.vz * f[1];
    let vl = -c.vx * f[1] + c.vz * f[0];
    c.safe = Math.max(0, c.safe - 1);
    c.boost = Math.max(0, c.boost - 1);
    const off = Math.abs(c.w) > RACE.half;
    if (c.spin > 0) {
      c.spin--;
      vf += (0.12 - vf) * Math.min(1, dt * 5);
      c.steer = 0;
      if (!c.spin) c.safe = RACE.safe;
    } else {
      // ── Derrape: hace falta doblar y venir ligero. Al soltar, el turbo que cargó. ──
      if (u.drift && !c.drift && Math.abs(u.lr) > 0.3 && vf > 0.45) {
        c.drift = Math.sign(u.lr);
        c.charge = 0;
        r.events.push({ type: 'drift', i });
      }
      if (c.drift && (!u.drift || vf < 0.3)) {
        const big = c.charge >= RACE.drift.big;
        if (vf >= 0.3 && c.charge >= RACE.drift.small) {
          c.boost = Math.max(c.boost, big ? RACE.boost.big : RACE.boost.small);
          r.events.push({ type: 'turbo', i, big });
        }
        c.drift = c.charge = 0;
      }
      // Derrapando el volante abre o cierra la curva, nunca la da vuelta.
      const lr = c.drift ? c.drift * (0.62 + 0.38 * c.drift * u.lr) : u.lr;
      if (c.drift) c.charge += 0.75 + 0.5 * Math.max(0, c.drift * u.lr);
      c.steer += (clamp(lr, -1, 1) - c.steer) * Math.min(1, dt * 14);
      const grab = clamp(vf / 0.35, 0, 1);
      c.yaw += c.steer * RACE.turn * W.turn * (c.drift ? RACE.drift.turn : 1) * grab * dt;
      // Doblar a fondo sin derrapar frena un poco: por eso conviene derrapar.
      const top = RACE.max * W.max * (pace[i] ?? 1) * (c.boost ? RACE.boost.k : off ? RACE.offTrack : c.drift ? 1 : 1 - 0.14 * Math.abs(c.steer));
      if (u.brake) vf = Math.max(0, vf - RACE.brake * dt);
      else vf += clamp(top - vf, -RACE.brake * (off ? 1 : 0.5) * dt, RACE.acc * W.acc * (c.boost ? 2.4 : 1) * dt);
      const grip = RACE.grip * W.grip * (c.drift ? RACE.drift.grip : 1);
      vl *= Math.exp(-grip * dt);
    }
    c.vx = f[0] * vf - f[1] * vl;
    c.vz = f[1] * vf + f[0] * vl;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
  });

  // ── Se empujan (el pesado manda); el que viene con turbo hace trompear al otro. ──
  for (let i = 0; i < r.cars.length; i++)
    for (let j = i + 1; j < r.cars.length; j++) {
      const [a, b] = [r.cars[i], r.cars[j]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const d = Math.hypot(dx, dz) || 1e-6;
      const over = RACE.r * 2 - d;
      if (over <= 0) continue;
      const [nx, nz] = [dx / d, dz / d];
      const ka = b.wheel.mass / (a.wheel.mass + b.wheel.mass);
      a.x -= nx * over * ka;
      a.z -= nz * over * ka;
      b.x += nx * over * (1 - ka);
      b.z += nz * over * (1 - ka);
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (rel <= 0) continue;
      const k = rel * 1.5;
      a.vx -= nx * k * ka;
      a.vz -= nz * k * ka;
      b.vx += nx * k * (1 - ka);
      b.vz += nz * k * (1 - ka);
      if (rel > 0.12) r.events.push({ type: 'touch', i, j });
      if (a.boost && !b.boost) spin(r, j);
      else if (b.boost && !a.boost) spin(r, i);
    }

  r.cars.forEach((c, i) => {
    const old = c.s;
    let q = t.near(c.x, c.z, c.s);
    if (Math.abs(q.w) > RACE.wall) {
      // Tope blando: lo devuelve hacia la pista y pierde lo que iba para afuera.
      const e = t.at(q.s);
      const side = Math.sign(q.w);
      const [nx, nz] = [-e.tz * side, e.tx * side];
      c.x -= nx * (Math.abs(q.w) - RACE.wall);
      c.z -= nz * (Math.abs(q.w) - RACE.wall);
      const out = c.vx * nx + c.vz * nz;
      if (out > 0) (c.vx -= nx * out), (c.vz -= nz * out);
      q = { s: q.s, w: RACE.wall * side };
    }
    c.s = q.s;
    c.w = q.w;
    const lap = Math.floor(c.run / t.len);
    c.run += ((c.s - old + t.len * 1.5) % t.len) - t.len / 2;
    if (Math.floor(c.run / t.len) > lap && !c.done) {
      const n = Math.floor(c.run / t.len);
      if (n >= RACE.laps) {
        c.done = r.frame;
        r.events.push(i === 0 ? { type: 'finish' } : { type: 'lap', i, n });
      } else if (n > 0) r.events.push({ type: 'lap', i, n });
    }
    if (c.done) return;
    // ── Lo que hay en la pista ──
    const by = (s: number, w: number): number => {
      const ds = ((c.s - s + t.len * 1.5) % t.len) - t.len / 2;
      return Math.hypot(ds, c.w - w);
    };
    for (const p of t.pads)
      if (by(p.s, p.w) < 0.075 && c.boost < RACE.boost.pad - 8 && !c.spin) {
        c.boost = RACE.boost.pad;
        r.events.push({ type: 'pad', i });
      }
    if (!c.wheel.steady) for (const p of t.puddles) if (by(p.s, p.w) < p.r + 0.01) spin(r, i);
    for (const d of t.drops) if (dropAt(d, r.frame).down && by(d.s, d.w) < 0.05) spin(r, i);
    for (const b of t.bricks) {
      const d = by(b.s, b.w);
      if (d >= 0.052) continue;
      const [bx, bz] = t.point(b.s, b.w);
      const [nx, nz] = [(c.x - bx) / (d || 1), (c.z - bz) / (d || 1)];
      c.x += nx * (0.052 - d);
      c.z += nz * (0.052 - d);
      const into = -(c.vx * nx + c.vz * nz);
      if (into <= 0) continue;
      c.vx += nx * into * 1.45;
      c.vz += nz * into * 1.45;
      if (into > 0.15) r.events.push({ type: 'bump', i });
    }
  });
  t.drops.forEach((d, k) => {
    const at = (r.frame + d.ph) % d.every;
    if (at === 1) r.events.push({ type: 'drop', k });
    if (at === DROP.warn) r.events.push({ type: 'land', k });
  });
  const order = r.cars.map((_, i) => i).sort((a, b) => (r.cars[a].done || 1e9) - (r.cars[b].done || 1e9) || r.cars[b].run - r.cars[a].run);
  order.forEach((i, k) => (r.cars[i].place = k + 1));
  if (r.phase === 'race' && (r.cars[0].done || r.cars.some((c) => c.done))) {
    // El primero que cruza se mete en la cocina y la puerta se cierra.
    r.phase = 'over';
    r.events.push({ type: 'over' });
  }
}
function spin(r: RaceState, i: number): void {
  const c = r.cars[i];
  if (c.spin || c.safe || c.done) return;
  c.spin = RACE.spin;
  c.drift = c.charge = c.boost = 0;
  r.events.push({ type: 'spin', i });
}

/** Volante hacia el punto de la pista que tiene adelante, corrido `w` del eje. */
function autoSteer(c: Racer, t: Track, w: number): number {
  const v = Math.hypot(c.vx, c.vz);
  const [x, z] = t.point(c.s + 0.16 + v * 0.22, w);
  return clamp(wrap(Math.atan2(x - c.x, -(z - c.z)) - c.yaw) * 2.6, -1, 1);
}
/**
 * PILOTO de los rivales (y de las pruebas): sigue el papel por adentro de las curvas, esquiva lo que ve y busca el aceite. `lane`
 * = por dónde le gusta ir; `skill` 0..1 = cuánto mira adelante y si derrapa.
 */
export function pilot(r: RaceState, t: Track, i: number, skill: number, lane = 0): RaceInput {
  const c = r.cars[i];
  if (c.spin) return { lr: 0 };
  const b = t.bend(c.s + 0.35);
  let w = clamp(lane + clamp(b * 0.05, -0.1, 0.1) * skill, -0.13, 0.13);
  const ahead = (s: number): number => ((s - c.s + t.len * 1.5) % t.len) - t.len / 2;
  const dodge = (s: number, ow: number, r0: number): void => {
    const d = ahead(s);
    if (d < 0.02 || d > 0.25 + 0.3 * skill || Math.abs(w - ow) > r0) return;
    w = ow > 0 ? ow - r0 : ow + r0;
  };
  for (const p of t.pads) if (skill > 0.4 && ahead(p.s) > 0.05 && ahead(p.s) < 0.6) w = p.w;
  for (const p of t.bricks) dodge(p.s, p.w, 0.095);
  if (!c.wheel.steady) for (const p of t.puddles) dodge(p.s, p.w, 0.125);
  for (const d of t.drops) if (dropAt(d, r.frame).down || dropAt(d, r.frame).warn > 0.3) dodge(d.s, d.w, 0.11);
  const lr = autoSteer(c, t, w);
  const hard = Math.abs(b) > 1.15 && Math.sign(b) === Math.sign(lr);
  const out = c.drift ? c.drift * lr > (c.charge < RACE.drift.small ? -0.25 : 0.12) : hard && Math.abs(lr) > 0.35;
  return { lr, drift: skill > 0.7 && out && Math.abs(c.w) < 0.19 };
}
/** Ritmo de cada rival: elástico (no se escapan ni se quedan), y más flojo en cada reintento (`ease` 0..1). */
export const rivalPace = (r: RaceState, i: number, ease: number): number => {
  const gap = r.cars[i].run - r.cars[0].run;
  return ([1, 0.97, 0.955, 0.94][i] ?? 0.95) - clamp(gap * 0.05, -0.05, 0.09) - 0.05 * ease;
};
export const FLOOR = F;
