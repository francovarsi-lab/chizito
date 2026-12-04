/**
 * MODO AVENTURA "¡QUE NO TE COMAN!" (A2). Motor PURO y determinista a 60 Hz (como la pelea: sirve para repeticiones y ranking
 * por misión más adelante). Tu chizito anda por la mesa (x-z; 1 unidad = 1 m) con controles de tanque (girar / avanzar):
 * - Las cosas de la fiesta son CILINDROS con altura (`Plat`): se suben de un salto si son bajas, la torta se TREPA por la crema.
 * - Fuera de la mesa no hay piso: te caés y se terminó (la caída y el golpe contra el piso los dibuja `mount.ts`).
 * - Charcos de gaseosa: pegajosos (andás lento).
 * - INTERACTUAR: los vasos parados y las cajitas de jugo se EMPUJAN (caminando contra ellos; si se los tira de la mesa, se
 *   caen) y debajo de un vaso dado vuelta uno se ESCONDE (E): la mano no lo ve.
 * - SALTO con lógica: se agacha antes de despegar (más con piernas lentas), el envión sale de las piernas y en el aire se
 *   conserva la inercia (casi no se puede corregir); al caer, amortigua.
 * - Una MANO de nene baja a agarrarte (sombra de aviso → baja → se cierra → sube); agarrado, te escapás apretando rápido.
 * - CONFITES ruedan por la mesa: te llevan puesto (se saltan o se esquivan).
 * - Cómo se mueve depende de las PIERNAS: sin piernas se arrastra, con una salta en saltitos, con dos camina inclinado adelante.
 * - La misión es una SECUENCIA de pasos (ir a un lugar, agarrar algo): la historia la cuenta `mount.ts`.
 */
export interface AdvInput {
  /** Girar (−1 izquierda, +1 derecha) y avanzar (+1 adelante, −1 atrás). */
  turn: -1 | 0 | 1;
  move: -1 | 0 | 1;
  /** Salto (flanco). Colgado de la torta: se suelta. */
  jump?: boolean;
  /** Interactuar (flanco, E): meterse debajo de un vaso dado vuelta o salir. */
  act?: boolean;
  /** Un toque para escaparse de la mano (flanco). */
  mash?: boolean;
}

/** Cilindro de la mesa: plato, vaso, piso de la torta… `top` = altura de arriba; `climb` = se trepa (la crema de la torta). */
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
  seed: number;
}

export type HandPhase = 'wait' | 'warn' | 'down' | 'close' | 'up';
export interface Hand {
  phase: HandPhase;
  t: number;
  /** Donde va a bajar y la altura del piso ahí (puede ser arriba de la torta). */
  x: number;
  z: number;
  base: number;
  /** Altura de la palma sobre `base` (m) y cuánto se cerró (0 abierta, 1 puño). */
  h: number;
  curl: number;
}

export interface Confite { id: number; x: number; z: number; vx: number; r: number; spin: number; color: number }

/** La mano que barre: avisa con una franja de sombra a lo largo de x en `z`, después pasa de un borde al otro a ras de la mesa. */
export interface AdvState {
  frame: number;
  phase: 'play' | 'grabbed' | 'won' | 'lost';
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
  /** Colgado de una plataforma trepable (índice) o −1. */
  climb: number;
  legs: number;
  lives: number;
  safe: number;
  /** Cuadros sin control (lo llevó puesto un confite). */
  stun: number;
  mash: number;
  mashLeft: number;
  hand: Hand;
  /** Escondido debajo de este vaso (índice de `plats`) o −1. */
  hidden: number;
  /** Agachado antes de saltar (cuadros que faltan) y amortiguando la caída (cuadros). */
  squat: number;
  land: number;
  confites: Confite[];
  nextConfite: number;
  /** Paso de la misión en curso; `carrying` = ya agarró lo del paso 'take'. */
  step: number;
  carrying: boolean;
  checkpoint: { x: number; z: number; y: number };
  grabs: number;
  falls: number;
  seed: number;
  events: AdvEvent[];
}

export type AdvEvent =
  | { type: 'warn' | 'slam' | 'miss' | 'grab' | 'escape' | 'eaten' | 'won' | 'jump' | 'land' | 'hop' | 'fall' | 'climb' | 'top' | 'hide' | 'unhide' }
  | { type: 'pushed' | 'toppled'; i: number }
  | { type: 'bump'; x: number; z: number }
  | { type: 'step'; i: number; id: string };

export const ADV = {
  dt: 1 / 60,
  radius: 0.014,
  gravity: 9.8,
  turnSpeed: 2.8,
  /** Según las piernas: velocidad, salto (m/s) y saltito automático al andar (sólo con una pierna). */
  gait: [
    { speed: 0.11, jump: 0.55, hop: 0 },
    { speed: 0.34, jump: 0.85, hop: 0.42 },
    { speed: 0.38, jump: 0.8, hop: 0 },
  ],
  /** Lo que mide hasta 1 cm se pisa sin saltar (platos, el plato de la torta). */
  stepUp: 0.01,
  climbSpeed: 0.055,
  lives: 3,
  /** Apenas pasa el borde (2 cm abajo de la mesa) ya cuenta como caída: el resto lo hace `mount.ts` en cámara súper lenta. */
  fallY: -0.02,
  hand: { wait: [1.2, 2.6], warn: 1.0, down: 0.28, close: 0.16, up: 0.7, top: 0.45, grab: 0.05, lead: 1.35, reach: 0.03, angry: 0.6 },
  mashNeed: 10,
  mashTime: 2.6,
  safeAfter: 1.4,
  confite: { every: [2.2, 4.2], speed: [0.22, 0.38], r: 0.009, knock: 0.45, stun: 30 },
  sticky: 0.4,
  /** Empujar: qué tan rápido se mueve lo que se empuja (fracción de la marcha). */
  push: 0.45,
  /** Agacharse antes de saltar (cuadros) y control en el aire (casi nada: la inercia manda). */
  squat: [10, 7, 6],
  airControl: 1.2,
  landFrames: 7,
} as const;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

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
    climb: -1,
    legs: Math.max(0, Math.min(2, legs)),
    lives: ADV.lives,
    safe: 0,
    stun: 0,
    mash: 0,
    mashLeft: 0,
    hand: { phase: 'wait', t: 0, x: mi.start.x, z: mi.start.z, base: 0, h: ADV.hand.top, curl: 0 },
    hidden: -1,
    squat: 0,
    land: 0,
    confites: [],
    nextConfite: 0,
    step: 0,
    carrying: false,
    checkpoint: { x: mi.start.x, z: mi.start.z, y: 0 },
    grabs: 0,
    falls: 0,
    seed: mi.seed | 0,
    events: [],
  };
  // Lo empujado vuelve a su lugar (la misión es la misma mesa en cada intento).
  for (const p of mi.plats) {
    if (p.home) Object.assign(p, p.home);
    p.gone = false;
  }
  // La primera mano tarda: primero se aprende a caminar.
  s.hand.t = -Math.round(range(s, ADV.hand.wait) * 60) - 240;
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
  stepHand(s, mi, inp);
}

function move(s: AdvState, mi: Mission, inp: AdvInput): void {
  const dt = ADV.dt;
  const G = ADV.gait[s.legs];
  const free = s.stun <= 0;
  if (s.stun > 0) s.stun--;
  if (s.safe > 0) s.safe--;
  // ── Colgado de la torta: sube mientras empuja hacia ella; salto = se suelta. ──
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
  // ── Escondido debajo de un vaso: la mano no lo ve. E o moverse = sale por donde mira. ──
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
  } else if (inp.act && s.grounded && s.y < 0.001) {
    const i = mi.plats.findIndex((p) => p.shelter && !p.gone && Math.hypot(s.x - p.x, s.z - p.z) < p.r + ADV.radius + 0.03);
    if (i >= 0) {
      s.hidden = i;
      s.x = mi.plats[i].x;
      s.z = mi.plats[i].z;
      s.vx = s.vz = 0;
      s.events.push({ type: 'hide' });
      return;
    }
  }
  if (s.land > 0) s.land--;
  // ── Girar y avanzar (tanque). ──
  if (free) s.heading += inp.turn * ADV.turnSpeed * dt * (inp.move < 0 ? -1 : 1);
  const fx = Math.sin(s.heading);
  const fz = -Math.cos(s.heading);
  const sticky = s.y <= 0.001 && mi.puddles.some((p) => Math.hypot(s.x - p.x, s.z - p.z) < p.r);
  const want = free ? inp.move * G.speed * (inp.move < 0 ? 0.55 : 1) * (sticky ? ADV.sticky : 1) : 0;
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
    // Empujar: lo liviano se corre (más lento que caminar) si no choca con otra cosa; fuera de la mesa, se cae.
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
    return;
  }
  // Último lugar seguro: apoyado y lejos del borde.
  const b = mi.bounds;
  if (s.frame % 30 === 0 && s.y >= 0 && s.vy === 0 && s.stun <= 0 && s.x > b.x0 + 0.06 && s.x < b.x1 - 0.06 && s.z > b.z0 + 0.06 && s.z < b.z1 - 0.06) s.checkpoint = { x: s.x, z: s.z, y: s.y };
}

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
    if (s.phase === 'play' && s.climb < 0 && s.y < c.r * 1.8 && Math.hypot(c.x - s.x, c.z - s.z) < c.r + ADV.radius && s.stun <= 0) {
      const dir = Math.sign(c.vx);
      s.vx = dir * C.knock;
      s.vz = (s.z > c.z ? 1 : -1) * C.knock * 0.4;
      s.vy = 0.45;
      s.stun = C.stun;
      s.events.push({ type: 'bump', x: c.x, z: c.z });
    }
  }
}

function stepHand(s: AdvState, mi: Mission, inp: AdvInput): void {
  const H = ADV.hand;
  const h = s.hand;
  h.t++;
  const sec = h.t / 60;
  switch (h.phase) {
    case 'wait':
      h.h = H.top;
      h.curl = 0;
      if (h.t >= 0 && s.phase === 'play' && s.climb < 0 && s.hidden < 0) {
        // Apunta adonde VA a estar: ir derecho es peligroso; cambiar de rumbo salva.
        h.x = clamp(s.x + s.vx * H.lead, mi.bounds.x0, mi.bounds.x1);
        h.z = clamp(s.z + s.vz * H.lead, mi.bounds.z0, mi.bounds.z1);
        h.base = Math.max(0, groundAt(mi, h.x, h.z, s.y + 0.001));
        next(h, 'warn');
        s.events.push({ type: 'warn' });
      }
      break;
    case 'warn':
      if (sec >= H.warn) next(h, 'down');
      break;
    case 'down':
      h.h = H.top * (1 - Math.min(1, sec / H.down) ** 2);
      if (sec >= H.down) {
        h.h = 0;
        next(h, 'close');
        s.events.push({ type: 'slam' });
      }
      break;
    case 'close':
      h.curl = Math.min(1, sec / H.close);
      if (sec >= H.close) {
        const near = Math.hypot(s.x - h.x, s.z - h.z) < H.grab && Math.abs(s.y - h.base) < H.reach;
        if (near && s.phase === 'play' && s.safe <= 0 && s.climb < 0 && s.hidden < 0) {
          s.grabs++;
          s.lives--;
          s.vx = s.vz = s.vy = 0;
          if (s.lives <= 0) {
            s.phase = 'lost';
            s.events.push({ type: 'eaten' });
            return;
          }
          s.phase = 'grabbed';
          s.mash = 0;
          s.mashLeft = Math.round(ADV.mashTime * 60);
          s.events.push({ type: 'grab' });
        } else s.events.push({ type: 'miss' });
        next(h, 'up');
      }
      break;
    case 'up':
      h.h = H.top * Math.min(1, sec / H.up) ** 1.5;
      if (s.phase === 'grabbed') {
        s.x = h.x;
        s.z = h.z;
        s.y = h.base + h.h;
        if (inp.mash) s.mash++;
        if (--s.mashLeft <= 0 && s.mash < ADV.mashNeed) {
          s.phase = 'lost';
          s.events.push({ type: 'eaten' });
          return;
        }
        if (s.mash >= ADV.mashNeed) {
          s.phase = 'play';
          s.vy = 0;
          s.safe = Math.round(ADV.safeAfter * 60);
          s.events.push({ type: 'escape' });
        } else h.t = Math.min(h.t, Math.round(H.up * 60 * 0.6));
      }
      if (sec >= H.up && s.phase === 'play') {
        h.phase = 'wait';
        // Cada vez espera un poco menos; con la vela robada, los nenes se enojan.
        h.t = -Math.max(30, Math.round(range(s, H.wait) * 60 * (s.carrying ? H.angry : 1)) - Math.floor(s.frame / 60) * 2);
      }
      break;
  }
}

function next(h: Hand, p: HandPhase): void {
  h.phase = p;
  h.t = 0;
}
