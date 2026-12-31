/**
 * LA ESCALADA y LA CIMA, dibujadas (motor puro: `climb.ts`; esto pone el chizito, las presas, la cámara, el HUD y las
 * escenas). Lo arma `mount.ts` al llegar a la torta con brazos; mientras dura, la aventura no avanza. La bajada está en `skiMode.ts`.
 *
 * ESCALADA: cuelga EXACTO de la punta del brazo, clavada en la presa; el aro dice a cuál va la mano y las teclas aparecen SOBRE las
 * presas (al principio y cuando duda). Cámara CONTRAPICADA; C mira para abajo. Se cae en cámara lenta; contra la mesa SE PARTE y
 * vuelve colgado del último palito de canela.
 * LA CIMA: apenas la mano toca el borde, corte. Asoma, abraza la vela, tironea, la levanta. Los chizitos hablan de a uno: estamos
 * salvados. Mientras festeja aparece el globo, nadie lo ve. BOLA DE FUEGO: PRIMERO se derrite la torta y DESPUÉS el nene grita y se va
 * corriendo. Con qué baja, lo resuelve ahí mismo (`skiMode.ts`).
 * ESPACIO saltea las escenas.
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import { smokeAtlas } from '../creature/fight/fx';
import { keyHints } from '../ui/keyHints';
import type { V3 } from '../creature/types';
import { ownMeshes } from '../creature/resolve';
import { Crumbs } from '../fx/Crumbs';
import type { KidMood } from './kid';
import { createCandle, glowTexture } from './candle';
import { best, CLIMB, createClimb, createWorld, respawnClimb, stepClimb, tierAt, type ClimbState, type Drop, type DropKind, type Tier } from './climb';
import { buildHolds } from './holdsView';
import { createSlope } from './slope';
import { limbRig, type RigCtx } from './rig';
import { createShots, crowdOf } from './shots';
import { buildSlopeView } from './slopeView';

export interface ClimbCtx extends RigCtx {
  game: () => Game;
  ui: HTMLElement;
  /** Del centro del chizito a su punto más bajo, y su alto entero. */
  foot: number;
  tall: number;
  standing(heading: number, roll?: number, pitch?: number): THREE.Quaternion;
  say(html: string, secs?: number): void;
  subtitle(text: string, secs?: number): void;
  /** Palabra grande de película (letra por letra, abajo al centro). */
  drama(text: string, secs?: number): void;
  /** Franjas de cine (escena sin control). */
  cine(on: boolean): void;
  /** Prendió el globo y la torta se derritió: a bajar. */
  summitDone(): void;
  /** Llegó al bowl y salieron los del tupper: a pelear. */
  arrived(): void;
  keys: Set<string>;
  edges: Set<string>;
  /** Cómo se parte una pieza contra la mesa (de `mount.ts`). */
  breakGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry[];
  /** La cabeza del nene (mundo), para filmarlo. */
  kidHead(): THREE.Vector3;
}

/** Qué hace el nene mientras dura una escena: `away` = metros que ya corrió (Infinity = se fue). */
export interface KidAct {
  mood: KidMood;
  look?: THREE.Vector3;
  away?: number;
}

export interface ClimbMode {
  update(dt: number): void;
  dispose(): void;
  kid?(): KidAct;
  /** Para pruebas y capturas: estado, y saltar a un momento. */
  debug(): unknown;
  cheat(what: string): void;
}

/** La torta que se derrite y la montaña: la misma en la cima y en la bajada. */
export function mountain(scene: THREE.Scene, cake: THREE.Object3D, bowlAt: THREE.Vector3, seed: number) {
  const tiers = cake.userData.tiers as Tier[];
  const last = tiers[tiers.length - 1];
  const slope = createSlope({ center: [last.x, last.z], top: last.top, to: [bowlAt.x, bowlAt.z], seed });
  /** ¿Cae adentro de la montaña o tapando la llegada? */
  const covers = (x: number, z: number): boolean => {
    const [dx, dz] = [x - last.x, z - last.z];
    const u = dx * slope.dir[0] + dz * slope.dir[1];
    return u > -0.3 && u < slope.axis(slope.len).u + 0.45 && Math.abs(dx * slope.right[0] + dz * slope.right[1]) < 0.5;
  };
  // Lo de la mesa que quedaría adentro (vasos, platos) se corre.
  const p = new THREE.Vector3();
  const moved = cake.parent!.children.filter((o) => o !== cake && o.visible && o.getWorldPosition(p).y < 0.2 && covers(p.x, p.z));
  moved.forEach((o) => (o.visible = false));
  const hill = buildSlopeView(scene, slope, cake);
  const free = hill.dispose;
  hill.dispose = () => {
    moved.forEach((o) => (o.visible = true));
    free();
  };
  return { slope, hill };
}

const CSS = `
#adv.climbing .eye,#adv.climbing .clock,#adv.climbing .goal{display:none}
#adv .grip{position:absolute;left:24px;top:50%;transform:translateY(-50%);width:20px;height:210px;border-radius:12px;background:rgba(20,12,6,.45);box-shadow:0 0 0 3px rgba(255,255,255,.85);display:none}
#adv.climbing .grip{display:block}
#adv .grip i{border-radius:12px;position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#ffe36b,#ffb02e);transition:background .2s}
#adv .grip.low i{background:linear-gradient(#ff7a59,#e0262b);animation:advGrip .35s infinite alternate}
#adv .grip b{position:absolute;left:-4px;top:calc(100% + 12px);font:800 14px/1 var(--text);color:#fff;-webkit-text-stroke:.3em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024;white-space:nowrap}
#adv.noskip .skip{display:none!important}
@keyframes advGrip{to{opacity:.55}}
#adv .bwarn{position:absolute;font:400 38px/1 var(--display);color:#ffd23f;-webkit-text-stroke:.2em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024;transform:translate(-50%,-120%);display:none;animation:advBw .25s infinite alternate}
@keyframes advBw{to{transform:translate(-50%,-140%) scale(1.15)}}
#adv .height{position:absolute;left:58px;top:50%;transform:translateY(-50%);height:210px;width:6px;border-radius:3px;background:rgba(255,255,255,.35);display:none}
#adv.climbing .height{display:block}
#adv .height i{position:absolute;left:-5px;width:16px;height:16px;border-radius:50%;background:#f6cb43;box-shadow:0 0 0 2px #fff;transform:translateY(50%)}
#adv .grabp{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font:400 clamp(64px,7.4vw,112px)/1 var(--display);color:#fff;-webkit-text-stroke:.17em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #e0262b;display:none;text-align:center}
#adv .grabp small{display:block;font:800 26px/1.5 var(--text);color:#ffd23f;-webkit-text-stroke-width:.26em;text-shadow:none}
#adv .grabp.on{display:block;animation:advGrab .18s infinite alternate}
#adv .keycap{position:absolute;transform:translate(-50%,-50%);display:none;font:800 18px/1 var(--text);color:#0d1024;background:#fff;border-radius:9px;padding:8px 13px;box-shadow:0 4px 0 #0d1024;white-space:nowrap;animation:advLeap .3s infinite alternate}
#adv .keycap.sp{font-size:14px;background:#ffd23f}
@keyframes advLeap{to{transform:translate(-50%,-62%)}}
@keyframes advGrab{to{transform:translate(-50%,-50%) scale(1.1)}}
`;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const sm = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

export function startClimb(ctx: ClimbCtx): ClimbMode {
  const g = ctx.game();
  const scene = g.stage.scene;
  const cam = g.stage.camera;
  const ui = ctx.ui;
  const shots = createShots(g);
  const once = shots.once;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const hud = document.createElement('div');
  hud.innerHTML = `<div class="grip"><i></i><b>AGARRE</b></div><div class="height"><i></i></div><div class="bwarn">!</div><div class="keycap">↑</div><div class="keycap sp">ESPACIO</div><div class="grabp">¡AGARRATE!<small>ESPACIO ¡AHORA!</small></div>`;
  const els = Array.from(hud.children) as HTMLElement[];
  ui.append(...els);
  const [gripEl, heightEl, bwarn, upEl, spaceEl, grabEl] = els;
  const gripBar = gripEl.querySelector('i') as HTMLElement;
  const heightDot = heightEl.querySelector('i') as HTMLElement;
  const showHud = (on: boolean): void => {
    gripEl.style.display = heightEl.style.display = on ? '' : 'none';
    if (on) return;
    bwarn.style.display = upEl.style.display = spaceEl.style.display = 'none';
    grabEl.classList.remove('on');
  };
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const keysOld = keysEl.innerHTML;
  keysEl.innerHTML = keyHints('↑ ← → trepar · ESPACIO salto largo · C mirar abajo · ESC salir');
  ui.classList.add('climbing');

  const cake = scene.getObjectByName('torta')!;
  const tiers = cake.userData.tiers as Tier[];
  const last = tiers.length - 1;
  const topY = tiers[last].top;
  const p0 = g.pivot.position;
  const a0 = Math.atan2(p0.z - tiers[0].z, p0.x - tiers[0].x);
  const world = createWorld(tiers, (Math.random() * 1e9) | 0, a0);
  const s: ClimbState = createClimb(world, a0);
  const holds = buildHolds(scene, world);
  const crowd = crowdOf(scene);
  const bowlAt = crowd.at;

  // ── Cosas de la escena (todas se crean ya y se dibujan desde el primer cuadro: compilan acá, no en la cima). ──
  const added: THREE.Object3D[] = [];
  const add = <T extends THREE.Object3D>(o: T): T => {
    o.frustumCulled = false;
    o.traverse((c) => (c.frustumCulled = false));
    scene.add(o);
    added.push(o);
    return o;
  };
  // Lo que cae, todo sano: arándanos, almendras y goterones de yogur que bajan pegados a la pared.
  const dropLook: Record<DropKind, { geo: THREE.BufferGeometry; mat: THREE.Material }> = {
    berry: { geo: new THREE.SphereGeometry(0.0105, 16, 12), mat: new THREE.MeshPhysicalMaterial({ color: '#2f3f8f', roughness: 0.5, sheen: 0.9, sheenColor: new THREE.Color('#a9b6ea') }) },
    almond: { geo: new THREE.SphereGeometry(0.0085, 16, 12).scale(1.6, 0.8, 1.05), mat: new THREE.MeshStandardMaterial({ color: '#a9612c', roughness: 0.65 }) },
    yogur: { geo: new THREE.LatheGeometry([[0, -0.016], [0.009, -0.013], [0.0125, -0.005], [0.011, 0.004], [0.007, 0.02], [0.005, 0.05], [0, 0.075]].map(([x, y]) => new THREE.Vector2(x, y)), 18), mat: new THREE.MeshPhysicalMaterial({ color: '#fffdf6', roughness: 0.12, clearcoat: 1 }) },
  };
  const dropMesh = new Map<Drop, THREE.Mesh>();
  // Uno de cada uno ya en escena (escondido abajo de la mesa) para que compilen ahora.
  for (const k of Object.keys(dropLook) as DropKind[]) add(new THREE.Mesh(dropLook[k].geo, dropLook[k].mat)).position.set(0, -5, 0);
  const glowTex = glowTexture();
  // LA BOLA DE FUEGO del globo: llamaradas que se abren, pasan de amarillo a rojo y terminan en humo.
  const fire = add(new THREE.Group());
  const fireMap = smokeAtlas(true);
  const fireCells = [0, 1, 2, 3].map((k) => {
    const t = fireMap.clone();
    t.repeat.set(0.5, 0.5);
    t.offset.set((k % 2) / 2, k > 1 ? 0.5 : 0);
    return t;
  });
  const flameMat = Array.from({ length: 34 }, (_, i) => new THREE.SpriteMaterial({ map: fireCells[i % 4], transparent: true, opacity: 0, depthWrite: false, toneMapped: false, rotation: i * 1.9 }));
  const puffAt = flameMat.map((m, i) => {
    const sp = new THREE.Sprite(m);
    fire.add(sp);
    const a = i * 2.4;
    const r = 0.35 + 0.65 * ((i * 0.618) % 1);
    return { sp, d: new THREE.Vector3(Math.cos(a) * r, 0.5 * Math.sin(i * 1.7), Math.sin(a) * r), late: ((i * 0.37) % 1) * 0.32, spin: (i % 2 ? 1 : -1) * (0.3 + 0.7 * ((i * 0.29) % 1)) };
  });
  // Del blanco al hollín: lo de afuera se enfría primero (el corazón sigue amarillo mientras el borde ya es brasa y humo).
  const FIRE = ['#fffdf0', '#fff0a8', '#ffc95a', '#ff9d45', '#e58a55', '#a08a7e'].map((c) => new THREE.Color(c));
  // El resplandor detrás de las llamas: es lo que hace que se lea como luz.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, color: '#ff9a3c' }));
  halo.renderOrder = -1;
  fire.add(halo);
  const blaze = (f: number): void => {
    halo.material.opacity = 0.9 * Math.min(1, f * 14) * Math.max(0, 1 - f / 0.9) ** 1.5;
    halo.scale.setScalar(0.25 + 0.4 * (1 - Math.exp(-f * 6)));
    halo.position.y = 0.05 * f;
    for (const { sp, d, late, spin } of puffAt) {
      const k = (f - late) / 1.15;
      sp.visible = k > 0 && k < 1;
      if (!sp.visible) continue;
      const g1 = 1 - Math.exp(-k * 5);
      sp.position.copy(d).multiplyScalar(0.125 * g1).add(new THREE.Vector3(0, 0.1 * k * k + 0.03 * Math.abs(d.x), 0));
      sp.scale.setScalar((0.05 + 0.085 * g1) * (0.75 + 0.5 * ((late * 41) % 1)));
      sp.material.rotation += spin * 0.02;
      const c = Math.min(FIRE.length - 1, k * (0.55 + 0.75 * d.length()) * (FIRE.length - 1));
      const n = Math.min(FIRE.length - 2, Math.floor(c));
      sp.material.color.copy(FIRE[n]).lerp(FIRE[n + 1], Math.min(1, c - n));
      sp.material.opacity = Math.min(1, (1 - k) * 2.2);
    }
  };
  const sparks = add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(60 * 3), 3)), new THREE.PointsMaterial({ map: glowTex, color: '#ffb347', size: 0.016, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  const sparkV = Array.from({ length: 60 }, () => new THREE.Vector3());
  // Migas que se le caen (con miedo, al resbalar, al caerse).
  const crumbs = new Crumbs(scene, '#f2c95a');
  // El globo de la cima: el de la fiesta que flota cerca de la vela (el de la historia); lo movemos nosotros mientras dura.
  const partyBalloon = scene.getObjectByName('globo-vela');
  const balloon = partyBalloon ?? new THREE.Group();
  const balloonHome = partyBalloon ? partyBalloon.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  const candle = createCandle(scene, cake, ctx.model, ctx.rootPoint);
  const down = bowlAt.clone().sub(new THREE.Vector3(tiers[last].x, 0, tiers[last].z)).setY(0).normalize();
  const aDown = Math.atan2(down.z, down.x);
  const { hill } = mountain(scene, cake, bowlAt, world.seed);
  hill.melt(1); // se ve un cuadro (compila acá, no en la cima)
  let warm = 2;

  // ── Mundo: dónde está un punto de la pared. ──
  const OFF = 0.014;
  const wallPos = (a: number, h: number, extra = 0): THREE.Vector3 => {
    const T = tiers[tierAt(world, h - 0.002)];
    return new THREE.Vector3(T.x + Math.cos(a) * (T.r + OFF + extra), h, T.z + Math.sin(a) * (T.r + OFF + extra));
  };
  const outward = (a: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  /** Mirando hacia la torta (la cara contra la pared). */
  const faceIn = (a: number): number => Math.atan2(-Math.cos(a), Math.sin(a));

  const { limbs, sideOf, poseLimbs, tipOf, aimAt } = limbRig(ctx);
  const arms = limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'arm' && !l.rigid);
  const armOf = (side: number): number => (arms.find(({ k }) => sideOf[k] === side) ?? arms[0])?.k ?? -1;
  const place = (c: THREE.Vector3, q: THREE.Quaternion): void => {
    g.pivot.position.copy(c);
    g.pivot.quaternion.copy(q);
    g.pivot.scale.set(1, 1, 1);
    g.pivot.updateMatrixWorld(true);
  };
  /** El centro del cuerpo para que la punta del brazo `k` (apuntando hacia `d`) quede EXACTA en `p`. */
  const hangAt = (k: number, p: THREE.Vector3, q: THREE.Quaternion, d: V3): THREE.Vector3 => p.clone().sub(tipOf(k, ZERO, q, d));

  // ── Estado de la secuencia ──
  let mode: 'climb' | 'slip' | 'summit' | 'done' = 'climb';
  /** EL RESBALÓN DEL 75 % (escena de Franco, no se saltea): ya pasó, segundos y dónde empezó. */
  let slipped = false;
  let slipT = 0;
  let slipFrom = 0;
  let acc = 0;
  let sT = 0;
  const told = { rest: 0, drop: 0 };
  /** Cuadros sin tocar nada colgado: a los que duda se le muestran las teclas sobre las presas. */
  let idle = 0;
  let moves = 0;
  /** El próximo cuadro de la escalada entra con corte (viene de una escena). */
  let cutIn = false;
  /** Mirar para abajo un momento (patinó, le pegó algo): segundos que quedan. */
  let peek = 0;
  let crumbT = 0;
  let edgeA = s.a;
  /** Dónde se lo ve: sigue a la cuenta exacta sin saltos. */
  const shown = new THREE.Vector3().copy(p0);
  let sway = 0;
  /** Contra la mesa: pedazos que vuelan y cuánto hace. */
  let broke: { t: number; parts: { o: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3 }[]; hidden: THREE.Object3D[] } | null = null;
  const audio = (id: Parameters<Game['audio']['play']>[0], k = 1): void => g.audio.play(id, k);
  ctx.say('¡A TREPAR!', 1.8);

  const input = (): { lr: number; down: boolean; up: boolean; jump: boolean; look: boolean } => {
    const h = (...c: string[]): boolean => c.some((k) => ctx.keys.has(k));
    const r = { lr: (h('ArrowLeft', 'KeyA') ? 1 : 0) - (h('ArrowRight', 'KeyD') ? 1 : 0), down: h('ArrowDown', 'KeyS'), up: h('ArrowUp', 'KeyW'), jump: ctx.edges.has('Space'), look: h('KeyC') };
    return r;
  };

  /** Segundos: la canela se parte y cae · se agarra justo · los del bowl lo ven · hablan · él · sigue. */
  const SLIP = { catch: 1.5, bowl: 2.7, one: 4.3, him: 7.1, go: 11.2 };
  const startSlip = (): void => {
    slipped = true;
    mode = 'slip';
    slipT = 0;
    slipFrom = s.h;
    // Cae hasta una almendra de más abajo, y de ahí sigue subiendo.
    const under = world.main.filter((i) => world.holds[i].kind === 'almendra' && world.holds[i].h < s.h + CLIMB.hand - 0.085);
    Object.assign(s, { phase: 'fall', on: -1, mv: null, grabAt: -1, drops: s.drops.map((d) => ({ ...d, done: true })), nextDrop: 300, buf: 0, target: -1 });
    slipTo = under[under.length - 1] ?? world.main[0];
    ctx.cine(true);
    ui.classList.add('noskip');
    ctx.say('', 0);
    shots.reset();
    audio('crack', 1);
    audio('escalada-resbala', 1);
    audio('miedo', 1);
    shots.shake(0.02);
  };
  let slipTo = -1;
  const drawSlip = (dt: number): void => {
    slipT += dt;
    const t = slipT;
    const k = world.holds[slipTo];
    if (t < SLIP.catch) {
      const u = t / SLIP.catch;
      s.h = lerp(slipFrom, k.h - CLIMB.hand, u * u);
      s.a = wrap(s.a + wrap(k.a - s.a) * Math.min(1, dt * 3));
    } else if (s.on < 0) {
      Object.assign(s, { phase: 'hang', on: slipTo, a: k.a, h: k.h - CLIMB.hand, hand: -s.hand });
      cutIn = true;
      audio('mano', 1);
      audio('agarrate', 1);
      shots.shake(0.022);
      shots.hit(1);
      crumbs.emit(holds.at(slipTo, s.a), UP.clone().negate(), 6);
    }
    drawClimb(dt, false);
    showHud(false);
    once('nooo', t > 0.15, () => ctx.drama('¡NOOO!', 1.1));
    const from = bowlAt.clone().addScaledVector(down, -0.3).add(new THREE.Vector3(0, 0.1, 0));
    // (Siempre corte: `drawClimb` ya movió la cámara en este cuadro, y las dos se tironeaban.)
    if (t >= SLIP.bowl && t < SLIP.him) {
      // Desde atrás del bowl, él colgado allá arriba; y el que habla, de cerca.
      const shot = t < SLIP.one ? 1 : 2;
      const cut = shots.is(shot);
      if (cut && shot === 1) crowd.cast(from);
      if (shot === 1) {
        const eye = bowlAt.clone().addScaledVector(bowlAt.clone().sub(g.pivot.position).setY(0).normalize(), 0.32).add(new THREE.Vector3(0, 0.12, 0));
        shots.to(eye, new THREE.Vector3(topC.x, topY * 0.42, topC.z), 1.5, 22 + 4 * sm(t, SLIP.bowl, SLIP.one), dt, true);
        crowd.home();
        shots.focus(bowlAt, 14);
      } else {
        const h = crowd.speak(0, t - SLIP.one).clone().add(new THREE.Vector3(0, 0.012, 0));
        const toCake = g.pivot.position.clone().sub(h).setY(0).normalize();
        shots.to(h.clone().addScaledVector(toCake, 0.12 - 0.006 * (t - SLIP.one)).add(new THREE.Vector3(toCake.z * 0.05, 0.012, -toCake.x * 0.05)), h, 8, 44, dt, true);
        shots.focus(h, 9);
      }
      shots.sun(bowlAt);
    } else if (t >= SLIP.him) {
      // Él, de cerca, colgado de una mano; junta fuerzas y mira para arriba.
      crowd.home();
      const o = outward(s.a);
      const c = g.pivot.position.clone();
      const side = new THREE.Vector3(-o.z, 0, o.x);
      const up = sm(t, SLIP.him + 1.7, SLIP.him + 2.6);
      shots.to(c.clone().addScaledVector(o, 0.15).addScaledVector(side, -0.07 + 0.1 * up).add(new THREE.Vector3(0, 0.035 - 0.08 * up, 0)), c.clone().add(new THREE.Vector3(0, 0.012 + 0.03 * up, 0)), 3, 28 - 4 * up, dt, true);
      shots.focus(c, 12);
    }
    once('ojos', t > SLIP.one + 0.15, () => (audio('chizito-voz', 0.9), ctx.subtitle('—Menos mal que no tengo ojos… porque no quiero ver.', 2.5)));
    once('destino', t > SLIP.him + 0.4, () => (audio('chizito-voz', 0.8), ctx.subtitle('—Por nuestro destino.', 1.5)));
    once('sigue', t > SLIP.him + 2.1, () => (audio('chizito-voz', 1), ctx.subtitle('—Tengo que seguir.', 1.6)));
    if (t < SLIP.go) return;
    mode = 'climb';
    ctx.cine(false);
    ui.classList.remove('noskip');
    showHud(true);
    Object.assign(s, { phase: 'climb', t: 0, mash: 0, grip: 0.7, wait: 6 });
    cutIn = true;
    audio('logro', 0.4);
  };

  const climbEvents = (): void => {
    for (const e of s.events) {
      if (e.type === 'reach') audio('roce', 0.5);
      if (e.type === 'grab') {
        audio('mano', 0.55);
        if (Math.random() < 0.5) crumbs.emit(shown, UP.clone().negate(), 1);
      }
      if (e.type === 'reach' || e.type === 'jump') moves++;
      if (e.type === 'jump') audio('salto', 0.7);
      if (e.type === 'bounce') {
        audio('boing', 0.9);
        shots.shake(0.006);
        if (s.mv) holds.boing(s.mv.from);
      }
      if (e.type === 'catchJump') {
        audio('mano', 1);
        audio('agarrate', 0.5);
        shots.shake(0.008);
      }
      if (e.type === 'loose') audio('crunch', 0.5);
      if (e.type === 'gone') audio('drop', 0.4);
      if (e.type === 'rest' && !told.rest++) ctx.say('¡RESPIRÁ!<small>en la canela se descansa</small>', 1.6);
      if (e.type === 'land') audio('drop', 0.6);
      if (e.type === 'hang') {
        audio('escalada-resbala', 0.9);
        audio('miedo', 0.9);
        shots.shake(0.01);
      }
      if (e.type === 'saved') {
        audio('agarrate', 0.8);
        ctx.say('¡UFF!', 0.9);
      }
      if (e.type === 'fall') {
        audio('miedo', 0.8);
        ctx.subtitle('—¡Nooo…!', 1.2);
      }
      if (e.type === 'grabNow') audio('pick', 0.5);
      if (e.type === 'catch') {
        audio('agarrate', 1);
        shots.shake(0.014);
      }
      if (e.type === 'smash') smash();
      if (e.type === 'dropWarn') audio('pick', 0.3);
      if (e.type === 'dropHit') {
        const kind = s.drops[e.i]?.kind;
        audio('arandano', kind === 'almond' ? 1 : 0.7);
        shots.shake(0.012);
        shots.hit(0.6);
        crumbs.emit(g.pivot.position, UP.clone().negate(), 3);
        ctx.say(`${kind === 'almond' ? '¡TOC!' : kind === 'yogur' ? '¡SPLASH!' : '¡PLAF!'}${told.drop++ ? '' : '<small>el "!" avisa: corrette</small>'}`, 1.1);
      }
      if (e.type === 'summit') {
        mode = 'summit';
        sT = 0;
        audio('mano', 1);
        audio('logro', 0.9);
        showHud(false);
        shots.reset();
        shots.shake(0.012);
        // Asoma entre dos rodajas de banana del borde (están cada 60°), no detrás de una.
        edgeA = gap(s.a);
        ctx.say('', 0);
      }
    }
  };

  /** Contra la mesa SE PARTE: cada pieza (no el chizito) en pedazos, como al caerse de la mesa; después vuelve a empezar. */
  const smash = (): void => {
    audio('rompe', 1);
    audio('crack', 1);
    shots.shake(0.03);
    g.stage.renderer.localClippingEnabled = false;
    const root = g.construction.root;
    const center = g.pivot.getWorldPosition(new THREE.Vector3());
    const b: NonNullable<typeof broke> = { t: 0, parts: [], hidden: [] };
    for (const node of g.construction.nodes.values()) {
      if (node === root || node.data.type === 'ketchup' || !node.object.visible) continue;
      for (const mesh of ownMeshes(node)) {
        mesh.updateWorldMatrix(true, false);
        for (const geo of mesh.name === 'palito-chupetin' ? [mesh.geometry.clone()] : ctx.breakGeo(mesh.geometry)) {
          const frag = new THREE.Mesh(geo, mesh.material);
          mesh.matrixWorld.decompose(frag.position, frag.quaternion, frag.scale);
          geo.computeBoundingBox();
          const fc = geo.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
          const out = fc.clone().sub(center).setY(0).normalize();
          b.parts.push({ o: frag, v: out.multiplyScalar(0.12 + Math.random() * 0.2).add(new THREE.Vector3(0, 0.25 + Math.random() * 0.3, 0)), w: new THREE.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6) });
          scene.add(frag);
        }
      }
      b.hidden.push(node.object);
    }
    for (const o of b.hidden) o.visible = false;
    crumbs.emit(center, UP, 10);
    broke = b;
    ctx.say('¡CRAC!<small>te partiste contra la mesa</small>', 1.8);
  };
  const unsmash = (): void => {
    if (!broke) return;
    for (const p of broke.parts) {
      p.o.removeFromParent();
      p.o.geometry.dispose();
    }
    for (const o of broke.hidden) o.visible = true;
    g.stage.renderer.localClippingEnabled = true;
    broke = null;
  };

  // ── Escalada (un cuadro dibujado) ──
  const HANG: V3 = [0.42, 1, 0];
  const drawClimb = (dt: number, look: boolean): void => {
    holds.update(s, dt);
    const hang = s.phase === 'hang';
    const falling = s.phase === 'fall';
    const mv = s.mv;
    const air = !!mv?.air;
    const table = s.on < 0 && !mv && !falling;
    const now = performance.now() / 1000;
    const fear = hang || falling ? 1 : !table && s.grip < 0.25 ? 0.6 : 0;
    // Colgando gira para mirar abajo (con miedo); cayendo, de espaldas al vacío.
    const turn = hang ? 0.4 : falling ? 1 : 0;
    const heading = faceIn(s.a) + Math.PI * turn;
    const u = mv ? mv.t / mv.n : 1;
    const e = air ? 1 - (1 - u) ** 2 : u * u * (3 - 2 * u);
    // Se hamaca hacia la mano que tira: el peso va siempre del otro lado.
    sway += ((table ? 0 : s.hand * (0.2 - 0.3 * Math.sin(Math.PI * Math.min(1, u)))) - sway) * Math.min(1, dt * 9);
    const swing = hang ? Math.sin(now * 3.2) * 0.4 : falling ? Math.sin(now * 2) * 0.6 : sway + (table || mv ? 0 : Math.sin(now * 1.9) * 0.05);
    const q = broke ? ctx.standing(heading, Math.PI / 2, 0) : ctx.standing(heading, swing + fear * Math.sin(now * 55) * 0.04, falling ? -0.6 : air ? 0.05 : table ? 0.04 : 0.12);
    const grabK = armOf(s.hand);
    const oldK = armOf(-s.hand);
    const dirFor = (k: number): V3 => [HANG[0], HANG[1], k >= 0 ? sideOf[k] * 0.12 : 0];
    const stand = (a: number, h: number): THREE.Vector3 => wallPos(a, h).add(new THREE.Vector3(0, ctx.foot, 0));
    const hangOn = (k: number, i: number): THREE.Vector3 => (k < 0 ? stand(s.a, s.h) : hangAt(k, holds.at(i, s.a), q, dirFor(k)));
    let c: THREE.Vector3;
    if (mv) {
      c = (mv.from >= 0 ? hangOn(oldK, mv.from) : stand(mv.a0, mv.h0)).lerp(hangOn(grabK, mv.to), e);
      c.addScaledVector(outward(s.a), (air ? 0.02 : 0.006) * Math.sin(u * Math.PI));
    } else if (s.on >= 0 && !falling) c = hangOn(grabK, s.on);
    else {
      c = wallPos(s.a, s.h, falling ? 0.022 : 0);
      c.y += ctx.foot;
    }
    if (broke) c.set(c.x, 0.012, c.z).addScaledVector(outward(s.a), 0.04);
    if (cutIn) shown.copy(c);
    shown.lerp(c, 1 - Math.exp(-dt * 26));
    c = shown.clone();
    place(c, q);
    once('miedo', fear > 0 && !hang && !falling, () => audio('miedo', 0.5));
    poseLimbs(dt, (k, side, role) => {
      if (role === 'head') return null;
      if (role === 'arm') {
        if (hang) return k === grabK ? dirFor(k) : [0.5, Math.sin(now * 9 + k) * 0.6, side];
        if (falling) return [0.3 * Math.sin(now * 8 + k), 1, side * 0.7];
        // De un salto: los dos brazos al frente y la mano llega recién al final.
        if (air && (k !== grabK || u < 0.45)) return [0.35, 1, side * 0.3];
        if (mv && k === grabK) return aimAt(k, c, q, holds.at(mv.to, s.a));
        if (mv && k === oldK && mv.from >= 0 && u < 0.6) return aimAt(k, c, q, holds.at(mv.from, s.a));
        if (s.on >= 0 && k === grabK) return aimAt(k, c, q, holds.at(s.on, s.a));
        // La libre: lista para la que sigue.
        return s.target >= 0 && !s.far ? aimAt(k, c, q, holds.at(s.target, s.a)) : [0.45, 0.3, side * 0.7];
      }
      if (hang || falling) return [0.45 * Math.sin(now * 11 + k * 2), -1, side * 0.5];
      if (table) return [0.06, -1, side * 0.18];
      if (air) return u < 0.5 ? [-0.2, -1, side * 0.15] : [0.5, -0.8, side * 0.45];
      // Colgado, los pies empujan la pared: se turnan con las manos.
      return side === s.hand ? [0.55, -0.8, side * 0.3] : [0.25 + 0.4 * e, -1, side * 0.2];
    }, 20);
    crumbT -= dt;
    if ((hang || falling) && crumbT <= 0) {
      crumbT = falling ? 0.12 : 0.3;
      crumbs.emit(c, new THREE.Vector3(0, -1, 0), 1);
    }
    const o = outward(s.a);
    const side = new THREE.Vector3(-o.z, 0, o.x);
    const head = c.clone().add(new THREE.Vector3(0, ctx.tall * 0.25, 0));
    peek = Math.max(0, peek - dt);
    if (broke) {
      // En la mesa, al lado de los pedazos.
      const b = broke;
      b.t += dt;
      const kk = Math.min(dt, 1 / 30);
      for (const p of b.parts) {
        p.v.y -= 9.8 * kk;
        p.o.position.addScaledVector(p.v, kk);
        if (p.o.position.y < 0.003) {
          p.o.position.y = 0.003;
          p.v.set(p.v.x * 0.5, Math.abs(p.v.y) * 0.3, p.v.z * 0.5);
          p.w.multiplyScalar(0.6);
        }
        p.o.rotateX(p.w.x * kk);
        p.o.rotateY(p.w.y * kk);
        p.o.rotateZ(p.w.z * kk);
      }
      const ground = new THREE.Vector3(c.x, 0.01, c.z).addScaledVector(o, 0.04);
      shots.to(ground.clone().addScaledVector(o, 0.2).addScaledVector(side, 0.08).add(new THREE.Vector3(0, 0.06, 0)), ground, 3, 24, dt, b.t < dt * 1.5);
      shots.focus(ground, 10);
      if (b.t > 2.4) {
        unsmash();
        respawnClimb(s, world);
        cutIn = true;
        ctx.say('¡DE NUEVO!', 1.2);
      }
    } else if (hang || falling || look || peek > 0) {
      // MIRAR PARA ABAJO: el vacío atrás, pero ÉL SIEMPRE AL CENTRO del cuadro (la mirada va pegada al cuerpo, no al piso).
      const from = head.clone().addScaledVector(o, 0.09).addScaledVector(side, 0.04).add(new THREE.Vector3(0, 0.17, 0));
      shots.to(from, c, falling ? 16 : 7, mode === 'slip' ? 30 : 22, dt, cutIn, falling ? 0.1 * Math.sin(now * 1.7) : 0);
      cutIn = false;
      shots.focus(head, 14);
    } else {
      // CONTRAPICADO: abajo y afuera; entran las presas que siguen (y lo que cae). Se va un poco para el lado al que apunta.
      const lead = s.far ? 0.02 : 0;
      const from = c.clone().addScaledVector(o, 0.19 + lead).addScaledVector(side, 0.05).add(new THREE.Vector3(0, -0.075, 0));
      from.y = Math.max(0.015, from.y);
      shots.to(from, c.clone().add(new THREE.Vector3(0, 0.05 + lead, 0)), 3.2, 20, dt, cutIn);
      cutIn = false;
      shots.focus(head, 12);
    }
    shots.sun(c);
    crumbs.update(dt);
    // Lo que cae: en el borde temblando mientras avisa ("!" encima), después cae.
    let warnAt: THREE.Vector3 | null = null;
    for (const b of s.drops) {
      let m = dropMesh.get(b);
      if (b.done) {
        if (m) {
          scene.remove(m);
          dropMesh.delete(b);
        }
        continue;
      }
      if (!m) {
        m = new THREE.Mesh(dropLook[b.kind].geo, dropLook[b.kind].mat);
        m.frustumCulled = false;
        if (b.kind !== 'yogur') m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
        scene.add(m);
        dropMesh.set(b, m);
      }
      const T = tiers[tierAt(world, Math.max(0, b.h - 0.001))];
      const r = T.r + (b.kind === 'yogur' ? 0.004 : OFF);
      m.position.set(T.x + Math.cos(b.a) * r, b.h + (b.kind === 'yogur' ? 0 : 0.008), T.z + Math.sin(b.a) * r);
      if (b.warn > 0) {
        if (b.kind === 'yogur') m.scale.setScalar(1 - (b.warn / CLIMB.drop.warn) * 0.7);
        else m.position.x += Math.sin(s.frame * 1.3) * 0.0012;
        if (!warnAt || b.h < warnAt.y) warnAt = m.position.clone();
      } else if (b.kind !== 'yogur') m.rotation.x += dt * 8;
    }
    const pin = (el: HTMLElement, at: THREE.Vector3 | null, dy = 0): void => {
      const p = at?.clone().project(cam);
      el.style.display = p && p.z < 1 && !broke ? 'block' : 'none';
      if (!p) return;
      el.style.left = `${THREE.MathUtils.clamp((p.x + 1) / 2, 0.05, 0.95) * innerWidth}px`;
      // Lo que se suelta fuera del cuadro avisa pegado al borde de arriba.
      el.style.top = `${THREE.MathUtils.clamp(((1 - p.y) / 2) * innerHeight + dy, 90, innerHeight - 120)}px`;
    };
    pin(bwarn, warnAt);
    // Las teclas, sobre las presas a las que llevan: al principio y cuando se queda pensando.
    idle = mv || hang || falling ? 0 : idle + dt;
    const teach = s.phase === 'climb' && !mv && (moves < 5 ? idle > 0.15 : idle > 2.2);
    const near = teach ? best(s, world, 0, 1, CLIMB.reach) : -1;
    const far = teach ? best(s, world, 0, 1, CLIMB.leap, 0, 0.9) : -1;
    pin(upEl, near >= 0 ? holds.at(near, s.a) : null, -34);
    pin(spaceEl, far >= 0 && far !== near ? holds.at(far, s.a) : hang ? c : null, hang ? -110 : -34);
    gripBar.style.height = `${Math.round(s.grip * 100)}%`;
    gripEl.classList.toggle('low', (s.grip < 0.3 && !table) || hang);
    heightDot.style.bottom = `${(s.h / topY) * 100}%`;
    grabEl.classList.toggle('on', falling && s.grabAt >= 0);
  };

  // ═════════ LA CIMA ═════════
  /** Segundos: asoma · camina · abraza la vela · tironea · la arranca · el bowl habla · festeja (y el globo) · fuego · se derrite · el nene. */
  const SUM = { walk: 3.2, grab: 4.5, tug: 5.3, pop: 6.9, bowl: 8.4, balloon: 13.8, fire: 16.8, melt: 17.9, kid: 21.3, run: 22.8, go: 24.8 };
  /** Los del bowl, de a uno (sin tocarles la cara): cuándo y qué dicen. */
  const TALK: [number, string][] = [
    [1.3, '—Es… ¿es FUEGO?'],
    [2.6, '—¡Lo CONSIGUIÓ!'],
    [3.9, '—¡Estamos SALVADOS!'],
  ];
  const topC = new THREE.Vector3(tiers[last].x, topY, tiers[last].z);
  /** El hueco entre dos rodajas de banana del borde más cercano a ese ángulo (para asomar y para que no tapen la cámara). */
  const gap = (a: number): number => Math.round((a - 14 - Math.PI / 6) / (Math.PI / 3)) * (Math.PI / 3) + 14 + Math.PI / 6;
  const topR = tiers[last].r;
  let gripFrac = 0.4;
  let fired = false;
  const drawSummit = (dt: number): void => {
    sT += dt;
    ctx.cine(true);
    const now = sT;
    const o = outward(edgeA);
    const side = new THREE.Vector3(-o.z, 0, o.x);
    const home = candle.home();
    const low = candle.arms(0);
    const lift = sm(sT, SUM.pop + 0.15, SUM.pop + 1.1) * (1 - 0.55 * sm(sT, SUM.fire, SUM.fire + 0.15));
    const carried = sT >= SUM.pop;
    const melt = sm(sT, SUM.melt, SUM.kid - 0.2);
    const pose = candle.arms(lift);
    // Cuelga del borde (así lo dejó la escalada), espía, se trepa, camina a la vela y después mira hacia la mesa.
    const walk = sm(sT, SUM.walk, SUM.grab);
    const rim = topR + OFF;
    const near = low.grip[0];
    const c = new THREE.Vector3(home.x, topY, home.z).addScaledVector(o, lerp(rim - 0.028 * sm(sT, 2.2, 2.95), near, walk));
    if (sT < 2.2) c.y = topY + lerp(-ctx.tall * 0.72, -ctx.tall * 0.1, sm(sT, 0.95, 1.7)) + Math.sin(sT * 9) * 0.0006;
    else if (sT < SUM.walk) c.y = topY + lerp(-ctx.tall * 0.1, ctx.foot, sm(sT, 2.2, 2.95));
    else c.y = topY + ctx.foot + Math.abs(Math.sin(now * 9)) * 0.003 * (sT < SUM.grab ? 1 : 0);
    // Tironea dos veces con todo el cuerpo; a la tercera sale y se va para atrás.
    const tugT = sT - SUM.tug;
    const tug = sT > SUM.tug && !carried ? Math.max(0, Math.sin((tugT / 0.75) * Math.PI * 2 - 0.6)) : 0;
    const back = carried ? Math.exp(-(sT - SUM.pop) * 3.2) * Math.sin(Math.min(1, (sT - SUM.pop) * 5) * Math.PI * 0.5) : 0;
    c.addScaledVector(o, 0.02 * back);
    const face = faceIn(edgeA);
    const toTable = Math.atan2(down.x, -down.z);
    const heading = face + wrap(toTable - face) * sm(sT, SUM.pop + 0.4, SUM.pop + 1.3);
    // Mientras se derrite, baja con lo que tiene abajo hasta el arranque de la pista.
    if (melt > 0) c.lerp(hill.point(0.06, 0).add(new THREE.Vector3(0, ctx.foot, 0)), melt);
    // Festeja a los saltitos, de espaldas al globo que se acerca.
    const party = sm(sT, SUM.balloon, SUM.balloon + 0.4) * (1 - sm(sT, SUM.fire - 0.1, SUM.fire));
    c.y += party * Math.abs(Math.sin(sT * 7)) * 0.014;
    const wave = sT > SUM.bowl - 0.3 && sT < SUM.balloon ? Math.sin(sT * 4) : 0;
    const spy = sT < 2.2 ? Math.sin(sm(sT, 1.5, 2.2) * Math.PI * 2) * 0.35 : 0;
    const boom = sm(sT, SUM.fire, SUM.fire + 0.12) * (1 - sm(sT, SUM.fire + 0.9, SUM.fire + 1.6));
    const q = ctx.standing(heading + spy, wave * 0.14 + party * Math.sin(sT * 7) * 0.22 + boom * Math.sin(sT * 34) * 0.1, sT < SUM.walk ? 0.12 : -0.2 * tug - 0.35 * back - 0.45 * boom);
    place(c, q);
    if (carried) candle.hold(c, q, pose.grip, lerp(gripFrac, pose.frac, lift));
    else candle.stand(home, new THREE.Quaternion().setFromAxisAngle(side, -0.14 * tug));
    candle.fire(1);
    const sig = sm(sT, SUM.bowl - 0.6, SUM.bowl) * (1 - sm(sT, SUM.fire - 0.3, SUM.fire));
    if (sig > 0) candle.glow((0.06 + sig * (0.14 + 0.03 * Math.sin(sT * 23))) * (sT > SUM.bowl && sT < SUM.balloon ? 3 : 1), 0.4 + 0.6 * sig);
    poseLimbs(dt, (k, sd, role) => {
      if (role === 'head') return null;
      if (role === 'arm') {
        if (sT < 2.9) {
          // La mano con la que llegó ya está agarrada; medio segundo después, la otra.
          const first = k === armOf(s.hand);
          if (!first && sT < 0.55) return [0.3, -0.4, sd * 0.4];
          return aimAt(k, c, q, new THREE.Vector3(topC.x, topY + 0.002, topC.z).addScaledVector(o, topR - 0.012).addScaledVector(side, -sd * 0.024));
        }
        if (sT < SUM.grab) return [0.25 * Math.sin(now * 9 + (sd > 0 ? Math.PI : 0)), -0.7, sd * 0.6];
        return pose.dirs.get(k) ?? [0.2, 0.6, sd * 0.8];
      }
      if (sT < 2.8) return [-0.3 + 0.3 * Math.sin(now * 8 + k * 2), -1, sd * 0.3];
      if (sT < SUM.grab) return [0.55 * Math.sin(now * 9 + (sd > 0 ? 0 : Math.PI)), -1, sd * 0.2];
      return [0.05 + 0.35 * tug + 0.3 * boom, -1, sd * (0.25 + 0.2 * tug + 0.25 * boom)];
    }, sT < SUM.walk ? 11 : 13);
    // El globo del techo baja derivando hasta la llama.
    const bk = sm(sT, SUM.balloon - 0.6, SUM.fire);
    const dSide = new THREE.Vector3(-down.z, 0, down.x);
    const bAt = candle.tip().addScaledVector(dSide, 0.5 * (1 - bk)).add(new THREE.Vector3(0, 0.082 + Math.sin(sT * 1.7) * 0.006 * (1 - bk), 0));
    if (sT < SUM.fire && bk > 0) balloon.userData.at = balloonHome.clone().lerp(bAt, bk);
    if (sT >= SUM.fire && !fired) {
      fired = true;
      audio('globo-fuego', 1);
      shots.shake(0.035);
      shots.hit(1.2);
      fire.position.copy(balloon.getWorldPosition(new THREE.Vector3()));
      balloon.userData.at = new THREE.Vector3(0, -10, 0);
      const pa = sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkV.length; i++) {
        pa.setXYZ(i, fire.position.x, fire.position.y, fire.position.z);
        sparkV[i].set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(0.3 + Math.random() * 0.6);
      }
      pa.needsUpdate = true;
    }
    if (fired) {
      const f = sT - SUM.fire;
      blaze(f * 0.75);
      // La bola de fuego se vuelca sobre el costado que da a la mesa: ése es el que se derrite.
      fire.position.addScaledVector(down, dt * 0.1 * Math.exp(-f)).y -= dt * 0.05;
      const pa = sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkV.length; i++) {
        sparkV[i].y -= 1.2 * dt;
        pa.setXYZ(i, pa.getX(i) + sparkV[i].x * dt, pa.getY(i) + sparkV[i].y * dt, pa.getZ(i) + sparkV[i].z * dt);
      }
      pa.needsUpdate = true;
      sparks.material.opacity = Math.max(0, 1 - f / 1.8);
    }
    if (melt > 0) hill.melt(sT > SUM.kid ? 1 : melt * 0.999);
    // Textos y sonidos, una vez cada uno.
    once('mano2', sT > 0.55, () => audio('mano', 0.8));
    once('cima', sT > 1.8, () => ctx.subtitle('¿…Llegué?', 1.1));
    once('salta', sT > 2.9, () => audio('drop', 0.6));
    once('vela', sT > SUM.walk + 0.35, () => ctx.subtitle('La vela.', 1.1));
    once('tug1', sT > SUM.tug + 0.2, () => audio('crunch', 0.5));
    once('tug2', sT > SUM.tug + 0.95, () => audio('crunch', 0.7));
    once('pop', carried, () => {
      gripFrac = THREE.MathUtils.clamp((c.y + low.grip[1] - topY) / 0.07, 0.2, 0.8);
      audio('vela-levanta', 1);
      crumbs.emit(home, UP, 8);
      shots.shake(0.012);
    });
    once('mia', sT > SUM.pop + 0.6, () => ctx.drama('¡FUEGO!', 1.3));
    once('luz', sT > SUM.bowl + 0.35, () => ctx.subtitle('—Miren… allá arriba.', 0.95));
    let who = -1;
    TALK.forEach(([at, line], i) => {
      if (sT > SUM.bowl + at && sT < SUM.balloon) who = i;
      once(`habla${i}`, sT > SUM.bowl + at + 0.12, () => {
        audio('chizito-voz', 0.8);
        ctx.subtitle(line, 1.35);
      });
    });
    once('fiesta', sT > SUM.balloon + 0.15, () => {
      audio('logro', 0.8);
      ctx.subtitle('—¡Sííí! ¡Lo logramos!', 1.6);
    });
    once('fuego', sT > SUM.fire + 0.05, () => ctx.drama('¡PUUUM!', 0.85));
    once('grita', sT > SUM.kid + 0.1, () => {
      audio('nene-grito', 1);
      ctx.drama('¡AAAAAH!', 1.3);
    });
    once('llora', sT > SUM.run, () => {
      audio('nene-llora', 1);
      ctx.drama('¡MAMÁÁÁ!', 1.6);
    });
    once('derrite', sT > SUM.melt, () => {
      audio('derrite', 1);
      shots.shake(0.02);
    });
    once('montana', sT > SUM.melt + 0.7, () => ctx.subtitle('—Uy.', 1.6));
    if (sT > SUM.melt && sT < SUM.kid) shots.shake(0.004);
    // Cámara.
    const shot = sT < SUM.walk ? 0 : sT < SUM.tug ? 1 : sT < SUM.bowl ? 2 : sT < SUM.balloon ? (who < 0 ? 3 : 10 + who) : sT < SUM.melt ? 4 : sT < SUM.kid ? 6 : 5;
    const cut = shots.is(shot);
    const P = (from: THREE.Vector3, a: THREE.Vector3, ka: number, b: THREE.Vector3, kb: number, y: number): THREE.Vector3 => from.clone().addScaledVector(a, ka).addScaledVector(b, kb).add(new THREE.Vector3(0, y, 0));
    let focus = c;
    if (shot === 0) {
      const edgeP = topC.clone().addScaledVector(o, topR);
      shots.to(P(topC, o, -0.055 + 0.012 * sT, side, 0.03, 0.062), edgeP.add(new THREE.Vector3(0, 0.012 * sm(sT, 1.9, 2.9), 0)), 6, 30, dt, cut);
    } else if (shot === 1) shots.to(P(home, outward(edgeA + (Math.PI * 2) / 3), 0.17, side, 0, 0.034), home.clone().addScaledVector(o, 0.03).add(new THREE.Vector3(0, 0.033, 0)), 4, 27 + 5 * walk, dt, cut);
    else if (shot === 2) {
      // Con la vela en alto: en diagonal (de frente la vela le tapa la cara) y con él arriba del texto grande.
      const from = carried ? outward(gap(aDown + Math.PI / 3)) : outward(edgeA - (Math.PI * 2) / 3);
      shots.to(P(c, from, carried ? 0.21 : 0.15, side, 0, carried ? -0.006 : 0.004), c.clone().add(new THREE.Vector3(0, 0.014 + 0.006 * lift, 0)), 3.5, 27, dt, cut);
    } else if (shot === 3) {
      // Desde atrás del bowl: ellos en primer plano y, allá arriba, la luz.
      const from = P(bowlAt, down, 0.32, dSide, 0.03, 0.12);
      if (cut) crowd.cast(from);
      shots.to(from, new THREE.Vector3(topC.x, topY * 0.42, topC.z), 1.5, 22 + 3 * sm(sT, SUM.bowl, SUM.bowl + 1.9), dt, cut);
      crowd.jump(sT, 0.012);
      focus = bowlAt;
    } else if (shot >= 10) {
      // DE A UNO: primer plano del que habla, un lado y el otro.
      const tt = sT - SUM.bowl - TALK[who][0];
      const h = crowd.speak(who, tt).clone().add(new THREE.Vector3(0, 0.012, 0));
      shots.to(P(h, down, 0.105 - 0.008 * tt, dSide, who % 2 ? -0.055 : 0.055, 0.012), h, 8, 46, dt, cut);
      focus = h;
    } else if (shot === 4) shots.to(P(c, down, 0.36, dSide, -0.23, 0.035), c.clone().lerp(fired ? c : balloon.getWorldPosition(new THREE.Vector3()), 0.3 * bk).add(new THREE.Vector3(0, -0.035, 0)), 3, 22, dt, cut);
    else if (shot === 5) {
      // EL NENE: el resplandor en la cara, el grito, y se va corriendo.
      const h = ctx.kidHead();
      if (cut) kidEye.copy(h).add(new THREE.Vector3(-0.62, 0.02, 0.3));
      shots.to(kidEye, h, sT < SUM.run ? 12 : 2.2, sT < SUM.run ? 34 + 8 * (sT - SUM.kid) : 28, dt, cut, sT < SUM.run ? 0.012 * Math.sin(sT * 40) : 0);
      focus = h;
    } else if (shot === 6) {
      // Desde la mesa: el costado se viene abajo como lava sobre sí mismo.
      const eye = topC.clone().addScaledVector(down, 1.35 + 0.12 * melt).addScaledVector(dSide, 1.05).setY(0.78 + 0.1 * melt);
      shots.to(eye, topC.clone().addScaledVector(down, 0.12).setY(topY * lerp(0.72, 0.5, melt)), 2.5, 19, dt, cut);
      focus = topC;
    }
    if (shot !== 3 && shot < 10) crowd.home();
    shots.focus(focus, shot === 0 ? 7 : shot >= 10 ? 9 : 14);
    shots.sun(shot === 3 || shot >= 10 ? bowlAt : shot === 5 ? ctx.kidHead() : shot === 6 ? topC.clone().setY(0.6) : topC);
    crumbs.update(dt);
    if (sT > SUM.go) toSkis();
  };
  const kidEye = new THREE.Vector3();

  /** A bajar, sin volver al armado: con qué, lo encuentra ahí arriba. */
  const toSkis = (): void => {
    if (mode === 'done') return;
    mode = 'done';
    ctx.summitDone();
  };

  const step = (inp: ReturnType<typeof input>): void => {
    if (mode === 'climb') {
      // Partido no avanza el motor: sus eventos viejos no se vuelven a leer (si no, se partía cada cuadro).
      if (broke) return;
      stepClimb(s, world, inp);
      climbEvents();
      // La canela del 75 %: la primera vez se parte.
      if (!slipped && mode === 'climb' && s.phase === 'climb' && s.on >= 0 && !s.mv && world.holds[s.on].h >= 0.75 * topY - 1e-3) startSlip();
    } else if (mode === 'summit' && inp.jump && sT > 0.6) toSkis();
  };

  return {
    update(dt) {
      if (warm && !--warm) hill.melt(0);
      const inp = input();
      // La caída va en cámara lenta (motor y dibujo): da tiempo a ver el vacío y a atajarse.
      acc += mode === 'climb' && s.phase === 'fall' ? dt * 0.4 : dt;
      let n = 0;
      while (acc >= CLIMB.dt && n < 6) {
        acc -= CLIMB.dt;
        n++;
        // Lo apretado se gasta recién cuando el motor lo lee: en un cuadro sin paso (monitor de más de 60 Hz) antes se perdía.
        ctx.edges.clear();
        step(n === 1 ? inp : { ...inp, jump: false });
        if ((mode as string) === 'done') return;
      }
      if (n === 6) acc = 0;
      if (mode === 'climb') drawClimb(dt, inp.look);
      else if (mode === 'slip') drawSlip(dt);
      else drawSummit(dt);
      shots.tick(dt);
    },
    kid() {
      if (mode !== 'summit' || sT < SUM.balloon) return { mood: 'eat' };
      const look = topC.clone().add(new THREE.Vector3(0, 0.1, 0));
      if (sT < SUM.fire + 0.15) return { mood: 'look', look };
      return sT < SUM.run - 0.5 ? { mood: 'scared', look } : { mood: 'cry', away: Math.max(0, sT - SUM.run) * 1.5 };
    },
    dispose() {
      added.forEach((o) => scene.remove(o));
      dropMesh.forEach((m) => scene.remove(m));
      Object.values(dropLook).forEach((d) => (d.geo.dispose(), d.mat.dispose()));
      unsmash();
      crumbs.clear();
      candle.dispose();
      hill.dispose();
      holds.dispose();
      ctx.cine(false);
      balloon.userData.at = null;
      crowd.home();
      g.stage.aberration.offset.set(0, 0);
      ui.classList.remove('climbing', 'noskip');
      els.forEach((e) => e.remove());
      keysEl.innerHTML = keysOld;
      st.remove();
    },
    debug: () => ({ mode, climb: { a: s.a, h: s.h, grip: s.grip, phase: s.phase, t: s.t, wait: s.wait, mv: !!s.mv, target: s.target, far: s.far, on: s.on }, main: world.main, holds: world.holds, sT, topY }),
    cheat(what) {
      const put = (h: number): number => {
        const on = world.main.find((i) => world.holds[i].h >= h && !/banana|arandano/.test(world.holds[i].kind))!;
        Object.assign(s, { phase: 'climb', on, mv: null, wait: 0, grip: 1, a: world.holds[on].a, h: world.holds[on].h - CLIMB.hand });
        cutIn = true;
        return on;
      };
      if (what === 'high') (slipped = true), put(0.87 * topY);
      if (what === 'slip') put(0.75 * topY);
      if (what === 'summit') {
        slipped = true;
        const main = world.main;
        const from = main[main.length - 2];
        put(world.holds[from].h - 1e-6);
        Object.assign(s, { on: from, a: world.holds[from].a, h: world.holds[from].h - CLIMB.hand, mv: { t: 0, n: CLIMB.moveFrames, a0: world.holds[from].a, h0: world.holds[from].h - CLIMB.hand, to: main[main.length - 1], from, air: false } });
      }
      const at = (SUM as Record<string, number>)[what];
      if (at && mode === 'summit') sT = at - 0.02;
      if (what === 'drop') s.nextDrop = 1;
      if (what === 'hang') Object.assign(s, { grip: 0.001 });
    },
  };
}
