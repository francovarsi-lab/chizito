/**
 * LA ESCALADA de la torta (motor puro, determinista, 60 Hz; sin three.js). La bajada está en `slope.ts`.
 *
 * Se trepa DE PRESA EN PRESA y NINGÚN BOTÓN FALLA: las flechas dicen hacia dónde va la mano (si la presa queda lejos, salta sola) y
 * ESPACIO se saltea presas de un salto: más rápido, pero gasta mucho agarre. Lo que se aprieta en medio de una movida queda guardado.
 * Presas: ALMENDRA (firme), ARÁNDANO (se suelta al ratito), rodaja de BANANA (lo dispara para arriba) y PALITO de canela (se descansa:
 * recupera el agarre y es el punto de control). Desde arriba caen arándanos, almendras y goterones de yogur: avisan, y si pegan sacan
 * agarre y lo bajan un tranco. Sin agarre patalea (ESPACIO) o se cae: cayendo, ESPACIO se agarra; contra la mesa se ROMPE.
 *
 * EL RESBALÓN (una sola vez, al 75 %, `SLIP`): patina, cae, queda colgado de una mano y vuelve AL MISMO LUGAR. Es una escena: el motor
 * sólo mueve la altura (`slipHeight`) y `climbMode.ts` la filma. ESPACIO la saltea. LA CIMA empieza apenas la mano toca el borde de
 * arriba: el cuerpo nunca pasa la altura de la torta trepando.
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

export type HoldKind = 'almendra' | 'arandano' | 'banana' | 'palito' | 'cima';

export interface Hold {
  a: number;
  /** Altura de la presa (la mano). */
  h: number;
  kind: HoldKind;
}

export interface ClimbWorld {
  tiers: Tier[];
  holds: Hold[];
  /** Presas del camino bueno, de abajo hacia arriba (para las pruebas y la ayuda). */
  main: number[];
  seed: number;
}

export interface ClimbInput {
  /** −1 … 1: ← → alrededor de la torta (positivo = ángulo creciente). */
  lr: number;
  up?: boolean;
  down?: boolean;
  /** ESPACIO apretado en este paso: salta; cayendo, se agarra; en la escena, la saltea. */
  jump?: boolean;
}

export type ClimbEvent =
  | { type: 'reach' | 'grab' | 'jump' | 'bounce' | 'catchJump' | 'hang' | 'saved' | 'fall' | 'grabNow' | 'catch' | 'land' | 'smash' | 'slip' | 'resolve' | 'summit' | 'none' | 'rest' }
  | { type: 'loose' | 'gone' | 'dropWarn' | 'dropHit'; i: number };

export type DropKind = 'berry' | 'almond' | 'yogur';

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
  /** Ángulo alrededor de la torta (rad, en el plano x-z: dirección (cos a, sin a)) y altura de los pies (m). La mano va `CLIMB.hand` arriba. */
  a: number;
  h: number;
  grip: number;
  phase: 'climb' | 'hang' | 'fall' | 'slip' | 'summit' | 'broken';
  t: number;
  frame: number;
  /** Presa de la que cuelga (−1 = parado en la mesa, o en el aire). */
  on: number;
  /** La mano va de una presa a otra; `air` = de un salto (suelto en el aire). */
  mv: { t: number; n: number; a0: number; h0: number; to: number; from: number; air: boolean } | null;
  wait: number;
  /** Cuadros que se recuerda un ESPACIO apretado antes de tiempo. */
  buf: number;
  /** Mano que agarró última (−1 izquierda, 1 derecha). */
  hand: number;
  /** Presa a la que iría con la flecha apretada (o hacia arriba; −1 = ninguna) y si le queda lejos (salta). */
  target: number;
  far: boolean;
  /** Cuadro en que se tocó cada arándano; `gone` = ya se cayó. */
  loose: Record<number, number>;
  gone: Record<number, true>;
  /** Último palito de canela que tocó: ahí vuelve si se rompe. */
  check: number;
  slipped: boolean;
  slipFrom: number;
  slipTo: number;
  /** Presas del resbalón: la que se le escapa (y adonde vuelve) y la que lo ataja. */
  slipOn: number;
  slipBy: number;
  /** Cayendo: presa a mano. */
  grabAt: number;
  fallFrom: number;
  falls: number;
  mash: number;
  drops: Drop[];
  nextDrop: number;
  rng: number;
  events: ClimbEvent[];
}

export const CLIMB = {
  dt: 1 / 60,
  /** De los pies a la mano, hasta dónde llega estirándose, de un salto y rebotando en una banana. */
  hand: 0.066,
  reach: 0.053,
  leap: 0.1,
  bounce: 0.16,
  /** Cuadros que tarda en llegar a la presa (a mano, de un salto, rebotando) y en quedar listo para la siguiente. */
  moveFrames: 17,
  leapFrames: 21,
  bounceFrames: 27,
  wait: 6,
  buffer: 20,
  /** Caminar al pie de la torta, y hasta dónde (rad a cada lado). */
  walk: 0.11,
  walkHalf: 0.3,
  /** Agarre: por segundo colgado, por mano, por salto; lo que recupera por segundo en la mesa y en un palito. */
  drain: 0.07,
  moveCost: 0.09,
  leapCost: 0.12,
  jumpCost: 0.2,
  regen: 0.8,
  stickRegen: 0.75,
  /** Un arándano aguanta esto antes de soltarse, y a los tantos cuadros asoma otro. */
  loose: 54,
  regrow: 240,
  /** Sin agarre: cuadros para reaccionar, manotazos que hacen falta y agarre que recupera. */
  hang: 90,
  hangMash: 3,
  savedGrip: 0.25,
  fall: { g: 1.1, max: 0.42, x: 0.055, y: 0.03, grip: 0.4, smash: 0.16 },
  slipAt: 0.75,
  /** Fracción de la altura donde hay un palito de canela. */
  sticks: [0.12, 0.25, 0.38, 0.5, 0.63, 0.75, 0.87],
  /** Lo que cae: cada cuánto (cuadros), aviso, desde qué altura (fracción), y cuánto lo baja si le pega. */
  drop: { every: [90, 165] as [number, number], warn: 58, from: 0.12, yogur: 0.5, back: 0.045 },
  /** Gravedad (o velocidad pareja), radio en el que pega y cuánto agarre saca. */
  kinds: {
    berry: { g: 1.4, r: 0.02, cost: 0.18 },
    almond: { g: 2.0, r: 0.018, cost: 0.24 },
    yogur: { g: 0, r: 0.021, cost: 0.26 },
  } as Record<DropKind, { g: number; r: number; cost: number }>,
  yogurV: 0.1,
};

/** Tiempos del resbalón, en cuadros: patina · cae · cuelga (el susto y el bowl allá abajo) · vuelve de un salto. */
export const SLIP = { slide: 205, fall: 75, hang: 420, pull: 75 };
export const SLIP_END = SLIP.slide + SLIP.fall + SLIP.hang + SLIP.pull;

/** Altura de los pies durante el resbalón: patina, cae hasta donde se ataja, cuelga y vuelve al mismo lugar. */
export function slipHeight(t: number, from: number, to: number): number {
  const slid = from - 0.012;
  if (t < SLIP.slide) return from - 0.012 * (t / SLIP.slide) ** 2;
  const f = t - SLIP.slide;
  if (f < SLIP.fall) return slid + (to - slid) * (f / SLIP.fall) ** 2;
  const u = f - SLIP.fall - SLIP.hang;
  if (u < 0) return to;
  const k = Math.min(1, u / SLIP.pull);
  return to + (from - to) * k * k * (3 - 2 * k);
}

const rand = (s: { rng: number }): number => {
  s.rng = (s.rng * 1664525 + 1013904223) >>> 0;
  return s.rng / 4294967296;
};
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** Piso en el que está la altura h (el de arriba si está justo en una tapa). */
export function tierAt(w: { tiers: Tier[] }, h: number): number {
  for (let i = 0; i < w.tiers.length; i++) if (h < w.tiers[i].top - 1e-6) return i;
  return w.tiers.length - 1;
}

/** Cómo es cada tramo (entre palito y palito), que se repite: n = al lado · f = floja · J = lejos (salta) · B = banana (rebota). */
const TRAMOS = ['nnnJ', 'nfJn', 'nBnf', 'Jnfn', 'nBfJ', 'ffnJ', 'nJBn', 'fJfn'];

/** Arma el mapa: un camino que siempre se puede hacer, con presas de más a los costados. `a0` = por dónde empieza. */
export function createWorld(tiers: Tier[], seed: number, a0: number): ClimbWorld {
  const C = CLIMB;
  const rng = { rng: seed >>> 0 || 1 };
  const w: ClimbWorld = { tiers, holds: [], main: [], seed };
  const topY = tiers[tiers.length - 1].top;
  const rAt = (h: number): number => tiers[tierAt(w, h)].r;
  let a = a0;
  let y = C.hand; // la mano, parado en la mesa
  const add = (h: Hold): number => w.holds.push(h) - 1;
  const free = (aa: number, h: number, d: number): boolean => w.holds.every((k) => Math.hypot(wrap(k.a - aa) * rAt(h), k.h - h) > d);
  let sec = 0;
  let side = rand(rng) < 0.5 ? -1 : 1;
  for (let i = 0; topY - y > C.reach * 0.86; i++) {
    const prev = w.main.length ? w.holds[w.main[w.main.length - 1]] : null;
    const plan = TRAMOS[sec % TRAMOS.length];
    const left = topY - y;
    let step = plan[i % plan.length];
    if (prev?.kind === 'banana') step = 'b';
    else if ((step === 'B' && left < 0.24) || (step === 'J' && left < 0.09)) step = 'n';
    let dy = step === 'b' ? 0.122 + rand(rng) * 0.012 : step === 'J' ? 0.064 + rand(rng) * 0.01 : 0.023 + rand(rng) * 0.013;
    // Que el último quede a mano del borde sin pasarse.
    dy = Math.min(dy, left - 0.02);
    // La marca queda justo en su altura.
    const mark = (C.sticks[sec] ?? 9) * topY - y;
    if (mark > 0.018 && mark < dy + 0.02) dy = mark;
    const max = step === 'J' || step === 'b' ? 0.02 : Math.sqrt(Math.max(0, (C.reach * 0.93) ** 2 - dy * dy));
    const dx = side * max * (0.45 + 0.5 * rand(rng));
    const r = rAt(y + dy);
    let na = a + dx / r;
    if (Math.abs(wrap(na - a0)) > 0.42) na = a - dx / r;
    side = rand(rng) < 0.62 ? -side : side;
    a = na;
    y += dy;
    // Pasó la marca: acá se descansa. (Nunca una banana justo antes de la marca del 75 %: el resbalón es en el palito.)
    const rest = sec < C.sticks.length && y >= C.sticks[sec] * topY - 1e-6;
    if (rest) sec++;
    const kind: HoldKind = rest ? 'palito' : step === 'f' ? 'arandano' : step === 'B' ? 'banana' : 'almendra';
    w.main.push(add({ a: wrap(a), h: y, kind }));
    // De yapa, una presa a un costado (a veces floja): otro camino, o un lugar donde correrse de lo que cae.
    if (rand(rng) < 0.7) {
      const s2 = rand(rng) < 0.5 ? -1 : 1;
      const h2 = y + (rand(rng) - 0.5) * 0.02;
      const a2 = a + (s2 * (0.034 + rand(rng) * 0.014)) / r;
      if (h2 < topY - 0.02 && free(a2, h2, 0.026)) add({ a: wrap(a2), h: h2, kind: rand(rng) < 0.35 ? 'arandano' : 'almendra' });
    }
  }
  w.main.push(add({ a: wrap(a), h: topY, kind: 'cima' }));
  // Ninguna presa es un callejón: la que no lleva a otra más arriba (ni de un salto) no se pone.
  const s = createClimb(w, a0);
  for (let i = w.holds.length - 1; i >= 0; i--) {
    if (w.main.includes(i)) continue;
    Object.assign(s, { on: i, a: w.holds[i].a, h: w.holds[i].h - C.hand });
    if (best(s, w, 0, 1, C.leap) >= 0) continue;
    w.holds.splice(i, 1);
    w.main = w.main.map((k) => (k > i ? k - 1 : k));
  }
  return w;
}

export function createClimb(w: ClimbWorld, a0: number): ClimbState {
  return {
    a: a0, h: 0, grip: 1, phase: 'climb', t: 0, frame: 0, on: -1, mv: null, wait: 0, buf: 0, hand: 1, target: -1, far: false,
    loose: {}, gone: {}, check: -1, slipped: false, slipFrom: 0, slipTo: 0, slipOn: -1, slipBy: -1, grabAt: -1, fallFrom: 0, falls: 0, mash: 0, drops: [], nextDrop: 300, rng: w.seed >>> 0 || 1, events: [],
  };
}

/** Parado en la mesa, al pie de la torta. */
export const grounded = (s: ClimbState): boolean => s.phase === 'climb' && s.on < 0 && !s.mv;

/** Después de romperse contra la mesa: entero, colgado del último palito de canela (el resbalón no se repite). */
export function respawnClimb(s: ClimbState, w: ClimbWorld): void {
  const k = w.holds[s.check];
  Object.assign(s, { h: k ? k.h - CLIMB.hand : 0, a: (k ?? w.holds[w.main[0]]).a, on: k ? s.check : -1, grip: 1, phase: 'climb', t: 0, mv: null, wait: 0, buf: 0, grabAt: -1, drops: [], nextDrop: 300, loose: {}, gone: {} });
}

const radius = (w: ClimbWorld, h: number): number => w.tiers[tierAt(w, clamp(h, 0, 99))].r;
/** Dónde agarraría esa presa viniendo del ángulo `a` (la cima, en cualquier punto del borde). */
export const holdA = (h: Hold, a: number): number => (h.kind === 'cima' ? a : h.a);

/** La mejor presa hacia (dx, dy) entre `from` y `R` de la mano, o −1. `greedy` = cuánto prefiere la más lejana. */
export function best(s: ClimbState, w: ClimbWorld, dx: number, dy: number, R: number, from = 0, greedy = 0.45): number {
  const l = Math.hypot(dx, dy) || 1;
  const hy = s.h + CLIMB.hand;
  const r = radius(w, hy);
  let top = 0;
  let id = -1;
  w.holds.forEach((k, i) => {
    if (i === s.on || s.gone[i]) return;
    const x = wrap(holdA(k, s.a) - s.a) * r;
    const y = k.h - hy;
    const d = Math.hypot(x, y);
    if (d > R || d < from || d < 1e-5) return;
    const c = (x * dx + y * dy) / (d * l);
    if (c < 0.45) return;
    // Lo que apunta mejor; a igual puntería, lo que está más lejos (se avanza más), y el borde de arriba primero.
    const v = c + greedy * (d / R) + (k.kind === 'cima' ? 0.6 : 0);
    if (v > top) {
      top = v;
      id = i;
    }
  });
  return id;
}

const letGo = (s: ClimbState): void => {
  Object.assign(s, { phase: 'fall', t: 0, on: -1, mv: null, fallFrom: s.h, grabAt: -1, mash: 0 });
  s.falls++;
  s.events.push({ type: 'fall' });
};

export function stepClimb(s: ClimbState, w: ClimbWorld, inp: ClimbInput): void {
  const C = CLIMB;
  const dt = C.dt;
  s.events = [];
  s.frame++;
  s.t++;
  s.buf = inp.jump ? C.buffer : Math.max(0, s.buf - 1);
  const topY = w.tiers[w.tiers.length - 1].top;
  if (s.phase === 'summit' || s.phase === 'broken') return;
  if (s.phase === 'slip') {
    s.h = slipHeight(s.t, s.slipFrom, s.slipTo);
    if (s.t < SLIP_END && !inp.jump) return;
    Object.assign(s, { phase: 'climb', t: 0, h: s.slipFrom, a: w.holds[s.slipOn].a, on: s.slipOn, grip: 1, mv: null, wait: 10, buf: 0, nextDrop: 200, loose: {}, gone: {} });
    s.events.push({ type: 'resolve' });
    return;
  }
  // Arándanos flojos: se sueltan al rato de tocarlos (al rato asoma otro: nunca queda sin camino).
  for (const i of Object.keys(s.loose).map(Number)) {
    if (s.gone[i] && s.frame - s.loose[i] > C.regrow) {
      delete s.gone[i];
      delete s.loose[i];
      continue;
    }
    if (s.gone[i] || s.frame - s.loose[i] < C.loose) continue;
    s.gone[i] = true;
    s.events.push({ type: 'gone', i });
    if (s.on === i && !s.mv && (s.phase === 'climb' || s.phase === 'hang')) return letGo(s);
  }
  stepDrops(s, w);
  const lr = clamp(inp.lr, -1, 1);
  const dy = (inp.up ? 1 : 0) - (inp.down ? 1 : 0);
  const seize = (i: number, n: number, air: boolean): void => {
    s.mv = { t: 0, n, a0: s.a, h0: s.h, to: i, from: s.on, air };
    Object.assign(s, { phase: 'climb', t: 0, buf: 0, hand: -s.hand });
  };
  if (s.phase === 'hang') {
    if (inp.jump && ++s.mash >= C.hangMash) {
      Object.assign(s, { phase: 'climb', t: 0, buf: 0, grip: C.savedGrip });
      s.events.push({ type: 'saved' });
    } else if (s.t >= C.hang) letGo(s);
    return;
  }
  if (s.phase === 'fall') {
    const F = C.fall;
    s.h -= Math.min(F.max, F.g * s.t * dt) * dt;
    const hy = s.h + C.hand;
    const r = radius(w, hy);
    let at = -1;
    let near = 9;
    w.holds.forEach((k, i) => {
      if (s.gone[i] || k.kind === 'banana' || k.kind === 'cima') return;
      const d = Math.hypot((wrap(k.a - s.a) * r) / F.x, (k.h - hy) / F.y);
      if (d < 1 && d < near) {
        near = d;
        at = i;
      }
    });
    if (at >= 0 && at !== s.grabAt) s.events.push({ type: 'grabNow' });
    s.grabAt = at;
    if (s.buf && at >= 0) {
      s.grip = Math.max(F.grip, Math.min(s.grip, 0.6));
      s.events.push({ type: 'catch' });
      return seize(at, 5, true);
    }
    if (s.h > 0) return;
    s.h = 0;
    if (s.fallFrom < F.smash) {
      Object.assign(s, { phase: 'climb', t: 0, on: -1, wait: 20, loose: {}, gone: {} });
      s.events.push({ type: 'land' });
      return;
    }
    Object.assign(s, { phase: 'broken', t: 0 });
    s.events.push({ type: 'smash' });
    return;
  }

  // ── Trepar ──
  if (s.mv) {
    const m = s.mv;
    const k = w.holds[m.to];
    const u = ++m.t / m.n;
    const e = m.air ? 1 - (1 - u) ** 2 : u * u * (3 - 2 * u);
    s.a = wrap(m.a0 + wrap(holdA(k, m.a0) - m.a0) * e);
    s.h = m.h0 + (k.h - C.hand - m.h0) * e;
    if (m.t < m.n) return;
    s.mv = null;
    s.on = m.to;
    s.wait = C.wait;
    s.t = 0;
    if (k.kind === 'cima') {
      s.phase = 'summit';
      s.events.push({ type: 'summit' });
      return;
    }
    s.events.push({ type: m.air ? 'catchJump' : 'grab' });
    if (k.kind === 'arandano' && s.loose[m.to] === undefined) {
      s.loose[m.to] = s.frame;
      s.events.push({ type: 'loose', i: m.to });
    }
    if (k.kind === 'palito') {
      s.check = m.to;
      s.loose = {};
      s.gone = {};
      s.events.push({ type: 'rest' });
    }
    // EL RESBALÓN: la primera presa que agarra al 75 % se le escapa. Lo ataja algo firme, más abajo.
    if (!s.slipped && k.h >= C.slipAt * topY) {
      const by = w.main.filter((i) => w.holds[i].h < k.h - 0.13 && /almendra|palito/.test(w.holds[i].kind)).pop() ?? w.main[0];
      Object.assign(s, { slipped: true, slipFrom: s.h, slipTo: w.holds[by].h - C.hand, slipOn: m.to, slipBy: by, phase: 'slip', drops: [] });
      s.events.push({ type: 'slip' });
      return;
    }
    if (k.kind === 'banana') {
      s.events.push({ type: 'bounce' });
      const to = best(s, w, lr * 0.4, 1, C.bounce, 0.06, 0.9);
      if (to >= 0) return seize(to, C.bounceFrames, true);
    }
  }
  const table = s.on < 0;
  if (table) s.grip = Math.min(1, s.grip + C.regen * dt);
  else if (w.holds[s.on].kind === 'palito') s.grip = Math.min(1, s.grip + C.stickRegen * dt);
  else s.grip -= C.drain * dt;
  if (s.grip <= 0) {
    Object.assign(s, { grip: 0, phase: 'hang', t: 0, mash: 0 });
    s.events.push({ type: 'hang' });
    return;
  }
  if (s.wait > 0) s.wait--;
  const any = Math.abs(lr) > 0.1 || dy !== 0;
  const [tx, ty] = any ? [lr, dy] : [0, 1];
  s.target = best(s, w, tx, ty, C.reach);
  s.far = s.target < 0;
  // Colgado de una banana siempre se llega a la que sigue: rebota.
  const leap = !table && w.holds[s.on].kind === 'banana' ? C.bounce : C.leap;
  if (s.far) s.target = best(s, w, tx, ty, leap);
  if (s.wait > 0) return;
  if (s.buf) {
    // ESPACIO: de un salto a la más lejana de arriba (se saltea las del medio).
    const to = best(s, w, lr * 0.7, dy < 0 ? -1 : 1, leap, 0, 0.9);
    s.buf = 0;
    if (to >= 0) {
      s.grip = Math.max(0, s.grip - (table ? 0 : C.jumpCost));
      s.events.push({ type: 'jump' });
      return seize(to, C.leapFrames, true);
    }
  }
  if (table && Math.abs(lr) > 0.1 && dy === 0) {
    // De costado, al pie de la torta, se camina.
    const c = w.holds[w.main[0]].a;
    s.a = wrap(c + clamp(wrap(s.a + (lr * C.walk * dt) / radius(w, s.h) - c), -C.walkHalf, C.walkHalf));
    return;
  }
  if (!any) return;
  if (s.target < 0) {
    s.wait = 12;
    s.events.push({ type: 'none' });
    return;
  }
  s.grip = Math.max(0, s.grip - (table ? 0 : s.far ? C.leapCost : C.moveCost));
  s.events.push({ type: s.far ? 'jump' : 'reach' });
  seize(s.target, s.far ? C.leapFrames : C.moveFrames, s.far);
}

/** Lo que cae desde más arriba, cerca de donde está (avisa antes): arándanos, almendras y goterones de yogur que bajan por la pared. */
function stepDrops(s: ClimbState, w: ClimbWorld): void {
  const B = CLIMB.drop;
  const dt = CLIMB.dt;
  const topY = w.tiers[w.tiers.length - 1].top;
  const k = s.h / topY;
  if (--s.nextDrop <= 0 && k > B.from && s.phase !== 'fall') {
    const [lo, hi] = B.every;
    // Más seguido cuanto más alto.
    s.nextDrop = Math.round((lo + rand(s) * (hi - lo)) * (1 - 0.35 * k));
    const off = rand(s) < 0.6 ? 0 : (rand(s) - 0.5) * 0.4;
    const r = rand(s);
    const kind: DropKind = k > B.yogur && r < 0.4 ? 'yogur' : k > 0.3 && r < 0.7 ? 'almond' : 'berry';
    s.drops.push({ kind, a: wrap(s.a + off), h: Math.min(topY, s.h + (kind === 'yogur' ? 0.2 : 0.27)), warn: B.warn, vy: 0, done: false });
    s.events.push({ type: 'dropWarn', i: s.drops.length - 1 });
  }
  for (let i = 0; i < s.drops.length; i++) {
    const b = s.drops[i];
    if (b.done) continue;
    if (b.warn > 0) {
      b.warn--;
      continue;
    }
    const K = CLIMB.kinds[b.kind];
    const h0 = b.h;
    b.vy = K.g ? b.vy - K.g * dt : -CLIMB.yogurV;
    b.h += b.vy * dt;
    const near = Math.abs(wrap(b.a - s.a)) * radius(w, s.h) < K.r;
    if ((s.phase === 'climb' || s.phase === 'hang') && near && h0 >= s.h && b.h <= s.h + 0.05) {
      b.done = true;
      s.grip = Math.max(0, s.grip - K.cost);
      s.events.push({ type: 'dropHit', i });
      // Lo baja un tranco: a la presa firme de más abajo.
      const low = best(s, w, 0, -1, CLIMB.leap, B.back * 0.5);
      if (!s.mv && s.phase === 'climb' && s.on >= 0 && low >= 0) s.mv = { t: 0, n: 14, a0: s.a, h0: s.h, to: low, from: s.on, air: true };
      continue;
    }
    if (b.h < s.h - 0.25 || b.h < 0) b.done = true;
  }
  if (s.drops.length > 30) s.drops = s.drops.filter((b) => !b.done);
}
