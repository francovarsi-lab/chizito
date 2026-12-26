/**
 * LA ESCALADA de la torta (motor puro, determinista, 60 Hz; sin three.js). La bajada está en `slope.ts`.
 *
 * Se trepa DE PRESA EN PRESA: las flechas dicen hacia dónde va la mano (agarra la presa que hay ahí, si llega) y ESPACIO SALTA a las
 * que quedan lejos. Presas: ALMENDRA (firme), ARÁNDANO (flojo: se suelta al ratito, hay que seguir), rodaja de BANANA (rebota: lo
 * tira para arriba) y PALITO (cuelga cómodo y recupera agarre). Cada tres pisos hay una OBLEA para pararse: es el punto de control,
 * pero se raja cuando le caen encima y a la tercera SE PARTE. Desde arriba caen arándanos y almendras (avisan) y, más arriba,
 * goterones de yogur que bajan por la pared. Colgado se gasta el AGARRE. Contra la mesa, desde alto, se ROMPE.
 *
 * EL RESBALÓN (una sola vez, al 75 %, `SLIP`): patina, cae hasta la oblea de más abajo y queda colgado de una mano. Es una escena: el
 * motor sólo mueve la altura (`slipHeight`) y `climbMode.ts` la filma. ESPACIO la saltea. LA CIMA empieza apenas la mano toca el
 * borde de arriba: el cuerpo nunca pasa la altura de la torta trepando.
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

export type HoldKind = 'almendra' | 'arandano' | 'banana' | 'palito' | 'oblea' | 'cima';

export interface Hold {
  a: number;
  /** Altura de la presa (la mano). */
  h: number;
  kind: HoldKind;
  /** Si es una oblea, cuál. */
  shelf?: number;
}

export interface ClimbWorld {
  tiers: Tier[];
  holds: Hold[];
  /** Obleas: piso de cuya tapa salen, ángulo del medio y altura. */
  shelves: { tier: number; a: number; h: number }[];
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
  | { type: 'reach' | 'grab' | 'jump' | 'bounce' | 'catchJump' | 'ledge' | 'hang' | 'saved' | 'fall' | 'grabNow' | 'catch' | 'land' | 'smash' | 'slip' | 'resolve' | 'summit' | 'none' }
  | { type: 'loose' | 'gone' | 'crack' | 'break' | 'dropWarn' | 'dropHit'; i: number };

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
  phase: 'climb' | 'jump' | 'hang' | 'fall' | 'slip' | 'summit' | 'broken';
  t: number;
  frame: number;
  /** Presa de la que cuelga (−1 = parado) y oblea en la que está parado (−1 = la mesa). */
  on: number;
  shelf: number;
  /** Parado (en una oblea o en la mesa). */
  ledge: boolean;
  /** La mano va de una presa a otra. */
  mv: { t: number; n: number; a0: number; h0: number; to: number; from: number } | null;
  wait: number;
  /** Mano que agarró última (−1 izquierda, 1 derecha). */
  hand: number;
  /** Presa a la que iría con la flecha apretada (o hacia arriba), y a la que llegaría saltando (−1 = ninguna). */
  target: number;
  leap: number;
  vy: number;
  va: number;
  jumpFrom: number;
  jumpH: number;
  /** Cuadro en que se tocó cada arándano; `gone` = ya se cayó. Golpes que aguantó cada oblea. */
  loose: Record<number, number>;
  gone: Record<number, true>;
  cracks: number[];
  slipped: boolean;
  slipFrom: number;
  slipTo: number;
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
  /** De los pies a la mano, y hasta dónde llega estirándose. */
  hand: 0.066,
  reach: 0.053,
  /** Cuadros que tarda en llegar a la presa y en quedar listo para la siguiente. */
  moveFrames: 15,
  wait: 6,
  /** Caminar sobre la oblea, y hasta dónde (rad a cada lado). */
  walk: 0.11,
  shelfHalf: 0.3,
  /** El salto y el rebote de la banana. */
  jump: { v: 0.6, g: 2.3, side: 0.17, x: 0.022, y: 0.013, bounce: 0.83, slow: 0.34 },
  /** Agarre: por segundo colgado (el doble si se queda más de `tired` cuadros), por mano, por salto; lo que recupera. */
  drain: 0.055,
  tired: 200,
  moveCost: 0.012,
  jumpCost: 0.05,
  regen: 0.8,
  stickRegen: 0.22,
  /** Un arándano aguanta esto antes de soltarse. */
  loose: 54,
  /** Sin agarre: cuadros para reaccionar, manotazos que hacen falta y agarre que recupera. */
  hang: 80,
  hangMash: 3,
  savedGrip: 0.35,
  fall: { g: 1.1, max: 0.42, x: 0.03, y: 0.016, grip: 0.4, smash: 0.16 },
  /** Golpes que aguanta una oblea. */
  cracks: 3,
  slipAt: 0.75,
  /** Lo que cae: cada cuánto (cuadros), aviso, desde qué altura (fracción). */
  drop: { every: [170, 290] as [number, number], warn: 58, from: 0.16, yogur: 0.5 },
  /** Gravedad (o velocidad pareja), radio en el que pega y cuánto agarre saca. */
  kinds: {
    berry: { g: 1.4, r: 0.02, cost: 0.2 },
    almond: { g: 2.0, r: 0.018, cost: 0.28 },
    yogur: { g: 0, r: 0.021, cost: 0.3 },
  } as Record<DropKind, { g: number; r: number; cost: number }>,
  yogurV: 0.1,
};

/** Tiempos del resbalón, en cuadros: patina · cae · cuelga (el susto y el bowl allá abajo) · sube. */
export const SLIP = { slide: 205, fall: 75, hang: 420, pull: 75, handH: 0.05 };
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
export function tierAt(w: { tiers: Tier[] }, h: number): number {
  for (let i = 0; i < w.tiers.length; i++) if (h < w.tiers[i].top - 1e-6) return i;
  return w.tiers.length - 1;
}

/** Pisos con oblea (la del 8 es adonde cae en el resbalón). */
const SHELVES = [2, 5, 8, 11];
/** Cómo es cada tramo: pasos en orden, que se repiten. n = al lado · f = floja · J = hay que saltar · B = banana (rebota) · P = palito. */
const TRAMOS = ['nnnJnnn', 'nfJnfnJ', 'BPJffnJ', 'nBfPJf', 'fJPfBfJ'];

/** Arma el mapa: un camino que siempre se puede hacer, con presas de más a los costados. `a0` = por dónde empieza. */
export function createWorld(tiers: Tier[], seed: number, a0: number): ClimbWorld {
  const C = CLIMB;
  const rng = { rng: seed >>> 0 || 1 };
  const w: ClimbWorld = { tiers, holds: [], shelves: [], main: [], seed };
  const topY = tiers[tiers.length - 1].top;
  const rAt = (h: number): number => tiers[tierAt(w, h)].r;
  let a = a0;
  let y = C.hand; // la mano, parado en la mesa
  const add = (h: Hold): number => w.holds.push(h) - 1;
  const free = (aa: number, h: number, d: number): boolean => w.holds.every((k) => Math.hypot(wrap(k.a - aa) * rAt(h), k.h - h) > d);
  TRAMOS.forEach((plan, sec) => {
    const goal = sec < SHELVES.length ? tiers[SHELVES[sec]].top : topY;
    let side = rand(rng) < 0.5 ? -1 : 1;
    const mid = a;
    for (let i = 0; goal - y > C.reach * 0.86 && i < 40; i++) {
      const prev = w.main.length ? w.holds[w.main[w.main.length - 1]] : null;
      const bounced = i > 0 && prev?.kind === 'banana';
      let step = plan[i % plan.length];
      const left = goal - y;
      if (bounced) step = 'b';
      else if ((step === 'B' && left < 0.19) || (step === 'J' && left < 0.09)) step = 'n';
      let dy = step === 'b' ? 0.122 + rand(rng) * 0.012 : step === 'J' ? 0.064 + rand(rng) * 0.01 : 0.023 + rand(rng) * 0.013;
      // Que el último quede a mano del borde sin pasarse.
      dy = Math.min(dy, left - 0.02);
      const max = step === 'J' || step === 'b' ? 0.02 : Math.sqrt(Math.max(0, (C.reach * 0.93) ** 2 - dy * dy));
      const dx = side * max * (0.45 + 0.5 * rand(rng));
      const r = rAt(y + dy);
      let na = a + dx / r;
      if (Math.abs(wrap(na - mid)) > 0.42) na = a - dx / r;
      side = rand(rng) < 0.62 ? -side : side;
      a = na;
      y += dy;
      const kind: HoldKind = step === 'f' ? 'arandano' : step === 'B' ? 'banana' : step === 'P' ? 'palito' : 'almendra';
      w.main.push(add({ a: wrap(a), h: y, kind }));
      // De yapa, una presa a un costado (a veces floja): otro camino, o un lugar donde correrse de lo que cae.
      if (rand(rng) < 0.62) {
        const s2 = rand(rng) < 0.5 ? -1 : 1;
        const h2 = y + (rand(rng) - 0.5) * 0.02;
        const a2 = a + (s2 * (0.034 + rand(rng) * 0.014)) / r;
        if (h2 < goal - 0.02 && free(a2, h2, 0.026)) add({ a: wrap(a2), h: h2, kind: rand(rng) < 0.4 ? 'arandano' : 'almendra' });
      }
    }
    if (sec < SHELVES.length) {
      w.shelves.push({ tier: SHELVES[sec], a: wrap(a), h: goal });
      w.main.push(add({ a: wrap(a), h: goal, kind: 'oblea', shelf: sec }));
      y = goal + C.hand;
    } else w.main.push(add({ a: wrap(a), h: topY, kind: 'cima' }));
  });
  return w;
}

export function createClimb(w: ClimbWorld, a0: number): ClimbState {
  return {
    a: a0, h: 0, grip: 1, phase: 'climb', t: 0, frame: 0, on: -1, shelf: -1, ledge: true, mv: null, wait: 0, hand: 1, target: -1, leap: -1, vy: 0, va: 0, jumpFrom: -1, jumpH: 0,
    loose: {}, gone: {}, cracks: w.shelves.map(() => 0), slipped: false, slipFrom: 0, slipTo: 0, grabAt: -1, fallFrom: 0, falls: 0, mash: 0, drops: [], nextDrop: 400, rng: w.seed >>> 0 || 1, events: [],
  };
}

/** Después de romperse contra la mesa: de nuevo al pie de la torta, entero (el resbalón no se repite). */
export function respawnClimb(s: ClimbState, w: ClimbWorld): void {
  Object.assign(s, { h: 0, a: w.holds[w.main[0]].a, grip: 1, phase: 'climb', t: 0, on: -1, shelf: -1, ledge: true, mv: null, wait: 0, vy: 0, grabAt: -1, drops: [], nextDrop: 400, loose: {}, gone: {}, cracks: w.shelves.map(() => 0) });
}

const radius = (w: ClimbWorld, h: number): number => w.tiers[tierAt(w, clamp(h, 0, 99))].r;
/** Dónde agarraría esa presa viniendo del ángulo `a` (en las obleas y en la cima, en cualquier punto del borde). */
export const holdA = (h: Hold, a: number): number => (h.kind === 'cima' ? a : h.kind === 'oblea' ? h.a + clamp(wrap(a - h.a), -CLIMB.shelfHalf, CLIMB.shelfHalf) : h.a);

/** La mejor presa hacia (dx, dy) a menos de `R` de la mano, o −1. */
function best(s: ClimbState, w: ClimbWorld, dx: number, dy: number, R: number, from = 0): number {
  const l = Math.hypot(dx, dy) || 1;
  const hy = s.h + CLIMB.hand;
  const r = radius(w, hy);
  let top = 0;
  let id = -1;
  w.holds.forEach((k, i) => {
    if (i === s.on || s.gone[i] || (k.shelf !== undefined && k.shelf === s.shelf)) return;
    const x = wrap(holdA(k, s.a) - s.a) * r;
    const y = k.h - hy;
    const d = Math.hypot(x, y);
    if (d > R || d < from || d < 1e-5) return;
    const c = (x * dx + y * dy) / (d * l);
    if (c < 0.45) return;
    // Lo que apunta mejor; a igual puntería, lo que está más lejos (se avanza más), y los bordes primero.
    const v = c + 0.45 * (d / R) + (k.shelf !== undefined || k.kind === 'cima' ? 0.4 : 0);
    if (v > top) {
      top = v;
      id = i;
    }
  });
  return id;
}

const letGo = (s: ClimbState): void => {
  Object.assign(s, { phase: 'fall', t: 0, vy: 0, on: -1, shelf: -1, ledge: false, mv: null, fallFrom: s.h, grabAt: -1 });
  s.falls++;
  s.events.push({ type: 'fall' });
};

export function stepClimb(s: ClimbState, w: ClimbWorld, inp: ClimbInput): void {
  const C = CLIMB;
  const dt = C.dt;
  s.events = [];
  s.frame++;
  s.t++;
  const topY = w.tiers[w.tiers.length - 1].top;
  if (s.phase === 'summit' || s.phase === 'broken') return;
  if (s.phase === 'slip') {
    s.h = slipHeight(s.t, s.slipFrom, s.slipTo);
    if (s.t < SLIP_END && !inp.jump) return;
    const shelf = w.shelves.findIndex((k) => k.h === s.slipTo);
    s.cracks[shelf] = 0;
    Object.assign(s, { phase: 'climb', t: 0, h: s.slipTo, on: -1, shelf, ledge: true, grip: 1, mv: null, wait: 10, nextDrop: 240, loose: {}, gone: {} });
    s.events.push({ type: 'resolve' });
    return;
  }
  // Arándanos flojos: se sueltan al rato de tocarlos (vuelven a estar cuando se para en una oblea).
  for (const i of Object.keys(s.loose).map(Number)) {
    if (s.gone[i] || s.frame - s.loose[i] < C.loose) continue;
    s.gone[i] = true;
    s.events.push({ type: 'gone', i });
    if (s.on === i && !s.mv && (s.phase === 'climb' || s.phase === 'hang')) {
      letGo(s);
      return;
    }
  }
  const falls = s.falls;
  stepDrops(s, w);
  if (s.falls > falls) return;
  const lr = clamp(inp.lr, -1, 1);
  const dy = (inp.up ? 1 : 0) - (inp.down ? 1 : 0);
  const land = (shelf: number): void => {
    Object.assign(s, { phase: 'climb', t: 0, on: -1, shelf, ledge: true, h: shelf < 0 ? 0 : w.shelves[shelf].h, vy: 0, mv: null, wait: C.wait, loose: {}, gone: {} });
  };
  const seize = (i: number, frames: number): void => {
    s.mv = { t: 0, n: frames, a0: s.a, h0: s.h, to: i, from: s.on };
    s.phase = 'climb';
    s.t = 0;
    s.vy = 0;
    s.hand = -s.hand;
  };
  if (s.phase === 'hang') {
    if (inp.jump && ++s.mash >= C.hangMash) {
      Object.assign(s, { phase: 'climb', t: 0, grip: C.savedGrip });
      s.events.push({ type: 'saved' });
    } else if (s.t >= C.hang) letGo(s);
    return;
  }
  if (s.phase === 'jump') {
    const J = C.jump;
    s.vy -= J.g * dt;
    s.h += s.vy * dt;
    s.a = wrap(s.a + (lr * J.side * dt) / Math.max(0.05, radius(w, s.h)));
    if (s.vy < J.slow) {
      const hy = s.h + C.hand;
      const r = radius(w, hy);
      let id = -1;
      let near = 9;
      w.holds.forEach((k, i) => {
        if (s.gone[i] || i === s.jumpFrom || (k.kind === 'banana' && s.vy > 0)) return;
        const x = Math.abs(wrap(holdA(k, s.a) - s.a) * r);
        const y = Math.abs(k.h - hy);
        if (x < J.x && y < J.y && x + y < near) {
          near = x + y;
          id = i;
        }
      });
      if (id >= 0) {
        s.events.push({ type: 'catchJump' });
        seize(id, 5);
        return;
      }
    }
    // Cae de vuelta sobre donde estaba parado, o sigue de largo.
    if (s.jumpFrom < 0 && s.vy < 0 && s.h <= s.jumpH) return land(s.shelf);
    if (s.h < s.jumpH - 0.035) letGo(s);
    return;
  }
  if (s.phase === 'fall') {
    const F = C.fall;
    s.vy = Math.min(F.max, s.vy + F.g * dt);
    s.h -= s.vy * dt;
    // La oblea que tiene abajo: va derivando hacia ella.
    let shelf = -1;
    w.shelves.forEach((k, i) => {
      if (k.h < s.fallFrom - 0.004 && k.h <= s.h + 0.02 && s.cracks[i] < C.cracks) shelf = i;
    });
    if (shelf >= 0) {
      const off = wrap(s.a - w.shelves[shelf].a);
      s.a = wrap(s.a - Math.sign(off) * Math.min(Math.max(0, Math.abs(off) - C.shelfHalf * 0.8), 1.6 * dt));
    }
    const r = radius(w, s.h);
    const at = w.holds.findIndex((k, i) => !s.gone[i] && k.kind !== 'banana' && k.kind !== 'cima' && k.kind !== 'oblea' && Math.abs(k.h - s.h - C.hand) < F.y && Math.abs(wrap(k.a - s.a) * r) < F.x);
    if (at >= 0 && at !== s.grabAt) s.events.push({ type: 'grabNow' });
    s.grabAt = at;
    if (inp.jump && at >= 0) {
      s.grip = Math.max(F.grip, Math.min(s.grip, 0.6));
      s.events.push({ type: 'catch' });
      s.on = -1;
      seize(at, 4);
      return;
    }
    if (shelf >= 0 && s.h <= w.shelves[shelf].h) {
      s.cracks[shelf]++;
      if (s.cracks[shelf] >= C.cracks) {
        s.events.push({ type: 'break', i: shelf });
        s.vy *= 0.4;
        return;
      }
      land(shelf);
      s.wait = 26;
      s.events.push({ type: 'land' }, { type: 'crack', i: shelf });
      return;
    }
    if (s.h <= 0) {
      if (s.fallFrom < F.smash) {
        land(-1);
        s.wait = 26;
        s.events.push({ type: 'land' });
        return;
      }
      Object.assign(s, { h: 0, phase: 'broken', t: 0 });
      s.events.push({ type: 'smash' });
    }
    return;
  }

  // ── Trepar ──
  if (s.mv) {
    const m = s.mv;
    const k = w.holds[m.to];
    const u = ++m.t / m.n;
    const e = u * u * (3 - 2 * u);
    // En la cima y en las obleas la mano llega al borde; pararse viene después.
    s.a = wrap(m.a0 + wrap(holdA(k, m.a0) - m.a0) * e);
    s.h = m.h0 + (k.h - C.hand - m.h0) * e;
    if (m.t < m.n) return;
    s.mv = null;
    s.on = m.to;
    s.wait = C.wait;
    if (k.kind === 'cima') {
      s.phase = 'summit';
      s.t = 0;
      s.events.push({ type: 'summit' });
      return;
    }
    if (k.shelf !== undefined && s.cracks[k.shelf] < C.cracks) {
      land(k.shelf);
      s.wait = 12;
      s.events.push({ type: 'ledge' });
      return;
    }
    s.ledge = false;
    s.shelf = -1;
    s.t = 0;
    s.events.push({ type: 'grab' });
    if (k.kind === 'arandano' && s.loose[m.to] === undefined) {
      s.loose[m.to] = s.frame;
      s.events.push({ type: 'loose', i: m.to });
    }
    if (k.kind === 'banana') {
      Object.assign(s, { phase: 'jump', t: 0, vy: C.jump.bounce, jumpFrom: m.to, jumpH: s.h, on: -1 });
      s.events.push({ type: 'bounce' });
      return;
    }
  }
  if (s.ledge) s.grip = Math.min(1, s.grip + C.regen * dt);
  else if (w.holds[s.on]?.kind === 'palito') s.grip = Math.min(1, s.grip + C.stickRegen * dt);
  else s.grip -= C.drain * (s.t > C.tired ? 2 : 1) * dt;
  // EL RESBALÓN: cae hasta la oblea de más abajo.
  if (!s.slipped && !s.ledge && s.h >= C.slipAt * topY - C.hand) {
    const to = w.shelves.filter((k) => k.h < s.h - 0.05).pop()!;
    Object.assign(s, { slipped: true, slipFrom: s.h, slipTo: to.h, phase: 'slip', t: 0, on: -1, drops: [], a: holdA({ a: to.a, h: to.h, kind: 'oblea' }, s.a) });
    s.events.push({ type: 'slip' });
    return;
  }
  if (s.grip <= 0) {
    Object.assign(s, { grip: 0, phase: 'hang', t: 0, mash: 0 });
    s.events.push({ type: 'hang' });
    return;
  }
  if (s.wait > 0) s.wait--;
  const any = Math.abs(lr) > 0.1 || dy !== 0;
  s.target = any ? best(s, w, lr, dy, C.reach) : best(s, w, 0, 1, C.reach);
  // Lo que alcanzaría saltando (sólo si a mano no hay nada hacia arriba).
  s.leap = best(s, w, 0, 1, C.reach) >= 0 ? -1 : best(s, w, lr * 0.5, 1, 0.096, C.reach);
  if (inp.jump && s.wait <= 0) {
    Object.assign(s, { phase: 'jump', t: 0, vy: C.jump.v, jumpFrom: s.on, jumpH: s.h });
    s.grip = Math.max(0.02, s.grip - (s.ledge ? 0 : C.jumpCost));
    s.on = -1;
    s.events.push({ type: 'jump' });
    return;
  }
  if (s.ledge && Math.abs(lr) > 0.1 && dy === 0) {
    // De costado, sobre la oblea (o al pie de la torta), se camina.
    const c = s.shelf < 0 ? w.holds[w.main[0]].a : w.shelves[s.shelf].a;
    s.a = wrap(c + clamp(wrap(s.a + (lr * C.walk * dt) / radius(w, s.h) - c), -C.shelfHalf, C.shelfHalf));
    return;
  }
  if (!any || s.wait > 0) return;
  if (s.target < 0) {
    s.wait = 14;
    s.events.push({ type: 'none' });
    return;
  }
  s.grip = Math.max(0.01, s.grip - (s.ledge ? 0 : C.moveCost));
  seize(s.target, C.moveFrames);
  s.events.push({ type: 'reach' });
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
    if ((s.phase === 'climb' || s.phase === 'hang' || s.phase === 'jump') && near && h0 >= s.h && b.h <= s.h + 0.05) {
      b.done = true;
      s.grip = Math.max(0, s.grip - K.cost);
      s.events.push({ type: 'dropHit', i });
      // En el aire, o agarrado de algo flojo, lo voltea.
      if (s.phase === 'jump' || (s.on >= 0 && w.holds[s.on].kind === 'arandano')) return letGo(s);
      continue;
    }
    if (b.h < s.h - 0.25 || b.h < 0) b.done = true;
  }
  if (s.drops.length > 30) s.drops = s.drops.filter((b) => !b.done);
}
