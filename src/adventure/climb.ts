/**
 * LA ESCALADA de la torta de avena proteica (motor puro, determinista, 60 Hz; sin three.js). La bajada está en `slope.ts`.
 *
 * ↑ mantenida trepa sola; Q (mano izquierda) y W (derecha) alternadas con RITMO suben más rápido y gastan menos. ← → de costado,
 * ↓ baja. Colgado se gasta el AGARRE (más sobre las gotas de yogur); parado en el BORDE de cada piso se recupera. Desde arriba caen
 * cosas SANAS (avisan antes): arándanos, almendras y copos de avena. SIN AGARRE: cuelga de una mano; si no reacciona SE CAE y se
 * agarra solo en el primer borde de abajo (contra la mesa, se ROMPE).
 *
 * EL RESBALÓN (una sola vez, al 75 %, `SLIP`): patina, se le van las dos manos, cae dos pisos y queda colgado de una mano; de ahí
 * se levanta. Es una escena: el motor sólo mueve la altura (`slipHeight`) y `climbMode.ts` la filma. ESPACIO la saltea.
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
  seed: number;
}

export interface ClimbInput {
  /** −1 … 1: ← → alrededor de la torta (positivo = ángulo creciente). */
  lr: number;
  /** ↓ mantenida: baja. */
  down?: boolean;
  /** Mano apretada en este paso: −1 = Q (izquierda), 1 = W (derecha), 0 = ninguna. */
  hand?: number;
  /** ↑ mantenida: trepa sola (las manos se turnan solas, a ritmo parejo). */
  up?: boolean;
  /** Saltea la escena del resbalón. */
  skip?: boolean;
}

export type ClimbEvent =
  | { type: 'pull' | 'rhythm' | 'fumble' | 'ledge' | 'hang' | 'saved' | 'fall' | 'grabNow' | 'catch' | 'miss' | 'smash' | 'slip' | 'resolve' | 'summit' }
  | { type: 'dropWarn' | 'dropHit' | 'dropMiss'; i: number };

export type DropKind = 'berry' | 'almond' | 'flake';

export interface Drop {
  kind: DropKind;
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
  phase: 'climb' | 'hang' | 'fall' | 'slip' | 'summit' | 'broken';
  /** Cuadros de la fase actual. */
  t: number;
  frame: number;
  /** En el borde (descansando) o colgado. */
  ledge: boolean;
  moving: boolean;
  /** Ya resbaló (pasa una sola vez), y de qué altura a qué borde. */
  slipped: boolean;
  slipFrom: number;
  slipTo: number;
  /** Mano que toca (−1 Q, 1 W, 0 cualquiera), la última que tiró y la apretada antes de tiempo (se usa al terminar el tirón). */
  next: number;
  lastHand: number;
  buf: number;
  /** Cuadros que le quedan al tirón, cuánto sube por cuadro y cuadros desde que terminó el último. */
  reach: number;
  reachV: number;
  gap: number;
  /** Tirones seguidos con ritmo (0…4). */
  streak: number;
  /** Colgando de una mano: alternadas que lleva. Cayendo: velocidad, borde al alcance y bloqueo por manotear a destiempo. */
  mash: number;
  vy: number;
  grabAt: number;
  grabLock: number;
  falls: number;
  /** Altura desde donde empezó a caer (se agarra en el primer borde de abajo). */
  fallFrom: number;
  drops: Drop[];
  nextDrop: number;
  rng: number;
  events: ClimbEvent[];
  /** Paso de trepada (para animar brazos y piernas). */
  stride: number;
}

export const CLIMB = {
  dt: 1 / 60,
  /** Un tirón: cuánto sube y en cuántos cuadros (con ritmo, 1,5 cuadros menos por tirón seguido). */
  pull: 0.02,
  reach: 16,
  /** Cuadros después de terminar un tirón en los que la otra mano cuenta como ritmo. */
  rhythmWin: 24,
  side: 0.06,
  /** Caminando por el borde, de costado. */
  ledgeSide: 0.1,
  down: 0.07,
  /** Agarre: colgado por segundo (más moviéndose de costado), por tirón (menos con ritmo), por manotazo; recarga en el borde. */
  drainHang: 0.022,
  drainSide: 0.05,
  pullCost: 0.03,
  rhythmSave: 0.12,
  fumbleCost: 0.07,
  fumbleSlide: 0.006,
  regen: 0.6,
  /** Agarre que devuelve cada borde al pasarlo. */
  ledgeBreath: 0.3,
  /** Sobre una gota de yogur (dentro de `dripW` rad y en la mitad de arriba del piso) todo gasta el doble. */
  dripMul: 2,
  dripW: 0.06,
  /** Qué tan cerca de la tapa cuenta como estar en el borde (m). */
  ledgeTol: 0.006,
  /** Colgando de una mano: cuadros para reaccionar, alternadas que hacen falta y agarre al recuperarse. */
  hang: 90,
  hangMash: 3,
  savedGrip: 0.35,
  /** La caída: gravedad y tope (la cámara la muestra lenta), ventana para atajarse en un borde y bloqueo si se manotea a destiempo. */
  fall: { g: 0.9, max: 0.32, win: 0.014, lock: 14, caughtGrip: 0.5 },
  /** El resbalón: a qué altura (fracción de la torta). */
  slipAt: 0.75,
  drop: { every: [140, 240] as [number, number], warn: 55 },
  /** Lo que cae: gravedad (o velocidad fija), radio en el que pega, cuánto agarre saca y cuánto lo baja. */
  kinds: {
    berry: { g: 1.4, v: 0, r: 0.022, cost: 0.15, knock: 0.01 },
    almond: { g: 2.0, v: 0, r: 0.02, cost: 0.22, knock: 0.018 },
    flake: { g: 0, v: 0.1, r: 0.03, cost: 0.08, knock: 0 },
  } as Record<DropKind, { g: number; v: number; r: number; cost: number; knock: number }>,
};

/** Tiempos del resbalón, en cuadros: patina · cae · cuelga (el susto y el bowl allá abajo) · sube. */
export const SLIP = { slide: 100, fall: 75, hang: 330, pull: 75, handH: 0.05 };
export const SLIP_END = SLIP.slide + SLIP.fall + SLIP.hang + SLIP.pull;

/** Altura de los pies durante el resbalón: del lugar donde patinó al borde de abajo (colgado de una mano, los pies en el aire). */
export function slipHeight(t: number, from: number, to: number): number {
  const slid = from - 0.012;
  const hang = to - SLIP.handH;
  if (t < SLIP.slide) return from - 0.012 * (t / SLIP.slide) ** 2;
  const f = t - SLIP.slide;
  if (f < SLIP.fall) return slid + (hang - slid) * (f / SLIP.fall) ** 2;
  const u = f - SLIP.fall - SLIP.hang;
  if (u < 0) return hang;
  const k = Math.min(1, u / SLIP.pull);
  return hang + (to - hang) * k * k * (3 - 2 * k);
}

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
  return {
    a: a0, h: 0, grip: 1, phase: 'climb', t: 0, frame: 0, ledge: true, moving: false, slipped: false, slipFrom: 0, slipTo: 0, next: 0, lastHand: 0, buf: 0, reach: 0, reachV: 0, gap: 999, streak: 0,
    mash: 0, vy: 0, grabAt: -1, grabLock: 0, falls: 0, fallFrom: 0, drops: [], nextDrop: 200, rng: w.seed >>> 0 || 1, events: [], stride: 0,
  };
}

/** Después de romperse contra la mesa: de nuevo al pie de la torta, entero (el resbalón no se repite). */
export function respawnClimb(s: ClimbState): void {
  Object.assign(s, { h: 0, grip: 1, phase: 'climb', t: 0, ledge: true, next: 0, buf: 0, reach: 0, gap: 999, streak: 0, mash: 0, vy: 0, grabAt: -1, drops: [], nextDrop: 200 });
}

const onDrip = (s: ClimbState, w: ClimbWorld): boolean => {
  const ti = tierAt(w, s.h);
  const t = w.tiers[ti];
  return s.h > (t.y0 + t.top) / 2 && w.drips.some((p) => p.tier === ti && Math.abs(wrap(p.a - s.a)) < CLIMB.dripW);
};

export function stepClimb(s: ClimbState, w: ClimbWorld, inp: ClimbInput): void {
  const C = CLIMB;
  const dt = C.dt;
  s.events = [];
  s.frame++;
  s.t++;
  const last = w.tiers.length - 1;
  const topY = w.tiers[last].top;
  const hand = Math.sign(inp.hand ?? 0);
  if (s.phase === 'summit' || s.phase === 'broken') return;
  if (s.phase === 'slip') {
    s.h = slipHeight(s.t, s.slipFrom, s.slipTo);
    if (s.t >= SLIP_END || inp.skip) {
      Object.assign(s, { phase: 'climb', t: 0, h: s.slipTo, ledge: true, grip: 1, next: 0, streak: 0, gap: 999, nextDrop: 240 });
      s.events.push({ type: 'resolve' });
    }
    return;
  }
  if (s.phase === 'hang') {
    // Colgando de una mano: Q W alternadas rápido lo vuelven a agarrar.
    if (hand || (inp.up && s.t % 12 === 0)) {
      s.mash++;
      s.lastHand = hand;
      if (s.mash >= C.hangMash) {
        s.phase = 'climb';
        s.t = 0;
        s.grip = C.savedGrip;
        s.next = -hand;
        s.gap = 999;
        s.events.push({ type: 'saved' });
        return;
      }
    }
    if (s.t >= C.hang) {
      s.phase = 'fall';
      s.t = 0;
      s.vy = 0;
      s.fallFrom = s.h;
      s.grabLock = 0;
      s.falls++;
      s.events.push({ type: 'fall' });
    }
    stepDrops(s, w);
    return;
  }
  if (s.phase === 'fall') {
    const F = C.fall;
    s.vy = Math.min(F.max, s.vy + F.g * dt);
    s.h -= s.vy * dt;
    if (s.grabLock > 0) s.grabLock--;
    // Un borde al alcance: Q o W justo ahí lo ataja.
    let near = -1;
    for (let i = 0; i <= last; i++) if (Math.abs(s.h - w.tiers[i].top) < F.win) near = i;
    if (near >= 0 && near !== s.grabAt) s.events.push({ type: 'grabNow' });
    s.grabAt = near;
    // Se agarra SOLO en el primer borde que pasa (antes había que acertar Q/W justo y era imposible); apretar lo agarra antes.
    const fell = s.fallFrom - s.h;
    if (near >= 0 && fell > 0.02 && w.tiers[near].top < s.fallFrom - 0.005) {
      s.h = w.tiers[near].top;
      s.phase = 'climb';
      s.t = 0;
      s.vy = 0;
      s.ledge = true;
      s.grip = Math.max(s.grip, F.caughtGrip);
      s.next = 0;
      s.gap = 999;
      s.grabAt = -1;
      s.events.push({ type: 'catch' });
      return;
    }
    if (hand) {
      if (near >= 0 && s.grabLock <= 0) {
        s.h = w.tiers[near].top;
        s.phase = 'climb';
        s.t = 0;
        s.vy = 0;
        s.ledge = true;
        s.grip = Math.max(s.grip, F.caughtGrip);
        s.next = 0;
        s.gap = 999;
        s.grabAt = -1;
        s.events.push({ type: 'catch' });
        return;
      }
      if (s.grabLock <= 0) {
        s.grabLock = F.lock;
        s.events.push({ type: 'miss' });
      }
    }
    if (s.h <= 0) {
      s.h = 0;
      s.phase = 'broken';
      s.t = 0;
      s.events.push({ type: 'smash' });
    }
    return;
  }
  // ── Trepar ──
  const lr = clamp(inp.lr, -1, 1);
  const T = w.tiers[tierAt(w, s.h)];
  const drip = onDrip(s, w);
  const startPull = (hd: number): void => {
    // La misma mano dos veces ya no castiga: sólo no suma ritmo.
    if (s.next !== 0 && hd !== s.next) s.streak = 0;
    else if (s.lastHand !== 0 && s.gap <= C.rhythmWin) {
      s.streak = Math.min(4, s.streak + 1);
      if (s.streak >= 2) s.events.push({ type: 'rhythm' });
    } else s.streak = 0;
    const frames = Math.round(C.reach - s.streak * 1.5);
    s.reach = frames;
    s.reachV = C.pull / frames;
    s.grip -= C.pullCost * (1 - C.rhythmSave * s.streak) * (drip ? C.dripMul : 1);
    s.next = -hd;
    s.lastHand = hd;
    s.events.push({ type: 'pull' });
  };
  if (hand) {
    if (s.reach > 0) s.buf = hand;
    else startPull(hand);
  } else if (inp.up && s.reach === 0 && !inp.down) {
    // ↑ mantenida: la mano que toca, sin ritmo (parejo, más lento que Q W con ritmo).
    s.streak = 0;
    s.gap = 999;
    startPull(s.next || 1);
  }
  const h0 = s.h;
  if (s.reach > 0) {
    s.h += s.reachV;
    if (--s.reach === 0) {
      s.gap = 0;
      if (s.buf) {
        const b = s.buf;
        s.buf = 0;
        startPull(b);
      }
    }
  } else s.gap++;
  if (inp.down) {
    s.h = Math.max(0, s.h - C.down * dt);
    s.reach = 0;
    s.next = 0;
  }
  // Al pasar una tapa subiendo, se para en el borde (el tirón termina ahí).
  for (let i = 0; i <= last; i++) {
    const top = w.tiers[i].top;
    if (h0 < top - 1e-6 && s.h >= top - 1e-6) {
      s.h = top;
      s.reach = 0;
      s.gap = 0;
      // Cada borde da aire (sin esto, trepando seguido se quedaba sin agarre).
      s.grip = Math.min(1, s.grip + C.ledgeBreath);
      s.events.push({ type: 'ledge' });
    }
  }
  if (s.h >= topY - 1e-6) {
    s.h = topY;
    s.phase = 'summit';
    s.t = 0;
    s.events.push({ type: 'summit' });
    return;
  }
  const sideV = (s.ledge ? C.ledgeSide : C.side) / Math.max(0.05, T.r);
  s.a = wrap(s.a + lr * sideV * dt);
  s.moving = Math.abs(lr) > 0.01 || s.reach > 0;
  s.stride += s.reach > 0 ? 0.12 : Math.abs(lr) * 0.08;
  // EL RESBALÓN: cae hasta el borde de dos pisos más abajo.
  if (!s.slipped && s.h >= C.slipAt * topY) {
    const to = Math.max(0, tierAt(w, s.h) - 3);
    Object.assign(s, { slipped: true, slipFrom: s.h, slipTo: w.tiers[to].top, phase: 'slip', t: 0, reach: 0, buf: 0, drops: [] });
    s.events.push({ type: 'slip' });
    return;
  }
  // ── Agarre ──
  s.ledge = ledgeAt(w, s.h) >= 0 || s.h <= 0;
  if (s.ledge) s.grip = Math.min(1, s.grip + C.regen * dt);
  else {
    let d = C.drainHang + (Math.abs(lr) > 0.01 ? C.drainSide : 0);
    if (drip) d *= C.dripMul;
    s.grip -= d * dt;
  }
  if (s.grip <= 0) {
    s.grip = 0;
    s.phase = 'hang';
    s.t = 0;
    s.mash = 0;
    s.reach = 0;
    s.buf = 0;
    s.events.push({ type: 'hang' });
    return;
  }
  stepDrops(s, w);
}

/** Lo que cae de un borde de más arriba, cerca de donde está (avisa antes): arándanos, almendras, copos de avena. */
function stepDrops(s: ClimbState, w: ClimbWorld): void {
  const B = CLIMB.drop;
  const dt = CLIMB.dt;
  const last = w.tiers.length - 1;
  const k = s.h / w.tiers[last].top;
  if (--s.nextDrop <= 0 && s.h > 0.05) {
    const [lo, hi] = B.every;
    // Más seguido cuanto más alto.
    s.nextDrop = Math.round((lo + rand(s) * (hi - lo)) * (1 - 0.4 * k));
    // Desde dos pisos más arriba (si hay), casi encima suyo: a veces justo, a veces al lado.
    const from = Math.min(last, tierAt(w, s.h) + 2);
    const off = rand(s) < 0.5 ? 0 : (rand(s) - 0.5) * 0.5;
    const r = rand(s);
    const kind: DropKind = k > 0.35 && r < 0.3 ? 'almond' : r < 0.55 ? 'flake' : 'berry';
    s.drops.push({ kind, a: wrap(s.a + off), h: w.tiers[from].top, warn: B.warn, vy: 0, done: false });
    s.events.push({ type: 'dropWarn', i: s.drops.length - 1 });
  }
  s.drops.forEach((b, i) => {
    if (b.done) return;
    if (b.warn > 0) return void b.warn--;
    const K = CLIMB.kinds[b.kind];
    const h0 = b.h;
    if (K.v) b.vy = -K.v;
    else b.vy -= K.g * dt;
    b.h += b.vy * dt;
    // El copo se mece al caer.
    if (b.kind === 'flake') b.a = wrap(b.a + Math.sin(b.h * 90) * 0.004);
    const r = w.tiers[tierAt(w, Math.max(0, s.h))].r;
    const near = Math.abs(wrap(b.a - s.a)) * r < K.r;
    // Pasa por la altura del chizito (entre sus pies y su cabeza) en este paso.
    if ((s.phase === 'climb' || s.phase === 'hang') && near && h0 >= s.h && b.h <= s.h + 0.05) {
      b.done = true;
      s.grip = Math.max(0, s.grip - K.cost);
      if (!s.ledge) s.h = Math.max(0, s.h - K.knock);
      s.events.push({ type: 'dropHit', i });
      return;
    }
    if (b.h < -0.02) {
      b.done = true;
      s.events.push({ type: 'dropMiss', i });
    }
  });
  if (s.drops.length > 30) s.drops = s.drops.filter((b) => !b.done);
}
