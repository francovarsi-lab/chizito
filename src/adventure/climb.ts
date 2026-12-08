/**
 * LA ESCALADA de la torta de avena proteica y la BAJADA ESQUIANDO (motor puro, determinista, 60 Hz; sin three.js).
 *
 * ESCALADA: el chizito (con brazos) va pegado a la pared de la torta: ← → lo mueven alrededor, ↑ ↓ sube y baja. Colgado gasta
 * AGARRE (más moviéndose, mucho más sobre las gotas de yogur, que resbalan, y debajo del alero); parado en el BORDE de cada piso
 * (la tapa de yogur sobresale) lo recupera. Sin agarre se RESBALA hasta el borde de abajo. Desde arriba caen ARÁNDANOS (avisan
 * antes, con un "!" en el borde de donde se sueltan): hay que correrse. Al 75 % está EL ALERO (el yogur del piso 10 se derritió y
 * sobresale): no se puede pasar salvo por la GRIETA (marcada con una frutilla colgando); el borde de abajo está chorreado (no se
 * descansa). La primera vez que llega al alero: LA DUDA (piensa en soltarse, mira hacia el bowl de chizitos que va a salvar y
 * sigue: recupera todo el agarre). Arriba: la cima (la secuencia de la vela la cuenta `mount.ts`).
 *
 * ESQUÍ: el yogur derretido baja en espiral alrededor de la torta (un río). El chizito baja esquiando sobre sus piernas: ← →
 * cruza el río, ESPACIO salta, ↓ se agacha (más rápido). Hay frutas en el río: chocarlas lo hace rodar (pierde velocidad y
 * "estabilidad"; tres golpes seguidos sin recuperarse = se cae del río y vuelve a la última marca). En cada borde de piso el
 * río da un saltito.
 */

export interface Tier {
  x: number;
  z: number;
  /** Radio de la pared (con la tapa). */
  r: number;
  /** Abajo y arriba del piso. */
  y0: number;
  top: number;
}

export interface ClimbWorld {
  tiers: Tier[];
  /** Gotas de yogur que chorrean: piso y ángulo (alrededor del centro del piso). */
  drips: { tier: number; a: number }[];
  /** El alero: piso, ángulo de la grieta y ancho de la grieta (rad). */
  eave: { tier: number; crack: number; gap: number };
  seed: number;
}

export interface ClimbInput {
  /** −1 … 1: ← → alrededor de la torta (positivo = ángulo creciente). */
  lr: number;
  /** −1 … 1: ↓ ↑. */
  ud: number;
  jump?: boolean;
}

export type ClimbEvent =
  | { type: 'grip' | 'slip' | 'caught' | 'ledge' | 'eave' | 'doubt' | 'resolve' | 'crack' | 'summit' }
  | { type: 'berryWarn' | 'berryHit' | 'berryMiss'; i: number };

export interface Berry {
  a: number;
  h: number;
  /** Cuadros de aviso que quedan (antes de soltarse). */
  warn: number;
  vy: number;
  done: boolean;
}

export interface ClimbState {
  /** Ángulo alrededor de la torta (rad, en el plano x-z: dirección (cos a, sin a)) y altura (m, los pies). */
  a: number;
  h: number;
  grip: number;
  phase: 'climb' | 'slip' | 'doubt' | 'summit';
  /** Cuadros de la fase actual. */
  t: number;
  frame: number;
  /** En el borde (descansando) o colgado. */
  ledge: boolean;
  moving: boolean;
  /** Ya dudó (la duda pasa una sola vez). */
  doubted: boolean;
  slipTo: number;
  berries: Berry[];
  nextBerry: number;
  rng: number;
  events: ClimbEvent[];
  /** Paso de trepada (para animar brazos y piernas). */
  stride: number;
}

export const CLIMB = {
  dt: 1 / 60,
  up: 0.05,
  down: 0.07,
  side: 0.065,
  /** Caminando por el borde, de costado. */
  ledgeSide: 0.1,
  /** Agarre por segundo: colgado quieto, moviéndose; recarga en el borde. */
  drainStill: 0.05,
  drainMove: 0.11,
  regen: 0.55,
  /** Multiplicadores: sobre una gota de yogur (dentro de `dripW` rad y en la mitad de arriba del piso) y debajo del alero. */
  dripMul: 3,
  dripW: 0.06,
  eaveMul: 2.2,
  /** Debajo del alero: los pies se frenan a esta distancia de la tapa (la cabeza toca el yogur que sobresale). */
  eaveHead: 0.062,
  /** Qué tan cerca de la tapa cuenta como estar en el borde (m). */
  ledgeTol: 0.006,
  slipSpeed: 0.45,
  /** Agarre al atajarse después de resbalar. */
  caughtGrip: 0.4,
  berry: { every: [150, 260] as [number, number], warn: 55, g: 1.4, hit: 0.022, cost: 0.38, knock: 0.025 },
  /** La duda (cuadros). */
  doubt: 480,
};

const rand = (s: { rng: number }): number => {
  s.rng = (s.rng * 1664525 + 1013904223) >>> 0;
  return s.rng / 4294967296;
};
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** Piso en el que está la altura h (el de arriba si está justo en una tapa). */
export function tierAt(w: ClimbWorld, h: number): number {
  for (let i = 0; i < w.tiers.length; i++) if (h < w.tiers[i].top - 1e-6) return i;
  return w.tiers.length - 1;
}

/** Tapa más cercana (si está a menos de `tol`): el borde donde se para. */
export function ledgeAt(w: ClimbWorld, h: number, tol = CLIMB.ledgeTol): number {
  for (let i = 0; i < w.tiers.length; i++) if (Math.abs(h - w.tiers[i].top) < tol) return i;
  return -1;
}

export function createClimb(w: ClimbWorld, a0: number): ClimbState {
  return { a: a0, h: 0, grip: 1, phase: 'climb', t: 0, frame: 0, ledge: true, moving: false, doubted: false, slipTo: 0, berries: [], nextBerry: 200, rng: w.seed >>> 0 || 1, events: [], stride: 0 };
}

export function stepClimb(s: ClimbState, w: ClimbWorld, inp: ClimbInput): void {
  const C = CLIMB;
  const dt = C.dt;
  s.events = [];
  s.frame++;
  s.t++;
  const E = w.eave;
  const eaveTop = w.tiers[E.tier].top;
  const last = w.tiers.length - 1;
  if (s.phase === 'summit') return;
  if (s.phase === 'doubt') {
    if (s.t >= C.doubt) {
      s.phase = 'climb';
      s.t = 0;
      s.grip = 1;
      s.events.push({ type: 'resolve' });
    }
    return;
  }
  if (s.phase === 'slip') {
    s.h -= C.slipSpeed * dt;
    if (s.h <= s.slipTo) {
      s.h = s.slipTo;
      s.phase = 'climb';
      s.t = 0;
      s.grip = C.caughtGrip;
      s.events.push({ type: 'caught' });
    }
    stepBerries(s, w);
    return;
  }
  // ── Moverse ──
  const tier = tierAt(w, s.h);
  const T = w.tiers[tier];
  const ld = ledgeAt(w, s.h);
  // El borde chorreado debajo del alero no es borde: ahí no se descansa (resbala).
  const rest = ld >= 0 && ld !== E.tier - 1;
  const lr = clamp(inp.lr, -1, 1);
  let ud = clamp(inp.ud, -1, 1);
  const crackD = Math.abs(wrap(s.a - E.crack));
  const inCrack = crackD < E.gap / 2;
  // El alero no se pasa salvo por la grieta.
  const eaveBlock = eaveTop - C.eaveHead;
  if (ud > 0 && s.h >= eaveBlock - 1e-6 && s.h < eaveTop + 0.01 && !inCrack) {
    ud = 0;
    s.h = Math.min(s.h, eaveBlock);
    if (!s.doubted) {
      s.doubted = true;
      s.phase = 'doubt';
      s.t = 0;
      s.events.push({ type: 'eave' }, { type: 'doubt' });
      return;
    }
  }
  const sideV = (rest ? C.ledgeSide : C.side) / Math.max(0.05, T.r);
  s.a = wrap(s.a + lr * sideV * dt);
  const h0 = s.h;
  if (ud > 0) s.h += C.up * ud * dt;
  // No pasarse del alero en el mismo paso en que se llega.
  if (ud > 0 && !inCrack && h0 < eaveBlock && s.h > eaveBlock) s.h = eaveBlock;
  if (ud < 0) s.h = Math.max(0, s.h + C.down * ud * dt);
  if (s.h >= w.tiers[last].top) {
    s.h = w.tiers[last].top;
    s.phase = 'summit';
    s.t = 0;
    s.events.push({ type: 'summit' });
    return;
  }
  // Al pasar una tapa subiendo, se para en el borde (frena ahí; hay que volver a apretar para seguir: no se pasa de largo).
  for (let i = 0; i <= last; i++) {
    const top = w.tiers[i].top;
    if (h0 < top - 1e-6 && s.h >= top - 1e-6 && i !== E.tier - 1) {
      s.h = top;
      s.events.push({ type: 'ledge' });
      if (i === E.tier && inCrack) s.events.push({ type: 'crack' });
    }
  }
  s.moving = Math.abs(lr) > 0.01 || Math.abs(ud) > 0.01;
  s.stride += (Math.abs(ud) * C.up + Math.abs(lr) * C.side) * dt * 40;
  // ── Agarre ──
  const nowLedge = ledgeAt(w, s.h);
  s.ledge = nowLedge >= 0 && nowLedge !== E.tier - 1 || s.h <= 0;
  if (s.ledge) s.grip = Math.min(1, s.grip + C.regen * dt);
  else {
    let d = s.moving ? C.drainMove : C.drainStill;
    const tt = w.tiers[tierAt(w, s.h)];
    const upperHalf = s.h > (tt.y0 + tt.top) / 2;
    if (upperHalf && w.drips.some((p) => p.tier === tierAt(w, s.h) && Math.abs(wrap(p.a - s.a)) < C.dripW)) d *= C.dripMul;
    if (s.h > eaveTop - C.eaveHead - 0.03 && s.h < eaveTop + 0.005) d *= C.eaveMul;
    s.grip -= d * dt;
    if (s.moving && s.frame % 24 === 0) s.events.push({ type: 'grip' });
    if (s.grip <= 0) {
      s.grip = 0;
      s.phase = 'slip';
      s.t = 0;
      // Hasta el borde de abajo donde se puede descansar (o la mesa).
      let to = 0;
      for (let i = 0; i <= last; i++) if (w.tiers[i].top < s.h - 0.002 && i !== E.tier - 1) to = w.tiers[i].top;
      s.slipTo = to;
      s.events.push({ type: 'slip' });
      return;
    }
  }
  stepBerries(s, w);
}

/** Arándanos que se sueltan de un borde de más arriba, cerca de donde está (avisan antes). */
function stepBerries(s: ClimbState, w: ClimbWorld): void {
  const B = CLIMB.berry;
  const dt = CLIMB.dt;
  const last = w.tiers.length - 1;
  if (--s.nextBerry <= 0 && s.h > 0.05) {
    const [lo, hi] = B.every;
    // Más seguido cuanto más alto.
    s.nextBerry = Math.round((lo + rand(s) * (hi - lo)) * (1 - 0.4 * (s.h / w.tiers[last].top)));
    // Desde dos pisos más arriba (si hay), casi encima suyo: a veces justo, a veces al lado.
    const from = Math.min(last, tierAt(w, s.h) + 2);
    const off = rand(s) < 0.5 ? 0 : (rand(s) - 0.5) * 0.5;
    s.berries.push({ a: wrap(s.a + off), h: w.tiers[from].top, warn: B.warn, vy: 0, done: false });
    s.events.push({ type: 'berryWarn', i: s.berries.length - 1 });
  }
  s.berries.forEach((b, i) => {
    if (b.done) return;
    if (b.warn > 0) return void b.warn--;
    const h0 = b.h;
    b.vy -= B.g * dt;
    b.h += b.vy * dt;
    const r = w.tiers[tierAt(w, Math.max(0, s.h))].r;
    const near = Math.abs(wrap(b.a - s.a)) * r < B.hit;
    // Pasa por la altura del chizito (entre sus pies y su cabeza) en este paso.
    if (s.phase === 'climb' && near && h0 >= s.h && b.h <= s.h + 0.05) {
      b.done = true;
      s.grip = Math.max(0, s.grip - B.cost);
      if (!s.ledge) s.h = Math.max(0, s.h - B.knock);
      s.events.push({ type: 'berryHit', i });
      return;
    }
    if (b.h < -0.02) {
      b.done = true;
      s.events.push({ type: 'berryMiss', i });
    }
  });
  if (s.berries.length > 30) s.berries = s.berries.filter((b) => !b.done);
}

// ═══════════════════════════════ ESQUÍ ═══════════════════════════════

export interface SkiWorld {
  tiers: Tier[];
  /** Vueltas del río alrededor de la torta, de arriba a abajo. */
  turns: number;
  /** Ancho del río (m). */
  width: number;
  /** Frutas en el río: dónde (0…1 del recorrido) y de qué lado (−1 … 1 del ancho). */
  fruits: { u: number; x: number; kind: number }[];
  /** Ángulo donde empieza (arriba). */
  a0: number;
}

export interface SkiInput {
  lr: number;
  tuck: boolean;
  jump: boolean;
}

export type SkiEvent = { type: 'jump' | 'land' | 'hit' | 'wipe' | 'edge' | 'end' };

export interface SkiState {
  /** Recorrido (m desde arriba), lado (−1 … 1) y velocidad (m/s). */
  u: number;
  x: number;
  v: number;
  /** Altura sobre el río (salto) y su velocidad. */
  z: number;
  vz: number;
  /** Golpes seguidos sin recuperarse (3 = se cae). */
  wobble: number;
  /** Cuadros rodando después de chocar. */
  tumble: number;
  phase: 'ski' | 'end';
  frame: number;
  hits: number;
  events: SkiEvent[];
  /** Última fruta chocada (para no chocarla dos veces). */
  last: number;
}

export const SKI = { g: 9.8, friction: 0.95, tuckFriction: 0.6, maxV: 1.2, steer: 2.4, jump: 0.6, hitR: 0.22, tumble: 40, recover: 0.012 };

/** Largo del río y punto (ángulo, altura, radio) a un recorrido dado: hélice que baja parejo. */
export function skiPath(w: SkiWorld): { len: number; at: (u: number) => { a: number; h: number; r: number; slope: number } } {
  const top = w.tiers[w.tiers.length - 1].top;
  const turns = w.turns;
  const meanR = w.tiers.reduce((s, t) => s + t.r, 0) / w.tiers.length;
  const run = turns * Math.PI * 2 * meanR;
  const len = Math.hypot(run, top);
  const slope = top / len;
  return {
    len,
    at(u) {
      const k = clamp(u / len, 0, 1);
      const h = top * (1 - k);
      const ti = (() => {
        for (let i = 0; i < w.tiers.length; i++) if (h <= w.tiers[i].top + 1e-6) return i;
        return w.tiers.length - 1;
      })();
      return { a: w.a0 - k * turns * Math.PI * 2, h, r: w.tiers[ti].r + 0.004, slope };
    },
  };
}

export function createSki(): SkiState {
  return { u: 0, x: 0, v: 0.15, z: 0, vz: 0, wobble: 0, tumble: 0, phase: 'ski', frame: 0, hits: 0, events: [], last: -1 };
}

export function stepSki(s: SkiState, w: SkiWorld, inp: SkiInput): void {
  const dt = CLIMB.dt;
  s.events = [];
  if (s.phase === 'end') return;
  s.frame++;
  const P = skiPath(w);
  const slope = P.at(s.u).slope;
  // Baja por la pendiente; el rozamiento del yogur frena (agachado, menos).
  const fr = s.tumble > 0 ? SKI.friction * 2.4 : inp.tuck ? SKI.tuckFriction : SKI.friction;
  s.v += (SKI.g * slope * 0.35 - fr * s.v) * dt;
  s.v = clamp(s.v, 0.05, SKI.maxV);
  const h0 = P.at(s.u).h;
  s.u += s.v * dt;
  // Cada borde de piso: el río da un escalón (salta solo si va rápido).
  const h1 = P.at(s.u).h;
  const crossed = P.at(s.u).r !== P.at(s.u - s.v * dt).r;
  if (crossed && s.z <= 0 && h1 < h0) {
    s.events.push({ type: 'edge' });
    if (s.v > 0.35) {
      s.vz = 0.25 * s.v;
      s.z = 0.0001;
    }
  }
  // Lado: ← → (rodando no se maneja).
  if (s.tumble <= 0) s.x = clamp(s.x + inp.lr * SKI.steer * dt, -1, 1);
  else s.tumble--;
  if (inp.jump && s.z <= 0 && s.tumble <= 0) {
    s.vz = SKI.jump;
    s.z = 0.0001;
    s.events.push({ type: 'jump' });
  }
  if (s.z > 0) {
    s.vz -= SKI.g * dt;
    s.z += s.vz * dt;
    if (s.z <= 0) {
      s.z = 0;
      s.vz = 0;
      s.events.push({ type: 'land' });
    }
  }
  s.wobble = Math.max(0, s.wobble - SKI.recover);
  // Frutas: chocar (en el piso, cerca de su lado).
  w.fruits.forEach((f, i) => {
    if (i === s.last || s.z > 0.006) return;
    // La fruta mide ~1,5 cm de largo: choca mientras pasa por encima (no antes ni después).
    const du = f.u * P.len - s.u;
    if (du < 0.008 && du > -0.012 && Math.abs(f.x - s.x) < SKI.hitR * 2) {
      s.last = i;
      s.hits++;
      s.v *= 0.45;
      s.tumble = SKI.tumble;
      s.wobble += 1;
      s.events.push({ type: 'hit' });
      if (s.wobble >= 2.6) {
        // Tres golpes casi seguidos: se cae del río; vuelve un poco más arriba, quieto.
        s.u = Math.max(0, s.u - 0.25);
        s.v = 0.1;
        s.wobble = 0;
        s.events.push({ type: 'wipe' });
      }
    }
  });
  if (s.u >= P.len) {
    s.u = P.len;
    s.phase = 'end';
    s.events.push({ type: 'end' });
  }
}
