/**
 * LA BAJADA de la torta (motor puro, determinista, 60 Hz; sin three.js). La mitad de la torta que mira lejos del nene se derritió sobre
 * sí misma: una montaña ALTA y compacta con un CAMINO DE CORNISA que baja en zigzag (cinco vueltas y sus curvas cerradas).
 * Coordenadas: `s` a lo largo del eje del camino, `w` hacia el costado (+ = a la derecha).
 *
 * FÍSICA de esquí: la pendiente tira; los esquís resbalan a lo largo y se clavan de costado (canto). El camino DOBLA: sin tocar nada
 * se sigue derecho (por eso hay que manejar). Para adentro está la montaña; para afuera, el VACÍO: si se pasa del borde cae a la
 * vuelta de abajo. ← → giran, ↓ se agacha (más rápido; pasa por debajo de los palos), ↑ frena, ESPACIO salta (grietas y derrumbes).
 *
 * SE PUEDE PERDER, de dos maneras: la LLAMA de la vela se apaga (un golpe saca un tercio, una caída la mitad; los banderines la avivan) o la
 * OLA de yogur que baja atrás lo tapa (frenar de más se paga). Cada esquí se maneja distinto (`GEAR`).
 */

export type RockKind = 'frutilla' | 'arandano' | 'almendra' | 'menta' | 'bizcocho' | 'naranja';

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
  /** Se desprende de arriba cuando él se acerca (sombra que avisa): choca recién al caer. */
  drop?: boolean;
}

export interface SlopeSpec {
  /** Eje de la torta y alto de la cima. */
  center: [number, number];
  top: number;
  /** Límite del fondo (la pared): la montaña no pasa de acá. */
  zBack: number;
  /** Hacia dónde sale el camino al llegar a la mesa (el bowl). */
  to: [number, number];
  seed: number;
}

export interface Slope {
  len: number;
  center: [number, number];
  top: number;
  /** Punto del eje a la altura `s` y su dirección (unitaria). */
  axis(s: number): { x: number; z: number; tx: number; tz: number };
  at(s: number, w: number): { x: number; z: number };
  /** Curvatura (rad/m, + = dobla a la derecha). */
  curve(s: number): number;
  half(s: number): number;
  /** Cuánto de abierto (precipicio) está cada borde: 0 = pared o peralte, 1 = vacío. `side` −1 izquierda, 1 derecha. */
  open(s: number, side: number): number;
  /** Alto del eje, sin badenes ni bordes. */
  height(s: number): number;
  ground(s: number, w: number): number;
  /** Lugar del camino que queda debajo de un punto (la vuelta siguiente), o null. */
  below(s: number, side: number): number | null;
  /** Línea por la que se puede bajar sin chocar nada quieto. */
  safe(s: number): number;
  rocks: Rock[];
  gates: { s: number; w: number }[];
  ramps: { s: number; w: number }[];
  /** Grietas: hay que saltarlas. */
  gaps: { s0: number; s1: number }[];
  /** Escarbadientes cruzados a la altura de la cabeza: hay que agacharse. */
  bars: number[];
}

export interface SlopeInput {
  lr: number;
  tuck?: boolean;
  brake?: boolean;
  jump?: boolean;
}

export type SlopeEvent = { type: 'jump' | 'ramp' | 'land' | 'gate' | 'edge' | 'off' | 'fell' | 'bar' | 'burnt' | 'swallowed' | 'end' } | { type: 'hit' | 'loose' | 'crash'; i: number };

export interface SlopeState {
  s: number;
  w: number;
  vs: number;
  vw: number;
  /** Hacia dónde apuntan los esquís respecto del camino (0 = a lo largo, + = hacia +w). */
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
  /** Frente de la ola de yogur (en `s`). */
  wave: number;
  /** Cayendo al vacío: cuadros que lleva, de dónde y adónde. */
  off: { t: number; s0: number; w0: number; y0: number; s1: number } | null;
  /** Cosas que ya se desprendieron: cuadro en que empezaron a caer. */
  loose: number[];
  phase: 'ski' | 'end' | 'lost';
  events: SlopeEvent[];
}

/** Cómo se maneja cada esquí (multiplican): rozamiento, giro, canto. */
export interface Gear {
  drag: number;
  turn: number;
  edge: number;
}
export const GEAR: Record<string, Gear> = {
  papita: { drag: 1.06, turn: 1, edge: 1.35 }, // raqueta: agarra
  nacho: { drag: 1, turn: 1.25, edge: 1 }, // en punta: dobla
  'palito-selva': { drag: 0.9, turn: 0.9, edge: 0.95 }, // largo: corre
};
export const PLAIN: Gear = { drag: 1, turn: 1, edge: 1 };

export const SLOPE = {
  dt: 1 / 60,
  /** Gravedad de la pista (a escala: con 9,8 un bicho de 5 cm baja en dos segundos) y la del salto. */
  g: 1,
  fall: 2.2,
  /** El yogur también corre: lo lleva un poco aunque sea plano. */
  flow: 0.26,
  drag: 1.95,
  tuckDrag: 1.45,
  brakeDrag: 4.5,
  /** Cuánto se clava el canto (1/s) y qué parte de esa velocidad se vuelve avance. */
  edge: 7,
  carve: 0.5,
  turn: 3.6,
  maxYaw: 1.15,
  center: 1.3,
  /** Qué parte de la curva hace solo (la huella lo lleva): el resto es suyo. */
  follow: 0.6,
  jump: 0.42,
  ramp: 0.5,
  body: 0.011,
  /** Lo que saca cada golpe, cada caída al vacío, y cuánto aviva un banderín. */
  hit: 0.34,
  plunge: 0.5,
  gateFlame: 0.3,
  tumble: 40,
  invul: 75,
  gateHalf: 0.034,
  /** El camino: ancho de cada lado, separación entre vueltas, radio de la primera y ángulos donde dobla (de la torta, x-z). */
  W: 0.078,
  pitch: 0.184,
  r0: 0.17,
  arc: [1.68, 4.2] as [number, number],
  legs: 5,
  /** Reborde de yogur del lado del vacío: frena una deriva, no un envión. */
  lip: 0.006,
  /** Caída al vacío (cuadros) y altura a la que pasan los escarbadientes. */
  offFrames: 46,
  /** La ola: dónde arranca, qué tan rápido baja (al principio y al final) y lo más lejos que se la puede dejar. */
  wave: { from: -0.5, v0: 0.13, v1: 0.2, lead: 0.95 },
  /** Aviso (sombra) antes de que caiga un pedazo, y a qué distancia se desprende. */
  dropAt: 0.3,
  dropFrames: 44,
  /** Radio y alto de cada cosa. */
  rock: { frutilla: [0.015, 0.03], arandano: [0.012, 0.019], almendra: [0.013, 0.014], menta: [0.011, 0.05], bizcocho: [0.024, 0.036], naranja: [0.024, 0.045] } as Record<RockKind, [number, number]>,
};

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smooth = (x: number, a = 0, b = 1): number => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export function createSlope(o: SlopeSpec): Slope {
  const S = SLOPE;
  let seed = o.seed >>> 0 || 7;
  const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const [cx, cz] = o.center;
  const W = S.W;
  const half = (s: number): number => W + 0.07 * smooth(s, len - 0.45, len);

  // ── El eje: de la cima, en arcos alrededor de la torta que van y vienen, cada uno más afuera, y al final sale hacia el bowl. ──
  const pts: [number, number][] = [];
  const legEnds: number[] = []; // índices de puntos donde termina cada vuelta (empieza la curva cerrada)
  const legStarts: number[] = [];
  const STEP = 0.006;
  const polar = (r: number, a: number): [number, number] => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  const [aLo, aHi0] = S.arc;
  // Contra la pared del fondo no entra: las vueltas de afuera doblan antes.
  const hiOf = (r: number): number => {
    let a = aHi0;
    while (r * Math.sin(a) < o.zBack + 0.2 - cz && a > 3.2) a -= 0.01;
    return a;
  };
  for (let k = 0; k < S.legs; k++) {
    const r = S.r0 + k * S.pitch;
    const down = k % 2 === 0; // las pares van hacia el frente (ángulo que baja)
    const last = k === S.legs - 1;
    const hi = k ? Math.min(hiOf(r), hiOf(r + (down ? -1 : 1) * S.pitch)) : aHi0;
    const from = down ? hi : aLo;
    const to = down ? (last ? 2.75 : aLo) : Math.min(hi, hiOf(r + S.pitch));
    legStarts.push(pts.length);
    const n = Math.ceil((Math.abs(to - from) * r) / STEP);
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      // La primera nace en el medio de la cima y se abre.
      pts.push(polar(k ? r : r * smooth(i / n, -0.12, 0.42), a));
    }
    legEnds.push(pts.length - 1);
    if (last) break;
    // Curva cerrada: media vuelta hacia afuera.
    const c = polar(r + S.pitch / 2, to);
    const R = S.pitch / 2;
    const m = Math.ceil((Math.PI * R) / STEP);
    const tang = down ? -1 : 1;
    for (let i = 1; i < m; i++) {
      const b = (i / m) * Math.PI;
      // De la vuelta de adentro (radio menor) a la de afuera, pasando por afuera del ángulo.
      const rad = -Math.cos(b) * R;
      const tan = Math.sin(b) * R * tang;
      pts.push([c[0] + Math.cos(to) * rad - Math.sin(to) * tan, c[1] + Math.sin(to) * rad + Math.cos(to) * tan]);
    }
  }
  // La salida: dobla suave hasta apuntar al bowl y se estira por la mesa.
  {
    let [x, z] = pts[pts.length - 1];
    const [px, pz] = pts[pts.length - 2];
    let a = Math.atan2(z - pz, x - px);
    for (let i = 0; i < 0.95 / STEP; i++) {
      const want = Math.atan2(o.to[1] - z, o.to[0] - x);
      const d = Math.atan2(Math.sin(want - a), Math.cos(want - a));
      a += clamp(d, -STEP / 0.24, STEP / 0.24);
      x += Math.cos(a) * STEP;
      z += Math.sin(a) * STEP;
      pts.push([x, z]);
    }
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const N = pts.length - 1;
  const len = cum[N];
  const find = (s: number): [number, number] => {
    const v = clamp(s, 0, len);
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] <= v) lo = m;
      else hi = m;
    }
    return [lo, (v - cum[lo]) / (cum[hi] - cum[lo])];
  };
  const pos = (s: number): [number, number] => {
    const [i, k] = find(s);
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
  };
  const axis = (s: number): { x: number; z: number; tx: number; tz: number } => {
    const [x, z] = pos(s);
    const [x0, z0] = pos(Math.max(0, s - 0.012));
    const [x1, z1] = pos(Math.min(len, s + 0.012));
    const l = Math.hypot(x1 - x0, z1 - z0) || 1;
    return { x, z, tx: (x1 - x0) / l, tz: (z1 - z0) / l };
  };
  const at = (s: number, w: number): { x: number; z: number } => {
    const a = axis(s);
    return { x: a.x - a.tz * w, z: a.z + a.tx * w };
  };
  // Curvatura en una tabla (cada 2 cm), suavizada.
  const KN = Math.ceil(len / 0.02);
  const kRaw = Array.from({ length: KN + 1 }, (_, i) => {
    const a = axis(clamp((i / KN) * len - 0.02, 0, len));
    const b = axis(clamp((i / KN) * len + 0.02, 0, len));
    return Math.asin(clamp(a.tx * b.tz - a.tz * b.tx, -1, 1)) / 0.04;
  });
  const kTab = kRaw.map((_, i) => (kRaw[Math.max(0, i - 1)] + kRaw[i] * 2 + kRaw[Math.min(KN, i + 1)]) / 4);
  const curve = (s: number): number => {
    const u = clamp((s / len) * KN, 0, KN - 1e-6);
    const i = Math.floor(u);
    return kTab[i] + (kTab[i + 1] - kTab[i]) * (u - i);
  };

  const legs = legStarts.map((a, k) => ({ s0: cum[a], s1: cum[legEnds[k]], out: k % 2 === 0 ? 1 : -1 }));
  const open = (s: number, side: number): number => {
    for (let k = 0; k < legs.length - 1; k++) {
      const L = legs[k];
      if (s < L.s0 || s > L.s1) continue;
      return L.out === side ? smooth(s, L.s0 + (k ? 0.03 : 0.12), L.s0 + (k ? 0.11 : 0.24)) * smooth(L.s1 - s, 0.03, 0.11) : 0;
    }
    return 0;
  };
  const p1 = rnd() * 6;
  const p2 = rnd() * 6;
  const safe = (s: number): number => W * smooth(s, 0.1, 0.4) * smooth(len - s, 0.05, 0.4) * (0.34 * Math.sin(s * 5.6 + p1) + 0.14 * Math.sin(s * 12.5 + p2));
  // Cae parejo; la salida se acuesta en la mesa.
  const flat = len - 0.55;
  const height = (s: number): number => {
    const u = clamp(s / flat, 0, 1);
    return o.top * (1 - u) + 0.012 * smooth(len - s, 0, 0.3);
  };

  // ── Lo que hay en cada vuelta: la dificultad entra de a una cosa. ──
  const on = (k: number, f: number): number => legs[k].s0 + (legs[k].s1 - legs[k].s0) * f;
  const gaps = [
    { at: on(1, 0.7), w: 0.045 },
    { at: on(2, 0.36), w: 0.075 },
    { at: on(3, 0.24), w: 0.05 },
    { at: on(3, 0.74), w: 0.08 },
    { at: on(4, 0.62), w: 0.075 },
  ].map((g) => ({ s0: g.at, s1: g.at + g.w }));
  // Las anchas traen rampa.
  const ramps = gaps.filter((g) => g.s1 - g.s0 > 0.06).map((g) => ({ s: g.s0 - 0.012, w: safe(g.s0 - 0.012) }));
  ramps.push({ s: len - 0.32, w: safe(len - 0.32) });
  const bars = [on(2, 0.72), on(3, 0.5), on(4, 0.2)];
  const gates = [on(0, 0.8), on(1, 0.45), on(2, 0.14), on(2, 0.9), on(3, 0.38), on(3, 0.92), on(4, 0.4)].map((s) => ({ s, w: safe(s) }));

  const ground = (s: number, w: number): number => {
    const h = height(s);
    const H = half(s);
    const a = Math.abs(w);
    const side = w < 0 ? -1 : 1;
    let y = h + 0.006 * Math.sin((s * Math.PI * 2) / 0.42) * smooth(s, 0.2, 0.5) * smooth(len - s, 0.2, 0.6);
    // Del lado de la montaña (y en las curvas, peraltadas) la orilla sube; del lado del vacío, un reborde.
    const op = open(s, side);
    const bank = 0.034 * Math.pow(Math.min(1, a / H), 4) * smooth(s, 0.05, 0.3) * smooth(len - s, 0.1, 0.5);
    y += bank * (1 - op) + op * S.lip * smooth(a / H, 0.78, 1);
    for (const r of ramps) if (s > r.s - 0.075 && s <= r.s && Math.abs(w - r.w) < 0.045) y += 0.02 * smooth(s, r.s - 0.075, r.s) * smooth(0.045 - Math.abs(w - r.w), 0, 0.012);
    for (const g of gaps) if (s > g.s0 && s < g.s1) y -= 0.16;
    return y;
  };
  const below = (s: number, side: number): number | null => {
    const p = at(s, side * (half(s) + 0.045));
    let best = 0.09;
    let hit: number | null = null;
    for (let q = s + 0.25; q < len; q += 0.012) {
      const [x, z] = pos(q);
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < best) {
        best = d;
        hit = q;
      }
    }
    return hit;
  };

  const rocks: Rock[] = [];
  const put = (kind: RockKind, s: number, w: number, roll = 0, drop = false): void => {
    const k = 0.85 + rnd() * 0.25;
    const [r, h] = S.rock[kind];
    rocks.push({ s, w, r: r * k, h: h * k, kind, roll, ph: rnd() * 6, drop });
  };
  // Ruedan de lado a lado (de la tercera vuelta en adelante).
  const rolls = [on(2, 0.55), on(3, 0.62), on(4, 0.82)];
  for (const s of rolls) put('naranja', s, 0, W * 0.62);
  // Pedazos de bizcochuelo que se desprenden justo adelante: siempre sobre la línea buena (hay que correrse).
  const drops = [on(1, 0.24), on(2, 0.24), on(3, 0.12), on(3, 0.84), on(4, 0.5)];
  for (const s of drops) put('bizcocho', s, safe(s), 0, true);
  const busy = [...rolls, ...drops, ...bars, ...gaps.flatMap((g) => [g.s0 - 0.08, g.s0, g.s1, g.s1 + 0.07])];
  const kinds: RockKind[] = ['frutilla', 'arandano', 'arandano', 'almendra', 'menta', 'frutilla'];
  for (let s = on(1, 0.05); s < len - 0.35; s += 0.062) {
    if (busy.some((x) => Math.abs(x - s) < 0.055)) continue;
    const n = 1 + Math.floor(rnd() * 2.2);
    for (let i = 0; i < n; i++) {
      const kind = kinds[Math.floor(rnd() * kinds.length)];
      const ss = s + (rnd() - 0.5) * 0.03;
      const w = (rnd() * 2 - 1) * W * 0.9;
      const r = S.rock[kind][0] * 1.1;
      // La línea buena queda libre (con lugar para doblar) y las cosas no se pisan entre sí ni con las puertas.
      if ([-0.04, 0, 0.04].some((d) => Math.abs(w - safe(ss + d)) < r + 0.024)) continue;
      if (rocks.some((q) => Math.hypot(q.s - ss, q.w - w) < q.r + r + 0.008) || gates.some((g) => Math.hypot(g.s - ss, g.w - w) < 0.055 + r)) continue;
      put(kind, ss, w);
    }
  }
  return { len, center: o.center, top: o.top, axis, at, curve, half, open, height, ground, below, safe, rocks, gates, ramps, gaps, bars };
}

/** Dónde está una cosa ahora (las que ruedan van y vienen). */
export const rockW = (r: Rock, frame: number): number => (r.roll ? r.roll * Math.sin(frame * 0.026 + r.ph) : r.w);

/** Cuánto le falta caer a un pedazo que se desprende: 1 = todavía arriba, 0 = en el piso. */
export const dropK = (p: SlopeState, r: Rock, i: number): number => (!r.drop ? 0 : p.loose[i] === undefined ? 1 : Math.max(0, 1 - (p.frame - p.loose[i]) / SLOPE.dropFrames));

/** Dónde está en el aire mientras cae al vacío (x, y, z). */
export function offPos(p: SlopeState, o: Slope): [number, number, number] {
  const f = p.off!;
  const k = clamp(f.t / SLOPE.offFrames, 0, 1);
  const a = o.at(f.s0, f.w0);
  const b = o.at(f.s1, 0);
  const y1 = o.ground(f.s1, 0);
  // Sale con envión, se queda un instante colgado del aire y cae.
  return [a.x + (b.x - a.x) * k, f.y0 + (y1 - f.y0) * k * k + 0.03 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k), a.z + (b.z - a.z) * k];
}

export function createSlopeRun(o: Slope): SlopeState {
  const s = 0.05;
  return { s, w: 0, vs: 0.08, vw: 0, yaw: 0, y: o.ground(s, 0), vy: 0, air: false, flame: 1, tumble: 0, safeT: 0, gate: -1, hits: 0, frame: 0, wave: SLOPE.wave.from, off: null, loose: [], phase: 'ski', events: [] };
}

/** `ease` 0…1: cuánto se afloja la ola (sube con cada intento perdido). */
export function stepSlope(p: SlopeState, o: Slope, inp: SlopeInput, gear: Gear = PLAIN, ease = 0): void {
  const S = SLOPE;
  const dt = S.dt;
  p.events = [];
  if (p.phase !== 'ski') return;
  p.frame++;
  // La ola baja siempre; si la dejó muy atrás, se acerca igual.
  p.wave = Math.max(p.s - S.wave.lead, p.wave + (S.wave.v0 + (S.wave.v1 - S.wave.v0) * clamp(p.s / o.len, 0, 1)) * (1 - 0.35 * ease) * dt);
  if (p.wave > p.s - 0.02 && !p.off) {
    p.phase = 'lost';
    p.events.push({ type: 'swallowed' });
    return;
  }
  const hurt = (k: number): void => {
    p.hits++;
    p.flame = Math.max(0, p.flame - k);
    if (p.flame > 0.02) return;
    p.flame = 0;
    p.phase = 'lost';
    p.events.push({ type: 'burnt' });
  };
  if (p.off) {
    if (++p.off.t < S.offFrames) return;
    const s1 = p.off.s1;
    Object.assign(p, { s: s1, w: 0, vs: 0.05, vw: 0, yaw: 0, vy: 0, air: false, y: o.ground(s1, 0), off: null, tumble: S.tumble, safeT: S.invul + 20 });
    p.wave = Math.max(p.wave, s1 - S.wave.lead * 0.75);
    p.events.push({ type: 'fell' });
    return hurt(S.plunge);
  }
  if (p.safeT > 0) p.safeT--;
  const free = p.tumble <= 0;
  if (!free) p.tumble--;
  const lr = free ? clamp(inp.lr, -1, 1) : 0;
  p.yaw = clamp(p.yaw + (lr ? lr * S.turn * gear.turn * (p.air ? 0.35 : 1) : -p.yaw * S.center) * dt, -S.maxYaw, S.maxYaw);
  if (!p.air) {
    const e = 0.004;
    const gs = (o.height(p.s + e) - o.height(p.s - e)) / (2 * e) + (o.ground(p.s, p.w) - o.ground(p.s - 0.02, p.w) - o.height(p.s) + o.height(p.s - 0.02)) / 0.02;
    const gw = (o.ground(p.s, p.w + e) - o.ground(p.s, p.w - e)) / (2 * e);
    // Una rampa (pendiente fuerte hacia arriba) no lo clava: la sube con el envión.
    p.vs += (-S.g * clamp(gs, -0.6, 0.1) + S.flow) * dt;
    p.vw += -S.g * clamp(gw, -1.2, 1.2) * dt;
    const c = Math.cos(p.yaw);
    const n = Math.sin(p.yaw);
    let along = p.vs * c + p.vw * n;
    let side = -p.vs * n + p.vw * c;
    const lost = side * (1 - Math.exp(-S.edge * gear.edge * dt));
    side -= lost;
    along += Math.abs(lost) * S.carve * Math.abs(n);
    const drag = !free ? S.drag * 1.6 : inp.brake ? S.brakeDrag : (inp.tuck ? S.tuckDrag : S.drag) * gear.drag;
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
  // El camino dobla debajo de él: lo que no hace la huella (`follow`) lo tiene que hacer con los esquís, o se va para afuera.
  const k = o.curve(p.s);
  const ds = (p.vs * dt) / Math.max(0.4, 1 - k * p.w);
  const turn = -k * ds * (1 - S.follow);
  const [vs, vw] = [p.vs, p.vw];
  p.vs = vs * Math.cos(turn) - vw * Math.sin(turn);
  p.vw = vs * Math.sin(turn) + vw * Math.cos(turn);
  p.yaw = clamp(p.yaw + turn, -S.maxYaw, S.maxYaw);
  p.s = Math.max(0.02, p.s + ds);
  p.w += p.vw * dt;
  const W = o.half(p.s);
  const side = p.w < 0 ? -1 : 1;
  const plunge = (s1: number): void => {
    p.off = { t: 0, s0: p.s, w0: p.w, y0: p.y, s1 };
    p.events.push({ type: 'off' });
  };
  if (Math.abs(p.w) > W * 0.8 && o.open(p.s, side) > 0.5 && p.frame % 20 === 0) p.events.push({ type: 'edge' });
  if (Math.abs(p.w) > W * 1.03) {
    const down = o.open(p.s, side) > 0.5 ? o.below(p.s, side) : null;
    if (down !== null) return plunge(down);
    // Contra la montaña o el peralte: raspa.
    p.w = side * W * 1.03;
    p.vw *= -0.3;
    p.vs *= 0.985;
  }
  // La grieta: sin salto, adentro.
  const gap = o.gaps.find((g) => p.s > g.s0 && p.s < g.s1);
  if (gap && (!p.air || p.y < o.height(gap.s0) - 0.014)) return plunge(o.below(p.s, o.open(p.s, 1) > o.open(p.s, -1) ? 1 : -1) ?? gap.s1 + 0.06);
  const gy = o.ground(p.s, p.w);
  for (const r of o.ramps)
    if (!p.air && s0 <= r.s && p.s > r.s && Math.abs(p.w - r.w) < 0.042) {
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
  const knock = (): void => {
    p.tumble = S.tumble;
    p.safeT = S.invul;
  };
  for (const b of o.bars) {
    if (s0 > b || p.s <= b || p.safeT > 0 || (inp.tuck && !p.air)) continue;
    p.vs *= 0.25;
    knock();
    p.events.push({ type: 'bar' });
    return hurt(S.hit);
  }
  for (let i = 0; i < o.rocks.length; i++) {
    const r = o.rocks[i];
    if (r.drop && p.loose[i] === undefined && r.s - p.s < S.dropAt && r.s > p.s) {
      p.loose[i] = p.frame;
      p.events.push({ type: 'loose', i });
    }
    if (r.drop && p.frame - p.loose[i] === S.dropFrames) p.events.push({ type: 'crash', i });
    if (Math.abs(r.s - p.s) > 0.1 || p.safeT > 0 || p.y - gy > r.h * 0.75 || dropK(p, r, i) > 0.12) continue;
    const dS = p.s - r.s;
    const dW = p.w - rockW(r, p.frame);
    const d = Math.hypot(dS, dW);
    const min = r.r + S.body;
    if (d >= min) continue;
    // Rebota para el lado de afuera de la cosa y rueda (sin tirarlo al vacío).
    const ns = d > 1e-5 ? dS / d : -1;
    const nw = d > 1e-5 ? dW / d : 0;
    const vn = p.vs * ns + p.vw * nw;
    p.vs = (p.vs - vn * ns) * 0.35 + ns * 0.04;
    p.vw = clamp((p.vw - vn * nw) * 0.35 + (nw || 1) * 0.08, -0.09, 0.09);
    p.s += ns * (min - d);
    p.w = clamp(p.w + nw * (min - d), -W * 0.95, W * 0.95);
    knock();
    p.events.push({ type: 'hit', i });
    return hurt(S.hit);
  }
  o.gates.forEach((g, i) => {
    if (i <= p.gate || p.s < g.s) return;
    p.gate = i;
    if (Math.abs(p.w - g.w) > S.gateHalf) return;
    p.flame = Math.min(1, p.flame + S.gateFlame);
    p.vs += 0.05;
    p.events.push({ type: 'gate' });
  });
  if (p.s >= o.len - 0.03) {
    p.phase = 'end';
    p.events.push({ type: 'end' });
  }
}
