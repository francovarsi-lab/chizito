/**
 * LA ESCALADA, LA CIMA y LA BAJADA ESQUIANDO, dibujadas (el motor puro está en `climb.ts`; esto pone la torta, el chizito, la
 * cámara, el HUD y la secuencia de la cima). Lo arma `mount.ts` al llegar a la torta con brazos; mientras dura, la aventura no
 * avanza (el nene sigue comiendo).
 *
 * ESCALADA (2026-12-08): cámara CONTRAPICADA (abajo y afuera, mirando hacia arriba: se ve lo que cae); C mira para abajo. Q W
 * alternadas = una mano y la otra (las teclas en pantalla marcan cuál toca). Barra de AGARRE. Arriba: NUBES que pasan y RÁFAGAS
 * de viento (avisan; las rayas del viento se ven). LA DUDA (al 75 %, sólo por dentro): se da vuelta, piensa en soltarse, la cámara
 * muestra desde arriba el BOWL DE CHIZITOS, chiquito y lejos, y vuelve a la pared. SIN AGARRE: cuelga de una mano con MIEDO
 * (cara preocupada, tiembla, la cámara mira para abajo y caen migas); si se cae, cae en cámara lenta y en cada borde aparece
 * "¡AGARRATE!"; contra la mesa SE PARTE (las piezas, como al caerse de la mesa) y vuelve a empezar desde abajo.
 * LA CIMA (~13 s): levanta la vela sobre la cabeza (la señal), corte al bowl (la hinchada salta), un globo pasa cerca y se prende
 * fuego, el chizito se TUESTA y la torta se DERRITE: el yogur baja en espiral (el río).
 * ESQUÍ: cámara que lo persigue; ← → cruza el río, ↓ se agacha, ESPACIO salta las frutas.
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
import { CLIMB, createClimb, createSki, respawnClimb, skiPath, stepClimb, stepSki, tierAt, type ClimbState, type ClimbWorld, type Drop, type DropKind, type SkiState, type SkiWorld, type Tier } from './climb';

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
  end(title: string, text: string, won: boolean): void;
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
  cheat(what: 'doubt' | 'summit' | 'ski' | 'drop' | 'hang' | 'gust' | 'high'): void;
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

/** Textura redonda que se desvanece (brillo de la vela, bola de fuego). */
function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,220,140,.8)');
  g.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Nube: varias bolas blancas que se funden (para las alturas). */
function cloudTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const px = 40 + Math.random() * 176;
    const py = 50 + Math.random() * 40 - Math.abs(px - 128) * 0.15;
    const r = 22 + Math.random() * 30;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,.9)');
    g.addColorStop(0.6, 'rgba(250,250,255,.5)');
    g.addColorStop(1, 'rgba(240,244,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function startClimb(ctx: ClimbCtx): ClimbMode {
  const g = ctx.game();
  const scene = g.stage.scene;
  const cam = g.stage.camera;
  const ui = ctx.ui;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const hud = document.createElement('div');
  hud.innerHTML = `<div class="grip"><i></i><b>AGARRE</b></div><div class="height"><i></i></div><div class="bwarn">!</div><div class="hands"><kbd data-h="-1">Q<small>izq.</small></kbd><b>RITMO</b><kbd data-h="1">W<small>der.</small></kbd></div><div class="grabp">¡AGARRATE!<small>Q o W ¡AHORA!</small></div>`;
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
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const keysTxt = keysEl.textContent;
  keysEl.textContent = 'Q W alternadas: trepar (una mano y la otra, con ritmo) · ← → de costado · ↓ bajar · en los BORDES recuperás el agarre · C mirar para abajo · Esc salir';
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
  const glow = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffc46b', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  const fire = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff7a1a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  const sparks = add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(60 * 3), 3)), new THREE.PointsMaterial({ color: '#ffb347', size: 0.012, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  const sparkV = Array.from({ length: 60 }, () => new THREE.Vector3());
  // LAS ALTURAS: nubes que pasan alrededor de la torta y rayas de viento (más fuertes en las ráfagas).
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
  const clouds = Array.from({ length: 16 }, (_, i) => {
    const sp = add(new THREE.Sprite(cloudMat));
    const sc = 0.3 + Math.random() * 0.35;
    sp.scale.set(sc * 2, sc, 1);
    return { sp, a: (i / 16) * Math.PI * 2 + Math.random() * 0.3, r: 0.42 + Math.random() * 0.6, y: topY * (0.68 + Math.random() * 0.5), v: 0.05 + Math.random() * 0.06 };
  });
  const NW = 40;
  const windGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NW * 6), 3));
  const windLines = add(new THREE.LineSegments(windGeo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  const windP = Array.from({ length: NW }, () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5));
  // Migas que se le caen (con miedo, al resbalar, al caerse).
  const crumbs = new Crumbs(scene, '#f2c95a');
  // El globo de la cima: el de la fiesta que flota cerca de la vela (el de la historia); lo movemos nosotros mientras dura.
  const partyBalloon = scene.getObjectByName('globo-vela');
  const balloon = partyBalloon ?? new THREE.Group();
  const balloonHome = partyBalloon ? partyBalloon.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  const hideBalloon = (): void => {
    balloon.userData.at = new THREE.Vector3(0, -10, 0);
  };
  // EL RÍO de yogur derretido (la bajada): hélice pegada a la pared, con un bordecito afuera. Se revela de arriba hacia abajo.
  const skiWorld: SkiWorld = { tiers, turns: 5, width: 0.05, fruits: [], a0: 0 };
  const river = add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: '#fff6e6', roughness: 0.12, clearcoat: 1, side: THREE.DoubleSide })));
  river.geometry.setDrawRange(0, 0);
  const fruitGroup = add(new THREE.Group());
  const vela = cake.getObjectByName('vela')!;
  const flame = vela.children[1] as THREE.Mesh;
  const candleBase = (vela.children[0] as THREE.Mesh).position.clone().add(new THREE.Vector3(0, -0.035, 0));

  // ── Tostado: los materiales del chizito se oscurecen (y vuelven al salir). ──
  const toastMats = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  g.pivot.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
    for (const mm of Array.isArray(m) ? m : m ? [m] : []) if (mm.color && !toastMats.has(mm)) toastMats.set(mm, mm.color.clone());
  });
  const TOAST = new THREE.Color('#6b3510');
  const toast = (k: number): void => toastMats.forEach((c, m) => m.color.copy(c).lerp(TOAST, k * 0.8));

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
  const poseLimbs = (dt: number, target: (k: number, side: number, role: string) => V3 | null): void => {
    const qs: Q[] = limbs.map((l, k) => {
      const t = target(k, sideOf[k], l.role);
      if (!t) return QI();
      aimNow[k] = nrm(mix(aimNow[k], nrm(t), Math.min(1, dt * 14)));
      return qFromTo(l.dir, aimNow[k]);
    });
    ctx.view.limbs!(qs);
  };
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
  const camTo = (tp: THREE.Vector3, tl: THREE.Vector3, rate: number, focal: number, dt: number, cut = false): void => {
    const k = cut ? 1 : 1 - Math.exp(-dt * rate);
    camPos.lerp(tp, k);
    camLook.lerp(tl, k);
    lens += (focal - lens) * (cut ? 1 : Math.min(1, dt * 3));
    cam.setFocalLength(lens);
    cam.position.copy(camPos);
    if (shake > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
    cam.up.set(0, 1, 0);
    cam.lookAt(camLook);
    cam.updateMatrixWorld();
    shake *= Math.exp(-dt * 8);
  };
  const sunTo = (p: THREE.Vector3): void => {
    g.stage.sun.target.position.copy(p);
    g.stage.sun.position.copy(p).addScaledVector(CONFIG.light.direction, 1.5);
    g.stage.sun.target.updateMatrixWorld();
  };

  // ── Estado de la secuencia ──
  let mode: 'climb' | 'summit' | 'ski' | 'done' = 'climb';
  let acc = 0;
  let sT = 0;
  let ski: SkiState | null = null;
  let path: ReturnType<typeof skiPath> | null = null;
  const told = { drip: false, ledge: false, rhythm: false, gust: false, fumble: false };
  let lastShot = -1;
  let fired = false;
  let lifted = false;
  let melted = false;
  /** Mirar para abajo un momento (patinó, le pegó algo, lo sopló el viento): segundos que quedan. */
  let peek = 0;
  let crumbT = 0;
  let scared = false;
  let edgeA = s.a;
  /** Contra la mesa: pedazos que vuelan y cuánto hace. */
  let broke: { t: number; parts: { o: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3 }[]; hidden: THREE.Object3D[] } | null = null;
  let pressT = { q: 0, w: 0 };
  const audio = (id: Parameters<Game['audio']['play']>[0], k = 1): void => g.audio.play(id, k);
  ctx.say('¡A TREPAR!<small>Q y W alternadas: una mano y la otra</small>', 2.6);

  const input = (): { lr: number; down: boolean; hand: number; jump: boolean; tuck: boolean; look: boolean } => {
    const h = (...c: string[]): boolean => c.some((k) => ctx.keys.has(k));
    const e = (c: string): boolean => ctx.edges.has(c);
    const hand = e('KeyQ') ? -1 : e('KeyW') ? 1 : 0;
    if (hand < 0) pressT.q = 0.12;
    if (hand > 0) pressT.w = 0.12;
    const r = { lr: (h('ArrowLeft', 'KeyA') ? 1 : 0) - (h('ArrowRight', 'KeyD') ? 1 : 0), down: h('ArrowDown', 'KeyS'), hand, jump: e('Space'), tuck: h('ArrowDown', 'KeyS'), look: h('KeyC') };
    ctx.edges.clear();
    return r;
  };

  const climbEvents = (): void => {
    for (const e of s.events) {
      if (e.type === 'pull') audio('mano', 0.25);
      if (e.type === 'rhythm' && !told.rhythm) {
        told.rhythm = true;
        ctx.say('¡RITMO!<small>con ritmo trepás más rápido y te cansás menos</small>', 1.6);
      }
      if (e.type === 'fumble') {
        audio('escalada-resbala', 0.4);
        peek = Math.max(peek, 0.5);
        crumbs.emit(g.pivot.position, UP.clone().negate(), 1);
        if (!told.fumble) {
          told.fumble = true;
          ctx.say('¡LA OTRA MANO!<small>alterná: Q, W, Q, W…</small>', 1.6);
        }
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
        ctx.say('¡SE SUELTA!<small>Q W Q W rápido: ¡agarrate!</small>', 1.5);
      }
      if (e.type === 'saved') {
        audio('agarrate', 0.8);
        ctx.say('¡UFF!', 1);
      }
      if (e.type === 'fall') {
        audio('caida', 0.8);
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
        peek = Math.max(peek, 0.8);
        crumbs.emit(g.pivot.position, UP.clone().negate(), 2);
        ctx.say(d?.kind === 'almond' ? '¡TOC!<small>una almendra: mirá arriba, el "!" avisa</small>' : d?.kind === 'flake' ? '¡FLAP!<small>un copo de avena</small>' : '¡PLAF!<small>un arándano: mirá arriba, el "!" avisa</small>', 1.3);
      }
      if (e.type === 'gustWarn') {
        audio('viento', 0.5);
        ctx.say(told.gust ? '¡VIENTO!' : '¡VIENE VIENTO!<small>quedate quieto, agarrado: no estires un brazo</small>', told.gust ? 1 : 2.2);
        told.gust = true;
      }
      if (e.type === 'gust') {
        audio('viento', 1);
        shake = 0.006;
      }
      if (e.type === 'blown') {
        audio('escalada-resbala', 0.8);
        shake = 0.016;
        peek = Math.max(peek, 1);
        crumbs.emit(g.pivot.position, UP.clone().negate(), 3);
        ctx.say('¡TE SOPLÓ!<small>con viento, quieto</small>', 1.3);
      }
      if (e.type === 'doubt') audio('duda', 0.8);
      if (e.type === 'resolve') ctx.say('¡VAMOS!<small>¡por ellos!</small>', 2);
      if (e.type === 'summit') {
        mode = 'summit';
        sT = 0;
        audio('round', 0.9);
        gripEl.style.display = heightEl.style.display = handsEl.style.display = 'none';
        bwarn.style.display = 'none';
        grabEl.classList.remove('on');
        if (Math.abs(wrap(s.a - edgeA)) > 1e-6) {
          edgeA = s.a;
          buildRiver();
        }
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

  /** Las alturas: nubes que pasan y viento (se ven desde la mitad para arriba). */
  const drawSky = (dt: number, at: THREE.Vector3, k: number): void => {
    const gust = s.gust.t > 0 ? 1 : 0;
    const vis = sm(k, 0.55, 0.85);
    cloudMat.opacity = 0.6 * vis;
    for (const c of clouds) {
      c.a += c.v * dt * (1 + gust * 3) * s.gust.dir;
      c.sp.position.set(tiers[0].x + Math.cos(c.a) * c.r, c.y + Math.sin(c.a * 3) * 0.02, tiers[0].z + Math.sin(c.a) * c.r);
    }
    // Rayas de viento alrededor suyo, de costado (tangente a la torta).
    const o = new THREE.Vector3(at.x - tiers[0].x, 0, at.z - tiers[0].z).normalize();
    const tan = new THREE.Vector3(-o.z, 0, o.x).multiplyScalar(s.gust.dir);
    const pa = windGeo.getAttribute('position') as THREE.BufferAttribute;
    const sp = 0.6 + gust * 1.6;
    for (let i = 0; i < NW; i++) {
      const p = windP[i];
      p.x += sp * dt * 2;
      if (p.x > 0.5) p.set(-0.5, Math.random() - 0.5, Math.random() - 0.5);
      const base = at.clone().addScaledVector(tan, p.x * 0.5).add(new THREE.Vector3(0, p.y * 0.25, 0)).addScaledVector(o, 0.03 + (p.z + 0.5) * 0.2);
      const len = 0.02 + gust * 0.05;
      pa.setXYZ(i * 2, base.x, base.y, base.z);
      pa.setXYZ(i * 2 + 1, base.x - tan.x * len, base.y, base.z - tan.z * len);
    }
    pa.needsUpdate = true;
    windLines.material.opacity = vis * (0.12 + gust * 0.5) + (s.gust.warn > 0 ? 0.1 : 0);
  };

  // ── Escalada (un cuadro dibujado) ──
  const drawClimb = (dt: number, look: boolean): void => {
    const doubt = s.phase === 'doubt';
    const hang = s.phase === 'hang';
    const falling = s.phase === 'fall';
    const tD = s.t / 60;
    const fc = ctx.face();
    // Pegado a la pared mirándola; en la duda se da vuelta (la espalda contra la pared) y mira afuera; colgando, gira la cabeza
    // para mirar abajo (con miedo); cayendo, de espaldas al vacío.
    const turn = doubt ? sm(tD, 0.2, 1.0) * (1 - sm(tD, 6.4, 7.4)) : hang ? 0.55 : falling ? 1 : 0;
    const c = wallPos(s.a, s.h, new THREE.Vector3(), turn * 0.002 + (falling ? 0.02 : 0));
    c.y += ctx.foot;
    const heading = faceIn(s.a) + Math.PI * turn;
    const now = performance.now() / 1000;
    const fear = hang ? 1 : falling ? 1 : !s.ledge && s.grip < 0.25 ? 0.6 : 0;
    const tremble = fear * Math.sin(now * 55) * 0.04;
    const swing = hang ? Math.sin(now * 3.2) * 0.35 : falling ? Math.sin(now * 2) * 0.6 : 0;
    const lean = s.ledge ? 0.04 : 0.16;
    if (broke) {
      // Tirado en la mesa, entero (las piezas volaron).
      place(new THREE.Vector3(c.x, 0.012, c.z).addScaledVector(outward(s.a), 0.04), ctx.standing(heading, Math.PI / 2, 0));
    } else place(c, ctx.standing(heading, swing + tremble, doubt ? -0.05 : falling ? -0.6 : lean));
    fc?.set(fear ? Math.min(1, fear) : doubt ? 0.5 * sm(tD, 0.5, 1.5) * (1 - sm(tD, 6, 7)) : 0);
    if (fear && !scared) {
      scared = true;
      if (!hang && !falling) audio('miedo', 0.5);
    }
    if (!fear) scared = false;
    const frames = Math.max(1, Math.round(CLIMB.reach - s.streak * 1.5));
    const reachK = s.reach > 0 ? 1 - s.reach / frames : 1;
    poseLimbs(dt, (k, side, role) => {
      if (role === 'head') return null;
      if (hang) return role === 'arm' ? (side === 1 ? [0.15, 1, side * 0.15] : [0.5, Math.sin(now * 9 + k) * 0.6, side * 1]) : [0.4 * Math.sin(now * 11 + k * 2), -1, side * 0.5];
      if (falling) return role === 'arm' ? [0.3 * Math.sin(now * 8 + k), 1, side * 0.7] : [0.6 * Math.sin(now * 10 + k * 3), -0.6, side * 0.6];
      if (doubt) return role === 'arm' ? mix([0.1, -0.3, side * 1], [0.5, -0.8, side * 0.4], sm(tD, 2.6, 3.4)) : [0.3, -1, side * 0.15];
      if (role === 'arm') {
        if (s.ledge && s.reach === 0) return [0.55, 0.15, side * 0.7];
        // El brazo que tira sube y agarra; el otro queda abajo sosteniendo (en el tirón, baja: empuja).
        const up = side === s.lastHand ? (s.reach > 0 ? 0.6 + 0.4 * reachK : 1) : s.reach > 0 ? 0.6 * (1 - reachK) : 0.25;
        return mix([0.55, 0.2, side * 0.6], [0.25, 1, side * 0.2], up);
      }
      const push = side === s.lastHand ? reachK : 1 - reachK;
      return s.ledge ? [0.08, -1, side * 0.18] : mix([0.6, -0.7, side * 0.25], [0.2, -1, side * 0.2], push);
    });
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
    } else if (doubt) {
      // LA DUDA: A primer plano (se da vuelta, piensa en soltarse) · B desde arriba, el BOWL chiquito y lejos · C vuelve.
      const shot = tD < 2.8 ? 0 : tD < 6.1 ? 1 : 2;
      const cut = shot !== lastShot;
      lastShot = shot;
      if (shot === 0) camTo(head.clone().addScaledVector(o, 0.24).add(new THREE.Vector3(0, -0.03, 0)), head, 2, 40, dt, cut);
      else if (shot === 1) {
        // Contraplano: desde su cabeza (por encima del hombro), con lente angular: el bowl es un puntito allá abajo.
        const from = head.clone().addScaledVector(o, 0.06).add(new THREE.Vector3(0, 0.05, 0));
        camTo(from, from.clone().lerp(bowlAt, 0.5), 9, 26, dt, cut);
      } else camTo(head.clone().addScaledVector(o, 0.22).addScaledVector(side, 0.08).add(new THREE.Vector3(0, 0.04, 0)), head, 3, 28, dt, cut);
      g.stage.dof.focusBand = 14;
      g.stage.focusTarget.copy(shot === 1 ? bowlAt : head);
      if (Math.abs(tD - 0.4) < dt / 2 + 1e-4) ctx.subtitle('—No puedo más… el yogur resbala. ¿Y si me suelto?', 2.4);
      if (Math.abs(tD - 3.0) < dt / 2 + 1e-4) ctx.subtitle('—Los chizitos del bowl… si no me tuesto, a nadie le vamos a gustar.', 3);
      if (Math.abs(tD - 6.3) < dt / 2 + 1e-4) ctx.subtitle('—¡No! ¡Por ellos!', 1.6);
      // Los del bowl, allá abajo, apenas se mueven (lo están esperando).
      crowd.forEach((p) => (p.o.position.y = p.y + (shot === 1 ? Math.max(0, Math.sin(now * 2.5 + p.ph)) * 0.002 : 0)));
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
      camTo(from, head.clone().add(new THREE.Vector3(0, 0.1, 0)).addScaledVector(o, -0.01), 5, 17, dt);
      g.stage.dof.focusBand = 10;
      g.stage.focusTarget.copy(head);
    }
    sunTo(c);
    drawSky(dt, head, s.h / topY);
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

  // ── La cima: la vela, la señal, el globo que se prende fuego, el tostado y la torta que se derrite. ──
  const T15 = tiers[last];
  const topC = new THREE.Vector3(T15.x, topY, T15.z);
  const drawSummit = (dt: number): void => {
    sT += dt;
    const o = outward(edgeA);
    // Camina del borde hasta al lado de la vela.
    const walk = sm(sT, 0.2, 1.6);
    const at = topC.clone().addScaledVector(o, THREE.MathUtils.lerp(T15.r - 0.01, 0.028, walk));
    const c = at.clone().add(new THREE.Vector3(0, ctx.foot, 0));
    const hop = sT > 3.2 && sT < 6 ? Math.abs(Math.sin(sT * 7)) * 0.004 : 0;
    c.y += hop;
    const heading = sT < 1.6 ? faceIn(edgeA) : Math.atan2(o.x, -o.z) + Math.PI * 0.15;
    place(c, ctx.standing(heading, sT > 8.6 && sT < 9.4 ? Math.sin(sT * 30) * 0.15 : 0, 0));
    const liftK = sm(sT, 1.7, 3.0);
    const wave = sT > 3.2 ? Math.sin(sT * 4) : 0;
    poseLimbs(dt, (k, side, role) => {
      if (role === 'head') return null;
      if (role === 'arm') return sT < 1.6 ? [0.3, -0.6, side * 0.6] : mix([0.4, 0.2, side * 0.6], [0.05 + wave * 0.15 * side, 1, side * 0.12], liftK);
      return sT < 1.6 ? [0.1 + 0.5 * Math.max(0, Math.sin(sT * 9 + k * Math.PI)), -1, side * 0.2] : [0.05, -1, side * 0.25];
    });
    // La vela: de su lugar a arriba de la cabeza, y se mece (la señal).
    const headTop = c.clone().add(new THREE.Vector3(0, ctx.tall - ctx.foot + 0.004, 0));
    const want = sT < 1.7 ? null : headTop.addScaledVector(new THREE.Vector3(-o.z, 0, o.x), wave * 0.012);
    if (want) {
      const local = cake.worldToLocal(want.clone()).sub(candleBase);
      vela.position.lerp(local, liftK);
      if (!lifted) {
        lifted = true;
        audio('vela-levanta', 0.9);
        ctx.say('¡LA VELA!', 1.4);
      }
    }
    const flameW = flame.getWorldPosition(new THREE.Vector3());
    glow.position.copy(flameW);
    const sig = sm(sT, 3, 3.6) * (1 - sm(sT, 8.4, 9));
    glow.scale.setScalar((0.04 + sig * (0.12 + 0.03 * Math.sin(sT * 23))) * (sT > 3.4 && sT < 5.8 ? 3 : 1));
    glow.material.opacity = 0.35 + sig * 0.65;
    // El globo: pasa flotando, se acerca a la llama y se prende fuego.
    const side = new THREE.Vector3(-o.z, 0, o.x);
    const bk = sm(sT, 5.6, 8.6);
    const bAt = flameW.clone().addScaledVector(side, 0.55 - 0.45 * bk).addScaledVector(o, 0.04).add(new THREE.Vector3(0, 0.16 - 0.09 * bk + Math.sin(sT * 1.7) * 0.01, 0));
    // Del techo baja derivando hasta la llama (el hilo cuelga; el globo queda arriba de la llama).
    if (sT < 8.6 && sT > 5.6) balloon.userData.at = balloonHome.clone().lerp(bAt, bk);
    if (sT >= 8.6 && !fired) {
      fired = true;
      audio('globo-fuego', 1);
      shake = 0.02;
      g.stage.aberration.offset.set(0.006, 0.002);
      ctx.say('¡SE PRENDIÓ FUEGO EL GLOBO!', 1.8);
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
      const f = sT - 8.6;
      fire.scale.setScalar(0.1 + f * 0.9);
      fire.material.opacity = Math.max(0, 1 - f / 1.2);
      // La bola de fuego baja hacia él: lo TUESTA.
      fire.position.lerp(headTop, Math.min(1, dt * 2.5));
      const pa = sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkV.length; i++) {
        sparkV[i].y -= 1.2 * dt;
        pa.setXYZ(i, pa.getX(i) + sparkV[i].x * dt, pa.getY(i) + sparkV[i].y * dt, pa.getZ(i) + sparkV[i].z * dt);
      }
      pa.needsUpdate = true;
      sparks.material.opacity = Math.max(0, 1 - f / 1.8);
      toast(sm(sT, 8.8, 10.2));
      g.stage.aberration.offset.multiplyScalar(Math.exp(-dt * 6));
      if (Math.abs(f - 1.1) < dt / 2 + 1e-4) ctx.say('¡TOSTADITO!<small>como el café: ahora sí, nadie se le resiste</small>', 2);
    }
    // La torta se derrite: el río baja en espiral (se revela de arriba abajo).
    if (sT > 10.6) {
      if (!melted) {
        melted = true;
        audio('derrite', 1);
        ctx.say('¡SE DERRITE LA TORTA!<small>¡a esquiar!</small>', 2);
      }
      const k = sm(sT, 10.6, 13);
      river.geometry.setDrawRange(0, Math.round((riverCount * k) / 6) * 6);
    }
    // Cámara: abierta en la cima · corte al BOWL (la señal) · el globo · la torta que se derrite.
    const shot = sT < 3.4 ? 0 : sT < 5.8 ? 1 : sT < 10.6 ? 2 : 3;
    const cut = shot !== lastShot;
    lastShot = shot;
    if (shot === 0) camTo(topC.clone().addScaledVector(o, 0.3).addScaledVector(side, 0.12).add(new THREE.Vector3(0, 0.1, 0)), c, 3, 22, dt, cut);
    else if (shot === 1) {
      const toCake = topC.clone().sub(bowlAt).setY(0).normalize();
      const from = bowlAt.clone().addScaledVector(toCake, -0.22).add(new THREE.Vector3(0, 0.07, 0));
      camTo(from, from.clone().lerp(topC, 0.6 + 0.1 * sm(sT, 3.4, 5.8)), 1.5, 28, dt, cut);
      crowd.forEach((p) => (p.o.position.y = p.y + Math.max(0, Math.sin(sT * 9 + p.ph)) * 0.014));
      if (Math.abs(sT - 3.8) < dt / 2 + 1e-4) ctx.subtitle('—¡LA SEÑAL! ¡LO LOGRÓ! ¡SE VA A TOSTAR!', 2);
    } else if (shot === 2) {
      crowd.forEach((p) => (p.o.position.y = p.y));
      camTo(c.clone().addScaledVector(o, 0.6).addScaledVector(side, -0.25).add(new THREE.Vector3(0, 0.08, 0)), c.clone().lerp(fired ? fire.position : balloon.getWorldPosition(new THREE.Vector3()), 0.5), 3, 18, dt, cut);
    } else camTo(topC.clone().addScaledVector(o, 0.75).add(new THREE.Vector3(0, 0.1, 0)), topC.clone().add(new THREE.Vector3(0, -0.35 * sm(sT, 10.6, 13), 0)), 2, 18, dt, cut);
    g.stage.dof.focusBand = 12;
    g.stage.focusTarget.copy(shot === 1 ? bowlAt : c);
    sunTo(topC);
    if (sT > 13.2) startSki();
  };

  // ── El río: la geometría (hélice) y las frutas. ──
  let riverCount = 0;
  const skiAt = (u: number, x: number, out = new THREE.Vector3(), lift = 0): THREE.Vector3 => {
    const p = path!.at(u);
    let ti = last;
    for (let i = 0; i < tiers.length; i++)
      if (p.h <= tiers[i].top + 1e-6) {
        ti = i;
        break;
      }
    const T = tiers[ti];
    const rad = p.r + ((x + 1) / 2) * skiWorld.width;
    return out.set(T.x + Math.cos(p.a) * rad, p.h + 0.004 + lift, T.z + Math.sin(p.a) * rad);
  };
  const buildRiver = (): void => {
    skiWorld.a0 = edgeA;
    skiWorld.fruits = [];
    fruitGroup.clear();
    river.geometry.dispose();
    river.geometry = new THREE.BufferGeometry();
    path = skiPath(skiWorld);
    const N = Math.ceil(path.len / 0.01);
    const xs: [number, number][] = [[-1.05, 0.007], [-0.85, 0], [0.85, 0], [1.05, 0.008]];
    const pos: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i <= N; i++) for (const [x, y] of xs) pos.push(...skiAt((i / N) * path.len, x, v, y).toArray());
    const idx: number[] = [];
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 3; j++) {
        const a = i * 4 + j;
        idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
      }
    const geo = river.geometry;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    riverCount = idx.length;
    geo.setDrawRange(0, 0);
    // Frutas en el río (una cada tanto, de un lado o del otro o al medio): frutilla, arándano, rodaja de banana.
    const mats = [new THREE.MeshPhysicalMaterial({ color: '#d81e2c', roughness: 0.3, clearcoat: 0.6 }), berryMat, new THREE.MeshStandardMaterial({ color: '#f3e3a8', roughness: 0.55 })];
    const geos = [new THREE.SphereGeometry(0.009, 14, 10).scale(1, 1.3, 1), berryGeo, new THREE.CylinderGeometry(0.013, 0.013, 0.005, 20)];
    let rs = world.seed >>> 0 || 7;
    const rnd = (): number => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let u = 0.08; u < 0.95; u += 0.045 + rnd() * 0.035) {
      const kind = Math.floor(rnd() * 3);
      const x = [-0.6, 0, 0.6][Math.floor(rnd() * 3)];
      skiWorld.fruits.push({ u, x, kind });
      const m = new THREE.Mesh(geos[kind], mats[kind]);
      skiAt(u * path.len, x, m.position, kind === 2 ? 0.003 : 0.008);
      m.rotation.set(kind === 2 ? 0.3 : 0, rnd() * 6, 0);
      m.visible = false;
      fruitGroup.add(m);
    }
  };
  buildRiver();

  const startSki = (): void => {
    mode = 'ski';
    ski = createSki();
    lastShot = -1;
    river.geometry.setDrawRange(0, riverCount);
    fruitGroup.children.forEach((m) => (m.visible = true));
    vela.visible = false;
    glow.material.opacity = 0;
    keysEl.textContent = '← → cruzar el río · ↓ agacharte (más rápido) · ESPACIO saltar las frutas · Esc salir';
    ctx.say('¡A ESQUIAR!<small>← → esquivá las frutas · ESPACIO saltá</small>', 2.2);
    audio('esqui', 0.6);
  };

  let tumbleSpin = 0;
  const drawSki = (dt: number, tuck: boolean): void => {
    const k = ski!;
    for (const e of k.events) {
      if (e.type === 'hit') {
        audio('golpe', 0.6);
        shake = 0.01;
        ctx.say(k.wobble >= 1.8 ? '¡OTRA Y TE CAÉS!' : '¡PUM!', 1);
      }
      if (e.type === 'wipe') {
        audio('escalada-resbala', 0.9);
        ctx.say('¡TE CAÍSTE DEL RÍO!<small>de nuevo desde un poco más arriba</small>', 1.8);
      }
      if (e.type === 'jump') audio('pick', 0.4);
      if (e.type === 'land') audio('drop', 0.3);
      if (e.type === 'end') {
        audio('round', 1);
        mode = 'done';
        ctx.end('¡BAJASTE ESQUIANDO!', `Tostadito y con ${k.hits ? `${k.hits} choque${k.hits > 1 ? 's' : ''}` : 'cero choques'}. Ahora, de vuelta al bowl… pero la comida sana no te va a dejar pasar tan fácil.`, true);
      }
    }
    const P = path!;
    const c = skiAt(k.u, k.x, new THREE.Vector3(), k.z);
    const ahead = skiAt(Math.min(P.len, k.u + 0.02), k.x);
    const fwd = ahead.clone().sub(c).setY(0).normalize();
    const heading = Math.atan2(fwd.x, -fwd.z);
    tumbleSpin = k.tumble > 0 ? tumbleSpin + dt * 14 : tumbleSpin * Math.exp(-dt * 10);
    const lean = tuck ? 0.35 : 0.12;
    const steer = (ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA') ? 1 : 0) - (ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD') ? 1 : 0);
    const q = ctx.standing(heading, -steer * 0.25 + Math.sin(tumbleSpin) * (k.tumble > 0 ? 0.9 : 0), lean);
    place(c.clone().add(new THREE.Vector3(0, ctx.foot * (tuck ? 0.85 : 1), 0)), q);
    poseLimbs(dt, (_k, side, role) => {
      if (role === 'head') return null;
      if (role === 'arm') return k.z > 0 ? [0.2, 0.9, side * 0.4] : tuck ? [-0.5, -0.3, side * 0.4] : [0.15, 0.1, side * 1];
      return k.z > 0 ? [0.4, -0.8, side * 0.2] : [0.18, -1, side * 0.22];
    });
    const o = new THREE.Vector3(c.x - tiers[0].x, 0, c.z - tiers[0].z).normalize();
    // Detrás y AFUERA: la cuerda de la hélice hacia atrás atraviesa la torta.
    camTo(c.clone().addScaledVector(fwd, -0.13).addScaledVector(o, 0.16).add(new THREE.Vector3(0, 0.08, 0)), c.clone().addScaledVector(fwd, 0.12).add(new THREE.Vector3(0, 0.01, 0)), 6, 20, dt);
    g.stage.dof.focusBand = 8;
    g.stage.focusTarget.copy(c);
    sunTo(c);
    fire.material.opacity = 0;
    sparks.material.opacity = 0;
  };

  const step = (inp: ReturnType<typeof input>): void => {
    if (mode === 'climb') {
      // Partido no avanza el motor: sus eventos viejos no se vuelven a leer (si no, se partía cada cuadro).
      if (broke) return;
      stepClimb(s, world, { lr: inp.lr, down: inp.down, hand: inp.hand });
      climbEvents();
    } else if (mode === 'ski' && ski) stepSki(ski, skiWorld, { lr: inp.lr, tuck: inp.tuck, jump: inp.jump });
  };

  return {
    update(dt) {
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
      else if (mode === 'ski' && ski) drawSki(dt, inp.tuck);
    },
    dispose() {
      added.forEach((o) => scene.remove(o));
      dropMesh.forEach((m) => scene.remove(m));
      unsmash();
      crumbs.clear();
      ctx.face()?.set(0);
      vela.position.set(0, 0, 0);
      vela.rotation.set(0, 0, 0);
      vela.visible = true;
      balloon.userData.at = null;
      crowd.forEach((p) => (p.o.position.y = p.y));
      toast(0);
      g.stage.aberration.offset.set(0, 0);
      ui.classList.remove('climbing');
      [gripEl, heightEl, bwarn, handsEl, grabEl].forEach((e) => e.remove());
      keysEl.textContent = keysTxt;
      st.remove();
      river.geometry.dispose();
    },
    debug: () => ({ mode, climb: { a: s.a, h: s.h, grip: s.grip, phase: s.phase, t: s.t, ledge: s.ledge }, sT, ski: ski && { u: ski.u, x: ski.x, v: ski.v, z: ski.z, hits: ski.hits }, len: path?.len }),
    cheat(what) {
      s.nextGust = 1e9;
      if (what === 'doubt') {
        s.h = CLIMB.doubtAt * topY - 0.001;
        s.ledge = false;
        s.grip = 1;
        s.next = 0;
        s.lastHand = 0;
      }
      if (what === 'high') {
        s.doubted = true;
        s.h = tiers[12].top;
        s.grip = 1;
      }
      if (what === 'summit') {
        s.doubted = true;
        s.phase = 'climb';
        s.h = topY;
        s.grip = 1;
      }
      if (what === 'drop') s.nextDrop = 1;
      if (what === 'gust') {
        s.doubted = true;
        s.h = tiers[11].top;
        s.nextGust = 1;
      }
      if (what === 'hang') {
        s.doubted = true;
        s.h = tiers[6].top - 0.03;
        s.ledge = false;
        s.grip = 0.001;
      }
      if (what === 'ski') {
        toast(1);
        startSki();
      }
    },
  };
}
