/**
 * Modo AVENTURA "¡QUE NO TE COMAN!": el juego ARRANCA por acá. Después de la intro, el cartel de MISIÓN pide armar al chizito
 * para lo que viene (misión 1: una CARA de ketchup y DOS PIERNAS) y el botón ¡A CORRER! baja a tu chizito (sus mallas reales)
 * desde la ZONA DE ARMADO (el centro de la mesa, entre los ingredientes) a la mesa GIGANTE, con la cámara
 * ALTA detrás, que mira siempre hacia la meta (rueda = acercar o alejar, C = toda la mesa).
 * SIGILO: el NENE gordo jipi (`kid.ts`), parado al lado de la mesa, come mirando su plato y cada tanto levanta la cabeza y
 * barre la mesa con la mirada. Hay que llegar a la TORTA (altísima, de avena proteica: la ESCALADA, `climbMode.ts`) sin que te vea: E = cubrirse de
 * espaldas a algo alto (la cámara pasa a sobre el hombro y se lo ve comer), Shift = correr (se ve más), tirar cosas de la mesa
 * lo distrae. Si te ve: cara de ASCO, te agarra y te TIRA AL PISO (la caída cenital en cámara súper lenta, boca arriba, con tu
 * cara de ketchup preocupada, `face.ts`; contra el piso se parte). Al llegar a la torta: para treparla hacen falta BRAZOS → hay
 * que volver a la zona de armado. Las piernas PISAN: dos apoyos con IK (cualquier largo). Motor en `engine.ts` (puro).
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import { fighterFromSnapshot, type FighterModel } from '../creature/fight/fighter';
import { creatureView, type FighterView } from '../creature/fight/render';
import { qAxis, qFromTo, QI, qMul, type Q } from '../creature/fight/quat';
import { ownMeshes, resolveSnapshot } from '../creature/resolve';
import { ZONES, zoneOf } from '../creature/zones';
import type { SurfaceHit } from '../interaction/Picker';
import { ALL_DEFINITIONS } from '../pieces/definitions';
import { PieceRegistry } from '../pieces/PieceRegistry';
import { BUILDER_FACE, DEFAULT_COMBAT_UP } from '../model/Construction';
import { ROOM } from '../render/Room';
import { CAKE } from '../render/Party';
import { BULBS_NAME } from '../render/Bulbs';
import { BOWL_LAYER, HERO_LAYER } from '../render/ContactShadow';
import { CONFIG } from '../config';
import { ADV, coverSpot, createAdventure, gaitOf, groundAt, stepAdventure, type AdvInput, type AdvState, type KidSpot, type Mission, type Plat } from './engine';
import { worriedFace, type WorriedFace } from './face';
import { buildBlob } from './blob';
import { keyHints } from '../ui/keyHints';
import { buildKid, loadKid, type KidMood, type KidView } from './kid';
import { startClimb, type ClimbCtx, type ClimbMode } from './climbMode';
import type { PaperId } from './fly';
import { startFly, type FlyMode } from './flyMode';

/**
 * LA HISTORIA (de Franco): los chizitos nacieron para que se los coman, pero los trajeron por error al cumpleañito del hijo de
 * unos padres jipis. Su última chance: TOSTARSE en la vela de la torta (tostados, como el café, nadie se les resiste).
 */
const STORY: Record<string, { lines: string[]; goal?: string; back?: boolean }> = {
  intro: {
    lines: [
      'Los chizitos nacieron para que se los coman. Pero los trajeron POR ERROR al cumpleañito del hijo de unos padres JIPIS: acá nadie come chatarra.',
      'Su última chance: TOSTARSE en la llama de la vela, arriba de la torta. Tostaditos, como el café, nadie se les resiste.',
      'Eligieron a tu chizito. Llegá a la TORTA sin que te vea el NENE: si te ve, le da asco… y te tira al piso.',
    ],
    goal: 'Llegá a la TORTA sin que te vea el nene',
  },
  torta: { back: true, lines: ['¡Llegaste a la TORTA! Es altísima: TORTA DE AVENA PROTEICA.', 'Para treparla vas a necesitar BRAZOS. Volvé a la ZONA DE ARMADO, donde empezaste, a ponértelos.', 'No te olvides: con SHIFT corrés. Apurate, que no falta mucho para que vengan a soplar la vela.'], goal: 'Volvé a la ZONA DE ARMADO (donde empezaste)' },
  armado: { back: true, lines: ['¡Zona de armado! Ponele DOS BRAZOS a tu chizito y volvé a la torta.'] },
  torta2: { back: true, lines: ['¡Llegaste a la torta con BRAZOS! Arriba está la VELA: tu última chance de tostarte.', 'Mantené ↑ para trepar (Q y W alternadas con ritmo: más rápido). Cada BORDE te da aire. Desde arriba cae comida sana: ¡ojo!'] },
};
/** Misiones del cartel del constructor ("armar y rearmar" antes de cada etapa). */
const MISSIONS = [
  { n: 1, title: '¡A CORRER!', text: 'Llegá a la TORTA, del otro lado de la mesa, sin que te vea el nene. Para correr vas a necesitar piernas.', need: 'Ponele DOS PIERNAS (palitos en la parte de abajo)', role: 'leg' as const },
  { n: 2, title: '¡A TREPAR!', text: 'La torta es altísima. Para treparla vas a necesitar BRAZOS (palitos en el medio). Después, volvé a la torta.', need: 'Ponele DOS BRAZOS', role: 'arm' as const },
  { n: 3, title: '¡GUERRA!', text: 'La VIANDA SANA no te deja llegar al bowl: EL BROCOLOCO, HUEVO RE DURO y el MONSTRUO DE QUINOA. Rearmate para pelear: brazos que peguen y escudos de papita o nacho.', need: 'Ponele DOS BRAZOS', role: 'arm' as const },
  { n: 4, title: '¡A VOLAR!', text: 'Ganaste la guerra: ¡a casa! La caja del KIOSCO está en el piso. Elegí el papel del avión: pesado va rápido pero cae más; torcido, tira para un lado.', need: 'Ponele DOS BRAZOS (para hacer equilibrio)', role: 'arm' as const },
];
const GO = ['¡A CORRER!', '¡A LA TORTA!', '¡A PELEAR!', '¡A VOLAR!'];
const PAPER_TEXT: Record<PaperId, [string, string]> = { selva: ['PALITO DE LA SELVA', 'chico: rápido y ágil'], servilleta: ['SERVILLETA', 'grande: lenta, flota más'] };
/** Zona de armado: la esquina opuesta a la torta, entre los recipientes de ingredientes (donde flota el chizito en el constructor). */
const ARMADO = { x: 0, z: -0.012, r: 0.05 };
/** El nene: al costado derecho de la mesa, mirando hacia el centro (−x). Su plato, adelante, al borde. */
const KID_AT = { x: ROOM.cx + 3.33, z: -2.6 };
const KID_PLATE = { x: ROOM.cx + 2.9, z: -2.68 };
/** Zoom de la vista global (C o la rueda): entra casi toda la mesa. */
const FAR = 3.4;

const WALK_KEYS = '← ↑ ↓ → caminar · SHIFT correr (se te ve más) · ESPACIO saltar · E esconderte · C ver toda la mesa · ESC salir';
const css = `
#adv-btn{position:fixed;right:208px;top:22px;z-index:41;display:flex;align-items:center;gap:8px;border:0;border-radius:18px;padding:12px 22px 11px 18px;cursor:pointer;font:400 22px/1 var(--display);letter-spacing:.03em;color:#fff;background:linear-gradient(#ff4d3d,#e2231a);box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024;transition:transform .12s}
#adv-btn:hover{transform:translateY(-3px) scale(1.03)}#adv-btn[hidden]{display:none}
body.adv #cf-btn,body.adv #cf-vs,body.adv #rk-btn,body.adv #adv-btn,body.adv #help,body.adv #cf-nag,body.adv #info{display:none!important}
#adv{position:fixed;inset:0;z-index:45;pointer-events:none;display:none;font:800 16px/1.2 var(--text);color:#fff}
#adv.on{display:block}
#adv .top{position:absolute;left:0;right:0;top:16px;display:flex;justify-content:space-between;align-items:flex-start;padding:0 22px}
#adv .eye{width:150px;display:flex;flex-direction:column;align-items:flex-start;gap:5px}
#adv .eye svg{width:54px;height:32px;filter:drop-shadow(0 3px 0 #0d1024)}
#adv .eye b{font:800 13px/1 var(--text);letter-spacing:.03em;-webkit-text-stroke:.3em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024}
#adv .meter{width:120px;height:9px;border-radius:6px;background:#0d1024aa;box-shadow:0 0 0 2px #fff6}#adv .meter i{display:block;height:100%;border-radius:6px;width:0;background:#ffd23f;transition:background .2s}
#adv .goal{padding:8px 16px;border-radius:14px;background:#0d1024cc;text-align:center;max-width:46vw}#adv .goal b{display:block;font:800 14px/1 var(--text);color:#ffd23f;margin-bottom:3px}
#adv .clock{font:400 25px/1 var(--display);-webkit-text-stroke:.2em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024;text-align:right;width:150px}#adv .clock small{display:block;font:800 15px/1.4 var(--text);-webkit-text-stroke-width:.3em}
#adv .big{position:absolute;left:0;right:0;top:17%;text-align:center;font:400 clamp(48px,5.6vw,84px)/1 var(--display);color:#ffd23f;-webkit-text-stroke:.17em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024;opacity:0;transition:opacity .2s}
#adv .big.on{opacity:1}#adv .big small{word-spacing:.12em;display:block;margin-top:.7em;font:800 clamp(19px,1.9vw,27px)/1.2 var(--text);color:#fff;-webkit-text-stroke-width:.28em}
#adv .bubble{position:absolute;left:0;top:0;transform:translate(-50%,-100%);font:400 52px/1 var(--display);color:#fff;-webkit-text-stroke:.17em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024;opacity:0;transition:opacity .15s}
#adv .bubble.on{opacity:1}#adv .bubble.alarm{color:#ff3b30;font-size:64px}
#adv .bubble.warn{color:#ffd23f;font-size:58px;animation:adv-bob .28s ease-in-out infinite alternate}@keyframes adv-bob{to{transform:translate(-50%,-118%) scale(1.08)}}
#adv .eye.warn svg{animation:adv-warn .3s ease-in-out infinite alternate}@keyframes adv-warn{to{transform:scale(1.3);filter:drop-shadow(0 0 12px #ffb000) drop-shadow(0 3px 0 #0d1024)}}
#adv .eye.warn b{color:#ffd23f}
#adv .act{position:absolute;left:50%;bottom:88px;transform:translateX(-50%) translateY(8px);display:flex;align-items:center;gap:10px;padding:7px 16px 7px 7px;border-radius:16px;background:#0d1024dd;box-shadow:0 0 0 3px #ffd23f;font:400 19px/1 var(--display);letter-spacing:.02em;white-space:nowrap;opacity:0;transition:opacity .15s,transform .15s}
#adv .act.on{opacity:1;transform:translateX(-50%)}
#adv .act kbd{display:grid;place-items:center;width:38px;height:38px;border-radius:10px;background:#ffd23f;color:#0d1024;font:400 25px/1 var(--display);box-shadow:0 4px 0 #b8901c}
#adv .act small{font:800 14px/1 var(--text);opacity:.85;margin-left:2px;letter-spacing:0}
#adv .sub{position:absolute;left:50%;bottom:13%;transform:translateX(-50%);padding:8px 18px;border-radius:12px;background:#000c;font:800 26px/1.2 var(--text);opacity:0;transition:opacity .2s;white-space:nowrap}#adv .sub.on{opacity:1}
#adv .story{position:absolute;left:50%;bottom:9%;width:min(720px,88vw);transform:translateX(-50%);padding:18px 24px 14px;border-radius:18px;background:#0d1024e6;box-shadow:0 0 0 3px #ffd23f;font:700 21px/1.35 var(--text);opacity:0;transition:opacity .25s}
#adv .story.on{opacity:1}#adv .story small{display:block;margin-top:8px;font:800 13px/1 var(--text);color:#ffd23f;text-align:right}
#adv .keys{position:absolute;left:22px;bottom:16px;display:flex;flex-wrap:wrap;gap:6px 14px;max-width:calc(100vw - 44px);box-sizing:border-box;padding:7px 14px 7px 8px;border-radius:14px;background:#0d1024c4;font:700 14px/1 var(--text)}
#adv .keys span{display:flex;align-items:center;gap:4px}#adv .keys kbd{display:grid;place-items:center;min-width:14px;height:22px;padding:1px 6px 0;border-radius:7px;background:#fff;color:#0d1024;font:800 12px/1 var(--text);letter-spacing:.02em;box-shadow:0 2px 0 #9aa0c0}#adv .keys kbd:last-of-type{margin-right:3px}
#adv .end{position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;background:rgba(8,10,28,.45)}
#adv .end.on{display:flex}
#adv .card{max-width:min(560px,90vw);padding:24px 30px;border-radius:22px;background:#13163a;box-shadow:0 0 0 3px #ffd23f;text-align:center}
#adv .card h2{margin:0 0 6px;font:400 45px/1 var(--display);color:#ffd23f}#adv .card p{margin:0 0 16px;color:#cfd3f5}
#adv .card button{text-transform:uppercase;margin:0 6px;border:0;border-radius:12px;padding:11px 18px 10px;cursor:pointer;font:800 15px/1 var(--text);background:#ffd23f;color:#0d1024}#adv .card button.alt{background:#fff}
#adv .drama{position:absolute;left:0;right:0;bottom:15%;display:flex;justify-content:center;gap:.02em;font:400 clamp(64px,9.5vw,150px)/1 var(--display);color:#fff;-webkit-text-stroke:.14em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #e2231a,0 .09em .3em #0009;transform:rotate(-3deg);opacity:0;transition:opacity .18s}
#adv .drama.on{opacity:1}#adv .drama i{font-style:normal;display:inline-block;white-space:pre;animation:adv-slam .34s cubic-bezier(.2,1.5,.4,1) both}
@keyframes adv-slam{from{opacity:0;transform:translateY(-.5em) scale(2.3) rotate(9deg)}60%{opacity:1}}
#adv::before,#adv::after{content:'';position:absolute;left:0;right:0;height:0;background:#000;transition:height .6s}
#adv.cine::before{top:0;height:9vh}#adv.cine::after{bottom:0;height:9vh}#adv .top,#adv .keys{transition:opacity .4s}#adv.cine .top,#adv.cine .keys,#adv.cine .act{opacity:0}
#adv-mission{position:fixed;left:22px;top:22px;z-index:31;width:min(44em,calc(100vw - 44px));box-sizing:border-box;padding:.85em 1.1em;display:grid;grid-template-columns:17em 1fr;column-gap:1.2em;align-items:center;border-radius:18px;background:#fff8ee;color:#3a2328;font:700 clamp(12px,2.05vh,15px)/1.25 var(--text);box-shadow:0 10px 28px rgba(120,40,40,.22),inset 0 0 0 2px #e8352b}
#adv-mission[hidden],body:has(#info.on) #adv-mission,body.adv #adv-mission{display:none}
#adv-mission b.t{display:block;font:800 13px/1 var(--text);color:#e8352b;margin-bottom:5px;letter-spacing:.04em}
#adv-mission h3{margin:0 0 .2em;font:400 1.8em/1 var(--display);color:#0d1024}#adv-mission p{margin:0}
#adv-mission .chk{margin-top:6px;display:flex;gap:9px;align-items:center;padding:.4em .65em;border-radius:12px;background:#fff;box-shadow:inset 0 0 0 2px #f1d6c8}#adv-mission .chk:first-child{margin-top:0}
#adv-mission .chk i{flex:none;width:22px;height:22px;border-radius:7px;box-shadow:inset 0 0 0 2px #e8352b;display:grid;place-items:center;font:900 14px/1 sans-serif;color:#fff}
#adv-mission .chk.ok i{background:#3fb950;box-shadow:none}#adv-mission .chk.ok i::after{content:'✔'}#adv-mission .chk span{flex:1}#adv-mission .chk em{font-style:normal;color:#e8352b}#adv-mission .chk.ok em{color:#3fb950}
#adv-mission .paper{display:flex;gap:8px;margin-top:8px}#adv-mission .paper button{flex:1;border:0;border-radius:12px;padding:.45em .7em;cursor:pointer;background:#fff;color:#3a2328;box-shadow:inset 0 0 0 2px #f1d6c8;text-align:left}
#adv-mission .paper b{display:block;font:800 .93em/1.1 var(--text)}#adv-mission .paper small{font:700 .87em/1.2 var(--text)}#adv-mission .paper .on{background:#ffd23f;box-shadow:inset 0 0 0 3px #0d1024}#adv-mission .paper button:focus-visible{outline:3px solid #2f9fd4}
#adv-btn.ready{animation:adv-pulse 1.1s ease-in-out infinite}@keyframes adv-pulse{50%{transform:translateY(-3px) scale(1.07);filter:brightness(1.12)}}
`;

const visible = (o: THREE.Object3D | null): boolean => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};
const advTag = (o: THREE.Object3D | null): string => {
  for (; o; o = o.parent) if (o.userData.adv) return o.userData.adv as string;
  return '';
};

/** Todo lo visible sobre la mesa más alto que 4 mm es un cilindro (`Plat`) con su altura. Devuelve también sus mallas. */
function scenePlats(scene: THREE.Scene, skip: THREE.Object3D, objs: { o: THREE.Object3D; pos: THREE.Vector3; rot: THREE.Euler }[]): { plats: Plat[]; puddles: { x: number; z: number; r: number }[]; meshes: THREE.Mesh[] } {
  const plats: Plat[] = [];
  const meshes: THREE.Mesh[] = [];
  // Lo que se empuja o está dado vuelta es UN objeto entero (el vaso con su franja, la cajita con su sorbete): un cilindro.
  const whole = new Map<THREE.Object3D, Plat>();
  const tagged = (o: THREE.Object3D | null): THREE.Object3D | null => {
    for (; o; o = o.parent) if (o.userData.adv === 'push' || o.userData.adv === 'whole') return o;
    return null;
  };
  const puddles: { x: number; z: number; r: number }[] = [];
  const box = new THREE.Box3();
  const t = ROOM.table;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !visible(mesh)) return;
    for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (p === skip) return;
    const tag = advTag(mesh);
    if (tag === 'skip') return;
    box.setFromObject(mesh);
    const hx = (box.max.x - box.min.x) / 2;
    const hz = (box.max.z - box.min.z) / 2;
    const x = (box.min.x + box.max.x) / 2;
    const z = (box.min.z + box.max.z) / 2;
    if (tag === 'puddle') return void puddles.push({ x, z, r: Math.min(hx, hz) });
    const owner = tagged(mesh);
    if (owner) {
      meshes.push(mesh);
      if (whole.has(owner)) return;
      const b = new THREE.Box3().setFromObject(owner);
      const c = b.getCenter(new THREE.Vector3());
      const r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2;
      const push = owner.userData.adv === 'push';
      const p: Plat = { x: c.x, z: c.z, r: r * 0.92, top: b.max.y, push, home: { x: c.x, z: c.z }, obj: objs.length };
      objs.push({ o: owner, pos: owner.position.clone(), rot: owner.rotation.clone() });
      whole.set(owner, p);
      plats.push(p);
      return;
    }
    if (box.min.y > 0.1 && tag !== 'climb') return;
    if (box.max.y < 0.004 || box.max.y > 0.6) return;
    if (Math.max(hx, hz) > 0.25) return;
    if (Math.abs(x - ROOM.cx) > t.halfW || z < t.zBack || z > t.zFront) return;
    meshes.push(mesh);
    plats.push({ x, z, r: Math.max(hx, hz) * 0.94, top: box.max.y, climb: tag === 'climb' });
  });
  return { plats, puddles, meshes };
}

type V3 = [number, number, number];
const F3: V3 = [1, 0, 0];
const U3: V3 = [0, 1, 0];
const S3: V3 = [0, 0, 1];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return l < 1e-6 ? S3 : [a[0] / l, a[1] / l, a[2] / l];
};
/** Giro que lleva la extremidad (dirección de reposo `d`, marco del luchador) un ángulo `a` hacia `to`. */
const toward = (d: readonly number[], to: readonly number[], a: number): Q => qAxis(norm(cross(d, to)), a);

/** Requisitos: una CARA de ketchup (obligatoria, como para pelear) y DOS PIERNAS (hay que correr). Los brazos, para la torta. */
export function adventureNeeds(g: Game, pieces: PieceRegistry, level1 = false): { why: string | null; model: FighterModel | null; legs: number; arms: number; face: boolean } {
  let model: FighterModel | null = null;
  try {
    model = fighterFromSnapshot(resolveSnapshot({ construction: g.construction, pieces, orientation: { front: [...BUILDER_FACE], up: [...DEFAULT_COMBAT_UP] } }), 'TU CHIZITO', true);
  } catch {
    model = null;
  }
  const arms = model?.limbs.filter((l) => l.role === 'arm').length ?? 0;
  const legs = model?.limbs.filter((l) => l.role === 'leg').length ?? 0;
  const face = g.construction.faceStrokes().length > 0;
  const why = !face ? '¡Usá el ketchup para dibujarle un rostro!' : level1 && arms > 0 ? 'Todavía NO lleva brazos: son para trepar la torta. Sacáselos (Supr) y ponele sólo las piernas.' : legs < 2 ? `Para correr, tu chizito necesita DOS PIERNAS: clavale ${legs ? 'otro palito' : 'dos palitos'} en la parte de abajo.` : null;
  return { why, model, legs, arms, face };
}

/** Pie de una pierna de apoyo: cadera y punta de reposo en el marco del chizito; dónde pisa (mundo) y su paso en el aire. */
interface Foot {
  limb: number;
  hip: THREE.Vector3;
  tip: THREE.Vector3;
  reach: number;
  /** Radio de la vara: inclinada, el borde de la punta baja r·sen θ más que el eje. */
  rad: number;
  rigid: boolean;
  p: THREE.Vector3;
  /** Dónde QUISO pisar (si no llega, el pie patina hacia la cadera: sin esto daba pasitos sin parar estando quieto). */
  goal: THREE.Vector3;
  planted: boolean;
  swing: { from: THREE.Vector3; to: THREE.Vector3; u: number; dur: number } | null;
}

export function mountAdventure(game: () => Game): { btn: HTMLButtonElement; open(): void; close(): void; state(): AdvState | null; mission(): Mission | null; debug(): unknown; step(n: number, inp: AdvInput): void; climb(): ClimbMode | null; climbStart(): void } {
  requestIdleCallback(() => void loadKid()); // así ya está cuando se sale a correr
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const pieces = new PieceRegistry();
  ALL_DEFINITIONS.forEach((d) => pieces.register(d));
  const btn = document.createElement('button');
  btn.id = 'adv-btn';
  btn.textContent = '¡A CORRER!';
  btn.title = 'Aventura: llegá a la torta sin que te vea el nene';
  const card = document.createElement('div');
  card.id = 'adv-mission';
  card.hidden = true;
  const ui = document.createElement('div');
  ui.id = 'adv';
  ui.innerHTML = `<div class="top"><div class="eye"><svg viewBox="0 0 54 32"><path d="M3 16 Q27 -6 51 16 Q27 38 3 16Z" fill="#fff"/><circle class="pup" cx="27" cy="16" r="8" fill="#2b1a10"/><path class="lid" d="M3 16 Q27 -6 51 16 Q27 -6 3 16Z" fill="#f1b995"/></svg><div class="meter"><i></i></div><b></b></div><div class="goal"><b>MISIÓN</b><span></span></div><div class="clock">0:00<small></small></div></div>
<div class="bubble">?</div><div class="big"></div><div class="sub"></div><div class="drama"></div><div class="act"><kbd>E</kbd><span></span></div><div class="story"><span></span><small>ESPACIO PARA SEGUIR</small></div>
<div class="keys">${keyHints(WALK_KEYS)}</div>
<div class="end"><div class="card"><h2></h2><p></p><button data-a="again">EMPEZAR DE NUEVO</button><button class="alt" data-a="exit">VOLVER A ARMAR</button></div></div>`;
  document.body.append(btn, card, ui);
  const $ = <T extends HTMLElement>(s: string): T => ui.querySelector(s) as T;
  const big = $('.big');
  const storyEl = $('.story');
  const bubble = $('.bubble');
  const sub = $('.sub');
  const dramaEl = $('.drama') as HTMLElement;
  let dramaT = 0;
  const actEl = $('.act');

  let open = false;
  let s: AdvState | null = null;
  let mi: Mission | null = null;
  let model: FighterModel | null = null;
  let view: FighterView | null = null;
  let kid: KidView | null = null;
  let myBlob: THREE.Mesh | null = null;
  let shadowSize = 0;
  let goalRing: THREE.Mesh | null = null;
  /** Misión del cartel (1 correr, 2 trepar: se pasa a la 2 al volver a la zona de armado). */
  // `?mision=2|3|4` arranca en esa etapa (`?mision2`: el nombre viejo de la 2).
  const query = new URLSearchParams(location.search);
  let level = query.has('mision2') ? 2 : THREE.MathUtils.clamp(Math.round(Number(query.get('mision')) || 1), 1, MISSIONS.length);
  let paper: PaperId = 'selva';
  /** Brazos de tu chizito al entrar (la torta, en la misión 2, los pide). */
  let armsN = 0;
  /** La cara de ketchup en versión preocupada (para la caída); se arma al entrar. */
  let face: WorriedFace | null = null;
  /** Llegó a la torta: la cámara la mira de abajo hacia arriba. */
  let arrive: { t: number } | null = null;
  let cakeTop = 1;
  /** El chizito al empezar el agarre (para la cámara) y la fase anterior del nene (para avisar "VOLVIÓ A COMER"). */
  let grabFrom: THREE.Vector3 | null = null;
  let prevKid = '';
  /** Objetos de la mesa que se mueven (empujados) o se caen; vuelven a su lugar al empezar de nuevo o al salir. */
  let objs: { o: THREE.Object3D; pos: THREE.Vector3; rot: THREE.Euler; vy?: number }[] = [];
  /** Lo que en la aventura pasa a proyectar sombra (el chizito, los recipientes): se devuelve al salir. */
  let casters: THREE.Mesh[] = [];
  let saved: { pos: THREE.Vector3; quat: THREE.Quaternion; focal: number; enabled: boolean; shadow: boolean; band: number; fightOnly: boolean; sun: THREE.Vector3; target: THREE.Vector3; ext: number } | null = null;
  let foot = 0;
  let tall = 0.05;
  let acc = 0;
  let bigT = 0;
  let subT = 0;
  let told = { up: 0, cover: 0 };
  let story: { lines: string[]; back?: boolean; then?: () => void } | null = null;
  /** LA PRESENTACIÓN (la primera vez): planos de cine con subtítulos; Espacio, Enter o Esc la saltean. */
  let film: { t: number; shot: number; then: () => void } | null = null;
  let filmSeen = false;
  /** Lo tiraron (el nene): la caída arranca de su mano. */
  let thrown = false;
  /**
   * Caída de la mesa: el centro del chizito (`p`) cae con gravedad en cámara súper lenta (`scale`: tiempo de juego por segundo
   * real), girando a boca arriba desde `q0`; `real` = segundos reales desde que empezó; `after` = desde que tocó el piso.
   */
  let fall: { t: number; real: number; y0: number; after: number; scale: number; hit?: boolean; p: THREE.Vector3; v: THREE.Vector3; q0: THREE.Quaternion; head: THREE.Vector3; out: THREE.Vector3; clear: number; broke: boolean; wide: boolean; parts: { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3 }[]; hidden: THREE.Object3D[] } | null = null;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camYaw = 0;
  /** Hacia dónde era "adelante" cuando se apretaron estas flechas: si la cámara gira caminando, él sigue derecho. */
  let aimYaw = 0;
  let aimKeys = 0;
  /** Qué tan lejos va la cámara (1 = de cerca; `FAR` = casi toda la mesa) y adónde va; segundos sin girar sola tras el mouse. */
  let zoom = 1;
  let zoomTo = 1;
  let mouseHold = 0;
  /** Giro de cámara pedido con el mouse (arrastrando) desde el último cuadro. */
  let mouseYaw = 0;
  let camInit = false;
  let gaitPh = 0;
  let eatT = 0;
  /** Piernas que pisan (IK de dos apoyos) y el cuerpo que resulta: alto, inclinación de costado y estiramiento. */
  let feet: Foot[] = [];
  /** Esquinas de la caja del cuerpo del chizito (sin piezas) en el marco del pivote: para que nunca atraviese la mesa. */
  let bodyCorners: THREE.Vector3[] = [];
  let bodyY = 0;
  let roll = 0;
  /** Lo que se DIBUJA: alto e inclinación suavizados (la solución exacta salta milímetros al cambiar de apoyo). */
  let dispY = 0;
  let dispRoll = 0;
  let stretch = 1;
  /** Inercia del cuerpo: velocidad y rumbo del cuadro anterior, aceleración suavizada, inclinación y cuánto se recuesta en la curva. */
  const lastV = new THREE.Vector3();
  let lastHead = 0;
  const accel = new THREE.Vector3();
  let tiltF = 0;
  let bank = 0;
  /** Centro de masa de la criatura respecto del medio del cuerpo [adelante, costado] (m): los pies van debajo de él. */
  let com: [number, number] = [0, 0];
  /** Brazos y demás varas: resortes (ángulo adelante/atrás y arriba/abajo, y sus velocidades). */
  let springs: { a: number; b: number; va: number; vb: number }[] = [];
  const keys = new Set<string>();
  const edges = new Set<string>();

  const say = (html: string, secs = 1.4): void => {
    if (secs) big.innerHTML = html;
    big.classList.toggle('on', secs > 0);
    bigT = secs;
  };
  const subtitle = (text: string, secs = 2): void => {
    sub.textContent = text;
    sub.classList.add('on');
    subT = secs;
  };
  /** Palabra grande de película: las letras caen de a una. */
  const drama = (text: string, secs = 1.2): void => {
    dramaEl.innerHTML = [...text].map((c, i) => `<i style="animation-delay:${i * 28}ms">${c}</i>`).join('');
    dramaEl.style.fontSize = text.length > 12 ? 'clamp(44px,6.4vw,104px)' : '';
    dramaEl.classList.add('on');
    dramaT = secs;
    sub.classList.remove('on');
  };
  const tell = (id: string, then?: () => void): void => {
    const sc = STORY[id];
    if (!sc) return then?.();
    if (sc.goal) $('.goal span').textContent = sc.goal;
    story = { lines: [...sc.lines], back: sc.back, then };
    storyEl.querySelector('span')!.textContent = story.lines[0];
    storyEl.classList.add('on');
  };
  const advanceStory = (): void => {
    if (!story) return;
    story.lines.shift();
    if (story.lines.length) {
      storyEl.querySelector('span')!.textContent = story.lines[0];
      return;
    }
    const then = story.then;
    story = null;
    storyEl.classList.remove('on');
    then?.();
  };

  const endFilm = (): void => {
    if (!film) return;
    const then = film.then;
    film = null;
    sub.classList.remove('on');
    camInit = false;
    then();
  };
  /** Los planos de la presentación: [desde cuándo (s), subtítulo]. */
  const FILM: [number, string][] = [
    [0, 'Un cumpleañito. Los papás son JIPIS: acá nadie come chatarra.'],
    [5, 'Brócoli, avena, yogur… El nene come sano y mira todo.'],
    [10, 'Los chizitos llegaron POR ERROR. Nadie los va a comer.'],
    [15, 'Su última chance: TOSTARSE en la llama de la vela, arriba de la torta. Tostaditos, nadie se les resiste.'],
    [21, 'Eligieron a TU chizito. Llegá a la torta… sin que te vea el nene.'],
  ];
  const FILM_END = 26;

  const readInput = (): AdvInput => {
    const h = (...c: string[]): boolean => c.some((k) => keys.has(k));
    const e = (...c: string[]): boolean => c.some((k) => edges.has(k));
    const inp: AdvInput = {
      turn: ((h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0)) as -1 | 0 | 1,
      move: ((h('ArrowUp', 'KeyW') ? 1 : 0) - (h('ArrowDown', 'KeyS') ? 1 : 0)) as -1 | 0 | 1,
      run: h('ShiftLeft', 'ShiftRight'),
      jump: e('Space'),
      act: e('KeyE'),
    };
    // Las flechas apuntan SEGÚN LA CÁMARA (↑ = hacia adentro de la pantalla, → = a la derecha): el chizito se da vuelta y camina
    // para allá. Cubierto (← → espía) o colgado, van tal cual.
    if (e('KeyC')) zoomTo = zoomTo > FAR / 2 ? 1 : FAR;
    const pressed = inp.turn * 3 + inp.move;
    if (pressed !== aimKeys) {
      aimKeys = pressed;
      aimYaw = camYaw;
    }
    if (pressed && s && s.cover < 0 && s.climb < 0 && !s.goCover) {
      const vx = Math.sin(aimYaw) * inp.move + Math.cos(aimYaw) * inp.turn;
      const vz = -Math.cos(aimYaw) * inp.move + Math.sin(aimYaw) * inp.turn;
      inp.aim = Math.atan2(vx, -vz);
    }
    edges.clear();
    return inp;
  };

  const UP = new THREE.Vector3(0, 1, 0);
  const basis = new THREE.Matrix4();
  /** Chizito parado (eje largo X hacia arriba) con la cara (+Z) hacia `heading`; `pitch` > 0 lo inclina hacia adelante. */
  const standing = (heading: number, roll = 0, pitch = 0): THREE.Quaternion => {
    const f = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
    const y = new THREE.Vector3().crossVectors(f, UP);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(UP, y, f));
    if (roll) q.premultiply(new THREE.Quaternion().setFromAxisAngle(f, roll));
    if (pitch) q.premultiply(new THREE.Quaternion().setFromAxisAngle(y, -pitch));
    return q;
  };

  // ── Marco del luchador (f, u, s) ↔ marco del chizito (el del pivote): para las piernas que pisan. ──
  const rootPoint = (v: readonly number[]): THREE.Vector3 => {
    const b = model!.basis;
    const o = model!.origin;
    return new THREE.Vector3(o[0] + b.f[0] * v[0] + b.u[0] * v[1] + b.s[0] * v[2], o[1] + b.f[1] * v[0] + b.u[1] * v[1] + b.s[1] * v[2], o[2] + b.f[2] * v[0] + b.u[2] * v[1] + b.s[2] * v[2]);
  };
  /** Dirección del mundo → marco del luchador (con la pose del cuerpo `q`). */
  const fighterDir = (w: THREE.Vector3, q: THREE.Quaternion): V3 => {
    const r = w.clone().applyQuaternion(q.clone().invert());
    const b = model!.basis;
    return [r.x * b.f[0] + r.y * b.f[1] + r.z * b.f[2], r.x * b.u[0] + r.y * b.u[1] + r.z * b.u[2], r.x * b.s[0] + r.y * b.s[1] + r.z * b.s[2]];
  };
  const scaleV = new THREE.Vector3(1, 1, 1);
  const toWorld = (v: THREE.Vector3, c: THREE.Vector3, q: THREE.Quaternion, out = new THREE.Vector3()): THREE.Vector3 => out.copy(v).multiply(scaleV).applyQuaternion(q).add(c);
  const groundY = (x: number, z: number): number => (mi && s ? Math.max(groundAt(mi, x, z, s.y + 0.012), 0) : 0);

  /** Las dos piernas de apoyo: las primeras de cada lado (si no, las dos primeras). Las demás cuelgan. */
  const setupFeet = (): void => {
    feet = [];
    if (!model) return;
    const legs = model.limbs.map((l, i) => ({ l, i })).filter(({ l }) => l.role === 'leg');
    const left = legs.find(({ l }) => l.side === 'L');
    const right = legs.find(({ l }) => l.side === 'R');
    const pick = left && right ? [left, right] : legs.slice(0, 2);
    for (const { l, i } of pick) {
      const hip = rootPoint(l.pivot);
      let tip = rootPoint([l.pivot[0] + l.dir[0] * l.reach, l.pivot[1] + l.dir[1] * l.reach, l.pivot[2] + l.dir[2] * l.reach]);
      // Al caminar la pierna va más DERECHA hacia abajo que como se clavó (un palito clavado abierto caminaba como un compás):
      // a mitad de camino entre su dirección y la vertical (el eje largo X del chizito es "arriba"). Una vara fija no gira.
      if (!l.rigid) {
        const d = tip.clone().sub(hip).normalize().add(new THREE.Vector3(-1, 0, 0)).normalize();
        tip = hip.clone().addScaledVector(d, l.reach);
      }
      let rad = 0.0017;
      let mesh: THREE.Mesh | undefined;
      game().construction.nodes.get(l.id)?.object.traverse((o) => void (!mesh && (o as THREE.Mesh).isMesh && (mesh = o as THREE.Mesh)));
      if (mesh) {
        mesh.geometry.computeBoundingBox();
        const b = mesh.geometry.boundingBox!;
        // Tope: la bola del chupetín no es el grosor de la vara (apoya en la punta: el largo ya la cuenta).
        rad = Math.min(b.max.x - b.min.x, b.max.z - b.min.z, 0.0072) / 2;
      }
      feet.push({ limb: i, hip, tip, reach: l.reach, rad, rigid: l.rigid, p: new THREE.Vector3(), goal: new THREE.Vector3(), planted: true, swing: null });
    }
  };
  /** Planta los pies donde caen las puntas con el cuerpo parado en (x, z) (al empezar y al aterrizar). */
  const plantFeet = (c: THREE.Vector3, q: THREE.Quaternion): void => {
    for (const f of feet) {
      toWorld(f.tip, c, q, f.p);
      f.p.y = groundY(f.p.x, f.p.z);
      f.goal.copy(f.p);
      f.planted = true;
      f.swing = null;
    }
  };

  /**
   * Pose del cuerpo y de cada extremidad. Las DOS piernas de apoyo pisan: cada pie queda clavado en la mesa mientras apoya, el
   * cuerpo sube, baja y se inclina para que las dos lleguen (piernas de distinto largo = el cuerpo se ladea), y cuando un pie
   * queda atrás da un paso (en el aire, con arco) mientras el otro aguanta. Agachado (salto, al cubrirse), los pies se abren.
   * En el aire las piernas se recogen y antes de caer se estiran. Los brazos se balancean al revés que las piernas.
   */
  /** Lo más bajo del CUERPO del chizito (sus esquinas, sin las piezas), con la pose q, respecto del centro. */
  const bodyLow = (q: THREE.Quaternion): number => {
    let lo = 0;
    for (const v of bodyCorners) lo = Math.min(lo, v.clone().multiply(scaleV).applyQuaternion(q).y);
    return lo;
  };
  const poseBody = (dt: number, heading: number, pitch: number): { c: THREE.Vector3; q: THREE.Quaternion; qs: Q[] } => {
    const S = s!;
    const sp = Math.hypot(S.vx, S.vz);
    const air = !S.grounded || S.vy > 0;
    const crouch = S.cover >= 0 ? 0.45 : S.squat > 0 ? 1 - S.squat / ADV.squat[S.legs] : S.land > 0 ? S.land / ADV.landFrames : 0;
    // Estirar y aplastar (se conserva el volumen): al despegar se estira, al caer y agachado se aplasta.
    const want = S.vy > 0 ? 1 + 0.14 * Math.min(1, S.vy / ADV.gait[2].jump) : 1 - 0.12 * crouch;
    stretch += (want - stretch) * Math.min(1, dt * 18);
    scaleV.set(stretch, 1 / Math.sqrt(stretch), 1 / Math.sqrt(stretch));
    const vel = new THREE.Vector3(S.vx, 0, S.vz);
    const px = S.x;
    const pz = S.z;
    const c = new THREE.Vector3(px, bodyY, pz);
    let q = standing(heading, roll, pitch);
    const swingDur = S.running ? 0.15 : THREE.MathUtils.clamp(0.13 - (sp - 0.17) * 0.2, 0.1, 0.15);
    if (air) {
      // En el aire: el cuerpo sigue al motor; los pies se sueltan.
      bodyY = S.y + foot;
      for (const f of feet) f.planted = false;
      roll += (0 - roll) * Math.min(1, dt * 6);
    } else {
      if (feet.some((f) => !f.planted && !f.swing)) {
        // Recién aterrizó: los pies quedan donde tocaron.
        c.y = bodyY;
        plantFeet(c, q);
      }
      // Pasos: el pie que más se atrasó respecto de su lugar (adelantado según la velocidad) da un paso, de a uno.
      // Lugar de reposo de cada pie: con el cuerpo DERECHO a la altura de parado (no con el ladeo que resulta de pisar: si no, cada
      // paso ladea el cuerpo, mueve el lugar del otro pie y da pasitos sin parar).
      const qn = standing(heading);
      const cn = new THREE.Vector3(px, S.y + foot, pz);
      const home = feet.map((f) => {
        const h = toWorld(f.tip, cn, qn);
        h.y = 0;
        // Los pies van debajo del CENTRO DE MASA: con algo pesado de un lado, se para corrido hacia ese lado y el cuerpo se ladea
        // solo (sale de pisar ahí con varas rígidas).
        const lim = 0.45 * f.reach;
        const cf = THREE.MathUtils.clamp(com[0], -lim, lim);
        const cs = THREE.MathUtils.clamp(com[1], -lim, lim);
        h.x += Math.sin(heading) * cf + Math.cos(heading) * cs;
        h.z += -Math.cos(heading) * cf + Math.sin(heading) * cs;
        return h;
      });
      const swinging = feet.some((f) => f.swing);
      if (!swinging && S.cover < 0) {
        let best = -1;
        let bestE = 0;
        feet.forEach((f, i) => {
          if (f.rigid) return;
          const e = Math.hypot(f.goal.x - home[i].x - vel.x * swingDur * 0.5, f.goal.z - home[i].z - vel.z * swingDur * 0.5);
          const thr = Math.max(0.12 * f.reach, 0.4 * sp * swingDur + 0.1 * f.reach);
          if (e > thr && e > bestE) {
            bestE = e;
            best = i;
          }
        });
        if (best >= 0) {
          const f = feet[best];
          const to = home[best].clone().addScaledVector(vel, swingDur * (S.running ? 2.2 : 1.6));
          f.swing = { from: f.p.clone(), to, u: 0, dur: swingDur };
          f.goal.copy(to);
          f.planted = false;
          if (sp > 0.02) game().audio.play('paso', S.running ? 0.9 : 0.6);
        }
      }
      feet.forEach((f, i) => {
        if (f.rigid) {
          toWorld(f.tip, c, q, f.p);
          f.p.y = groundY(f.p.x, f.p.z);
          return;
        }
        if (f.swing) {
          const w = f.swing;
          w.u = Math.min(1, w.u + dt / w.dur);
          f.p.lerpVectors(w.from, w.to, THREE.MathUtils.smoothstep(w.u, 0, 1));
          f.p.y = THREE.MathUtils.lerp(w.from.y, groundY(w.to.x, w.to.z), w.u) + Math.sin(Math.PI * w.u) * Math.min(S.running ? 0.016 : 0.012, (S.running ? 0.5 : 0.35) * f.reach);
          if (w.u >= 1) {
            f.p.y = groundY(f.p.x, f.p.z);
            f.swing = null;
            f.planted = true;
          }
        } else if (crouch > 0) {
          // Agachado: los pies se abren hacia afuera (piernas rígidas: para bajar, se separan).
          const out = f.p.clone().sub(toWorld(f.hip, c, q)).setY(0);
          if (out.lengthSq() < 1e-8) out.set(i ? 1 : -1, 0, 0).applyQuaternion(q);
          out.normalize();
          const target = home[i].clone().addScaledVector(out, crouch * 0.38 * f.reach);
          f.p.x += (target.x - f.p.x) * Math.min(1, dt * 14);
          f.p.z += (target.z - f.p.z) * Math.min(1, dt * 14);
          f.goal.copy(f.p); // al enderezarse vuelve a pararse
        }
      });
      // Alto e inclinación del cuerpo para que las piernas apoyadas lleguen justo a sus pies (Newton en 2 incógnitas).
      const planted = feet.filter((f) => f.planted);
      let cy = bodyY;
      let ph = roll;
      const errs = (y: number, r: number): number[] => {
        const qq = standing(heading, r, pitch);
        const cc = new THREE.Vector3(px, y, pz);
        return planted.map((f) => {
          const J = toWorld(f.hip, cc, qq);
          const d = Math.min(Math.hypot(J.x - f.p.x, J.z - f.p.z), f.reach * 0.995);
          return f.p.y + f.rad * (d / f.reach) + Math.sqrt(f.reach * f.reach - d * d) - J.y;
        });
      };
      if (planted.length >= 2) {
        for (let it = 0; it < 3; it++) {
          const e0 = errs(cy, ph);
          const e1 = errs(cy, ph + 0.01);
          const a = e1.map((v, k) => (v - e0[k]) / 0.01);
          const dPh = Math.abs(a[0] - a[1]) > 1e-4 ? (e0[1] - e0[0]) / (a[0] - a[1]) : 0;
          ph = THREE.MathUtils.clamp(ph + dPh, -0.45, 0.45);
          cy += e0[0] + a[0] * dPh;
        }
      } else if (planted.length === 1) {
        // En un pie: el peso se va sobre la que apoya (se ladea apenas hacia ese lado).
        const side = toWorld(planted[0].hip, c, q).sub(c).dot(new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading)));
        ph += (THREE.MathUtils.clamp(-side * 6, -0.12, 0.12) - ph) * Math.min(1, dt * 8);
        cy += errs(cy, ph)[0];
      }
      // No se hunde en la mesa: el CUERPO del chizito (no las piernas) queda siempre arriba (antes, agachado al cubrirse, bajaba
      // hasta el 30 % y medio chizito atravesaba la mesa).
      cy = Math.max(cy, S.y + 0.0015 - bodyLow(standing(heading, ph, pitch)));
      // El cuerpo va EXACTO donde las piernas llegan (una vara rígida no se acorta: si el cuerpo se atrasa, atraviesa la mesa, y si
      // se adelanta el pie queda fuera de alcance, patina y dispara otro paso: daba pasitos sin parar estando quieto).
      bodyY = cy;
      roll = ph;
      c.y = bodyY;
      q = standing(heading, roll, pitch);
      // Si el pie quedó fuera de alcance (el cuerpo no puede bajar más), patina hacia la cadera: nunca más lejos que la pierna.
      for (const f of planted) {
        const J = toWorld(f.hip, c, q);
        const dx = f.p.x - J.x;
        const dz = f.p.z - J.z;
        const d = Math.hypot(dx, dz);
        // La punta del eje va a p.y + r·sen θ (el borde de la vara toca la mesa): la misma cuenta que `errs`.
        const h = Math.max(0, J.y - f.p.y - f.rad * (d / f.reach));
        const maxD = Math.sqrt(Math.max(0, f.reach * f.reach - h * h));
        if (d > maxD + 2e-4 && d > 1e-6) {
          f.p.x = J.x + (dx / d) * maxD;
          f.p.z = J.z + (dz / d) * maxD;
        }
      }
    }
    // Lo que se DIBUJA sigue a la solución exacta, suavizado: al cambiar de apoyo la solución salta unos milímetros de un cuadro
    // al otro ("cuando baja salta"). Sube rápido (si no, la vara rígida se hunde en la mesa) y baja más despacio.
    dispY += (bodyY - dispY) * (1 - Math.exp(-dt * (bodyY > dispY ? 45 : 15)));
    dispRoll += (roll - dispRoll) * (1 - Math.exp(-dt * 14));
    c.y = dispY;
    q = standing(heading, dispRoll + bank, pitch);
    // ── Extremidades ──
    gaitPh += dt * (4 + sp * 50);
    const walk = Math.min(1, sp / 0.12);
    const legIdx = new Map(feet.map((f, k) => [f.limb, k]));
    let armI = 0;
    let legI = 0;
    // Vara suelta: péndulo con resorte. Lo pesado tarda más y se pasa de largo; la inercia del cuerpo la tira para el otro lado.
    const swing = (k: number, a: number, b: number): Q => {
      const l = model!.limbs[k];
      const p = (springs[k] ??= { a, b, va: 0, vb: 0 });
      const w = THREE.MathUtils.clamp(15 * Math.sqrt(0.0007 / l.mass), 6, 18);
      const fwd = accel.x * Math.sin(heading) - accel.z * Math.cos(heading);
      const h = Math.min(dt, 0.05) / 3;
      for (let i = 0; i < 3; i++) {
        p.va += (w * w * (a - p.a) - 0.8 * w * p.va - fwd * 14) * h;
        p.vb += (w * w * (b - p.b) - 0.8 * w * p.vb - accel.y * 9) * h;
        p.a = THREE.MathUtils.clamp(p.a + p.va * h, -1.5, 1.5);
        p.b = THREE.MathUtils.clamp(p.b + p.vb * h, -1.2, 1.5);
      }
      return qMul(toward(l.dir, U3, p.b), toward(l.dir, F3, p.a));
    };
    const qs = model!.limbs.map((l, k): Q => {
      const d = l.dir;
      const fk = legIdx.get(k);
      if (fk !== undefined) {
        const f = feet[fk];
        if (f.rigid) return QI();
        if (air) {
          // Subiendo: recogidas; bajando: se estiran hacia adelante para recibir el piso.
          const side = fk % 2 ? -1 : 1;
          return toward(d, F3, S.vy > 0 ? side * 0.45 + 0.15 : 0.3);
        }
        const J = toWorld(f.hip, c, q);
        const w = f.p.clone().sub(J);
        w.y += f.rad * (Math.hypot(w.x, w.z) / f.reach);
        if (w.lengthSq() < 1e-10) return QI();
        return qFromTo(d, norm(fighterDir(w.normalize(), q)));
      }
      if (l.role === 'leg' && !l.rigid && !air) {
        // Las demás piernas también pisan: la punta va donde la vara, que no se estira, toca la mesa; alterna adelante y atrás.
        const J = toWorld(rootPoint(l.pivot), c, q);
        const h = J.y - S.y;
        const ph = gaitPh + legI++ * Math.PI;
        const out = toWorld(rootPoint([l.pivot[0] + d[0], l.pivot[1] + d[1], l.pivot[2] + d[2]]), c, q).sub(J).setY(0).normalize();
        out.addScaledVector(vel, (Math.sin(ph) * 0.8) / Math.max(sp, 0.12)).normalize();
        const cos = THREE.MathUtils.clamp((h - Math.max(0, Math.cos(ph)) * walk * 0.006) / l.reach, 0, 1);
        return qFromTo(d, norm(fighterDir(out.multiplyScalar(Math.sqrt(1 - cos * cos)).setY(-cos), q)));
      }
      const side = armI++ % 2 ? -1 : 1;
      if (S.climb >= 0) return toward(d, U3, 1.0 + 0.45 * Math.sin(gaitPh + side * 1.6));
      if (l.rigid) return QI();
      if (S.cover >= 0) return swing(k, -0.55, 0); // de espaldas a la cosa: los brazos pegados atrás
      if (air) return swing(k, 0, S.vy > 0 ? 0.9 : 0.6);
      return swing(k, crouch > 0 ? -0.6 * crouch : -side * (S.running ? 0.75 : 0.45) * walk * Math.sin(gaitPh), 0);
    });
    return { c, q, qs };
  };

  /** Dónde va el chizito en la mano del nene: agarrado de la punta con los dedos, colgando (y pataleando). */
  // El puño del nene es más grande que el chizito: lo tiene de la PUNTA, colgando debajo de los dedos (con 0,3 del alto quedaba
  // adentro del puño y no se lo veía).
  // La punta del chizito queda DENTRO del puño (1,2 cm): antes colgaba 3 cm debajo, como de un hilo invisible.
  const hold = (): number => tall * 0.5 - 0.012;
  /** Para que la PALMA (no la muñeca) llegue a `p`: `reach` mueve la muñeca y la palma está unos cm más allá. */
  const palmTo = (p: THREE.Vector3): THREE.Vector3 => p.clone().sub(kid!.palm(new THREE.Vector3()).sub(kid!.wrist(new THREE.Vector3())));
  const heldAt = (): THREE.Vector3 => kid!.palm(new THREE.Vector3()).add(new THREE.Vector3(0, -hold(), 0));

  /** Pataleo de la caída y de cuando lo tienen agarrado (en tiempo real). */
  const flail = (t: number): Q[] => {
    let legI = 0;
    return model!.limbs.map((l, k) => (l.role === 'leg' ? toward(l.dir, F3, 0.35 + 0.8 * Math.sin(t * 7 + (legI++ % 2) * Math.PI)) : toward(l.dir, k % 2 ? U3 : F3, 0.9 * Math.sin(t * 6 + k * 1.7))));
  };

  const onEvents = (): void => {
    if (!s) return;
    const a = game().audio;
    for (const e of s.events) {
      // SIEMPRE avisa antes de mirar (antes era al azar y sólo las dos primeras veces): sonido, cartel, "!" sobre su cabeza y el
      // ojo de arriba que late. Tarda 1,3 s en empezar a mirar: alcanza para llegar a esconderse.
      if (e.type === 'kidUp') {
        a.play('nene-hmm', 0.7);
        say(told.up++ < 2 ? '¡VA A MIRAR!<small>escondete: apretá E cerca de algo alto</small>' : '¡VA A MIRAR!', 1.3);
      }
      if (e.type === 'kidSus') a.play('nene-hmm', 0.8);
      if (e.type === 'cover' && told.cover++ < 2) say('ESCONDIDO<small>← → espiá por el otro lado</small>', 1.6);
      if (e.type === 'pushed') a.play('drop', 0.2);
      if (e.type === 'toppled') a.play('crack', 0.8);
      if (e.type === 'look') say('¡PLAF!<small>el nene mira para allá: ¡aprovechá!</small>', 1.4);
      if (e.type === 'jump' || e.type === 'hop') a.play('salto', e.type === 'hop' ? 0.3 : 0.8);
      if (e.type === 'land') a.play('drop', 0.25);
      if (e.type === 'climb') a.play('crunch', 0.4);
      if (e.type === 'fall') startFall();
      if (e.type === 'saw') {
        a.play('nene-asco', 1);
        big.classList.remove('on');
        subtitle('—¡IUUU, UN CHIZITO! ¡QUÉ ASCO!', 1.6);
      }
      if (e.type === 'grabbed') a.play('agarrate', 1);
      if (e.type === 'thrown') {
        a.play('nene-tira', 1);
        thrown = true;
        // Lo revolea hacia el piso, a su derecha (−z) y un poco para afuera (hacia donde iba la mano al soltarlo).
        startFall(heldAt(), kid!.root.localToWorld(new THREE.Vector3(-0.42, 0.62, 0.05)).sub(kid!.root.localToWorld(new THREE.Vector3(-0.3, 1.3, -0.1))).normalize().multiplyScalar(1.4));
      }
      if (e.type === 'step' && e.id === 'torta') {
        a.play('logro', 0.9);
        arrive = { t: 0 };
        big.classList.remove('on');
        bigT = 0;
        if (level === 1 || armsN < 2) tell('torta', () => (arrive = null));
        else tell('torta2', () => openClimb());
      }
      if (e.type === 'won' && level === 1) {
        // Volvió a la zona de armado: a ponerle brazos (la misión 2).
        a.play('logro', 0.7);
        tell('armado', () => {
          level = 2;
          controller.close();
        });
      }
    }
  };
  /** Cartel final. Ganando, lo primero es VOLVER A ARMAR (la próxima misión pide otras piezas). */
  const end = (title: string, subTxt: string, won = false): void => {
    big.classList.remove('on');
    $('.end h2').textContent = title;
    $('.end p').textContent = subTxt;
    const again = $('.end [data-a=again]');
    const exit = $('.end [data-a=exit]');
    again.textContent = flight ? 'VOLAR DE NUEVO' : won ? 'CORRER DE NUEVO' : 'EMPEZAR DE NUEVO';
    again.classList.toggle('alt', won);
    exit.classList.toggle('alt', !won);
    if (won) exit.after(again);
    else again.after(exit);
    $('.end').classList.add('on');
  };
  ui.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a;
    if (a === 'again') start();
    if (a === 'exit') {
      if (flight) level = 1; // terminó la historia
      controller.close();
    }
  });

  /** Se cae (o lo tiran) de la mesa: desde ahí sigue en cámara lenta (lo maneja `update`). */
  const startFall = (from?: THREE.Vector3, vel?: THREE.Vector3): void => {
    if (!s) return;
    const g = game();
    g.audio.play('caida', 1);
    // Desde donde corría (el pivote en este momento puede estar todavía en el lugar del constructor: el juego lo devuelve ahí
    // cada cuadro hasta que la aventura lo posa), o desde la mano del nene.
    const p = from ? from.clone() : new THREE.Vector3(s.x, s.y + foot, s.z);
    const v = vel ? vel.clone() : new THREE.Vector3(s.vx, Math.min(0, s.vy), s.vz);
    // Cuánto tarda de verdad hasta el piso; la cámara súper lenta lo estira a ~6,5 s (o a lo que dure el audio 'caida').
    const h = Math.max(0.1, p.y - (ROOM.floorY + 0.012));
    const real = (-v.y + Math.sqrt(v.y * v.y + 2 * 9.8 * h)) / 9.8;
    const dur = THREE.MathUtils.clamp(g.audio.duration('caida') ?? 6.5, 3, 14);
    // Por qué borde se fue: tiene que salir por delante del faldón del mantel (sobra 1,2 cm), si no cae escondido detrás.
    const t = ROOM.table;
    const px = p.x - ROOM.cx;
    const out = new THREE.Vector3(px > t.halfW ? 1 : px < -t.halfW ? -1 : 0, 0, Math.abs(px) > t.halfW ? 0 : 1);
    const past = out.x ? (px - out.x * t.halfW) * out.x : p.z - t.zFront;
    // La cabeza queda hacia atrás de por donde va (se cae de espaldas).
    const hd = from ? Math.atan2(v.x, -v.z) : s.heading;
    fall = { t: 0, real: 0, after: 0, scale: real / dur, p, v, y0: p.y, q0: from ? g.pivot.quaternion.clone() : standing(s.heading), head: new THREE.Vector3(-Math.sin(hd), 0, Math.cos(hd)), out, clear: Math.max(0, 0.045 - past), broke: false, wide: !!from, parts: [], hidden: [] };
    // Revoleado por el nene: plano más alto y abierto, para que se vea su figura al lado.
    if (from) g.stage.camera.setFocalLength(16);
    big.classList.remove('on');
  };
  /** Boca arriba, con el FRENTE mirando al cielo (siempre el mismo, se dibuje lo que se dibuje atrás) y la cabeza hacia la mesa (se cae de espaldas). */
  const supine = (head: THREE.Vector3): THREE.Quaternion => {
    const n = new THREE.Vector3(...BUILDER_FACE);
    const L = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), n, new THREE.Vector3(1, 0, 0).cross(n));
    const W = new THREE.Matrix4().makeBasis(head, UP, head.clone().cross(UP));
    return new THREE.Quaternion().setFromRotationMatrix(W.multiply(L.transpose()));
  };
  /**
   * Contra el piso SE ROMPE: cada pieza (no el chizito, que queda entero con su cara) se parte según su forma. Un palo (palito,
   * escarbadientes, palito de la selva) se QUIEBRA en 2 o 3 tramos del mismo palo; algo redondo (la bola del chupetín, la
   * aceituna) estalla en cascos. El palito del chupetín no se parte: se separa entero. Los pedazos son la MISMA malla cortada.
   */
  const shatter = (): void => {
    if (!fall) return;
    const g = game();
    g.audio.play('ko', 1);
    g.audio.play('crack', 1);
    g.stage.renderer.localClippingEnabled = false;
    const scene = g.stage.scene;
    const root = g.construction.root;
    const center = g.pivot.getWorldPosition(new THREE.Vector3());
    for (const node of g.construction.nodes.values()) {
      if (node === root || node.data.type === 'ketchup' || !node.object.visible) continue;
      for (const mesh of ownMeshes(node)) {
        mesh.updateWorldMatrix(true, false);
        // El palito del chupetín es de papel duro: NO se parte (se separa entero); sólo estalla la bola de caramelo.
        for (const geo of mesh.name === 'palito-chupetin' ? [mesh.geometry.clone()] : breakGeometry(mesh.geometry)) {
          const frag = new THREE.Mesh(geo, mesh.material);
          mesh.matrixWorld.decompose(frag.position, frag.quaternion, frag.scale);
          geo.computeBoundingBox();
          const fc = geo.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
          const out = fc.clone().sub(center).setY(0).normalize();
          fall.parts.push({ o: frag, v: out.multiplyScalar(0.12 + Math.random() * 0.2).add(new THREE.Vector3(0, 0.25 + Math.random() * 0.3, 0)), w: new THREE.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6) });
          scene.add(frag);
        }
      }
      fall.hidden.push(node.object);
    }
    for (const o of fall.hidden) o.visible = false;
    fall.broke = true;
    say('¡CRAC!', 1.2);
  };
  /** Vuelve a dejar las piezas enteras (empezar de nuevo o salir). */
  const unshatter = (): void => {
    if (!fall) return;
    for (const p of fall.parts) {
      p.o.removeFromParent();
      (p.o as THREE.Mesh).geometry.dispose();
    }
    for (const o of fall.hidden) o.visible = true;
    game().stage.renderer.localClippingEnabled = true;
    game().stage.camera.up.set(0, 1, 0);
    fall = null;
  };

  /** La misión según la etapa: 1 = ir a la torta y volver a la zona de armado; 2 = ir a la torta con brazos. */
  const buildMission = (plats: Plat[], puddles: { x: number; z: number; r: number }[], kidSpot: KidSpot): Mission => {
    const t = ROOM.table;
    const torta = { kind: 'goto' as const, id: 'torta', x: CAKE.x, z: CAKE.z, r: CAKE.r + 0.04 };
    const armado = { kind: 'goto' as const, id: 'armado', x: ARMADO.x, z: ARMADO.z, r: ARMADO.r };
    return {
      id: level === 1 ? 'a-la-torta-y-volver' : 'a-la-torta-con-brazos',
      start: { x: ARMADO.x, z: ARMADO.z, heading: Math.atan2(CAKE.x - ARMADO.x, ARMADO.z - CAKE.z) }, // de cara a la torta
      bounds: { x0: ROOM.cx - t.halfW, x1: ROOM.cx + t.halfW, z0: t.zBack, z1: t.zFront },
      plats,
      puddles,
      lanes: [], // sin confites rodando (Franco: "sacá los confites girantes")
      steps: level === 1 ? [torta, armado] : [torta],
      kid: kidSpot,
      seed: 7,
    };
  };

  /** Deja todo como estaba: piezas juntas y lo empujado en su lugar. */
  /** LA ESCALADA (y la cima y el esquí): mientras dura, la aventura no avanza (`climbMode.ts`). */
  let climbM: ClimbMode | null = null;
  const modeCtx = (): ClimbCtx => ({ game, ui, view: view!, model: model!, foot, tall, standing, say, subtitle, drama, cine: (on) => void ui.classList.toggle('cine', on), rootPoint, fighterDir, blocks: mi!.plats.filter((p) => !p.gone), arrived, keys, edges, face: () => face, breakGeo: (geo) => breakGeometry(geo) });
  const openClimb = (): void => {
    arrive = null;
    ui.classList.remove('cine');
    climbM = startClimb(modeCtx());
  };
  /** La vianda sana le cortó el paso: LA PELEA (los tres rivales). Ganando, sigue la historia; si no, a rearmarse (misión 3). */
  const arrived = (): void => {
    controller.close();
    level = 3;
    startWar();
  };
  const startWar = (): void => {
    const fight = window.__fight;
    if (!fight) return;
    fight.onClose = (won) => {
      if (won) level = 4;
    };
    void fight.open();
  };
  /** EL VUELO (misión 4): del borde de la mesa a la caja del kiosco. Fin de la historia: la próxima vez arranca de nuevo. */
  let flight: FlyMode | null = null;
  const openFly = (): void => {
    flight = startFly({ ...modeCtx(), paper, side: com[1], arrived: () => end('¡DE VUELTA AL KIOSCO!', 'Todos los chizitos, sanos, salvos y tostaditos. Mañana los compra alguien que los quiera.', true) });
    climbM = flight;
  };
  const restoreScene = (): void => {
    climbM?.dispose();
    climbM = flight = null;
    unshatter();
    for (const o of objs) {
      o.o.position.copy(o.pos);
      o.o.rotation.copy(o.rot);
      o.vy = 0;
    }
  };
  const start = (): void => {
    if (!mi || !model) return;
    restoreScene();
    for (const p of mi.plats) {
      if (!p.home) continue;
      p.x = p.home.x;
      p.z = p.home.z;
      p.gone = false;
    }
    s = createAdventure(mi, model.limbs.filter((l) => l.role === 'leg' && !l.rigid).length, gaitOf(model));
    acc = 0;
    told = { up: 0, cover: 0 };
    arrive = null;
    grabFrom = null;
    prevKid = '';
    dispY = foot;
    dispRoll = 0;
    thrown = false;
    face?.set(0);
    camYaw = s.heading;
    camInit = false;
    zoom = zoomTo = 1;
    mouseHold = 0;
    springs = [];
    lastV.set(0, 0, 0);
    lastHead = s.heading;
    accel.set(0, 0, 0);
    tiltF = bank = 0;
    stretch = 1;
    roll = 0;
    bodyY = foot;
    scaleV.set(1, 1, 1);
    plantFeet(new THREE.Vector3(s.x, foot, s.z), standing(s.heading));
    game().stage.camera.up.set(0, 1, 0);
    game().stage.camera.setFocalLength(20);
    $('.end').classList.remove('on');
    sub.classList.remove('on');
    const go = (): void => say('¡A CORRER!<small>la torta está al fondo, a la derecha · ojo con el nene</small>', 2.2);
    if (level === 4) openFly();
    else if ((level === 1 || query.has('pelicula')) && !filmSeen) {
      filmSeen = true;
      $('.goal span').textContent = STORY.intro.goal!;
      film = { t: 0, shot: -1, then: go };
    } else if (level === 1) tell('intro', go);
    else {
      $('.goal span').textContent = 'Volvé a la TORTA (ahora tenés brazos)';
      say('¡A LA TORTA!<small>ojo con el nene</small>', 2);
    }
  };


  const update = (dt: number): void => {
    if (!s || !mi || !view || !kid) return;
    const g = game();
    if (climbM && !story) {
      // Trepando: el nene sigue comiendo (no mira para arriba).
      eatT += dt;
      // Volando lo sigue con la mirada: ¿un chizito en un avión?
      if (flight) kid.update(dt, { look: flight.at(), mood: 'sus', reach: null, curl: 0, eat: -1, lean: 0.3, reachRate: 9 });
      else kid.update(dt, { look: new THREE.Vector3(KID_PLATE.x, 0, KID_PLATE.z), mood: 'eat', reach: null, curl: 0, eat: (eatT % 2.6) / 2.6, lean: 0.6, reachRate: 9 });
      climbM.update(dt);
      if (!open) return; // la emboscada terminó: ya se cerró y está entrando la pelea
      goalRing!.visible = false;
      myBlob!.visible = false;
      actEl.classList.remove('on');
      bubble.classList.remove('on');
      if (bigT > 0 && (bigT -= dt) <= 0) big.classList.remove('on');
      if (subT > 0 && (subT -= dt) <= 0) sub.classList.remove('on');
      if (dramaT > 0 && (dramaT -= dt) <= 0) dramaEl.classList.remove('on');
      return;
    }
    if (!story && !arrive && !fall && !film) {
      acc += dt;
      let n = 0;
      while (acc >= ADV.dt && n < 6 && !story && !fall) {
        acc -= ADV.dt;
        n++;
        stepAdventure(s, mi, readInput());
        onEvents();
      }
      if (n === 6) acc = 0;
    } else acc = 0;
    const k = s.kid;
    const sp = Math.hypot(s.vx, s.vz);
    let heading = s.heading;
    // Inercia: se echa hacia adelante al arrancar y hacia atrás al frenar, y en la curva se recuesta para adentro (v·ω/g).
    const vNow = new THREE.Vector3(s.vx, s.vy, s.vz);
    accel.lerp(vNow.clone().sub(lastV).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 12), 1 - Math.exp(-dt * 18));
    lastV.copy(vNow);
    const turning = Math.atan2(Math.sin(heading - lastHead), Math.cos(heading - lastHead)) / Math.max(dt, 1e-3);
    lastHead = heading;
    const push = accel.x * Math.sin(heading) - accel.z * Math.cos(heading);
    const wantTilt = 0.24 * Math.min(1, sp / ADV.gait[2].run) + THREE.MathUtils.clamp(push * 0.07, -0.22, 0.2) + (s.cover >= 0 ? -0.08 : 0);
    tiltF += (wantTilt - tiltF) * (1 - Math.exp(-dt * 11));
    bank += (THREE.MathUtils.clamp((sp * turning) / 9.8, -0.14, 0.14) - bank) * (1 - Math.exp(-dt * 9));
    let pitch = tiltF;
    if (s.climb >= 0) {
      const p = mi.plats[s.climb];
      heading = Math.atan2(p.x - s.x, -(p.z - s.z));
      pitch = -0.12;
    }
    // ── El nene: mira según lo que hace; come con la mano derecha; te agarra y te revolea. ──
    const K = mi.kid!;
    eatT += dt;
    const lookAt = new THREE.Vector3();
    const dirLook = (yaw: number, d: number): THREE.Vector3 => new THREE.Vector3(K.x + Math.cos(yaw) * d, 0, K.z + Math.sin(yaw) * d);
    let mood: KidMood = 'look';
    let lean = 0.15;
    let eat = -1;
    let reach: THREE.Vector3 | null = null;
    let curl = 0;
    switch (k.phase) {
      case 'eat':
        lookAt.set(KID_PLATE.x, 0, KID_PLATE.z);
        mood = 'eat';
        lean = 0.6;
        eat = (eatT % 2.6) / 2.6;
        break;
      case 'up':
        lookAt.copy(dirLook(k.yaw, 1.2)).setY(0.1);
        break;
      case 'scan':
        lookAt.copy(dirLook(k.yaw, 1.8));
        lean = 0.25;
        break;
      case 'sus':
        lookAt.copy(dirLook(k.yaw, Math.hypot(k.last.x - K.x, k.last.z - K.z)));
        mood = 'sus';
        lean = 0.45;
        break;
      case 'look':
        lookAt.copy(dirLook(k.yaw, Math.hypot(k.noise.x - K.x, k.noise.z - K.z)));
        break;
      case 'saw':
        lookAt.set(s.x, s.y, s.z);
        mood = 'disgust';
        lean = 0;
        // Del motor, no del pivote: a esta altura del cuadro el constructor ya lo devolvió al centro de la mesa (por eso el brazo
        // se iba siempre al medio de la mesa).
        grabFrom = new THREE.Vector3(s.x, dispY, s.z);
        break;
      case 'grab': {
        // EL AGARRE: el brazo se ESTIRA como de goma por arriba de la mesa hasta el chizito (sale rápido y frena), la mano
        // abierta queda arriba de él, baja, se cierra en la punta y lo levanta colgando.
        const u = k.t / ADV.kid.grab;
        const at = grabFrom ?? g.pivot.position.clone();
        const top = at.clone().add(new THREE.Vector3(0, hold(), 0));
        const hover = top.clone().add(new THREE.Vector3(0, 0.04, 0));
        const rest = kid.root.localToWorld(new THREE.Vector3(-0.2, 0.95, 0.3));
        if (u < 0.4) reach = rest.lerp(palmTo(hover), 1 - (1 - u / 0.4) ** 3);
        else if (u < 0.62) reach = palmTo(hover.lerp(top, THREE.MathUtils.smoothstep(u, 0.46, 0.62)));
        else reach = palmTo(top.add(new THREE.Vector3(0, 0.1 * THREE.MathUtils.smoothstep(u, 0.74, 1), 0)));
        curl = THREE.MathUtils.smoothstep(u, 0.6, 0.72) * 0.95;
        lookAt.copy(at);
        mood = 'disgust';
        lean = 0.6;
        break;
      }
      case 'toss': {
        // Lo trae y lo sostiene LEJOS de la cara (le da asco), lo sacude, toma envión por arriba del hombro y lo revolea al piso,
        // a su derecha. Después se limpia la mano en la remera.
        mood = 'disgust';
        // Ya lo soltó (el motor queda quieto mientras cae): sigue con el tiempo de la caída.
        const u = fall && thrown ? 1 + (fall.real * 60) / ADV.kid.toss : k.t / ADV.kid.toss;
        const kv = kid;
        const L = (x: number, y: number, z: number): THREE.Vector3 => kv.root.localToWorld(new THREE.Vector3(x, y, z));
        const away = L(-0.42, 1.0, 0.36).add(new THREE.Vector3(0, Math.sin(performance.now() * 0.031) * 0.006 * (u > 0.3 && u < 0.62 ? 1 : 0), 0));
        const wind = L(-0.3, 1.3, -0.1);
        const down = L(-0.42, 0.62, 0.05);
        const wipe = L(-0.04 + Math.sin(performance.now() * 0.013) * 0.07, 0.72, 0.27);
        const from = (grabFrom ?? g.pivot.position).clone().add(new THREE.Vector3(0, hold() + 0.1, 0));
        if (u < 0.3) reach = from.lerp(away, THREE.MathUtils.smoothstep(u, 0, 0.3));
        else if (u < 0.62) reach = away;
        else if (u < 0.86) reach = away.lerp(wind, THREE.MathUtils.smoothstep(u, 0.62, 0.86));
        else if (u <= 1) reach = wind.lerp(down, ((u - 0.86) / 0.14) ** 2);
        else reach = down.lerp(wipe, THREE.MathUtils.smoothstep(u, 1, 1.25));
        curl = u <= 1 ? 0.95 : 0.25;
        lean = u < 0.3 ? 0.4 : 0;
        // Mira al chizito mientras lo tiene; después, cómo cae.
        lookAt.copy(u <= 1 ? reach : fall ? fall.p : reach);
        break;
      }
    }
    kid.update(dt, { look: lookAt, mood, reach, curl, eat, lean, reachRate: k.phase === 'grab' || k.phase === 'toss' ? 60 : 9 });
    if (k.phase !== 'eat') eatT = 0;

    // ── Caída de la mesa: CÁMARA SÚPER LENTA (~6,5 s hasta el piso), boca arriba y pataleando; contra el piso se rompe. ──
    if (fall) {
      fall.real += dt;
      face?.set(Math.min(1, fall.real / 0.45));
      const kk = dt * (fall.broke ? 0.4 : fall.scale);
      fall.t += kk;
      if (!fall.broke) {
        // El envión lo saca del borde a velocidad real (no en cámara lenta): se ve salir y recién ahí cae.
        if (fall.clear > 0) {
          const d = Math.min(fall.clear, dt * 0.15);
          fall.p.addScaledVector(fall.out, d);
          fall.clear -= d;
        }
        fall.v.y -= 9.8 * kk;
        fall.p.addScaledVector(fall.v, kk);
        if (fall.p.y <= ROOM.floorY + 0.012) {
          fall.p.y = ROOM.floorY + 0.012;
          fall.hit = true;
        }
        // Se da vuelta hasta quedar boca arriba mirando a la cámara (en ~1,2 s reales), bamboleándose apenas.
        const turn = THREE.MathUtils.smoothstep(fall.real, 0, 1.2);
        g.pivot.quaternion.copy(fall.q0).slerp(supine(fall.head), turn);
        g.pivot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(fall.real * 1.3) * 0.12 * turn));
      } else {
        fall.after += dt;
        for (const p of fall.parts) {
          p.v.y -= 9.8 * kk;
          p.o.position.addScaledVector(p.v, kk);
          if (p.o.position.y < ROOM.floorY + 0.004) {
            p.o.position.y = ROOM.floorY + 0.004;
            p.v.set(p.v.x * 0.5, Math.abs(p.v.y) * 0.3, p.v.z * 0.5);
            p.w.multiplyScalar(0.6);
          }
          p.o.rotateX(p.w.x * kk);
          p.o.rotateY(p.w.y * kk);
          p.o.rotateZ(p.w.z * kk);
        }
        if (fall.after > 1.8 && !$('.end').classList.contains('on')) {
          if (thrown) end('¡TE TIRÓ AL PISO!', 'El nene te vio y le diste asco. Cuando levanta la cabeza, escondete: E de espaldas a algo alto, del lado contrario a él.');
          else end('¡TE PARTISTE!', 'Te caíste de la mesa y te hiciste pedazos. Fuera de la mesa no hay piso: hay que empezar de nuevo.');
        }
      }
      // El cuerpo (sin las piezas, si ya se partió) queda donde cayó: si no se lo posa, el juego lo devuelve al constructor.
      scaleV.set(1, 1, 1);
      g.pivot.scale.set(1, 1, 1);
      g.pivot.position.copy(fall.p);
      g.pivot.updateMatrixWorld(true);
      if (!fall.broke) view.limbs!(flail(fall.real));
      // Se parte DESPUÉS de posar el cuerpo: las piezas se sueltan desde donde están de verdad.
      if (fall.hit && !fall.broke) shatter();
    } else if (s.phase === 'caught' && (k.phase === 'toss' || (k.phase === 'grab' && k.t > ADV.kid.grab * 0.68))) {
      // Agarrado de la punta, colgando de los dedos del nene y pataleando (se balancea con la mano).
      const now = performance.now() / 1000;
      g.pivot.position.copy(heldAt());
      g.pivot.quaternion.copy(standing(heading + Math.sin(now * 3) * 0.5, Math.sin(now * 7) * 0.22, Math.sin(now * 5) * 0.15));
      g.pivot.scale.set(1, 1, 1);
      g.pivot.updateMatrixWorld(true);
      view.limbs!(flail(now));
    } else {
      const { c, q, qs } = poseBody(dt, heading, pitch);
      g.pivot.quaternion.copy(q);
      g.pivot.position.copy(c);
      g.pivot.scale.copy(scaleV);
      g.pivot.updateMatrixWorld(true);
      view.limbs!(qs);
    }
    // Lo empujado se mueve con su cilindro; lo que salió de la mesa se cae al piso y queda volcado.
    for (const p of mi.plats) {
      if (p.obj === undefined || !p.home) continue;
      const o = objs[p.obj];
      o.o.position.x = o.pos.x + (p.x - p.home.x);
      o.o.position.z = o.pos.z + (p.z - p.home.z);
      if (p.gone && o.o.position.y > ROOM.floorY) {
        o.vy = (o.vy ?? 0) - 9.8 * dt;
        o.o.position.y = Math.max(ROOM.floorY, o.o.position.y + o.vy * dt);
        o.o.rotation.x = Math.min(Math.PI / 2, o.o.rotation.x + dt * 5);
      }
    }
    myBlob!.position.set(s.x, Math.max(0, s.y - 0.001) + 0.0012, s.z);
    myBlob!.visible = s.climb < 0 && !fall && s.phase === 'play';
    // ── Meta del paso actual. ──
    const stp = mi.steps[s.step];
    goalRing!.visible = !!stp && stp.kind === 'goto';
    if (stp) {
      goalRing!.position.set(stp.x, 0.002, stp.z);
      goalRing!.scale.setScalar(stp.r * (1.08 + 0.05 * Math.sin(performance.now() / 200)));
      $('.clock small').textContent = `${Math.hypot(stp.x - s.x, stp.z - s.z).toFixed(1).replace('.', ',')} m`;
    }
    // ── Cámara ──
    const front = !!story && !story.back && !arrive;
    // CÁMARA: una sola, alta y detrás, que mira siempre hacia la META (la meta queda arriba en la pantalla). Gira despacio y sólo
    // caminando; si detrás tiene algo alto (la torta), espera a que se aleje. Mientras se mantienen las mismas flechas él sigue
    // derecho aunque la cámara gire (`aimYaw`). El mouse la gira a mano; la rueda y la C la alejan hasta ver casi toda la mesa.
    zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 5));
    const back = 0.36 * zoom;
    const turnTo = (yaw: number, rate: number): void => {
      const d = Math.atan2(Math.sin(yaw - camYaw), Math.cos(yaw - camYaw));
      camYaw += THREE.MathUtils.clamp(d * 2, -rate, rate) * dt;
    };
    if (mouseYaw) mouseHold = 3;
    mouseHold -= dt;
    if (s.climb >= 0) turnTo(heading, 3);
    else if (stp && s.phase === 'play' && s.cover < 0 && !s.goCover && sp > 0.03 && mouseHold <= 0 && Math.hypot(stp.x - s.x, stp.z - s.z) > 0.4) {
      const yaw = Math.atan2(stp.x - s.x, s.z - stp.z);
      const bx = s.x - Math.sin(yaw) * back;
      const bz = s.z + Math.cos(yaw) * back;
      if (!mi.plats.some((p) => p.top > 0.2 * zoom && Math.hypot(p.x - bx, p.z - bz) < p.r + 0.05)) turnTo(yaw, 1);
    }
    camYaw += mouseYaw;
    aimYaw += mouseYaw;
    mouseYaw = 0;
    const f = new THREE.Vector3(Math.sin(camYaw), 0, -Math.cos(camYaw));
    const climbing = s.climb >= 0;
    const cam = g.stage.camera;
    const kidHead = kid.head(new THREE.Vector3());
    let tp: THREE.Vector3;
    let tl: THREE.Vector3;
    let rate = 6;
    let lens = 26;
    let cine = false;
    if (film) {
      // ── LA PRESENTACIÓN ──
      film.t += dt;
      const t = film.t;
      let shot = 0;
      while (shot + 1 < FILM.length && t >= FILM[shot + 1][0]) shot++;
      if (shot !== film.shot) {
        film.shot = shot;
        camInit = false; // corte seco
        subtitle(FILM[shot][1], (FILM[shot + 1]?.[0] ?? FILM_END) - FILM[shot][0] - 0.3);
      }
      const u = (t - FILM[shot][0]) / ((FILM[shot + 1]?.[0] ?? FILM_END) - FILM[shot][0]);
      const me = new THREE.Vector3(s.x, s.y, s.z);
      const tiers = g.stage.scene.getObjectByName('torta')?.userData.tiers as Plat[] | undefined;
      const cake = tiers ? new THREE.Vector3(tiers[0].x, 0, tiers[0].z) : me.clone();
      const cakeTop = tiers ? tiers[tiers.length - 1].top : 1;
      const bowl = g.stage.scene.getObjectByName('hinchada')?.getWorldPosition(new THREE.Vector3()) ?? me.clone();
      const mid = me.clone().lerp(cake, 0.5);
      const toKid = kidHead.clone().setY(0).sub(mid.clone().setY(0)).normalize();
      const side = new THREE.Vector3(-toKid.z, 0, toKid.x);
      rate = 2.5;
      if (shot === 0) {
        // La fiesta entera, de arriba, con un empuje lento.
        tp = mid.clone().addScaledVector(side, -1.1 + 0.25 * u).add(new THREE.Vector3(0, 0.75 - 0.15 * u, 0));
        tl = mid.clone().add(new THREE.Vector3(0, 0.1, 0));
        lens = 22;
      } else if (shot === 1) {
        // El nene comiendo, cerca, con un paneo lateral.
        const fromMe = me.clone().setY(kidHead.y).sub(kidHead).normalize();
        const lat = new THREE.Vector3(-fromMe.z, 0, fromMe.x);
        // Por arriba de los vasos (tapaban el plato de brócoli).
        tp = kidHead.clone().addScaledVector(fromMe, 1.2).addScaledVector(lat, 0.5 + 0.25 * u).add(new THREE.Vector3(0, 0.0, 0));
        tl = kidHead.clone().add(new THREE.Vector3(0, -0.22, 0));
        lens = 32;
      } else if (shot === 2) {
        // El bowl de chizitos que nadie quiere: casi a la altura de la mesa, acercándose despacio.
        const dir = me.clone().sub(bowl).setY(0).normalize();
        // Alta y de 3/4: casi a ras de la mesa lo tapaba el bowl de papitas de adelante.
        tp = bowl.clone().addScaledVector(dir, 0.3 - 0.07 * u).add(new THREE.Vector3(0, 0.17 - 0.03 * u, 0));
        tl = bowl.clone().add(new THREE.Vector3(0, 0.03, 0));
        lens = 34;
      } else if (shot === 3) {
        // LA TORTA: desde abajo, la mirada sube de la base a la vela.
        const dir = me.clone().sub(cake).setY(0).normalize();
        tp = cake.clone().addScaledVector(dir, 0.9).add(new THREE.Vector3(0, 0.04 + 0.1 * u, 0));
        tl = cake.clone().add(new THREE.Vector3(0, THREE.MathUtils.lerp(0.15, cakeTop + 0.05, THREE.MathUtils.smoothstep(u, 0.05, 0.85)), 0));
        lens = 24;
      } else {
        // TU CHIZITO: contrapicado de héroe, la cámara se acerca y él mira hacia la torta.
        const dir = cake.clone().sub(me).setY(0).normalize();
        const lat = new THREE.Vector3(-dir.z, 0, dir.x);
        tp = me.clone().addScaledVector(dir, 0.16 - 0.06 * u).addScaledVector(lat, 0.05).add(new THREE.Vector3(0, 0.006, 0));
        tl = me.clone().add(new THREE.Vector3(0, tall * 0.7, 0));
        lens = 26;
      }
      if (t >= FILM_END) endFilm();
      cine = true;
    } else if (fall) {
      // PLANO CENITAL que CAE CON ÉL: arriba, mirando derecho hacia abajo, con su cabeza arriba del cuadro. La cámara cae apenas
      // más lenta (se va viendo el piso que se acerca) y frena antes: él sigue y se parte.
      const prog = THREE.MathUtils.clamp((fall.y0 - fall.p.y) / (fall.y0 - ROOM.floorY), 0, 1);
      tl = fall.p.clone();
      // Revoleado: arranca alto y abierto (se ve al nene) y termina como la otra (cerca, para ver cómo se parte).
      tp = fall.broke ? camPos.clone() : new THREE.Vector3(fall.p.x, Math.max(fall.p.y + (fall.wide ? 0.22 - 0.11 * prog : 0.11) + 0.1 * prog, ROOM.floorY + 0.3), fall.p.z);
      if (fall.wide) cam.setFocalLength(THREE.MathUtils.lerp(16, 24, prog));
      rate = 10;
      lens = cam.getFocalLength();
      cine = true;
    } else if (k.phase === 'saw') {
      // TE VIO: desde donde estás, la cara del nene con asco llena el cuadro (lente largo).
      // A 80 cm y casi a su altura: por encima de los vasos, que si no le tapan la boca.
      tp = new THREE.Vector3(s.x - kidHead.x, 0, s.z - kidHead.z).setLength(0.8).add(kidHead).add(new THREE.Vector3(0, -0.1, 0));
      tl = kidHead.clone().add(new THREE.Vector3(0, -0.03, 0));
      rate = 30;
      lens = 34;
      cine = true;
    } else if (k.phase === 'grab') {
      // Plano de 3/4 desde atrás y al costado del chizito (del lado del centro de la mesa), mirando hacia el nene: el chizito
      // adelante y el brazo de goma que cruza la mesa en arco hasta él, de perfil; la mano baja, lo agarra de la punta y lo levanta.
      const at = grabFrom ?? g.pivot.position;
      const toKid = new THREE.Vector3(KID_AT.x - at.x, 0, KID_AT.z - at.z).normalize();
      const side = new THREE.Vector3(-toKid.z, 0, toKid.x);
      const mid = new THREE.Vector3((mi.bounds.x0 + mi.bounds.x1) / 2 - at.x, 0, (mi.bounds.z0 + mi.bounds.z1) / 2 - at.z);
      if (side.dot(mid) < 0) side.negate();
      tp = at.clone().addScaledVector(toKid, -0.27).addScaledVector(side, 0.25).add(new THREE.Vector3(0, 0.15, 0));
      tl = at.clone().addScaledVector(toKid, 0.14).add(new THREE.Vector3(0, 0.03, 0)).lerp(g.pivot.position, THREE.MathUtils.smoothstep(k.t / ADV.kid.grab, 0.7, 1));
      if (k.t < 2) camInit = false;
      rate = 9;
      lens = 22;
      cine = true;
    } else if (k.phase === 'toss') {
      // Plano medio del nene desde la mesa: lo trae, lo tiene lejos de la cara con asco, toma envión y lo revolea.
      tp = kid.root.localToWorld(new THREE.Vector3(0.32, 1.2, 1.0));
      tl = kid.root.localToWorld(new THREE.Vector3(-0.2, 1.02, 0.18));
      if (k.t < 2) camInit = false;
      rate = 8;
      lens = 22;
      cine = true;
    } else if (arrive) {
      // Llegó: la cámara se aleja hacia atrás y sube la mirada por la torta (lente más abierto: se ve lo altísima que es).
      arrive.t += dt;
      const k2 = THREE.MathUtils.smoothstep(arrive.t, 0, 3.5);
      const away = new THREE.Vector3(s.x - CAKE.x, 0, s.z - CAKE.z).normalize();
      tp = new THREE.Vector3(s.x, s.y + 0.03, s.z).addScaledVector(away, 0.14 + 0.55 * k2);
      tl = new THREE.Vector3(s.x, s.y + 0.03, s.z).lerp(new THREE.Vector3(CAKE.x, cakeTop * 0.68, CAKE.z), k2);
      rate = 3;
      lens = 20 - 7 * k2;
      cine = true;
    } else if (front) {
      tp = new THREE.Vector3(s.x, s.y + tall * 0.6, s.z).addScaledVector(f, 0.15).add(new THREE.Vector3(0, 0.012, 0));
      tl = new THREE.Vector3(s.x, s.y + tall * 0.55, s.z);
      rate = 3;
    } else if (s.cover >= 0) {
      // CUBIERTO: sobre el hombro, al costado de la cosa, espiando al nene por el borde (← → cambia de lado).
      // El chizito adelante, de espaldas a la cosa, y el nene comiendo asomado por el borde: la mirada va a la bisectriz entre
      // los dos, así entran ambos en el cuadro.
      const p = mi.plats[s.cover];
      const u = new THREE.Vector3(s.x - p.x, 0, s.z - p.z).normalize();
      const side = new THREE.Vector3(-u.z, 0, u.x).multiplyScalar(s.peek);
      tp = new THREE.Vector3(s.x, s.y + 0.04, s.z).addScaledVector(u, 0.17).addScaledVector(side, p.r * 0.9 + 0.03);
      const head = new THREE.Vector3(s.x, s.y + tall * 0.6, s.z);
      const dir = head.clone().sub(tp).normalize().add(kidHead.clone().sub(tp).normalize());
      tl = tp.clone().addScaledVector(dir.normalize(), 0.3);
      rate = 5;
      lens = 22;
    } else {
      tp = new THREE.Vector3(s.x, s.y + 0.2 * zoom ** 1.1, s.z).addScaledVector(f, -back);
      tp.z = Math.min(tp.z, ROOM.frontZ - 0.05);
      tl = new THREE.Vector3(s.x, s.y + 0.02, s.z).addScaledVector(f, climbing ? 0 : 0.18 * zoom);
    }
    if (!fall && !film && k.phase !== 'toss')
      for (const p of mi.plats) {
        const d = Math.hypot(tp.x - p.x, tp.z - p.z);
        if (tp.y < p.top + 0.01 && d < p.r + 0.01) {
          const k2 = (p.r + 0.01) / (d || 1);
          tp.x = p.x + (tp.x - p.x) * k2;
          tp.z = p.z + (tp.z - p.z) * k2;
        }
      }
    if (!camInit) {
      camPos.copy(tp);
      camLook.copy(tl);
      camInit = true;
    }
    const a = 1 - Math.exp(-dt * rate);
    camPos.lerp(tp, a);
    camLook.lerp(tl, a);
    if (!fall) cam.setFocalLength(THREE.MathUtils.lerp(cam.getFocalLength(), lens, rate >= 30 ? 1 : Math.min(1, dt * 4)));
    // Cayendo, "arriba" del cuadro pasa a ser hacia donde quedó la cabeza (si no, mirando derecho abajo la imagen gira sola).
    if (fall) cam.up.copy(UP).lerp(fall.head, THREE.MathUtils.smoothstep(fall.real, 0, 0.7)).normalize();
    cam.position.copy(camPos);
    cam.lookAt(camLook);
    cam.updateMatrixWorld();
    // Cayendo o escondido, el nene tiene que leerse: banda nítida amplia.
    g.stage.dof.focusBand = fall || s.cover >= 0 || k.phase === 'grab' || k.phase === 'toss' ? 12 : 4;
    const focus = fall || front || k.phase === 'toss' || s.cover >= 0 ? camLook : k.phase === 'saw' ? kidHead : k.phase === 'grab' ? g.pivot.position.clone() : arrive ? new THREE.Vector3(s.x, s.y + 0.02, s.z) : new THREE.Vector3(s.x, s.y + 0.02, s.z).addScaledVector(f, 0.12);
    g.stage.focusTarget.copy(focus);
    // El sol sigue al chizito: sombras nítidas donde se juega (el mapa de sombra alcanza ±0,5 m).
    const sunAt = fall ? fall.p : new THREE.Vector3(s.x, 0, s.z);
    g.stage.sun.target.position.copy(sunAt);
    g.stage.sun.position.copy(sunAt).addScaledVector(CONFIG.light.direction, 1.5);
    g.stage.sun.target.updateMatrixWorld();
    ui.classList.toggle('cine', cine);
    // ── HUD: el ojo del nene (cuánto te vio), "?"/"!" sobre su cabeza. ──
    const m = k.meter;
    $<HTMLElement>('.meter i').style.width = `${Math.round(m * 100)}%`;
    $<HTMLElement>('.meter i').style.background = m > 0.65 ? '#ff3b30' : m > 0.3 ? '#ff9f0a' : '#ffd23f';
    const lidOpen = k.phase === 'eat' ? 0.25 : k.phase === 'up' ? 0.55 : 1;
    ui.querySelector('.eye path.lid')!.setAttribute('d', `M3 16 Q27 -6 51 16 Q27 ${(-6 + 44 * (1 - lidOpen)).toFixed(1)} 3 16Z`);
    const yawRel = Math.atan2(s.z - K.z, s.x - K.x) - k.yaw;
    ui.querySelector('.eye circle')!.setAttribute('cx', String(27 + THREE.MathUtils.clamp(Math.sin(yawRel) * 30, -12, 12)));
    $('.eye b').textContent = k.phase === 'up' ? '¡VA A MIRAR!' : s.cover >= 0 ? (k.seen > 0 ? '¡TE VE IGUAL!' : 'ESCONDIDO') : k.phase === 'eat' ? 'COMIENDO' : k.seen > 0 ? '¡TE ESTÁ VIENDO!' : 'MIRANDO';
    $('.eye').classList.toggle('warn', k.phase === 'up');
    const head2 = kidHead.clone().add(new THREE.Vector3(0, 0.22, 0)).project(cam);
    const showB = (k.phase === 'sus' || k.phase === 'saw' || k.phase === 'up') && head2.z < 1 && !fall;
    bubble.classList.toggle('on', showB);
    bubble.classList.toggle('alarm', k.phase === 'saw');
    bubble.classList.toggle('warn', k.phase === 'up');
    bubble.textContent = k.phase === 'sus' ? '?' : '!';
    // Volvió a comer después de mirar: se puede seguir.
    if (k.phase === 'eat' && (prevKid === 'scan' || prevKid === 'sus' || prevKid === 'look') && s.phase === 'play') say('SIGUE COMIENDO<small>¡dale, ahora!</small>', 1.1);
    prevKid = k.phase;
    // Qué hace la E acá (si hace algo): el cartel con la tecla.
    let act = '';
    if (s.phase === 'play' && !story && !fall && !arrive) {
      if (s.cover >= 0) act = 'SALIR<small>← → espiá</small>';
      else if (!s.goCover && s.grounded && coverSpot(s, mi)) act = 'ESCONDERTE DETRÁS';
    }
    if (act) {
      const span = actEl.querySelector('span')!;
      if (span.innerHTML !== act) span.innerHTML = act;
    }
    actEl.classList.toggle('on', !!act);
    if (showB) {
      bubble.style.left = `${((head2.x + 1) / 2) * innerWidth}px`;
      bubble.style.top = `${((1 - head2.y) / 2) * innerHeight}px`;
    }
    const t = Math.floor(s.frame / 60);
    $('.clock').firstChild!.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    // "ESCONDIDO" se va apenas sale del escondite (si no, quedaba en pantalla ya a la vista del nene).
    if (bigT > 0 && s.cover < 0 && big.textContent?.startsWith('ESCONDIDO')) bigT = 0.001;
    if (bigT > 0 && (bigT -= dt) <= 0) big.classList.remove('on');
    if (subT > 0 && (subT -= dt) <= 0) sub.classList.remove('on');
  };

  const onKey = (down: boolean) => (e: KeyboardEvent): void => {
    if (!open || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!down) return void keys.delete(e.code);
    if (film && !e.repeat && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) return endFilm();
    if (e.code === 'Escape') return controller.close();
    if (story && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) return advanceStory();
    if (!e.repeat) edges.add(e.code);
    keys.add(e.code);
  };
  window.addEventListener('keydown', onKey(true), true);
  window.addEventListener('keyup', onKey(false), true);
  window.addEventListener('wheel', (e) => {
    if (!open) return;
    e.stopImmediatePropagation();
    zoomTo = THREE.MathUtils.clamp(zoomTo * Math.exp(e.deltaY * 0.0012), 0.55, FAR);
  }, true);
  // Arrastrar el mouse (cualquier botón) gira la cámara alrededor del chizito.
  for (const t of ['pointerdown', 'pointerup', 'pointermove', 'contextmenu'] as const)
    window.addEventListener(t, (e) => {
      if (!open || (e.target as HTMLElement | null)?.tagName !== 'CANVAS') return;
      e.stopImmediatePropagation();
      if (t === 'contextmenu') e.preventDefault();
      if (t === 'pointermove' && (e as PointerEvent).buttons) mouseYaw += (e as PointerEvent).movementX * 0.006;
    }, true);
  window.addEventListener('blur', () => keys.clear());
  // Cartel de MISIÓN en el constructor y el botón (late cuando ya está armado). Las extremidades se recuentan sólo cuando cambia
  // la construcción (resolverla cuesta).
  let sig = '';
  let counts = { legs: 0, arms: 0, face: false };
  let cardHtml = '';
  card.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p as PaperId | undefined;
    if (id) paper = id;
  });
  // Misión 1: sólo piernas (los brazos son sorpresa, para trepar). Una vara que caería en la zona de brazos se corre sola hacia
  // abajo, a la de las piernas: nunca se rechaza un clavado.
  const RODS = new Set(['palito', 'escarbadientes', 'palito-selva', 'chupetin']);
  const steer = (type: string, hit: SurfaceHit): SurfaceHit => {
    const g = game();
    const root = g.construction.root;
    if (level !== 1 || !RODS.has(type) || hit.node !== root) return hit;
    const half = root.object.userData.half as number;
    const p = root.object.worldToLocal(hit.point.clone());
    if (zoneOf(p.x, half) !== 'arm') return hit;
    p.x = ZONES.legBelow * half - 0.003;
    const v = root.object.localToWorld(p).project(g.stage.camera);
    return g.picker.pickSurface(v.x, v.y) ?? hit;
  };
  window.setInterval(() => {
    game().interaction.steer = steer;
    btn.hidden = open || (document.getElementById('cf-btn')?.hidden ?? true);
    card.hidden = btn.hidden;
    if (btn.hidden) return;
    const g = game();
    const now = [...g.construction.nodes.values()].map((n) => `${n.data.id}:${n.data.depth.toFixed(3)}`).join('|');
    if (now !== sig) {
      sig = now;
      const need = adventureNeeds(g, pieces, level === 1);
      counts = { legs: need.legs, arms: need.arms, face: need.face };
    }
    const m = MISSIONS[Math.min(level, MISSIONS.length) - 1];
    const have = Math.min(2, m.role === 'leg' ? counts.legs : counts.arms);
    const html = `<div><b class="t">MISIÓN ${m.n}</b><h3>${m.title}</h3><p>${m.text}</p></div><div><div class="chk${counts.face ? ' ok' : ''}"><i></i><span>Dibujale una CARA con el ketchup</span><em>${counts.face ? '1/1' : '0/1'}</em></div><div class="chk${have >= 2 ? ' ok' : ''}"><i></i><span>${m.need}</span><em>${have}/2</em></div>${level === 4 ? `<div class="paper">${(Object.keys(PAPER_TEXT) as PaperId[]).map((id) => `<button data-p="${id}" class="${id === paper ? 'on' : ''}"><b>${PAPER_TEXT[id][0]}</b><small>${PAPER_TEXT[id][1]}</small></button>`).join('')}</div>` : ''}${level === 1 && counts.arms > 0 ? '<div class="chk"><i></i><span>Todavía SIN BRAZOS (son para la torta)</span><em>✕</em></div>' : ''}</div>`;
    // Se compara con lo último que se puso: el navegador reescribe el HTML y siempre daría distinto (perdería el clic).
    if (cardHtml !== html) card.innerHTML = cardHtml = html;
    btn.textContent = GO[level - 1];
    btn.classList.toggle('ready', counts.face && (level === 1 ? counts.legs >= 2 && counts.arms === 0 : counts.arms >= 2));
  }, 250);

  /** Las lucecitas son de la arena de la pelea: acá se verían flotando. */
  const setBulbs = (on: boolean): void => {
    const b = game().stage.scene.getObjectByName(BULBS_NAME);
    if (b) b.visible = on;
  };
  const controller = {
    btn,
    open(): void {
      const g = game();
      if (open || g.rig.inIntro) return;
      const need = adventureNeeds(g, pieces, level === 1);
      if (need.why || !need.model) return;
      if (level === 3) return startWar();
      model = need.model;
      armsN = need.arms;
      for (let k = 0; k < 2; k++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      const cam = g.stage.camera;
      const fightOnly = g.stage.scene.getObjectByName('solo-pelea');
      const sun = g.stage.sun;
      saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), focal: cam.getFocalLength(), enabled: g.interaction.enabled, shadow: g.contactShadow?.decal.visible ?? false, band: g.stage.dof.focusBand, fightOnly: fightOnly?.visible ?? false, sun: sun.position.clone(), target: sun.target.position.clone(), ext: sun.shadow.camera.right };
      g.interaction.enabled = false;
      g.interaction.hideFront();
      if (g.contactShadow) g.contactShadow.decal.visible = false;
      if (fightOnly) fightOnly.visible = true;
      setBulbs(false);
      // Las articulaciones de la pelea (cada extremidad gira en su punto de clavado). Al cerrar, `dispose` devuelve todo.
      view = creatureView(g.construction, g.pivot, model, g.stage.renderer);
      g.pivot.position.set(0, 0, 0);
      g.pivot.quaternion.copy(standing(0));
      g.pivot.scale.set(1, 1, 1);
      g.pivot.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g.pivot);
      foot = -bb.min.y;
      tall = bb.max.y - bb.min.y;
      bodyCorners = [];
      for (const m of ownMeshes(g.construction.root)) {
        m.geometry.computeBoundingBox();
        const b = m.geometry.boundingBox!;
        for (let i = 0; i < 8; i++) bodyCorners.push(g.pivot.worldToLocal(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m.matrixWorld)));
      }
      setupFeet();
      const mass = [{ p: model.body[0].a, m: model.bodyMass / 2 }, { p: model.body[0].b, m: model.bodyMass / 2 }, ...model.armor, ...model.limbs.flatMap((l) => l.points)];
      const total = mass.reduce((a, x) => a + x.m, 0);
      com = [0, 2].map((i) => mass.reduce((a, x) => a + x.m * x.p[i], 0) / total) as [number, number];
      const scene = g.stage.scene;
      // El nene y su plato (el plato entra como una cosa más de la mesa; el nene, no: está parado afuera).
      kid = buildKid();
      kid.root.userData.adv = 'skip';
      kid.root.position.set(KID_AT.x, ROOM.floorY, KID_AT.z);
      kid.root.rotation.y = -Math.PI / 2;
      kid.plate.position.set(KID_PLATE.x, 0, KID_PLATE.z);
      kid.plate.rotation.y = -Math.PI / 2;
      for (const o of [kid.root, kid.plate]) o.traverse((x) => ((x as THREE.Mesh).isMesh ? ((x as THREE.Mesh).castShadow = true) : null));
      scene.add(kid.root, kid.plate);
      // Sin esto el plato recién movido se medía en el origen y dejaba un "plato invisible" en el centro de la mesa.
      scene.updateMatrixWorld(true);
      objs = [];
      const { plats, puddles, meshes } = scenePlats(scene, g.pivot, objs);
      cakeTop = new THREE.Box3().setFromObject(scene.getObjectByName('torta')!).max.y;
      // La torta es SÓLIDA y TAPA la vista: cada piso es un cilindro entero desde la mesa hasta su tapa (antes había uno solo, más
      // chico que el piso de abajo, y el chizito se metía adentro).
      for (const tr of scene.getObjectByName('torta')!.userData.tiers as Plat[]) plats.push({ x: tr.x, z: tr.z, r: tr.r, top: tr.top });
      kid.root.updateMatrixWorld(true);
      const eyeY = kid.head(new THREE.Vector3()).y + 0.025;
      mi = buildMission(plats, puddles, { x: KID_AT.x - 0.05, z: KID_AT.z, eye: eyeY, plate: KID_PLATE });
      // SOMBRAS: el sol sigue al chizito con un mapa chico (nítido) y en la aventura proyectan sombra el chizito y los recipientes
      // (en el constructor tienen su sombra suave aparte).
      casters = [];
      scene.traverse((o) => {
        const ms = o as THREE.Mesh;
        if (ms.isMesh && !ms.castShadow && (ms.layers.isEnabled(HERO_LAYER) || ms.layers.isEnabled(BOWL_LAYER) || meshes.includes(ms))) {
          ms.castShadow = true;
          casters.push(ms);
        }
      });
      const sc = sun.shadow.camera;
      // Mapa de sombra de 2048 (no 4096): con ±0,5 m alcanza (medio milímetro por punto) y se dibuja 4 veces más rápido.
      shadowSize = sun.shadow.mapSize.x;
      const sz = Math.min(2048, shadowSize);
      sun.shadow.mapSize.set(sz, sz);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sc.left = sc.bottom = -0.5;
      sc.right = sc.top = 0.5;
      sc.updateProjectionMatrix();
      // La cara preocupada se arma ahora (mientras se lee la historia), no en plena caída.
      face = worriedFace(g.construction);
      myBlob = buildBlob();
      (myBlob.material as THREE.MeshBasicMaterial).opacity = 0.3;
      myBlob.scale.setScalar(0.016);
      goalRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.08, 64), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85, depthWrite: false }));
      goalRing.rotation.x = -Math.PI / 2;
      scene.add(myBlob, goalRing);
      cam.setFocalLength(20);
      g.stage.dof.focusBand = 4;
      open = true;
      g.stage.shadowEvery = 1;
      document.body.classList.add('adv');
      ui.classList.add('on');
      const stage = g.stage;
      const render = stage.render.bind(stage);
      stage.render = (dt: number) => {
        if (open) update(dt);
        render(dt);
      };
      start();
    },
    close(): void {
      if (!open) return;
      open = false;
      const g = game();
      g.stage.shadowEvery = 3;
      delete (g.stage as { render?: unknown }).render;
      restoreScene();
      face?.dispose();
      face = null;
      view?.dispose();
      view = null;
      kid?.dispose();
      for (const m of [myBlob, goalRing]) {
        if (!m) continue;
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      kid = null;
      myBlob = goalRing = null;
      for (const ms of casters) ms.castShadow = false;
      casters = [];
      g.pivot.scale.set(1, 1, 1);
      if (saved) {
        const cam = g.stage.camera;
        cam.position.copy(saved.pos);
        cam.quaternion.copy(saved.quat);
        cam.setFocalLength(saved.focal);
        cam.updateMatrixWorld();
        g.interaction.enabled = saved.enabled;
        g.stage.dof.focusBand = saved.band;
        if (g.contactShadow) g.contactShadow.decal.visible = saved.shadow;
        const fo = g.stage.scene.getObjectByName('solo-pelea');
        if (fo) fo.visible = saved.fightOnly;
        setBulbs(true);
        const sun = g.stage.sun;
        sun.position.copy(saved.sun);
        sun.target.position.copy(saved.target);
        sun.target.updateMatrixWorld();
        const sc = sun.shadow.camera;
        sc.left = sc.bottom = -saved.ext;
        sc.right = sc.top = saved.ext;
        sc.updateProjectionMatrix();
        if (shadowSize) {
          sun.shadow.mapSize.set(shadowSize, shadowSize);
          sun.shadow.map?.dispose();
          sun.shadow.map = null;
        }
      }
      saved = null;
      s = null;
      story = null;
      arrive = null;
      g.stage.camera.up.set(0, 1, 0);
      keys.clear();
      document.body.classList.remove('adv');
      ui.classList.remove('on');
      storyEl.classList.remove('on');
      $('.end').classList.remove('on');
      big.classList.remove('on');
      sub.classList.remove('on');
      bubble.classList.remove('on');
    },
    state: () => s,
    mission: () => mi,
    /** Para pruebas: dónde pisa cada pie y a qué altura quedó el cuerpo. */
    climb: () => climbM,
    climbStart: () => openClimb(),
    debug: () => ({ foot, bodyY, roll, feet: feet.map((f) => ({ p: f.p.toArray(), planted: f.planted, swing: !!f.swing, reach: f.reach, rad: f.rad, rigid: f.rigid, ground: groundY(f.p.x, f.p.z) })) }),
    /** Para pruebas: avanza `n` pasos con una entrada fija (sin dibujar); también pasa la historia. */
    step(n: number, inp: AdvInput): void {
      while (story) advanceStory();
      for (let i = 0; i < n && s && mi && !fall; i++) {
        stepAdventure(s, mi, inp);
        onEvents();
        while (story) advanceStory();
      }
    },
  };
  // Sin cara o sin dos piernas no se corre: se avisa qué falta.
  btn.addEventListener('click', () => {
    const { why } = adventureNeeds(game(), pieces, level === 1);
    if (why) {
      const nag = document.getElementById('cf-nag');
      if (nag) {
        nag.textContent = why;
        nag.classList.remove('on');
        void nag.offsetWidth;
        nag.classList.add('on');
        window.setTimeout(() => {
          nag.classList.remove('on');
          nag.textContent = '¡Usá el ketchup para dibujarle un rostro!';
        }, 4200);
      }
      return;
    }
    controller.open();
  });
  return controller;
}

/**
 * Rompe una malla en pedazos de SU PROPIA geometría (por triángulos, según dónde cae el centro de cada uno). Si es alargada
 * (un palo: el lado largo más de 2,5 veces el que le sigue) se quiebra en 2 o 3 tramos a lo largo; si no (una bola), en cascos
 * por octantes alrededor de su centro. Exportada para la prueba.
 */
export function breakGeometry(src: THREE.BufferGeometry, seed = Math.random()): THREE.BufferGeometry[] {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const size = bb.getSize(new THREE.Vector3()).toArray();
  const mid = bb.getCenter(new THREE.Vector3()).toArray();
  const order = [0, 1, 2].sort((a, b) => size[b] - size[a]);
  const rod = size[order[0]] > 2.5 * size[order[1]];
  const ax = order[0];
  // Dónde se quiebra el palo: 1 o 2 cortes, nunca en las puntas.
  const cuts = rod ? (seed < 0.5 ? [0.35 + seed * 0.3] : [0.28 + seed * 0.1, 0.6 + seed * 0.1]) : [];
  const pos = g.getAttribute('position');
  const tris = pos.count / 3;
  const bucketOf = (t: number): number => {
    const c = [0, 0, 0];
    for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) c[k] += pos.getComponent(t * 3 + v, k) / 3;
    if (rod) {
      const u = (c[ax] - bb.min.getComponent(ax)) / (size[ax] || 1);
      return cuts.filter((x) => u > x).length;
    }
    return (c[0] > mid[0] ? 1 : 0) + (c[1] > mid[1] ? 2 : 0) + (c[2] > mid[2] ? 4 : 0);
  };
  const lists = new Map<number, number[]>();
  for (let t = 0; t < tris; t++) {
    const b = bucketOf(t);
    if (!lists.has(b)) lists.set(b, []);
    lists.get(b)!.push(t);
  }
  const out: THREE.BufferGeometry[] = [];
  for (const list of lists.values()) {
    const ng = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const a = attr as THREE.BufferAttribute;
      const arr = new Float32Array(list.length * 3 * a.itemSize);
      list.forEach((t, i) => {
        for (let v = 0; v < 3; v++) for (let k = 0; k < a.itemSize; k++) arr[(i * 3 + v) * a.itemSize + k] = a.getComponent(t * 3 + v, k);
      });
      ng.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
    }
    out.push(ng);
  }
  g.dispose();
  return out;
}
