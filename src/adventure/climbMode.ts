/**
 * LA ESCALADA, EL RESBALÓN, LA CIMA y LA BAJADA, dibujadas (motores puros: `climb.ts` y `slope.ts`; esto pone el chizito, la vela, la
 * cámara, el HUD y las escenas). Lo arma `mount.ts` al llegar a la torta con brazos; mientras dura, la aventura no avanza.
 *
 * ESCALADA: cámara CONTRAPICADA (abajo y afuera: se ve lo que cae); C mira para abajo. Las manos se CLAVAN en la torta y el cuerpo
 * sube sobre ellas. SIN AGARRE: cuelga de una mano con MIEDO; si se cae, cámara lenta; contra la mesa SE PARTE.
 * EL RESBALÓN (al 75 %, una vez): la mano que patina en primerísimo plano · se abre como una puerta y se le ve la cara del susto ·
 * cae dos pisos (de arriba, con vértigo; de abajo) · queda colgado de UNA mano · el bowl allá abajo, mirándolo · se levanta.
 * LA CIMA: la cámara ya está arriba, al lado de la vela, y él ASOMA por el borde: una mano, la otra, los ojos. Abraza la vela,
 * tironea, la arranca y la levanta (la señal). El globo se prende fuego, lo TUESTA y el costado de la torta que da a la mesa SE
 * DERRITE: una montaña. LA BAJADA: esquía con la vela en brazos; la llama es la vida. ESPACIO saltea las escenas.
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import type { FighterModel } from '../creature/fight/fighter';
import type { FighterView } from '../creature/fight/render';
import { qFromTo, QI, type Q } from '../creature/fight/quat';
import type { V3 } from '../creature/types';
import { ownMeshes } from '../creature/resolve';
import { CONFIG } from '../config';
import { Crumbs } from '../fx/Crumbs';
import type { WorriedFace } from './face';
import { AMB, createAmbush, type Ambush } from './ambush';
import { createCandle, glowTexture } from './candle';
import { CLIMB, createClimb, respawnClimb, SLIP, stepClimb, tierAt, type ClimbState, type ClimbWorld, type Drop, type DropKind, type Tier } from './climb';
import { createSlope, createSlopeRun, SLOPE, stepSlope, type SlopeState } from './slope';
import { buildSlopeView } from './slopeView';

export interface ClimbCtx {
  game: () => Game;
  ui: HTMLElement;
  view: FighterView;
  model: FighterModel;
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
  /** Marco del luchador ↔ marco del chizito y del mundo. */
  rootPoint(v: readonly number[]): THREE.Vector3;
  fighterDir(w: THREE.Vector3, q: THREE.Quaternion): V3;
  /** Cosas de la mesa: las que asoman de la montaña son obstáculos. */
  blocks: { x: number; z: number; r: number; top: number }[];
  /** Llegó abajo con la vela. */
  arrived(): void;
  keys: Set<string>;
  edges: Set<string>;
  /** La cara de ketchup preocupada (miedo) y cómo se parte una pieza contra la mesa (los dos, de `mount.ts`). */
  face: () => WorriedFace | null;
  breakGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry[];
}

export interface ClimbMode {
  update(dt: number): void;
  dispose(): void;
  /** Para pruebas y capturas: estado, y saltar a un momento. */
  debug(): unknown;
  cheat(what: 'slip' | 'summit' | 'melt' | 'slope' | 'finish' | 'ambush' | 'drop' | 'hang' | 'high'): void;
}

const CSS = `
#adv.climbing .eye,#adv.climbing .clock,#adv.climbing .goal{display:none}
#adv .grip{position:absolute;left:24px;top:50%;transform:translateY(-50%);width:20px;height:210px;border-radius:12px;background:rgba(20,12,6,.45);box-shadow:0 0 0 3px rgba(255,255,255,.85);overflow:hidden;display:none}
#adv.climbing .grip{display:block}
#adv .grip i{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#ffe36b,#ffb02e);transition:background .2s}
#adv .grip.low i{background:linear-gradient(#ff7a59,#e0262b);animation:advGrip .35s infinite alternate}
#adv .grip b{position:absolute;left:30px;bottom:-4px;font:900 14px/1 Nunito,system-ui;color:#fff;text-shadow:0 2px 0 #0008;white-space:nowrap;transform:rotate(-90deg);transform-origin:left bottom}
@keyframes advGrip{to{opacity:.55}}
#adv .bwarn{position:absolute;font:900 34px/1 Bungee,Nunito,system-ui;color:#ffd23f;text-shadow:0 3px 0 #a3410f,0 0 12px #000a;transform:translate(-50%,-120%);display:none;animation:advBw .25s infinite alternate}
@keyframes advBw{to{transform:translate(-50%,-140%) scale(1.15)}}
#adv .height{position:absolute;left:58px;top:50%;transform:translateY(-50%);height:210px;width:6px;border-radius:3px;background:rgba(255,255,255,.35);display:none}
#adv.climbing .height{display:block}
#adv .height i{position:absolute;left:-5px;width:16px;height:16px;border-radius:50%;background:#f6cb43;box-shadow:0 0 0 2px #fff;transform:translateY(50%)}
#adv .height s{position:absolute;left:-4px;width:14px;height:3px;background:#fff}
#adv .hands{position:absolute;right:36px;bottom:70px;display:none;gap:14px;align-items:flex-end}
#adv.climbing .hands{display:flex}
#adv .hands kbd{display:grid;place-items:center;width:54px;height:54px;border-radius:12px;background:#fff8;color:#3a2410;font:900 26px/1 Bungee,Nunito,system-ui;box-shadow:0 5px 0 #0005;transition:transform .12s,background .12s}
#adv .hands kbd small{display:block;font:800 10px/1 Nunito,system-ui;margin-top:-10px}
#adv .hands kbd.on{background:#ffd23f;transform:translateY(-6px) scale(1.12);box-shadow:0 6px 0 #a3410f}
#adv .hands kbd.press{transform:translateY(3px) scale(.95);box-shadow:0 1px 0 #0005}
#adv .hands b{font:900 15px/1 Bungee,Nunito,system-ui;color:#ffd23f;text-shadow:0 2px 0 #a3410f;min-width:90px;text-align:center;opacity:0;transition:opacity .2s;align-self:center}
#adv .hands b.on{opacity:1}
#adv .grabp{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font:900 58px/1 Bungee,Nunito,system-ui;color:#fff;text-shadow:0 5px 0 #e0262b,0 0 22px #000c;display:none;text-align:center}
#adv .grabp small{display:block;font:900 22px/1.4 Nunito,system-ui;color:#ffd23f}
#adv .grabp.on{display:block;animation:advGrab .18s infinite alternate}
#adv .run{position:absolute;left:26px;top:50%;transform:translateY(-50%);display:none;align-items:center;gap:16px}
#adv.sloping .run{display:flex}#adv.sloping .grip,#adv.sloping .height,#adv.sloping .hands{display:none!important}
#adv .run .flame{width:58px;height:76px;display:grid;place-items:end center;filter:drop-shadow(0 3px 0 #0d1024)}
#adv .run .flame i{width:46px;height:62px;background:radial-gradient(ellipse at 50% 78%,#fff6c9 0 22%,#ffd23f 38%,#ff7a1a 78%);border-radius:52% 48% 50% 50%/72% 70% 34% 32%;transform-origin:50% 100%;transition:transform .25s;animation:advFl .28s infinite alternate}
@keyframes advFl{to{border-radius:46% 54% 50% 50%/78% 66% 32% 34%;filter:brightness(1.12)}}
#adv .run .flame.low i{background:radial-gradient(ellipse at 50% 78%,#fff,#7ab6ff 60%,#3b5bd0)}
#adv .run .hill{position:relative;width:8px;height:230px;border-radius:6px;background:#fff8;box-shadow:0 0 0 3px #0d1024}
#adv .run .hill i{position:absolute;left:50%;width:20px;height:20px;border-radius:50%;background:#ffd23f;box-shadow:0 0 0 3px #0d1024;transform:translate(-50%,-50%)}
#adv .run .hill s{position:absolute;left:-5px;width:18px;height:4px;border-radius:2px;background:#e0262b}#adv .run .hill s.ok{background:#3fb950}
@keyframes advGrab{to{transform:translate(-50%,-50%) scale(1.1)}}
`;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const nrm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const sm = THREE.MathUtils.smoothstep;
const UP = new THREE.Vector3(0, 1, 0);

export function startClimb(ctx: ClimbCtx): ClimbMode {
  const g = ctx.game();
  const scene = g.stage.scene;
  const cam = g.stage.camera;
  const ui = ctx.ui;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const hud = document.createElement('div');
  hud.innerHTML = `<div class="grip"><i></i><b>AGARRE</b></div><div class="height"><i></i></div><div class="bwarn">!</div><div class="hands"><kbd data-h="-1">Q<small>izq.</small></kbd><b>RITMO</b><kbd data-h="1">W<small>der.</small></kbd></div><div class="grabp">¡AGARRATE!<small>Q o W ¡AHORA!</small></div><div class="run"><div class="hill"><i></i></div><div class="flame"><i></i></div></div>`;
  ui.append(...Array.from(hud.children));
  const gripEl = ui.querySelector('.grip') as HTMLElement;
  const gripBar = gripEl.querySelector('i') as HTMLElement;
  const heightEl = ui.querySelector('.height') as HTMLElement;
  const bwarn = ui.querySelector('.bwarn') as HTMLElement;
  const handsEl = ui.querySelector('.hands') as HTMLElement;
  const kQ = handsEl.querySelector('[data-h="-1"]') as HTMLElement;
  const kW = handsEl.querySelector('[data-h="1"]') as HTMLElement;
  const rhythmEl = handsEl.querySelector('b') as HTMLElement;
  const grabEl = ui.querySelector('.grabp') as HTMLElement;
  const runEl = ui.querySelector('.run') as HTMLElement;
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const keysTxt = keysEl.textContent;
  keysEl.textContent = '↑ mantenida: trepar · Q W alternadas con ritmo: más rápido · ← → de costado · ↓ bajar · los BORDES te dan aire · C mirar para abajo · Esc salir';
  ui.classList.add('climbing');

  const cake = scene.getObjectByName('torta')!;
  const tiers = cake.userData.tiers as Tier[];
  const world: ClimbWorld = { tiers, drips: cake.userData.drips as { tier: number; a: number }[], seed: (Math.random() * 1e9) | 0 };
  const last = tiers.length - 1;
  const topY = tiers[last].top;
  const p0 = g.pivot.position;
  const s: ClimbState = createClimb(world, Math.atan2(p0.z - tiers[0].z, p0.x - tiers[0].x));
  const hinchada = scene.getObjectByName('hinchada');
  const bowlAt = hinchada ? hinchada.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(-0.2, 0, -0.35);
  const crowd: { o: THREE.Object3D; y: number; ph: number }[] = [];
  hinchada?.traverse((o) => {
    if (o !== hinchada && o.parent && o.parent !== hinchada && (o as THREE.Mesh).isMesh) crowd.push({ o, y: o.position.y, ph: Math.random() * 6 });
  });
  // Altura de cada piso en la barra del costado (marcas).
  for (const t of tiers) {
    const m = document.createElement('s');
    m.style.bottom = `${(t.top / topY) * 100}%`;
    heightEl.appendChild(m);
  }
  const heightDot = heightEl.querySelector('i') as HTMLElement;

  // ── Cosas de la escena (todas se crean ya y se dibujan desde el primer cuadro: compilan acá, no en la cima). ──
  const added: THREE.Object3D[] = [];
  const add = <T extends THREE.Object3D>(o: T): T => {
    o.frustumCulled = false;
    o.traverse((c) => (c.frustumCulled = false));
    scene.add(o);
    added.push(o);
    return o;
  };
  // Lo que cae, todo sano: arándanos, almendras y copos de avena.
  const berryMat = new THREE.MeshPhysicalMaterial({ color: '#2f3a7a', roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color('#9aa6d8') });
  const berryGeo = new THREE.SphereGeometry(0.0085, 14, 10);
  const dropLook: Record<DropKind, { geo: THREE.BufferGeometry; mat: THREE.Material }> = {
    berry: { geo: berryGeo, mat: berryMat },
    almond: { geo: new THREE.SphereGeometry(0.008, 14, 10).scale(1.7, 0.75, 1.05), mat: new THREE.MeshStandardMaterial({ color: '#b5713a', roughness: 0.7 }) },
    flake: { geo: new THREE.CylinderGeometry(0.009, 0.0075, 0.0016, 9), mat: new THREE.MeshStandardMaterial({ color: '#e6cf98', roughness: 0.85 }) },
  };
  const dropMesh = new Map<Drop, THREE.Mesh>();
  // Uno de cada uno ya en escena (escondido abajo de la mesa) para que compilen ahora.
  for (const k of Object.keys(dropLook) as DropKind[]) add(new THREE.Mesh(dropLook[k].geo, dropLook[k].mat)).position.set(0, -5, 0);
  const glowTex = glowTexture();
  // LA BOLA DE FUEGO del globo: llamaradas que se abren, pasan de amarillo a rojo y terminan en humo.
  const fire = add(new THREE.Group());
  const flameMat = Array.from({ length: 30 }, () => new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const puffAt = flameMat.map((m, i) => {
    const sp = new THREE.Sprite(m);
    fire.add(sp);
    const a = i * 2.4;
    const r = 0.35 + 0.65 * ((i * 0.618) % 1);
    return { sp, d: new THREE.Vector3(Math.cos(a) * r, 0.5 * Math.sin(i * 1.7), Math.sin(a) * r), late: ((i * 0.37) % 1) * 0.32 };
  });
  const FIRE = ['#fffbe0', '#ffe14d', '#ffb01f', '#ff6a14', '#8f7465'].map((c) => new THREE.Color(c));
  const blaze = (f: number): void => {
    for (const { sp, d, late } of puffAt) {
      const k = (f - late) / 1.15;
      sp.visible = k > 0 && k < 1;
      if (!sp.visible) continue;
      const g1 = 1 - Math.exp(-k * 5);
      sp.position.copy(d).multiplyScalar(0.125 * g1).add(new THREE.Vector3(0, 0.1 * k * k + 0.03 * Math.abs(d.x), 0));
      sp.scale.setScalar((0.05 + 0.085 * g1) * (0.75 + 0.5 * ((late * 41) % 1)));
      const c = k * 1.35 * (FIRE.length - 1);
      const n = Math.min(FIRE.length - 2, Math.floor(c));
      sp.material.color.copy(FIRE[n]).lerp(FIRE[n + 1], Math.min(1, c - n));
      sp.material.opacity = Math.min(1, (1 - k) * 1.8) * (k > 0.6 ? 0.8 : 1);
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
  const hideBalloon = (): void => {
    balloon.userData.at = new THREE.Vector3(0, -10, 0);
  };
  // LA VELA y LA MONTAÑA (el costado de la torta que da a la mesa): del centro de la cima hasta el bowl.
  const candle = createCandle(scene, cake, ctx.model, ctx.rootPoint);
  const toBowl = bowlAt.clone().sub(new THREE.Vector3(tiers[last].x, 0, tiers[last].z)).setY(0);
  const down = toBowl.clone().normalize();
  const aDown = Math.atan2(down.z, down.x);
  const finish = bowlAt.clone().addScaledVector(down, -0.34);
  const slope = createSlope({ from: [tiers[last].x, tiers[last].z], to: [finish.x, finish.z], top: topY, seed: world.seed, blocks: ctx.blocks });
  const hill = buildSlopeView(scene, slope, cake);
  hill.melt(1); // se ve un cuadro (compila acá, no en la cima)
  let warm = 2;
  let run: SlopeState | null = null;

  // ── Tostado: los materiales del chizito se oscurecen (y vuelven al salir). ──
  const toastMats = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  g.pivot.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
    for (const mm of Array.isArray(m) ? m : m ? [m] : []) if (mm.color && !toastMats.has(mm)) toastMats.set(mm, mm.color.clone());
  });
  const TOAST = new THREE.Color('#b85a14');
  const toast = (k: number): void => toastMats.forEach((c, m) => m.color.copy(c).lerp(TOAST, k * 0.72));

  // ── Mundo: dónde está un punto de la pared. ──
  const OFF = 0.012;
  const wallPos = (a: number, h: number, out = new THREE.Vector3(), extra = 0): THREE.Vector3 => {
    const T = tiers[tierAt(world, h)];
    return out.set(T.x + Math.cos(a) * (T.r + OFF + extra), h, T.z + Math.sin(a) * (T.r + OFF + extra));
  };
  const outward = (a: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  /** Mirando hacia la torta (la cara contra la pared). */
  const faceIn = (a: number): number => Math.atan2(-Math.cos(a), Math.sin(a));

  // ── Extremidades: hacia dónde apunta cada una (marco del luchador: f adelante, u arriba, s costado), suavizado. ──
  const limbs = ctx.model.limbs;
  const sideOf = limbs.map((l) => (l.dir[2] >= 0 ? 1 : -1));
  const aimNow: V3[] = limbs.map((l) => [...l.dir] as V3);
  const poseLimbs = (dt: number, target: (k: number, side: number, role: string) => V3 | null, rate = 14): void => {
    const qs: Q[] = limbs.map((l, k) => {
      const t = l.rigid ? null : target(k, sideOf[k], l.role);
      if (!t) return QI();
      aimNow[k] = nrm(mix(aimNow[k], nrm(t), Math.min(1, dt * rate)));
      return qFromTo(l.dir, aimNow[k]);
    });
    ctx.view.limbs!(qs);
  };
  const toWorld = (v: THREE.Vector3, c: THREE.Vector3, q: THREE.Quaternion): THREE.Vector3 => v.applyQuaternion(q).add(c);
  const hip = (k: number, c: THREE.Vector3, q: THREE.Quaternion): THREE.Vector3 => toWorld(ctx.rootPoint(limbs[k].pivot), c, q);
  /** Punta de una extremidad, con la dirección `d` (o la que tiene ahora). */
  const tipOf = (k: number, c: THREE.Vector3, q: THREE.Quaternion, d: V3 = aimNow[k]): THREE.Vector3 => {
    const l = limbs[k];
    const n = nrm(d);
    return toWorld(ctx.rootPoint([l.pivot[0] + n[0] * l.reach, l.pivot[1] + n[1] * l.reach, l.pivot[2] + n[2] * l.reach]), c, q);
  };
  /** Dirección para que la extremidad `k` toque el punto `p` del mundo. */
  const aimAt = (k: number, c: THREE.Vector3, q: THREE.Quaternion, p: THREE.Vector3): V3 => ctx.fighterDir(p.clone().sub(hip(k, c, q)), q);
  const arms = limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'arm' && !l.rigid);
  const legs = limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'leg');
  const legPair = [legs.find(({ k }) => sideOf[k] < 0) ?? legs[0], legs.find(({ k }) => sideOf[k] > 0) ?? legs[1]].filter(Boolean).map(({ k }) => k);
  /** Dónde tiene CLAVADA la mano cada brazo mientras trepa (el cuerpo sube sobre ellas). */
  const hold = new Map<number, THREE.Vector3>();
  let handOf = 0;
  const place = (c: THREE.Vector3, q: THREE.Quaternion): void => {
    g.pivot.position.copy(c);
    g.pivot.quaternion.copy(q);
    g.pivot.scale.set(1, 1, 1);
    g.pivot.updateMatrixWorld(true);
  };

  // ── Cámara ──
  const camPos = cam.position.clone();
  const camLook = new THREE.Vector3();
  cam.getWorldDirection(camLook).multiplyScalar(0.3).add(camPos);
  let lens = cam.getFocalLength();
  let shake = 0;
  const camTo = (tp: THREE.Vector3, tl: THREE.Vector3, rate: number, focal: number, dt: number, cut = false, roll = 0): void => {
    const k = cut ? 1 : 1 - Math.exp(-dt * rate);
    camPos.lerp(tp, k);
    camLook.lerp(tl, k);
    lens += (focal - lens) * (cut ? 1 : Math.min(1, dt * 3));
    cam.setFocalLength(lens);
    cam.position.copy(camPos);
    if (shake > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
    cam.up.set(0, 1, 0);
    cam.lookAt(camLook);
    if (roll) cam.rotateZ(roll);
    cam.updateMatrixWorld();
    shake *= Math.exp(-dt * 8);
  };
  const sunTo = (p: THREE.Vector3): void => {
    g.stage.sun.target.position.copy(p);
    g.stage.sun.position.copy(p).addScaledVector(CONFIG.light.direction, 1.5);
    g.stage.sun.target.updateMatrixWorld();
  };

  // ── Estado de la secuencia ──
  let mode: 'climb' | 'summit' | 'slope' | 'ambush' | 'done' = 'climb';
  let acc = 0;
  let sT = 0;
  const told = { drip: false, ledge: false, rhythm: false, low: false };
  /** Cosas de una escena que pasan UNA vez (sonidos, textos): por nombre. */
  const done = new Set<string>();
  const once = (id: string, at: boolean, f: () => void): void => {
    if (!at || done.has(id)) return;
    done.add(id);
    f();
  };
  let lastShot = -1;
  let fired = false;
  /** Mirar para abajo un momento (patinó, le pegó algo): segundos que quedan. */
  let peek = 0;
  let crumbT = 0;
  let scared = false;
  let edgeA = s.a;
  /** Contra la mesa: pedazos que vuelan y cuánto hace. */
  let broke: { t: number; parts: { o: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3 }[]; hidden: THREE.Object3D[] } | null = null;
  let pressT = { q: 0, w: 0 };
  const audio = (id: Parameters<Game['audio']['play']>[0], k = 1): void => g.audio.play(id, k);
  ctx.say('¡A TREPAR!<small>mantené ↑ para subir · Q W alternadas: más rápido</small>', 2.8);

  const input = (): { lr: number; down: boolean; up: boolean; hand: number; jump: boolean; look: boolean } => {
    const h = (...c: string[]): boolean => c.some((k) => ctx.keys.has(k));
    const e = (c: string): boolean => ctx.edges.has(c);
    const hand = e('KeyQ') ? -1 : e('KeyW') ? 1 : 0;
    if (hand < 0) pressT.q = 0.12;
    if (hand > 0) pressT.w = 0.12;
    const r = { lr: (h('ArrowLeft', 'KeyA') ? 1 : 0) - (h('ArrowRight', 'KeyD') ? 1 : 0), down: h('ArrowDown', 'KeyS'), up: h('ArrowUp'), hand, jump: e('Space'), look: h('KeyC') };
    ctx.edges.clear();
    return r;
  };

  const climbEvents = (): void => {
    for (const e of s.events) {
      if (e.type === 'rhythm' && !told.rhythm) {
        told.rhythm = true;
        ctx.say('¡RITMO!<small>con ritmo trepás más rápido y te cansás menos</small>', 1.6);
      }
      if (e.type === 'ledge') {
        audio('drop', 0.3);
        if (!told.ledge) {
          told.ledge = true;
          ctx.say('¡UN BORDE!<small>acá recuperás el agarre</small>', 1.6);
        }
      }
      if (e.type === 'hang') {
        audio('escalada-resbala', 0.9);
        audio('miedo', 0.9);
        shake = 0.01;
        ctx.say('¡SE SUELTA!<small>apretá ↑, Q o W: ¡agarrate!</small>', 1.5);
      }
      if (e.type === 'saved') {
        audio('agarrate', 0.8);
        ctx.say('¡UFF!', 1);
      }
      if (e.type === 'fall') {
        audio('miedo', 0.8);
        ctx.subtitle('—¡Nooo…!', 1.4);
      }
      if (e.type === 'grabNow') audio('pick', 0.5);
      if (e.type === 'catch') {
        audio('agarrate', 1);
        shake = 0.014;
        ctx.say('¡TE AGARRASTE!', 1.2);
      }
      if (e.type === 'smash') smash();
      if (e.type === 'dropWarn') audio('pick', 0.3);
      if (e.type === 'dropHit') {
        const d = s.drops[e.i];
        audio('arandano', d?.kind === 'almond' ? 1 : 0.7);
        shake = d?.kind === 'flake' ? 0.004 : 0.012;
        crumbs.emit(g.pivot.position, UP.clone().negate(), 2);
        ctx.say(d?.kind === 'almond' ? '¡TOC!<small>una almendra: mirá arriba, el "!" avisa</small>' : d?.kind === 'flake' ? '¡FLAP!<small>un copo de avena</small>' : '¡PLAF!<small>un arándano: mirá arriba, el "!" avisa</small>', 1.3);
      }
      if (e.type === 'slip') {
        ctx.say('', 0);
        done.clear();
        lastShot = -1;
        gripEl.style.display = heightEl.style.display = handsEl.style.display = 'none';
      }
      if (e.type === 'resolve') {
        ctx.cine(false);
        ctx.face()?.set(0);
        gripEl.style.display = heightEl.style.display = handsEl.style.display = '';
        lastShot = -1;
        hold.clear();
      }
      if (e.type === 'summit') {
        mode = 'summit';
        sT = 0;
        audio('round', 0.9);
        gripEl.style.display = heightEl.style.display = handsEl.style.display = 'none';
        bwarn.style.display = 'none';
        grabEl.classList.remove('on');
        done.clear();
        lastShot = -1;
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
    shake = 0.03;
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
  let sway = 0;
  const drawClimb = (dt: number, look: boolean): void => {
    if (s.phase === 'slip') return drawSlip(dt);
    const hang = s.phase === 'hang';
    const falling = s.phase === 'fall';
    const fc = ctx.face();
    // Pegado a la pared mirándola; colgando, gira para mirar abajo (con miedo); cayendo, de espaldas al vacío.
    const turn = hang ? 0.55 : falling ? 1 : 0;
    const c = wallPos(s.a, s.h, new THREE.Vector3(), turn * 0.002 + (falling ? 0.02 : 0));
    c.y += ctx.foot;
    const heading = faceIn(s.a) + Math.PI * turn;
    const now = performance.now() / 1000;
    const fear = hang ? 1 : falling ? 1 : !s.ledge && s.grip < 0.25 ? 0.6 : 0;
    const tremble = fear * Math.sin(now * 55) * 0.04;
    const swing = hang ? Math.sin(now * 3.2) * 0.35 : falling ? Math.sin(now * 2) * 0.6 : 0;
    // El peso se pasa al lado de la mano que tira.
    sway += ((s.reach > 0 ? s.lastHand * 0.16 : 0) - sway) * Math.min(1, dt * 7);
    const lean = s.ledge ? 0.04 : 0.16;
    const q = broke ? ctx.standing(heading, Math.PI / 2, 0) : ctx.standing(heading, swing + tremble + sway, falling ? -0.6 : lean);
    if (broke) c.set(c.x, 0.012, c.z).addScaledVector(outward(s.a), 0.04);
    place(c, q);
    fc?.set(Math.min(1, fear));
    if (fear && !scared) {
      scared = true;
      if (!hang && !falling) audio('miedo', 0.5);
    }
    if (!fear) scared = false;
    // La mano que toca se clava más arriba en la torta y ahí queda: el cuerpo sube sobre ella.
    if (s.reach > 0 && handOf !== s.lastHand) {
      handOf = s.lastHand;
      for (const { l, k } of arms) {
        if (sideOf[k] !== handOf && arms.some((x) => sideOf[x.k] === handOf)) continue;
        const h = hip(k, c, q);
        const T = tiers[tierAt(world, h.y + l.reach * 0.7)];
        const ang = Math.atan2(h.z - T.z, h.x - T.x);
        hold.set(k, wallPos(ang, h.y + l.reach * 0.8, new THREE.Vector3(), -OFF - 0.003));
      }
    }
    if (s.ledge || hang || falling || broke) {
      hold.clear();
      handOf = 0;
    }
    const frames = Math.max(1, Math.round(CLIMB.reach - s.streak * 1.5));
    const reachK = s.reach > 0 ? 1 - s.reach / frames : 1;
    poseLimbs(dt, (k, side, role) => {
      if (role === 'head') return null;
      if (hang) return role === 'arm' ? (side === 1 ? [0.15, 1, side * 0.15] : [0.5, Math.sin(now * 9 + k) * 0.6, side * 1]) : [0.4 * Math.sin(now * 11 + k * 2), -1, side * 0.5];
      if (falling) return role === 'arm' ? [0.3 * Math.sin(now * 8 + k), 1, side * 0.7] : [0.6 * Math.sin(now * 10 + k * 3), -0.6, side * 0.6];
      if (role === 'arm') {
        const at = hold.get(k);
        if (at && at.distanceTo(hip(k, c, q)) < limbs[k].reach * 1.35) return aimAt(k, c, q, at);
        return s.ledge ? [0.55, 0.15, side * 0.7] : [0.5, 0.4, side * 0.5];
      }
      const push = side === s.lastHand ? reachK : 1 - reachK;
      return s.ledge ? [0.08, -1, side * 0.18] : mix([0.6, -0.7, side * 0.25], [0.2, -1, side * 0.2], push);
    }, 18);
    // Migas: con miedo se le caen (cuelga, se cae).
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
      camTo(ground.clone().addScaledVector(o, 0.2).addScaledVector(side, 0.08).add(new THREE.Vector3(0, 0.06, 0)), ground, 3, 24, dt, b.t < dt * 1.5);
      g.stage.dof.focusBand = 10;
      g.stage.focusTarget.copy(ground);
      if (b.t > 2.8) {
        unsmash();
        respawnClimb(s);
        fc?.set(0);
        ctx.say('¡DE NUEVO!<small>desde abajo: alterná Q W y descansá en los bordes</small>', 2.2);
      }
    } else if (hang || falling || look || peek > 0) {
      // MIRAR PARA ABAJO: desde arriba de su hombro, el vacío (las migas caen hasta la mesa).
      lastShot = -1;
      const below = new THREE.Vector3(c.x, 0, c.z).addScaledVector(o, 0.1 + s.h * 0.15);
      const from = head.clone().addScaledVector(o, falling ? 0.09 : 0.12).addScaledVector(side, falling ? 0.03 : 0.04).add(new THREE.Vector3(0, falling ? 0.16 : 0.1, 0));
      camTo(from, c.clone().lerp(below, falling ? 0.5 : 0.35), falling ? 6 : 4, falling ? 18 : 16, dt);
      g.stage.dof.focusBand = 14;
      g.stage.focusTarget.copy(head);
    } else {
      // CONTRAPICADO: abajo y afuera, mirando hacia arriba (se ve lo que cae y la torta que sigue).
      lastShot = -1;
      const from = c.clone().addScaledVector(o, 0.11).addScaledVector(side, 0.04).add(new THREE.Vector3(0, -0.085, 0));
      from.y = Math.max(0.015, from.y);
      camTo(from, head.clone().add(new THREE.Vector3(0, 0.1, 0)).addScaledVector(o, -0.01), 2.5, 17, dt);
      g.stage.dof.focusBand = 10;
      g.stage.focusTarget.copy(head);
    }
    sunTo(c);
    crumbs.update(dt);
    // Lo que cae: en el borde temblando mientras avisa ("!" encima), después cae (el copo, girando).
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
        m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
        scene.add(m);
        dropMesh.set(b, m);
      }
      const T = tiers[tierAt(world, Math.max(0, b.h - 0.001))];
      m.position.set(T.x + Math.cos(b.a) * (T.r + OFF), b.h + 0.008, T.z + Math.sin(b.a) * (T.r + OFF));
      if (b.warn > 0) {
        m.position.x += Math.sin(s.frame * 1.3) * 0.0012;
        if (!warnAt || b.h < warnAt.y) warnAt = m.position.clone();
      } else m.rotation.x += dt * (b.kind === 'flake' ? 3 : 8);
    }
    if (warnAt && !broke) {
      const p = warnAt.clone().project(cam);
      bwarn.style.display = p.z < 1 ? 'block' : 'none';
      bwarn.style.left = `${THREE.MathUtils.clamp((p.x + 1) / 2, 0.05, 0.95) * innerWidth}px`;
      // Si se suelta fuera del cuadro, el "!" queda pegado al borde de arriba.
      bwarn.style.top = `${THREE.MathUtils.clamp(((1 - p.y) / 2) * innerHeight, 90, innerHeight - 120)}px`;
    } else bwarn.style.display = 'none';
    // HUD
    gripBar.style.height = `${Math.round(s.grip * 100)}%`;
    gripEl.classList.toggle('low', (s.grip < 0.3 && !s.ledge) || hang);
    heightDot.style.bottom = `${(s.h / topY) * 100}%`;
    const want = hang ? -s.lastHand || 1 : s.next;
    kQ.classList.toggle('on', s.phase === 'climb' ? want <= 0 && s.reach === 0 : hang && s.lastHand !== -1);
    kW.classList.toggle('on', s.phase === 'climb' ? want >= 0 && s.reach === 0 : hang && s.lastHand !== 1);
    pressT.q -= dt;
    pressT.w -= dt;
    kQ.classList.toggle('press', pressT.q > 0);
    kW.classList.toggle('press', pressT.w > 0);
    rhythmEl.textContent = s.streak >= 2 ? `RITMO ×${s.streak}` : '';
    rhythmEl.classList.toggle('on', s.streak >= 2);
    grabEl.classList.toggle('on', falling && s.grabAt >= 0 && s.grabLock <= 0);
    // Una vez: las gotas resbalan.
    const tt = tiers[tierAt(world, s.h)];
    if (!told.drip && !s.ledge && s.h > (tt.y0 + tt.top) / 2 && world.drips.some((p) => p.tier === tierAt(world, s.h) && Math.abs(wrap(p.a - s.a)) < CLIMB.dripW)) {
      told.drip = true;
      ctx.say('¡GOTA DE YOGUR!<small>resbala: corrette de costado</small>', 1.6);
    }
  };

  // ═════════ EL RESBALÓN (al 75 %) ═════════
  const T1 = SLIP.slide / 60;
  const T2 = T1 + SLIP.fall / 60;
  const T3 = T2 + SLIP.hang / 60;
  const T4 = T3 + SLIP.pull / 60;
  const ease = (x: number): number => 1 - (1 - THREE.MathUtils.clamp(x, 0, 1)) ** 3;
  const drawSlip = (dt: number): void => {
    ctx.cine(true);
    const t = s.t / 60;
    const o = outward(s.a);
    const side = new THREE.Vector3(-o.z, 0, o.x);
    const fc = ctx.face();
    const now = performance.now() / 1000;
    // La mano que aguanta (una sola) y el borde donde se agarra.
    const main = arms.find(({ k }) => sideOf[k] === (s.lastHand || 1)) ?? arms[0];
    const Ti = tiers.findIndex((T) => Math.abs(T.top - s.slipTo) < 1e-6);
    const TT = tiers[Math.max(0, Ti)];
    const edge = new THREE.Vector3(TT.x + o.x * (TT.r + 0.001), s.slipTo, TT.z + o.z * (TT.r + 0.001));
    const hanging = t >= T2;
    const tau = t - T2;
    const up = hanging ? sm(t, T3, T4 - 0.15) : 0;
    // Se abre como una puerta (se le ve la cara), cae de espaldas y al final vuelve a mirar la pared.
    const turn = t < T1 ? 0.85 * ease((t - 0.95) / 0.35) : hanging ? 0.85 * (1 - sm(t, T3, T3 + 0.6)) : 1;
    const heading = faceIn(s.a) + Math.PI * turn * (main && sideOf[main.k] > 0 ? 1 : -1);
    const swing = hanging ? 0.95 * Math.exp(-tau * 0.75) * Math.cos(tau * 4.6) * (1 - up) : t < T1 ? 0.25 * turn : 0.35 * Math.sin(now * 3);
    const pitch = hanging ? -0.22 * (1 - up) : t < T1 ? 0.1 : -0.75;
    const q = ctx.standing(heading, swing, pitch);
    const c = wallPos(s.a, s.h, new THREE.Vector3(), t < T1 ? 0.014 * turn : 0.03);
    c.y += ctx.foot;
    const upDir: V3 = [0.12, 1, main ? sideOf[main.k] * 0.08 : 0];
    if (hanging && main) {
      // Cuelga EXACTO de la punta de esa mano: el cuerpo se hamaca alrededor del borde.
      const tip = tipOf(main.k, new THREE.Vector3(), q, upDir);
      const hangC = edge.clone().sub(tip).addScaledVector(o, 0.004);
      const stand = wallPos(s.a, s.slipTo).add(new THREE.Vector3(0, ctx.foot, 0));
      c.lerpVectors(hangC, stand, up);
    }
    place(c, q);
    poseLimbs(dt, (k, sd, role) => {
      if (role === 'head') return null;
      const isMain = main && k === main.k;
      if (role === 'arm') {
        if (hanging) return isMain || (t > T3 && up < 0.9) ? (up > 0.02 ? aimAt(k, c, q, edge.clone().addScaledVector(side, isMain ? 0 : 0.02 * sd)) : upDir) : [0.7, 0.3 + 0.5 * Math.sin(now * (tau < 2 ? 11 : 3) + k), sd * 0.9];
        if (t < T1) return isMain ? [0.3, 1, sd * 0.15] : t < 0.95 ? [0.35, 1 - t * 0.5, sd * 0.3] : [0.5 + 0.4 * Math.sin(now * 13), 0.5, sd * 1];
        return [0.7 + 0.3 * Math.sin(now * 12 + k), 0.9, sd * 0.7];
      }
      if (hanging) return [0.35 * Math.sin(now * (tau < 2.4 ? 9 : 2.5) + k * 2) * (1 - up), -1, sd * 0.3];
      return t < T1 ? [0.25 + 0.4 * Math.sin(now * 15 + k * 2), -1, sd * 0.3] : [0.8 * Math.sin(now * 10 + k * 3), -0.5, sd * 0.6];
    }, 16);
    // El susto entra de golpe; se le va recién cuando decide no caerse.
    fc?.set(t < 0.95 ? 0 : t < 6.7 ? Math.min(1, (t - 0.95) * 8) : 1 - sm(t, 6.8, 7.3));
    const head = c.clone().add(new THREE.Vector3(0, ctx.tall * 0.2, 0).applyQuaternion(new THREE.Quaternion()));
    const hand = main ? tipOf(main.k, c, q) : head;
    crumbT -= dt;
    if (crumbT <= 0 && t < T2 + 1.2) {
      crumbT = t < T1 ? 0.16 : 0.07;
      crumbs.emit(t < 0.95 ? hand : c, new THREE.Vector3(0, -1, 0), 1);
    }
    once('patina', t > 0.05, () => audio('escalada-resbala', 0.7));
    once('latido', t > 0.3, () => audio('latido', 0.6));
    once('susto', t > 0.95, () => {
      audio('escalada-resbala', 1);
      audio('miedo', 1);
      shake = 0.012;
      ctx.subtitle('No. No, no, no…', 0.8);
    });
    once('cae', t > T1, () => {
      ctx.drama('¡NOOO!', 1.15);
      audio('caida', 0.5);
    });
    once('agarra', t > T2, () => {
      audio('agarrate', 1);
      audio('golpe-pesado', 0.6);
      shake = 0.05;
      g.stage.aberration.offset.set(0.008, 0.003);
      crumbs.emit(edge, o, 9);
    });
    once('latido2', t > T2 + 0.5, () => audio('latido', 1));
    once('l1', t > T2 + 0.75, () => ctx.subtitle('…Sigo acá.', 1.1));
    once('l2', t > 4.95, () => ctx.subtitle('Y ellos me están mirando. Todos.', 1.7));
    once('l3', t > 6.95, () => ctx.subtitle('Si me caigo yo, no los salva nadie.', 1.5));
    once('sube', t > T3 + 0.15, () => {
      ctx.drama('¡ARRIBA!', 1.1);
      audio('mano', 1);
    });
    g.stage.aberration.offset.multiplyScalar(Math.exp(-dt * 5));
    // Planos.
    const mid = T1 + 0.68;
    const shot = t < 0.95 ? 0 : t < T1 ? 1 : t < mid ? 2 : t < T2 ? 3 : t < 4.75 ? 4 : t < 6.7 ? 5 : t < T3 ? 6 : 7;
    const cut = shot !== lastShot;
    lastShot = shot;
    const V = (out: number, sd: number, y: number, from = c): THREE.Vector3 => from.clone().addScaledVector(o, out).addScaledVector(side, sd).add(new THREE.Vector3(0, y, 0));
    const sd = main ? sideOf[main.k] : 1;
    if (shot === 0) camTo(V(0.062 - 0.016 * t, -0.03 * sd, 0.012, hand), hand.clone().add(new THREE.Vector3(0, -0.004, 0)), 12, 44, dt, cut);
    else if (shot === 1) {
      // Zoom de golpe a la cara.
      lens = THREE.MathUtils.lerp(22, 60, ease((t - 0.95) / 0.4));
      camTo(V(0.21, 0.01, 0.012, head), head, 14, lens, dt, true, 0.06 * Math.sin(now * 21) * 0.3);
    } else if (shot === 2) {
      // Vértigo: la cámara baja con él mientras el lente se abre.
      const k = (t - T1) / 0.68;
      lens = THREE.MathUtils.lerp(38, 15, ease(k));
      const p0 = wallPos(s.a, s.slipFrom, new THREE.Vector3(), 0.03);
      camTo(V(0.03, 0.012, 0.19 - 0.06 * k, p0), c, 20, lens, dt, true, 0.35 * k);
    } else if (shot === 3) camTo(V(0.13, 0.05, -0.05, edge), c, 9, 22, dt, cut, -0.12);
    else if (shot === 4) camTo(V(0.085 - 0.012 * tau, 0.045 * sd, 0.068 - 0.006 * tau, edge), c.clone().lerp(edge, 0.35), 6, 24, dt, cut, 0.1 * Math.exp(-tau));
    else if (shot === 5) {
      // Lo que él ve: el bowl, allá abajo, y los chizitos saltando para mirarlo. Zoom lento.
      const from = wallPos(aDown, s.h + ctx.foot, new THREE.Vector3(), 0.06);
      lens = THREE.MathUtils.lerp(26, 92, ease((t - 4.75) / 1.7));
      camTo(from, bowlAt.clone().add(new THREE.Vector3(0, 0.05, 0)), 9, lens, dt, true);
    } else if (shot === 6) camTo(V(0.19 - 0.05 * (t - 6.7), 0.02, -0.03, head), head, 6, 40, dt, cut, 0.03 * sd);
    else camTo(V(0.24, 0.1 * sd, -0.05, edge), c.clone().lerp(edge, 0.5), 5, 24, dt, cut);
    crowd.forEach((p) => (p.o.position.y = p.y + (shot === 5 ? Math.max(0, Math.sin(now * 6 + p.ph)) * 0.008 : 0)));
    g.stage.dof.focusBand = shot === 0 ? 9 : 14;
    g.stage.focusTarget.copy(shot === 5 ? bowlAt : shot === 0 ? hand : head);
    sunTo(c);
    crumbs.update(dt);
  };

  // ═════════ LA CIMA ═════════
  /** Segundos: asoma · camina · abraza la vela · tironea · la arranca y la levanta · el bowl · el globo · fuego · se derrite · mira. */
  const SUM = { walk: 3.0, grab: 4.2, tug: 5.0, pop: 6.5, bowl: 8.1, balloon: 10.2, fire: 13.2, melt: 15.1, look: 18.7, go: 20.2 };
  const topC = new THREE.Vector3(tiers[last].x, topY, tiers[last].z);
  /** El hueco entre dos rodajas de banana del borde más cercano a ese ángulo (para asomar y para que no tapen la cámara). */
  const gap = (a: number): number => Math.round((a - 14 - Math.PI / 6) / (Math.PI / 3)) * (Math.PI / 3) + 14 + Math.PI / 6;
  const topR = tiers[last].r;
  const drawSummit = (dt: number): void => {
    sT += dt;
    ctx.cine(true);
    const now = sT;
    const o = outward(edgeA);
    const side = new THREE.Vector3(-o.z, 0, o.x);
    const home = candle.home();
    const low = candle.arms(0);
    const lift = sm(sT, SUM.pop + 0.15, SUM.pop + 1.1);
    const carried = sT >= SUM.pop;
    const melting = sT >= SUM.melt;
    const pose = candle.arms(lift);
    // Dónde está parado: asoma por el borde (sube a pulso, espía, se trepa), camina a la vela y después mira hacia la mesa.
    const peek = sm(sT, 0.75, 1.5) * 0.62 + sm(sT, 2.0, 2.75) * 0.38;
    const walk = sm(sT, SUM.walk, SUM.grab);
    const rim = topR + OFF;
    const near = low.grip[0];
    const c = new THREE.Vector3(home.x, topY, home.z).addScaledVector(o, THREE.MathUtils.lerp(sT < SUM.walk ? rim - 0.026 * sm(sT, 2.0, 2.75) : rim - 0.026, near, walk));
    c.y += THREE.MathUtils.lerp(-ctx.tall * 0.62, ctx.foot, sT < 2 ? peek : sm(sT, 2.0, 2.75) * 0.6 + 0.4 * peek);
    if (sT < 2) c.y = topY + THREE.MathUtils.lerp(-ctx.tall * 0.62, -ctx.tall * 0.1, sm(sT, 0.75, 1.5)) + Math.sin(sT * 9) * 0.0006;
    else if (sT < SUM.walk) c.y = topY + THREE.MathUtils.lerp(-ctx.tall * 0.1, ctx.foot, sm(sT, 2.0, 2.75));
    else c.y = topY + ctx.foot + Math.abs(Math.sin(now * 9)) * 0.003 * (sT < SUM.grab ? 1 : 0);
    // Tironea dos veces con todo el cuerpo; a la tercera sale y se va para atrás.
    const tugT = sT - SUM.tug;
    const tug = sT > SUM.tug && !carried ? Math.max(0, Math.sin((tugT / 0.75) * Math.PI * 2 - 0.6)) : 0;
    const back = carried ? Math.exp(-(sT - SUM.pop) * 3.2) * Math.sin(Math.min(1, (sT - SUM.pop) * 5) * Math.PI * 0.5) : 0;
    c.addScaledVector(o, 0.02 * back);
    const face = faceIn(edgeA);
    const toTable = Math.atan2(down.x, -down.z);
    const heading = face + wrap(toTable - face) * sm(sT, SUM.pop + 0.4, SUM.pop + 1.3);
    if (melting) c.copy(hill.point(0.06, 0)).y += ctx.foot;
    const wave = sT > SUM.bowl - 0.3 && sT < SUM.balloon ? Math.sin(sT * 4) : 0;
    const spy = sT < 2 ? Math.sin(sm(sT, 1.4, 2.0) * Math.PI * 2) * 0.35 : 0;
    const scare = sT > SUM.fire && sT < SUM.fire + 0.9 ? Math.sin(sT * 34) * 0.12 : 0;
    const q = ctx.standing(heading + spy, wave * 0.14 + scare, sT < SUM.walk ? 0.12 : -0.2 * tug - 0.35 * back);
    place(c, q);
    if (carried) candle.hold(c, q, pose.grip, THREE.MathUtils.lerp(gripFrac, 0.3, lift));
    else {
      const tilt = new THREE.Quaternion().setFromAxisAngle(side, -0.14 * tug);
      candle.stand(home, tilt);
    }
    candle.fire(1);
    const sig = sm(sT, SUM.bowl - 0.6, SUM.bowl) * (1 - sm(sT, SUM.fire - 0.3, SUM.fire));
    if (sig > 0) candle.glow((0.06 + sig * (0.14 + 0.03 * Math.sin(sT * 23))) * (sT > SUM.bowl && sT < SUM.balloon ? 3 : 1), 0.4 + 0.6 * sig);
    poseLimbs(dt, (k, sd, role) => {
      if (role === 'head') return null;
      if (role === 'arm') {
        if (sT < 2.7) {
          // Las manos agarradas arriba, en el borde: primero una, después la otra.
          const first = sd === sideOf[arms[0]?.k ?? 0];
          if (sT < (first ? 0.25 : 0.65)) return [0.3, -0.4, sd * 0.4];
          return aimAt(k, c, q, new THREE.Vector3(topC.x, topY + 0.002, topC.z).addScaledVector(o, topR - 0.016).addScaledVector(side, -sd * 0.024));
        }
        if (sT < SUM.grab) return [0.25 * Math.sin(now * 9 + (sd > 0 ? Math.PI : 0)), -0.7, sd * 0.6];
        const hug = pose.dirs.get(k);
        return hug ?? [0.2, 0.6, sd * 0.8];
      }
      if (sT < 2.6) return [-0.3 + 0.3 * Math.sin(now * 8 + k * 2), -1, sd * 0.3];
      if (sT < SUM.grab) return [0.55 * Math.sin(now * 9 + (sd > 0 ? 0 : Math.PI)), -1, sd * 0.2];
      return [0.05 + 0.35 * tug, -1, sd * (0.25 + 0.2 * tug)];
    }, sT < SUM.walk ? 11 : 13);
    const flameW = candle.tip();
    // El globo del techo baja derivando hasta la llama.
    const bk = sm(sT, SUM.balloon - 0.4, SUM.fire);
    const dSide = new THREE.Vector3(-down.z, 0, down.x);
    const bAt = flameW.clone().addScaledVector(dSide, 0.5 * (1 - bk)).add(new THREE.Vector3(0, 0.082 + Math.sin(sT * 1.7) * 0.006 * (1 - bk), 0));
    if (sT < SUM.fire && bk > 0) balloon.userData.at = balloonHome.clone().lerp(bAt, bk);
    if (sT >= SUM.fire && !fired) {
      fired = true;
      audio('globo-fuego', 1);
      shake = 0.03;
      g.stage.aberration.offset.set(0.006, 0.002);
      fire.position.copy(balloon.getWorldPosition(new THREE.Vector3()));
      hideBalloon();
      const pa = sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkV.length; i++) {
        pa.setXYZ(i, fire.position.x, fire.position.y, fire.position.z);
        sparkV[i].set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(0.3 + Math.random() * 0.6);
      }
      pa.needsUpdate = true;
    }
    if (fired) {
      const f = sT - SUM.fire;
      blaze(f);
      // La bola de fuego baja hacia él: lo TUESTA.
      fire.position.lerp(c.clone().add(new THREE.Vector3(0, 0.03, 0)), Math.min(1, dt * 1.6));
      const pa = sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkV.length; i++) {
        sparkV[i].y -= 1.2 * dt;
        pa.setXYZ(i, pa.getX(i) + sparkV[i].x * dt, pa.getY(i) + sparkV[i].y * dt, pa.getZ(i) + sparkV[i].z * dt);
      }
      pa.needsUpdate = true;
      sparks.material.opacity = Math.max(0, 1 - f / 1.8);
      toast(sm(sT, SUM.fire + 0.1, SUM.fire + 1.3));
      g.stage.aberration.offset.multiplyScalar(Math.exp(-dt * 6));
    }
    if (melting) hill.melt(sm(sT, SUM.melt, SUM.look - 0.2) * 0.999 + (sT > SUM.look ? 0.001 : 0));
    // Textos y sonidos, una vez cada uno.
    once('mano1', sT > 0.25, () => audio('mano', 0.8));
    once('mano2', sT > 0.65, () => audio('mano', 0.8));
    once('cima', sT > 1.6, () => ctx.subtitle('¿…Llegué?', 1.2));
    once('salta', sT > 2.8, () => audio('drop', 0.6));
    once('vela', sT > SUM.walk + 0.3, () => ctx.subtitle('La vela.', 1.1));
    once('tug1', sT > SUM.tug + 0.2, () => audio('crunch', 0.5));
    once('tug2', sT > SUM.tug + 0.95, () => audio('crunch', 0.7));
    once('pop', carried, () => {
      gripFrac = THREE.MathUtils.clamp((c.y + low.grip[1] - topY) / 0.07, 0.2, 0.8);
      audio('vela-levanta', 1);
      crumbs.emit(home, UP, 8);
      shake = 0.012;
    });
    once('mia', sT > SUM.pop + 0.6, () => ctx.drama('¡LA VELA ES MÍA!', 1.4));
    once('senal', sT > SUM.bowl + 0.35, () => ctx.subtitle('¡La señal! ¡Lo logró! ¡Se va a tostar!', 1.7));
    once('fuego', sT > SUM.fire + 0.05, () => ctx.drama('¡PUUUM!', 0.85));
    once('tostado', sT > SUM.fire + 1.15, () => ctx.subtitle('Estoy… tostadito. ¡Estoy crocante!', 1.7));
    once('derrite', melting, () => {
      audio('derrite', 1);
      shake = 0.02;
    });
    once('montana', sT > SUM.melt + 0.7, () => ctx.drama('¡SE DERRITE LA TORTA!', 2));
    if (melting && sT < SUM.look) shake = Math.max(shake, 0.004);
    // Cámara.
    const shot = sT < SUM.walk ? 0 : sT < SUM.tug ? 1 : sT < SUM.bowl ? 2 : sT < SUM.balloon ? 3 : sT < SUM.melt ? 4 : sT < SUM.look ? 5 : 6;
    const cut = shot !== lastShot;
    lastShot = shot;
    const edgeP = topC.clone().addScaledVector(o, topR);
    const P = (from: THREE.Vector3, a: THREE.Vector3, ka: number, b: THREE.Vector3, kb: number, y: number): THREE.Vector3 => from.clone().addScaledVector(a, ka).addScaledVector(b, kb).add(new THREE.Vector3(0, y, 0));
    if (shot === 0) camTo(P(topC, o, -0.055 + 0.012 * sT, side, 0.03, 0.062), edgeP.clone().add(new THREE.Vector3(0, 0.012 * sm(sT, 1.8, 2.8), 0)), 6, 30, dt, cut);
    else if (shot === 1) camTo(P(home, outward(edgeA + (Math.PI * 2) / 3), 0.17, side, 0, 0.034), home.clone().addScaledVector(o, 0.03).add(new THREE.Vector3(0, 0.033, 0)), 4, 27 + 5 * walk, dt, cut);
    else if (shot === 2) {
      const from = carried ? outward(gap(aDown)) : outward(edgeA - (Math.PI * 2) / 3);
      camTo(P(c, from, carried ? 0.19 : 0.15, side, 0, carried ? -0.006 : 0.004), c.clone().add(new THREE.Vector3(0, 0.014 + 0.022 * lift, 0)), 3.5, 27, dt, cut);
    } else if (shot === 3) {
      const from = P(bowlAt, down, 0.3, dSide, 0.03, 0.13);
      camTo(from, new THREE.Vector3(topC.x, topY * 0.42, topC.z), 1.5, 22 + 3 * sm(sT, SUM.bowl, SUM.balloon), dt, cut);
    } else if (shot === 4) camTo(P(c, down, 0.27, dSide, -0.17, 0.035), c.clone().lerp(fired ? c : balloon.getWorldPosition(new THREE.Vector3()), 0.45 * bk).add(new THREE.Vector3(0, 0.03, 0)), 3, 22, dt, cut);
    else if (shot === 5) {
      // Desde la mesa: el costado se viene abajo como lava; la cámara retrocede con el frente.
      const u = sm(sT, SUM.melt, SUM.look);
      const eye = hill.point(slope.len * (0.62 + 0.25 * u), -slope.half(slope.len * 0.7) - 0.25);
      camTo(eye.setY(0.34 + 0.25 * u), new THREE.Vector3(topC.x, topY * (0.72 - 0.3 * u), topC.z).lerp(hill.point(slope.len * 0.5, 0), 0.35 * u), 2.5, 18, dt, cut);
    } else {
      const a = slope.axis(0.06);
      camTo(c.clone().add(new THREE.Vector3(-a.tx * 0.17, 0.1, -a.tz * 0.17)), c.clone().add(new THREE.Vector3(a.tx * 0.2, -0.03, a.tz * 0.2)), 4, 20, dt, cut);
      once('vamos', true, () => ctx.subtitle('Bueno… para abajo.', 1.3));
    }
    crowd.forEach((p) => (p.o.position.y = p.y + (shot === 3 ? Math.max(0, Math.sin(sT * 9 + p.ph)) * 0.014 : 0)));
    g.stage.dof.focusBand = shot === 0 ? 7 : 14;
    g.stage.focusTarget.copy(shot === 3 ? bowlAt : c);
    sunTo(shot === 5 ? hill.point(slope.len * 0.4, 0) : topC);
    crumbs.update(dt);
    if (sT > SUM.go) startRun();
  };
  let gripFrac = 0.4;

  // ═════════ LA BAJADA ═════════
  const startRun = (): void => {
    mode = 'slope';
    gripEl.style.display = heightEl.style.display = handsEl.style.display = 'none';
    run = createSlopeRun(slope);
    lastShot = -1;
    done.clear();
    ctx.cine(false);
    toast(1);
    hill.melt(1);
    hideBalloon();
    blaze(9);
    sparks.material.opacity = 0;
    g.stage.aberration.offset.set(0, 0);
    crowd.forEach((p) => (p.o.position.y = p.y));
    ui.classList.add('sloping');
    const bar = runEl.querySelector('.hill') as HTMLElement;
    bar.querySelectorAll('s').forEach((x) => x.remove());
    for (const gt of slope.gates) {
      const m = document.createElement('s');
      m.style.top = `${(gt.s / slope.len) * 100}%`;
      bar.appendChild(m);
    }
    keysEl.textContent = '← → doblar · ↓ agacharte (más rápido) · ↑ frenar · ESPACIO saltar · los banderines avivan la vela · Esc salir';
    ctx.say('¡QUE NO SE APAGUE!<small>llevá la vela hasta el bowl · pasá entre los banderines</small>', 2.8);
    audio('esqui', 0.7);
  };
  const slopeEvents = (): void => {
    const p = run!;
    for (const e of p.events) {
      if (e.type === 'hit') {
        audio('golpe', 0.7);
        audio('rompe', 0.4);
        shake = 0.022;
        g.stage.aberration.offset.set(0.006, 0.002);
        hill.splash(g.pivot.position, 26, 0.5);
        crumbs.emit(g.pivot.position, UP, 4);
        once('aviso', true, () => ctx.say('¡CUIDADO CON LA VELA!<small>cada golpe la apaga; los banderines la avivan</small>', 2));
      }
      if (e.type === 'gate') {
        audio('pick', 0.7);
        hill.gate(p.gate);
        runEl.querySelectorAll('.hill s')[p.gate]?.classList.add('ok');
      }
      if (e.type === 'ramp') {
        audio('zumbido', 0.5);
        ctx.say('¡A VOLAR!', 0.9);
      }
      if (e.type === 'jump') audio('pasito', 0.5);
      if (e.type === 'land') {
        audio('drop', 0.5);
        squat = 1;
        hill.splash(hill.point(p.s, p.w), 18, 0.32);
      }
      if (e.type === 'out') {
        audio('ko', 0.5);
        lastShot = -1;
        ctx.say('¡SE APAGÓ!<small>de nuevo desde el último banderín</small>', 1.8);
      }
      if (e.type === 'end') {
        mode = 'ambush';
        ui.classList.remove('sloping');
        ctx.say('', 0);
        done.clear();
        lastShot = -1;
      }
    }
  };
  let squat = 0;
  let bank = 0;
  let spin = 0;
  const vel = new THREE.Vector3();
  const lookDir = new THREE.Vector3();
  const drawSlope = (dt: number, lr: number, tuck: boolean): void => {
    const p = run!;
    const a = slope.axis(p.s);
    const fwd = new THREE.Vector3(a.tx, 0, a.tz);
    const right = new THREE.Vector3(-a.tz, 0, a.tx);
    const dir = fwd.clone().multiplyScalar(Math.cos(p.yaw)).addScaledVector(right, Math.sin(p.yaw));
    const speed = Math.hypot(p.vs, p.vw);
    vel.copy(fwd).multiplyScalar(p.vs).addScaledVector(right, p.vw);
    const n = hill.normal(p.s, p.w);
    const base = hill.point(p.s, p.w);
    base.y = p.y;
    // Se inclina hacia adentro de la curva (lo que hace falta para no salir volando) y copia la pendiente.
    bank += ((p.air ? 0 : lr * Math.min(1, speed * 3)) * 0.55 - bank) * Math.min(1, dt * 6);
    squat = Math.max(0, squat - dt * 3.2);
    const incline = Math.asin(THREE.MathUtils.clamp(n.dot(dir), -0.9, 0.9));
    const roll = p.tumble > 0 ? (1 - p.tumble / SLOPE.tumble) * Math.PI * 2 : 0;
    spin = roll;
    const crouch = Math.min(1, squat + (tuck ? 0.6 : 0.12) + (p.air ? 0.25 : 0));
    const pitch = incline * 0.65 + (tuck ? 0.42 : 0.12) + (p.air ? -0.15 : 0) + spin;
    const q = ctx.standing(Math.atan2(dir.x, -dir.z), bank, pitch);
    const c = base.clone().add(new THREE.Vector3(0, ctx.foot + (roll ? 0.02 * Math.sin(roll / 2) : 0), 0));
    const hug = candle.arms(tuck ? 0.1 : 1);
    poseLimbs(dt, (k, sd, role) => {
      if (role === 'head') return null;
      if (role === 'arm') return hug.dirs.get(k) ?? [0.1, 0.35 + 0.3 * Math.sin(p.frame * 0.12 + k), sd];
      return [0.12 + 0.35 * crouch, -1, sd * (0.18 + 0.4 * crouch)];
    }, 12);
    // Apoya EXACTO: baja o sube el cuerpo hasta que el pie más bajo toque el yogur (cualquier largo de pierna).
    const feet = legPair.map((k) => tipOf(k, c, q));
    if (!roll && feet.length) {
      const lift = base.y + 0.0015 - Math.min(...feet.map((f) => f.y));
      c.y += lift;
      feet.forEach((f) => (f.y += lift));
    }
    place(c, q);
    hill.skis(feet, dir, p.air ? UP : n);
    candle.hold(c, q, hug.grip);
    candle.fire(0.25 + 0.75 * p.flame, vel.clone().multiplyScalar(2.2));
    hill.frame(dt, p, p.tumble > 0 ? 0.9 : Math.min(1, Math.abs(p.yaw) * speed * 3 + (speed > 0.3 ? 0.12 : 0)));
    ctx.face()?.set(p.tumble > 0 || p.flame < 0.35 ? 1 : 0);
    g.stage.aberration.offset.multiplyScalar(Math.exp(-dt * 6));
    // Cámara: lo persigue bajito, se abre con la velocidad y se inclina con la curva.
    const cut = lastShot !== 20;
    lastShot = 20;
    lookDir.lerp(fwd.clone().multiplyScalar(0.75).addScaledVector(dir, 0.25).normalize(), cut ? 1 : Math.min(1, dt * 4)).normalize();
    const back = 0.165 + speed * 0.06;
    const eye = c.clone().addScaledVector(lookDir, -back);
    eye.y = Math.max(c.y + 0.062, slope.ground(Math.max(0, p.s - back), p.w) + 0.055);
    camTo(eye, c.clone().addScaledVector(lookDir, 0.17).add(new THREE.Vector3(0, -0.035, 0)), cut ? 99 : 9, 21 - speed * 11, dt, cut, -bank * 0.16);
    g.stage.dof.focusBand = 12;
    g.stage.focusTarget.copy(c);
    sunTo(c);
    crumbs.update(dt);
    const fl = runEl.querySelector('.flame i') as HTMLElement;
    fl.style.transform = `scale(${(0.35 + 0.65 * p.flame).toFixed(2)})`;
    fl.parentElement!.classList.toggle('low', p.flame < 0.35);
    (runEl.querySelector('.hill i') as HTMLElement).style.top = `${(p.s / slope.len) * 100}%`;
  };

  // ═════════ LA EMBOSCADA (al llegar al bowl) ═════════
  const runEnd = hill.point(slope.len - 0.005, 0);
  let amb: Ambush | null = null;
  let gone = false;
  // Se arma mientras empieza a trepar (acá no se nota) y se compila escondida.
  void createAmbush(scene, ctx.model, runEnd.clone().addScaledVector(down, 0.2).setY(0), down.clone().negate()).then((a) => {
    if (gone) return a.dispose();
    amb = a;
    a.group.visible = true;
    a.group.traverse((o) => (o.visible = true));
    g.stage.renderer.compile(scene, cam);
    a.update(0, 0, 0);
  });
  let aT = 0;
  const drawAmbush = (dt: number): void => {
    if (!amb) {
      // Sin utilería (no debería pasar): derecho a la pelea.
      mode = 'done';
      return ctx.arrived();
    }
    aT += dt;
    const t = aT;
    ctx.cine(true);
    const after = t - AMB.slam;
    const dSide = new THREE.Vector3(-down.z, 0, down.x);
    const toBowlH = Math.atan2(down.x, -down.z);
    // El golpe lo hace saltar para atrás; después se planta.
    const hop = THREE.MathUtils.clamp(after / 0.38, 0, 1);
    const c = runEnd.clone().addScaledVector(down, -0.045 * hop + 0.02 * sm(t, AMB.stand, AMB.stand + 0.5));
    c.y = hill.point(slope.len - 0.005 - 0.045 * hop, 0).y + ctx.foot + Math.sin(hop * Math.PI) * 0.03 + (t < AMB.shadow ? Math.abs(Math.sin(t * 7)) * 0.005 : 0);
    const lookUp = sm(t, AMB.shadow + 0.15, AMB.shadow + 0.6) * (1 - sm(t, AMB.slam - 0.1, AMB.slam));
    const brave = sm(t, AMB.stand, AMB.stand + 0.4);
    const q = ctx.standing(toBowlH, 0.03 * Math.sin(t * 3), -0.4 * lookUp - 0.35 * Math.sin(hop * Math.PI) + 0.2 * brave - 0.12 * hop * (1 - brave));
    const lift = t < AMB.shadow ? 1 : THREE.MathUtils.lerp(0.25, 0.6, brave);
    const hug = candle.arms(lift);
    poseLimbs(dt, (k, sd, role) => (role === 'head' ? null : role === 'arm' ? (hug.dirs.get(k) ?? [0.2, 0.8, sd * 0.7]) : [0.1 + 0.25 * Math.sin(hop * Math.PI), -1, sd * (0.18 + 0.3 * hop)]), 12);
    place(c, q);
    candle.hold(c, q, hug.grip);
    candle.fire(after > 0 && after < 0.7 ? 0.4 : 1);
    ctx.face()?.set(t > AMB.shadow + 0.3 && t < AMB.stand ? 1 : 0);
    const talking = (t > AMB.talk && t < AMB.talk + 1.5) || (t > AMB.talk + 1.7 && t < AMB.stand - 0.15);
    amb.update(t, dt, talking ? Math.abs(Math.sin(t * 13)) : 0);
    hill.skis([], UP, UP);
    once('llegue', t > 0.25, () => ctx.subtitle('¡Llegué! ¡Les traje el fuego!', 1.35));
    once('fiesta', t > 0.1, () => audio('round', 0.6));
    once('mama', t > AMB.shadow + 0.1, () => ctx.subtitle('—¡Mi amooor! ¡Te olvidaste la vianda!', 1.15));
    once('plaf', after > 0, () => {
      shake = 0.06;
      audio('golpe-pesado', 1);
      ctx.drama('¡PLAF!', 0.9);
      g.stage.aberration.offset.set(0.008, 0.003);
      crumbs.emit(amb!.group.position, UP, 14);
    });
    once('tiembla', t > AMB.rattle, () => audio('crunch', 0.7));
    once('tapa', t > AMB.pop, () => {
      shake = 0.02;
      audio('escudo', 1);
    });
    once('habla1', t > AMB.talk, () => {
      audio('brocoloco-frase1', 1);
      ctx.subtitle('—¿Adónde vas con esa vela, CHATARRA?', 1.55);
    });
    once('habla2', t > AMB.talk + 1.7, () => ctx.subtitle('—En esta mesa se come SANO.', 1.2));
    once('planta', t > AMB.stand + 0.15, () => ctx.subtitle('Esos chizitos son mi familia.', 1.3));
    once('guerra', t > AMB.war, () => {
      ctx.drama('¡GUERRA!', 1.4);
      audio('pelea', 1);
      shake = 0.02;
    });
    g.stage.aberration.offset.multiplyScalar(Math.exp(-dt * 5));
    // Planos: desde el bowl (los suyos festejan) · la sombra, desde arriba · la vianda cae · la tapa · los tres · él · todos.
    const V = (from: THREE.Vector3, a: number, b: number, y: number): THREE.Vector3 => from.clone().addScaledVector(down, a).addScaledVector(dSide, b).add(new THREE.Vector3(0, y, 0));
    const tp = amb.group.position;
    const shot = t < AMB.shadow ? 0 : t < AMB.slam - 0.5 ? 1 : t < AMB.rattle ? 2 : t < AMB.talk ? 3 : t < AMB.stand ? 4 : t < AMB.war ? 5 : 6;
    const cut = shot !== lastShot;
    lastShot = shot;
    if (shot === 0) camTo(V(c, 0.3 - 0.02 * t, 0.05, 0.022), c.clone().add(new THREE.Vector3(0, 0.022, 0)), 5, 32, dt, cut);
    else if (shot === 1) camTo(V(c, 0.06, 0.05, 0.3), c.clone().addScaledVector(down, 0.1), 5, 27 - 4 * (t - AMB.shadow), dt, cut, 0.12);
    else if (shot === 2) camTo(V(c, 0.1, -0.33, 0.045), V(c, 0.1, 0, 0.03), 5, 24, dt, cut);
    else if (shot === 3) camTo(V(tp, -0.2 + 0.02 * (t - AMB.rattle), 0.1, 0.07), tp.clone().add(new THREE.Vector3(0, 0.04 + 0.04 * sm(t, AMB.pop, AMB.pop + 0.4), 0)), 5, 21, dt, cut);
    else if (shot === 4) camTo(V(c, -0.045 + 0.012 * (t - AMB.talk), 0.075, 0.02), V(tp, -0.09, -0.005, 0.034), 5, 21, dt, cut);
    else if (shot === 5) camTo(V(c, 0.075, -0.115 + 0.02 * (t - AMB.stand), 0.002), c.clone().add(new THREE.Vector3(0, 0.014, 0)), 6, 31, dt, cut);
    else camTo(V(c.clone().lerp(tp, 0.42), 0, -0.4 + 0.09 * (t - AMB.war), 0.035), c.clone().lerp(tp, 0.42).add(new THREE.Vector3(0, 0.02, 0)), 5, 26, dt, cut);
    crowd.forEach((p) => (p.o.position.y = p.y + (t < AMB.shadow ? Math.max(0, Math.sin(t * 9 + p.ph)) * 0.014 : 0)));
    g.stage.dof.focusBand = 12;
    g.stage.focusTarget.copy(shot === 3 || shot === 4 ? amb.head(0) : c);
    sunTo(c.clone().lerp(tp, 0.5));
    crumbs.update(dt);
    if (t > AMB.end) {
      mode = 'done';
      ctx.arrived();
    }
  };

  const step = (inp: ReturnType<typeof input>): void => {
    if (mode === 'climb') {
      // Partido no avanza el motor: sus eventos viejos no se vuelven a leer (si no, se partía cada cuadro).
      if (broke) return;
      stepClimb(s, world, { lr: inp.lr, down: inp.down, up: inp.up, hand: inp.hand, skip: inp.jump });
      climbEvents();
    } else if (mode === 'summit') {
      if (inp.jump && sT > 0.6) startRun();
    } else if (mode === 'slope' && run) {
      stepSlope(run, slope, { lr: -inp.lr, tuck: inp.down, brake: inp.up, jump: inp.jump });
      slopeEvents();
    } else if (mode === 'ambush' && inp.jump && aT > 0.6) aT = AMB.end;
  };

  return {
    update(dt) {
      if (warm && !--warm) hill.melt(0);
      const inp = input();
      // La caída va en cámara lenta (motor y dibujo): da tiempo a ver el vacío y a atajarse en un borde.
      acc += mode === 'climb' && s.phase === 'fall' ? dt * 0.4 : dt;
      let n = 0;
      while (acc >= CLIMB.dt && n < 6) {
        acc -= CLIMB.dt;
        n++;
        step(n === 1 ? inp : { ...inp, jump: false });
      }
      if (n === 6) acc = 0;
      if (mode === 'climb') drawClimb(dt, inp.look);
      else if (mode === 'summit') drawSummit(dt);
      else if (mode === 'ambush') drawAmbush(dt);
      else if (run && mode === 'slope') drawSlope(dt, mode === 'slope' ? -inp.lr : 0, mode === 'slope' && inp.down);
    },
    dispose() {
      added.forEach((o) => scene.remove(o));
      dropMesh.forEach((m) => scene.remove(m));
      unsmash();
      crumbs.clear();
      ctx.face()?.set(0);
      candle.dispose();
      hill.dispose();
      gone = true;
      amb?.dispose();
      ctx.cine(false);
      balloon.userData.at = null;
      crowd.forEach((p) => (p.o.position.y = p.y));
      toast(0);
      g.stage.aberration.offset.set(0, 0);
      ui.classList.remove('climbing', 'sloping');
      [gripEl, heightEl, bwarn, handsEl, grabEl, runEl].forEach((e) => e.remove());
      keysEl.textContent = keysTxt;
      st.remove();
    },
    debug: () => ({ mode, climb: { a: s.a, h: s.h, grip: s.grip, phase: s.phase, t: s.t, ledge: s.ledge }, sT, run: run && { ...run, events: 0 }, len: slope.len, slope }),
    cheat(what) {
      if (what === 'slip') Object.assign(s, { h: CLIMB.slipAt * topY + 0.001, ledge: false, grip: 1, next: 0, lastHand: 1, slipped: false });
      if (what === 'high') Object.assign(s, { slipped: true, h: tiers[12].top, grip: 1 });
      if (what === 'summit') {
        Object.assign(s, { slipped: true, phase: 'climb', h: topY - 0.004, ledge: false, grip: 1 });
        for (let i = 0; i < 90 && s.phase !== 'summit'; i++) stepClimb(s, world, { lr: 0, down: false, up: true, hand: 0 });
        climbEvents();
      }
      if (what === 'melt') sT = SUM.melt - 0.05;
      if (what === 'drop') s.nextDrop = 1;
      if (what === 'hang') Object.assign(s, { slipped: true, h: tiers[6].top - 0.03, ledge: false, grip: 0.001 });
      if (what === 'ambush') {
        startRun();
        ui.classList.remove('sloping');
        mode = 'ambush';
        ctx.say('', 0);
      }
      if (what === 'slope' || what === 'finish') {
        startRun();
        if (what === 'finish') run!.s = slope.len - 0.3;
      }
    },
  };
}
