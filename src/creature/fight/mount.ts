import * as THREE from 'three';
import type { AudioManager, SoundId } from '../../audio/AudioManager';
import { Crumbs } from '../../fx/Crumbs';
import type { InteractionController } from '../../interaction/InteractionController';
import type { Picker } from '../../interaction/Picker';
import type { AssetRegistry } from '../../assets/AssetRegistry';
import { clonePieces } from '../../commands/CommandStack';
import { CONFIG } from '../../config';
import { poseFromData } from '../../interaction/attach';
import { fromCreatureFile } from '../../persistence/CreatureFile';
import { markHero } from '../../render/ContactShadow';
import type { PieceRegistry } from '../../pieces/PieceRegistry';
import type { CameraRig } from '../../render/CameraRig';
import type { Stage } from '../../render/Stage';
import { BUILDER_FACE, Construction, DEFAULT_COMBAT_UP } from '../../model/Construction';
import { resolveSnapshot } from '../resolve';
import { createBrocoli, loadBroccoliParts } from './brocoli';
import { aiInput, newAi, type AiMem } from './ai';
import { createMatch, stepMatch, type FightEvent, type FightInput, type Match } from './engine';
import { rivalFighter, type FighterModel } from './fighter';
import { InputRecorder, levelScore, matchHash, playerModel, runTotal, ScoreTracker, weekKey, type DuelReplay, type LevelScore, type RunReplay } from './run';
import { deviceId, mountRanking, nickname, submitDuel, submitRun } from './ranking';
import type { CreatureSnapshot } from '../types';
import { FightHud, type MenuAction } from './hud';
import { blendPose, creatureView, rivalView, type FighterView, type RenderPose } from './render';
import { createEgg, createQuinoa, looseGrains } from './rivals3d';
import { FightFx } from './fx';
import { enterFightSet, GROUND, prewarmFight, type FightSet } from './stage';
import { AI_LEVELS, FIGHT, POWERS } from './tuning';
import { hashMatch, Lockstep, newRoom, openLink, packMatch, unpackMatch, type Link, type NetMsg } from './net';
import { makeCandle, Presentation, SONG_CUES } from './present';
import { inkFrame } from './ink';
import { Efk } from './efk';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quad } from '../zones';

/** Lo que el juego deja en `window.__chizito`: la MISMA escena, cámara y criatura del constructor. */
export interface Game {
  stage: Stage;
  pivot: THREE.Group;
  rig: CameraRig;
  construction: Construction;
  interaction: Pick<InteractionController, 'enabled' | 'hideFront' | 'showFront' | 'steer' | 'feet' | 'gesturing' | 'drawing' | 'holdingType' | 'finishDrawing'>;
  picker: Picker;
  audio: AudioManager;
  assets: AssetRegistry;
  persistence: { toJSON(): string };
  /** Sombras suaves del constructor (la de los recipientes y la del chizito): en la pelea se esconden. */
  bowlShadow?: { decal: THREE.Object3D };
  contactShadow?: { decal: THREE.Object3D };
}

export interface FightController {
  open(): Promise<void>;
  close(): void;
  isOpen(): boolean;
  match(): Match | null;
  model(): FighterModel | null;
  /** Para pruebas: avanza `frames` pasos (el rival juega con su IA). No dibuja: el juego renderiza. */
  advance(frames: number, input?: FightInput | ((frame: number) => FightInput)): void;
  restart(level?: number): void;
  paused(): boolean;
  /** Para pruebas: la última corrida terminada (repetición, puntaje y huella del estado final de cada rival). */
  lastRun(): { replay: RunReplay; total: number; hashes: number[] } | null;
  /** Deja la pelea lista de antemano (lo hace solo en ratos libres; expuesto para medir). */
  warm(): Promise<void>;
  destroy(): void;
  /** La historia (aventura): se llama UNA vez al salir; `won` = le ganó al último rival. Con esto puesto, el final dice "Seguir". */
  onClose: ((won: boolean) => void) | null;
  /** Justo antes de empezar a abrirse (la pelea guarda y apaga las luces que encuentra: tienen que ser las de siempre). */
  onOpen: (() => void) | null;
}

declare global {
  interface Window {
    __fight?: FightController;
  }
}

const btnCss = `
/* Todos los botones, arriba a la derecha: abajo tapaban aceitunas y espaditas en ventanas bajas. */
#cf-btn{position:fixed;right:24px;top:22px;z-index:41;display:flex;align-items:center;gap:10px;border:0;border-radius:18px;padding:13px 24px 12px 18px;cursor:pointer;
  font:400 21px/1 var(--display);letter-spacing:.04em;color:#0d1024;background:linear-gradient(#fff7a8,#ffd23f 50%,#ff9f1c);
  box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024,0 18px 36px rgba(13,16,36,.35);transition:transform .12s,filter .15s;animation:cfb 2.4s ease-in-out infinite}
#cf-btn:hover{transform:translateY(-3px) scale(1.03);filter:brightness(1.08)}
#cf-btn:active{transform:translateY(2px)}
#cf-btn svg{width:26px;height:26px}
#cf-btn[hidden]{display:none}
#cf-vs{position:fixed;right:24px;top:98px;z-index:41;border:0;border-radius:14px;padding:11px 16px 10px;cursor:pointer;font:800 14px/1 var(--text);letter-spacing:.04em;color:#0d1024;background:#fff;box-shadow:0 0 0 3px #0d1024,0 5px 0 3px #0d1024;transition:transform .12s}
#cf-vs:hover{transform:translateY(-2px)}#cf-vs[hidden]{display:none}
#cf-room{position:fixed;right:22px;top:154px;z-index:41;width:300px;padding:14px 16px;border-radius:16px;background:#fff8ee;color:#0d1024;font:700 14px/1.35 var(--text);box-shadow:0 0 0 3px #0d1024,0 10px 30px rgba(13,16,36,.3)}
#cf-room[hidden]{display:none}#cf-room b{display:block;font:400 17px/1.1 var(--display);margin-bottom:6px;color:#e2231a}
#cf-room input{width:100%;box-sizing:border-box;margin:8px 0 6px;padding:7px 8px;border:2px solid #0d1024;border-radius:8px;font:600 12px/1 ui-monospace,monospace;background:#fff}
#cf-room button{border:0;border-radius:9px;padding:7px 12px;margin-right:6px;cursor:pointer;font:800 13px/1 var(--text);background:#ffd23f;color:#0d1024;box-shadow:0 0 0 2px #0d1024}
#cf-room button.alt{background:#fff}#cf-black{position:fixed;inset:0;z-index:30;background:#000;opacity:0;pointer-events:none}#cf-nag{position:fixed;right:24px;top:92px;z-index:42;max-width:300px;padding:12px 16px;border-radius:16px;background:#fff8ee;color:#b3121f;font:800 17px/1.25 var(--text);box-shadow:0 10px 28px rgba(120,40,40,.28),inset 0 0 0 2px #e8352b;pointer-events:none;opacity:0;transform:translateY(-10px) scale(.9);transform-origin:90% 0;transition:opacity .25s,transform .35s cubic-bezier(.2,1.6,.4,1)}#cf-nag:after{content:'';position:absolute;right:46px;top:-9px;border:9px solid transparent;border-top:0;border-bottom-color:#fff8ee}#cf-nag.on{opacity:1;transform:none}
@keyframes cfb{0%,100%{box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024,0 18px 36px rgba(13,16,36,.35)}50%{box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024,0 18px 44px rgba(255,159,28,.6)}}
`;
const SWORDS = `<svg viewBox="0 0 24 24" fill="none" stroke="#0d1024" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6M16 16l4 4M19 21l2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/><path d="m5 14 4 4M7 17l-3 3M3 19l2 2"/></svg>`;

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyQ', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyJ', 'KeyX', 'KeyK', 'KeyC', 'KeyL', 'KeyR', 'KeyE', 'KeyV', 'Escape', 'Enter', 'Space']);

const poseOf = (f: Match['f'][number]): RenderPose => ({ x: f.x, y: f.y, tilt: f.tilt, facing: f.facing, yaw: f.yaw, roll: f.roll, qs: f.limbs.map((s) => [...s.q] as RenderPose['qs'][number]), broken: [...f.broken], st: [...f.st], power: f.pw?.kind ?? null, hp: f.hp, mv: f.mv?.id ?? null, mvT: f.mv?.t ?? 0, guard: f.guard, block: f.block > 0 ? 1 : 0 });

/**
 * La pelea en LA MISMA mesa donde se arma la criatura: la cámara pasa a una vista lateral que sigue y encuadra a los dos, y tu
 * criatura (con todas sus piezas reales) pelea contra el brócoli. Botón "⚔ PELEAR" abajo a la derecha.
 */
export function mountFight(deps: { pieces: PieceRegistry; game: () => Game; host?: HTMLElement }): FightController {
  const host = deps.host ?? document.body;
  const st = document.createElement('style');
  st.textContent = btnCss;
  document.head.appendChild(st);
  const btn = document.createElement('button');
  btn.id = 'cf-btn';
  btn.innerHTML = `${SWORDS}PELEAR`;
  btn.title = 'Pelear con tu chizito';
  host.append(btn);
  const hud = new FightHud(host);

  const game = deps.game;
  let open = false;
  let paused = false;
  let m: Match | null = null;
  let model: FighterModel | null = null;
  let views: [FighterView, FighterView] | null = null;
  let prev: [RenderPose, RenderPose] | null = null;
  let cur: [RenderPose, RenderPose] | null = null;
  let acc = 0;
  // ?nivel=2 o 3 arranca contra ese rival (para probarlo sin ganar los anteriores).
  const startLevel = Math.min(AI_LEVELS.length, Math.max(1, Number(new URLSearchParams(location.search).get('nivel') ?? 1) || 1));
  let level = startLevel;
  let ai: AiMem = newAi(1, 1);
  /** La hinchada hace la ola UNA vez por pelea (con el primer golpe fuerte de tu chizito). */
  let waved = false;
  // ── Pelea contra un amigo (O1): sala por link. `me` = qué luchador soy (0 el que invitó, 1 el invitado). ──
  interface Side { file: string; model: FighterModel; snap?: CreatureSnapshot; device?: string; nick?: string | null }
  let vs: { room: string; me: 0 | 1; link: Link | null; mine: Side | null; theirs: Side | null; ls: Lockstep | null; gen: number; other: THREE.Group | null; sums: [Map<number, number>, Map<number, number>]; epoch: number; fix: { n: number; e: number; s: string } | null; wait: number } | null = null;
  const me = (): 0 | 1 => vs?.me ?? 0;
  /** Nivel del rival que está dibujado (si cambia el nivel, se rearma su modelo 3D). */
  let viewLevel = 0;
  let rivalParts: Awaited<ReturnType<typeof loadBroccoliParts>> | null = null;
  let seed = 1;
  // ── CORRIDA RANKEADA (run.ts): los 3 rivales seguidos desde el primero; se graba la repetición para el ranking. ──
  let mySnap: CreatureSnapshot | null = null;
  /** Desafío rankeado contra un amigo (R4): los pares de entradas de la pelea (null si se desincronizó). */
  let duel: InputRecorder<[FightInput, FightInput]> | null = null;
  let lastRun: { replay: RunReplay; total: number; hashes: number[] } | null = null;
  let run: { replay: RunReplay; scores: LevelScore[]; hashes: number[]; rec: InputRecorder | null; tr: ScoreTracker | null } | null = null;
  let z0 = 0;
  const keys = new Set<string>();
  const edges = new Set<string>();
  const hidden: HTMLElement[] = [];
  let saved: { pos: THREE.Vector3; quat: THREE.Quaternion; focal: number; enabled: boolean } | null = null;
  let shake = 0;
  /** Aberración cromática de impacto (0..1): golpe pesado y poder; se apaga en ~0,3 s. */
  let aber = 0;
  let whiffN = 0;
  let lastCry = -99;
  let lastShout = -999;
  let shoutN = 0;
  let lastHint = -999;
  let fightT = 0;
  let level2 = 0;
  let perfN = 0;
  let perfAcc = 0;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camInit = false;
  // ── Presentación de los luchadores (con los MISMOS modelos del juego), antes del round 1. Se saltea con cualquier tecla. ──
  let present: Presentation | null = null;
  const wantsPresent = (): boolean => {
    const q = new URLSearchParams(location.search);
    return !q.has('capture') || q.has('presentacion');
  };
  let crumbs: [Crumbs, Crumbs] | null = null;
  /** Migas de los escudos (papita, nacho). */
  let chips: Crumbs | null = null;
  // Efectos de golpe en 3D (G3, fx.ts): se crean al abrir la pelea.
  let pfx: FightFx | null = null;
  /** Effekseer: el estallido de los golpes fuertes (null mientras baja, o si no se pudo). */
  let efk: Efk | null = null;
  let efkReady: Promise<void> | null = null;
  const loadEfk = (): Promise<void> => (efkReady ??= Efk.load(game().stage.renderer, game().stage.camera).then((e) => void (efk = e), (err) => console.warn('[pelea] sin Effekseer', err)));
  const stars: THREE.Mesh[] = [];
  const starGeo = new THREE.OctahedronGeometry(0.0022, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });

  // ── Entrada ──
  const held = (...c: string[]): boolean => c.some((k) => keys.has(k));
  const took = (...c: string[]): boolean => c.some((k) => edges.has(k));
  const readInput = (): FightInput => {
    const x = ((held('ArrowRight') ? 1 : 0) - (held('ArrowLeft') ? 1 : 0)) as -1 | 0 | 1;
    // Un botón por cuadrante del chizito (como se armó, de frente): Q W brazos izq/der, A S piernas izq/der, D guardia. Las
    // flechas mueven. Z/X/C (o J/K/L) quedan como atajo: cualquier brazo, cualquier pierna, guardia.
    const quad: Quad | undefined = took('KeyQ') ? 'LA' : took('KeyW') ? 'RA' : took('KeyA') ? 'LL' : took('KeyS') ? 'RL' : undefined;
    if (quad) hud.padHit(quad);
    // Si la tecla no puede hacer nada, se dice por qué (si no, parece que el juego no respondió).
    const f = m?.f[me()];
    if (f && m!.phase === 'fight' && (quad || took('KeyZ', 'KeyJ', 'KeyX', 'KeyK')) && m!.frame - lastHint > 50) {
      const role = quad ? (quad[1] === 'A' ? 'arm' : 'leg') : took('KeyX', 'KeyK') ? 'leg' : 'arm';
      const has = f.model.limbs.some((l) => l.role === role && (!quad || l.side === quad[0]));
      const heavyOnly = f.rooted > 0 && (role === 'leg' || !f.model.limbs.some((l) => l.role === 'arm' && (!quad || l.side === quad[0]) && !l.rigid && l.kind !== 'heavy'));
      const why = has && heavyOnly
        ? '¡ATADO! SÓLO PEGAN LOS BRAZOS LIVIANOS'
        : !has
        ? `NO HAY ${role === 'arm' ? 'BRAZO' : 'PIERNA'}${!quad ? '' : role === 'arm' ? (quad[0] === 'L' ? ' IZQUIERDO' : ' DERECHO') : quad[0] === 'L' ? ' IZQUIERDA' : ' DERECHA'}`
        : null;
      if (why) {
        lastHint = m!.frame;
        hud.popup(f.x, f.y + 0.07, why, '', 'hint');
      }
    }
    // E: el poder (solo con la barra llena; si no, se avisa cuánto falta).
    const power = took('KeyE');
    if (power && f && m!.phase === 'fight' && f.meter < FIGHT.power.max && m!.frame - lastHint > 30) {
      lastHint = m!.frame;
      hud.popup(f.x, f.y + 0.07, `PODER AL ${Math.floor(f.meter)} %`, '', 'hint');
    }
    const inp: FightInput = { x, up: took('ArrowUp', 'Space'), down: held('ArrowDown'), punch: took('KeyZ', 'KeyJ'), kick: took('KeyX', 'KeyK'), guard: held('KeyD', 'KeyC', 'KeyL'), quad, power, quadHeld: held('KeyQ') ? 'LA' : held('KeyW') ? 'RA' : held('KeyA') ? 'LL' : held('KeyS') ? 'RL' : null };
    edges.clear();
    return inp;
  };

  // ── Efectos ──
  /** Punto del plano de la pelea (y del motor) en el mundo: el piso es la tabla. */
  const P3 = (x: number, y: number, dz = 0.008): THREE.Vector3 => new THREE.Vector3(x, y + GROUND, z0 + dz);
  // Granos sueltos de la quinoa (T8): saltan al reventarla, quedan en la tabla y vuelven volando cuando los reabsorbe.
  const LOOSE_MAX = 900;
  let loose: THREE.InstancedMesh | null = null;
  // st: 0 vuela, 1 quieto en la tabla, 2 vuelve directo, 3 se va de la tabla, 4 TORBELLINO (gira en espiral hacia la quinoa: a, r, h).
  const lg: { pile: number; who: 0 | 1; p: THREE.Vector3; v: THREE.Vector3; st: 0 | 1 | 2 | 3 | 4 | 5; t: number; s: number; a?: number; r?: number; h?: number; o?: THREE.Vector3 }[] = [];
  const lgM = new THREE.Matrix4();
  const lgQ = new THREE.Quaternion();
  const lgS = new THREE.Vector3();
  const spawnGrains = (who: 0 | 1, at: [number, number], x: number, n: number, pile: number): void => {
    if (!loose) {
      loose = looseGrains(LOOSE_MAX);
      game().stage.scene.add(loose);
    }
    const k = Math.min(n * 5, LOOSE_MAX - lg.length);
    for (let i = 0; i < k; i++) {
      const r = Math.random;
      lg.push({ pile, who, p: P3(at[0], at[1], 0.004 + r() * 0.01), v: new THREE.Vector3((x - at[0]) * 2.2 + (r() - 0.5) * 0.1, 0.25 + r() * 0.25, (r() - 0.5) * 0.08), st: 0, t: 0, s: 0.0007 + r() * 0.0004 });
    }
  };
  const updateGrains = (dt: number): void => {
    if (!loose) return;
    for (let i = lg.length - 1; i >= 0; i--) {
      const g = lg[i];
      g.t += dt;
      if (g.st === 0 || g.st === 3) {
        g.v.y -= 2.4 * dt;
        g.p.addScaledVector(g.v, dt);
        if (g.st === 0 && g.p.y < GROUND + g.s * 0.6) {
          g.p.y = GROUND + g.s * 0.6;
          if (Math.abs(g.v.y) > 0.15) g.v.set(g.v.x * 0.4, -g.v.y * 0.3, g.v.z * 0.4);
          else g.st = 1;
        }
        if (g.st === 3 && g.t > 1.2) lg.splice(i, 1);
      } else if (g.st === 4) {
        // Torbellino POR LA TABLA (2026-11-28, "tira partículas al aire pero no se ve que se juntan con su cuerpo"): los granos
        // corren al ras de la madera en espiral, como arena que se escurre, cada vez más rápido al acercarse; al llegar a los pies
        // TREPAN por el cuerpo y se pegan.
        const f = m?.f[g.who];
        if (!f) { lg.splice(i, 1); continue; }
        g.r! -= dt * (0.035 + 0.07 * (0.14 - g.r!) / 0.14);
        g.a! += dt * (2.2 + 0.05 / Math.max(0.01, g.r!));
        g.p.copy(P3(f.x + Math.cos(g.a!) * g.r!, g.s * 0.6, Math.sin(g.a!) * g.r! * 0.7));
        if (g.r! < 0.03) {
          // Adónde se pega: del lado por donde llega, a una altura al azar del cuerpo (los primeros abajo, después más arriba).
          g.h = -0.9 + Math.random() * 1.5;
          g.st = 5;
          g.t = 0;
        }
      } else if (g.st === 5) {
        // Trepa por la superficie (elipsoide del cuerpo) desde los pies hasta su lugar, se queda pegado y se hunde.
        const f = m?.f[g.who];
        if (!f || g.t > 1.3) { lg.splice(i, 1); continue; }
        const k = Math.min(1, g.t / 0.45);
        const e = 1 - (1 - k) * (1 - k);
        const yy = Math.min(0.8, g.h!);
        const w = Math.sqrt(Math.max(0, 1 - yy * yy));
        g.a! += dt * 1.5 * (1 - k);
        // Medidas reales del cuerpo (centro en f.y; antes 4 cm más arriba: se armaba en la cabeza, flotando). Sube desde la
        // tabla, junto a los pies, hasta su lugar en la superficie.
        const b0 = f.model.body[0];
        const R = b0.r + 0.001;
        const H = Math.max(Math.abs(b0.a[1]), Math.abs(b0.b[1])) + R;
        const rr = 0.03 + (R * w - 0.03) * e;
        g.p.copy(P3(f.x + Math.cos(g.a!) * rr, g.s * 0.6 + (f.y + yy * H - g.s * 0.6) * e, Math.sin(g.a!) * rr * (0.7 + 0.3 * e)));
        if (g.t > 0.9) g.s *= 0.88;
      } else if (g.st === 2) {
        const f = m?.f[g.who];
        const to = f ? P3(f.x, f.y, 0) : g.p;
        g.p.lerp(to, Math.min(1, dt * 7));
        if (g.p.distanceTo(to) < 0.004) lg.splice(i, 1);
      }
    }
    lg.forEach((g, i) => loose!.setMatrixAt(i, lgM.compose(g.p, lgQ, lgS.setScalar(g.s))));
    loose.count = lg.length;
    loose.instanceMatrix.needsUpdate = true;
  };
  const project = (x: number, y: number): [number, number] | null => {
    const v = P3(x, y).project(game().stage.camera);
    if (v.z > 1) return null;
    return [((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight];
  };
  const fxOn = (): FightFx => (pfx ??= new FightFx(game().stage.scene, GROUND + 0.0008));
  // Luz de impacto: la PointLight de la vela (siempre en la arena: no cambia la cantidad de luces) se prende 3 cuadros.
  let flashN = 0;
  const flashAt = new THREE.Vector3();
  const burst = (at: THREE.Vector3, n: number, power: number, dir = 0): void => {
    fxOn().impact(at, power * Math.max(0.5, n / 12), n <= 6, dir);
    if (n > 6) { flashN = 3; flashAt.copy(at).add(new THREE.Vector3(0, 0.01, 0.02)); }
  };
  const ring = (at: THREE.Vector3, size: number, color: number): void => fxOn().ring(at, size, color);
  const sparks = (at: THREE.Vector3, n: number, color: number, speed: number, up = 0.05, size = 0.004): void => fxOn().sparks(at, n, color, speed, up, size);
  /** El color de cada poder (aura al cargar, estallido al soltar). */
  const POWER_COLOR: Record<string, number> = { queso: 0xff9424, olor: 0xb5c83a, nube: 0xff9424, trompo: 0xffd23f, arbolitos: 0x6cc23a, raices: 0xb08850, cascaras: 0xfff3d6, rodada: 0xfff3d6, rearme: 0xf0dfb0, avalancha: 0xe6d3a0 };
  const cloud = (at: THREE.Vector3, n: number, color: number, size: number, spread: number, rise: number, dir = 0): void => fxOn().puff(at, n, color, size, spread, rise, dir);
  /** Granos de quinoa en el aire (los de la METRALLA): uno por proyectil del motor. */
  const grainGeo = new THREE.SphereGeometry(1, 7, 5).scale(1, 0.6, 1);
  const grainMats = ['#ebdfc3', '#93412e', '#2b2522', '#e3d3b0'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
  const paintGeo = (g: THREE.BufferGeometry, hex: string): void => {
    const c = new THREE.Color(hex);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  };
  // Ramito de brócoli de verdad: copa grumosa (varias bolitas verdes) sobre un tronquito claro. Medidas en radios de la bala.
  const floretGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const stem = new THREE.CylinderGeometry(0.28, 0.4, 1.3, 7);
    stem.translate(0, -0.55, 0);
    paintGeo(stem, '#a9c97a');
    parts.push(stem);
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4;
      const r = k === 0 ? 0 : 0.42;
      const b = new THREE.IcosahedronGeometry(k === 0 ? 0.55 : 0.42, 1);
      const pos = b.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setXYZ(n, pos.getX(n) * (1 + 0.12 * Math.sin(n * 2.3)), pos.getY(n) * (1 + 0.12 * Math.cos(n * 1.7)), pos.getZ(n));
      b.translate(Math.cos(a) * r, 0.35 + (k === 0 ? 0.25 : 0), Math.sin(a) * r);
      paintGeo(b, k % 2 ? '#3d7a22' : '#2f6a1a');
      parts.push(b);
    }
    const g = mergeGeometries(parts.map((x) => x.toNonIndexed()))!;
    g.computeVertexNormals();
    return g;
  })();
  const floretMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  // Cáscara de huevo: un pedazo curvo de esfera, blanco por fuera y apenas más crema por dentro; se ve de lejos.
  const shellGeo = new THREE.SphereGeometry(1, 12, 8, 0, 1.9, 0, 1.3);
  const shellMat = new THREE.MeshStandardMaterial({ color: '#fbf7ee', roughness: 0.4, side: THREE.DoubleSide, emissive: '#fff6e0', emissiveIntensity: 0.12 });
  const GRAIN_COLS = ['#ebdfc3', '#e3d3b0', '#93412e', '#2b2522', '#f1e6cc'];
  /** TSUNAMI: cientos de granos formando una ola que se enrosca hacia adelante (marco: x hacia donde avanza, y arriba). */
  const waveMesh = (H: number): THREE.InstancedMesh => {
    const N = 1600;
    const im = new THREE.InstancedMesh(grainGeo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), N);
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    let seed = 7;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      const s = rnd();
      const z = (rnd() - 0.5) * 0.09;
      // Perfil: sube desde atrás, cresta adelante que se curva hacia el frente (la ola rompe).
      const y = H * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.15)), 0.8) * (0.55 + 0.45 * rnd());
      const curl = s > 0.6 ? (s - 0.6) / 0.4 : 0;
      const x = -0.05 + 0.06 * s + curl * curl * H * 0.5 * (y / H);
      q.setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6));
      const sc = 0.0011 + rnd() * 0.0008;
      mtx.compose(new THREE.Vector3(x, y, z * (1 - 0.4 * (y / H))), q, new THREE.Vector3(sc, sc, sc));
      im.setMatrixAt(i, mtx);
      im.setColorAt(i, c.set(GRAIN_COLS[i % GRAIN_COLS.length]));
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    return im;
  };
  const shotMeshes = new Map<number, THREE.Object3D>();
  const syncShots = (): void => {
    const live = new Set<number>();
    for (const sh of m?.shots ?? []) {
      live.add(sh.id);
      let g = shotMeshes.get(sh.id);
      if (!g) {
        if (sh.kind === 'avalancha') {
          g = waveMesh(POWERS.avalancha.h);
          g.userData.wave = true;
          g.userData.age = 0;
        } else {
          g = sh.kind === 'arbolitos' ? new THREE.Mesh(floretGeo, floretMat) : sh.kind === 'cascaras' ? new THREE.Mesh(shellGeo, shellMat) : new THREE.Mesh(grainGeo, grainMats[sh.id % grainMats.length]);
          g.scale.setScalar(sh.r * (sh.kind === 'arbolitos' ? 1.4 : sh.kind === 'cascaras' ? 1.5 : 1.3));
          g.rotation.set(sh.id * 1.3, sh.id * 0.7, 0);
        }
        g.castShadow = true;
        game().stage.scene.add(g);
        shotMeshes.set(sh.id, g);
      }
      if (g.userData.wave) {
        // La ola nace chiquita, crece, ondula y avanza mirando hacia donde va, levantando polvo y granos.
        g.userData.age += 1;
        const grow = Math.min(1, g.userData.age / 14);
        g.position.copy(P3(sh.x, 0, 0));
        g.scale.set(Math.sign(sh.vx) || 1, grow * (0.9 + 0.1 * Math.sin(g.userData.age * 0.5)), 1);
        if (g.userData.age % 2 === 0) cloud(P3(sh.x - Math.sign(sh.vx) * 0.02, 0.004), 2, 0xd9c9a0, 0.008, 0.03, 0.02);
        if (g.userData.age % 3 === 0) sparks(P3(sh.x + Math.sign(sh.vx) * 0.006, POWERS.avalancha.h * grow), 2, 0xf0e2bd, 0.12, 0.08, 0.003);
        continue;
      }
      g.position.copy(P3(sh.x, sh.y, 0.004));
      // Estelas para que se vean volar: las cascaritas dejan un brillo blanco; los arbolitos, hojitas.
      if (sh.kind === 'cascaras' && (sh.id + (m?.frame ?? 0)) % 2 === 0) sparks(g.position, 1, 0xfff6e0, 0.01, 0, 0.004);
      if (sh.kind === 'arbolitos' && (sh.id + (m?.frame ?? 0)) % 6 === 0) cloud(g.position, 1, 0x4f8f2a, 0.002, 0.004, 0.004);
      if (sh.kind === 'arbolitos') {
        // Cae como una hoja: se mece (inclinado hacia donde va) y gira apenas sobre su tallo.
        g.rotation.z = -sh.vx * 14;
        g.rotation.y += 0.02;
      } else {
        g.rotation.x += sh.kind === 'cascaras' ? 0.25 : 0.4;
        g.rotation.z += 0.3;
      }
    }
    for (const [id, g] of shotMeshes) if (!live.has(id)) {
      // Un ramito que llega a la tabla suelta unas hojitas.
      if ((g as THREE.Mesh).geometry === floretGeo && g.position.y < GROUND + 0.006) cloud(g.position, 3, 0x3d7a22, 0.003, 0.015, 0.008);
      if (g.userData.wave) {
        // La ola rompe al final: se desarma en polvo.
        cloud(g.position, 20, 0xd9c9a0, 0.012, 0.05, 0.02);
        ((g as THREE.InstancedMesh).material as THREE.Material).dispose();
      }
      g.removeFromParent();
      shotMeshes.delete(id);
    }
  };

  // ── Lo que queda en la tabla: CÁSCARAS del huevo (tiradas, se ven y se pisan) y las RAÍCES del brócoli. ──
  const trapMat = new THREE.MeshStandardMaterial({ color: '#fbf7ee', roughness: 0.35, side: THREE.DoubleSide, emissive: '#fff3d6', emissiveIntensity: 0.18 });
  // RAÍCES: primero la tabla avisa (grietas que se abren, astillas que tiemblan, polvo y un aro oscuro con el alcance), después
  // brotan raíces gruesas retorcidas (tubos que se afinan, marrones con brotes verdes) que se cierran sobre el que quedó parado
  // ahí, y vuelven a meterse.
  const crackMat = new THREE.MeshBasicMaterial({ color: '#140c05', transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const warnMat = new THREE.MeshBasicMaterial({ color: '#3b2a12', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const splinterMat = new THREE.MeshStandardMaterial({ color: '#b88a52', roughness: 0.8 });
  const rootMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#5fae2e', roughness: 0.6, side: THREE.DoubleSide });
  const leafGeo = new THREE.SphereGeometry(1, 8, 5).scale(1, 0.25, 0.55);
  const RS = 8; // lados de cada raíz
  /** Tubo que se afina a lo largo de la curva (de r0 a casi nada), con color de raíz que se aclara hacia la punta. */
  const taperTube = (curve: THREE.Curve<THREE.Vector3>, segs: number, r0: number): THREE.BufferGeometry => {
    const frames = curve.computeFrenetFrames(segs, false);
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const c0 = new THREE.Color('#5b3d1e');
    const c1 = new THREE.Color('#a77b45');
    const c = new THREE.Color();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPointAt(t);
      const r = r0 * (1 - 0.88 * t) * (1 + 0.12 * Math.sin(t * 19));
      c.copy(c0).lerp(c1, t);
      for (let j = 0; j < RS; j++) {
        const a = (j / RS) * Math.PI * 2;
        const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a));
        pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
        // Vetas: franjas apenas más oscuras a lo largo.
        const v = j % 3 === 0 ? 0.8 : 1;
        col.push(c.r * v, c.g * v, c.b * v);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < RS; j++) {
      const a = i * RS + j, b = i * RS + ((j + 1) % RS), d = (i + 1) * RS + j, e = (i + 1) * RS + ((j + 1) % RS);
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  /** Grieta quebrada: una cinta chata en zigzag desde el centro hacia afuera. */
  const crackGeo = (seed: number, len: number): THREE.BufferGeometry => {
    const pts: THREE.Vector2[] = [];
    let a = seed * 2.39;
    let x = 0, z = 0;
    const n = 6;
    pts.push(new THREE.Vector2(0, 0));
    for (let k = 1; k <= n; k++) {
      a += Math.sin(seed * 7.1 + k * 3.3) * 0.5;
      x += Math.cos(a) * (len / n);
      z += Math.sin(a) * (len / n);
      pts.push(new THREE.Vector2(x, z));
    }
    const pos: number[] = [];
    for (let k = 0; k < n; k++) {
      const p = pts[k], q = pts[k + 1];
      const d = q.clone().sub(p).normalize();
      const w0 = 0.0014 * (1 - k / n) + 0.0002, w1 = 0.0014 * (1 - (k + 1) / n) + 0.0002;
      const nx = -d.y, nz = d.x;
      pos.push(p.x + nx * w0, 0, p.y + nz * w0, q.x + nx * w1, 0, q.y + nz * w1, p.x - nx * w0, 0, p.y - nz * w0);
      pos.push(p.x - nx * w0, 0, p.y - nz * w0, q.x + nx * w1, 0, q.y + nz * w1, q.x - nx * w1, 0, q.y - nz * w1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  };
  const groundMeshes = new Map<number, THREE.Object3D>();
  const disposeGroup = (g: THREE.Object3D): void => g.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (mm.isMesh && mm.userData.own) mm.geometry.dispose();
  });
  const syncGround = (): void => {
    const live = new Set<number>();
    for (const t of m?.traps ?? []) {
      live.add(t.id);
      let g = groundMeshes.get(t.id);
      const size = 0.008 + 0.002 * (t.id % 3);
      if (!g) {
        // Dos o tres pedazos de cáscara juntos, uno boca abajo y otro de canto: se lee "cáscara rota" desde la cámara lateral.
        g = new THREE.Group();
        for (let k = 0; k < 3; k++) {
          const sh = new THREE.Mesh(shellGeo, trapMat);
          sh.scale.setScalar(size * (1 - 0.25 * k));
          sh.position.set((k - 1) * size * 0.9, size * 0.25, ((k * 7) % 3 - 1) * size * 0.5);
          sh.rotation.set(Math.PI + (k === 1 ? 1.1 : 0.2), t.id * 1.7 + k * 2.1, k * 0.4);
          sh.castShadow = true;
          g.add(sh);
        }
        game().stage.scene.add(g);
        groundMeshes.set(t.id, g);
      }
      // Mismo z que los luchadores: queda a la vista entre los dos.
      g.position.copy(P3(t.x, 0.0005, ((t.id % 5) - 2) * 0.002));
      g.scale.setScalar(t.life < 120 ? t.life / 120 : 1);
    }
    const R = POWERS.raices;
    for (const r of m?.roots ?? []) {
      live.add(r.id);
      let g = groundMeshes.get(r.id) as THREE.Group | undefined;
      if (!g) {
        g = new THREE.Group();
        const warn = new THREE.Mesh(new THREE.RingGeometry(R.r * 0.15, R.r, 40).rotateX(-Math.PI / 2), warnMat.clone());
        warn.name = 'aro';
        warn.userData.own = true;
        g.add(warn);
        for (let k = 0; k < 9; k++) {
          const c = new THREE.Mesh(crackGeo(r.id + k * 1.618, R.r * (0.7 + 0.5 * ((k * 3) % 4) / 3)), crackMat);
          c.rotation.y = (k / 9) * Math.PI * 2;
          c.name = 'grieta';
          c.userData.own = true;
          g.add(c);
        }
        // Astillas de la tabla que se levantan y tiemblan.
        for (let k = 0; k < 7; k++) {
          const sp = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.0007, 0.0012), splinterMat);
          const a = k * 0.9 + r.id;
          sp.position.set(Math.cos(a) * R.r * 0.45, 0, Math.sin(a) * R.r * 0.45);
          sp.rotation.y = -a;
          sp.name = 'astilla';
          sp.userData.own = true;
          g.add(sp);
        }
        // Raíces: 6 tubos que salen del centro, se abren y se curvan hacia adentro (agarran al que está encima).
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + r.id;
          const out = R.r * (0.35 + 0.25 * (k % 2));
          const h = 0.03 + 0.012 * ((k * 5) % 3);
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(Math.cos(a) * out * 0.3, -0.004, Math.sin(a) * out * 0.3),
            new THREE.Vector3(Math.cos(a) * out, h * 0.3, Math.sin(a) * out),
            new THREE.Vector3(Math.cos(a + 0.5) * out * 1.1, h * 0.65, Math.sin(a + 0.5) * out * 1.1),
            new THREE.Vector3(Math.cos(a + 1.1) * out * 0.35, h, Math.sin(a + 1.1) * out * 0.35),
          ]);
          const root = new THREE.Mesh(taperTube(curve, 24, 0.0028 + 0.0008 * (k % 3)), rootMat);
          root.name = 'raiz';
          root.castShadow = true;
          root.userData.own = true;
          root.userData.n = 24 * RS * 6;
          root.geometry.setDrawRange(0, 0);
          const leaf = new THREE.Mesh(leafGeo, leafMat);
          leaf.position.copy(curve.getPointAt(1));
          leaf.scale.setScalar(0.0001);
          leaf.rotation.set(0.6, a, 0.3);
          leaf.name = 'hoja';
          root.add(leaf);
          g.add(root);
        }
        game().stage.scene.add(g);
        groundMeshes.set(r.id, g);
      }
      // Atado: las raíces siguen al atrapado (y lo hacen temblar: forcejea).
      const victim = m!.f[1 - r.by];
      const held = r.held && victim.rooted > 0;
      if (held) views?.[1 - r.by].hurt(0, 0.0004);
      g.position.copy(P3(held ? victim.x : r.x, 0.0004, 0));
      // Agarró: dos lazos de raíz se enroscan en espiral alrededor de las piernas (o de la base del cuerpo, si no tiene).
      if (r.held && !g.userData.coil) {
        g.userData.coil = true;
        g.userData.coilT = r.t;
        for (let k = 0; k < 3; k++) {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 48; i++) {
            const t = i / 48;
            const a = (k * Math.PI * 2) / 3 + t * Math.PI * 2 * 2.8;
            const rad = 0.0115 - 0.0035 * t;
            pts.push(new THREE.Vector3(Math.cos(a) * rad, 0.001 + t * (0.03 + 0.004 * k), Math.sin(a) * rad));
          }
          const coil = new THREE.Mesh(taperTube(new THREE.CatmullRomCurve3(pts), 60, 0.003), rootMat);
          coil.name = 'lazo';
          coil.castShadow = true;
          coil.userData.own = true;
          coil.userData.n = 60 * RS * 6;
          coil.geometry.setDrawRange(0, 0);
          g.add(coil);
        }
      }
      const warn = Math.min(1, r.t / R.delay);
      const grow = r.t < R.delay ? 0 : Math.min(1, (r.t - R.delay) / 7);
      const back = r.t < R.delay ? 0 : Math.max(0, 1 - (R.delay + R.show - r.t) / 16);
      const up = grow * (1 - back);
      // Polvito mientras se agrieta (cada vez más seguido).
      if (r.t < R.delay && r.t % Math.max(3, 10 - Math.round(warn * 7)) === 0) cloud(P3(r.x, 0.002), 1, 0x8a6a3a, 0.003, 0.012, 0.012);
      for (const c of g.children) {
        if (c.name === 'aro') ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = r.t < R.delay ? 0.25 + 0.3 * warn * (0.6 + 0.4 * Math.sin(r.t * 0.6)) : 0.35 * (1 - back);
        else if (c.name === 'grieta') c.scale.setScalar(Math.max(0.05, Math.min(1, warn * 1.2)));
        else if (c.name === 'astilla') {
          c.position.y = 0.0006 + 0.0025 * warn + (r.t < R.delay ? 0.0008 * warn * Math.sin(r.t * 2.3 + c.rotation.y * 5) : 0.004 * grow * (1 - back));
          c.rotation.z = 0.5 * warn * Math.sin(c.rotation.y * 3);
        } else if (c.name === 'lazo') {
          const k = Math.min(1, (r.t - (g.userData.coilT as number)) / 14) * (1 - back);
          (c as THREE.Mesh).geometry.setDrawRange(0, Math.floor((c.userData.n as number) * k / 6) * 6);
        } else if (c.name === 'raiz') {
          const mesh = c as THREE.Mesh;
          // Crece desde la base (se va dibujando a lo largo) y se mete igual.
          mesh.geometry.setDrawRange(0, Math.floor((c.userData.n as number) * up / 6) * 6);
          const leaf = c.children[0];
          leaf.scale.setScalar(Math.max(0.0001, (up > 0.9 ? (up - 0.9) * 10 : 0) * 0.0035));
        }
      }
    }
    for (const [id, g] of groundMeshes) if (!live.has(id)) {
      disposeGroup(g);
      g.removeFromParent();
      groundMeshes.delete(id);
    }
  };

  // ── Estela de cada golpe: una cinta por donde pasó la punta de la extremidad, siempre de frente a la cámara (el gancho es
  // horizontal: la media luna barrida quedaba de canto y no se veía), ancha y casi blanca en la punta y afinada hacia la cola.
  // Dorada tu chizito, del color de cada rival. ──
  const TRAIL_N = 12;
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const trails = new Map<string, { pts: THREE.Vector3[]; mesh: THREE.Mesh; color: THREE.Color }>();
  const trackTrails = (): void => {
    // En el congelamiento del impacto la estela queda quieta: es la foto del golpe.
    if (!m || m.hitstop > 0) return;
    m.f.forEach((f, i) => f.model.limbs.forEach((l, k) => {
      const s = f.limbs[k];
      const key = `${i}:${k}`;
      let t = trails.get(key);
      const live = s.phase === 'strike';
      if (!t) {
        if (!live) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3));
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3));
        const idx: number[] = [];
        for (let n = 0; n < TRAIL_N - 1; n++) idx.push(2 * n, 2 * n + 1, 2 * n + 2, 2 * n + 1, 2 * n + 3, 2 * n + 2);
        geo.setIndex(idx);
        const mesh = new THREE.Mesh(geo, trailMat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 5;
        game().stage.scene.add(mesh);
        t = { pts: [], mesh, color: new THREE.Color(i === me() || vs ? 0xffb12e : rival().color) };
        trails.set(key, t);
      }
      if (live) {
        // En 3D, igual que el dibujo: un gancho viene hacia la cámara y en el plano de la pelea no barría nada.
        const p = poseOf(f);
        const q = new THREE.Quaternion(...p.qs[k]);
        const psi = p.facing > 0 ? -p.yaw : -Math.PI + p.yaw;
        t.pts.unshift(new THREE.Vector3(...l.dir).multiplyScalar(l.reach * 0.92 * (p.st?.[k] ?? 1)).applyQuaternion(q).add(new THREE.Vector3(...l.pivot))
          .applyAxisAngle(Y_AXIS, psi).applyAxisAngle(Z_AXIS, -p.facing * (p.tilt + p.roll)).add(new THREE.Vector3(p.x, p.y + GROUND, z0)));
      } else if (t.pts.length) t.pts.pop();
      if (t.pts.length > TRAIL_N) t.pts.length = TRAIL_N;
    }));
  };
  const drawTrails = (): void => {
    const wide = new THREE.Vector3();
    const look = new THREE.Vector3();
    const eye = game().stage.camera.position;
    for (const [key, t] of trails) {
      const pos = t.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const col = t.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
      const n = t.pts.length;
      t.mesh.visible = n > 1;
      if (n < 2) {
        if (!n) {
          t.mesh.removeFromParent();
          t.mesh.geometry.dispose();
          trails.delete(key);
        }
        continue;
      }
      for (let q = 0; q < TRAIL_N; q++) {
        const j = Math.min(q, n - 1);
        const tip = t.pts[j];
        const k = q < n ? 1 - q / (n - 1) : 0;
        wide.copy(t.pts[Math.max(0, j - 1)]).sub(t.pts[Math.min(n - 1, j + 1)]).cross(look.copy(eye).sub(tip));
        if (wide.lengthSq() < 1e-14) wide.set(0, 1, 0);
        wide.setLength(0.0045 * k * (q === 0 ? 0.3 : q === 1 ? 0.75 : 1)); // punta redondeada
        pos.setXYZ(2 * q, tip.x + wide.x, tip.y + wide.y, tip.z + wide.z);
        pos.setXYZ(2 * q + 1, tip.x - wide.x, tip.y - wide.y, tip.z - wide.z);
        // Punta casi blanca y recién salida; color puro hacia la cola.
        const w = 1.2 * k * k;
        for (const v of [2 * q, 2 * q + 1]) col.setXYZ(v, t.color.r * k * 2 + w, t.color.g * k * 2 + w, t.color.b * k * 2 + w * 0.6);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }
  };
  /** Colores del estallido según el golpe: tinta, relleno, corazón. */
  const POW = {
    light: ['#7a1f00', '#ffb01f', '#fff7c4'],
    heavy: ['#5a0014', '#ff4a24', '#ffe14d'],
    cut: ['#4a0030', '#ff4f8f', '#ffffff'],
    block: ['#0b2b5c', '#54c4ff', '#f0fbff'],
    power: ['#2a0a5c', '#a24dff', '#ffe6ff'],
  } as const;
  /** Estallido de historieta pegado al golpe; los fuertes además llenan la pantalla de líneas de velocidad. */
  const pow = (at: [number, number], kind: keyof typeof POW, size: number, dir: number, big = false): void => {
    const p = project(at[0], at[1]);
    if (!p) return;
    // Del tamaño de la escena, no de la pantalla: 1 = 3 cm de mesa.
    const q = project(at[0] + 0.03, at[1]);
    const k = q ? Math.min(2, Math.hypot(q[0] - p[0], q[1] - p[1]) / 150) : 1;
    if (size) hud.impact(p[0], p[1], size * k, dir, POW[kind]); // 0: el estallido ya lo dibuja Effekseer
    if (big) hud.lines(p[0], p[1]);
  };
  const fx = (dt: number): void => {
    if (pfx) pfx.update(dt, game().stage.camera, game().stage.renderer);
    efk?.update(dt);
    if (!present && (flashN > 0 || flashN === 0)) {
      set?.candle(flashN > 0 ? flashAt : null, flashN > 0 ? 0.035 * (flashN / 3) : 0);
      if (flashN >= 0) flashN--;
    }
    // Mientras se carga un poder se nota: el brócoli suelta gas y ramitos, el chizito suelta polvito de queso.
    if (m && views) m.f.forEach((f, i) => {
      // CARGANDO un poder: un aura de chispas del color del poder sube alrededor del cuerpo y cada vez más rápido.
      if (f.pw?.phase === 'wind') {
        const k = Math.min(1, f.pw.t / POWERS[f.pw.kind].wind);
        const col = POWER_COLOR[f.pw.kind] ?? 0xffffff;
        if (Math.random() < 0.4 + 0.6 * k) sparks(P3(f.x + (Math.random() - 0.5) * 0.04, f.y + Math.random() * 0.04), 2, col, 0.05, 0.12 + 0.1 * k, 0.003);
        if (f.pw.t % 12 === 0) ring(P3(f.x, f.y + 0.025), 0.02 + 0.02 * k, col);
      }
      // REAGRUPARSE: aspira granos de toda la tabla en un TORBELLINO (los que había tirados primero, después más del borde) con polvo
      // girando.
      if (f.pw?.kind === 'rearme' && f.pw.phase === 'go') {
        if (!loose) spawnGrains(i as 0 | 1, [f.x, 0], f.x, 0, -1);
        for (const g of lg) if (g.who === i && (g.st === 1 || g.st === 2)) { g.st = 4; g.a = Math.atan2((g.p.z - z0) / 0.7, g.p.x - f.x); g.r = Math.min(0.14, Math.hypot(g.p.x - f.x, (g.p.z - z0) / 0.7)); g.h = 0; g.t = 0; }
        for (let n = 0; n < 12 && lg.length < LOOSE_MAX; n++) {
          const r = Math.random;
          lg.push({ pile: -1, who: i as 0 | 1, p: P3(f.x, 0), v: new THREE.Vector3(), st: 4, t: 0, s: 0.0011 + r() * 0.0006, a: r() * 6.28, r: 0.06 + r() * 0.08, h: 0 });
        }
        // Polvito AL RAS siguiendo los dos brazos de la espiral (antes subía y se leía como partículas en el aire).
        const a = f.pw.t * 0.3;
        if (f.pw.t % 2 === 0) for (const sgn of [0, Math.PI]) cloud(P3(f.x + Math.cos(a + sgn) * 0.06, 0.002, Math.sin(a + sgn) * 0.042), 1, 0xd9c9a0, 0.005, 0.004, 0.006);
        if (f.pw.t % 10 === 0) ring(P3(f.x, 0.002), 0.11 - (f.pw.t % 40) * 0.002, 0xf0dfb0);
        // El cuerpo se infla de a golpecitos a medida que le llegan los granos.
        if (f.pw.t % 14 === 0) views![i].bump(0.12);
      }
      // La CALESITA girando: deja un remolino dorado.
      if (f.pw?.kind === 'trompo' && f.pw.phase === 'go') sparks(P3(f.x + (Math.random() - 0.5) * 0.05, f.y + 0.01 + Math.random() * 0.035), 3, 0xffd23f, 0.12, 0.02, 0.0035);
      if (f.pw?.phase !== 'wind' || Math.random() > 0.5) return;
      const h = views![i].head();
      if (f.pw.kind === 'raices') cloud(P3(f.x + f.facing * 0.012, 0.003), 1, 0x8a6a3a, 0.003, 0.015, 0.01);
      if (f.pw.kind === 'arbolitos') cloud(h, 1, 0x4f8f2a, 0.003, 0.02, 0.01);
      if (f.pw.kind === 'queso') cloud(P3(f.x + f.facing * 0.01, f.y + 0.02), 1, 0xff9a2a, 0.003, 0.02, 0.02);
      if (f.pw.kind === 'arbolitos' || f.pw.kind === 'cascaras' || f.pw.kind === 'rodada' || f.pw.kind === 'raices') views![i].hurt(0, 0.0006);
    });
    // Resbalar empujado, correr o frenar levanta polvo de la tabla.
    if (m && !present) for (const f of m.f) if (f.grounded && Math.abs(f.vx) > 0.16 && Math.random() < dt * 30) cloud(P3(f.x - Math.sign(f.vx) * 0.008, 0.002), 1, 0xd9c7a8, 0.004, 0.008, 0.012, -Math.sign(f.vx) * 0.4);
    syncShots();
    syncGround();
    crumbs?.forEach((c) => c.update(dt));
    updateGrains(dt);
    // T7: la cara del rival reacciona (aviso = cejas abajo y boca abierta; recibe = cejas arriba y boca chica; gana = se ríe).
    if (m && views && !present) {
      const r = m.f[1];
      const mvW = r.mv && r.limbs.some((q) => q.phase === 'windup');
      const hurtNow = m.frame - r.lastHurt < 20;
      const sick = Math.max(0, Math.min(1, (sickUntil - performance.now()) / 600));
      if (r.ko) views[1].face?.(0.45, 0.8, true);
      else if (sick > 0) views[1].face?.(0, 0, false, sick);
      else if (m.winner === 1 || (m.phase !== 'fight' && m.roundWinner === 1)) views[1].face?.(0.6 + 0.4 * Math.abs(Math.sin(m.frame * 0.35)), 0.4);
      else if (r.guard > 0.4 || r.block > 0) views[1].face?.(0, -1, false, 0, 1);
      else if (hurtNow) views[1].face?.(0.1, 0.9);
      else if (mvW || r.pw?.phase === 'wind') views[1].face?.(0.9, -1);
      else views[1].face?.(0.15, -0.6);
    }
    chips?.update(dt);
    // Estrellitas del mareo.
    if (m && views) {
      let n = 0;
      m.f.forEach((f, i) => {
        if (f.dizzyT <= 0) return;
        const h = views![i].head();
        for (let k = 0; k < 3; k++, n++) {
          if (!stars[n]) {
            stars[n] = new THREE.Mesh(starGeo, starMat);
            game().stage.scene.add(stars[n]);
          }
          const a = performance.now() / 260 + (k * Math.PI * 2) / 3;
          stars[n].visible = true;
          stars[n].position.set(h.x + Math.cos(a) * 0.009, h.y + 0.002 + Math.sin(a * 2) * 0.0015, h.z + Math.sin(a) * 0.009);
          stars[n].rotation.y += dt * 6;
        }
      });
      for (; n < stars.length; n++) stars[n].visible = false;
    }
  };

  const onEvent = (e: FightEvent): void => {
    const g = game();
    if (!m || !views) return;
    switch (e.type) {
      case 'round': {
        const final = m.wins[0] === FIGHT.roundsToWin - 1 && m.wins[1] === FIGHT.roundsToWin - 1;
        hud.announce(final ? 'ROUND FINAL' : `ROUND ${e.round}`, '', false, 1.5);
        g.audio.play('round', 1);
        // Los escudos rotos quedan rotos toda la pelea (se rearman sólo en una pelea nueva).
        if (e.round === 1) views.forEach((v) => v.reattach());
        set?.candles(false);
        set?.sweep();
        if (e.round === 1) wantPortraits = true;
        camInit = false;
        break;
      }
      case 'fight':
        hud.announce('¡A PELEAR!', '', false, 0.9);
        g.audio.play('pelea', 1);
        break;
      case 'hit': {
        const victim = (1 - e.by) as 0 | 1;
        const at = P3(e.at[0], e.at[1]);
        const big = e.damage >= 12 || e.heavy || !!e.open; // el golpe en el momento justo se ve y suena como los fuertes
        const strong = big && !e.blocked;
        if (strong) {
          aber = 1;
          if (m.f[victim].hp > 0) efk?.play(game().stage.scene, at.clone().setZ(at.z + 0.022), e.damage >= 10 ? 0.0072 : 0.0056); // adelante de los cuerpos
        }
        burst(at, e.blocked ? 6 : big ? 22 : 12, big ? 1.5 : 1, m.f[e.by].facing);
        const dir = m.f[e.by].facing;
        pow(e.at, e.blocked ? 'block' : e.kind === 'cut' ? 'cut' : big ? 'heavy' : 'light', strong && efk ? 0 : e.blocked ? 0.45 : big ? 0.85 : 0.4 + Math.min(0.3, e.damage * 0.035), dir, strong);
        // La cámara acusa el golpe: empujón en su dirección, inclinación y acercamiento al punto de impacto.
        punch(dir, e.blocked ? 0.25 : big ? 1 : 0.2 + e.damage * 0.04, e.at[0]);
        if (e.shieldPiece && !e.blocked) {
          // Cada golpe en el escudo lo astilla: se achica y suelta migas de papita/nacho.
          const f = m.f[victim];
          const total = f.model.shields[e.shieldPiece] || 1;
          const c = views[victim].chip(e.shieldPiece, Math.max(0, f.shields[e.shieldPiece] ?? 0) / total);
          if (c) chips?.emit(c, new THREE.Vector3(m.f[e.by].facing, 0.7, 0.3).normalize(), 7);
        } else if (!e.blocked) crumbs?.[victim].emit(at, new THREE.Vector3(m.f[e.by].facing, 0.6, 0.3).normalize(), big ? 14 : 5);
        views[victim].bump(Math.min(1, e.damage / 18) * (e.blocked ? 0.4 : 1));
        // Destello blanco y vibración del que lo recibe (el congelamiento lo pone el motor: `hitstop`).
        views[victim].hurt(e.blocked ? 0.35 : big ? 1 : 0.75, e.blocked ? 0.0008 : 0.0016 + e.damage * 0.00012);
        shake = Math.max(shake, e.blocked ? 0.0008 : 0.0012 + e.damage * 0.00022);
        // Sólo el número (no todos los golpes llevan palabra): azul si lo tapó, rojizo si cortó.
        const label = '';
        if (e.damage >= 8 || e.chain || e.open) hud.popup(e.at[0], e.at[1] + 0.008, `−${Math.max(1, Math.round(e.damage))}`, label, e.blocked ? 'block' : e.kind === 'heavy' ? 'heavy' : e.kind === 'cut' ? 'cut' : '');
        if (!e.blocked) hud.combo(e.by, e.combo, e.chain);
        // Palabras de historieta, no en todos los golpes (si no, no se lee ninguna): ¡JAPISH! en los que valen la pena
        // (pesados, fuertes o el cierre de una combinación), ¡PIMBA! en las patadas que entran y ¡SOPLAMOCO! en las piñas a la cara.
        if (!e.blocked && m.frame - lastShout > 180) {
          const vic = m.f[victim];
          const ys = vic.model.body.flatMap((b) => [b.a[1] - b.r, b.b[1] + b.r]);
          const lo = Math.min(...ys);
          const hi = Math.max(...ys);
          const face = e.at[1] - vic.y > lo + (hi - lo) * 0.62;
          const kick = m.f[e.by].model.limbs.find((l) => l.pieceIds.includes(e.piece))?.role === 'leg';
          // Palabra sólo en los golpes que la merecen: el cierre de una combinación o uno muy fuerte.
          // ¡TUKI! (pedido del usuario) se turna con ¡JAPISH! en los golpes fuertes al cuerpo.
          // ¡AHÍ TENÉ! (pedido del usuario): lo dice tu chizito cuando emboca, una sí y una no (el roce no cuenta).
          const word = e.by === me() && e.damage >= 2 && shoutN++ % 2 === 0 ? 'ahi-tene' : e.chain || e.damage >= 10 ? (kick ? 'pimba' : face ? 'soplamoco' : (shoutN % 4 > 1 ? 'tuki' : 'japish')) : null;
          if (word) {
            lastShout = m.frame;
            hud.popup(e.at[0], e.at[1] + 0.03, word === 'ahi-tene' ? '¡AHÍ TENÉ!' : `¡${word.toUpperCase()}!`, '', `shout ${word}`);
            g.audio.play(word, 1);
          }
        }
        if (e.chain) g.audio.play('combo', 1);
        if (!e.blocked && e.damage >= 10) {
          set?.cheer(1);
        } else if (!e.blocked && e.damage >= 6) set?.cheer(0.4);
        if (!waved && !e.blocked && e.by === me() && e.damage >= 6) {
          waved = true;
          set?.wave();
        }
        if (big && !e.blocked) hud.flash(0.28);
        g.audio.play(e.blocked ? 'bloqueo' : big ? 'golpe-pesado' : 'golpe', Math.min(1, 0.55 + e.damage / 20));
        if (!e.blocked) {
          g.audio.play('crunch', 0.8);
          if (big) g.audio.play('retumbe', 1);
          // Le duele, y la hinchada lo vive (con pausa: si no, es un loro).
          if (e.damage >= 5 && m.frame - lastCry > 45) {
            lastCry = m.frame;
            g.audio.play(victim === me() ? 'quejido' : 'grunido', Math.min(1, 0.5 + e.damage / 20));
            if (big) g.audio.play(victim === me() ? 'hinchada-uh' : 'hinchada-eh', 0.8);
          }
        }
        break;
      }
      case 'shieldBreak': {
        // El escudo no cae entero: se deshace en migas.
        // Sólo si el escudo seguía entero en pantalla: un escudo ya roto no se vuelve a anunciar.
        const c = views[e.who].shatter(e.piece);
        if (!c) break;
        chips?.emit(c, new THREE.Vector3(e.vel[0], 0.8, 0.3).normalize(), 22);
        hud.popup(e.at[0], e.at[1] + 0.018, '¡ESCUDO ROTO!', '', 'shout');
        g.audio.play('escudo', 1);
        break;
      }
      case 'whiff': {
        // Cada golpe que no toca nada: ¡PIFIÓ! y ¡PIF!, intercalados (sin más texto: el cuerpo que se desarma ya lo explica).
        const f = m.f[e.who];
        if (e.heavy) hud.popup(f.x, f.y + 0.045, whiffN++ % 2 ? '¡PIF!' : '¡PIFIÓ!', '', 'whiff');
        g.audio.play('pifio', e.heavy ? 1 : 0.5);
        break;
      }
      case 'stumble':
        g.audio.play('drop', 0.8);
        break;
      case 'move': {
        // Aviso del ataque del rival: sonido y destello (se ve venir).
        g.audio.play(e.tell as SoundId, 0.7);
        views[e.who].hurt(0.25, 0);
        break;
      }
      case 'grains':
        spawnGrains(e.who, e.at, e.x, e.n, e.pile);
        g.audio.play('crunch', 1);
        break;
      case 'reabsorb':
        for (const q of lg) if (q.pile === e.pile) q.st = 2;
        // Se cura juntando sus granos: que se vea.
        if (performance.now() - healTipAt > 2500) {
          healTipAt = performance.now();
          hud.popup(m.f[e.who].x, m.f[e.who].y + 0.07, '¡SE REARMA!', '', 'hint');
        }
        break;
      case 'scatter':
        for (const q of lg) if (q.pile === e.pile) { q.st = 3; q.t = 0; q.v.set((Math.random() - 0.5) * 0.8, 0.5, 0.3); }
        break;
      case 'absorb':
        views[e.who].bump(0.35);
        break;
      case 'parry': {
        const f = m.f[e.who];
        hud.popup(f.x, f.y + 0.05, '¡BLOQUEADO!', '', 'shout');
        pow([f.x + f.facing * 0.014, f.y + 0.025], 'block', 0.8, f.facing);
        g.audio.play('atajada', 1);
        break;
      }
      case 'guardBreak': {
        const f = m.f[e.who];
        pow([f.x + f.facing * 0.012, f.y + 0.025], 'block', 1.1, -f.facing, true);
        punch(-f.facing, 0.8, f.x);
        g.audio.play('guardia-rota', 1);
        break;
      }
      case 'down':
        g.audio.play('barrida', 0.9);
        break;
      case 'dash':
        cloud(P3(m.f[e.who].x, 0.002), 6, 0xd9c7a8, 0.005, 0.02, 0.012, -Math.sign(m.f[e.who].vx) || 0);
        g.audio.play('pasito', 0.4);
        break;
      case 'swing':
        g.audio.play(e.heavy ? 'zumbido' : 'aire', 0.8);
        break;
      case 'land':
        cloud(P3(m.f[e.who].x, 0.002), 8, 0xd9c7a8, 0.005, 0.03, 0.014);
        g.audio.play('drop', 0.35);
        break;
      case 'power': {
        const f = m.f[e.who];
        const P = POWERS[e.kind];
        if (e.phase === 'wind') {
          g.audio.play('poder-carga', 1);
          hud.flash(0.18);
          break;
        }
        hud.popup(f.x, f.y + 0.075, P.name, '', `shout power ${e.kind}`);
        g.audio.play(`poder-${e.kind}`, 1);
        // SOLTAR un poder es un show: estallido de luz y chispas de su color, onda doble, destello y la cámara tiembla.
        {
          const col = POWER_COLOR[e.kind] ?? 0xffffff;
          const c = P3(f.x, f.y + 0.025);
          sparks(c, 40, col, 0.35, 0.08, 0.005);
          ring(c, 0.05, col);
          ring(c, 0.03, 0xffffff);
          fxOn().impact(c, 1.4, false);
          hud.flash(0.3);
          aber = Math.max(aber, 0.7);
        }
        shake = Math.max(shake, 0.004);
        const front = P3(f.x + f.facing * 0.03, f.y + 0.022);
        if (e.kind === 'queso') cloud(front, 26, 0xff9424, 0.011, 0.05, 0.03, f.facing);
        if (e.kind === 'arbolitos') cloud(views[e.who].head(), 18, 0x4f8f2a, 0.006, 0.04, 0.02);
        if (e.kind === 'cascaras') cloud(P3(f.x, f.y + 0.03), 16, 0xf2ecdf, 0.006, 0.04, 0.02);
        if (e.kind === 'rearme') {
          // Los granos perdidos vuelven volando desde toda la tabla (los de los montoncitos llegan con el evento 'reabsorb').
          ring(P3(f.x, 0.003), 0.14, 0xf0dfb0);
        }
        if (e.kind === 'avalancha') cloud(P3(f.x + f.facing * 0.02, 0.004), 30, 0xd9c9a0, 0.008, 0.05, 0.01, f.facing);
        if (e.kind === 'rodada') cloud(P3(f.x, 0.004), 8, 0xe9e2d0, 0.006, 0.03, 0.02);
        if (e.kind === 'nube') cloud(P3(f.x + f.facing * 0.035, f.y + 0.02), 60, 0xff9424, 0.016, 0.05, 0.02, f.facing);
        if (e.kind === 'muralla') ring(P3(f.x, f.y + 0.02), 0.03, 0xffe066);
        if (e.kind === 'olor') cloud(P3(f.x + f.facing * 0.035, f.y + 0.02), 70, 0xa9b83a, 0.018, 0.07, 0.025, f.facing);
        if (e.who === me()) set?.cheer(1);
        break;
      }
      case 'powerHit': {
        const victim = (1 - e.by) as 0 | 1;
        const at = P3(e.at[0], e.at[1]);
        const small = e.kind === 'arbolitos';
        // Olió el olor a pata (o la nube): cara de asco unos segundos.
        if (victim === 1 && !e.blocked && (e.kind === 'olor' || e.kind === 'nube' || e.kind === 'queso')) sickUntil = performance.now() + 3500;
        if (!small && !e.blocked) aber = 1;
        if (!small) burst(at, e.blocked ? 6 : 16, 1.2, m.f[e.by].facing);
        pow(e.at, e.blocked ? 'block' : 'power', small ? 0.3 : 1, m.f[e.by].facing, !small && !e.blocked);
        ring(at, small ? 0.006 : 0.016, e.blocked ? 0x9fe0ff : e.kind === 'queso' ? 0xff9424 : 0xffe066);
        views[victim].bump(e.blocked ? 0.15 : small ? 0.25 : 0.8);
        views[victim].hurt(e.blocked ? 0.3 : small ? 0.4 : 1, e.blocked ? 0.0006 : small ? 0.0008 : 0.0022);
        if (!e.blocked && !small) crumbs?.[victim].emit(at, new THREE.Vector3(m.f[e.by].facing, 0.6, 0.3).normalize(), 5);
        shake = Math.max(shake, small ? 0.0006 : 0.003);
        if (e.damage >= 8 || e.kind === 'trompo') hud.popup(e.at[0], e.at[1] + 0.008, `−${Math.max(1, Math.round(e.damage))}`, '', e.blocked ? 'block' : '');
        g.audio.play(e.blocked ? 'bloqueo' : small ? 'golpe' : 'golpe-pesado', small ? 0.5 : 1);
        // CALESITA DEL DOLOR: el poder más fuerte. Cada vuelta que pega es una explosión dorada: onda grande, chispas, confeti,
        // golpe de cámara, aberración y la hinchada salta.
        if (e.kind === 'trompo' && !e.blocked) {
          sparks(at, 70, 0xffd23f, 0.5, 0.1, 0.006);
          sparks(at, 30, 0xff4d9d, 0.4, 0.08, 0.005);
          ring(at, 0.07, 0xffd23f);
          ring(at, 0.045, 0xff4d9d);
          fxOn().confetti(at, 30);
          fxOn().impact(at, 2, false);
          punch(m.f[e.by].facing, 0.8, e.at[0]);
          shake = Math.max(shake, 0.007);
          aber = 1;
          hud.flash(0.35);
          set?.cheer(1);
          g.audio.play('japish', 0.9);
        }
        if (e.kind === 'cascaras' && !e.blocked) sparks(at, 14, 0xfff3d6, 0.25, 0.06, 0.004);
        if (e.kind === 'arbolitos') cloud(at, 2, 0x3d7a22, 0.004, 0.02, 0.01);
        break;
      }
      case 'trap':
        // Una cáscara cae en la tabla (tic) o alguien la pisa (crac y astillas blancas).
        if (e.step) {
          cloud(P3(e.x, 0.003), 10, 0xf6f1e6, 0.004, 0.03, 0.02);
          g.audio.play('escudo', 0.7);
        } else g.audio.play('drop', 0.35);
        break;
      case 'roots':
        cloud(P3(e.x, 0.003), e.hit ? 26 : 14, 0x8a6a3a, 0.008, 0.05, 0.02);
        sparks(P3(e.x, 0.006), 24, 0xb08850, 0.25, 0.12, 0.004);
        if (e.hit && e.who !== me()) hud.popup(e.x, 0.07, '¡ATADO!', 'no te movés: sólo pegan los brazos livianos', 'hint');
        shake = Math.max(shake, e.hit ? 0.004 : 0.002);
        g.audio.play('crack', 1);
        break;
      case 'ko':
        set?.cheer(1);
        set?.ko(e.who !== me());
        set?.candles(true);
        hud.clearPops();
        hud.flash(0.7);
        shake = 0.009;
        aber = 1.6;
        koInk = { who: e.who, t: vs ? KO_SLOW - 0.16 : -1, panel: 0 };
        punch(-m.f[e.who].facing, 1.6, m.f[e.who].x);
        sparks(P3(m.f[e.who].x, m.f[e.who].y + 0.03), 60, 0xffd23f, 0.5, 0.12, 0.006);
        views[e.who].hurt(1, 0.003);
        g.audio.play('ko', 1);
        g.audio.play(e.who === me() ? 'hinchada-uh' : 'hinchada-eh', 1);
        break;
      case 'roundEnd': {
        const who = e.winner === 'draw' ? '' : e.winner === me() ? 'GANA TU CHIZITO' : `GANA ${theirName()}`;
        if (e.reason === 'time') hud.announce('¡TIEMPO!', e.winner === 'draw' ? 'EMPATE: RONDA EXTRA' : who, false, 2);
        else hud.announce(who || '¡DOBLE K.O.!', '', e.winner === 1 - me(), 2);
        // Entre round y round se chicanean (los de `chat` de cada rival, uno por round).
        chat = !vs && !m.wins.some((w) => w >= FIGHT.roundsToWin) ? (rival().chat?.[m.round - 1] ?? []).map(([at, who, text]) => ({ at, who, text })) : [];
        chatT = 0;
        break;
      }
      case 'matchEnd': {
        const win = e.winner === me();
        // Cañón de confeti para el que gana (G5).
        { const w = m.f[e.winner]; fxOn().confetti(P3(w.x, w.y + 0.06)); }
        hud.announce(win ? '¡GANASTE!' : `GANA ${theirName()}`, '', !win, 99);
        const buttons: { a: MenuAction; label: string; alt?: boolean }[] = [];
        if (!vs && win && level < AI_LEVELS.length) buttons.push({ a: 'next', label: `Nivel ${level + 1} ▶` });
        const story = !!controller.onClose && win && level === AI_LEVELS.length;
        if (story) buttons.push({ a: 'exit', label: 'Seguir ▶' });
        buttons.push({ a: 'again', label: 'Revancha', alt: story || (!vs && win && level < AI_LEVELS.length) });
        if (!story) buttons.push({ a: 'exit', label: 'Volver a armar', alt: true });
        const runText = !vs && run?.tr ? runEnd(win) : '';
        if (vs) duelEnd();
        window.setTimeout(() => {
          if (open && m?.phase === 'over') hud.showMenu(win ? '¡GANASTE!' : `GANA ${theirName()}`, (win ? (vs ? 'Le ganaste a tu amigo.' : `Le ganaste ${`a ${rival().name}`.replace('a EL ', 'al ')}.`) : vs ? 'Ganó tu amigo. Pedile la revancha.' : 'Probá cambiar brazos, piernas o el peso de tu chizito.') + runText, buttons);
        }, 1400);
        break;
      }
      default:
        break;
    }
  };

  /** Fin del desafío: los DOS lados mandan la repetición; el servidor suma puntos cuando le llegan las dos y dan lo mismo. */
  const duelEnd = (): void => {
    const d = duel;
    duel = null;
    const a = vs?.me === 0 ? vs.mine : vs?.theirs;
    const b = vs?.me === 0 ? vs.theirs : vs?.mine;
    if (!d || !vs || !a?.snap || !b?.snap || !a.device || !b.device) return;
    const rep: DuelReplay = { v: 1, room: vs.room, gen: vs.gen, sides: [{ snapshot: a.snap, device: a.device, nick: a.nick ?? '' }, { snapshot: b.snap, device: b.device, nick: b.nick ?? '' }], inputs: { frames: d.rep.frames, changes: d.rep.changes } };
    window.setTimeout(() => void submitDuel(rep).then((msg) => msg && hud.toast(msg)), 1500);
  };
  /** Fin de un rival en la corrida: suma su puntaje, y si la corrida terminó (perdió o ganó los 3) la manda al ranking. */
  const runEnd = (win: boolean): string => {
    const r = run!;
    const sc = win ? levelScore(level, r.tr!.rounds) : null;
    if (sc) r.scores.push(sc);
    r.rec = r.tr = null;
    r.hashes.push(matchHash(m!));
    const total = runTotal(r.scores);
    const over = !win || r.scores.length >= AI_LEVELS.length;
    const row = (k: string, v: number): string => (v ? `<tr><td>${k}</td><td>+${v}</td></tr>` : '');
    let html = sc
      ? `<table class="score">${row(`${rival().name}`, sc.base)}${row('vida que te quedó', sc.life)}${row('2 a 0', sc.sweep)}${row('reloj que sobró', sc.time)}${row('round perfecto', sc.perfect)}<tr class="sum"><td>este rival</td><td>${sc.total}</td></tr></table>`
      : '';
    if (!over) return `${html}<p class="run">CORRIDA: <b>${total}</b> · seguí con el próximo rival</p>`;
    let best = 0;
    try {
      const b = JSON.parse(localStorage.getItem('chizito-mejor') ?? 'null') as { week: string; total: number } | null;
      best = b?.week === weekKey() ? b.total : 0;
      if (total > best) localStorage.setItem('chizito-mejor', JSON.stringify({ week: weekKey(), total }));
    } catch {
      /* sin almacenamiento */
    }
    const complete = r.scores.length >= AI_LEVELS.length;
    html += `<p class="run">${complete ? 'CORRIDA COMPLETA ×1,25 · ' : ''}TOTAL: <b>${total}</b>${total > best && total > 0 ? '<br>¡SUPERASTE TU MEJOR MARCA DE LA SEMANA!' : best ? `<br>tu mejor de la semana: ${best}` : ''}</p>`;
    // Después de que aparece el menú (1,4 s), así la respuesta del servidor se suma ahí.
    lastRun = { replay: r.replay, total, hashes: r.hashes };
    if (total > 0) window.setTimeout(() => void submitRun(r.replay, total).then((msg) => msg && hud.toast(msg)), 1500);
    run = null;
    return html;
  };

  // ── Cámara de pelea: lateral, sigue el medio de los dos y se aleja o acerca para que entren con aire ──
  // Cámara de espectáculo (G4): acercamiento breve en golpes fuertes, corte al que tira el súper (0,6 s, inclinado 2°) y giro
  // de 20° alrededor del que cae en el KO (en cámara lenta).
  /** Golpe de cámara: `t` corre desde el impacto; `k` fuerza; `dir` hacia dónde empujó; `x` dónde fue. */
  let hitCam = { t: 9, k: 0, dir: 1, x: 0 };
  const punch = (dir: number, k: number, x: number): void => {
    // Uno flojo no pisa a uno fuerte que todavía se está sintiendo.
    if (hitCam.t < 0.2 && k < hitCam.k) return;
    hitCam = { t: 0, k, dir, x };
  };
  let camCut: { t: number; who: 0 | 1 } | null = null;
  /** Tecla V: 0 la lateral de siempre, 1 aérea, 2 primera persona (detrás de la cabeza de tu chizito, mirando al rival). */
  let camMode = 0;
  /** Primera persona: los trazos de ketchup (la cara) de tu chizito, buscados una vez por vista. */
  let fpFor: FighterView | null = null;
  let fpStrokes: THREE.Object3D[] = [];
  /** 0..1: en primera persona los dos se enfrentan DE FRENTE (sin el 3/4 hacia la cámara lateral). */
  let fpK = 0;
  let fpInit = false;
  const fpEye = new THREE.Vector3();
  const fpDir = new THREE.Vector3();
  /** Dónde está la CARA de un luchador y hacia dónde mira: los ojos y la boca de los rivales; en tu chizito, lo que dibujaste con ketchup. */
  const FACE = new Set(['ojo', 'boca', 'ceja', 'dientes', 'pupila']);
  const faceOf = (i: 0 | 1): { at: THREE.Vector3; n: THREE.Vector3; size: number } => {
    const v = views![i];
    const face = new THREE.Box3();
    v.root.traverse((o) => {
      if (o.visible && (FACE.has(o.name) || o.userData.front)) face.expandByObject(o);
    });
    const f = m!.f[i];
    if (face.isEmpty()) return { at: v.head().lerp(P3(f.x, f.y), 0.65), n: new THREE.Vector3(), size: 0.03 };
    const at = face.getCenter(new THREE.Vector3());
    return { at, n: at.clone().sub(new THREE.Box3().setFromObject(v.root).getCenter(new THREE.Vector3())), size: Math.max(0.012, face.getSize(new THREE.Vector3()).length() * 1.25) };
  };
  /** El plano del K.O. (`shot`: 0 la cámara lenta, 1 y 2 las viñetas; `k` 0..1 dentro del plano): lente angular pegada a la tabla, torcida. */
  const koCam = (shot: 0 | 1 | 2, k: number): void => {
    const { stage } = game();
    const cam = stage.camera;
    const f = m!.f[koInk!.who];
    const w = m!.f[1 - koInk!.who];
    const dir = Math.sign(f.x - w.x) || 1; // hacia dónde sale despedido
    const face = faceOf(koInk!.who);
    const fist = P3(f.x - dir * 0.014, f.y + 0.012);
    // 0 y 1: por detrás del puño que pega (enorme, en primer plano), mirando para arriba al que lo come. 2: la cara, encima.
    const eye = fist.clone().add(new THREE.Vector3(-dir * (0.052 - 0.014 * k), -0.006 - 0.004 * k, 0.082 - 0.028 * k));
    const at = fist.clone().lerp(face.at, 0.55);
    if (shot === 2) {
      at.copy(face.at);
      eye.copy(face.n.lengthSq() > 1e-8 ? face.n.normalize() : new THREE.Vector3(-dir, 0, 0)).add(new THREE.Vector3(-dir * 0.15, 0, 0.75)).normalize().multiplyScalar(face.size * 0.95 + 0.012).add(at);
    }
    eye.y = Math.max(GROUND + 0.007, eye.y);
    cam.setFocalLength(shot === 2 ? 19 : 21);
    cam.position.copy(eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    cam.rotateZ(dir * (shot === 2 ? 0.3 : -0.1 - 0.08 * k));
    cam.updateMatrixWorld();
    stage.dof.focusBand = 9;
    stage.focusTarget.copy(at);
  };
  const camera = (dt: number): void => {
    if (!m) return;
    if (present) return present.camera(dt);
    hitCam.t += dt;
    if (koInk && !vs && koInk.t >= 0) return koCam(0, Math.min(1, koInk.t / KO_SLOW));
    const cam = game().stage.camera;
    cam.setFocalLength(42);
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const tanH = tanV * cam.aspect;
    const [a, b] = m.f;
    let mid = (a.x + b.x) / 2;
    const span = Math.abs(a.x - b.x) + 0.12;
    // Alto a encuadrar: del piso a la cabeza del más alto (salto incluido), dejando libre la franja del HUD de arriba.
    const top = Math.max(...m.f.map((f) => f.y + Math.max(...f.model.body.map((sh) => Math.max(sh.a[1], sh.b[1]) + sh.r)))) + 0.012;
    const floor = -0.008;
    let D = Math.max(span / (2 * tanH), (top - floor) / (2 * tanV * 0.7), 0.2);
    let lookY = (top + floor) / 2;
    if (m.phase === 'intro') D *= 1 + 0.35 * Math.max(0, 1 - m.phaseT / FIGHT.introFrames);
    if (m.phase === 'ko' || (m.phase === 'end' && m.f.some((f) => f.ko))) {
      const loser = m.f.find((f) => f.ko) ?? a;
      mid = mid * 0.4 + loser.x * 0.6;
      D *= 0.82;
      lookY -= 0.006;
    }
    // Golpe: entra de un tirón y vuelve frenando (0,35 s), hacia el punto de impacto, inclinada y sacudida en su dirección.
    const hk = hitCam.k * Math.exp(-hitCam.t * 9) * Math.min(1, hitCam.t * 60 + 0.4);
    D = Math.min(D, 0.5);
    let roll = -0.035 * hk * hitCam.dir * Math.cos(hitCam.t * 30);
    if (camCut) {
      // Primer plano del que tira el súper: corte seco, nunca pierde al otro de cuadro por más de 0,6 s.
      camCut.t -= dt;
      const f = m.f[camCut.who];
      mid = f.x + f.facing * 0.012;
      D = 0.17;
      lookY = 0.03 + f.y;
      roll = THREE.MathUtils.degToRad(2) * f.facing;
      if (camCut.t <= 0) camCut = null;
    }
    game().stage.dof.focusBand = 1.6;
    // Cámara aérea OPCIONAL (tecla V): se ve la tabla entera y la mesa alrededor. Por defecto, la lateral de siempre.
    const aerial = camMode === 1 && !camCut && m.phase !== 'ko';
    if (aerial) D = Math.max(D * 1.35, 0.34);
    const elev = THREE.MathUtils.degToRad(camCut ? 6 : aerial ? 38 : 11);
    const tp = new THREE.Vector3(mid, GROUND + lookY + D * Math.sin(elev), z0 + D * Math.cos(elev));
    const tl = new THREE.Vector3(mid, GROUND + lookY, z0);
    if (m.phase === 'ko') {
      const loser = m.f.find((f) => f.ko);
      if (loser) {
        const ang = THREE.MathUtils.degToRad(20) * Math.min(1, m.phaseT / 70) * -loser.facing;
        const piv = new THREE.Vector3(loser.x, tp.y, z0);
        tp.sub(piv).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang).add(piv);
      }
    }
    // PRIMERA PERSONA: atrás y apenas arriba de la cabeza de tu chizito, mirando al rival (se ve el borde de tu cabeza y los
    // brazos cuando pegan). En el KO y en los cortes vuelve la lateral.
    if (camMode === 2 && !camCut && m.phase !== 'ko' && views) {
      // PRIMERA PERSONA: la cámara ES tu chizito (está en su cara de ketchup y va con su cuerpo), pero ESTABILIZADA como una
      // cabeza de verdad: los ojos compensan. Mira siempre al rival, el horizonte queda derecho y del cuerpo toma sólo una parte
      // del cabeceo y del giro (se siente la piña sin marear). Antes copiaba cada inclinación y no se veía nada.
      cam.setFocalLength(24);
      game().stage.dof.focusBand = 9;
      const v = views[me()];
      const B = m.f[me()].model.basis;
      if (fpFor !== v) {
        fpFor = v;
        fpStrokes = [];
        v.root.traverse((o) => {
          if (o.userData.front) fpStrokes.push(o);
        });
        fpInit = false;
      }
      v.root.updateMatrixWorld(true);
      const fwdW = new THREE.Vector3(...B.f).transformDirection(v.root.matrixWorld);
      const eye = new THREE.Vector3();
      if (fpStrokes.length) {
        const box = new THREE.Box3();
        for (const o of fpStrokes) box.expandByObject(o);
        box.getCenter(eye);
      } else eye.copy(v.head()).lerp(new THREE.Vector3().setFromMatrixPosition(v.root.matrixWorld), 0.4);
      eye.addScaledVector(fwdW, 0.004);
      const o = m.f[1 - me()];
      const target = new THREE.Vector3(o.x, GROUND + o.y + 0.03, z0);
      // Dirección: 85 % hacia el rival, 15 % hacia donde mira el cuerpo (el giro de la piña se nota, apenas).
      const toRival = target.clone().sub(eye).normalize();
      const dir = toRival.multiplyScalar(0.85).addScaledVector(fwdW, 0.15).normalize();
      if (!fpInit) {
        fpEye.copy(eye);
        fpDir.copy(dir);
        fpInit = true;
      }
      // La posición sigue rápido (es su cabeza) y la mirada más lento (los ojos fijan al rival).
      fpEye.lerp(eye, 1 - Math.exp(-dt * 14));
      fpDir.lerp(dir, 1 - Math.exp(-dt * 6)).normalize();
      const j = new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0).multiplyScalar(0.35);
      cam.position.copy(fpEye).add(j);
      cam.up.set(0, 1, 0);
      cam.lookAt(fpEye.clone().add(fpDir));
      cam.updateMatrixWorld();
      camPos.copy(fpEye);
      camLook.copy(fpEye).addScaledVector(fpDir, 0.06);
      game().stage.focusTarget.copy(new THREE.Vector3(m.f[1 - me()].x, GROUND + m.f[1 - me()].y + 0.02, z0));
      shake *= Math.pow(0.002, dt);
      aber = aber < 0.02 ? 0 : aber * Math.pow(1e-6, dt);
      game().stage.aberration.offset.set(0.0045 * aber, 0.0015 * aber);
      return;
    }
    if (!camInit) {
      camPos.copy(tp);
      camLook.copy(tl);
      camInit = true;
    }
    const k = camCut ? 1 : 1 - Math.exp(-dt * (m.phase === 'ko' ? 2.2 : 4.5));
    camPos.lerp(tp, k);
    camLook.lerp(tl, k);
    shake *= Math.pow(0.002, dt);
    aber = aber < 0.02 ? 0 : aber * Math.pow(1e-6, dt);
    game().stage.aberration.offset.set(0.0045 * aber, 0.0015 * aber);
    const j = new THREE.Vector3((Math.random() - 0.5) * shake + 0.006 * hk * hitCam.dir * Math.cos(hitCam.t * 34), (Math.random() - 0.5) * shake, 0);
    // Respira: cámara en mano, casi nada (quieta del todo parecía una foto).
    const now = performance.now() / 1000;
    j.x += 0.0011 * Math.sin(now * 0.7) + 0.0005 * Math.sin(now * 1.9);
    j.y += 0.0007 * Math.sin(now * 0.9 + 1);
    // El tirón va después del suavizado de la cámara (si no, se lo comía).
    const aim = camLook.clone();
    aim.x += (hitCam.x - aim.x) * Math.min(0.4, 0.3 * hk);
    cam.position.copy(camPos).lerp(aim, Math.min(0.22, 0.13 * hk)).add(j);
    cam.lookAt(aim.add(j.multiplyScalar(0.5)));
    if (roll) cam.rotateZ(roll);
    cam.updateMatrixWorld();
    game().stage.focusTarget.copy(camLook);
  };

  // Viaje de cámara de entrada/salida.
  let tween: { t: number; from: { pos: THREE.Vector3; quat: THREE.Quaternion }; done?: () => void } | null = null;

  const step = (input: FightInput): void => {
    if (!m) return;
    // Corrida rankeada: se graba exactamente lo que entra al motor (después de terminar ya no cuenta).
    if (run?.rec && m.phase !== 'over') run.rec.push(input);
    advance2([input, aiInput(m, ai, 1)]);
    run?.tr?.feed(m);
  };
  /** Contra un amigo: da mi entrada (vale 3 cuadros más adelante) y simula sólo si ya están las dos. false = hay que esperar. */
  const stepVs = (): boolean => {
    const ls = vs?.ls;
    if (!m || !vs || !ls) return false;
    if (vs.fix && ls.next >= vs.fix.n) applyFix(vs.fix);
    if (ls.wants()) ls.push(hud.menuOpen() ? { x: 0 } : readInput());
    const pair = ls.take();
    if (!pair) {
      // Medio segundo sin la entrada del otro: se avisa (si no, parece que se colgó el juego).
      if (++vs.wait === 30) hud.sub('CONEXIÓN', 'Esperando a tu amigo…');
      return false;
    }
    if (vs.wait >= 30) hud.sub(null);
    vs.wait = 0;
    if (duel && m.phase !== 'over') duel.push(pair);
    advance2(pair);
    // Cada segundo los dos lados comparan una huella del estado: si difiere, se avisa (no debería pasar: el motor es determinista).
    if (m.frame % 60 === 0) {
      const h = hashMatch(m);
      vs.sums[0].set(m.frame, h);
      vs.link?.send({ t: 'h', g: vs.gen, f: m.frame, h, e: vs.epoch });
      checkSums();
    }
    return true;
  };
  const checkSums = (): void => {
    if (!vs?.ls || !m) return;
    for (const [f, h] of vs.sums[0]) {
      const o = vs.sums[1].get(f);
      if (o === undefined) continue;
      vs.sums[0].delete(f);
      vs.sums[1].delete(f);
      if (o !== h) {
        console.warn(`[pelea] los dos lados se separaron en el cuadro ${f}`);
        // El que invitó manda su estado entero; el otro lo pisa y rehace los pasos que ya simuló (`applyFix`).
        if (vs.me === 0) {
          vs.epoch++;
          vs.sums = [new Map(), new Map()];
          vs.link?.send({ t: 'state', g: vs.gen, n: vs.ls.next, e: vs.epoch, s: packMatch(m) });
        }
        return;
      }
    }
  };
  /** Invitado: pisa la pelea con el estado del que invitó (de antes del paso `n`) y rehace lo que ya simuló desde ahí. */
  const applyFix = (fix: { n: number; e: number; s: string }): void => {
    if (!vs?.ls || !m) return;
    vs.fix = null;
    const redo = vs.ls.since(fix.n);
    if (!redo) { hud.popup(0, 0.09, 'SE DESINCRONIZÓ: PEDÍ REVANCHA', '', 'hint'); return; }
    duel = null; // se pisó el estado: la repetición ya no reproduce la pelea (no cuenta para el ranking)
    Object.assign(m, unpackMatch(fix.s));
    for (const p of redo) stepMatch(m, p);
    m.events = [];
    vs.epoch = fix.e;
    vs.sums = [new Map(), new Map()];
    prev = cur = [poseOf(m.f[0]), poseOf(m.f[1])];
  };
  /**
   * Retratos del HUD: una foto de la cara de cada uno con la misma cámara y el mismo posprocesado (de 3/4, del lado al que mira),
   * recortada en cuadrado del centro del lienzo. Se saca al empezar el round 1, con las luces del show prendidas.
   */
  let wantPortraits = false;
  const portraits = (): void => {
    if (!m || !views) return;
    const st = game().stage;
    st.scene.updateMatrixWorld();
    const cam = st.camera;
    const was = { p: cam.position.clone(), q: cam.quaternion.clone(), fd: st.dof.focusDistance };
    const cv = st.renderer.domElement;
    const side = Math.min(cv.width, cv.height) * 0.8;
    views.forEach((_, i) => {
      // La cámara mira la cara de frente (desde el centro del cuerpo hacia la cara) y la encuadra entera.
      const { at: h, n, size } = faceOf(i as 0 | 1);
      n.y = 0;
      // Nunca desde atrás de la escena: la cara tiene que mirar hacia la cámara de la pelea.
      if (n.lengthSq() < 1e-8 || n.z < 0) n.set(m!.f[i].facing * 0.35, 0, 1);
      n.normalize();
      const dist = size / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.8) / 2);
      cam.position.copy(h).addScaledVector(n, dist).add(new THREE.Vector3(0, dist * 0.08, 0));
      cam.lookAt(h);
      cam.updateMatrixWorld();
      st.dof.focusDistance = cam.position.distanceTo(h);
      st.renderer.shadowMap.needsUpdate = true; // sin el mapa del foco recién prendido la foto sale quemada
      st.composer.render(0);
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      c.getContext('2d')!.drawImage(cv, (cv.width - side) / 2, (cv.height - side) / 2, side, side, 0, 0, 128, 128);
      hud.portrait(i as 0 | 1, c.toDataURL('image/jpeg', 0.85));
    });
    cam.position.copy(was.p);
    cam.quaternion.copy(was.q);
    cam.updateMatrixWorld();
    st.dof.focusDistance = was.fd;
  };
  const advance2 = (pair: [FightInput, FightInput]): void => {
    if (!m) return;
    if (cur) prev = cur;
    stepMatch(m, pair);
    for (const e of m.events) onEvent(e);
    // La nube del súper queda en la tabla: se renueva mientras dura.
    if (m.frame % 12 === 0) for (const z of m.zones) cloud(P3(z.x, z.y), 6, 0xff9424, 0.015, z.r * 0.8, 0.01);
    trackTrails();
    cur = [poseOf(m.f[0]), poseOf(m.f[1])];
    if (!prev) prev = cur;
  };

  // ── Presentación (present.ts): cantada, los planos van a tiempo con la canción de cada rival. Cualquier tecla la saltea. ──
  const rival = (): (typeof SONG_CUES)[number] => SONG_CUES[Math.min(3, Math.max(1, level))];
  // Una canción por villano (`public/assets/sounds/musica-brocoloco.mp3`, etc.); contra un amigo, `musica-pelea`.
  const theSong = (): SoundId => (vs ? 'musica-pelea' : rival().song);
  const playSong = (): void => {
    game().audio.censor = censored;
    game().audio.musicOn(theSong());
  };
  let sickUntil = 0;
  const endPresent = (): void => {
    if (!present) return;
    const { pending } = present;
    present.dispose();
    present = null;
    for (const e of pending) onEvent(e);
    // De la última toma a la de pelea, en movimiento (no de golpe).
    camPos.copy(game().stage.camera.position);
    camInit = true;
  };

  /** Segundos del K.O.: corte a otro ángulo con el golpe casi detenido · dos viñetas en tinta, cada una más encima. */
  const KO_SLOW = 1.2;
  const KO_PANEL = 0.95;
  /** `t` corre desde que arranca la cámara lenta (−1 = todavía el congelado del impacto; contra un amigo no hay cámara lenta). */
  let koInk: { who: 0 | 1; t: number; panel: 0 | 1 | 2 } | null = null;
  /** Lo que se dicen al terminar un round (`at` = s desde el cartel). */
  let chat: { at: number; who: 0 | 1; text: string }[] = [];
  let chatT = 0;
  const chatStep = (dt: number): void => {
    if (!chat.length || paused) return;
    chatT += dt;
    const k = chat.findIndex((c) => chatT < c.at);
    const now = chat[(k < 0 ? chat.length : k) - 1];
    const over = chatT > chat[chat.length - 1].at + 1.9;
    if (over) hud.sub(null), (chat = []);
    else if (now && chatT - dt < now.at) {
      hud.sub(now.who ? rival().name : 'TU CHIZITO', now.text);
      game().audio.play(now.who ? rival().voice : 'chizito-voz', 0.9);
    }
  };
  const theirName = (): string => (vs ? 'TU AMIGO' : rival().name);
  /** Saca la viñeta `n` desde su ángulo (la cámara de la pelea no se entera). */
  const koPanel = (n: 1 | 2): void => {
    const st = game().stage;
    const cam = st.camera;
    const was = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.getFocalLength(), d: st.dof.focusDistance };
    koCam(n, n === 1 ? 1.4 : 1);
    st.dof.focusDistance = cam.position.distanceTo(st.focusTarget);
    st.composer.render(0);
    const f = m!.f[koInk!.who];
    const p = project(f.x, f.y + 0.022);
    hud.manga(inkFrame(st.renderer.domElement, p ? [p[0] / innerWidth, p[1] / innerHeight] : [0.5, 0.5]));
    cam.setFocalLength(was.f);
    cam.position.copy(was.p);
    cam.quaternion.copy(was.q);
    cam.updateMatrixWorld();
    st.dof.focusDistance = was.d;
    if (n === 1) hud.announce('K.O.', '', true, 2 * KO_PANEL + 0.5);
    game().audio.play(n === 1 ? 'remate' : 'golpe-pesado', 1);
  };
  const update = (dt: number): void => {
    if (!m || !views) return;
    const raw = dt;
    if (present && !paused) {
      if (present.step(raw)) endPresent();
    } else if (!paused && !(koInk && !vs && koInk.t >= 0)) {
      const scale = koInk && !vs ? 1 : m.phase === 'ko' ? 0.3 : 1;
      acc += dt * scale;
      let n = 0;
      while (acc >= FIGHT.dt && n < 6) {
        acc -= FIGHT.dt;
        n++;
        const hit = koInk && !vs && m.hitstop === 0;
        if (!vs) step(readInput());
        else if (!stepVs()) { acc = 0; break; }
        // El golpe final ya salió del congelado: de acá al paso siguiente (de parado a volando hacia atrás) se tarda KO_SLOW.
        if (hit && koInk) { koInk.t = acc = 0; hud.bare(); break; }
      }
      if (m.phase === 'fight') {
        fightT += dt;
        if (fightT > 7) hud.hideKeys();
      }
    }
    const kk = koInk && !vs && koInk.t >= 0 ? Math.min(1, koInk.t / KO_SLOW) : -1;
    const t = kk >= 0 ? 0.3 * kk + 0.7 * kk * kk : m.hitstop > 0 ? 1 : Math.min(1, acc / FIGHT.dt);
    fpK += ((camMode === 2 && !present && m.phase !== 'ko' ? 1 : 0) - fpK) * Math.min(1, raw * 6);
    if (prev && cur) views.forEach((v, i) => {
      const p = present ? present.pose(i as 0 | 1, cur![i]) : blendPose(prev![i], cur![i], t);
      // En primera persona se le saca el 3/4 de la cámara lateral: queda de frente a quien pelea (sólo el dibujo).
      const yaw = p.yaw - fpK * (m!.f[i].model.yaw ?? FIGHT.stanceYaw);
      v.apply({ ...p, yaw, y: p.y + GROUND }, z0, raw);
    });
    set?.update(raw);
    // El foco de cara apunta a la altura de la cara (un tercio del centro a la coronilla), no a la punta de la cabeza.
    if (set) views.forEach((v, i) => set!.track(i as 0 | 1, v.head().lerp(new THREE.Vector3(m!.f[i].x, m!.f[i].y + GROUND, z0), 0.65), m!.f[i].facing));
    // Con los luchadores ya posados en este cuadro (si no, la foto sale del lugar donde estaban antes).
    if (wantPortraits && !present) { wantPortraits = false; portraits(); }
    if (tween) {
      tween.t = Math.min(1, tween.t + raw / 1.0);
      const e = tween.t * tween.t * (3 - 2 * tween.t);
      camera(raw);
      const cam = game().stage.camera;
      const toPos = cam.position.clone();
      const toQuat = cam.quaternion.clone();
      cam.position.lerpVectors(tween.from.pos, toPos, e);
      cam.quaternion.slerpQuaternions(tween.from.quat, toQuat, e);
      cam.updateMatrixWorld();
      if (tween.t >= 1) {
        const d = tween.done;
        tween = null;
        d?.();
      }
    } else camera(raw);
    fx(raw);
    drawTrails();
    hud.update(m, raw, project);
    chatStep(raw);
    // K.O.: dos viñetas de historieta con la pelea congelada (contra un amigo sigue atrás: van sincronizados y sin cámara lenta).
    if (koInk) {
      if (koInk.t >= 0) koInk.t += raw;
      const n = Math.floor((koInk.t - KO_SLOW) / KO_PANEL) + 1;
      if (n > 2) {
        hud.manga(koInk = null);
        camInit = false; // corte de vuelta a la cámara de siempre: ahí se lo ve caer
      } else if (n > koInk.panel) koPanel((koInk.panel = n as 1 | 2));
    }
    perf(raw);
  };

  /** Si el cuadro tarda de más, baja la calidad de a poco (oclusión, desenfoque, resolución). */
  let set: FightSet | null = null;
  const perf = (dt: number): void => {
    if (!set || dt <= 0) return;
    perfN++;
    perfAcc += dt;
    if (perfN < 25) return;
    const avg = perfAcc / perfN;
    perfN = 0;
    perfAcc = 0;
    if (avg > 0.022 && level2 < 4) set.degrade(++level2);
  };

  const restart = (lv = level, withPresent = false): void => {
    if (!model || !views) return;
    level = Math.max(1, Math.min(AI_LEVELS.length, lv));
    const bro = vs?.theirs ? vs.theirs.model : rivalFighter(level);
    // Otro nivel = otro rival: se cambia también su modelo 3D (antes seguía el brócoli dibujado con el huevo o la quinoa adentro).
    if (!vs && viewLevel !== level) {
      const g = game();
      views[1].dispose();
      views[1] = rivalView(g.stage.scene, bro, level, rivalParts);
      views[1].root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true;
      });
      viewLevel = level;
    }
    m = createMatch(me() === 0 ? [model, bro] : [bro, model]);
    hud.manga(koInk = null);
    if (chat.length) hud.sub(null), (chat = []);
    lg.length = 0;
    // La corrida sigue si es el rival siguiente al que acaba de ganar; arranca de nuevo con el primero; si no, no cuenta.
    const s0 = seed;
    if (vs || !mySnap) run = null;
    else if (lv === 1) run = { replay: { v: 1, snapshot: mySnap, levels: [] }, scores: [], hashes: [], rec: null, tr: null };
    else if (!run || run.scores.length !== lv - 1 || run.replay.levels.length !== lv - 1) run = null;
    duel = vs ? new InputRecorder<[FightInput, FightInput]>(0, 0) : null;
    if (run) {
      run.rec = new InputRecorder(level, s0);
      run.tr = new ScoreTracker(0);
      run.replay.levels.push(run.rec.rep);
    }
    ai = newAi(seed++, level);
    hud.me = me();
    hud.show(!vs ? [model.name, bro.name] : me() === 0 ? ['TU CHIZITO', 'TU AMIGO'] : ['TU AMIGO', 'TU CHIZITO']);
    // Cuántas extremidades hay en cada cuadrante del chizito (lo que maneja cada botón).
    const f0 = m.f[me()];
    const count = (q: Quad): number => (q[1] === 'A' ? f0.arms : [...f0.legs, ...f0.pegs]).filter((k) => model!.limbs[k].side === q[0]).length;
    hud.pad({ LA: count('LA'), RA: count('RA'), LL: count('LL'), RL: count('RL') });
    paused = false;
    fightT = 0;
    acc = 0;
    prev = cur = null;
    views.forEach((v) => v.reattach());
    waved = false;
    if (withPresent && !vs && set) {
      game().audio.censor = censored;
      present = new Presentation({ stage: game().stage, hud, audio: game().audio, set, views, m, z0, fx: fxOn(), black }, level, [...m.events]);
    } else {
      playSong();
      for (const e of m.events) onEvent(e);
    }
    cur = [poseOf(m.f[0]), poseOf(m.f[1])];
    prev = cur;
    camInit = false;
  };

  let healTipAt = 0;

  // ── Sala contra un amigo ──
  /** Mi luchador tal como se arma ahora (el frente de la pelea es la CARA que marca la F: +Z del chizito, arriba = su eje largo). */
  const myModel = (): FighterModel => {
    mySnap = resolveSnapshot({ construction: game().construction, pieces: deps.pieces, orientation: { front: [...BUILDER_FACE], up: [...DEFAULT_COMBAT_UP] } });
    return playerModel(mySnap);
  };
  /** Arma en la escena el chizito del amigo desde su archivo (validado como cualquier archivo cargado). */
  const buildOther = (g: Game, file: string): { construction: Construction; pivot: THREE.Group } => {
    const { snapshot } = fromCreatureFile(JSON.parse(file), deps.pieces);
    const mk = (type: string, seed: number, params?: Parameters<AssetRegistry['create']>[3]): THREE.Object3D => {
      const o = g.assets.create(type, seed, 'hero', params);
      markHero(o);
      return o;
    };
    const pivot = new THREE.Group();
    pivot.position.copy(g.pivot.position);
    pivot.quaternion.copy(CONFIG.creature.homeRotation);
    const rootType = g.construction.root.data.type;
    pivot.add(mk(rootType, snapshot.rootSeed));
    g.stage.scene.add(pivot);
    const c = new Construction(rootType, snapshot.rootSeed, pivot);
    c.restore(clonePieces(snapshot.pieces), (d) => mk(d.type, d.seed, d.params), (d, parent) => poseFromData(d, deps.pieces.get(d.type), parent));
    return { construction: c, pivot };
  };
  const vsBtn = document.createElement('button');
  vsBtn.id = 'cf-vs';
  vsBtn.textContent = 'INVITAR A UN AMIGO';
  vsBtn.title = 'Pelear contra el chizito de un amigo, cada uno en su compu';
  const card = document.createElement('div');
  card.id = 'cf-room';
  card.hidden = true;
  host.append(vsBtn, card);
  const rk = mountRanking(host);
  const roomUrl = (room: string): string => `${location.origin}${location.pathname}?sala=${room}`;
  /** Tarjeta de la sala: estado y, para el que invita, el link. */
  const say = (text: string): void => {
    if (!vs) return;
    card.hidden = false;
    card.innerHTML = `<b>PELEA CONTRA UN AMIGO</b><span></span>${vs.me === 0 ? '<input readonly><button data-a="copy">Copiar link</button>' : ''}<button class="alt" data-a="leave">Cerrar sala</button>`;
    card.querySelector('span')!.textContent = text;
    const inp = card.querySelector('input');
    if (inp) inp.value = roomUrl(vs.room);
  };
  card.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a;
    if (a === 'copy' && vs) {
      void navigator.clipboard?.writeText(roomUrl(vs.room));
      card.querySelector('input')?.select();
      (e.target as HTMLElement).textContent = '¡Copiado!';
    }
    if (a === 'leave') leaveRoom();
  });
  const leaveRoom = (): void => {
    if (!vs) return;
    const v = vs;
    if (open) controller.close(); // cierra también la sala
    if (vs) {
      v.link?.close();
      vs = null;
      game().interaction.enabled = true;
    }
    card.hidden = true;
    btn.innerHTML = `${SWORDS}PELEAR`;
    btn.disabled = false;
  };
  /** Pelea número `g` de la sala: cuenta de cuadros nueva (se crea ANTES de que puedan llegar entradas del otro). */
  const newGen = (g: number): void => {
    if (!vs) return;
    vs.gen = g;
    if (vs.wait >= 30) hud.sub(null);
    vs.epoch = 0;
    vs.fix = null;
    vs.wait = 0;
    vs.sums = [new Map(), new Map()];
    const v = vs;
    vs.ls = new Lockstep(v.me, (f, i) => v.link?.send({ t: 'in', g, f, i }));
  };
  const tryStart = (): void => {
    if (!vs?.mine || !vs.theirs || !vs.link || open) return;
    newGen(1);
    card.hidden = true;
    void controller.open();
  };
  const onNet = (o: NetMsg): void => {
    if (!vs) return;
    if (o.t === 'me') {
      vs.theirs = { file: o.file, model: o.model, snap: o.snap, device: o.device, nick: o.nick };
      if (!vs.mine) say('Tu amigo ya está listo. Terminá tu chizito y apretá PELEAR.');
      tryStart();
    } else if (o.t === 'in') {
      if (o.g === vs.gen) vs.ls?.recv(o.f, o.i);
    } else if (o.t === 'h') {
      if (o.g === vs.gen && o.e === vs.epoch) { vs.sums[1].set(o.f, o.h); checkSums(); }
    } else if (o.t === 'state') {
      if (o.g === vs.gen && vs.me === 1 && o.e > vs.epoch) vs.fix = { n: o.n, e: o.e, s: o.s };
    } else if (o.t === 'again' && o.g > vs.gen) {
      newGen(o.g);
      hud.hideMenu();
      restart();
    }
  };
  const joinRoom = (room: string, who: 0 | 1): void => {
    vs = { room, me: who, link: null, mine: null, theirs: null, ls: null, gen: 0, other: null, sums: [new Map(), new Map()], epoch: 0, fix: null, wait: 0 };
    btn.innerHTML = `${SWORDS}PELEAR CON TU AMIGO`;
    say(who === 0 ? 'Mandale este link a tu amigo. Cuando los dos aprieten PELEAR, arranca.' : 'Te invitaron a pelear. Conectando con tu amigo…');
    openLink(room, who === 0).then((link) => {
      if (vs?.room !== room) return link.close();
      vs.link = link;
      link.on(onNet);
      link.onClose(() => {
        if (vs?.room !== room) return;
        if (open) {
          hud.showMenu('TU AMIGO SE FUE', 'Se cortó la conexión.', [{ a: 'exit', label: 'Volver a armar' }]);
          vs.ls = null;
        } else {
          leaveRoom();
          card.hidden = false;
          card.innerHTML = '<b>PELEA CONTRA UN AMIGO</b>Tu amigo cerró la sala.';
          window.setTimeout(() => { if (!vs) card.hidden = true; }, 4000);
        }
      });
      if (vs.mine) link.send({ t: 'me', ...vs.mine });
      say(vs.mine ? 'Listo. Esperando a que tu amigo apriete PELEAR…' : who === 0 ? 'Tu amigo entró. Cuando los dos aprieten PELEAR, arranca.' : 'Conectado. Armá tu chizito y apretá PELEAR.');
      tryStart();
    }, (err) => {
      console.warn('[pelea] sala', err);
      if (vs?.room !== room) return;
      say(who === 0 ? 'No se pudo abrir la sala (¿sin internet?). Cerrala y probá de nuevo.' : 'No se encontró la sala: pedile a tu amigo un link nuevo.');
    });
  };
  /** PELEAR dentro de una sala: fija mi chizito (no se edita más), lo manda y espera al otro. */
  const readyUp = (): void => {
    if (!vs || vs.mine) return;
    const g = game();
    for (let k = 0; k < 2; k++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    // Los dos lados simulan con el modelo pasado por JSON (idéntico bit a bit: JSON no distingue −0 de 0).
    vs.mine = { file: g.persistence.toJSON(), model: JSON.parse(JSON.stringify(myModel())) as FighterModel, snap: mySnap ?? undefined, device: deviceId(), nick: nickname() };
    g.interaction.enabled = false;
    btn.disabled = true;
    vs.link?.send({ t: 'me', ...vs.mine });
    say(vs.link ? 'Listo. Esperando a que tu amigo apriete PELEAR…' : 'Listo. Esperando a que tu amigo entre con el link…');
    tryStart();
  };
  /** Revancha: contra un amigo, los dos lados arrancan la pelea siguiente. */
  const again = (): void => {
    if (vs) {
      if (!vs.ls) return;
      newGen(vs.gen + 1);
      vs.link?.send({ t: 'again', g: vs.gen });
      hud.hideMenu();
    }
    restart(level);
  };
  vsBtn.addEventListener('click', () => { if (!vs) joinRoom(newRoom(), 0); });
  {
    const room = new URLSearchParams(location.search).get('sala');
    if (room && /^[a-z0-9-]{4,40}$/.test(room)) joinRoom(room, new URLSearchParams(location.search).has('anfitrion') ? 0 : 1);
  }

  const pause = (on: boolean, controls = false): void => {
    if (!m || m.phase === 'over') return;
    // Contra un amigo no se congela (el otro sigue): sólo se abre el menú.
    paused = on && !vs;
    keys.clear();
    if (on) hud.showMenu(controls ? 'CONTROLES' : vs ? 'MENÚ' : 'PAUSA', vs ? 'La pelea sigue: tu amigo te espera.' : 'La pelea está congelada.', vs ? [{ a: 'resume', label: 'Seguir' }, { a: 'exit', label: 'Salir de la sala', alt: true }] : [
      { a: 'resume', label: 'Seguir' },
      { a: 'again', label: 'Revancha', alt: true },
      { a: 'exit', label: 'Volver a armar', alt: true },
    ], true);
    else hud.hideMenu();
  };

  hud.onControls = () => {
    if (!paused) pause(true, true);
  };
  // Censura: NO se recuerda al volver a abrir (quedaba muda la música sin que se supiera por qué).
  let censored = false;
  hud.onCensor = (on) => {
    censored = on;
    game().audio.censor = on;
  };
  hud.onMenu = (a) => {
    if (a === 'resume') pause(false);
    if (a === 'again') again();
    if (a === 'next') {
      // Rival nuevo: con su presentación (apagón, vela, sus frases), como el primero. La música vuelve con los focos.
      const withPresent = wantsPresent();
      restart(level + 1, withPresent);
    }
    if (a === 'exit') controller.close();
  };

  const onKey = (down: boolean) => (e: KeyboardEvent): void => {
    if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return; // escribiendo el apodo
    if (!open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!KEYS.has(e.code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!down) {
      keys.delete(e.code);
      return;
    }
    if (hud.menuOpen()) {
      if (e.code === 'Escape' && (paused || (vs && m?.phase !== 'over'))) pause(false);
      else if (!e.repeat) hud.menuKey(e.code);
      return;
    }
    if (present) return endPresent();
    if (e.code === 'Escape') return pause(true);
    if (e.code === 'KeyV' && !e.repeat) {
      camMode = (camMode + 1) % 3;
      fpInit = false;
      if (m) hud.popup(m.f[camMode === 2 ? 1 - me() : me()].x, m.f[me()].y + 0.07, ['CÁMARA LATERAL', 'CÁMARA AÉREA', 'PRIMERA PERSONA'][camMode], '', 'hint');
      return;
    }
    if (e.code === 'KeyR' && m?.phase === 'over') return again();
    if (!e.repeat) edges.add(e.code);
    keys.add(e.code);
  };
  const kd = onKey(true);
  const ku = onKey(false);
  const noWheel = (e: Event): void => {
    if (open) e.stopImmediatePropagation();
  };
  const blur = (): void => {
    keys.clear();
    if (open && m?.phase === 'fight' && !paused) pause(true);
  };
  window.addEventListener('keydown', kd, true);
  window.addEventListener('keyup', ku, true);
  window.addEventListener('wheel', noWheel, true);
  window.addEventListener('blur', blur);
  const poll = window.setInterval(() => {
    btn.hidden = open || game().rig.inIntro;
    vsBtn.hidden = btn.hidden || !!vs;
    rk.btn.hidden = vsBtn.hidden;
    if (btn.hidden && !open) card.hidden = true;
    else if (vs && !open && !(vs.mine && vs.theirs && vs.link) && card.innerHTML) card.hidden = false;
  }, 300);

  // ── Ensayo invisible: mientras se arma el chizito, en ratos libres y de a un paso, se deja todo listo (modelos del brócoli,
  //    foto de la tabla, la arena armada y los shaders compilados con la luz de la pelea) para que PELEAR salga al instante. ──
  let warm: Promise<void> | null = null;
  let hurry = false;
  const wakers: (() => void)[] = [];
  const idle = (): Promise<void> =>
    hurry
      ? Promise.resolve()
      : new Promise((r) => {
          wakers.push(r);
          const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
          if (ric) ric(() => r(), { timeout: 1500 });
          else window.setTimeout(r, 250);
        });
  const prewarm = (): Promise<void> =>
    (warm ??= (async () => {
      await idle();
      const parts = await loadBroccoliParts();
      await idle();
      // La primera cara del brócoli tira sus rayos (quedan guardados) y sus materiales entran al ensayo.
      const bro = createBrocoli({ level: 1, parts });
      // Los rivales de los niveles 2 y 3 también entran al ensayo (sus materiales se compilan antes).
      const egg = createEgg();
      const quinoa = createQuinoa();
      await idle();
      const g = game();
      // También la vela de la presentación y lo que tiran los poderes (ramitos, cáscaras, granos, raíces): si no, su primer
      // dibujo compilaba un shader y trababa (la intro del brócoli se trababa ~2 s al prender la vela).
      const props = new THREE.Group();
      props.add(makeCandle(), new THREE.Mesh(floretGeo, floretMat), new THREE.Mesh(shellGeo, shellMat), ...grainMats.map((mt) => new THREE.Mesh(grainGeo, mt)));
      for (const mt of [crackMat, warnMat, splinterMat, rootMat, leafMat]) props.add(new THREE.Mesh(grainGeo, mt));
      props.add(waveMesh(POWERS.avalancha.h));
      props.traverse((o) => o.position.set(0, GROUND + 0.02, 0));
      await prewarmFight(g.stage, g.pivot.position.z, [bro, egg, quinoa, props], [g.pivot]);
      await idle();
      await loadEfk();
    })().catch((err) => console.warn('[pelea] no se pudo dejar lista de antemano', err)));
  const hurryUp = (): void => {
    hurry = true;
    wakers.splice(0).forEach((r) => r());
  };
  // Arranca cuando ya se está armando (pasó la intro) y el juego lleva unos segundos andando.
  let since = 0;
  const warmPoll = window.setInterval(() => {
    if (game().rig.inIntro) return;
    if ((since += 1) < 3) return;
    window.clearInterval(warmPoll);
    void prewarm();
  }, 1000);

  const controller: FightController = {
    onClose: null,
    onOpen: null,
    async open() {
      const g = game();
      if (open || g.rig.inIntro) return;
      controller.onOpen?.();
      void loadEfk();
      // Si había algo en la mano (ketchup, un palito), se suelta con Esc como en el juego.
      for (let k = 0; k < 2; k++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      // El frente de la pelea es la CARA que marca la F en el constructor (+Z del chizito), con arriba = su eje largo (+X):
      // de enfrentarse, se ven de perfil y la cara mira al rival.
      const mine = vs?.mine?.model ?? myModel();
      void g.audio.prepare(theSong()); // la canción se baja mientras se apagan las luces
      // Con presentación, primero se apagan las luces de la fiesta (todo lo que sigue se arma a oscuras).
      if (wantsPresent() && !vs) await blackout();
      // Si el ensayo no terminó (se apretó PELEAR enseguida), termina ya, sin esperar ratos libres.
      hurryUp();
      await prewarm();
      // Tu chizito como está AHORA (el ensayo se hizo con el de ese momento): las piezas clavadas después se compilan acá, a
      // oscuras, y no en medio de la intro del brócoli (se trababa ~2 s).
      await prewarmFight(g.stage, g.pivot.position.z, [], [g.pivot]);
      const parts = await loadBroccoliParts();
      rivalParts = parts;
      viewLevel = level;
      model = mine;
      z0 = g.pivot.position.z;
      saved = { pos: g.stage.camera.position.clone(), quat: g.stage.camera.quaternion.clone(), focal: g.stage.camera.getFocalLength(), enabled: g.interaction.enabled };
      g.interaction.enabled = false;
      g.interaction.hideFront();
      const myView = creatureView(g.construction, g.pivot, model, g.stage.renderer);
      if (vs?.theirs) {
        // Contra un amigo: su chizito se arma desde su archivo y se mueve con el modelo que él mandó.
        const o = buildOther(g, vs.theirs.file);
        vs.other = o.pivot;
        const theirView = creatureView(o.construction, o.pivot, vs.theirs.model, g.stage.renderer);
        views = vs.me === 0 ? [myView, theirView] : [theirView, myView];
      } else views = [myView, rivalView(g.stage.scene, rivalFighter(level), level, parts)];
      crumbs = [new Crumbs(g.stage.scene, '#f2c95a'), new Crumbs(g.stage.scene, vs ? '#f2c95a' : '#5c9a35')];
      chips = new Crumbs(g.stage.scene, '#e0a640');
      for (const c of [...crumbs, chips]) c.floorY = GROUND;
      open = true;
      btn.hidden = true;
      for (const sel of ['.cs-panel', '#cs-prober-btn', '#cs-prober', '#help']) {
        document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
          if (el.style.display !== 'none') {
            hidden.push(el);
            el.dataset.cfDisplay = el.style.display;
            el.style.display = 'none';
          }
        });
      }
      set = enterFightSet(g.stage, z0, views.map((v) => v.root), [g.bowlShadow?.decal, g.contactShadow?.decal].filter((d): d is THREE.Object3D => !!d));
      level2 = [0, 2, 2][game().stage.quality] ?? 3; // lo que la mesa ya bajó no se vuelve a medir
      perfN = 0;
      perfAcc = 0;
      // El juego mueve el chizito en cada cuadro (sacudida, rotor): la pelea se actualiza y se posa justo antes de dibujar.
      const stage = g.stage;
      const render = stage.render.bind(stage);
      stage.render = (dt: number) => {
        if (open) update(dt);
        render(dt);
      };
      restart(level, wantsPresent() && !vs);
      // Sin presentación, la cámara viaja del constructor a la pelea; con presentación, la primera toma entra al corte.
      tween = present ? null : { t: 0, from: { pos: saved.pos.clone(), quat: saved.quat.clone() } };
    },
    close() {
      if (!open) return;
      open = false;
      const won = !vs && level === AI_LEVELS.length && m?.phase === 'over' && m.winner === me();
      paused = false;
      keys.clear();
      hud.manga(koInk = null);
      hud.hide();
      black.style.opacity = '0';
      present?.dispose();
      present = null;
      const g = game();
      g.audio.censor = false; // la censura es de la pelea: afuera la música sigue
      // Volver a armar: la próxima pelea empieza otra vez por el primer rival (antes seguía el nivel en el que se salió).
      level = startLevel;
      delete (g.stage as { render?: unknown }).render;
      views?.forEach((v) => v.dispose());
      views = null;
      // Salir de la pelea contra un amigo cierra la sala (el otro ve "tu amigo se fue").
      const wasVs = vs;
      if (wasVs) {
        wasVs.other?.removeFromParent();
        wasVs.link?.close();
        vs = null;
        card.hidden = true;
        btn.innerHTML = `${SWORDS}PELEAR`;
        btn.disabled = false;
      }
      set?.restore();
      game().stage.aberration.offset.set(0, 0);
      set = null;
      crumbs?.forEach((c) => c.clear());
      crumbs = null;
      chips?.clear();
      chips = null;
      pfx?.dispose();
      pfx = null;
      for (const g of shotMeshes.values()) g.removeFromParent();
      shotMeshes.clear();
      for (const g of groundMeshes.values()) g.removeFromParent();
      groundMeshes.clear();
      for (const s of stars) s.removeFromParent();
      stars.length = 0;
      for (const t of trails.values()) {
        t.mesh.removeFromParent();
        t.mesh.geometry.dispose();
      }
      trails.clear();
      for (const el of hidden) el.style.display = el.dataset.cfDisplay ?? '';
      hidden.length = 0;
      if (saved) {
        g.stage.camera.position.copy(saved.pos);
        g.stage.camera.quaternion.copy(saved.quat);
        g.stage.camera.setFocalLength(saved.focal);
        g.stage.camera.updateMatrixWorld();
        g.interaction.enabled = saved.enabled || !!wasVs;
      }
      tween = null;
      shake = 0;
      m = null;
      prev = cur = null;
      btn.hidden = false;
      const cb = controller.onClose;
      controller.onClose = null;
      cb?.(won);
    },
    isOpen: () => open,
    match: () => m,
    model: () => model,
    paused: () => paused,
    advance(frames, input) {
      for (let f = 0; f < frames; f++) {
        if (!m) return;
        step(typeof input === 'function' ? input(f) : (input ?? readInput()));
      }
      prev = cur;
    },
    restart,
    lastRun: () => lastRun,
    warm: () => prewarm(),
    destroy() {
      controller.close();
      window.clearInterval(poll);
      window.clearInterval(warmPoll);
      window.removeEventListener('keydown', kd, true);
      window.removeEventListener('keyup', ku, true);
      window.removeEventListener('wheel', noWheel, true);
      window.removeEventListener('blur', blur);
      hud.destroy();
      vsBtn.remove();
      card.remove();
      btn.remove();
      st.remove();
    },
  };
  // Apagón: capa negra sobre todo (menos el HUD). Las luces titilan y se cortan antes de la pelea; la presentación la levanta.
  const black = document.createElement('div');
  black.id = 'cf-black';
  host.append(black);
  const blackout = (): Promise<void> =>
    new Promise((done) => {
      // Titila como una instalación que falla, y se corta: clac.
      const steps: [number, number][] = [[0, 0.55], [90, 0.05], [170, 0.7], [240, 0.3], [330, 0.85], [420, 0.6], [560, 1]];
      black.style.transition = 'none';
      for (const [at, o] of steps) window.setTimeout(() => (black.style.opacity = String(o)), at);
      window.setTimeout(() => game().audio.play('apagon', 1), 540);
      window.setTimeout(done, 900);
    });
  // Sin cara no se pelea: hay que dibujarle un rostro con el ketchup (el diseño es libre, pero el ketchup es obligatorio).
  const nag = document.createElement('div');
  nag.id = 'cf-nag';
  nag.textContent = '¡Usá el ketchup para dibujarle un rostro!';
  host.append(nag);
  let nagT = 0;
  btn.addEventListener('click', () => {
    const hasFace = game().construction.faceStrokes().length > 0;
    if (!hasFace) {
      nag.classList.remove('on');
      void nag.offsetWidth; // vuelve a saltar en cada clic
      nag.classList.add('on');
      window.clearTimeout(nagT);
      nagT = window.setTimeout(() => nag.classList.remove('on'), 3800);
      return;
    }
    nag.classList.remove('on');
    if (vs) readyUp();
    else void controller.open();
  });
  return controller;
}
