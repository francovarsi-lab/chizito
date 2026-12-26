/**
 * LA PELÍCULA DEL PRINCIPIO: los chizitos esperan en la mesa mientras en la cocina los padres jipis le dicen que no al tío nostálgico;
 * pasan las horas, nadie los toca; escuchan lo del café («crudos, nadie; tostados, todos») y entienden: hace falta FUEGO.
 * Una lista de planos (`takes`), cada uno con lo que se dice; la cocina es un decorado aparte (`kitchen.ts`).
 */
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { SoundId } from '../audio/AudioManager';
import { BULBS_NAME } from '../render/Bulbs';
import { CAKE } from '../render/Party';
import { ROOM } from '../render/Room';
import type { IntroShot } from '../render/CameraRig';
import type { Game } from '../creature/fight/mount';
import { glowTexture } from './candle';
import { buildKid, type KidView } from './kid';
import { buildKitchen, KITCHEN, neckline, type KitchenAct } from './kitchen';
import { crowdOf, createShots } from './shots';

export interface PrologueUi {
  root: HTMLElement;
  subtitle(text: string, secs?: number): void;
  drama(text: string, secs?: number): void;
}
export interface Prologue {
  update(dt: number): void;
  /** Termina ya (la tecla de saltar). */
  skip(): void;
  /** Segundos de película; se puede adelantar (capturas y pruebas). */
  t: number;
  /** Cuándo empieza cada plano. */
  cuts: number[];
}

type Say = [at: number, voice: SoundId | null, text: string];
interface Take {
  d: number;
  set: 'mesa' | 'cocina';
  say?: Say[];
  /** `u` 0…1 del plano, `t` segundos desde que empezó. */
  draw(u: number, t: number, dt: number, cut: boolean): void;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const { lerp, clamp, smoothstep: sm } = THREE.MathUtils;

/** Decorado y actores: se arman con el título en pantalla (si no, el primer plano de la cocina trabaría). */
export interface FilmSet {
  kitchen: ReturnType<typeof buildKitchen>;
  kid: KidView;
  ready: Promise<void>;
}
export function prepareSet(g: Game): FilmSet {
  const kitchen = buildKitchen(g.stage.scene);
  const kid = buildKid();
  // A la izquierda de la mesa, al lado del bowl; con su plato de brócoli.
  kid.root.position.set(ROOM.cx - ROOM.table.halfW - 0.34, ROOM.floorY, -0.42);
  kid.root.rotation.y = Math.PI / 2;
  kid.plate.position.set(-0.47, 0, -0.52);
  g.stage.scene.add(kid.root, kid.plate);
  for (const o of [kid.root, kid.plate, kitchen.root]) o.visible = false;
  const warm = (): void => {
    // Texturas y shaders arriba de la placa antes de que haga falta.
    for (const o of [kid.root, kitchen.root])
      o.traverse((m) => {
        const map = ((m as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
        if (map) g.stage.renderer.initTexture(map);
      });
    void g.stage.renderer.compileAsync(g.stage.scene, g.stage.camera).catch(() => undefined);
  };
  return { kitchen, kid, ready: Promise.all([kitchen.ready, kid.ready]).then(warm) };
}

export function startPrologue(g: Game, set: FilmSet, ui: PrologueUi, done: (from: IntroShot) => void): Prologue {
  const { stage } = g;
  const { scene, sun } = stage;
  const cam = stage.camera;
  const { kitchen, kid } = set;
  const play = (id: SoundId, k = 1): void => g.audio.play(id, k);

  // ── Lo que se toca y se devuelve ──
  const light = { sun: sun.intensity, color: sun.color.clone(), env: scene.environmentIntensity, bg: scene.backgroundIntensity, vig: stage.vignette.darkness, pos: sun.position.clone(), target: sun.target.position.clone(), ext: sun.shadow.camera.right, band: stage.dof.focusBand };
  const crowdGroup = scene.getObjectByName('solo-pelea')!;
  const bulbs = scene.getObjectByName(BULBS_NAME);
  crowdGroup.visible = true;
  if (bulbs) bulbs.visible = false;
  const hidden: THREE.Object3D[] = [];
  const hide = (o: THREE.Object3D | undefined): void => {
    if (!o?.visible) return;
    o.visible = false;
    hidden.push(o);
  };
  // En la mesa, sólo la fiesta: los recipientes de ingredientes llegan con el juego.
  for (const o of scene.getObjectByName('backdrop')?.children ?? []) if (o.name !== 'mesa' && o.name !== 'far-props') hide(o);
  hide(g.bowlShadow?.decal);
  hide(g.contactShadow?.decal);
  g.pivot.visible = false;
  stage.shadowEvery = 1;
  scene.updateMatrixWorld(true);

  const shots = createShots(g);
  const crowd = crowdOf(scene);
  const B = crowd.at.clone().setY(0);
  const cake = scene.getObjectByName('torta')!;
  const flame = cake.getObjectByName('vela')!.children[1];
  const tip = flame.getWorldPosition(V(0, 0, 0));
  const glowT = glowTexture();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#ffc46b', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  halo.position.copy(tip);
  scene.add(halo);
  const black = document.createElement('div');
  black.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0';
  ui.root.prepend(black);
  const clockEl = document.createElement('div');
  clockEl.style.cssText = 'position:absolute;right:7vw;top:15vh;font:400 clamp(54px,8.4vw,132px)/1 var(--display);color:#fff8ec;text-shadow:0 .04em .16em #0008;opacity:0;transition:opacity .25s';
  ui.root.append(clockEl);

  const act: KitchenAct = { chop: false, uncle: 0, sad: 0, momNo: 0, dadNo: 0, pour: 0, roast: 0, fire: 0 };
  /** La hora de la mesa: 0 = mañana, 1 = atardecer (el sol gira, baja y se pone naranja). */
  const day = (k: number, dim = 0): void => {
    const a = lerp(-0.5, 0.95, k);
    const h = lerp(1.05, 0.42, k);
    sun.target.position.copy(B);
    sun.position.copy(B).add(V(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)).multiplyScalar(1.5));
    sun.color.copy(light.color).lerp(new THREE.Color('#ff9a4a'), sm(k, 0.45, 1));
    sun.intensity = light.sun * lerp(1, 0.75, k) * (1 - dim);
    scene.environmentIntensity = light.env * lerp(1, 0.42, sm(k, 0.3, 1)) * (1 - 0.75 * dim);
    scene.backgroundIntensity = light.bg * (1 - 0.8 * dim);
    stage.vignette.darkness = light.vig + 0.18 * sm(k, 0.3, 1) + 0.15 * dim;
  };
  const ext = (r: number): void => {
    const c = sun.shadow.camera;
    if (c.right === r) return;
    c.left = c.bottom = -r;
    c.right = c.top = r;
    c.updateProjectionMatrix();
  };
  /** La cocina: sol de ventana (izquierda, atrás) y un poco de frente. */
  const kitchenLight = (at: THREE.Vector3, r: number): void => {
    ext(r);
    sun.target.position.copy(at);
    sun.position.copy(at).add(V(-0.75, 0.95, 0.62).multiplyScalar(1.15));
    sun.color.set('#fff0dc');
    sun.intensity = light.sun;
    scene.environmentIntensity = light.env * 0.8;
    stage.vignette.darkness = light.vig + 0.12;
  };
  const neck = (eye: [number, number], look: [number, number], lens: number, rate: number, dt: number, cut: boolean, top?: number, focus?: THREE.Vector3): void => {
    const p = neckline(cam, eye, look, lens, top);
    shots.to(p.eye, p.look, rate, lens, dt, cut);
    shots.focus(focus ?? V(look[0], 0.2, look[1]).add(KITCHEN), focus ? 1.2 : 2.2);
    kitchenLight(V(look[0], 0, look[1] * 0.5).add(KITCHEN), 1.5);
  };
  /** El que habla en el bowl, de cerca: la cámara a su altura, los otros atrás. */
  const talk = (i: number, t: number, dt: number, cut: boolean, k = 1): void => {
    const at = crowd.speak(i, t);
    const out = at.clone().sub(crowd.at).setY(0).normalize().lerp(V(0.45, 0, 0.9), 0.7).normalize();
    shots.to(at.clone().addScaledVector(out, 0.2 * k).add(V(0, 0.045, 0)), at.clone().add(V(0, 0.012, 0)), 3, 44, dt, cut);
    shots.focus(at.clone().addScaledVector(out, 0.01), 0.5);
  };
  const seat = V(kid.root.position.x, 0, kid.root.position.z);
  const kidDo = (dt: number, hand: THREE.Vector3 | null, curl: number, eat = -1): void => {
    kid.update(dt, { look: hand ?? kid.plate.position, mood: 'eat', reach: hand, reachRate: 30, curl, hang: 1, eat, lean: 0.5 });
  };
  const over = crowd.at.clone().add(V(-0.02, 0.215, 0));
  const plate = kid.plate.position.clone().add(V(0, 0.2, 0));

  /** Las horas: mismo encuadre, otra luz. `f` mueve la mano del nene. */
  const hours = (hour: string, k0: number, k1: number, hand: (u: number) => [THREE.Vector3 | null, number], jump: (u: number) => number): Take['draw'] => (u, t, dt, cut) => {
    if (cut) {
      clockEl.textContent = hour;
      clockEl.style.opacity = '1';
      play('latido', 0.9);
    }
    day(lerp(k0, k1, u));
    shots.to(V(0.13 - 0.03 * u, 0.135, 0.12), V(-0.31, 0.075, -0.42), 4, 30, dt, cut);
    shots.focus(crowd.at, 5);
    const [h, curl] = hand(u);
    kid.root.visible = true;
    kidDo(dt, h, curl, h ? -1 : (t % 2.4) / 2.4);
    crowd.jump(t, jump(u));
  };

  let chopAt = 0;
  /** Lo que el chizito está echado atrás en el constructor (mira a esa cámara, que es alta). */
  const TILT = Math.asin(new THREE.Vector3().subVectors(CONFIG.camera.position, CONFIG.camera.target).normalize().y);
  const takes: Take[] = [
    // ── La esperanza ──
    {
      d: 4,
      set: 'mesa',
      say: [[1.3, 'chizito-voz', '—¡Hoy es el cumpleañito!']],
      draw(u, t, dt, cut) {
        day(0);
        const k = sm(u, 0, 1);
        shots.to(V(lerp(-0.08, -0.08, k), lerp(0.64, 0.2, k), lerp(1.22, 0.12, k)), V(lerp(0.03, -0.2, k), lerp(0.14, 0.03, k), lerp(-0.55, -0.35, k)), cut ? 1 : 6, lerp(26, 32, k), dt);
        shots.focus(crowd.at, 12);
        crowd.jump(t, 0.012);
      },
    },
    {
      d: 2.7,
      set: 'mesa',
      say: [[0.25, 'chizito-voz', '—¡Nos van a comer a TODOS!'], [0.8, 'chizito-voz', '']],
      draw(u, t, dt, cut) {
        day(0);
        const p = crowd.at.clone().add(V(0.02, 0.055, 0));
        shots.to(p.clone().add(V(0.16 - 0.03 * u, 0.045, 0.17 - 0.02 * u)), p, 3, 38, dt, cut);
        shots.focus(crowd.at, 5);
        crowd.jump(t, 0.02);
      },
    },
    // ── La cocina ──
    {
      d: 3,
      set: 'cocina',
      draw(u, _t, dt, cut) {
        act.chop = true;
        const p = kitchen.chopAt;
        shots.to(p.clone().add(V(-0.24 + 0.04 * u, 0.12, 0.27)), p.clone().add(V(-0.02, 0.05, -0.04)), 3, 42, dt, cut);
        shots.focus(p, 1.4);
        kitchenLight(p, 0.7);
      },
    },
    {
      d: 3.6,
      set: 'cocina',
      say: [[1.1, 'tio-voz', '—¡Ya dejé los CHIZITOS y demás en la mesa!']],
      draw(u, _t, dt, cut) {
        act.chop = true;
        act.uncle = clamp(0.03 + u * 1.02, 0, 1);
        neck([-0.12 + 0.1 * u, 1.62], [0.2, -0.9], 27, 3, dt, cut);
      },
    },
    {
      d: 1.5,
      set: 'cocina',
      draw(u, _t, dt, cut) {
        // Silencio: el cuchillo queda en el aire.
        act.chop = false;
        act.uncle = 1;
        const p = kitchen.chopAt;
        shots.to(p.clone().add(V(0.3, 0.2, 0.5 - 0.05 * u)), p.clone().add(V(-0.03, 0.1, -0.06)), 3, 50, dt, cut);
        shots.focus(p.clone().add(V(-0.05, 0.12, -0.1)), 1.4);
        kitchenLight(p, 0.7);
      },
    },
    {
      d: 4.3,
      set: 'cocina',
      say: [[0.15, 'madre-voz', '—¿Chizitos?'], [1.6, 'madre-voz', '—No, no. Este es un cumpleaños SANO.']],
      draw(u, t, dt, cut) {
        act.uncle = 1;
        act.momNo = sm(t, 1.4, 1.75);
        neck([-0.38 + 0.05 * u, 0.92 - 0.1 * u], [-0.48, -0.5], 32, 3, dt, cut);
      },
    },
    {
      d: 3.2,
      set: 'cocina',
      say: [[0.5, 'tio-voz', '—Pero… un cumple sin chizitos…']],
      draw(u, _t, dt, cut) {
        act.uncle = 1;
        act.momNo = 0;
        act.sad = sm(u, 0, 0.18);
        const p = kitchen.bagAt();
        shots.to(p.clone().add(V(0.05, 0.05, 0.62 - 0.1 * u)), p.clone().add(V(0, 0.005, 0)), 3, 48, dt, cut);
        shots.focus(p, 1.4);
        kitchenLight(p, 0.8);
      },
    },
    {
      d: 4.4,
      set: 'cocina',
      say: [[0.4, 'padre-voz', '—Nuestro hijo come BIEN.'], [2.3, 'padre-voz', '—Eso no lo va a comer nadie.']],
      draw(u, t, dt, cut) {
        act.dadNo = sm(t, 0.2, 0.55);
        neck([0.72 - 0.05 * u, 0.98 - 0.08 * u], [0.72, -0.5], 32, 3, dt, cut);
      },
    },
    // ── Las horas ──
    {
      d: 2.6,
      set: 'mesa',
      say: [[0.7, 'chizito-voz', '—¿Nadie…?']],
      draw(_u, t, dt, cut) {
        act.dadNo = 0;
        day(0.08);
        if (cut) play('cajita', 0.8);
        talk(0, Math.max(0, t - 0.7), dt, cut);
      },
    },
    {
      d: 4,
      set: 'mesa',
      // La mano llega arriba del bowl (¡ahora sí!)… y se va al brócoli.
      draw: hours('11:00', 0.1, 0.35, (u) => [seat.clone().add(V(0.35, 0.3, 0)).lerp(over, sm(u, 0.05, 0.34)).lerp(plate, sm(u, 0.58, 0.78)), sm(u, 0.8, 0.88)], (u) => 0.022 * sm(u, 0.15, 0.3) * (1 - sm(u, 0.6, 0.68))),
    },
    { d: 2.6, set: 'mesa', draw: hours('14:00', 0.5, 0.7, () => [null, 0], () => 0) },
    {
      d: 2.8,
      set: 'mesa',
      draw(u, t, dt, cut) {
        hours('18:00', 0.88, 1, () => [null, 0], () => 0)(u, t, dt, cut);
        kid.root.visible = false;
      },
    },
    {
      d: 2.8,
      set: 'mesa',
      say: [[0.5, 'chizito-voz', '—Nadie nos quiere.']],
      draw(_u, t, dt, cut) {
        day(1);
        talk(1, Math.max(0, t - 0.5), dt, cut, 1.1);
      },
    },
    // ── El café ──
    {
      d: 5,
      set: 'cocina',
      say: [[0.3, 'padre-voz', '—Bueno… voy a tostar mis granos de café.'], [2.8, 'padre-voz', '—Así hay café para el cumpleaños.']],
      draw(u, t, dt, cut) {
        act.uncle = 0;
        act.sad = 0;
        act.pour = clamp((t - 0.4) / 3.4, 0, 1);
        act.fire = sm(t, 3.9, 4.3);
        neck([0.6 + 0.06 * u, 0.9 - 0.1 * u], [0.78, -0.4], 32, 3, dt, cut);
      },
    },
    {
      d: 4.4,
      set: 'cocina',
      say: [[0.35, 'padre-voz', '—Crudos, no los quiere nadie.'], [2.35, 'padre-voz', '—TOSTADOS… ¡los quieren todos!']],
      draw(u, t, dt, cut) {
        if (cut) play('tueste', 1);
        act.pour = 1;
        act.fire = 1;
        act.roast = clamp(t / 3.7, 0, 1);
        const p = kitchen.panAt;
        shots.to(p.clone().add(V(-0.1 + 0.03 * u, 0.16 - 0.03 * u, 0.25 - 0.05 * u)), p.clone().add(V(0, 0.012, 0)), 3, 42, dt, cut);
        shots.focus(p, 1.8);
        kitchenLight(p, 0.7);
      },
    },
    // ── La idea ──
    {
      d: 1.9,
      set: 'mesa',
      say: [[0.25, 'chizito-voz', '—¿Escucharon ESO?']],
      draw(_u, t, dt, cut) {
        day(1, 0.15);
        talk(2, Math.max(0, t - 0.25), dt, cut);
      },
    },
    {
      d: 3.1,
      set: 'mesa',
      say: [[0.2, 'chizito-voz', '—Nadie los quería… y los TOSTÓ.'], [1.9, 'chizito-voz', '—¡Hay que tostarnos!']],
      draw(u, t, dt, cut) {
        day(1, 0.3);
        const second = t > 1.8;
        talk(second ? 3 : 0, second ? t - 1.9 : Math.max(0, t - 0.2), dt, cut || (second && t - dt <= 1.8), 1 - 0.12 * u);
      },
    },
    {
      d: 1.9,
      set: 'mesa',
      draw(u, t, dt, cut) {
        day(1, 0.45);
        if (cut) {
          ui.drama('¡NECESITAMOS FUEGO!', 1.6);
          play('chizito-voz');
          play('golpe-pesado', 0.7);
          shots.shake(0.004);
        }
        // Desde arriba, y la cámara se da vuelta hacia la torta.
        shots.to(crowd.at.clone().add(V(-0.05 - 0.04 * u, 0.2 - 0.05 * u, 0.16)), crowd.at.clone().add(V(0.02 + 0.03 * u, 0.045, 0)), 4, 30, dt, cut);
        shots.focus(crowd.at, 6);
        crowd.jump(t, 0.022);
      },
    },
    {
      d: 5,
      set: 'mesa',
      draw(u, t, dt, cut) {
        // Barrido hasta la torta, y trepa piso por piso hasta la llama.
        day(1, 0.62);
        if (cut) play('vela', 0.9);
        const dir = B.clone().sub(tip).setY(0).normalize();
        const base = V(CAKE.x, 0, CAKE.z);
        const k = sm(u, 0.02, 0.82);
        const r = lerp(0.95, 0.17, sm(u, 0.35, 0.92));
        const a = lerp(-0.5, 0.35, u);
        const o = dir.clone().applyAxisAngle(V(0, 1, 0), a);
        const y = lerp(0.12, tip.y + 0.012, k);
        const c = base.clone().lerp(V(tip.x, 0, tip.z), k);
        shots.to(c.clone().addScaledVector(o, r).setY(y), c.clone().setY(lerp(0.3, tip.y - 0.004, k)), cut ? 1 : 8, lerp(24, 42, k), dt, cut);
        shots.focus(V(c.x, y, c.z), 6);
        const g1 = sm(u, 0.6, 0.95) * (0.93 + 0.07 * Math.sin(t * 19));
        halo.scale.setScalar(0.05 + 0.05 * g1);
        halo.material.opacity = 0.6 * g1;
      },
    },
    // ── El héroe ──
    {
      d: 3.4,
      set: 'mesa',
      say: [[1.75, 'chizito-voz', '—Voy yo.']],
      draw(u, t, dt, cut) {
        day(1, 0.4);
        if (cut) play('salto', 1);
        halo.material.opacity = 0.95;
        halo.scale.setScalar(0.34 + 0.02 * Math.sin(t * 17));
        // Sale del bowl de un salto, da una vuelta y queda flotando, derecho, con la torta y la llama atrás.
        const k = clamp((t - 0.15) / 1.05, 0, 1);
        const end = CONFIG.chizitoCenter;
        g.pivot.visible = k > 0;
        g.pivot.position.lerpVectors(V(B.x, 0.05, B.z), end, 1 - (1 - k) ** 1.6);
        g.pivot.position.y += Math.sin(k * Math.PI) * 0.055 + (k === 1 ? 0.0015 * Math.sin(t * 3) : 0);
        const dir = tip.clone().sub(end).setY(0).normalize();
        const side = V(-dir.z, 0, dir.x);
        const eye = end.clone().addScaledVector(dir, -0.46 + 0.07 * u).addScaledVector(side, 0.055).setY(0.035);
        const yaw = Math.atan2(eye.x - end.x, eye.z - end.z) * 0.75;
        g.pivot.quaternion.copy(CONFIG.creature.homeRotation).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(TILT, yaw - (1 - k) * Math.PI * 2, 0, 'YXZ')));
        shots.to(eye, end.clone().addScaledVector(side, 0.04).add(V(0, 0.012, 0)), 3, 64, dt, cut);
        shots.focus(end, 1.6);
        black.style.opacity = `${sm(t, 3.05, 3.35)}`;
      },
    },
  ];
  const cuts = takes.reduce<number[]>((a, k) => [...a, a[a.length - 1] + k.d], [0]);
  const END = cuts[cuts.length - 1];

  let ready = false;
  let waited = 0;
  void set.ready.catch(() => undefined).then(() => (ready = true));
  let over_ = false;
  let clock = 0;
  const finish = (): void => {
    if (over_) return;
    over_ = true;
    const from: IntroShot = { position: V(0, 0.13, 0.5), target: V(0, 0.08, -0.06), focalLength: 30 };
    crowd.home();
    crowdGroup.visible = false;
    if (bulbs) bulbs.visible = true;
    for (const o of hidden) o.visible = true;
    g.pivot.visible = true;
    sun.intensity = light.sun;
    sun.color.copy(light.color);
    sun.position.copy(light.pos);
    sun.target.position.copy(light.target);
    sun.target.updateMatrixWorld();
    ext(light.ext);
    scene.environmentIntensity = light.env;
    scene.backgroundIntensity = light.bg;
    stage.vignette.darkness = light.vig;
    stage.dof.focusBand = light.band;
    stage.shadowEvery = 3;
    stage.aberration.offset.set(0, 0);
    halo.removeFromParent();
    halo.material.dispose();
    glowT.dispose();
    kitchen.dispose();
    kid.dispose();
    // Sale del negro ya en la mesa de armado.
    black.style.transition = 'opacity .5s';
    requestAnimationFrame(() => (black.style.opacity = '0'));
    clockEl.remove();
    window.setTimeout(() => black.remove(), 700);
    done(from);
  };
  const self: Prologue = {
    t: 0,
    cuts,
    skip: finish,
    update(dt) {
      if (over_) return;
      let i = 0;
      while (i + 1 < takes.length && self.t >= cuts[i + 1]) i++;
      const k = takes[i];
      // La cocina todavía se está bajando: se espera en negro (un tope de 6 s).
      if (k.set === 'cocina' && !ready && (waited += dt) < 6) {
        black.style.opacity = '1';
        return;
      }
      black.style.opacity = '0';
      clock += dt;
      const t = self.t - cuts[i];
      const cut = shots.is(i);
      const inK = k.set === 'cocina';
      kitchen.root.visible = inK;
      kid.plate.visible = !inK;
      if (!inK) ext(0.6);
      if (cut) {
        kid.root.visible = false;
        clockEl.style.opacity = '0';
      }
      (k.say ?? []).forEach(([at, voice, text], j) => shots.once(`${i}:${j}`, t >= at, () => {
        if (voice) play(voice, 1);
        if (text) ui.subtitle(text, Math.min((k.say![j + 1]?.[0] ?? k.d) - at, 3) - 0.12);
      }));
      k.draw(t / k.d, t, dt, cut);
      if (inK) {
        kitchen.update(clock, dt, act);
        // Cada golpe del cuchillo contra la tabla.
        if (act.chop && (chopAt += dt * 3.1) >= 1) {
          chopAt -= 1;
          play('cuchillo', i === 2 ? 0.9 : 0.35);
        }
      }
      sun.target.updateMatrixWorld();
      shots.tick(dt);
      self.t += dt;
      if (self.t >= END) finish();
    },
  };
  return self;
}
