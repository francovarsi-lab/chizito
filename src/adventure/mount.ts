/**
 * Modo AVENTURA "¡QUE NO TE COMAN!" (A2): botón AVENTURA. Tu chizito armado (sus mallas reales) baja a la mesa GIGANTE de la
 * fiesta, con la cámara BAJA detrás de él. Para jugar necesita CARA (ketchup), BRAZOS y PIERNAS: camina moviendo las piernas
 * (las mismas articulaciones de la pelea, `FighterView.limbs`), trepa con los brazos y agarra LA VELA con la mano.
 * Misión: cruzar la mesa, trepar la torta de tres pisos, robar la vela y llevarla al bowl de los chizitos (ver `STORY`).
 * Si se cae de la mesa: cámara lenta desde arriba, revoleando las extremidades, y contra el piso SE PARTE (las piezas se
 * separan). Se vuelve a empezar. Motor en `engine.ts` (puro); acá: escena, cámara, historia, manos, HUD y teclado.
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import { fighterFromSnapshot, type FighterModel } from '../creature/fight/fighter';
import { creatureView, type FighterView } from '../creature/fight/render';
import { qAxis, type Q } from '../creature/fight/quat';
import { resolveSnapshot } from '../creature/resolve';
import { ALL_DEFINITIONS } from '../pieces/definitions';
import { PieceRegistry } from '../pieces/PieceRegistry';
import { BUILDER_FACE, DEFAULT_COMBAT_UP } from '../model/Construction';
import { ROOM } from '../render/Room';
import { ADV, createAdventure, stepAdventure, type AdvInput, type AdvState, type Mission, type Plat } from './engine';
import { buildHand, buildHandShadow, type HandView } from './hand3d';

/**
 * LA HISTORIA (provisoria, para que Franco elija). La luz NO es el tema (la fiesta está iluminada): el fuego es el de una VELA DE
 * CUMPLEAÑOS, que cumple deseos. X (lo que parece): llevarles la vela a los chizitos del bowl para que pidan "que no nos coman".
 * Y (la traición): el deseo es para uno solo; tu chizito los TUESTA con la vela para que las manos vayan a ellos y no a él.
 */
const STORY: Record<string, { lines: string[]; goal?: string; back?: boolean }> = {
  intro: {
    lines: [
      'En el bowl, los chizitos tiemblan: cada tanto baja una MANO y se lleva a uno a la boca de un nene.',
      'Dicen que si un chizito sopla una VELA DE CUMPLEAÑOS, se le cumple un deseo. Y ellos tienen uno: “que ningún nene nos coma nunca”.',
      '“Yo se las traigo”, dice tu chizito. La torta está del otro lado de la mesa. Lejísimos.',
    ],
    goal: 'Cruzá la mesa hasta la TORTA (al fondo, a la derecha)',
  },
  torta: { back: true, lines: ['¡La torta! Es altísima. Trepá por la crema: mantené ↑ contra la pared de cada piso.'], goal: 'Trepá la torta y agarrá LA VELA de arriba' },
  vela: {
    lines: ['Tu chizito arranca LA VELA con la mano. Todavía está prendida.', '¡Los nenes te vieron! Ahora las manos bajan más seguido.'],
    goal: 'Llevá la vela al BOWL de los chizitos',
  },
  bowl: {
    lines: [
      '“¡Volviste! ¡Rápido, la vela! ¡Pidamos el deseo todos juntos!”',
      '“¿Todos juntos?” Tu chizito sonríe. “El deseo es para UNO solo. Y yo ya pedí el mío.”',
      '“Las manos siempre van a lo que huele más rico… y NADA huele más rico que un chizito TOSTADITO.”',
    ],
  },
};
const ENDING = { title: '¡QUE NO TE COMAN!', sub: '…A VOS. Todas las manos fueron al bowl. Tu chizito, solo y a salvo, sopla la vela.' };

const css = `
#adv-btn{position:fixed;right:22px;bottom:96px;z-index:41;display:flex;align-items:center;gap:8px;border:0;border-radius:18px;padding:12px 22px 11px 18px;cursor:pointer;font:400 20px/1 "Bungee",Impact,sans-serif;letter-spacing:.03em;color:#fff;background:linear-gradient(#ff4d3d,#e2231a);box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024;transition:transform .12s}
#adv-btn:hover{transform:translateY(-3px) scale(1.03)}#adv-btn[hidden]{display:none}
#cf-nag{bottom:164px!important}
body.adv #cf-btn,body.adv #cf-vs,body.adv #rk-btn,body.adv #adv-btn,body.adv #help,body.adv #cf-nag,body.adv #info{display:none!important}
#adv{position:fixed;inset:0;z-index:45;pointer-events:none;display:none;font:800 16px/1.2 "Baloo 2",Nunito,sans-serif;color:#fff}
#adv.on{display:block}
#adv .top{position:absolute;left:0;right:0;top:16px;display:flex;justify-content:space-between;align-items:flex-start;padding:0 22px}
#adv .lives{display:flex;gap:6px;align-items:center}#adv .lives i{width:16px;height:34px;border-radius:9px;background:#f6cb43;box-shadow:0 0 0 2px #0d1024,inset -3px -4px 0 #d9a22c;transition:opacity .3s,transform .3s}
#adv .lives i.off{opacity:.18;transform:scale(.8)}#adv .lives b{margin-left:8px;font-size:22px;opacity:0;transition:opacity .3s}#adv .lives b.on{opacity:1}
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
function scenePlats(scene: THREE.Scene, skip: THREE.Object3D): { plats: Plat[]; puddles: { x: number; z: number; r: number }[] } {
  const plats: Plat[] = [];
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

/** Requisitos para la aventura: cara (ketchup), al menos un brazo y una pierna. Devuelve el aviso o null si puede jugar. */
export function adventureNeeds(g: Game, pieces: PieceRegistry): { why: string | null; model: FighterModel | null } {
  const face = [...g.construction.nodes.values()].some((n) => n.data.type === 'ketchup');
  let model: FighterModel | null = null;
  try {
    model = fighterFromSnapshot(resolveSnapshot({ construction: g.construction, pieces, orientation: { front: [...BUILDER_FACE], up: [...DEFAULT_COMBAT_UP] } }));
  } catch {
    model = null;
  }
  const arms = model?.limbs.filter((l) => l.role === 'arm').length ?? 0;
  const legs = model?.limbs.filter((l) => l.role === 'leg').length ?? 0;
  const miss = [!face && 'una CARA (ketchup)', !arms && 'BRAZOS (palitos en el medio)', !legs && 'PIERNAS (palitos abajo)'].filter(Boolean);
  return { why: miss.length ? `Para la aventura tu chizito necesita ${miss.join(', ')}.` : null, model };
}

export function mountAdventure(game: () => Game): { btn: HTMLButtonElement; open(): void; close(): void; state(): AdvState | null; step(n: number, inp: AdvInput): void } {
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const pieces = new PieceRegistry();
  ALL_DEFINITIONS.forEach((d) => pieces.register(d));
  const btn = document.createElement('button');
  btn.id = 'adv-btn';
  btn.textContent = 'AVENTURA';
  btn.title = '¡Que no te coman! Robale una vela a la torta';
  const ui = document.createElement('div');
  ui.id = 'adv';
  ui.innerHTML = `<div class="top"><div class="lives"><i></i><i></i><i></i><b title="la vela">🕯️</b></div><div class="goal"><b>MISIÓN</b><span></span></div><div class="clock">0:00<small></small></div></div>
<div class="big"></div><div class="story"><span></span><small>ESPACIO PARA SEGUIR</small></div>
<div class="keys">← → girar · ↑ caminar (contra la torta: trepar) · ↓ atrás · ESPACIO saltar · Esc salir</div>
<div class="end"><div class="card"><h2></h2><p></p><button data-a="again">EMPEZAR DE NUEVO</button><button class="alt" data-a="exit">VOLVER A ARMAR</button></div></div>`;
  document.body.append(btn, ui);
  const $ = <T extends HTMLElement>(s: string): T => ui.querySelector(s) as T;
  const big = $('.big');
  const storyEl = $('.story');

  let open = false;
  let s: AdvState | null = null;
  let mi: Mission | null = null;
  let model: FighterModel | null = null;
  let view: FighterView | null = null;
  let hand: HandView | null = null;
  let sweeper: HandView | null = null;
  let shadow: THREE.Mesh | null = null;
  let strip: THREE.Mesh | null = null;
  let myBlob: THREE.Mesh | null = null;
  let goalRing: THREE.Mesh | null = null;
  let candle: THREE.Object3D | null = null;
  let confMeshes: THREE.Mesh[] = [];
  let extraHands: HandView[] = [];
  let saved: { pos: THREE.Vector3; quat: THREE.Quaternion; focal: number; enabled: boolean; shadow: boolean; band: number; fightOnly: boolean } | null = null;
  let foot = 0;
  let tall = 0.05;
  let acc = 0;
  let bigT = 0;
  let warned = 0;
  let story: { lines: string[]; back?: boolean; then?: () => void } | null = null;
  let finale: { t: number } | null = null;
  /** Caída de la mesa: cámara lenta hasta el piso y, al golpear, las piezas se separan. */
  let fall: { t: number; hit?: boolean; p: THREE.Vector3; v: THREE.Vector3; spin: THREE.Vector3; rot: THREE.Euler; broke: boolean; parts: { o: THREE.Object3D; parent: THREE.Object3D; m: THREE.Matrix4; v: THREE.Vector3; w: THREE.Vector3 }[] } | null = null;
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

  /** Brazo que lleva la vela: el primero. */
  const holder = (): number => model?.limbs.findIndex((l) => l.role === 'arm') ?? -1;

  /** Pose de cada extremidad según lo que hace: caminar (piernas alternadas, brazos al revés), saltitos, trepar, la vela, caer. */
  const limbPose = (dt: number): Q[] => {
    if (!model || !s) return [];
    const sp = Math.hypot(s.vx, s.vz);
    const climbing = s.climb >= 0;
    gaitPh += dt * (climbing ? 6 : 4 + sp * 40);
    const walk = s.vy === 0 ? Math.min(1, sp / 0.1) : 0;
    let legI = 0;
    let armI = 0;
    const hold = s.carrying ? holder() : -1;
    return model.limbs.map((l, k) => {
      const d = l.dir;
      if (fall) {
        // Revolea todo mientras cae.
        const w = Math.sin(fall.t * 22 + k * 1.7) * 1.1;
        return toward(d, k % 2 ? U3 : F3, w);
      }
      if (l.role === 'leg') {
        const side = legI++ % 2 ? -1 : 1;
        if (climbing) return toward(d, F3, 0.35 * Math.sin(gaitPh + side * 1.6));
        if (s!.legs === 1) return toward(d, F3, s!.vy > 0 ? -0.5 : 0.35);
        if (s!.y > 0.001 && s!.vy !== 0) return toward(d, F3, side * 0.4);
        return toward(d, F3, side * 0.65 * walk * Math.sin(gaitPh));
      }
      const side = armI++ % 2 ? -1 : 1;
      if (k === hold) return toward(d, U3, 1.15);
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
      if (e.type === 'sweepWarn') say('¡VIENE UNA MANO DE COSTADO!<small>saltala con ESPACIO</small>', 1.2);
      if (e.type === 'swept') {
        a.play('golpe-pesado', 0.9);
        say('¡PAF!', 0.8);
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
      if (e.type === 'step') {
        a.play('round', 0.8);
        if (e.id === 'vela') pickCandle();
        tell(e.id, e.id === 'bowl' ? startFinale : undefined);
      }
      if (e.type === 'eaten') {
        a.play('ko', 1);
        end('¡TE COMIERON!', s.lives <= 0 ? 'Te agarraron tres veces. Zigzagueá: la mano apunta adonde vas.' : 'No te escapaste a tiempo: apretá más rápido.');
      }
    }
  };
  const end = (title: string, sub: string): void => {
    big.classList.remove('on');
    $('.end h2').textContent = title;
    $('.end p').textContent = sub;
    $('.end').classList.add('on');
  };
  ui.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a;
    if (a === 'again') start();
    if (a === 'exit') controller.close();
  });

  /** LA vela de la torta pasa a la MANO del chizito (punta libre de su primer brazo); la de la torta se esconde. */
  const pickCandle = (): void => {
    const g = game();
    const v = g.stage.scene.getObjectByName('vela');
    const k = holder();
    const node = model && k >= 0 ? g.construction.get(model.limbs[k].id) : undefined;
    if (!v || candle || !node) return;
    v.visible = false;
    candle = v.clone();
    candle.visible = true;
    // Punta libre de la vara: lo más alto de su propia malla en su marco 'tip' (+Y hacia afuera).
    const mesh = node.object.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh | undefined;
    mesh?.geometry.computeBoundingBox();
    const tipY = mesh?.geometry.boundingBox ? mesh.geometry.boundingBox.max.y * mesh.scale.y : 0.03;
    candle.userData.tip = new THREE.Vector3(0, tipY * 0.92, 0);
    node.object.add(candle);
  };
  /** La vela queda derecha en el mundo (como agarrada), en la punta del brazo. */
  const holdCandle = (): void => {
    if (!candle?.parent) return;
    const parent = candle.parent;
    parent.updateWorldMatrix(true, false);
    const pq = parent.getWorldQuaternion(new THREE.Quaternion());
    candle.quaternion.copy(pq.invert());
    const tip = candle.userData.tip as THREE.Vector3;
    const ws = parent.getWorldScale(new THREE.Vector3()).x || 1;
    candle.scale.setScalar(0.7 / ws);
    candle.position.copy(tip);
    // El grupo de la vela tiene su origen en la torta: se compensa la altura de su primer hijo (la vela) para que la base quede en la mano.
    const c0 = candle.children[0];
    if (c0) candle.position.add(new THREE.Vector3(-c0.position.x, -c0.position.y + 0.02, -c0.position.z).applyQuaternion(candle.quaternion).multiplyScalar(0.7 / ws));
  };

  /** Se cae de la mesa: desde ahí sigue en cámara lenta (lo maneja `update`). */
  const startFall = (): void => {
    if (!s) return;
    game().audio.play('zumbido', 0.8);
    fall = { t: 0, p: new THREE.Vector3(s.x, s.y, s.z), v: new THREE.Vector3(s.vx, Math.min(0, s.vy), s.vz), spin: new THREE.Vector3(2.2, 0.8, 1.4), rot: new THREE.Euler(), broke: false, parts: [] };
    say('¡NOOO!', 1.5);
  };
  /** Contra el piso: cada pieza se separa con su propio envión. */
  const shatter = (): void => {
    if (!fall) return;
    const g = game();
    g.audio.play('ko', 1);
    g.audio.play('crack', 1);
    g.stage.renderer.localClippingEnabled = false;
    const scene = g.stage.scene;
    const root = g.construction.root;
    for (const node of g.construction.nodes.values()) {
      if (node === root || !node.object.parent) continue;
      const o = node.object;
      fall.parts.push({ o, parent: o.parent!, m: o.matrix.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.35, (Math.random() - 0.5) * 0.6), w: new THREE.Vector3(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5) });
      scene.attach(o);
    }
    fall.broke = true;
    say('¡CRAC!', 1.2);
  };
  /** Vuelve a juntar las piezas (empezar de nuevo o salir). */
  const unshatter = (): void => {
    if (!fall) return;
    for (const p of [...fall.parts].reverse()) {
      p.parent.add(p.o);
      p.m.decompose(p.o.position, p.o.quaternion, p.o.scale);
    }
    fall.parts = [];
    game().stage.renderer.localClippingEnabled = true;
    fall = null;
  };

  /** El final: el bowl de chizitos se tuesta (se oscurecen) y todas las manos van hacia ahí. */
  const startFinale = (): void => {
    finale = { t: 0 };
    const g = game();
    const bowl = g.stage.scene.getObjectByName('hinchada');
    if (!bowl) return;
    bowl.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!(o as THREE.Mesh).isMesh || !m?.color || o.userData.advTint) return;
      const hsl = { h: 0, s: 0, l: 0 };
      m.color.getHSL(hsl);
      if (hsl.h < 0.08 || hsl.h > 0.18 || hsl.s < 0.4) return;
      (o as THREE.Mesh).material = m.clone();
      o.userData.advTint = m;
    });
    const b = new THREE.Box3().setFromObject(bowl);
    const c = b.getCenter(new THREE.Vector3());
    for (let i = 0; i < 3; i++) {
      const h = buildHand();
      const a = (i / 3) * Math.PI * 2;
      h.root.position.set(c.x + Math.cos(a) * 0.05, 0.6, c.z + Math.sin(a) * 0.05);
      h.root.rotation.y = a * 0.4;
      h.root.userData.target = new THREE.Vector3(c.x + Math.cos(a) * 0.03, b.max.y + 0.01, c.z + Math.sin(a) * 0.03);
      g.stage.scene.add(h.root);
      extraHands.push(h);
    }
  };

  const start = (): void => {
    if (!mi || !model) return;
    restoreScene();
    s = createAdventure(mi, model.limbs.filter((l) => l.role === 'leg').length);
    acc = 0;
    warned = 0;
    finale = null;
    camYaw = s.heading;
    camInit = false;
    $('.end').classList.remove('on');
    tell('intro', () => say(`¡A LA MESA!<small>${s!.legs === 1 ? 'una pierna: andás a saltitos' : 'dos piernas: corrés'}</small>`, 2));
  };
  /** Deja todo como estaba: piezas juntas, vela en la torta, chizitos sin tostar, sin manos de más. */
  const restoreScene = (): void => {
    const g = game();
    unshatter();
    const v = g.stage.scene.getObjectByName('vela');
    if (v) v.visible = true;
    candle?.removeFromParent();
    candle = null;
    extraHands.forEach((h) => h.dispose());
    extraHands = [];
    g.stage.scene.getObjectByName('hinchada')?.traverse((o) => {
      const orig = o.userData.advTint as THREE.Material | undefined;
      if (orig) {
        ((o as THREE.Mesh).material as THREE.Material).dispose();
        (o as THREE.Mesh).material = orig;
        delete o.userData.advTint;
      }
    });
  };

  const update = (dt: number): void => {
    if (!s || !mi || !hand || !view) return;
    const g = game();
    if (!story && !finale && !fall) {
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
    // ── Caída de la mesa (cámara lenta ×0,35) y contra el piso, se parte. ──
    if (fall) {
      const k = dt * 0.35;
      fall.t += k;
      if (!fall.broke) {
        fall.v.y -= 9.8 * k;
        fall.p.addScaledVector(fall.v, k);
        fall.rot.x += fall.spin.x * k;
        fall.rot.z += fall.spin.z * k;
        if (fall.p.y + foot * 0.4 <= ROOM.floorY) {
          fall.p.y = ROOM.floorY - foot * 0.55;
          fall.hit = true;
        }
      } else {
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
        if (fall.t > 1.3 && !$('.end').classList.contains('on')) end('¡TE PARTISTE!', 'Te caíste de la mesa y te hiciste pedazos. Fuera de la mesa no hay piso: hay que empezar de nuevo.');
      }
      // El cuerpo (sin las piezas, si ya se partió) queda donde cayó: si no se lo posa, el juego lo devuelve al constructor.
      g.pivot.quaternion.copy(standing(heading, fall.broke ? 1.4 : fall.rot.z, fall.broke ? 0.3 : fall.rot.x));
      g.pivot.position.set(fall.p.x, fall.p.y + foot, fall.p.z);
      g.pivot.updateMatrixWorld(true);
      if (!fall.broke) view.limbs!(limbPose(dt));
      // Se parte DESPUÉS de posar el cuerpo: las piezas se sueltan desde donde están de verdad.
      if (fall.hit && !fall.broke) shatter();
    } else {
      g.pivot.quaternion.copy(standing(heading, roll, pitch));
      g.pivot.position.set(s.x, s.y + foot + (s.legs >= 2 ? Math.abs(Math.sin(gaitPh)) * 0.003 * Math.min(1, sp / 0.1) : 0), s.z);
      g.pivot.updateMatrixWorld(true);
      view.limbs!(limbPose(dt));
    }
    holdCandle();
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
    // ── La mano que barre: franja de sombra y la mano de canto pasando a ras de la mesa. ──
    const W = s.sweep;
    strip!.visible = W.phase === 'warn' || W.phase === 'go';
    strip!.position.set((mi.bounds.x0 + mi.bounds.x1) / 2, 0.0014, W.z);
    (strip!.material as THREE.MeshBasicMaterial).opacity = W.phase === 'warn' ? 0.12 + 0.3 * Math.min(1, W.t / (ADV.sweep.warn * 60)) : 0.35;
    sweeper!.root.visible = W.phase === 'go';
    sweeper!.root.position.set(W.x, 0.012, W.z);
    sweeper!.root.rotation.set(0, W.dir > 0 ? Math.PI / 2 : -Math.PI / 2, W.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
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
    // ── Cámara: BAJA detrás del chizito; en la historia, de frente; cayendo, desde arriba siguiéndolo. ──
    const front = (!!story && !story.back) || !!finale;
    let dy = heading - camYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    camYaw += dy * Math.min(1, dt * (s.climb >= 0 ? 2 : 4));
    const f = new THREE.Vector3(Math.sin(camYaw), 0, -Math.cos(camYaw));
    const climbing = s.climb >= 0;
    let tp: THREE.Vector3;
    let tl: THREE.Vector3;
    if (fall) {
      const at = fall.broke ? new THREE.Vector3(fall.p.x, ROOM.floorY, fall.p.z) : fall.p.clone().add(new THREE.Vector3(0, foot, 0));
      tp = at.clone().add(new THREE.Vector3(0.06, fall.broke ? 0.26 : 0.2, 0.1));
      tl = at;
    } else if (front) {
      tp = new THREE.Vector3(s.x, s.y + tall * 0.6, s.z).addScaledVector(f, 0.15).add(new THREE.Vector3(0, 0.012, 0));
      tl = new THREE.Vector3(s.x, s.y + tall * 0.55, s.z);
    } else {
      tp = new THREE.Vector3(s.x, s.y + (climbing ? 0.07 : 0.034), s.z).addScaledVector(f, climbing ? -0.2 : -0.14);
      tl = new THREE.Vector3(s.x, s.y + (climbing ? 0.05 : 0.03), s.z).addScaledVector(f, climbing ? 0 : 0.22);
    }
    if (finale) {
      const bowl = g.stage.scene.getObjectByName('hinchada');
      if (bowl) {
        const c = new THREE.Box3().setFromObject(bowl).getCenter(new THREE.Vector3());
        tl.lerp(c, Math.min(1, finale.t / 2));
        tp.lerp(new THREE.Vector3(s.x, s.y + 0.08, s.z).addScaledVector(f, -0.18), Math.min(1, finale.t / 2));
      }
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
    const a = 1 - Math.exp(-dt * (fall ? 14 : front ? 3 : 6));
    camPos.lerp(tp, a);
    camLook.lerp(tl, a);
    const cam = g.stage.camera;
    cam.position.copy(camPos);
    cam.lookAt(camLook);
    cam.updateMatrixWorld();
    g.stage.focusTarget.copy(fall || front ? tl : new THREE.Vector3(s.x, s.y + 0.02, s.z).addScaledVector(f, 0.12));
    // ── El final: las manos bajan al bowl de chizitos tostados. ──
    if (finale) {
      finale.t += dt;
      const toast = Math.min(1, finale.t / 2.5);
      g.stage.scene.getObjectByName('hinchada')?.traverse((o) => {
        if (!o.userData.advTint) return;
        ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).color.copy((o.userData.advTint as THREE.MeshStandardMaterial).color).lerp(TOASTED, toast);
      });
      extraHands.forEach((h, i) => {
        const tgt = h.root.userData.target as THREE.Vector3;
        const kk = Math.min(1, Math.max(0, (finale!.t - 2 - i * 0.5) / 0.6));
        h.root.position.y = 0.6 + (tgt.y + 0.03 - 0.6) * kk * kk;
        h.setCurl(kk >= 1 ? Math.min(1, (finale!.t - 2.6 - i * 0.5) * 4) : 0);
      });
      if (finale.t > 5 && !$('.end').classList.contains('on')) {
        g.audio.play('ko', 0.8);
        end(ENDING.title, `${ENDING.sub} (${(s.frame / 60).toFixed(0)} s, ${s.grabs} agarrones)`);
      }
    }
    // ── HUD ──
    ui.querySelectorAll('.lives i').forEach((el, i) => el.classList.toggle('off', i >= s!.lives));
    $('.lives b').classList.toggle('on', s.carrying);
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
  window.setInterval(() => {
    btn.hidden = open || (document.getElementById('cf-btn')?.hidden ?? true);
  }, 200);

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
      const { plats, puddles } = scenePlats(scene, g.pivot);
      const cakeObj = scene.getObjectByName('torta')!;
      const cb = new THREE.Box3().setFromObject(cakeObj);
      const cc = cb.getCenter(new THREE.Vector3());
      const topY = Math.max(...plats.filter((p) => p.climb && Math.hypot(p.x - cc.x, p.z - cc.z) < 0.02).map((p) => p.top));
      const bowl = scene.getObjectByName('hinchada');
      const bc = bowl ? new THREE.Box3().setFromObject(bowl) : null;
      const t = ROOM.table;
      const sx = -t.halfW + 0.25;
      const sz = t.zFront - 0.15;
      mi = {
        id: 'robar-la-vela',
        start: { x: sx, z: sz, heading: Math.atan2(cc.x - sx, -(cc.z - sz)) },
        bounds: { x0: -t.halfW, x1: t.halfW, z0: t.zBack, z1: t.zFront },
        plats,
        puddles,
        lanes: Array.from({ length: 9 }, (_, i) => ({ z: t.zFront - 0.3 - i * ((t.zFront - t.zBack - 0.5) / 8), x0: -t.halfW, x1: t.halfW })),
        steps: [
          { kind: 'goto', id: 'torta', x: cc.x, z: cc.z, r: (cb.max.x - cb.min.x) / 2 },
          { kind: 'take', id: 'vela', x: cc.x, z: cc.z, r: 0.03, y: topY },
          bc ? { kind: 'goto', id: 'bowl', x: (bc.min.x + bc.max.x) / 2, z: (bc.min.z + bc.max.z) / 2, r: (bc.max.x - bc.min.x) / 2 + 0.01 } : { kind: 'goto', id: 'bowl', x: -0.2, z: -0.35, r: 0.08 },
        ],
        seed: 7,
      };
      hand = buildHand();
      sweeper = buildHand();
      scene.add(hand.root, sweeper.root);
      shadow = buildHandShadow();
      myBlob = buildHandShadow();
      (myBlob.material as THREE.MeshBasicMaterial).alphaMap = blobTex();
      myBlob.scale.setScalar(0.016);
      strip = new THREE.Mesh(new THREE.PlaneGeometry(t.halfW * 2, 0.07), new THREE.MeshBasicMaterial({ color: '#1b1030', alphaMap: blobTex(), transparent: true, depthWrite: false, opacity: 0 }));
      strip.rotation.x = -Math.PI / 2;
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
      scene.add(shadow, myBlob, goalRing, strip);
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
      view?.dispose();
      view = null;
      hand?.dispose();
      sweeper?.dispose();
      for (const m of [shadow, myBlob, goalRing, strip, ...confMeshes]) {
        if (!m) continue;
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      hand = sweeper = shadow = myBlob = goalRing = strip = null;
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
      finale = null;
      keys.clear();
      document.body.classList.remove('adv');
      ui.classList.remove('on');
      storyEl.classList.remove('on');
      $('.end').classList.remove('on');
      big.classList.remove('on');
    },
    state: () => s,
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
  // Sin cara, brazos y piernas no hay aventura: se avisa qué falta.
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
const TOASTED = new THREE.Color('#3a1c0c');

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
