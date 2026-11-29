/**
 * MODO AVENTURA "¡QUE NO TE COMAN!" — prototipo A1. Motor PURO y determinista a 60 Hz (como la pelea: sirve para repeticiones y
 * ranking por misión más adelante). Tu chizito camina por la mesa (plano x-z; 1 unidad = 1 m) y una mano de nene baja a agarrarlo:
 * primero su SOMBRA en el mantel (aviso), después baja abierta, se cierra y sube. Si te agarra: perdés una vida y te escapás
 * apretando rápido; a la tercera (o si no te escapás a tiempo) te comen.
 */
export interface AdvInput {
  /** Flechas / WASD en el mundo: x (−1 izquierda, +1 derecha), z (−1 hacia el fondo de la mesa, +1 hacia la cámara). */
  x: -1 | 0 | 1;
  z: -1 | 0 | 1;
  /** Salto (flanco). */
  jump?: boolean;
  /** Un toque para escaparse de la mano (flanco). */
  mash?: boolean;
}

export interface Circle { x: number; z: number; r: number }

/** Una misión es DATO. */
export interface Mission {
  id: string;
  title: string;
  goalText: string;
  start: { x: number; z: number };
  goal: Circle;
  /** Bordes caminables de la mesa. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** Recipientes y cosas de la fiesta: no se atraviesan. */
  obstacles: Circle[];
  seed: number;
}

export type HandPhase = 'wait' | 'warn' | 'down' | 'close' | 'up';
export interface Hand {
  phase: HandPhase;
  t: number;
  /** Donde va a bajar (centro de la palma sobre el mantel). */
  x: number;
  z: number;
  /** Altura de la palma sobre el mantel (m) y cuánto se cerró (0 abierta, 1 puño). */
  h: number;
  curl: number;
  /** Agarró al chizito en esta bajada. */
  caught: boolean;
}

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
  /** Cuánto camina (para el bamboleo del dibujo). */
  stride: number;
  lives: number;
  /** Cuadros sin que la mano pueda agarrarlo (después de escaparse). */
  safe: number;
  /** Agarrado: toques que lleva y cuadros que le quedan para escaparse. */
  mash: number;
  mashLeft: number;
  hand: Hand;
  /** Veces que lo agarraron (para las estrellas más adelante). */
  grabs: number;
  seed: number;
  events: AdvEvent[];
}

export type AdvEvent =
  | { type: 'warn' | 'slam' | 'miss' | 'grab' | 'escape' | 'eaten' | 'won' | 'jump' | 'land' }
  | { type: 'bump'; x: number; z: number };

export const ADV = {
  dt: 1 / 60,
  speed: 0.3,
  accel: 2.4,
  radius: 0.016,
  gravity: 9.8,
  jump: 0.7,
  lives: 3,
  /** La mano: espera, aviso con sombra, baja, se cierra, sube (segundos). */
  hand: { wait: [1.1, 2.3], warn: 1.0, down: 0.28, close: 0.16, up: 0.7, top: 0.45, grab: 0.05, lead: 1.35, grabHeight: 0.03 },
  /** Para escaparse: toques en ese tiempo. */
  mashNeed: 10,
  mashTime: 2.6,
  safeAfter: 1.4,
} as const;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** Azar determinista (mulberry32), como la IA de la pelea. */
function rnd(s: AdvState): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const waitFrames = (s: AdvState): number => Math.round((ADV.hand.wait[0] + rnd(s) * (ADV.hand.wait[1] - ADV.hand.wait[0])) * 60);

export function createAdventure(mi: Mission): AdvState {
  const s: AdvState = {
    frame: 0,
    phase: 'play',
    x: mi.start.x,
    z: mi.start.z,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    heading: 0,
    stride: 0,
    lives: ADV.lives,
    safe: 0,
    mash: 0,
    mashLeft: 0,
    hand: { phase: 'wait', t: 0, x: mi.start.x, z: mi.start.z, h: ADV.hand.top, curl: 0, caught: false },
    grabs: 0,
    seed: mi.seed | 0,
    events: [],
  };
  // La primera mano tarda un poco más: primero se aprende a caminar.
  s.hand.t = -waitFrames(s) - 60;
  return s;
}

export function stepAdventure(s: AdvState, mi: Mission, inp: AdvInput): void {
  s.events = [];
  if (s.phase === 'won' || s.phase === 'lost') return;
  s.frame++;
  const dt = ADV.dt;
  if (s.phase === 'play') move(s, mi, inp, dt);
  stepHand(s, mi, inp);
  if (s.phase === 'play' && Math.hypot(s.x - mi.goal.x, s.z - mi.goal.z) < mi.goal.r + ADV.radius) {
    s.phase = 'won';
    s.events.push({ type: 'won' });
  }
}

function move(s: AdvState, mi: Mission, inp: AdvInput, dt: number): void {
  let ix = inp.x as number;
  let iz = inp.z as number;
  const l = Math.hypot(ix, iz);
  if (l > 0) {
    ix /= l;
    iz /= l;
  }
  // Acelera y frena parejo (no se desliza como hielo ni arranca de golpe).
  const k = Math.min(1, ADV.accel * dt * 4);
  s.vx += (ix * ADV.speed - s.vx) * k;
  s.vz += (iz * ADV.speed - s.vz) * k;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  const sp = Math.hypot(s.vx, s.vz);
  if (sp > 0.02) {
    const want = Math.atan2(s.vx, -s.vz);
    let d = want - s.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    s.heading += d * Math.min(1, dt * 12);
  }
  if (s.y <= 0) s.stride += sp * dt;
  // Salto.
  if (inp.jump && s.y <= 0) {
    s.vy = ADV.jump;
    s.events.push({ type: 'jump' });
  }
  if (s.y > 0 || s.vy > 0) {
    s.vy -= ADV.gravity * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      s.y = 0;
      s.vy = 0;
      s.events.push({ type: 'land' });
    }
  }
  // Bordes de la mesa y cosas de la fiesta.
  const b = mi.bounds;
  s.x = clamp(s.x, b.x0 + ADV.radius, b.x1 - ADV.radius);
  s.z = clamp(s.z, b.z0 + ADV.radius, b.z1 - ADV.radius);
  for (const o of mi.obstacles) {
    const dx = s.x - o.x;
    const dz = s.z - o.z;
    const d = Math.hypot(dx, dz);
    const min = o.r + ADV.radius;
    if (d < min && d > 1e-9) {
      s.x = o.x + (dx / d) * min;
      s.z = o.z + (dz / d) * min;
      // Se le saca la velocidad que iba contra el recipiente (resbala por el costado).
      const nx = dx / d;
      const nz = dz / d;
      const vn = s.vx * nx + s.vz * nz;
      if (vn < 0) {
        s.vx -= vn * nx;
        s.vz -= vn * nz;
      }
    }
  }
}

function stepHand(s: AdvState, mi: Mission, inp: AdvInput): void {
  const H = ADV.hand;
  const h = s.hand;
  h.t++;
  const sec = h.t / 60;
  if (s.safe > 0) s.safe--;
  switch (h.phase) {
    case 'wait':
      h.h = H.top;
      h.curl = 0;
      if (h.t >= 0 && s.phase === 'play') {
        // Apunta a donde VA a estar (un poco adelante): quedarse quieto o seguir derecho es peligroso; cambiar de rumbo salva.
        h.x = clamp(s.x + s.vx * H.lead, mi.bounds.x0, mi.bounds.x1);
        h.z = clamp(s.z + s.vz * H.lead, mi.bounds.z0, mi.bounds.z1);
        h.phase = 'warn';
        h.t = 0;
        h.caught = false;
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
        const near = Math.hypot(s.x - h.x, s.z - h.z) < H.grab && s.y < H.grabHeight;
        if (near && s.phase === 'play' && s.safe <= 0) {
          h.caught = true;
          s.grabs++;
          s.lives--;
          s.vx = s.vz = s.vy = 0;
          s.y = 0;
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
        // Se lo lleva: el chizito va adentro del puño.
        s.x = h.x;
        s.z = h.z;
        s.y = h.h;
        if (inp.mash) s.mash++;
        if (--s.mashLeft <= 0 && s.mash < ADV.mashNeed) {
          s.phase = 'lost';
          s.events.push({ type: 'eaten' });
          return;
        }
        if (s.mash >= ADV.mashNeed) {
          // Se escapó: cae a la mesa y por un rato la mano no lo puede agarrar.
          s.phase = 'play';
          s.vy = 0;
          s.safe = Math.round(ADV.safeAfter * 60);
          h.caught = false;
          s.events.push({ type: 'escape' });
        } else h.t = Math.min(h.t, Math.round(H.up * 60 * 0.6)); // la mano espera arriba mientras forcejea
      }
      if (sec >= H.up && s.phase === 'play') {
        h.phase = 'wait';
        // Cada vez espera un poco menos (se impacienta).
        h.t = -Math.max(30, waitFrames(s) - Math.floor(s.frame / 60) * 2);
      }
      break;
  }
}

function next(h: Hand, p: HandPhase): void {
  h.phase = p;
  h.t = 0;
}
