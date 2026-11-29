/**
 * CORRIDA RANKEADA (plan R1–R2): los 3 rivales seguidos con el mismo chizito; perder uno la termina.
 * Puro y sin three.js: lo usan el juego (puntaje en vivo, grabar la repetición) y el servidor (`api/corrida.ts`, que re-simula
 * la repetición con el mismo motor y calcula el puntaje él mismo: lo que manda el navegador como puntaje no se cree nunca).
 */
import type { CreatureSnapshot } from '../types';
import { MAX_PIECES, MAX_STROKES } from '../limits';
import { aiInput, newAi } from './ai';
import { createMatch, stepMatch, type FightInput, type Match } from './engine';
import { fighterFromSnapshot, rivalFighter, type FighterModel } from './fighter';
import { AI_LEVELS, FIGHT } from './tuning';

/** Puntos (propuesta del plan, ajustable). */
export const SCORE = { base: 100, lifeMax: 100, sweep: 50, timeMax: 90, perfect: 100, complete: 1.25 } as const;

/** Cómo terminó cada round, visto desde el jugador. */
export interface RoundNote { result: 'W' | 'L' | 'D'; hp: number; secs: number; perfect: boolean }

/** Desglose de un rival ganado. */
export interface LevelScore { level: number; base: number; life: number; sweep: number; time: number; perfect: number; total: number }

/** TU CHIZITO tal como pelea (el mismo armado en el juego y en el servidor). */
export function playerModel(snap: CreatureSnapshot): FighterModel {
  const f = fighterFromSnapshot(snap, 'TU CHIZITO');
  // El poder de tu chizito: la NUBE DE QUESO (el polvito naranja de su cáscara).
  f.power = 'queso';
  return f;
}

/** Se le pasa la pelea después de cada `stepMatch`: anota cada round (vida, reloj, si recibió daño). */
export class ScoreTracker {
  rounds: RoundNote[] = [];
  private hurt = false;
  private hp: number = FIGHT.hp;
  constructor(private me: 0 | 1 = 0) {}
  feed(m: Match): void {
    for (const e of m.events) {
      if (e.type === 'round') this.hurt = false;
      if (e.type === 'roundEnd') {
        const f = m.f[this.me];
        this.rounds.push({ result: e.winner === 'draw' ? 'D' : e.winner === this.me ? 'W' : 'L', hp: f.hp, secs: Math.floor(m.timer / 60), perfect: !this.hurt });
      }
    }
    const hp = m.f[this.me].hp;
    if (hp < this.hp - 1e-9) this.hurt = true;
    this.hp = hp;
  }
}

/** Puntaje de un rival ganado (el último round anotado es el que lo definió). */
export function levelScore(level: number, rounds: RoundNote[]): LevelScore {
  const last = rounds[rounds.length - 1];
  const base = SCORE.base * level;
  const life = Math.min(SCORE.lifeMax, Math.round(Math.max(0, last?.hp ?? 0)));
  const sweep = rounds.some((r) => r.result === 'L') ? 0 : SCORE.sweep;
  const time = Math.min(SCORE.timeMax, last?.secs ?? 0);
  const perfect = SCORE.perfect * rounds.filter((r) => r.result === 'W' && r.perfect).length;
  return { level, base, life, sweep, time, perfect, total: base + life + sweep + time + perfect };
}

/** Total de la corrida: suma de los rivales ganados; los 3 = ×1,25. */
export function runTotal(levels: LevelScore[]): number {
  const sum = levels.reduce((s, l) => s + l.total, 0);
  return Math.round(levels.length >= AI_LEVELS.length ? sum * SCORE.complete : sum);
}

// ───────────────────────── Repetición ─────────────────────────

/** Un rival: semilla de su IA y las entradas del jugador cuadro a cuadro, guardadas SÓLO cuando cambian. */
export interface LevelReplay { level: number; seed: number; frames: number; changes: [number, FightInput][] }
export interface RunReplay { v: 1; snapshot: CreatureSnapshot; levels: LevelReplay[] }

/** Graba lo que se le pasa a `stepMatch` como entrada del jugador (una llamada por cuadro simulado). En el desafío, el par. */
export class InputRecorder<T = FightInput> {
  readonly rep: { level: number; seed: number; frames: number; changes: [number, T][] };
  private last = '';
  constructor(level: number, seed: number) {
    this.rep = { level, seed, frames: 0, changes: [] };
  }
  push(inp: T): void {
    const s = JSON.stringify(inp);
    if (s !== this.last) {
      this.rep.changes.push([this.rep.frames, JSON.parse(s) as T]);
      this.last = s;
    }
    this.rep.frames++;
  }
}

/** Topes de la repetición (anti-trampa: nada de repeticiones infinitas). */
export const REPLAY_LIMITS = { maxFrames: 60 * 60 * 8, maxChanges: 60 * 60 * 8 } as const;

export interface LevelResult { level: number; winner: 0 | 1 | null; rounds: RoundNote[]; score: LevelScore | null; hash: number }

/** Huella del estado final (para comparar la pelea en vivo con la re-simulada). */
export function matchHash(m: Match): number {
  let h = 2166136261;
  const mix = (v: number): void => {
    h = Math.imul(h ^ (Math.round(v * 1e6) | 0), 16777619);
  };
  mix(m.frame);
  mix(m.wins[0]);
  mix(m.wins[1]);
  for (const f of m.f) {
    mix(f.x);
    mix(f.y);
    mix(f.hp);
    mix(f.tilt);
  }
  return h >>> 0;
}

/** Vuelve a jugar un rival con el motor: mismas entradas + misma semilla = mismo resultado. */
export function simulateLevel(model: FighterModel, lr: LevelReplay): LevelResult {
  const m = createMatch([model, rivalFighter(lr.level)]);
  const ai = newAi(lr.seed, lr.level);
  const tr = new ScoreTracker(0);
  let k = 0;
  let cur: FightInput = { x: 0 };
  for (let i = 0; i < lr.frames && m.phase !== 'over'; i++) {
    while (k < lr.changes.length && lr.changes[k][0] <= i) cur = lr.changes[k++][1];
    stepMatch(m, [cur, aiInput(m, ai, 1)]);
    tr.feed(m);
  }
  return { level: lr.level, winner: m.winner, rounds: tr.rounds, score: m.winner === 0 ? levelScore(lr.level, tr.rounds) : null, hash: matchHash(m) };
}

export interface RunResult { levels: LevelResult[]; scores: LevelScore[]; total: number; complete: boolean }

/** Valida la forma de la repetición (viene de afuera) y la re-simula entera. Tira error si algo no cierra. */
export function simulateRun(rep: RunReplay): RunResult {
  if (!rep || rep.v !== 1 || !rep.snapshot || !Array.isArray(rep.levels)) throw new Error('repetición inválida');
  if (rep.levels.length < 1 || rep.levels.length > AI_LEVELS.length) throw new Error('cantidad de rivales inválida');
  const pcs = Array.isArray(rep.snapshot.pieces) ? rep.snapshot.pieces : [];
  const strokes = pcs.filter((p) => p.kind === 'stroke').length;
  if (!pcs.length || pcs.length - strokes > MAX_PIECES + 1 || strokes > MAX_STROKES) throw new Error('demasiadas piezas');
  const model = playerModel(rep.snapshot);
  const levels: LevelResult[] = [];
  const scores: LevelScore[] = [];
  for (const [i, lr] of rep.levels.entries()) {
    if (lr.level !== i + 1) throw new Error('los rivales van en orden desde el primero');
    if (!Number.isInteger(lr.seed) || !Number.isInteger(lr.frames) || lr.frames < 0 || lr.frames > REPLAY_LIMITS.maxFrames) throw new Error('rival con datos inválidos');
    if (!Array.isArray(lr.changes) || lr.changes.length > REPLAY_LIMITS.maxChanges) throw new Error('demasiadas entradas');
    const r = simulateLevel(model, lr);
    if (r.winner === null) throw new Error('la pelea no terminó');
    levels.push(r);
    if (!r.score) break;
    scores.push(r.score);
  }
  // Perder un rival termina la corrida: no puede haber rivales después de una derrota.
  if (levels.length < rep.levels.length) throw new Error('hay rivales después de perder');
  return { levels, scores, total: runTotal(scores), complete: scores.length === AI_LEVELS.length };
}

// ───────────────────────── Desafío contra un amigo (R4) ─────────────────────────

export interface DuelSide { snapshot: CreatureSnapshot; device: string; nick: string }
/** Pelea de la sala `room` número `gen`: los dos chizitos (el 0 es el que invitó) y los pares de entradas del lockstep. */
export interface DuelReplay { v: 1; room: string; gen: number; sides: [DuelSide, DuelSide]; inputs: { frames: number; changes: [number, [FightInput, FightInput]][] } }

/** Re-simula el desafío entero. Tira error si la forma no cierra o la pelea no terminó. */
export function simulateDuel(rep: DuelReplay): { winner: 0 | 1; hash: number } {
  if (!rep || rep.v !== 1 || !Array.isArray(rep.sides) || rep.sides.length !== 2 || !rep.inputs) throw new Error('desafío inválido');
  const { frames, changes } = rep.inputs;
  if (!Number.isInteger(frames) || frames < 0 || frames > REPLAY_LIMITS.maxFrames || !Array.isArray(changes) || changes.length > REPLAY_LIMITS.maxChanges) throw new Error('entradas inválidas');
  const m = createMatch([playerModel(rep.sides[0].snapshot), playerModel(rep.sides[1].snapshot)]);
  let k = 0;
  let cur: [FightInput, FightInput] = [{ x: 0 }, { x: 0 }];
  for (let i = 0; i < frames && m.phase !== 'over'; i++) {
    while (k < changes.length && changes[k][0] <= i) cur = changes[k++][1];
    stepMatch(m, cur);
  }
  if (m.winner === null) throw new Error('la pelea no terminó');
  return { winner: m.winner, hash: matchHash(m) };
}

// ───────────────────────── Semana ─────────────────────────

/** Semana del ranking: lunes 00:00 a domingo 23:59 de Argentina (UTC−3, sin horario de verano). Devuelve el lunes, AAAA-MM-DD. */
export function weekKey(ms = Date.now()): string {
  const d = new Date(ms - 3 * 3600e3);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = lunes
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow));
  return mon.toISOString().slice(0, 10);
}

/** Milisegundos hasta que cierra la semana (lunes 00:00 de Argentina). */
export function msToWeekEnd(ms = Date.now()): number {
  const mon = Date.parse(`${weekKey(ms)}T03:00:00Z`);
  return mon + 7 * 86400e3 - ms;
}
