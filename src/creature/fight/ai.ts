import type { FightInput, Match } from './engine';
import type { Quad } from '../zones';
import { AI_LEVELS, FIGHT, POWERS } from './tuning';
import { MOVES } from './moves';

/** Memoria del rival (determinista: azar con semilla). */
export interface AiMem {
  seed: number;
  level: number;
  /** Cuadros hasta poder reaccionar a lo que hace el otro. */
  react: number;
  /** Acción en curso y cuadros que le quedan. */
  doing: 'none' | 'guard' | 'retreat' | 'crouch' | 'step' | 'charge' | 'dash';
  /** Golpe cargado en curso: cuadrante que mantiene. */
  quad: Quad | null;
  /** Rivales con ataques propios: cuadros hasta la próxima decisión. */
  think: number;
  /** Hacia dónde va el paso de acomodarse (+1 adelante, −1 atrás). */
  stepDir: 1 | -1;
  left: number;
  seenStrike: boolean;
  wasAttack: boolean;
}

export const newAi = (seed = 1, level = 1): AiMem => ({ seed, level: Math.max(1, Math.min(AI_LEVELS.length, level)), react: 0, doing: 'none', quad: null, think: 0, stepDir: 1, left: 0, seenStrike: false, wasAttack: false });

/** Azar chico y determinista (mulberry32). */
function rnd(m: AiMem): number {
  m.seed = (m.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(m.seed ^ (m.seed >>> 15), 1 | m.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Cuadros que le faltan al golpe más lento que está cargando (0 = no carga nada). */
function windLeft(foe: Match['f'][number]): number {
  return foe.limbs.reduce((mx, q, k) => (q.phase === 'windup' ? Math.max(mx, (foe.model.limbs[k].rigid ? FIGHT.swing.windFrames : FIGHT.windMin) + q.charge - q.t) : mx), 0);
}

/**
 * Entrada del luchador `who` manejado por la máquina: se acerca hasta su alcance, pega con cadencia según el nivel, a veces se
 * guarda al ver venir un golpe (con tiempo de reacción), patea si el otro se agacha y se aleja un poco después de pegar.
 */
export function aiInput(s: Match, mem: AiMem, who: 0 | 1 = 1): FightInput {
  const L = AI_LEVELS[mem.level - 1];
  const me = s.f[who];
  const foe = s.f[1 - who];
  if (s.phase !== 'fight' || me.ko) return { x: 0 };
  const dx = foe.x - me.x;
  const dir: -1 | 1 = dx >= 0 ? 1 : -1;
  const near = Math.abs(dx);
  const reach = Math.max(0.02, ...me.model.limbs.filter((l) => l.role === 'arm').map((l) => l.reach + Math.max(0, l.pivot[0] * 0.5))) + 0.012;
  const foeStriking = foe.limbs.some((q) => q.phase === 'windup' || q.phase === 'strike');
  // Reacción: cuando el otro arranca un golpe, recién `reaction` cuadros después se puede guardar.
  // Si el otro aprieta siempre el mismo botón, lo ve venir: reacciona antes y se cubre casi siempre (y después contraataca).
  const readable = foe.repeat >= 1;
  // Rival con ataques propios frente a una carga LENTA: cubrirse no sirve (el mazazo pasa por arriba de la guardia); lo corta o
  // se corre (`rivalDecide`). Suelta la guardia que tuviera.
  const dodge = !!me.model.moves?.length && windLeft(foe) > 12;
  if (dodge && mem.doing === 'guard') mem.left = 0;
  if (foeStriking && !mem.seenStrike) {
    mem.seenStrike = true;
    mem.react = readable ? Math.max(3, Math.round(L.reaction * 0.45)) : L.reaction;
  }
  if (!foeStriking) mem.seenStrike = false;
  if (mem.react > 0) {
    mem.react--;
    const guardP = readable ? Math.min(0.8, Math.max(L.guard, 0.45 + 0.15 * foe.repeat)) : L.guard;
    if (mem.react === 0 && !dodge && foeStriking && near < reach * 1.8 && rnd(mem) < guardP) {
      mem.doing = 'guard';
      mem.left = 18 + Math.floor(rnd(mem) * 14);
    }
  }
  // Le leyó el ritmo (pega sin parar): se anticipa y espera el próximo golpe con la guardia arriba, para atajarlo y contraatacar.
  if (readable && !dodge && mem.left <= 0 && me.stun <= 0 && near < reach * 1.8 && rnd(mem) < (mem.level === 1 ? 0.14 : 0.18 + 0.05 * mem.level)) {
    mem.doing = 'guard';
    mem.left = 22 + Math.floor(rnd(mem) * 16);
  }
  // Le pegó a la guardia y quedó trabado: suelta la guardia y castiga (antes seguía cubierto y dejaba pasar la ventana).
  if (mem.doing === 'guard' && foe.lock > 4 && me.stun <= 0 && near < reach * 1.15 && rnd(mem) < 0.3 + 0.12 * mem.level) {
    if (me.model.moves?.length) {
      mem.doing = 'none';
      mem.left = 0;
      return rivalDecide(s, mem, who, near, dir);
    }
    mem.doing = 'none';
    mem.left = 0;
    return { x: 0, punch: true };
  }
  if (mem.left > 0) {
    mem.left--;
    if (mem.doing === 'guard') return { x: 0, guard: true };
    if (mem.doing === 'retreat') return { x: (-dir) as -1 | 1 };
    if (mem.doing === 'crouch') return { x: 0, down: true };
    if (mem.doing === 'step') return { x: (mem.stepDir * dir) as -1 | 1 };
    // Golpe cargado (nivel 2+): mantiene el botón; si le pegan, lo suelta.
    if (mem.doing === 'charge') return me.stun > 0 ? { x: 0, quadHeld: null } : { x: 0, quadHeld: mem.left > 0 ? mem.quad : null };
    // Pasito (nivel 2+): doble toque.
    if (mem.doing === 'dash') return { x: mem.left === 1 ? 0 : ((mem.stepDir * dir) as -1 | 1) };
  }
  mem.doing = 'none';
  // El poder, cuando conviene (cada uno con su lógica): raíces si el otro está parado en el piso, rodar o avalancha a media distancia con el otro en
  // el piso, lo que se tira (arbolitos, cáscaras) de lejos, reagruparse de lejos y con poca vida, queso de cerca. Con media barra usa el chico (sin apuro: puede
  // esperar el grande). Más nivel = lo usa mejor (con menos azar).
  const full = me.meter >= FIGHT.power.max;
  const k = full ? me.model.power : me.meter >= FIGHT.powerUse.half ? me.model.power2 : undefined;
  if (k && me.stun <= 0) {
    const good = k === 'raices' ? foe.grounded && foe.stun <= 0 && near < 0.2 : k === 'rodada' || k === 'avalancha' ? near > 0.05 && near < 0.22 && foe.grounded : k === 'rearme' ? me.hp < 70 && near > 0.08 : k === 'arbolitos' || k === 'cascaras' ? near > 0.06 : near < POWERS.queso.reach;
    if (good && rnd(mem) < (full ? 0.02 + 0.02 * mem.level : 0.0015 + 0.004 * mem.level)) return { x: 0, power: true };
  }
  const attackPrev = mem.wasAttack;
  mem.wasAttack = false;
  // Recién golpeado: al salir del aturdimiento decide enseguida (si no, bajo presión casi no jugaba: lo aporreaban sin respuesta).
  if (me.stun > 0) { mem.think = Math.min(mem.think, L.reaction >> 2); return { x: 0 }; }
  if (me.model.moves?.length) return rivalDecide(s, mem, who, near, dir);
  // El otro quedó trabado (pegó contra la guardia o pifió): es el momento de castigarlo.
  if (foe.lock > 4 && near < reach * 1.15 && rnd(mem) < 0.3 + 0.12 * mem.level) return { x: 0, punch: true };
  // Acaba de atajar: contraataca enseguida (la CONTRA pega más).
  if (me.counter > 0 && me.block <= 0 && near < reach * 1.2 && rnd(mem) < 0.35 + 0.15 * mem.level) return { x: 0, punch: true };
  // Desde el nivel 2 encadena: si acaba de acertar, a veces sigue con otra piña (o una patada) mientras dura el impulso.
  if (me.chain && rnd(mem) < L.chain) {
    const kick = me.legs.length >= 2 && rnd(mem) < 0.3;
    return { x: 0, punch: !kick, kick };
  }
  if (near > reach) {
    const jump = rnd(mem) < L.jump && near < reach * 3;
    return { x: dir, up: jump };
  }
  if (!attackPrev && rnd(mem) < L.aggression) {
    mem.wasAttack = true;
    // Desde el nivel 2 a veces carga el golpe (mantiene el botón 14–30 cuadros).
    const arm = me.arms.find((k) => !me.model.limbs[k].rigid);
    if (mem.level >= 2 && arm !== undefined && rnd(mem) < 0.25 + 0.1 * (mem.level - 2)) {
      mem.doing = 'charge';
      mem.quad = `${me.model.limbs[arm].side}A` as Quad;
      mem.left = 14 + Math.floor(rnd(mem) * 17);
      return { x: 0, quad: mem.quad, quadHeld: mem.quad };
    }
    const kick = me.legs.length > 0 && (foe.crouch > 0.5 || rnd(mem) < 0.22);
    if (rnd(mem) < L.retreat) {
      mem.doing = 'retreat';
      mem.left = 10 + Math.floor(rnd(mem) * 20);
    }
    return { x: 0, punch: !kick, kick };
  }
  // A veces se acomoda: un PASO decidido adelante o atrás (varios cuadros). Antes eran toques de un cuadro al azar que lo hacían
  // temblar en el lugar, como una marioneta.
  const r = rnd(mem);
  // Desde el nivel 2, a veces un pasito (adelante si está lejos, atrás si está encima).
  if (mem.level >= 2 && r < 0.008) {
    mem.doing = 'dash';
    mem.stepDir = near > reach * 0.8 ? 1 : -1;
    mem.left = 2;
    return { x: (mem.stepDir * dir) as -1 | 1 };
  }
  if (r < 0.025) {
    mem.doing = 'step';
    mem.stepDir = rnd(mem) < 0.6 ? 1 : -1;
    mem.left = 12 + Math.floor(rnd(mem) * 10);
  }
  return { x: 0 };
}

/**
 * Rivales con ataques propios: una máquina de estados que decide cada `think` cuadros (no una moneda por cuadro) entre atacar
 * (pesos por distancia y por vida), acercarse, esperar o alejarse; y castiga apenas el otro queda trabado.
 */
function rivalDecide(s: Match, mem: AiMem, who: 0 | 1, near: number, dir: -1 | 1): FightInput {
  const L = AI_LEVELS[mem.level - 1];
  const me = s.f[who];
  const foe = s.f[1 - who];
  const ids = me.model.moves!;
  const inReach = ids.filter((id) => MOVES[id].reach >= near && MOVES[id].hits.length > 0);
  // Lo lento se castiga (el peso es costo): si al otro le falta más para soltar que lo que tarda mi ataque más rápido, lo corto.
  const slow = windLeft(foe);
  // Revoleo de chupetín cargando (aguanta un golpe sin cortarse): no conviene meterse, mejor alejarse para que pifie y dé la vuelta.
  // Si lo revolea sin pausa (aporrea, `repeat`), eso no es una carga pensada: lo corta como a cualquier otra.
  const mashing = foe.repeat >= 1;
  if (slow > 0 && foe.swing && !mashing && near < 0.12 && rnd(mem) < L.cut * 2.5) {
    mem.doing = 'retreat';
    mem.left = Math.min(slow + 8, 26);
    return { x: (-dir) as -1 | 1 };
  }
  // (Al chupetín no lo corta: se aleja, arriba. Cortarlo siempre lo hacía inútil: "no puedo golpear con el chupetín".)
  if (slow > 0 && (!foe.swing || mashing) && inReach.length && rnd(mem) < L.cut) {
    const fast = inReach.reduce((a, b) => (MOVES[a].hits[0].from <= MOVES[b].hits[0].from ? a : b));
    if (slow > MOVES[fast].hits[0].from + 2) return { x: 0, move: fast };
  }
  // Carga algo lento y no llego a cortarlo: un paso atrás para que pifie (pifiar con peso deja muy trabado).
  if (slow > 14 && !inReach.length && near < 0.1 && rnd(mem) < L.cut * 2) {
    mem.doing = 'retreat';
    mem.left = Math.min(slow, 18);
    return { x: (-dir) as -1 | 1 };
  }
  // Pifió y quedó trabado lejos: entrar a castigar.
  if (foe.lock > 12 && !inReach.length && near < 0.12) return { x: dir };
  // El otro ya está cargando cerca: arrancar un ataque ahora es comerse el golpe a mitad de camino; mejor cubrirse.
  const foeWinding = foe.limbs.some((q) => q.phase === 'windup' || q.phase === 'strike');
  if (foeWinding && near < 0.085 && rnd(mem) < 0.06 + 0.04 * mem.level + (foe.repeat >= 1 ? 0.25 : 0)) {
    mem.doing = 'guard';
    mem.left = 16 + Math.floor(rnd(mem) * 12);
    return { x: 0, guard: true };
  }
  // Castigo: el otro pifió o le pegó a la guardia → el ataque más rápido que llegue.
  if (foe.lock > 4 && inReach.length && rnd(mem) < 0.2 + 0.1 * mem.level + (foe.repeat >= 1 && mem.level >= 2 ? 0.3 : 0)) {
    const fast = inReach.reduce((a, b) => (MOVES[a].hits[0].from <= MOVES[b].hits[0].from ? a : b));
    return { x: 0, move: fast };
  }
  if (mem.think > 0) {
    mem.think--;
    return { x: 0 };
  }
  // El huevo (rápido) decide el doble de seguido.
  mem.think = (L.think + Math.floor(rnd(mem) * L.think)) >> (me.model.jelly ? 1 : 0);
  // Fase: con poca vida se juega el todo por el todo (ataca más).
  const angry = me.hp < 45 ? 0.15 : 0;
  const band = near < 0.06 ? 0 : near < 0.1 ? 1 : 2;
  // Si el otro pega sin pausa (ritmo leído), contesta más: no se queda mirando.
  if (rnd(mem) < 0.35 + 0.07 * mem.level + angry + (foe.repeat >= 1 ? 0.3 : 0)) {
    const pool = ids.filter((id) => MOVES[id].w[band] > 0 && MOVES[id].reach >= near * 0.85);
    if (pool.length) {
      let r = rnd(mem) * pool.reduce((a, id) => a + MOVES[id].w[band], 0);
      for (const id of pool) if ((r -= MOVES[id].w[band]) <= 0) return { x: 0, move: id };
    }
  }
  const best = Math.max(...ids.map((id) => MOVES[id].reach));
  mem.doing = 'step';
  mem.stepDir = near > best * 0.8 ? 1 : near < 0.035 || rnd(mem) < 0.25 ? -1 : 1;
  mem.left = 8 + Math.floor(rnd(mem) * 12);
  if (rnd(mem) < 0.3) { mem.doing = 'none'; return { x: 0 }; }
  return { x: (mem.stepDir * dir) as -1 | 1 };
}
