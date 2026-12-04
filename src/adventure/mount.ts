/**
 * Modo AVENTURA "¡QUE NO TE COMAN!": el juego ARRANCA por acá. Después de la intro, el cartel de MISIÓN pide armar al chizito
 * para lo que viene (misión 1: DOS PIERNAS, porque hay que correr) y el botón ¡A CORRER! baja a tu chizito (sus mallas reales) a
 * la mesa GIGANTE, con la cámara BAJA detrás. Corre moviendo las piernas (las articulaciones de la pelea, `FighterView.limbs`)
 * hasta la TORTA (sana y altísima, al fondo a la derecha), esquivando manos, confites y charcos. Al llegar, la cámara mira la
 * torta de abajo hacia arriba: la próxima misión es TREPARLA y para eso hay que volver a armar y ponerle BRAZOS (la escalada
 * se está pensando). Si se cae de la mesa: plano cenital que CAE CON ÉL en cámara súper lenta, boca arriba, pataleando y con
 * la cara que le dibujaste en versión PREOCUPADA (`face.ts`); contra el piso se parte. Motor en `engine.ts` (puro).
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import { fighterFromSnapshot, type FighterModel } from '../creature/fight/fighter';
import { creatureView, type FighterView } from '../creature/fight/render';
import { qAxis, type Q } from '../creature/fight/quat';
import { ownMeshes, resolveSnapshot } from '../creature/resolve';
import { ALL_DEFINITIONS } from '../pieces/definitions';
import { PieceRegistry } from '../pieces/PieceRegistry';
import { BUILDER_FACE, DEFAULT_COMBAT_UP } from '../model/Construction';
import { ROOM } from '../render/Room';
import { CAKE } from '../render/Party';
import { ADV, createAdventure, stepAdventure, type AdvInput, type AdvState, type Mission, type Plat } from './engine';
import { worriedFace, type WorriedFace } from './face';
import { buildHand, buildHandShadow, type HandView } from './hand3d';

/** LA HISTORIA (provisoria: Franco la está pensando). Misión 1: correr hasta la torta. */
const STORY: Record<string, { lines: string[]; goal?: string; back?: boolean }> = {
  intro: {
    lines: ['En esta fiesta, las MANOS de los nenes agarran todo lo que hay en la mesa… y se lo comen.', 'Tu chizito tiene un plan: llegar a la TORTA, del otro lado de la mesa. Y para eso hay que CORRER.'],
    goal: 'Corré hasta la TORTA (al fondo a la derecha: es altísima)',
  },
  torta: { back: true, lines: ['¡Llegaste a la TORTA!', 'Es altísima. Para trepar hasta arriba vas a necesitar BRAZOS.'] },
};
/** Misiones del cartel del constructor ("armar y rearmar" antes de cada etapa). */
const MISSIONS = [
  { n: 1, title: '¡A CORRER!', text: 'Las manos de los nenes agarran todo lo que hay en la mesa. Para llegar a la TORTA, del otro lado, vas a tener que correr.', need: 'Ponele DOS PIERNAS (palitos en la parte de abajo)', role: 'leg' as const },
  { n: 2, title: '¡A TREPAR!', text: 'La torta es altísima. Para trepar vas a necesitar BRAZOS (palitos en el medio). La escalada todavía se está armando: mientras tanto, podés correr de nuevo.', need: 'Ponele DOS BRAZOS', role: 'arm' as const },
];

const css = `
#adv-btn{position:fixed;right:22px;bottom:96px;z-index:41;display:flex;align-items:center;gap:8px;border:0;border-radius:18px;padding:12px 22px 11px 18px;cursor:pointer;font:400 20px/1 "Bungee",Impact,sans-serif;letter-spacing:.03em;color:#fff;background:linear-gradient(#ff4d3d,#e2231a);box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024;transition:transform .12s}
#adv-btn:hover{transform:translateY(-3px) scale(1.03)}#adv-btn[hidden]{display:none}
#cf-nag{bottom:164px!important}
body.adv #cf-btn,body.adv #cf-vs,body.adv #rk-btn,body.adv #adv-btn,body.adv #help,body.adv #cf-nag,body.adv #info{display:none!important}
#adv{position:fixed;inset:0;z-index:45;pointer-events:none;display:none;font:800 16px/1.2 "Baloo 2",Nunito,sans-serif;color:#fff}
#adv.on{display:block}
#adv .top{position:absolute;left:0;right:0;top:16px;display:flex;justify-content:space-between;align-items:flex-start;padding:0 22px}
#adv .lives{display:flex;gap:6px;align-items:center}#adv .lives i{width:16px;height:34px;border-radius:9px;background:#f6cb43;box-shadow:0 0 0 2px #0d1024,inset -3px -4px 0 #d9a22c;transition:opacity .3s,transform .3s}
#adv .lives i.off{opacity:.18;transform:scale(.8)}
#adv .goal{padding:8px 16px;border-radius:14px;background:#0d1024cc;text-align:center;max-width:46vw}#adv .goal b{display:block;font:400 13px/1 "Bungee",sans-serif;color:#ffd23f;margin-bottom:3px}
#adv .clock{font:400 22px/1 "Bungee",sans-serif;text-shadow:0 3px 0 #0d1024;text-align:right}#adv .clock small{display:block;font:800 13px/1.2 "Baloo 2",sans-serif}
#adv .big{position:absolute;left:0;right:0;top:30%;text-align:center;font:400 42px/1 "Bungee",sans-serif;color:#ffd23f;text-shadow:0 4px 0 #0d1024,0 0 30px #0008;opacity:0;transition:opacity .2s}
#adv .big.on{opacity:1}#adv .big small{display:block;margin-top:10px;font:800 20px/1.2 "Baloo 2",sans-serif;color:#fff}
#adv .bar{width:240px;height:14px;margin:12px auto 0;border-radius:8px;background:#0d1024;box-shadow:0 0 0 2px #fff}#adv .bar i{display:block;height:100%;border-radius:8px;background:#7ae582;width:0}
#adv .story{position:absolute;left:50%;bottom:9%;width:min(720px,88vw);transform:translateX(-50%);padding:18px 24px 14px;border-radius:18px;background:#0d1024e6;box-shadow:0 0 0 3px #ffd23f;font:700 21px/1.35 "Baloo 2",sans-serif;opacity:0;transition:opacity .25s}
#adv .story.on{opacity:1}#adv .story small{display:block;margin-top:8px;font:400 11px/1 "Bungee",sans-serif;color:#ffd23f;text-align:right}
#adv .keys{position:absolute;left:22px;bottom:18px;padding:8px 12px;border-radius:12px;background:#0d1024aa;font-size:13px}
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
#adv-mission .chk{display:flex;gap:9px;align-items:center;padding:8px 10px;border-radius:12px;background:#fff;box-shadow:inset 0 0 0 2px #f1d6c8}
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

/** Todo lo visible sobre la mesa más alto que 4 mm es un cilindro (`Plat`) con su altura; la crema de la torta se trepa. */
function scenePlats(scene: THREE.Scene, skip: THREE.Object3D, objs: { o: THREE.Object3D; pos: THREE.Vector3; rot: THREE.Euler }[]): { plats: Plat[]; puddles: { x: number; z: number; r: number }[] } {
  const plats: Plat[] = [];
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
    plats.push({ x, z, r: Math.max(hx, hz) * 0.94, top: box.max.y, climb: tag === 'climb' });
  });
  return { plats, puddles };
}

const F3: [number, number, number] = [1, 0, 0];
const U3: [number, number, number] = [0, 1, 0];
const S3: [number, number, number] = [0, 0, 1];
const cross = (a: readonly number[], b: readonly number[]): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: [number, number, number]): [number, number, number] => {
  const l = Math.hypot(...a);
  return l < 1e-6 ? S3 : [a[0] / l, a[1] / l, a[2] / l];
};
/** Giro que lleva la extremidad (dirección de reposo `d`, marco del luchador) un ángulo `a` hacia `to`. */
const toward = (d: readonly number[], to: readonly number[], a: number): Q => qAxis(norm(cross(d, to)), a);

/** Requisito de la misión 1: DOS PIERNAS (hay que correr). La cara y los brazos son opcionales. */
export function adventureNeeds(g: Game, pieces: PieceRegistry): { why: string | null; model: FighterModel | null; legs: number; arms: number } {
  let model: FighterModel | null = null;
  try {
    model = fighterFromSnapshot(resolveSnapshot({ construction: g.construction, pieces, orientation: { front: [...BUILDER_FACE], up: [...DEFAULT_COMBAT_UP] } }));
  } catch {
    model = null;
  }
  const arms = model?.limbs.filter((l) => l.role === 'arm').length ?? 0;
  const legs = model?.limbs.filter((l) => l.role === 'leg').length ?? 0;
  return { why: legs >= 2 ? null : `Para correr, tu chizito necesita DOS PIERNAS: clavale ${legs ? 'otro palito' : 'dos palitos'} en la parte de abajo.`, model, legs, arms };
}

export function mountAdventure(game: () => Game): { btn: HTMLButtonElement; open(): void; close(): void; state(): AdvState | null; mission(): Mission | null; step(n: number, inp: AdvInput): void } {
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const pieces = new PieceRegistry();
  ALL_DEFINITIONS.forEach((d) => pieces.register(d));
  const btn = document.createElement('button');
  btn.id = 'adv-btn';
  btn.textContent = '¡A CORRER!';
  btn.title = 'Aventura: corré por la mesa hasta la torta';
  const card = document.createElement('div');
  card.id = 'adv-mission';
  card.hidden = true;
  const ui = document.createElement('div');
  ui.id = 'adv';
  ui.innerHTML = `<div class="top"><div class="lives"><i></i><i></i><i></i></div><div class="goal"><b>MISIÓN</b><span></span></div><div class="clock">0:00<small></small></div></div>
<div class="big"></div><div class="story"><span></span><small>ESPACIO PARA SEGUIR</small></div>
<div class="keys">← → girar · ↑ correr (contra un vaso o una cajita: empujar) · ↓ atrás · ESPACIO saltar · E esconderse bajo un vaso dado vuelta · Esc salir</div>
<div class="end"><div class="card"><h2></h2><p></p><button data-a="again">EMPEZAR DE NUEVO</button><button class="alt" data-a="exit">VOLVER A ARMAR</button></div></div>`;
  document.body.append(btn, card, ui);
  const $ = <T extends HTMLElement>(s: string): T => ui.querySelector(s) as T;
  const big = $('.big');
  const storyEl = $('.story');

  let open = false;
  let s: AdvState | null = null;
  let mi: Mission | null = null;
  let model: FighterModel | null = null;
  let view: FighterView | null = null;
  let hand: HandView | null = null;
  let shadow: THREE.Mesh | null = null;
  let myBlob: THREE.Mesh | null = null;
  let goalRing: THREE.Mesh | null = null;
  /** Misión del cartel (1 correr, 2 trepar: se pasa a la 2 al llegar a la torta). */
  let level = 1;
  /** La cara de ketchup en versión preocupada (para la caída); se arma al entrar. */
  let face: WorriedFace | null = null;
  /** Llegó a la torta: la cámara la mira de abajo hacia arriba. */
  let arrive: { t: number } | null = null;
  let cakeTop = 1;
  let confMeshes: THREE.Mesh[] = [];
  /** Objetos de la mesa que se mueven (empujados) o se caen; vuelven a su lugar al empezar de nuevo o al salir. */
  let objs: { o: THREE.Object3D; pos: THREE.Vector3; rot: THREE.Euler; vy?: number }[] = [];
  let saved: { pos: THREE.Vector3; quat: THREE.Quaternion; focal: number; enabled: boolean; shadow: boolean; band: number; fightOnly: boolean } | null = null;
  let foot = 0;
  let tall = 0.05;
  let acc = 0;
  let bigT = 0;
  let warned = 0;
  let story: { lines: string[]; back?: boolean; then?: () => void } | null = null;
  /**
   * Caída de la mesa: el centro del chizito (`p`) cae con gravedad en cámara súper lenta (`scale`: tiempo de juego por segundo
   * real), girando a boca arriba desde `q0`; `real` = segundos reales desde que empezó; `after` = desde que tocó el piso.
   */
  let fall: { t: number; real: number; y0: number; after: number; scale: number; hit?: boolean; p: THREE.Vector3; v: THREE.Vector3; q0: THREE.Quaternion; head: THREE.Vector3; out: THREE.Vector3; clear: number; broke: boolean; parts: { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3 }[]; hidden: THREE.Object3D[] } | null = null;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camYaw = 0;
  let camInit = false;
  let gaitPh = 0;
  const keys = new Set<string>();
  const edges = new Set<string>();

  const say = (html: string, secs = 1.4): void => {
    big.innerHTML = html;
    big.classList.add('on');
    bigT = secs;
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
      jump: e('Space'),
      act: e('KeyE'),
      mash: e('Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyS', 'KeyD', 'KeyW'),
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

  /** Pose de cada extremidad según lo que hace: caminar (piernas alternadas, brazos al revés), saltitos, trepar, caer (patalea). */
  const limbPose = (dt: number): Q[] => {
    if (!model || !s) return [];
    const sp = Math.hypot(s.vx, s.vz);
    const climbing = s.climb >= 0;
    gaitPh += dt * (climbing ? 6 : 4 + sp * 40);
    const walk = s.vy === 0 ? Math.min(1, sp / 0.1) : 0;
    let legI = 0;
    let armI = 0;
    return model.limbs.map((l, k) => {
      const d = l.dir;
      if (fall) {
        // Patalea (en tiempo REAL: aun en cámara súper lenta se ve que patalea); si tiene brazos, los agita.
        if (l.role === 'leg') return toward(d, F3, 0.35 + 0.8 * Math.sin(fall.real * 7 + (legI++ % 2) * Math.PI));
        return toward(d, k % 2 ? U3 : F3, 0.9 * Math.sin(fall.real * 6 + k * 1.7));
      }
      if (l.role === 'leg') {
        const side = legI++ % 2 ? -1 : 1;
        if (climbing) return toward(d, F3, 0.35 * Math.sin(gaitPh + side * 1.6));
        // Agachado para saltar o amortiguando la caída: las piernas se doblan hacia adelante.
        if (s!.squat > 0 || s!.land > 0) return toward(d, F3, side * 0.15 + 0.55);
        if (s!.legs === 1) return toward(d, F3, s!.vy > 0 ? -0.5 : 0.35);
        if (s!.y > 0.001 && s!.vy !== 0) return toward(d, F3, side * 0.4);
        return toward(d, F3, side * 0.65 * walk * Math.sin(gaitPh));
      }
      const side = armI++ % 2 ? -1 : 1;
      if (climbing) return toward(d, U3, 1.0 + 0.45 * Math.sin(gaitPh + side * 1.6));
      if (s!.phase === 'grabbed') return toward(d, U3, 0.8 + 0.5 * Math.sin(s!.frame * 0.8 + k));
      return toward(d, F3, -side * 0.5 * walk * Math.sin(gaitPh));
    });
  };

  const onEvents = (): void => {
    if (!s) return;
    const a = game().audio;
    for (const e of s.events) {
      if (e.type === 'warn' && warned++ < 2) say('¡CUIDADO!<small>¡una mano! salí de su sombra</small>', 1.2);
      if (e.type === 'hide') say('ESCONDIDO<small>la mano no te ve · E o moverte para salir</small>', 1.4);
      if (e.type === 'pushed') a.play('drop', 0.2);
      if (e.type === 'toppled') {
        a.play('crack', 0.8);
        say('¡AL PISO!', 0.9);
      }
      if (e.type === 'slam') a.play('crack', 0.6);
      if (e.type === 'grab') {
        a.play('golpe-pesado', 1);
        say('¡TE AGARRÓ!<small>¡apretá ESPACIO rápido para escaparte!</small><div class="bar"><i></i></div>', 99);
      }
      if (e.type === 'escape') {
        a.play('out', 1);
        say('¡TE ESCAPASTE!', 1.2);
      }
      if (e.type === 'jump' || e.type === 'hop') a.play('pick', e.type === 'hop' ? 0.15 : 0.4);
      if (e.type === 'bump') {
        a.play('golpe', 0.7);
        say('¡PUM!<small>un confite te llevó puesto</small>', 1.2);
      }
      if (e.type === 'climb') a.play('crunch', 0.4);
      if (e.type === 'fall') startFall();
      if (e.type === 'step' && e.id === 'torta') {
        a.play('round', 0.8);
        // Llegó: la mano se va y la cámara mira la torta de abajo hacia arriba.
        s.hand.phase = 'wait';
        s.hand.t = -1e9;
        arrive = { t: 0 };
        big.classList.remove('on');
        bigT = 0;
        tell('torta', () => {
          level = Math.max(level, 2);
          end('¡LLEGASTE!', 'Próxima misión: TREPAR LA TORTA. Volvé a armar a tu chizito y ponele BRAZOS.', true);
        });
      }
      if (e.type === 'eaten') {
        a.play('ko', 1);
        end('¡TE COMIERON!', s.lives <= 0 ? 'Te agarraron tres veces. Zigzagueá: la mano apunta adonde vas.' : 'No te escapaste a tiempo: apretá más rápido.');
      }
    }
  };
  /** Cartel final. Ganando, lo primero es VOLVER A ARMAR (la próxima misión pide otras piezas). */
  const end = (title: string, sub: string, won = false): void => {
    big.classList.remove('on');
    $('.end h2').textContent = title;
    $('.end p').textContent = sub;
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

  /** Se cae de la mesa: desde ahí sigue en cámara lenta (lo maneja `update`). */
  const startFall = (): void => {
    if (!s) return;
    const g = game();
    g.audio.play('caida', 1);
    // Desde donde corría (el pivote en este momento puede estar todavía en el lugar del constructor: el juego lo devuelve ahí
    // cada cuadro hasta que la aventura lo posa).
    const p = new THREE.Vector3(s.x, s.y + foot, s.z);
    const v = new THREE.Vector3(s.vx, Math.min(0, s.vy), s.vz);
    // Cuánto tarda de verdad hasta el piso; la cámara súper lenta lo estira a ~6,5 s (o a lo que dure el audio 'caida').
    const h = Math.max(0.1, p.y - (ROOM.floorY + 0.012));
    const real = (v.y + Math.sqrt(v.y * v.y + 2 * 9.8 * h)) / 9.8;
    const dur = THREE.MathUtils.clamp(g.audio.duration('caida') ?? 6.5, 3, 14);
    // Por qué borde se fue: tiene que salir por delante del faldón del mantel (sobra 1,2 cm), si no cae escondido detrás.
    const t = ROOM.table;
    const out = new THREE.Vector3(p.x > t.halfW ? 1 : p.x < -t.halfW ? -1 : 0, 0, p.x > t.halfW || p.x < -t.halfW ? 0 : 1);
    const past = out.x ? (p.x - out.x * t.halfW) * out.x : p.z - t.zFront;
    fall = { t: 0, real: 0, after: 0, scale: real / dur, p, v, y0: p.y, q0: standing(s.heading), head: new THREE.Vector3(-Math.sin(s.heading), 0, Math.cos(s.heading)), out, clear: Math.max(0, 0.045 - past), broke: false, parts: [], hidden: [] };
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
   * escarbadientes, palito de la selva, el palito del chupetín) se QUIEBRA en 2 o 3 tramos del mismo palo; algo redondo (la bola
   * del chupetín, la aceituna) estalla en cascos. Los pedazos son la MISMA malla cortada por triángulos (no piezas inventadas).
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
        for (const geo of breakGeometry(mesh.geometry)) {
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

  const start = (): void => {
    if (!mi || !model) return;
    restoreScene();
    s = createAdventure(mi, model.limbs.filter((l) => l.role === 'leg').length);
    acc = 0;
    warned = 0;
    arrive = null;
    face?.set(0);
    camYaw = s.heading;
    camInit = false;
    game().stage.camera.up.set(0, 1, 0);
    game().stage.camera.setFocalLength(20);
    $('.end').classList.remove('on');
    tell('intro', () => say('¡A CORRER!<small>la torta está al fondo, a la derecha</small>', 2));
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

  const update = (dt: number): void => {
    if (!s || !mi || !hand || !view) return;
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
    const sp = Math.hypot(s.vx, s.vz);
    const wiggle = s.phase === 'grabbed' ? Math.sin(s.frame * 0.9) * 0.35 : 0;
    let heading = s.heading + wiggle * 0.5;
    let pitch = s.legs >= 2 ? (sp / ADV.gait[2].speed) * 0.22 : s.vy > 0 ? -0.08 : 0.05;
    let roll = Math.sin(gaitPh) * 0.06 * Math.min(1, sp / 0.1) + wiggle;
    if (s.climb >= 0) {
      const p = mi.plats[s.climb];
      heading = Math.atan2(p.x - s.x, -(p.z - s.z));
      pitch = -0.12;
      roll = Math.sin(gaitPh) * 0.1;
    }
    // ── Caída de la mesa: CÁMARA SÚPER LENTA (~6,5 s hasta el piso), boca arriba y pataleando; contra el piso se rompe. ──
    if (fall) {
      fall.real += dt;
      face?.set(Math.min(1, fall.real / 0.45));
      const k = dt * (fall.broke ? 0.4 : fall.scale);
      fall.t += k;
      if (!fall.broke) {
        // El envión lo saca del borde a velocidad real (no en cámara lenta): se ve salir y recién ahí cae.
        if (fall.clear > 0) {
          const d = Math.min(fall.clear, dt * 0.15);
          fall.p.addScaledVector(fall.out, d);
          fall.clear -= d;
        }
        fall.v.y -= 9.8 * k;
        fall.p.addScaledVector(fall.v, k);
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
          p.v.y -= 9.8 * k;
          p.o.position.addScaledVector(p.v, k);
          if (p.o.position.y < ROOM.floorY + 0.004) {
            p.o.position.y = ROOM.floorY + 0.004;
            p.v.set(p.v.x * 0.5, Math.abs(p.v.y) * 0.3, p.v.z * 0.5);
            p.w.multiplyScalar(0.6);
          }
          p.o.rotateX(p.w.x * k);
          p.o.rotateY(p.w.y * k);
          p.o.rotateZ(p.w.z * k);
        }
        if (fall.after > 1.8 && !$('.end').classList.contains('on')) end('¡TE PARTISTE!', 'Te caíste de la mesa y te hiciste pedazos. Fuera de la mesa no hay piso: hay que empezar de nuevo.');
      }
      // El cuerpo (sin las piezas, si ya se partió) queda donde cayó: si no se lo posa, el juego lo devuelve al constructor.
      g.pivot.position.copy(fall.p);
      g.pivot.updateMatrixWorld(true);
      if (!fall.broke) view.limbs!(limbPose(dt));
      // Se parte DESPUÉS de posar el cuerpo: las piezas se sueltan desde donde están de verdad.
      if (fall.hit && !fall.broke) shatter();
    } else {
      g.pivot.quaternion.copy(standing(heading, roll, pitch));
      const crouch = s.squat > 0 ? 1 : s.land / ADV.landFrames;
      g.pivot.position.set(s.x, s.y + foot - crouch * 0.006 + (s.legs >= 2 ? Math.abs(Math.sin(gaitPh)) * 0.003 * Math.min(1, sp / 0.1) : 0), s.z);
      g.pivot.updateMatrixWorld(true);
      view.limbs!(limbPose(dt));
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
    // ── La mano y su sombra con forma de mano. ──
    const H = s.hand;
    const sec = H.t / 60;
    const shown = H.phase !== 'wait' && !fall;
    hand.root.visible = shown;
    hand.root.position.set(H.x, H.base + H.h + tall * 0.9 + (H.phase === 'warn' ? ADV.hand.top + 0.25 * (1 - Math.min(1, sec / ADV.hand.warn)) : 0), H.z - 0.012);
    hand.setCurl(H.phase === 'close' ? H.curl : H.phase === 'up' ? 1 : 0);
    const k = H.phase === 'warn' ? Math.min(1, sec / ADV.hand.warn) : H.phase === 'down' || H.phase === 'close' ? 1 : H.phase === 'up' && s.phase !== 'grabbed' ? 1 - Math.min(1, sec / ADV.hand.up) : 0;
    (shadow!.material as THREE.MeshBasicMaterial).opacity = shown ? 0.1 + 0.55 * k : 0;
    shadow!.scale.setScalar(H.phase === 'warn' ? 0.11 - 0.04 * k : 0.07 + (H.h / ADV.hand.top) * 0.04);
    shadow!.position.set(H.x, H.base + 0.0015, H.z + 0.01);
    myBlob!.position.set(s.x, Math.max(0, s.y - 0.001) + 0.0012, s.z);
    myBlob!.visible = s.climb < 0 && !fall;
    (myBlob!.material as THREE.MeshBasicMaterial).opacity = 0.4;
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
    // ── Cámara: BAJA detrás del chizito; en la historia, de frente; al llegar, mirando la torta hacia arriba; cayendo, cenital. ──
    const front = !!story && !story.back && !arrive;
    let dy = heading - camYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    camYaw += dy * Math.min(1, dt * (s.climb >= 0 ? 2 : 4));
    const f = new THREE.Vector3(Math.sin(camYaw), 0, -Math.cos(camYaw));
    const climbing = s.climb >= 0;
    const cam = g.stage.camera;
    let tp: THREE.Vector3;
    let tl: THREE.Vector3;
    if (fall) {
      // PLANO CENITAL que CAE CON ÉL: arriba, mirando derecho hacia abajo, con su cabeza arriba del cuadro (la mesa se va por
      // arriba). La cámara cae apenas más lenta (se va viendo el piso que se acerca) y frena antes: él sigue y se parte.
      const prog = THREE.MathUtils.clamp((fall.y0 - fall.p.y) / (fall.y0 - ROOM.floorY), 0, 1);
      tl = fall.p.clone();
      tp = fall.broke ? camPos.clone() : new THREE.Vector3(fall.p.x, Math.max(fall.p.y + 0.11 + 0.1 * prog, ROOM.floorY + 0.3), fall.p.z);
    } else if (arrive) {
      // Llegó: la cámara se aleja hacia atrás y sube la mirada por la torta (lente más abierto: se ve lo altísima que es).
      arrive.t += dt;
      const k2 = THREE.MathUtils.smoothstep(arrive.t, 0, 3);
      const away = new THREE.Vector3(s.x - CAKE.x, 0, s.z - CAKE.z).normalize();
      tp = new THREE.Vector3(s.x, s.y + 0.03, s.z).addScaledVector(away, 0.14 + 0.36 * k2);
      tl = new THREE.Vector3(s.x, s.y + 0.03, s.z).lerp(new THREE.Vector3(CAKE.x, cakeTop * 0.62, CAKE.z), k2);
      cam.setFocalLength(20 - 6 * k2);
    } else if (front) {
      tp = new THREE.Vector3(s.x, s.y + tall * 0.6, s.z).addScaledVector(f, 0.15).add(new THREE.Vector3(0, 0.012, 0));
      tl = new THREE.Vector3(s.x, s.y + tall * 0.55, s.z);
    } else {
      tp = new THREE.Vector3(s.x, s.y + (climbing ? 0.07 : 0.034), s.z).addScaledVector(f, climbing ? -0.2 : -0.14);
      tl = new THREE.Vector3(s.x, s.y + (climbing ? 0.05 : 0.03), s.z).addScaledVector(f, climbing ? 0 : 0.22);
    }
    if (!fall) for (const p of mi.plats) {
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
    const a = 1 - Math.exp(-dt * (fall ? 10 : front || arrive ? 3 : 6));
    camPos.lerp(tp, a);
    camLook.lerp(tl, a);
    // Cayendo, "arriba" del cuadro pasa a ser hacia donde quedó la cabeza (si no, mirando derecho abajo la imagen gira sola).
    if (fall) cam.up.copy(UP).lerp(fall.head, THREE.MathUtils.smoothstep(fall.real, 0, 0.7)).normalize();
    cam.position.copy(camPos);
    cam.lookAt(camLook);
    cam.updateMatrixWorld();
    g.stage.focusTarget.copy(fall || front ? camLook : arrive ? new THREE.Vector3(s.x, s.y + 0.02, s.z) : new THREE.Vector3(s.x, s.y + 0.02, s.z).addScaledVector(f, 0.12));
    ui.classList.toggle('cine', !!fall || !!arrive);
    // ── HUD ──
    ui.querySelectorAll('.lives i').forEach((el, i) => el.classList.toggle('off', i >= s!.lives));
    const t = Math.floor(s.frame / 60);
    $('.clock').firstChild!.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (s.phase === 'grabbed') {
      const bar = ui.querySelector<HTMLElement>('.bar i');
      if (bar) bar.style.width = `${Math.min(100, (s.mash / ADV.mashNeed) * 100)}%`;
    }
    if (bigT > 0 && s.phase !== 'grabbed' && (bigT -= dt) <= 0) big.classList.remove('on');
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
  // Cartel de MISIÓN en el constructor y el botón ¡A CORRER! (late cuando ya está armado). Las extremidades se recuentan
  // sólo cuando cambia la construcción (resolverla cuesta).
  let sig = '';
  let counts = { legs: 0, arms: 0 };
  window.setInterval(() => {
    btn.hidden = open || (document.getElementById('cf-btn')?.hidden ?? true);
    card.hidden = btn.hidden;
    if (btn.hidden) return;
    const g = game();
    const now = [...g.construction.nodes.values()].map((n) => `${n.data.id}:${n.data.depth.toFixed(3)}`).join('|');
    if (now !== sig) {
      sig = now;
      const need = adventureNeeds(g, pieces);
      counts = { legs: need.legs, arms: need.arms };
    }
    const m = MISSIONS[Math.min(level, MISSIONS.length) - 1];
    const have = Math.min(2, m.role === 'leg' ? counts.legs : counts.arms);
    const html = `<b class="t">MISIÓN ${m.n}</b><h3>${m.title}</h3><p>${m.text}</p><div class="chk${have >= 2 ? ' ok' : ''}"><i></i><span>${m.need}</span><em>${have}/2</em></div>`;
    if (card.innerHTML !== html) card.innerHTML = html;
    btn.textContent = level > 1 ? 'CORRER DE NUEVO' : '¡A CORRER!';
    btn.classList.toggle('ready', counts.legs >= 2 && level === 1);
  }, 250);

  const controller = {
    btn,
    open(): void {
      const g = game();
      if (open || g.rig.inIntro) return;
      const need = adventureNeeds(g, pieces);
      if (need.why || !need.model) return;
      model = need.model;
      for (let k = 0; k < 2; k++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      const cam = g.stage.camera;
      const fightOnly = g.stage.scene.getObjectByName('solo-pelea');
      saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), focal: cam.getFocalLength(), enabled: g.interaction.enabled, shadow: g.contactShadow?.decal.visible ?? false, band: g.stage.dof.focusBand, fightOnly: fightOnly?.visible ?? false };
      g.interaction.enabled = false;
      g.interaction.hideFront();
      if (g.contactShadow) g.contactShadow.decal.visible = false;
      if (fightOnly) fightOnly.visible = true;
      // Las articulaciones de la pelea (cada extremidad gira en su punto de clavado). Al cerrar, `dispose` devuelve todo.
      view = creatureView(g.construction, g.pivot, model, g.stage.renderer);
      g.pivot.position.set(0, 0, 0);
      g.pivot.quaternion.copy(standing(0));
      g.pivot.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g.pivot);
      foot = -bb.min.y;
      tall = bb.max.y - bb.min.y;
      const scene = g.stage.scene;
      objs = [];
      const { plats, puddles } = scenePlats(scene, g.pivot, objs);
      cakeTop = new THREE.Box3().setFromObject(scene.getObjectByName('torta')!).max.y;
      const t = ROOM.table;
      const sx = -t.halfW + 0.25;
      const sz = t.zFront - 0.15;
      mi = {
        id: 'correr-a-la-torta',
        start: { x: sx, z: sz, heading: Math.atan2(CAKE.x - sx, -(CAKE.z - sz)) },
        bounds: { x0: -t.halfW, x1: t.halfW, z0: t.zBack, z1: t.zFront },
        plats,
        puddles,
        lanes: Array.from({ length: 9 }, (_, i) => ({ z: t.zFront - 0.3 - i * ((t.zFront - t.zBack - 0.5) / 8), x0: -t.halfW, x1: t.halfW })),
        steps: [{ kind: 'goto', id: 'torta', x: CAKE.x, z: CAKE.z, r: CAKE.r + 0.02 }],
        seed: 7,
      };
      // La cara preocupada se arma ahora (mientras se lee la historia), no en plena caída.
      face = worriedFace(g.construction);
      hand = buildHand();
      scene.add(hand.root);
      shadow = buildHandShadow();
      myBlob = buildHandShadow();
      (myBlob.material as THREE.MeshBasicMaterial).alphaMap = blobTex();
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
      scene.add(shadow, myBlob, goalRing);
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
      for (const m of [shadow, myBlob, goalRing, ...confMeshes]) {
        if (!m) continue;
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      hand = shadow = myBlob = goalRing = null;
      confMeshes = [];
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
    },
    state: () => s,
    mission: () => mi,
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
  // Sin dos piernas no se corre: se avisa qué falta.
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

let blob: THREE.Texture | null = null;
/** Sombrita redonda difusa (la del chizito, la franja de la mano que barre). */
function blobTex(): THREE.Texture {
  if (blob) return blob;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  return (blob = new THREE.CanvasTexture(c));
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
