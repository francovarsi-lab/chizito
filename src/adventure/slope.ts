/**
 * LA BAJADA de la torta (motor puro, determinista, 60 Hz; sin three.js). La torta derretida es una lengua que llega hasta la mesa, con un
 * canal que serpentea; atrás viene LA OLA (el resto de la torta que se cae). No hay reloj: hay que llegar antes de que la ola lo tape.
 * Coordenadas: `s` por la superficie, desde la cima; `w` hacia el costado (+ = a la derecha de él).
 *
 * ← → doblan (con inercia: hay que anticipar la curva), ESPACIO salta. Raspar la pared frena; caer en una GRIETA lo deja trabado; una
 * RAMPA lo hace volar y le da velocidad. Bien manejado sin rampas, la ola se queda a un paso; cada rampa compra lugar para un error.
 */

/** Tajo que cruza el canal: centro y medio largo; `a`…`b` = de qué lado a qué lado (−1…1 del medio ancho). */
export interface Crack {
  s: number;
  d: number;
  a: number;
  b: number;
}
/** Rampa: `x` = dónde (−1…1 del medio ancho). */
export interface Ramp {
  s: number;
  x: number;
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
  /** Medio del canal y medio ancho. */
  mid(s: number): number;
  half(s: number): number;
  at(s: number, w: number): P3;
  normal(s: number, w: number): P3;
  /** Grieta que hay ahí (−1 = ninguna). */
  crackAt(s: number, w: number): number;
  cracks: Crack[];
  ramps: Ramp[];
}

export interface SlopeInput {
  lr: number;
  jump?: boolean;
}

export type SlopeEvent = { type: 'jump' | 'land' | 'wall' | 'ramp' | 'crack' | 'caught' | 'end' };

export interface SlopeState {
  s: number;
  w: number;
  vs: number;
  vw: number;
  /** Separado de la superficie (saltando). */
  up: number;
  vup: number;
  /** Cuadros que le quedan de envión, trabado en una grieta y sin poder volver a caer en una. */
  boost: number;
  stuck: number;
  safe: number;
  /** Raspando la pared (0…1, se apaga solo). */
  scrape: number;
  /** Dónde va el frente de la ola. */
  wave: number;
  frame: number;
  falls: number;
  phase: 'ski' | 'caught' | 'end';
  events: SlopeEvent[];
}

export const SLOPE = {
  dt: 1 / 60,
  steep: (44 * Math.PI) / 180,
  toe: (7 * Math.PI) / 180,
  /** Largo del borde de arriba, de la curva con que arranca y de la curva con que se acuesta. */
  lip: 0.05,
  round: 0.18,
  ease: 3.15,
  /** Velocidad (m/s), con envión, y raspando la pared. */
  speed: 0.25,
  fast: 0.42,
  boost: 62,
  scrape: 0.6,
  accel: 3,
  side: 0.36,
  grip: 6.5,
  body: 0.0105,
  jump: 0.4,
  ramp: 0.56,
  g: 1.65,
  stuck: 44,
  /** Media rampa a lo ancho y a lo largo (m). */
  rampW: 0.034,
  rampL: 0.03,
  /** La última, de lado a lado: a esta distancia del final. */
  kick: 0.16,
  /** La ola: ventaja al empezar; va a `slow`…`quick` veces la velocidad de él según lo lejos que quedó (`near`…`far`). */
  gap: 0.33,
  slow: 1,
  quick: 1.46,
  near: 0.05,
  far: 0.48,
  touch: 0.014,
  /** Cuánto afloja por cada vez que lo tapó, y hasta dónde. */
  mercy: 0.025,
  kind: 0.88,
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
  const straight = Math.max(0, (o.top - drop(0, intro, 9) - drop(9 - S.ease, 9, 9)) / Math.sin(S.steep));
  const len = intro + straight + S.ease;
  const N = 1000;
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

  const rnd = rng(o.seed * 977 + 5);
  const flip = rnd() < 0.5 ? -1 : 1;
  const ph = rnd() * 0.5;
  /** El canal: curva y contracurva, derecho al empezar y al llegar. */
  const mid = (s: number): number => flip * smooth(s, 0.3, 0.75) * (1 - smooth(s, len - 0.75, len - 0.3)) * (0.105 * Math.sin((s - 0.3) * 5.1 + ph) + 0.025 * Math.sin(s * 11.3));
  const half = (s: number): number => 0.08 + 0.025 * smooth(s, 0.05, 0.5) + 0.04 * smooth(s, len - 0.6, len);
  /** Bordes levantados (la masa que corre los deja, como la lava) y lomitas. */
  const bump = (s: number, w: number): number => {
    if (s >= len || s < 0) return 0;
    const k = Math.abs(w - mid(s)) / half(s);
    return (0.024 * smooth(k, 0.78, 1.1) + 0.002 * Math.sin(s * 31 + 2 * Math.sin(w * 19)) * smooth(s, 0.15, 0.4)) * smooth(s, 0.08, 0.3) * (1 - smooth(s, len - 0.16, len));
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

  // ── Lo que hay en el camino, siempre con cómo pasar: media grieta (se esquiva), grieta entera (se salta) o rampa y grieta. ──
  const cracks: Crack[] = [];
  const ramps: Ramp[] = [];
  let side = rnd() < 0.5 ? -1 : 1;
  let n = 0;
  for (let s = 0.62; s < len - S.kick - 0.3; s += 0.35 + 0.05 * rnd(), n++) {
    // La primera es la fácil; después nunca dos veces lo mismo seguido.
    const kind = n % 3;
    if (kind === 0) {
      cracks.push(side < 0 ? { s, d: 0.021, a: -1.2, b: 0.2 } : { s, d: 0.021, a: -0.2, b: 1.2 });
      side = -side;
    } else if (kind === 1) {
      ramps.push({ s: s - 0.075, x: (rnd() - 0.5) * 0.9 });
      cracks.push({ s, d: 0.026, a: -1.2, b: 1.2 });
    } else if (n % 2) cracks.push({ s, d: 0.018, a: -1.2, b: 1.2 });
    else {
      // Rampa de un lado, grieta del otro: arriesgarse o ir por lo seguro no existe, hay que doblar.
      ramps.push({ s, x: -0.5 * side });
      cracks.push(side < 0 ? { s, d: 0.02, a: -1.2, b: 0 } : { s, d: 0.02, a: 0, b: 1.2 });
      side = -side;
    }
  }
  const crackAt = (s: number, w: number): number => {
    const x = (w - mid(s)) / half(s);
    return cracks.findIndex((c) => Math.abs(s - c.s) < c.d && x > c.a && x < c.b);
  };
  return { len, top: o.top, center: o.center, dir, right, axis, mid, half, at, normal, crackAt, cracks, ramps };
}

export function createSlopeRun(s = 0.06): SlopeState {
  return { s, w: 0, vs: 0.1, vw: 0, up: 0, vup: 0, boost: 0, stuck: 0, safe: 0, scrape: 0, wave: s - SLOPE.gap, frame: 0, falls: 0, phase: 'ski', events: [] };
}

/** `tries` = cuántas veces lo tapó ya (la ola afloja un poco). */
export function stepSlope(p: SlopeState, o: Slope, inp: SlopeInput, tries = 0): void {
  const S = SLOPE;
  p.events.length = 0;
  if (p.phase !== 'ski') return;
  p.frame++;
  if (p.safe > 0) p.safe--;
  if (p.boost > 0) p.boost--;
  p.scrape = Math.max(0, p.scrape - 0.12);
  const air = p.up > 0 || p.vup > 0;
  const down = p.stuck > 0;
  if (down && !--p.stuck) {
    // Sale de la grieta de un salto, para adelante.
    p.vup = S.jump * 0.8;
    p.safe = 30;
  }
  const want = down ? 0 : (p.boost ? S.fast : S.speed) * (p.scrape > 0.5 ? S.scrape : 1);
  p.vs += (want - p.vs) * Math.min(1, S.accel * (down ? 6 : p.scrape > 0.5 ? 2 : 1) * S.dt);
  p.vw += ((down ? 0 : inp.lr * S.side) - p.vw) * Math.min(1, S.grip * (air ? 0.4 : 1) * S.dt);
  p.s += p.vs * S.dt;
  p.w += p.vw * S.dt;
  const lim = o.half(p.s) - 0.016;
  const x = p.w - o.mid(p.s);
  if (Math.abs(x) > lim && p.s < o.len) {
    if (!p.scrape) p.events.push({ type: 'wall' });
    p.scrape = 1;
    p.w = o.mid(p.s) + Math.sign(x) * lim;
    p.vw = Math.sign(p.vw) === Math.sign(x) ? 0 : p.vw;
  }
  if (inp.jump && !air && !down) {
    p.vup = S.jump;
    p.events.push({ type: 'jump' });
  }
  if (!air && !down && o.ramps.some((r) => Math.abs(p.s - r.s) < S.rampL && Math.abs(p.w - o.mid(r.s) - r.x * o.half(r.s)) < S.rampW)) {
    p.vup = S.ramp;
    p.boost = S.boost;
    p.events.push({ type: 'ramp' });
  }
  if (p.up > 0 || p.vup > 0) {
    p.vup -= S.g * S.dt;
    p.up += p.vup * S.dt;
    if (p.up <= 0) {
      p.up = p.vup = 0;
      p.events.push({ type: 'land' });
    }
  }
  if (p.up <= 0 && !down && !p.safe && o.crackAt(p.s, p.w) >= 0) {
    p.stuck = S.stuck;
    p.falls++;
    p.vs *= 0.2;
    p.vw = 0;
    p.events.push({ type: 'crack' });
  }
  const gap = p.s - p.wave;
  p.wave += S.speed * (S.slow + (S.quick - S.slow) * smooth(gap, S.near, S.far)) * Math.max(S.kind, 1 - S.mercy * tries) * S.dt;
  if (p.s > o.len - S.kick) {
    p.phase = 'end';
    p.events.push({ type: 'end' });
  } else if (p.s - p.wave < S.touch) {
    p.phase = 'caught';
    p.events.push({ type: 'caught' });
  }
}
