/**
 * MODO AVENTURA "¡QUE NO TE COMAN!". Motor PURO y determinista a 60 Hz (como la pelea: sirve para repeticiones y ranking por
 * misión más adelante). Tu chizito anda por la mesa (x-z; 1 unidad = 1 m) con controles de tanque (girar / avanzar):
 * - Las cosas de la fiesta son CILINDROS con altura (`Plat`): se suben de un salto si son bajas, lo trepable se trepa.
 * - Fuera de la mesa no hay piso: te caés y se terminó (la caída y el golpe contra el piso los dibuja `mount.ts`).
 * - SIGILO: el NENE gordo (el hijo de los jipis, parado al lado de la mesa) COME mirando su plato y cada tanto LEVANTA LA
 *   CABEZA y BARRE la mesa con la mirada. Si te ve fuera de un escondite se llena su medidor (más rápido si corrés, si estás
 *   cerca o en el centro de su mirada; quieto, menos); a medio llenar SOSPECHA y se queda mirando ahí; lleno, TE VIO: cara de
 *   asco, te agarra y te TIRA AL PISO. Lo que tapa la vista son las cosas de la mesa (línea de visión contra los cilindros).
 * - CUBRIRSE (E cerca de algo alto): te ponés de espaldas a eso, del lado contrario al nene, agachado. Debajo de un vaso dado
 *   vuelta te escondés entero.
 * - Caminar (↑) es sigiloso; CORRER (Shift) es rápido pero se ve mucho más.
 * - Tirar algo de la mesa (empujando un vaso o una cajita) hace ruido: el nene mira para allá un rato.
 * - Charcos de gaseosa pegajosos; confites que ruedan y te llevan puesto.
 * - La misión es una SECUENCIA de pasos (ir a un lugar, agarrar algo): la historia la cuenta `mount.ts`.
 */
export interface AdvInput {
  /** Girar (−1 izquierda, +1 derecha) y avanzar (+1 adelante, −1 atrás). Cubierto, girar cambia el lado por donde espía. */
  turn: -1 | 0 | 1;
  move: -1 | 0 | 1;
  /** Correr (Shift, mantenido). */
  run?: boolean;
  /** Salto (flanco). Colgado: se suelta. */
  jump?: boolean;
  /** Interactuar (flanco, E): cubrirse detrás de algo, meterse debajo de un vaso dado vuelta, o salir. */
  act?: boolean;
}

/** Cilindro de la mesa: plato, vaso, piso de la torta… `top` = altura de arriba; `climb` = se trepa. */
export interface Plat {
  x: number;
  z: number;
  r: number;
  top: number;
  climb?: boolean;
  /** Se empuja caminando contra eso (vasos parados, cajitas). `home` = donde arranca; `gone` = se cayó de la mesa. */
  push?: boolean;
  home?: { x: number; z: number };
  gone?: boolean;
  /** Vaso dado vuelta: se puede esconder debajo (E). */
  shelter?: boolean;
  /** Id del objeto de la escena (para moverlo en el dibujo). */
  obj?: number;
}

export type Step =
  | { kind: 'goto'; id: string; x: number; z: number; r: number }
  | { kind: 'take'; id: string; x: number; z: number; r: number; y: number };

/** El nene: dónde está parado (al lado de la mesa), la altura de sus ojos y su plato. */
export interface KidSpot {
  x: number;
  z: number;
  eye: number;
  plate: { x: number; z: number };
}

/** Una misión es DATO. */
export interface Mission {
  id: string;
  start: { x: number; z: number; heading: number };
  /** Bordes de la mesa: afuera no hay piso. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  plats: Plat[];
  /** Carriles por donde ruedan los confites (a lo largo de x). */
  lanes: { z: number; x0: number; x1: number }[];
  /** Charcos de gaseosa (pegajosos). */
  puddles: { x: number; z: number; r: number }[];
  steps: Step[];
  kid?: KidSpot;
  seed: number;
}

/**
 * Lo que hace el nene: COME mirando el plato → LEVANTA la cabeza (aviso) → BARRE la mesa → vuelve a comer. SOSPECHA (se
 * queda mirando donde te vio a medias), MIRA un ruido, y si te vio: cara de ASCO → te AGARRA → te TIRA.
 */
export type KidPhase = 'eat' | 'up' | 'scan' | 'sus' | 'look' | 'saw' | 'grab' | 'toss';
export interface Kid {
  phase: KidPhase;
  t: number;
  dur: number;
  /** Hacia dónde mira (ángulo en el plano de la mesa desde donde está parado: atan2(dz, dx)). */
  yaw: number;
  /** Barrido: de qué ángulo a cuál. */
  a0: number;
  a1: number;
  /** Medidor de "te vio" (0…1) y si te ve en este cuadro (0 no; si no, cuánto). */
  meter: number;
  seen: number;
  /** Último lugar donde te vio, y el ruido que lo distrae. */
  last: { x: number; z: number };
  noise: { x: number; z: number };
  /** Cuadros desde la última vez que te vio. */
  since: number;
}

export interface Confite { id: number; x: number; z: number; vx: number; r: number; spin: number; color: number }

export interface AdvState {
  frame: number;
  /** 'caught' = el nene te vio y te está agarrando (sin control). */
  phase: 'play' | 'caught' | 'won' | 'lost';
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  /** Hacia dónde mira (rad, 0 = hacia −z, el fondo de la mesa). */
  heading: number;
  stride: number;
  grounded: boolean;
  /** Corriendo (Shift con algo de velocidad). */
  running: boolean;
  /** Colgado de una plataforma trepable (índice) o −1. */
  climb: number;
  legs: number;
  /** Cuadros sin control (lo llevó puesto un confite). */
  stun: number;
  /** Escondido debajo de este vaso (índice de `plats`) o −1. */
  hidden: number;
  /** Cubierto detrás de esta cosa (índice) o −1; `peek` = lado por donde espía (±1). */
  cover: number;
  peek: -1 | 1;
  prevTurn: number;
  /** Agachado antes de saltar (cuadros que faltan) y amortiguando la caída (cuadros). */
  squat: number;
  land: number;
  confites: Confite[];
  nextConfite: number;
  /** Paso de la misión en curso; `carrying` = ya agarró lo del paso 'take'. */
  step: number;
  carrying: boolean;
  kid: Kid;
  falls: number;
  seed: number;
  events: AdvEvent[];
}

export type AdvEvent =
  | { type: 'won' | 'jump' | 'land' | 'hop' | 'fall' | 'climb' | 'top' | 'hide' | 'unhide' | 'cover' | 'uncover' | 'kidUp' | 'kidSus' | 'saw' | 'grabbed' | 'thrown' }
  | { type: 'pushed' | 'toppled'; i: number }
  | { type: 'look'; x: number; z: number }
  | { type: 'bump'; x: number; z: number }
  | { type: 'step'; i: number; id: string };

export const ADV = {
  dt: 1 / 60,
  radius: 0.014,
  /** Alto del chizito parado y agachado (para la línea de visión del nene). */
  tall: 0.05,
  crouch: 0.03,
  gravity: 9.8,
  turnSpeed: 2.8,
  /** Según las piernas: caminar, correr (Shift), salto (m/s) y saltito automático al andar (sólo con una pierna). */
  gait: [
    { speed: 0.09, run: 0.13, jump: 0.6, hop: 0 },
    { speed: 0.2, run: 0.32, jump: 0.9, hop: 0.42 },
    { speed: 0.17, run: 0.36, jump: 0.95, hop: 0 },
  ],
  /** Lo que mide hasta 1 cm se pisa sin saltar (platos, el plato de la torta). */
  stepUp: 0.01,
  climbSpeed: 0.055,
  /** Apenas pasa el borde (2 cm abajo de la mesa) ya cuenta como caída: el resto lo hace `mount.ts` en cámara súper lenta. */
  fallY: -0.02,
  confite: { every: [2.2, 4.2], speed: [0.22, 0.38], r: 0.009, knock: 0.45, stun: 30 },
  sticky: 0.4,
  /** Empujar: qué tan rápido se mueve lo que se empuja (fracción de la marcha). */
  push: 0.45,
  /** Agacharse antes de saltar (cuadros) y control en el aire (casi nada: la inercia manda). */
  squat: [10, 7, 7],
  airControl: 1.2,
  landFrames: 8,
  /** Cubrirse: hasta qué distancia del borde de algo y qué tan alto tiene que ser. */
  cover: { reach: 0.05, minTop: 0.03, maxR: 0.3 },
  /**
   * El nene (cuadros a 60 Hz). Comer: no ve casi nada (mira el plato). Barrer: de lado a lado de la mesa. `fov` = medio ángulo
   * de su mirada (rad) y `range` (m). `fill` = cuánto se llena el medidor por segundo (× centro de la mirada × cercanía ×
   * movimiento); quieto se ve poco, corriendo muchísimo. A partir de `sus` sospecha.
   */
  kid: {
    eat: [150, 330],
    up: 30,
    scan: [140, 220],
    sus: 90,
    look: 150,
    saw: 54,
    grab: 44,
    toss: 34,
    fov: 0.42,
    eatFov: 0.32,
    eatRange: 0.75,
    range: 4.8,
    fill: 1.5,
    decay: 0.25,
    sus_at: 0.3,
    turn: 2.6,
    motion: { still: 0.35, walk: 0.85, run: 1.7 },
    crouchMul: 0.55,
  },
} as const;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Azar determinista (mulberry32), como la IA de la pelea. */
function rnd(s: AdvState): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const range = (s: AdvState, [a, b]: readonly number[]): number => a + rnd(s) * (b - a);

const onTable = (mi: Mission, x: number, z: number): boolean => x >= mi.bounds.x0 && x <= mi.bounds.x1 && z >= mi.bounds.z0 && z <= mi.bounds.z1;

/** Altura del piso bajo (x, z) para algo que está a la altura `y`: lo más alto que no le queda por encima. Sin mesa: −∞. */
export function groundAt(mi: Mission, x: number, z: number, y: number): number {
  let g = onTable(mi, x, z) ? 0 : -Infinity;
  for (const p of mi.plats) if (!p.gone && p.top <= y + ADV.stepUp && p.top > g && Math.hypot(x - p.x, z - p.z) < p.r + ADV.radius * 0.6) g = p.top;
  return g;
}

/**
 * ¿Hay línea de visión del ojo `e` al punto `p`? Cada cilindro de la mesa que la cruza la tapa si el rayo pasa por debajo de
 * su borde de arriba (el rayo baja del ojo al punto: lo más bajo dentro del cilindro es donde sale, del lado del punto).
 */
export function lineOfSight(mi: Mission, e: { x: number; y: number; z: number }, p: { x: number; y: number; z: number }, standOn = -1): boolean {
  const dx = p.x - e.x;
  const dz = p.z - e.z;
  const a = dx * dx + dz * dz;
  if (a < 1e-9) return true;
  for (let i = 0; i < mi.plats.length; i++) {
    const q = mi.plats[i];
    if (q.gone || i === standOn || q.top <= p.y - 0.06) continue;
    const fx = e.x - q.x;
    const fz = e.z - q.z;
    const b = 2 * (fx * dx + fz * dz);
    const c = fx * fx + fz * fz - q.r * q.r;
    const disc = b * b - 4 * a * c;
    if (disc <= 0) continue;
    const sq = Math.sqrt(disc);
    const t0 = (-b - sq) / (2 * a);
    const t1 = Math.min((-b + sq) / (2 * a), 0.999);
    if (t1 <= 0 || t0 >= 0.999) continue;
    if (e.y + t1 * (p.y - e.y) < q.top) return false;
  }
  return true;
}

/** Cuánto te ve el nene en este cuadro (0 = nada): dentro de su mirada, a su alcance y sin nada que tape. */
export function kidSees(mi: Mission, s: AdvState): number {
  const K = mi.kid;
  if (!K || s.hidden >= 0 || s.phase !== 'play') return 0;
  const k = s.kid;
  const C = ADV.kid;
  const eating = k.phase === 'eat' || k.phase === 'up';
  if (k.phase === 'up') return 0;
  const fov = eating ? C.eatFov : C.fov;
  const dx = s.x - K.x;
  const dz = s.z - K.z;
  let d = Math.hypot(dx, dz);
  if (eating) {
    // Comiendo mira su plato: ve lo que está cerca del plato.
    const pd = Math.hypot(s.x - K.plate.x, s.z - K.plate.z);
    if (pd > C.eatRange) return 0;
    d = pd + 0.3;
  } else if (d > C.range) return 0;
  const ang = Math.abs(wrap(Math.atan2(dz, dx) - k.yaw));
  if (!eating && ang > fov) return 0;
  const crouched = s.cover >= 0;
  const top = s.y + (crouched ? ADV.crouch : ADV.tall);
  const standOn = mi.plats.findIndex((q) => !q.gone && Math.abs(q.top - s.y) < 1e-4 && Math.hypot(s.x - q.x, s.z - q.z) < q.r + ADV.radius);
  if (!lineOfSight(mi, { x: K.x, y: K.eye, z: K.z }, { x: s.x, y: top, z: s.z }, standOn)) return 0;
  const center = eating ? 1 : 1 - (ang / fov) ** 2 * 0.7;
  const near = clamp(1.7 / (d + 0.5), 0.3, 1.5);
  return center * near * (crouched ? C.crouchMul : 1);
}

export function createAdventure(mi: Mission, legs = 2): AdvState {
  const s: AdvState = {
    frame: 0,
    phase: 'play',
    x: mi.start.x,
    z: mi.start.z,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    heading: mi.start.heading,
    stride: 0,
    grounded: true,
    running: false,
    climb: -1,
    legs: Math.max(0, Math.min(2, legs)),
    stun: 0,
    hidden: -1,
    cover: -1,
    peek: 1,
    prevTurn: 0,
    squat: 0,
    land: 0,
    confites: [],
    nextConfite: 0,
    step: 0,
    carrying: false,
    kid: { phase: 'eat', t: 0, dur: 0, yaw: Math.PI, a0: 0, a1: 0, meter: 0, seen: 0, last: { x: 0, z: 0 }, noise: { x: 0, z: 0 }, since: 999 },
    falls: 0,
    seed: mi.seed | 0,
    events: [],
  };
  // Lo empujado vuelve a su lugar (la misión es la misma mesa en cada intento).
  for (const p of mi.plats) {
    if (p.home) Object.assign(p, p.home);
    p.gone = false;
  }
  // Primero come un buen rato: se aprende a caminar.
  s.kid.dur = 300 + Math.round(range(s, ADV.kid.eat));
  if (mi.kid) s.kid.yaw = Math.atan2(mi.kid.plate.z - mi.kid.z, mi.kid.plate.x - mi.kid.x);
  s.nextConfite = 120 + Math.round(range(s, ADV.confite.every) * 60);
  return s;
}

export function stepAdventure(s: AdvState, mi: Mission, inp: AdvInput): void {
  s.events = [];
  if (s.phase === 'won' || s.phase === 'lost') return;
  s.frame++;
  if (s.phase === 'play') {
    move(s, mi, inp);
    if (s.phase === 'play') mission(s, mi);
  }
  stepConfites(s, mi);
  stepKid(s, mi);
}

function move(s: AdvState, mi: Mission, inp: AdvInput): void {
  const dt = ADV.dt;
  const G = ADV.gait[s.legs];
  const free = s.stun <= 0;
  if (s.stun > 0) s.stun--;
  const turnEdge = inp.turn !== 0 && inp.turn !== s.prevTurn;
  s.prevTurn = inp.turn;
  // ── Colgado: sube mientras empuja hacia arriba; salto = se suelta. ──
  if (s.climb >= 0) {
    const p = mi.plats[s.climb];
    if (inp.jump) {
      s.climb = -1;
      s.vy = 0;
      s.heading += Math.PI;
      s.vx = Math.sin(s.heading) * 0.1;
      s.vz = -Math.cos(s.heading) * 0.1;
    } else {
      if (inp.move > 0) s.y += ADV.climbSpeed * dt;
      if (inp.move < 0) s.y -= ADV.climbSpeed * dt;
      s.stride += Math.abs(inp.move) * ADV.climbSpeed * dt * 3;
      if (s.y >= p.top) {
        // Arriba: se para sobre el borde, un poco adentro.
        const d = Math.hypot(s.x - p.x, s.z - p.z) || 1;
        const k = Math.max(0, p.r - 0.016) / d;
        s.x = p.x + (s.x - p.x) * k;
        s.z = p.z + (s.z - p.z) * k;
        s.y = p.top;
        s.climb = -1;
        s.events.push({ type: 'top' });
      } else if (s.y <= groundAt(mi, s.x, s.z, s.y)) s.climb = -1;
      return;
    }
  }
  // ── Escondido debajo de un vaso: no se ve. E o moverse = sale por donde mira. ──
  if (s.hidden >= 0) {
    const p = mi.plats[s.hidden];
    if (inp.act || inp.move) {
      s.hidden = -1;
      const d = p.r + ADV.radius + 0.004;
      s.x = p.x + Math.sin(s.heading) * d;
      s.z = p.z - Math.cos(s.heading) * d;
      s.events.push({ type: 'unhide' });
    } else {
      s.heading += inp.turn * ADV.turnSpeed * dt;
      return;
    }
  }
  // ── Cubierto: de espaldas a la cosa, agachado. Girar = espiar por el otro lado; E, avanzar o saltar = sale. ──
  if (s.cover >= 0) {
    if (inp.act || inp.move > 0 || inp.jump || mi.plats[s.cover].gone) {
      s.cover = -1;
      s.events.push({ type: 'uncover' });
      if (inp.act) return;
    } else {
      if (turnEdge) s.peek = inp.turn as -1 | 1;
      s.vx = s.vz = 0;
      return;
    }
  } else if (inp.act && s.grounded && s.hidden < 0) {
    const i = mi.plats.findIndex((p) => p.shelter && !p.gone && s.y < 0.001 && Math.hypot(s.x - p.x, s.z - p.z) < p.r + ADV.radius + 0.03);
    if (i >= 0) {
      s.hidden = i;
      s.x = mi.plats[i].x;
      s.z = mi.plats[i].z;
      s.vx = s.vz = 0;
      s.events.push({ type: 'hide' });
      return;
    }
    if (takeCover(s, mi)) return;
  }
  if (s.land > 0) s.land--;
  // ── Girar y avanzar (tanque). ──
  if (free) s.heading += inp.turn * ADV.turnSpeed * dt * (inp.move < 0 ? -1 : 1);
  const fx = Math.sin(s.heading);
  const fz = -Math.cos(s.heading);
  const sticky = s.y <= 0.001 && mi.puddles.some((p) => Math.hypot(s.x - p.x, s.z - p.z) < p.r);
  s.running = !!inp.run && inp.move > 0 && free;
  const want = free ? inp.move * (s.running ? G.run : G.speed) * (inp.move < 0 ? 0.55 : 1) * (sticky ? ADV.sticky : 1) : 0;
  const ground = groundAt(mi, s.x, s.z, s.y);
  s.grounded = s.y <= ground + 1e-6 && s.vy <= 0;
  // Con UNA pierna sólo avanza en el aire (saltitos); en el piso frena enseguida y, si quiere andar, salta otra vez.
  const canPush = G.hop > 0 ? !s.grounded : true;
  // En el piso manda lo que pide; en el aire, la inercia (sólo un poquito de control).
  const k = Math.min(1, dt * (s.grounded ? (s.squat > 0 ? 18 : 10) : ADV.airControl));
  if (canPush || want === 0) {
    const w2 = s.squat > 0 ? want * 0.2 : want;
    s.vx += (fx * w2 - s.vx) * k;
    s.vz += (fz * w2 - s.vz) * k;
  }
  if (G.hop > 0 && s.grounded) {
    s.vx *= 0.6;
    s.vz *= 0.6;
    if (want !== 0) {
      s.vy = G.hop;
      s.vx = fx * want;
      s.vz = fz * want;
      s.events.push({ type: 'hop' });
    }
  }
  // Salto: primero se agacha (las piernas cargan), después despega con la velocidad que llevaba + un envión adelante.
  if (free && inp.jump && s.grounded && s.squat <= 0) s.squat = ADV.squat[s.legs];
  if (s.squat > 0 && --s.squat === 0 && s.grounded) {
    s.vy = G.jump;
    const lead = inp.move > 0 ? G.speed * 0.35 : 0;
    s.vx += fx * lead;
    s.vz += fz * lead;
    s.events.push({ type: 'jump' });
  }
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  if (s.grounded) s.stride += Math.hypot(s.vx, s.vz) * dt;
  // ── Cosas de la mesa: lo que queda más alto que los pies frena; lo trepable, si se empuja contra eso, se trepa. ──
  for (let i = 0; i < mi.plats.length; i++) {
    const p = mi.plats[i];
    if (p.gone || s.y >= p.top - ADV.stepUp) continue;
    const dx = s.x - p.x;
    const dz = s.z - p.z;
    const d = Math.hypot(dx, dz);
    const min = p.r + ADV.radius;
    if (d >= min || d < 1e-9) continue;
    const nx = dx / d;
    const nz = dz / d;
    s.x = p.x + nx * min;
    s.z = p.z + nz * min;
    const vn = s.vx * nx + s.vz * nz;
    // Empujar: lo liviano se corre (más lento que caminar) si no choca con otra cosa; fuera de la mesa, se cae (y hace ruido).
    if (p.push && free && vn < -0.02 && s.grounded) {
      const step = Math.min(-vn, G.speed * ADV.push) * dt;
      const px = p.x - nx * step;
      const pz = p.z - nz * step;
      const blocked = mi.plats.some((q) => q !== p && !q.gone && q.top > 0.004 && Math.hypot(px - q.x, pz - q.z) < p.r + q.r * 0.9);
      if (!blocked) {
        p.x = px;
        p.z = pz;
        if (s.frame % 20 === 0) s.events.push({ type: 'pushed', i });
        const b = mi.bounds;
        if (p.x < b.x0 || p.x > b.x1 || p.z < b.z0 || p.z > b.z1) {
          p.gone = true;
          s.events.push({ type: 'toppled', i });
          noise(s, clamp(p.x, b.x0, b.x1), clamp(p.z, b.z0, b.z1));
        }
      }
    }
    if (vn < 0) {
      s.vx -= vn * nx * (p.push ? 0.6 : 1);
      s.vz -= vn * nz * (p.push ? 0.6 : 1);
    }
    if (p.climb && free && inp.move > 0 && fx * -nx + fz * -nz > 0.6) {
      s.climb = i;
      s.vx = s.vz = s.vy = 0;
      s.events.push({ type: 'climb' });
      return;
    }
  }
  // ── Gravedad, aterrizaje, caída fuera de la mesa. ──
  const g2 = groundAt(mi, s.x, s.z, s.y);
  if (s.y > g2 || s.vy > 0) {
    s.vy -= ADV.gravity * dt;
    s.y += s.vy * dt;
    if (s.y <= g2) {
      s.y = g2;
      s.vy = 0;
      s.land = ADV.landFrames;
      // Al caer, la fricción frena (no sigue patinando con la velocidad del salto).
      s.vx *= 0.5;
      s.vz *= 0.5;
      s.events.push({ type: 'land' });
    }
  } else s.y = g2;
  if (s.y < ADV.fallY) {
    s.falls++;
    s.phase = 'lost';
    s.events.push({ type: 'fall' });
  }
}

/**
 * Cubrirse detrás de lo más cercano que sea alto (no lo trepable ni lo enorme): de espaldas a eso, del lado contrario al nene
 * (si no hay nene, del lado donde ya está). Agachado: el nene no lo ve mientras la cosa quede en el medio.
 */
function takeCover(s: AdvState, mi: Mission): boolean {
  const C = ADV.cover;
  let best = -1;
  let bd = Infinity;
  mi.plats.forEach((p, i) => {
    if (p.gone || p.climb || p.shelter || p.top - s.y < C.minTop || p.r > C.maxR) return;
    const d = Math.hypot(s.x - p.x, s.z - p.z) - p.r - ADV.radius;
    if (d < C.reach && d < bd) {
      bd = d;
      best = i;
    }
  });
  if (best < 0) return false;
  const p = mi.plats[best];
  const K = mi.kid;
  let ux = s.x - p.x;
  let uz = s.z - p.z;
  if (K) {
    ux = p.x - K.x;
    uz = p.z - K.z;
  }
  const L = Math.hypot(ux, uz) || 1;
  ux /= L;
  uz /= L;
  const d = p.r + ADV.radius + 0.001;
  const nx = p.x + ux * d;
  const nz = p.z + uz * d;
  // Si del otro lado no hay mesa o hay otra cosa, no se puede.
  if (!onTable(mi, nx, nz) || mi.plats.some((q, i) => i !== best && !q.gone && q.top > s.y + ADV.stepUp && Math.hypot(nx - q.x, nz - q.z) < q.r + ADV.radius * 0.8)) return false;
  s.x = nx;
  s.z = nz;
  s.vx = s.vz = 0;
  // De espaldas a la cosa: mira hacia afuera (hacia donde se aleja del nene).
  s.heading = Math.atan2(ux, -uz);
  s.cover = best;
  s.events.push({ type: 'cover' });
  return true;
}

/** Algo se cayó de la mesa: el nene mira para allá (si no te está agarrando). */
function noise(s: AdvState, x: number, z: number): void {
  const k = s.kid;
  if (k.phase === 'saw' || k.phase === 'grab' || k.phase === 'toss') return;
  k.noise = { x, z };
  setKid(s, 'look', ADV.kid.look);
  s.events.push({ type: 'look', x, z });
}

function setKid(s: AdvState, p: KidPhase, dur: number): void {
  s.kid.phase = p;
  s.kid.t = 0;
  s.kid.dur = dur;
}

function stepKid(s: AdvState, mi: Mission): void {
  const K = mi.kid;
  if (!K) return;
  const k = s.kid;
  const C = ADV.kid;
  const dt = ADV.dt;
  k.t++;
  const toward = (x: number, z: number, rate: number): void => {
    const want = Math.atan2(z - K.z, x - K.x);
    k.yaw += clamp(wrap(want - k.yaw), -rate * dt, rate * dt);
  };
  switch (k.phase) {
    case 'eat':
      toward(K.plate.x, K.plate.z, C.turn);
      if (k.t >= k.dur) {
        setKid(s, 'up', C.up);
        s.events.push({ type: 'kidUp' });
      }
      break;
    case 'up':
      if (k.t >= k.dur) {
        // Barre la mesa de un lado al otro (empieza por el lado donde quedó mirando, o al revés).
        const mid = Math.atan2((mi.bounds.z0 + mi.bounds.z1) / 2 - K.z, (mi.bounds.x0 + mi.bounds.x1) / 2 - K.x);
        const span = 1.35;
        const dir = rnd(s) < 0.5 ? 1 : -1;
        k.a0 = mid - dir * span;
        k.a1 = mid + dir * span;
        setKid(s, 'scan', Math.round(range(s, C.scan)));
      }
      break;
    case 'scan': {
      // Va del principio al final con una pausa en el medio (mira, se queda, sigue).
      const u = k.t / k.dur;
      const e = u < 0.45 ? 0.5 * smooth(u / 0.45) : u < 0.6 ? 0.5 : 0.5 + 0.5 * smooth((u - 0.6) / 0.4);
      const want = k.a0 + (k.a1 - k.a0) * e;
      k.yaw += clamp(wrap(want - k.yaw), -C.turn * 1.6 * dt, C.turn * 1.6 * dt);
      if (k.t >= k.dur) setKid(s, 'eat', Math.round(range(s, C.eat)));
      break;
    }
    case 'sus':
      toward(k.last.x, k.last.z, C.turn);
      if (k.since > C.sus) setKid(s, 'eat', Math.round(range(s, C.eat) * 0.6));
      break;
    case 'look':
      toward(k.noise.x, k.noise.z, C.turn * 1.4);
      if (k.t >= k.dur) setKid(s, 'eat', Math.round(range(s, C.eat) * 0.7));
      break;
    case 'saw':
      toward(s.x, s.z, C.turn);
      if (k.t >= k.dur) {
        setKid(s, 'grab', C.grab);
      }
      break;
    case 'grab':
      toward(s.x, s.z, C.turn);
      if (k.t >= k.dur) {
        setKid(s, 'toss', C.toss);
        s.events.push({ type: 'grabbed' });
      }
      break;
    case 'toss':
      if (k.t >= k.dur && s.phase === 'caught') {
        s.phase = 'lost';
        s.falls++;
        s.events.push({ type: 'thrown' });
      }
      break;
  }
  // ── ¿Te ve? El medidor se llena según cuánto te ve y cómo te movés; si no, baja. ──
  const seen = kidSees(mi, s);
  k.seen = seen;
  if (seen > 0) {
    const sp = Math.hypot(s.vx, s.vz);
    const motion = s.running ? C.motion.run : sp > 0.03 || !s.grounded ? C.motion.walk : C.motion.still;
    k.meter = Math.min(1, k.meter + C.fill * seen * motion * dt);
    k.last = { x: s.x, z: s.z };
    k.since = 0;
    if (k.meter >= 1) {
      s.phase = 'caught';
      s.vx = s.vz = s.vy = 0;
      s.cover = -1;
      setKid(s, 'saw', C.saw);
      s.events.push({ type: 'saw' });
    } else if (k.meter >= C.sus_at && (k.phase === 'eat' || k.phase === 'scan' || k.phase === 'look')) {
      setKid(s, 'sus', 0);
      s.events.push({ type: 'kidSus' });
    }
  } else {
    k.since++;
    if (s.phase === 'play') k.meter = Math.max(0, k.meter - C.decay * dt);
  }
}

const smooth = (u: number): number => {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
};

function mission(s: AdvState, mi: Mission): void {
  const st = mi.steps[s.step];
  if (!st) return;
  const near = Math.hypot(s.x - st.x, s.z - st.z) < st.r + ADV.radius;
  const done = st.kind === 'goto' ? near : near && Math.abs(s.y - st.y) < 0.02;
  if (!done) return;
  if (st.kind === 'take') s.carrying = true;
  s.events.push({ type: 'step', i: s.step, id: st.id });
  s.step++;
  if (s.step >= mi.steps.length) {
    s.phase = 'won';
    s.events.push({ type: 'won' });
  }
}

function stepConfites(s: AdvState, mi: Mission): void {
  const C = ADV.confite;
  if (mi.lanes.length && --s.nextConfite <= 0) {
    const lane = mi.lanes[Math.floor(rnd(s) * mi.lanes.length)];
    const dir = rnd(s) < 0.5 ? 1 : -1;
    const v = range(s, C.speed) * dir;
    s.confites.push({ id: s.frame, x: dir > 0 ? lane.x0 : lane.x1, z: lane.z, vx: v, r: C.r, spin: 0, color: Math.floor(rnd(s) * 6) });
    s.nextConfite = Math.round(range(s, C.every) * 60 * (s.carrying ? 0.7 : 1));
  }
  for (let i = s.confites.length - 1; i >= 0; i--) {
    const c = s.confites[i];
    c.x += c.vx * ADV.dt;
    c.spin += (c.vx * ADV.dt) / c.r;
    // Choca con lo que está en la mesa y vuelve.
    for (const p of mi.plats) if (!p.gone && p.top > c.r && Math.hypot(c.x - p.x, c.z - p.z) < p.r + c.r) c.vx = -c.vx;
    if (c.x < mi.bounds.x0 - 0.05 || c.x > mi.bounds.x1 + 0.05) {
      s.confites.splice(i, 1);
      continue;
    }
    if (s.phase === 'play' && s.climb < 0 && s.cover < 0 && s.hidden < 0 && s.y < c.r * 1.8 && Math.hypot(c.x - s.x, c.z - s.z) < c.r + ADV.radius && s.stun <= 0) {
      const dir = Math.sign(c.vx);
      s.vx = dir * C.knock;
      s.vz = (s.z > c.z ? 1 : -1) * C.knock * 0.4;
      s.vy = 0.45;
      s.stun = C.stun;
      s.events.push({ type: 'bump', x: c.x, z: c.z });
    }
  }
}
