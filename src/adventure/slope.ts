/**
 * LA BAJADA de la torta (motor puro, determinista, 60 Hz; sin three.js). La mitad de la torta que mira al bowl se ablandó y se vino abajo
 * SOBRE SÍ MISMA y hacia adelante: una sola lengua derecha, casi vertical arriba, que se acuesta hasta la mesa (como cae algo espeso).
 * Coordenadas: `s` por la superficie, desde la cima; `w` hacia el costado (+ = a la derecha de él).
 *
 * Baja siempre, despacio: hay tiempo de ver lo que viene. ← → lo mueven de costado, ↓ se tira (más rápido), ↑ frena, ESPACIO salta. Las
 * frutas de la torta quedaron clavadas en la masa: chocar una lo revuelca y le hace perder TIEMPO (nada más: la vela no se apaga). El
 * reloj lo lleva `skiMode.ts`. Siempre hay un camino libre (`safe`).
 */

export type RockKind = 'frutilla' | 'arandano' | 'almendra' | 'menta' | 'bizcocho';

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
  /** Eje de la torta y alto de la cima. */
  center: [number, number];
  top: number;
  /** Hacia dónde se viene abajo (el bowl). */
  to: [number, number];
  seed: number;
}

export type P3 = [number, number, number];

export interface Slope {
  len: number;
  top: number;
  center: [number, number];
  /** Hacia adelante y hacia la derecha, en la mesa (unitarios). */
  dir: [number, number];
  right: [number, number];
  /** Eje: cuánto avanzó en horizontal, alto y ángulo hacia abajo (rad). Más allá del final, la mesa. */
  axis(s: number): { u: number; y: number; a: number };
  half(s: number): number;
  at(s: number, w: number): P3;
  normal(s: number, w: number): P3;
  /** Línea por la que se puede bajar sin chocar nada. */
  safe(s: number): number;
  rocks: Rock[];
}

export interface SlopeInput {
  lr: number;
  tuck?: boolean;
  brake?: boolean;
  jump?: boolean;
}

export type SlopeEvent = { type: 'jump' | 'land' | 'edge' | 'end' } | { type: 'hit'; i: number };

export interface SlopeState {
  s: number;
  w: number;
  vs: number;
  vw: number;
  /** Separado de la superficie (saltando). */
  up: number;
  vup: number;
  /** Cuadros que le quedan revolcándose, y sin volver a chocar. */
  tumble: number;
  safe: number;
  frame: number;
  hits: number;
  gone: Record<number, true>;
  phase: 'ski' | 'end';
  events: SlopeEvent[];
}

export const SLOPE = {
  dt: 1 / 60,
  /** Casi vertical; al pie todavía baja un poco. */
  steep: (71 * Math.PI) / 180,
  toe: (7 * Math.PI) / 180,
  /** Largo del borde de arriba, de la curva con que arranca y de la curva con que se acuesta. */
  lip: 0.05,
  round: 0.13,
  ease: 0.95,
  /** Velocidad (m/s) y cuánto la cambian ↓ y ↑. */
  speed: 0.155,
  tuck: 1.55,
  brake: 0.5,
  accel: 2.4,
  side: 0.27,
  grip: 10,
  body: 0.0105,
  jump: 0.42,
  g: 1.65,
  tumble: 46,
  mercy: 50,
  every: 0.172,
  /** Radio y alto de cada fruta. */
  rock: { frutilla: [0.0135, 0.034], arandano: [0.0115, 0.02], almendra: [0.0125, 0.013], menta: [0.012, 0.045], bizcocho: [0.019, 0.034] } as Record<RockKind, [number, number]>,
};

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smooth = (x: number, a = 0, b = 1): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rng = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function createSlope(o: SlopeSpec): Slope {
  const S = SLOPE;
  const d = Math.hypot(o.to[0] - o.center[0], o.to[1] - o.center[1]);
  const dir: [number, number] = [(o.to[0] - o.center[0]) / d, (o.to[1] - o.center[1]) / d];
  const right: [number, number] = [-dir[1], dir[0]];
  // El tramo parejo mide lo que haga falta para que el pie llegue justo a la mesa.
  const intro = S.lip + S.round;
  const angle = (s: number, len: number): number => (s < intro ? S.steep * smooth(s, S.lip, intro) : S.toe + (S.steep - S.toe) * (1 - smooth(s, len - S.ease, len)));
  const drop = (a: number, b: number, len: number): number => {
    let y = 0;
    for (let i = 0; i < 400; i++) y += Math.sin(angle(a + ((i + 0.5) / 400) * (b - a), len)) * ((b - a) / 400);
    return y;
  };
  const straight = (o.top - drop(0, intro, 9) - drop(9 - S.ease, 9, 9)) / Math.sin(S.steep);
  const len = intro + straight + S.ease;
  const N = 800;
  const U = new Float64Array(N + 1);
  const Y = new Float64Array(N + 1);
  Y[0] = o.top;
  for (let i = 0; i < N; i++) {
    const a = angle(((i + 0.5) / N) * len, len);
    U[i + 1] = U[i] + Math.cos(a) * (len / N);
    Y[i + 1] = Y[i] - Math.sin(a) * (len / N);
  }
  const axis = (s: number): { u: number; y: number; a: number } => {
    if (s >= len) return { u: U[N] + s - len, y: 0, a: 0 };
    if (s <= 0) return { u: s, y: o.top, a: 0 };
    const f = (s / len) * N;
    const i = Math.floor(f);
    return { u: U[i] + (U[i + 1] - U[i]) * (f - i), y: Math.max(0, Y[i] + (Y[i + 1] - Y[i]) * (f - i)), a: angle(s, len) };
  };
  const half = (s: number): number => 0.082 + 0.07 * smooth(s, 0.05, 0.5) + 0.13 * smooth(s, len - 1.1, len);
  /** Bordes levantados (la masa que corre los deja, como la lava) y lomitas. */
  const bump = (s: number, w: number): number => {
    if (s >= len || s < 0) return 0;
    const k = Math.abs(w) / half(s);
    return (0.02 * smooth(k, 0.82, 1.1) + 0.0035 * Math.sin(s * 31 + 2 * Math.sin(w * 19)) * smooth(s, 0.15, 0.4)) * smooth(s, 0.08, 0.3) * (1 - smooth(s, len - 0.18, len));
  };
  const at = (s: number, w: number): P3 => {
    const { u, y, a } = axis(s);
    const b = bump(s, w);
    const f = u + Math.sin(a) * b;
    return [o.center[0] + dir[0] * f + right[0] * w, y + Math.cos(a) * b, o.center[1] + dir[1] * f + right[1] * w];
  };
  const normal = (s: number, w: number): P3 => {
    const e = 0.004;
    const [a, b, c, q] = [at(s + e, w), at(s - e, w), at(s, w + e), at(s, w - e)];
    const t = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const r = [c[0] - q[0], c[1] - q[1], c[2] - q[2]];
    const n = [r[1] * t[2] - r[2] * t[1], r[2] * t[0] - r[0] * t[2], r[0] * t[1] - r[1] * t[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  };

  // ── Filas de fruta con un camino libre que serpentea entre ellas ──
  const rnd = rng(o.seed * 977 + 5);
  const rocks: Rock[] = [];
  const path: [number, number][] = [[0, 0], [0.2, 0]];
  let free = 0;
  let turn = rnd() < 0.5 ? -1 : 1;
  for (let s = 0.36; s < len - 0.14; s += S.every * (0.92 + 0.16 * rnd())) {
    const H = half(s) - 0.026;
    if (rnd() < 0.35) turn = -turn;
    free += turn * (0.03 + 0.045 * rnd());
    if (Math.abs(free) > H - 0.02) {
      turn = -Math.sign(free);
      free = clamp(free, -H + 0.02, H - 0.02);
    }
    path.push([s, free]);
    const clear = 0.05 - 0.006 * (s / len);
    for (let w = -H - 0.01 + 0.03 * rnd(); w < H + 0.01; w += 0.05 + 0.02 * rnd()) {
      if (Math.abs(w - free) < clear || rnd() > 0.62 + 0.2 * (s / len)) continue;
      const q = rnd();
      const kind: RockKind = q < 0.34 ? 'frutilla' : q < 0.6 ? 'arandano' : q < 0.76 ? 'almendra' : q < 0.88 ? 'menta' : 'bizcocho';
      const [r, h] = S.rock[kind];
      const k = 0.92 + 0.2 * rnd();
      // Los arándanos de abajo ruedan de lado a lado, sin cruzarse nunca en el camino libre.
      const room = Math.min(Math.abs(w - free) - clear, 0.03);
      rocks.push({ s: s + (rnd() - 0.5) * 0.03, w, r: r * k, h: h * k, kind, roll: kind === 'arandano' && s > len * 0.45 && room > 0.008 ? room : 0, ph: rnd() * 6.28 });
    }
  }
  path.push([len + 9, free]);
  const safe = (s: number): number => {
    const i = Math.max(1, path.findIndex((p) => p[0] >= s));
    const [a, b] = [path[i - 1], path[i]];
    // Pasa derecho entre las frutas de cada fila; se corre en el medio.
    return a[1] + (b[1] - a[1]) * smooth((s - a[0]) / (b[0] - a[0]), 0.18, 0.82);
  };
  return { len, top: o.top, center: o.center, dir, right, axis, half, at, normal, safe, rocks };
}

/** Dónde está la fruta ahora (las que ruedan van y vienen). */
export const rockW = (r: Rock, frame: number): number => (r.roll ? r.w + r.roll * Math.sin(frame * 0.03 + r.ph) : r.w);

export function createSlopeRun(s = 0.06): SlopeState {
  return { s, w: 0, vs: 0, vw: 0, up: 0, vup: 0, tumble: 0, safe: 0, frame: 0, hits: 0, gone: {}, phase: 'ski', events: [] };
}

export function stepSlope(p: SlopeState, o: Slope, inp: SlopeInput): void {
  const S = SLOPE;
  p.events.length = 0;
  p.frame++;
  if (p.phase === 'end') return;
  if (p.safe > 0) p.safe--;
  const down = p.tumble > 0;
  if (down) p.tumble--;
  const want = down ? 0.05 : S.speed * (inp.tuck ? S.tuck : inp.brake ? S.brake : 1);
  p.vs += (want - p.vs) * Math.min(1, S.accel * (down ? 4 : 1) * S.dt);
  p.vw += ((down ? 0 : inp.lr * S.side) - p.vw) * Math.min(1, S.grip * (p.up > 0 ? 0.35 : 1) * S.dt);
  p.s += p.vs * S.dt;
  p.w += p.vw * S.dt;
  // El borde levantado lo devuelve al medio.
  const lim = o.half(p.s) - 0.014;
  if (Math.abs(p.w) > lim && p.s < o.len) {
    if (Math.abs(p.vw) > 0.1) p.events.push({ type: 'edge' });
    p.w = Math.sign(p.w) * lim;
    p.vw = 0;
  }
  if (inp.jump && p.up <= 0 && !down) {
    p.vup = S.jump;
    p.events.push({ type: 'jump' });
  }
  if (p.up > 0 || p.vup > 0) {
    p.vup -= S.g * S.dt;
    p.up += p.vup * S.dt;
    if (p.up <= 0) {
      p.up = p.vup = 0;
      p.events.push({ type: 'land' });
    }
  }
  if (!down && !p.safe)
    for (let i = 0; i < o.rocks.length; i++) {
      const r = o.rocks[i];
      if (p.gone[i] || p.up > r.h || Math.abs(r.s - p.s) > 0.05) continue;
      const dw = p.w - rockW(r, p.frame);
      if (Math.hypot(r.s - p.s, dw) > r.r + S.body) continue;
      p.gone[i] = true;
      p.hits++;
      p.tumble = S.tumble;
      p.safe = S.tumble + S.mercy;
      p.up = p.vup = 0;
      p.vw = 0;
      p.vs *= 0.3;
      p.events.push({ type: 'hit', i });
      break;
    }
  // Sigue de largo un poco por la mesa y se frena.
  if (p.s > o.len + 0.12) {
    p.phase = 'end';
    p.events.push({ type: 'end' });
  }
}
