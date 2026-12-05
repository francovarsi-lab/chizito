/**
 * Modo AVENTURA "¡QUE NO TE COMAN!": el juego ARRANCA por acá. Después de la intro, el cartel de MISIÓN pide armar al chizito
 * para lo que viene (misión 1: una CARA de ketchup y DOS PIERNAS) y el botón ¡A CORRER! baja a tu chizito (sus mallas reales)
 * desde la ZONA DE ARMADO (el centro de la mesa, entre los ingredientes) a la mesa GIGANTE, con la cámara BAJA detrás.
 * SIGILO: el NENE gordo jipi (`kid.ts`), parado al lado de la mesa, come mirando su plato y cada tanto levanta la cabeza y
 * barre la mesa con la mirada. Hay que llegar a la TORTA (altísima: la escalada CARROT CAKE) sin que te vea: E = cubrirse de
 * espaldas a algo alto (la cámara pasa a sobre el hombro y se lo ve comer), Shift = correr (se ve más), tirar cosas de la mesa
 * lo distrae. Si te ve: cara de ASCO, te agarra y te TIRA AL PISO (la caída cenital en cámara súper lenta, boca arriba, con tu
 * cara de ketchup preocupada, `face.ts`; contra el piso se parte). Al llegar a la torta: para treparla hacen falta BRAZOS → hay
 * que volver a la zona de armado. Las piernas PISAN: dos apoyos con IK (cualquier largo). Motor en `engine.ts` (puro).
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import { fighterFromSnapshot, type FighterModel } from '../creature/fight/fighter';
import { creatureView, type FighterView } from '../creature/fight/render';
import { qAxis, qFromTo, QI, type Q } from '../creature/fight/quat';
import { ownMeshes, resolveSnapshot } from '../creature/resolve';
import { ALL_DEFINITIONS } from '../pieces/definitions';
import { PieceRegistry } from '../pieces/PieceRegistry';
import { BUILDER_FACE, DEFAULT_COMBAT_UP } from '../model/Construction';
import { ROOM } from '../render/Room';
import { CAKE } from '../render/Party';
import { BOWL_LAYER, HERO_LAYER } from '../render/ContactShadow';
import { CONFIG } from '../config';
import { ADV, createAdventure, groundAt, stepAdventure, type AdvInput, type AdvState, type KidSpot, type Mission, type Plat } from './engine';
import { worriedFace, type WorriedFace } from './face';
import { buildBlob, buildHand, type HandView } from './hand3d';
import { buildKid, type KidMood, type KidView } from './kid';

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
  torta: { back: true, lines: ['¡Llegaste a la TORTA! Es altísima: CARROT CAKE.', 'Para treparla vas a necesitar BRAZOS. Volvé a la ZONA DE ARMADO, donde empezaste, a ponértelos.'], goal: 'Volvé a la ZONA DE ARMADO (donde empezaste)' },
  armado: { back: true, lines: ['¡Zona de armado! Ponele DOS BRAZOS a tu chizito y volvé a la torta.'] },
  torta2: { back: true, lines: ['¡Llegaste a la torta con BRAZOS!', 'CARROT CAKE, la escalada, está en obra: muy pronto vas a poder treparla.'] },
};
/** Misiones del cartel del constructor ("armar y rearmar" antes de cada etapa). */
const MISSIONS = [
  { n: 1, title: '¡A CORRER!', text: 'Llegá a la TORTA, del otro lado de la mesa, sin que te vea el nene. Para correr vas a necesitar piernas.', need: 'Ponele DOS PIERNAS (palitos en la parte de abajo)', role: 'leg' as const },
  { n: 2, title: '¡A TREPAR!', text: 'La torta es altísima. Para treparla vas a necesitar BRAZOS (palitos en el medio). Después, volvé a la torta.', need: 'Ponele DOS BRAZOS', role: 'arm' as const },
];
/** Zona de armado: el centro de la mesa, entre los recipientes de ingredientes (donde flota el chizito en el constructor). */
const ARMADO = { x: 0, z: -0.012, r: 0.05 };
/** El nene: al costado derecho de la mesa, mirando hacia el centro (−x). Su plato, adelante, al borde. */
const KID_AT = { x: 3.33, z: -2.6 };
const KID_PLATE = { x: 2.9, z: -2.68 };

const css = `
#adv-btn{position:fixed;right:22px;bottom:96px;z-index:41;display:flex;align-items:center;gap:8px;border:0;border-radius:18px;padding:12px 22px 11px 18px;cursor:pointer;font:400 20px/1 "Bungee",Impact,sans-serif;letter-spacing:.03em;color:#fff;background:linear-gradient(#ff4d3d,#e2231a);box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024;transition:transform .12s}
#adv-btn:hover{transform:translateY(-3px) scale(1.03)}#adv-btn[hidden]{display:none}
#cf-nag{bottom:164px!important}
body.adv #cf-btn,body.adv #cf-vs,body.adv #rk-btn,body.adv #adv-btn,body.adv #help,body.adv #cf-nag,body.adv #info{display:none!important}
#adv{position:fixed;inset:0;z-index:45;pointer-events:none;display:none;font:800 16px/1.2 "Baloo 2",Nunito,sans-serif;color:#fff}
#adv.on{display:block}
#adv .top{position:absolute;left:0;right:0;top:16px;display:flex;justify-content:space-between;align-items:flex-start;padding:0 22px}
#adv .eye{width:150px;display:flex;flex-direction:column;align-items:flex-start;gap:5px}
#adv .eye svg{width:54px;height:32px;filter:drop-shadow(0 3px 0 #0d1024)}
#adv .eye b{font:400 12px/1 "Bungee",sans-serif;letter-spacing:.03em;text-shadow:0 2px 0 #0d1024;opacity:.9}
#adv .meter{width:120px;height:9px;border-radius:6px;background:#0d1024aa;box-shadow:0 0 0 2px #fff6}#adv .meter i{display:block;height:100%;border-radius:6px;width:0;background:#ffd23f;transition:background .2s}
#adv .goal{padding:8px 16px;border-radius:14px;background:#0d1024cc;text-align:center;max-width:46vw}#adv .goal b{display:block;font:400 13px/1 "Bungee",sans-serif;color:#ffd23f;margin-bottom:3px}
#adv .clock{font:400 22px/1 "Bungee",sans-serif;text-shadow:0 3px 0 #0d1024;text-align:right;width:150px}#adv .clock small{display:block;font:800 13px/1.2 "Baloo 2",sans-serif}
#adv .big{position:absolute;left:0;right:0;top:17%;text-align:center;font:400 42px/1 "Bungee",sans-serif;color:#ffd23f;text-shadow:0 4px 0 #0d1024,0 0 30px #0008;opacity:0;transition:opacity .2s}
#adv .big.on{opacity:1}#adv .big small{display:block;margin-top:10px;font:800 20px/1.2 "Baloo 2",sans-serif;color:#fff}
#adv .bubble{position:absolute;left:0;top:0;transform:translate(-50%,-100%);font:400 46px/1 "Bungee",sans-serif;color:#fff;text-shadow:0 4px 0 #0d1024,0 0 18px #000a;opacity:0;transition:opacity .15s}
#adv .bubble.on{opacity:1}#adv .bubble.alarm{color:#ff3b30;font-size:64px}
#adv .sub{position:absolute;left:50%;bottom:13%;transform:translateX(-50%);padding:8px 18px;border-radius:12px;background:#000c;font:800 26px/1.2 "Baloo 2",sans-serif;opacity:0;transition:opacity .2s;white-space:nowrap}#adv .sub.on{opacity:1}
#adv .story{position:absolute;left:50%;bottom:9%;width:min(720px,88vw);transform:translateX(-50%);padding:18px 24px 14px;border-radius:18px;background:#0d1024e6;box-shadow:0 0 0 3px #ffd23f;font:700 21px/1.35 "Baloo 2",sans-serif;opacity:0;transition:opacity .25s}
#adv .story.on{opacity:1}#adv .story small{display:block;margin-top:8px;font:400 11px/1 "Bungee",sans-serif;color:#ffd23f;text-align:right}
#adv .keys{position:absolute;left:22px;bottom:18px;max-width:min(980px,90vw);padding:8px 12px;border-radius:12px;background:#0d1024aa;font-size:13px}
#adv .end{position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;background:rgba(8,10,28,.45)}
#adv .end.on{display:flex}
#adv .card{max-width:min(560px,90vw);padding:24px 30px;border-radius:22px;background:#13163a;box-shadow:0 0 0 3px #ffd23f;text-align:center}
#adv .card h2{margin:0 0 6px;font:400 40px/1 "Bungee",sans-serif;color:#ffd23f}#adv .card p{margin:0 0 16px;color:#cfd3f5}
#adv .card button{margin:0 6px;border:0;border-radius:12px;padding:11px 18px 10px;cursor:pointer;font:400 14px/1 "Bungee",sans-serif;background:#ffd23f;color:#0d1024}#adv .card button.alt{background:#fff}
#adv::before,#adv::after{content:'';position:absolute;left:0;right:0;height:0;background:#000;transition:height .6s}
#adv.cine::before{top:0;height:9vh}#adv.cine::after{bottom:0;height:9vh}#adv .top,#adv .keys{transition:opacity .4s}#adv.cine .top,#adv.cine .keys{opacity:0}
#adv-mission{position:fixed;left:22px;top:22px;z-index:31;width:min(340px,calc(100vw - 44px));padding:14px 18px;border-radius:18px;background:#fff8ee;color:#3a2328;font:700 15px/1.3 "Baloo 2",Nunito,sans-serif;box-shadow:0 10px 28px rgba(120,40,40,.22),inset 0 0 0 2px #e8352b}
#adv-mission[hidden],body:has(#info.on) #adv-mission,body.adv #adv-mission{display:none}
#adv-mission b.t{display:block;font:400 12px/1 "Bungee",sans-serif;color:#e8352b;margin-bottom:5px;letter-spacing:.04em}
#adv-mission h3{margin:0 0 6px;font:400 24px/1 "Bungee",Impact,sans-serif;color:#0d1024}#adv-mission p{margin:0 0 10px}
#adv-mission .chk{margin-top:6px;display:flex;gap:9px;align-items:center;padding:8px 10px;border-radius:12px;background:#fff;box-shadow:inset 0 0 0 2px #f1d6c8}
#adv-mission .chk i{flex:none;width:22px;height:22px;border-radius:7px;box-shadow:inset 0 0 0 2px #e8352b;display:grid;place-items:center;font:900 14px/1 sans-serif;color:#fff}
#adv-mission .chk.ok i{background:#3fb950;box-shadow:none}#adv-mission .chk.ok i::after{content:'✔'}#adv-mission .chk span{flex:1}#adv-mission .chk em{font-style:normal;color:#e8352b}#adv-mission .chk.ok em{color:#3fb950}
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
  // Lo que se empuja o donde uno se esconde es UN objeto entero (el vaso con su franja, la cajita con su sorbete): un cilindro.
  const whole = new Map<THREE.Object3D, Plat>();
  const tagged = (o: THREE.Object3D | null): THREE.Object3D | null => {
    for (; o; o = o.parent) if (o.userData.adv === 'push' || o.userData.adv === 'shelter') return o;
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
      const p: Plat = { x: c.x, z: c.z, r: r * 0.92, top: b.max.y, push, shelter: !push, home: { x: c.x, z: c.z }, obj: objs.length };
      objs.push({ o: owner, pos: owner.position.clone(), rot: owner.rotation.clone() });
      whole.set(owner, p);
      plats.push(p);
      return;
    }
    if (box.min.y > 0.1 && tag !== 'climb') return;
    if (box.max.y < 0.004 || box.max.y > 0.6) return;
    if (Math.max(hx, hz) > 0.25) return;
    if (Math.abs(x) > t.halfW || z < t.zBack || z > t.zFront) return;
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
export function adventureNeeds(g: Game, pieces: PieceRegistry): { why: string | null; model: FighterModel | null; legs: number; arms: number; face: boolean } {
  let model: FighterModel | null = null;
  try {
    model = fighterFromSnapshot(resolveSnapshot({ construction: g.construction, pieces, orientation: { front: [...BUILDER_FACE], up: [...DEFAULT_COMBAT_UP] } }));
  } catch {
    model = null;
  }
  const arms = model?.limbs.filter((l) => l.role === 'arm').length ?? 0;
  const legs = model?.limbs.filter((l) => l.role === 'leg').length ?? 0;
  const face = [...g.construction.nodes.values()].some((n) => n.data.type === 'ketchup');
  const why = !face ? '¡Usá el ketchup para dibujarle un rostro!' : legs < 2 ? `Para correr, tu chizito necesita DOS PIERNAS: clavale ${legs ? 'otro palito' : 'dos palitos'} en la parte de abajo.` : null;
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
  planted: boolean;
  swing: { from: THREE.Vector3; to: THREE.Vector3; u: number; dur: number } | null;
}

export function mountAdventure(game: () => Game): { btn: HTMLButtonElement; open(): void; close(): void; state(): AdvState | null; mission(): Mission | null; debug(): unknown; step(n: number, inp: AdvInput): void } {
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
<div class="bubble">?</div><div class="big"></div><div class="sub"></div><div class="story"><span></span><small>ESPACIO PARA SEGUIR</small></div>
<div class="keys">← → girar · ↑ caminar · SHIFT correr (se te ve más) · ESPACIO saltar · E esconderte de espaldas a algo alto (o debajo de un vaso dado vuelta) · empujá vasos y cajitas: si se caen, el nene mira para allá · Esc salir</div>
<div class="end"><div class="card"><h2></h2><p></p><button data-a="again">EMPEZAR DE NUEVO</button><button class="alt" data-a="exit">VOLVER A ARMAR</button></div></div>`;
  document.body.append(btn, card, ui);
  const $ = <T extends HTMLElement>(s: string): T => ui.querySelector(s) as T;
  const big = $('.big');
  const storyEl = $('.story');
  const bubble = $('.bubble');
  const sub = $('.sub');

  let open = false;
  let s: AdvState | null = null;
  let mi: Mission | null = null;
  let model: FighterModel | null = null;
  let view: FighterView | null = null;
  let hand: HandView | null = null;
  let kid: KidView | null = null;
  let myBlob: THREE.Mesh | null = null;
  let goalRing: THREE.Mesh | null = null;
  /** Misión del cartel (1 correr, 2 trepar: se pasa a la 2 al volver a la zona de armado). */
  let level = 1;
  /** Brazos de tu chizito al entrar (la torta, en la misión 2, los pide). */
  let armsN = 0;
  /** La cara de ketchup en versión preocupada (para la caída); se arma al entrar. */
  let face: WorriedFace | null = null;
  /** Llegó a la torta: la cámara la mira de abajo hacia arriba. */
  let arrive: { t: number } | null = null;
  let cakeTop = 1;
  let confMeshes: THREE.Mesh[] = [];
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
  let camInit = false;
  let gaitPh = 0;
  let eatT = 0;
  /** Piernas que pisan (IK de dos apoyos) y el cuerpo que resulta: alto, inclinación de costado y estiramiento. */
  let feet: Foot[] = [];
  let bodyY = 0;
  let roll = 0;
  let stretch = 1;
  const keys = new Set<string>();
  const edges = new Set<string>();

  const say = (html: string, secs = 1.4): void => {
    big.innerHTML = html;
    big.classList.add('on');
    bigT = secs;
  };
  const subtitle = (text: string, secs = 2): void => {
    sub.textContent = text;
    sub.classList.add('on');
    subT = secs;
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
      const tip = rootPoint([l.pivot[0] + l.dir[0] * l.reach, l.pivot[1] + l.dir[1] * l.reach, l.pivot[2] + l.dir[2] * l.reach]);
      let rad = 0.0017;
      let mesh: THREE.Mesh | undefined;
      game().construction.nodes.get(l.id)?.object.traverse((o) => void (!mesh && (o as THREE.Mesh).isMesh && (mesh = o as THREE.Mesh)));
      if (mesh) {
        mesh.geometry.computeBoundingBox();
        const b = mesh.geometry.boundingBox!;
        rad = Math.min(b.max.x - b.min.x, b.max.z - b.min.z) / 2;
      }
      feet.push({ limb: i, hip, tip, reach: l.reach, rad, rigid: l.rigid, p: new THREE.Vector3(), planted: true, swing: null });
    }
  };
  /** Planta los pies donde caen las puntas con el cuerpo parado en (x, z) (al empezar y al aterrizar). */
  const plantFeet = (c: THREE.Vector3, q: THREE.Quaternion): void => {
    for (const f of feet) {
      toWorld(f.tip, c, q, f.p);
      f.p.y = groundY(f.p.x, f.p.z);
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
  const poseBody = (dt: number, heading: number, pitch: number): { c: THREE.Vector3; q: THREE.Quaternion; qs: Q[] } => {
    const S = s!;
    const sp = Math.hypot(S.vx, S.vz);
    const air = !S.grounded || S.vy > 0;
    const crouch = S.cover >= 0 ? 0.8 : S.squat > 0 ? 1 - S.squat / ADV.squat[S.legs] : S.land > 0 ? S.land / ADV.landFrames : 0;
    // Estirar y aplastar (se conserva el volumen): al despegar se estira, al caer y agachado se aplasta.
    const want = S.vy > 0 ? 1 + 0.14 * Math.min(1, S.vy / ADV.gait[2].jump) : 1 - 0.12 * crouch;
    stretch += (want - stretch) * Math.min(1, dt * 18);
    scaleV.set(stretch, 1 / Math.sqrt(stretch), 1 / Math.sqrt(stretch));
    const vel = new THREE.Vector3(S.vx, 0, S.vz);
    const c = new THREE.Vector3(S.x, bodyY, S.z);
    let q = standing(heading, roll, pitch);
    const swingDur = THREE.MathUtils.clamp(0.12 - (sp - 0.17) * 0.27, 0.07, 0.14);
    if (air) {
      // En el aire: el cuerpo sigue al motor; los pies se sueltan.
      bodyY += (S.y + foot - bodyY) * Math.min(1, dt * 30);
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
      const cn = new THREE.Vector3(S.x, S.y + foot, S.z);
      const home = feet.map((f) => {
        const h = toWorld(f.tip, cn, qn);
        h.y = 0;
        return h;
      });
      const swinging = feet.some((f) => f.swing);
      if (!swinging && S.cover < 0) {
        let best = -1;
        let bestE = 0;
        feet.forEach((f, i) => {
          if (f.rigid) return;
          const e = Math.hypot(f.p.x - home[i].x - vel.x * swingDur * 0.5, f.p.z - home[i].z - vel.z * swingDur * 0.5);
          const thr = Math.max(0.12 * f.reach, 0.4 * sp * swingDur + 0.1 * f.reach);
          if (e > thr && e > bestE) {
            bestE = e;
            best = i;
          }
        });
        if (best >= 0) {
          const f = feet[best];
          const to = home[best].clone().addScaledVector(vel, swingDur * 1.5);
          f.swing = { from: f.p.clone(), to, u: 0, dur: swingDur };
          f.planted = false;
          if (sp > 0.02) game().audio.play('crunch', S.running ? 0.05 : 0.025);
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
          f.p.y = THREE.MathUtils.lerp(w.from.y, groundY(w.to.x, w.to.z), w.u) + Math.sin(Math.PI * w.u) * Math.min(0.012, 0.35 * f.reach);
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
        }
      });
      // Alto e inclinación del cuerpo para que las piernas apoyadas lleguen justo a sus pies (Newton en 2 incógnitas).
      const planted = feet.filter((f) => f.planted);
      let cy = bodyY;
      let ph = roll;
      const errs = (y: number, r: number): number[] => {
        const qq = standing(heading, r, pitch);
        const cc = new THREE.Vector3(S.x, y, S.z);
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
      // No se hunde en la mesa: como mucho apoya la panza.
      cy = Math.max(cy, S.y + foot * 0.3);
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
    c.y = bodyY;
    q = standing(heading, roll, pitch);
    // ── Extremidades ──
    gaitPh += dt * (4 + sp * 50);
    const walk = Math.min(1, sp / 0.12);
    const legIdx = new Map(feet.map((f, k) => [f.limb, k]));
    let armI = 0;
    let legI = 0;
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
      if (l.role === 'leg') return toward(d, F3, (legI++ % 2 ? -1 : 1) * 0.3 * Math.sin(gaitPh));
      const side = armI++ % 2 ? -1 : 1;
      if (S.climb >= 0) return toward(d, U3, 1.0 + 0.45 * Math.sin(gaitPh + side * 1.6));
      if (S.cover >= 0) return toward(d, F3, -0.55); // de espaldas a la cosa: los brazos pegados atrás
      if (air) return toward(d, U3, S.vy > 0 ? 0.9 : 0.5);
      if (crouch > 0) return toward(d, F3, -0.6 * crouch);
      return toward(d, F3, -side * (S.running ? 0.75 : 0.45) * walk * Math.sin(gaitPh));
    });
    return { c, q, qs };
  };

  /** Dónde va el chizito en la mano del nene: agarrado de abajo, asomando del puño. */
  const heldAt = (): THREE.Vector3 => kid!.palm(new THREE.Vector3()).add(new THREE.Vector3(0, tall * 0.75, 0));

  /** Pataleo de la caída y de cuando lo tienen agarrado (en tiempo real). */
  const flail = (t: number): Q[] => {
    let legI = 0;
    return model!.limbs.map((l, k) => (l.role === 'leg' ? toward(l.dir, F3, 0.35 + 0.8 * Math.sin(t * 7 + (legI++ % 2) * Math.PI)) : toward(l.dir, k % 2 ? U3 : F3, 0.9 * Math.sin(t * 6 + k * 1.7))));
  };

  const onEvents = (): void => {
    if (!s) return;
    const a = game().audio;
    for (const e of s.events) {
      if (e.type === 'kidUp') {
        a.play('nene-hmm', 0.5);
        if (told.up++ < 2) say('¡LEVANTA LA CABEZA!<small>escondete: E de espaldas a algo alto</small>', 1.6);
      }
      if (e.type === 'kidSus') a.play('nene-hmm', 0.8);
      if (e.type === 'cover' && told.cover++ < 2) say('ESCONDIDO<small>← → espiá por el otro lado · ↑ o E para salir</small>', 1.8);
      if (e.type === 'hide') say('ESCONDIDO<small>debajo del vaso no te ve nadie · E o moverte para salir</small>', 1.6);
      if (e.type === 'pushed') a.play('drop', 0.2);
      if (e.type === 'toppled') a.play('crack', 0.8);
      if (e.type === 'look') say('¡PLAF!<small>el nene mira para allá: ¡aprovechá!</small>', 1.4);
      if (e.type === 'jump' || e.type === 'hop') a.play('pick', e.type === 'hop' ? 0.15 : 0.4);
      if (e.type === 'land') a.play('drop', 0.25);
      if (e.type === 'bump') {
        a.play('golpe', 0.7);
        say('¡PUM!<small>un confite te llevó puesto</small>', 1.2);
      }
      if (e.type === 'climb') a.play('crunch', 0.4);
      if (e.type === 'fall') startFall();
      if (e.type === 'saw') {
        a.play('nene-asco', 1);
        big.classList.remove('on');
        subtitle('—¡IUUU, UN CHIZITO! ¡QUÉ ASCO!', 2.4);
      }
      if (e.type === 'grabbed') a.play('golpe-pesado', 0.8);
      if (e.type === 'thrown') {
        a.play('nene-tira', 1);
        thrown = true;
        // Lo revolea hacia el piso, a su derecha (−z) y un poco para afuera.
        startFall(heldAt(), new THREE.Vector3(0.25, -0.4, -0.55));
      }
      if (e.type === 'step' && e.id === 'torta') {
        a.play('round', 0.8);
        arrive = { t: 0 };
        big.classList.remove('on');
        bigT = 0;
        if (level === 1 || armsN < 2) tell('torta', () => (arrive = null));
        else tell('torta2', () => end('¡LLEGASTE!', 'Con brazos y todo. CARROT CAKE, la escalada, llega muy pronto.', true));
      }
      if (e.type === 'won' && level === 1) {
        // Volvió a la zona de armado: a ponerle brazos (la misión 2).
        a.play('round', 0.6);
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
    again.textContent = won ? 'CORRER DE NUEVO' : 'EMPEZAR DE NUEVO';
    again.classList.toggle('alt', won);
    exit.classList.toggle('alt', !won);
    if (won) exit.after(again);
    else again.after(exit);
    $('.end').classList.add('on');
  };
  ui.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a;
    if (a === 'again') start();
    if (a === 'exit') controller.close();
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
    const out = new THREE.Vector3(p.x > t.halfW ? 1 : p.x < -t.halfW ? -1 : 0, 0, p.x > t.halfW || p.x < -t.halfW ? 0 : 1);
    const past = out.x ? (p.x - out.x * t.halfW) * out.x : p.z - t.zFront;
    // La cabeza queda hacia atrás de por donde va (se cae de espaldas).
    const hd = from ? Math.atan2(v.x, -v.z) : s.heading;
    fall = { t: 0, real: 0, after: 0, scale: real / dur, p, v, y0: p.y, q0: from ? g.pivot.quaternion.clone() : standing(s.heading), head: new THREE.Vector3(-Math.sin(hd), 0, Math.cos(hd)), out, clear: Math.max(0, 0.045 - past), broke: false, wide: !!from, parts: [], hidden: [] };
    // Revoleado por el nene: plano más alto y abierto, para que se vea su figura al lado.
    if (from) g.stage.camera.setFocalLength(16);
    big.classList.remove('on');
  };
  /** Boca arriba, con la cara (la que dibujó) mirando al cielo y la cabeza hacia la mesa (se cae de espaldas). */
  const supine = (head: THREE.Vector3): THREE.Quaternion => {
    const n = face?.normal ?? new THREE.Vector3(...BUILDER_FACE);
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
    const torta = { kind: 'goto' as const, id: 'torta', x: CAKE.x, z: CAKE.z, r: CAKE.r + 0.02 };
    const armado = { kind: 'goto' as const, id: 'armado', x: ARMADO.x, z: ARMADO.z, r: ARMADO.r };
    return {
      id: level === 1 ? 'a-la-torta-y-volver' : 'a-la-torta-con-brazos',
      start: { x: ARMADO.x, z: ARMADO.z, heading: 0 },
      bounds: { x0: -t.halfW, x1: t.halfW, z0: t.zBack, z1: t.zFront },
      plats,
      puddles,
      lanes: Array.from({ length: 9 }, (_, i) => ({ z: t.zFront - 0.3 - i * ((t.zFront - t.zBack - 0.5) / 8), x0: -t.halfW, x1: t.halfW })),
      steps: level === 1 ? [torta, armado] : [torta],
      kid: kidSpot,
      seed: 7,
    };
  };

  /** Deja todo como estaba: piezas juntas y lo empujado en su lugar. */
  const restoreScene = (): void => {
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
    s = createAdventure(mi, model.limbs.filter((l) => l.role === 'leg').length);
    acc = 0;
    told = { up: 0, cover: 0 };
    arrive = null;
    thrown = false;
    face?.set(0);
    camYaw = s.heading;
    camInit = false;
    stretch = 1;
    roll = 0;
    bodyY = foot;
    scaleV.set(1, 1, 1);
    plantFeet(new THREE.Vector3(s.x, foot, s.z), standing(s.heading));
    game().stage.camera.up.set(0, 1, 0);
    game().stage.camera.setFocalLength(20);
    $('.end').classList.remove('on');
    sub.classList.remove('on');
    if (level === 1) tell('intro', () => say('¡A CORRER!<small>la torta está al fondo, a la derecha · ojo con el nene</small>', 2.2));
    else {
      $('.goal span').textContent = 'Volvé a la TORTA (ahora tenés brazos)';
      say('¡A LA TORTA!<small>ojo con el nene</small>', 2);
    }
  };

  const kidPos = (): THREE.Vector3 => new THREE.Vector3(KID_AT.x, 0, KID_AT.z);

  const update = (dt: number): void => {
    if (!s || !mi || !view || !kid || !hand) return;
    const g = game();
    if (!story && !arrive && !fall) {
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
    let pitch = (s.running ? 0.26 : 0.12) * Math.min(1, sp / ADV.gait[2].speed) + (s.cover >= 0 ? -0.08 : 0);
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
      case 'grab':
        lookAt.set(s.x, s.y, s.z);
        mood = 'disgust';
        lean = k.phase === 'grab' ? 0.9 : 0;
        break;
      case 'toss': {
        // Lo sostiene en alto con cara de asco y lo revolea al piso, a su derecha.
        mood = 'disgust';
        const u = k.t / ADV.kid.toss;
        const up = kid.root.localToWorld(new THREE.Vector3(-0.32, 1.22, 0.16));
        const down = kid.root.localToWorld(new THREE.Vector3(-0.5, 0.75, 0.05));
        reach = up.clone().lerp(down, THREE.MathUtils.smoothstep(u, 0.55, 1));
        curl = u < 0.9 ? 0.6 : 0.1;
        lookAt.copy(reach);
        break;
      }
    }
    kid.update(dt, { look: lookAt, mood, reach, curl, eat, lean });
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
    } else if (s.phase === 'caught' && (k.phase === 'toss' || (k.phase === 'grab' && k.t > ADV.kid.grab - 14))) {
      // Agarrado: en la mano de la manito (el plano de cerca) y después en la del nene, pataleando.
      // En la mano del nene lo agarra de abajo: el chizito ASOMA del puño (si no, los dedos lo tapaban entero).
      const p = k.phase === 'toss' ? heldAt() : hand.root.position.clone().add(new THREE.Vector3(0, 0.012, 0.02));
      const now = performance.now() / 1000;
      g.pivot.position.copy(p);
      g.pivot.quaternion.copy(standing(heading + Math.sin(now * 9) * 0.4, Math.sin(now * 11) * 0.3, 0.2));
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
    // ── La manito del plano de cerca (cuando te agarra): baja desde el lado del nene y se cierra. ──
    const grabbing = k.phase === 'grab' && !fall;
    hand.root.visible = grabbing;
    if (grabbing) {
      const u = Math.min(1, k.t / (ADV.kid.grab - 14));
      const toKid = kidPos().sub(new THREE.Vector3(s.x, 0, s.z)).setY(0).normalize();
      const at = new THREE.Vector3(s.x, s.y + 0.004, s.z);
      hand.root.position.copy(at).addScaledVector(toKid, 0.03 + 0.25 * (1 - u)).add(new THREE.Vector3(0, 0.3 * (1 - u) ** 2, 0));
      hand.root.rotation.set(0, Math.atan2(-toKid.x, -toKid.z), 0);
      hand.setCurl(THREE.MathUtils.smoothstep(k.t, ADV.kid.grab - 16, ADV.kid.grab - 4));
    }
    myBlob!.position.set(s.x, Math.max(0, s.y - 0.001) + 0.0012, s.z);
    myBlob!.visible = s.climb < 0 && !fall && s.phase === 'play';
    // ── Confites rodando. ──
    confMeshes.forEach((m, i) => {
      const c = s!.confites[i];
      m.visible = !!c;
      if (!c) return;
      m.position.set(c.x, c.r, c.z);
      m.rotation.set(0, 0, -c.spin);
      (m.material as THREE.MeshPhysicalMaterial).color.set(CONF_COLORS[c.color % CONF_COLORS.length]);
    });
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
    let dy = heading - camYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    camYaw += dy * Math.min(1, dt * (s.climb >= 0 ? 2 : 4));
    const f = new THREE.Vector3(Math.sin(camYaw), 0, -Math.cos(camYaw));
    const climbing = s.climb >= 0;
    const cam = g.stage.camera;
    const kidHead = kid.head(new THREE.Vector3());
    let tp: THREE.Vector3;
    let tl: THREE.Vector3;
    let rate = 6;
    let lens = 20;
    let cine = false;
    if (fall) {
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
      const eye = new THREE.Vector3(s.x, s.y + 0.04, s.z);
      tp = eye.clone().lerp(kidHead, 0.06);
      tl = kidHead.clone().add(new THREE.Vector3(0, -0.02, 0));
      rate = 30;
      lens = 55;
      cine = true;
    } else if (k.phase === 'grab') {
      // Plano bajo de cerca: la manito baja y lo agarra.
      const toKid = kidPos().sub(new THREE.Vector3(s.x, 0, s.z)).setY(0).normalize();
      const side = new THREE.Vector3(-toKid.z, 0, toKid.x);
      tp = new THREE.Vector3(s.x, s.y + 0.05, s.z).addScaledVector(toKid, -0.16).addScaledVector(side, 0.08);
      tl = new THREE.Vector3(s.x, s.y + 0.06, s.z);
      rate = 30;
      lens = 22;
      cine = true;
    } else if (k.phase === 'toss') {
      // De cerca: el puño con el chizito asomando y la cara de asco del nene detrás (lo sigue mientras baja el brazo).
      const hp = kid.palm(new THREE.Vector3());
      tp = kid.root.localToWorld(new THREE.Vector3(-0.2, 1.12, 0.62));
      tl = hp.clone().lerp(kidHead, 0.35);
      rate = 12;
      lens = 30;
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
      tp = new THREE.Vector3(s.x, s.y + (climbing ? 0.07 : 0.034), s.z).addScaledVector(f, climbing ? -0.2 : -0.14);
      tl = new THREE.Vector3(s.x, s.y + (climbing ? 0.05 : 0.03), s.z).addScaledVector(f, climbing ? 0 : 0.22);
    }
    if (!fall && k.phase !== 'toss')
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
    g.stage.dof.focusBand = fall || s.cover >= 0 ? 12 : 4;
    const focus = fall || front || k.phase === 'toss' || s.cover >= 0 ? camLook : k.phase === 'saw' ? kidHead : arrive ? new THREE.Vector3(s.x, s.y + 0.02, s.z) : new THREE.Vector3(s.x, s.y + 0.02, s.z).addScaledVector(f, 0.12);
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
    $('.eye b').textContent = s.hidden >= 0 || s.cover >= 0 ? (k.seen > 0 ? '¡TE VE IGUAL!' : 'ESCONDIDO') : k.phase === 'eat' ? 'COMIENDO' : k.seen > 0 ? '¡TE ESTÁ VIENDO!' : 'MIRANDO';
    const head2 = kidHead.clone().add(new THREE.Vector3(0, 0.22, 0)).project(cam);
    const showB = (k.phase === 'sus' || k.phase === 'saw') && head2.z < 1 && !fall;
    bubble.classList.toggle('on', showB);
    bubble.classList.toggle('alarm', k.phase === 'saw');
    bubble.textContent = k.phase === 'saw' ? '!' : '?';
    if (showB) {
      bubble.style.left = `${((head2.x + 1) / 2) * innerWidth}px`;
      bubble.style.top = `${((1 - head2.y) / 2) * innerHeight}px`;
    }
    const t = Math.floor(s.frame / 60);
    $('.clock').firstChild!.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    // "ESCONDIDO" se va apenas sale del escondite (si no, quedaba en pantalla ya a la vista del nene).
    if (bigT > 0 && s.cover < 0 && s.hidden < 0 && big.textContent?.startsWith('ESCONDIDO')) bigT = 0.001;
    if (bigT > 0 && (bigT -= dt) <= 0) big.classList.remove('on');
    if (subT > 0 && (subT -= dt) <= 0) sub.classList.remove('on');
  };

  const onKey = (down: boolean) => (e: KeyboardEvent): void => {
    if (!open || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!down) return void keys.delete(e.code);
    if (e.code === 'Escape') return controller.close();
    if (story && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) return advanceStory();
    if (!e.repeat) edges.add(e.code);
    keys.add(e.code);
  };
  window.addEventListener('keydown', onKey(true), true);
  window.addEventListener('keyup', onKey(false), true);
  window.addEventListener('wheel', (e) => { if (open) e.stopImmediatePropagation(); }, true);
  window.addEventListener('blur', () => keys.clear());
  // Cartel de MISIÓN en el constructor y el botón (late cuando ya está armado). Las extremidades se recuentan sólo cuando cambia
  // la construcción (resolverla cuesta).
  let sig = '';
  let counts = { legs: 0, arms: 0, face: false };
  window.setInterval(() => {
    btn.hidden = open || (document.getElementById('cf-btn')?.hidden ?? true);
    card.hidden = btn.hidden;
    if (btn.hidden) return;
    const g = game();
    const now = [...g.construction.nodes.values()].map((n) => `${n.data.id}:${n.data.depth.toFixed(3)}`).join('|');
    if (now !== sig) {
      sig = now;
      const need = adventureNeeds(g, pieces);
      counts = { legs: need.legs, arms: need.arms, face: need.face };
    }
    const m = MISSIONS[Math.min(level, MISSIONS.length) - 1];
    const have = Math.min(2, m.role === 'leg' ? counts.legs : counts.arms);
    const html = `<b class="t">MISIÓN ${m.n}</b><h3>${m.title}</h3><p>${m.text}</p><div class="chk${counts.face ? ' ok' : ''}"><i></i><span>Dibujale una CARA con el ketchup</span><em>${counts.face ? '1/1' : '0/1'}</em></div><div class="chk${have >= 2 ? ' ok' : ''}"><i></i><span>${m.need}</span><em>${have}/2</em></div>`;
    if (card.innerHTML !== html) card.innerHTML = html;
    btn.textContent = level > 1 ? '¡A LA TORTA!' : '¡A CORRER!';
    btn.classList.toggle('ready', counts.face && (level === 1 ? counts.legs >= 2 : counts.arms >= 2));
  }, 250);

  const controller = {
    btn,
    open(): void {
      const g = game();
      if (open || g.rig.inIntro) return;
      const need = adventureNeeds(g, pieces);
      if (need.why || !need.model) return;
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
      // Las articulaciones de la pelea (cada extremidad gira en su punto de clavado). Al cerrar, `dispose` devuelve todo.
      view = creatureView(g.construction, g.pivot, model, g.stage.renderer);
      g.pivot.position.set(0, 0, 0);
      g.pivot.quaternion.copy(standing(0));
      g.pivot.scale.set(1, 1, 1);
      g.pivot.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g.pivot);
      foot = -bb.min.y;
      tall = bb.max.y - bb.min.y;
      setupFeet();
      const scene = g.stage.scene;
      // El nene y su plato (el plato entra como una cosa más de la mesa; el nene, no: está parado afuera).
      kid = buildKid();
      kid.root.userData.adv = 'skip';
      kid.root.position.set(KID_AT.x, ROOM.floorY, KID_AT.z);
      kid.root.rotation.y = -Math.PI / 2;
      kid.plate.position.set(KID_PLATE.x, 0, KID_PLATE.z);
      for (const o of [kid.root, kid.plate]) o.traverse((x) => ((x as THREE.Mesh).isMesh ? ((x as THREE.Mesh).castShadow = true) : null));
      scene.add(kid.root, kid.plate);
      // Sin esto el plato recién movido se medía en el origen y dejaba un "plato invisible" en el centro de la mesa.
      scene.updateMatrixWorld(true);
      objs = [];
      const { plats, puddles, meshes } = scenePlats(scene, g.pivot, objs);
      cakeTop = new THREE.Box3().setFromObject(scene.getObjectByName('torta')!).max.y;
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
      sc.left = sc.bottom = -0.5;
      sc.right = sc.top = 0.5;
      sc.updateProjectionMatrix();
      // La cara preocupada se arma ahora (mientras se lee la historia), no en plena caída.
      face = worriedFace(g.construction);
      hand = buildHand();
      hand.root.visible = false;
      scene.add(hand.root);
      myBlob = buildBlob();
      (myBlob.material as THREE.MeshBasicMaterial).opacity = 0.3;
      myBlob.scale.setScalar(0.016);
      goalRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.08, 64), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85, depthWrite: false }));
      goalRing.rotation.x = -Math.PI / 2;
      confMeshes = Array.from({ length: 12 }, () => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(ADV.confite.r, 20, 14), new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1 }));
        m.scale.set(1, 1, 0.6);
        m.castShadow = true;
        m.visible = false;
        scene.add(m);
        return m;
      });
      scene.add(myBlob, goalRing);
      cam.setFocalLength(20);
      g.stage.dof.focusBand = 4;
      open = true;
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
      delete (g.stage as { render?: unknown }).render;
      restoreScene();
      face?.dispose();
      face = null;
      view?.dispose();
      view = null;
      hand?.dispose();
      kid?.dispose();
      for (const m of [myBlob, goalRing, ...confMeshes]) {
        if (!m) continue;
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      hand = kid = null;
      myBlob = goalRing = null;
      confMeshes = [];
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
        const sun = g.stage.sun;
        sun.position.copy(saved.sun);
        sun.target.position.copy(saved.target);
        sun.target.updateMatrixWorld();
        const sc = sun.shadow.camera;
        sc.left = sc.bottom = -saved.ext;
        sc.right = sc.top = saved.ext;
        sc.updateProjectionMatrix();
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
    const { why } = adventureNeeds(game(), pieces);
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

const CONF_COLORS = ['#e8323c', '#ffd23f', '#3ec1f3', '#7ae582', '#b388ff', '#ff8a3d'];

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
