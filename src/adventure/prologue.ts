/**
 * LA PELÍCULA DEL PRINCIPIO: un cumpleaños sano; llega el tío con chizitos y los padres jipis aceptan un solo bowl, lejos del nene. El nene
 * los mira y dice «iu»; huele el café que tuesta el padre (nadie lo explica) y dice «mmm». Los chizitos sacan la cuenta: hay que tostarse.
 * Pasa todo seguido, en el momento: no avanzan las horas. Una lista de planos (`takes`); la cocina es un decorado aparte (`kitchen.ts`).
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
import { buildKid, type KidPose, type KidView } from './kid';
import { buildKitchen, KITCHEN, neckline, type KitchenAct } from './kitchen';
import { crowdOf, createShots } from './shots';

export interface PrologueUi {
  root: HTMLElement;
  subtitle(text: string, secs?: number): void;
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
  ready: Promise<unknown>;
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
  const warm = (): Promise<unknown> => {
    // Texturas y shaders arriba de la placa antes de que haga falta.
    for (const o of [kid.root, kitchen.root])
      o.traverse((m) => {
        const map = ((m as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
        if (map) g.stage.renderer.initTexture(map);
      });
    return g.stage.compile();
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
  /** De dónde sale la cámara: el plano del título. */
  const from0 = { eye: cam.position.clone(), look: cam.getWorldDirection(V(0, 0, 0)).multiplyScalar(3).add(cam.position), lens: cam.getFocalLength() };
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

  const act: KitchenAct = { chop: false, stab: 0, uncle: 0, sad: 0, momNo: 0, shove: 0, pour: 0, roast: 0, fire: 1 };
  /** La mesa a la mañana; `dim` baja la luz para que se lea una llama. */
  const day = (dim = 0): void => {
    sun.target.position.copy(B);
    sun.position.copy(B).add(V(-0.36, 1.3, 0.65));
    sun.color.copy(light.color);
    sun.intensity = light.sun * (1 - dim);
    scene.environmentIntensity = light.env * (1 - 0.75 * dim);
    scene.backgroundIntensity = light.bg * (1 - 0.8 * dim);
    stage.vignette.darkness = light.vig + 0.2 * dim;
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
  const kidDo = (dt: number, p: Partial<KidPose>): void => {
    kid.root.visible = true;
    kid.update(dt, { look: p.reach ?? kid.plate.position, mood: 'eat', reach: null, reachRate: 30, curl: 0, hang: 1, eat: -1, lean: 0.5, ...p });
  };
  /** La cara del nene, de cerca, desde el lado de la mesa. */
  const kidShot = (u: number, dt: number, cut: boolean): void => {
    shots.to(V(seat.x + 1.12 - 0.12 * u, 0.4, seat.z - 0.3), V(seat.x + 0.13, 0.3, seat.z + 0.02), 3, 44, dt, cut);
    shots.focus(V(seat.x + 0.2, 0.33, seat.z), 2.2);
  };
  // El humo del café: una cinta que cruza la mesa hasta la nariz del nene.
  const smokeT = glowTexture('250,246,240', '236,228,218');
  const smokeM = new THREE.SpriteMaterial({ map: smokeT, transparent: true, opacity: 0.2, depthWrite: false });
  const smoke = Array.from({ length: 22 }, () => new THREE.Sprite(smokeM));
  scene.add(...smoke);
  const waft = (t: number, k: number): void => {
    const nose = V(seat.x + 0.3, 0.3, seat.z);
    const from = V(0.45, 0.42, -0.95);
    smoke.forEach((o, i) => {
      const u = ((i / smoke.length + t * 0.22) % 1) * k;
      o.visible = k > 0;
      o.position.lerpVectors(from, nose, u).add(V(0, 0.05 * Math.sin(u * 9 + t * 1.6), 0.045 * Math.sin(u * 7 - t)));
      o.scale.setScalar((0.035 + 0.05 * (1 - u)) * Math.sin(Math.min(1, u * 1.04) * Math.PI) ** 0.5 + 1e-4);
    });
  };
  waft(0, 0);
  const over = crowd.at.clone().add(V(-0.02, 0.215, 0));

  let chops = 0;
  /** Lo que el chizito está echado atrás en el constructor (mira a esa cámara, que es alta). */
  const TILT = Math.asin(new THREE.Vector3().subVectors(CONFIG.camera.position, CONFIG.camera.target).normalize().y);
  const takes: Take[] = [
    // La fiesta: la cámara entra desde el título.
    {
      d: 2.6,
      set: 'mesa',
      draw(u, t, dt, cut) {
        day();
        crowdGroup.visible = false;
        const k = sm(u, 0, 1);
        shots.to(from0.eye.clone().lerp(V(0.75, 0.42, 0.35), k), from0.look.clone().lerp(V(-0.6, 0.2, -0.75), k), 6, lerp(from0.lens, 30, k), dt, cut);
        shots.focus(V(0, 0.1, -0.6), 14);
        kidDo(dt, { eat: (t % 2.4) / 2.4 });
      },
    },
    // ── La cocina ──
    {
      d: 2.6,
      set: 'cocina',
      draw(u, _t, dt, cut) {
        act.chop = true;
        const p = kitchen.chopAt;
        shots.to(p.clone().add(V(-0.2 + 0.03 * u, 0.15, 0.36)), p.clone().add(V(0.035, 0.05, -0.03)), 3, 38, dt, cut);
        shots.focus(p, 1.4);
        kitchenLight(p, 0.7);
      },
    },
    {
      d: 3,
      set: 'cocina',
      say: [[0.8, 'tio-voz', '—¡Traje CHIZITOS!']],
      draw(u, _t, dt, cut) {
        act.uncle = clamp(0.03 + u * 1.05, 0, 1);
        neck([-0.12 + 0.1 * u, 1.62], [0.2, -0.9], 27, 3, dt, cut);
      },
    },
    {
      d: 1.9,
      set: 'cocina',
      say: [[0.55, 'madre-voz', '—Ay, no.']],
      draw(u, _t, dt, cut) {
        // Silencio: el cuchillo queda en el aire.
        act.chop = false;
        act.uncle = 1;
        const p = kitchen.chopAt;
        shots.to(p.clone().add(V(-0.3, 0.2, 0.5 - 0.06 * u)), p.clone().add(V(0.02, 0.09, -0.06)), 3, 46, dt, cut);
        shots.focus(p.clone().add(V(-0.03, 0.12, -0.1)), 1.4);
        kitchenLight(p, 0.7);
      },
    },
    {
      d: 2.2,
      set: 'cocina',
      say: [[0.2, 'madre-voz', '—Es un cumpleaños SANO.']],
      draw(u, t, dt, cut) {
        act.momNo = sm(t, 0.1, 0.4);
        neck([-0.42 + 0.05 * u, 0.86 - 0.1 * u], [-0.48, -0.5], 32, 3, dt, cut);
      },
    },
    {
      d: 2.7,
      set: 'cocina',
      say: [[0.15, 'tio-voz', '—¡Un cumple sin chizitos NO es un cumple!']],
      draw(u, t, dt, cut) {
        act.momNo = 0;
        act.shove = sm(t, 0, 0.3);
        neck([0.02, 0.74 - 0.08 * u], [0.1, -0.5], 33, 3, dt, cut);
      },
    },
    {
      d: 3.4,
      set: 'cocina',
      say: [[0.6, 'padre-voz', '—Yo por mí los tiraría a la BASURA.']],
      draw(u, t, dt, cut) {
        // Ni se da vuelta: sigue con lo suyo, vuelca los granos en la sartén.
        act.shove = 0.25;
        act.pour = clamp(t / 3.4, 0.001, 1);
        neck([0.56 + 0.05 * u, 0.86 - 0.1 * u], [0.74, -0.42], 32, 3, dt, cut);
      },
    },
    {
      d: 2.2,
      set: 'cocina',
      say: [[0.4, 'tio-voz', '—Tienen QUESO.']],
      draw(u, _t, dt, cut) {
        act.pour = 1;
        act.shove = 0;
        act.sad = sm(u, 0, 0.12);
        if (cut) play('papel', 0.8);
        const p = kitchen.bagAt();
        shots.to(p.clone().add(V(0.05, 0.05, 0.6 - 0.14 * u)), p.clone().add(V(0, 0.005, 0)), 3, 48, dt, cut);
        shots.focus(p, 1.4);
        kitchenLight(p, 0.8);
      },
    },
    {
      d: 3.2,
      set: 'cocina',
      say: [[0.15, 'madre-voz', '—Un bowl.'], [1.55, 'madre-voz', '—Y LEJOS del nene.']],
      draw(u, t, dt, cut) {
        // ¡TAC!: el último tajo cierra la discusión.
        act.stab = sm(t, 0.95, 1.12);
        shots.once('stab', t > 1.1, () => {
          play('cuchillo', 1);
          play('tabla', 0.8);
          shots.shake(0.008);
        });
        const p = kitchen.chopAt;
        shots.to(p.clone().add(V(-0.27, 0.17, 0.45 - 0.07 * u)), p.clone().add(V(0.035, 0.07, -0.06)), 3, 42, dt, cut);
        shots.focus(p.clone().add(V(-0.02, 0.06, -0.05)), 1.4);
        kitchenLight(p, 0.7);
      },
    },
    // ── El bowl ──
    {
      d: 3.3,
      set: 'mesa',
      say: [[0.25, 'chizito-voz', '—¡Un CUMPLEAÑOS!'], [1.75, 'chizito-voz', '—¡Hoy nos COMEN!']],
      draw(u, t, dt, cut) {
        day();
        if (cut) play('cajita', 0.8);
        const p = crowd.at.clone().add(V(0.02, 0.055, 0));
        shots.to(p.clone().add(V(0.16 - 0.03 * u, 0.045, 0.17 - 0.02 * u)), p, 3, 38, dt, cut);
        shots.focus(crowd.at, 5);
        crowd.jump(t, 0.02);
      },
    },
    {
      d: 2.6,
      set: 'mesa',
      draw(u, t, dt, cut) {
        // La mano llega arriba del bowl: ¡ahora sí!… y se frena.
        day();
        shots.to(V(0.13 - 0.03 * u, 0.135, 0.12), V(-0.31, 0.075, -0.42), 4, 30, dt, cut);
        shots.focus(crowd.at, 5);
        const at = seat.clone().add(V(0.35, 0.3, 0)).lerp(over, sm(u, 0.05, 0.6));
        kidDo(dt, { reach: at, curl: 0.15 });
        crowd.jump(t, 0.022 * (1 - sm(u, 0.75, 0.9)));
      },
    },
    {
      d: 1.8,
      set: 'mesa',
      say: [[0.35, 'nene-asco', '—Iu.']],
      draw(u, _t, dt, cut) {
        day();
        const p: Partial<KidPose> = { mood: 'disgust', look: crowd.at, reach: V(seat.x + 0.42, 0.3, seat.z + 0.28), curl: 0.1 };
        if (cut) for (let i = 0; i < 20; i++) kidDo(1 / 30, p);
        kidDo(dt, p);
        kidShot(u, dt, cut);
      },
    },
    {
      d: 2.6,
      set: 'mesa',
      draw(u, t, dt, cut) {
        // Y se come el brócoli, feliz.
        day();
        const e = (0.2 + t / 3) % 1;
        if (cut) for (let i = 0; i < 20; i++) kidDo(1 / 30, { eat: 0.2 });
        kidDo(dt, { eat: e });
        shots.once('m1', e > 0.58, () => play('crunch', 1));
        shots.once('m2', e > 0.8, () => play('crunch', 1));
        kidShot(u, dt, cut);
      },
    },
    {
      d: 1.8,
      set: 'mesa',
      say: [[0.35, 'chizito-voz', '—¿Dijo «IU»?']],
      draw(_u, t, dt, cut) {
        day();
        talk(0, Math.max(0, t - 0.35), dt, cut);
      },
    },
    {
      d: 1.6,
      set: 'mesa',
      say: [[0.25, 'chizito-voz', '—Dijo «iu».']],
      draw(_u, t, dt, cut) {
        day();
        talk(1, Math.max(0, t - 0.25), dt, cut, 1.1);
      },
    },
    // ── El café: nadie explica nada ──
    {
      d: 3.4,
      set: 'cocina',
      draw(u, t, dt, cut) {
        if (cut) play('tueste', 1);
        act.uncle = 0;
        act.roast = clamp(t / 3, 0, 1);
        const p = kitchen.panAt;
        shots.to(p.clone().add(V(-0.16 + 0.04 * u, 0.17 - 0.03 * u, 0.29 - 0.05 * u)), p.clone().add(V(-0.045, 0.02, -0.01)), 3, 40, dt, cut);
        shots.focus(p, 1.8);
        kitchenLight(p, 0.7);
      },
    },
    {
      d: 2.8,
      set: 'mesa',
      say: [[1.1, 'nene-hmm', '—Mmm… ¡qué RICO!']],
      draw(u, t, dt, cut) {
        // El humo cruza la mesa y el nene levanta la nariz del brócoli.
        day();
        waft(t + 2, 1);
        const p: Partial<KidPose> = { mood: 'look', look: V(seat.x + 1.1, 0.62 * sm(t, 0.4, 1), seat.z - 0.35), lean: 0.8 };
        if (cut) for (let i = 0; i < 20; i++) kidDo(1 / 30, { eat: 0.1 });
        kidDo(dt, p);
        kidShot(u, dt, cut);
      },
    },
    // ── La idea ──
    {
      d: 2.6,
      set: 'mesa',
      say: [[0.4, 'chizito-voz', '—¿Y por qué no nos TOSTAMOS?']],
      draw(_u, t, dt, cut) {
        day();
        waft(0, 0);
        talk(2, Math.max(0, t - 0.4), dt, cut);
      },
    },
    {
      d: 1.7,
      set: 'mesa',
      say: [[0.25, 'chizito-voz', '—¿Con qué FUEGO?']],
      draw(u, t, dt, cut) {
        day(0.15 * u);
        talk(3, Math.max(0, t - 0.25), dt, cut);
      },
    },
    {
      d: 4,
      set: 'mesa',
      draw(u, t, dt, cut) {
        // Barrido hasta la torta, y trepa piso por piso hasta la llama.
        day(0.55);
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
    {
      d: 2.4,
      set: 'mesa',
      say: [[0.2, 'chizito-voz', '—Tenemos que elegir a UNO.']],
      draw(u, t, dt, cut) {
        // Todos se quedan duros. Nadie se ofrece.
        day(0.25);
        shots.to(crowd.at.clone().add(V(-0.05 - 0.04 * u, 0.2 - 0.05 * u, 0.16)), crowd.at.clone().add(V(0.02 + 0.03 * u, 0.045, 0)), 4, 30, dt, cut);
        shots.focus(crowd.at, 6);
        crowd.jump(t, 0.016 * (1 - sm(t, 0.9, 1.1)));
      },
    },
    // ── El héroe ──
    {
      d: 5.6,
      set: 'mesa',
      say: [[1.5, 'chizito-voz', '—Voy yo.'], [2.7, 'chizito-voz', '—No tenés PIERNAS.'], [4.1, 'chizito-voz', '—Todavía.']],
      draw(u, t, dt, cut) {
        day(0.4);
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
        black.style.opacity = `${sm(t, 5.25, 5.55)}`;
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
    // De frente y en su lugar (el último plano lo deja girado hacia la vela: se empezaba a armar de costado).
    g.pivot.visible = true;
    g.pivot.position.copy(CONFIG.chizitoCenter);
    g.pivot.quaternion.copy(CONFIG.creature.homeRotation);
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
    smoke.forEach((o) => o.removeFromParent());
    smokeM.dispose();
    smokeT.dispose();
    glowT.dispose();
    kitchen.dispose();
    kid.dispose();
    // Sale del negro ya en la mesa de armado.
    black.style.transition = 'opacity .5s';
    requestAnimationFrame(() => (black.style.opacity = '0'));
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
        crowdGroup.visible = true;
      }
      (k.say ?? []).forEach(([at, voice, text], j) => shots.once(`${i}:${j}`, t >= at, () => {
        if (voice) play(voice, 1);
        if (text) ui.subtitle(text, Math.min((k.say![j + 1]?.[0] ?? k.d) - at, 3) - 0.12);
      }));
      k.draw(t / k.d, t, dt, cut);
      if (inK) {
        kitchen.update(clock, dt, act);
        // Cada golpe del cuchillo contra la tabla.
        if (kitchen.cuts() > chops) {
          chops = kitchen.cuts();
          play('cuchillo', i === 1 ? 0.9 : 0.35);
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
