import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { broccoliGeometry, broccoliMaterial } from '../assets/procedural/broccoli';
import { prepareGlb } from '../assets/AssetRegistry';
import { createArm } from './arm';
import type { HandShape } from './hand';

/**
 * EL NENE: el hijo gordito de los padres jipis, parado al lado de la mesa (pies en el piso, la panza contra el borde). La CABEZA
 * (pelo, vincha de crochet con margarita, trencitas) y el CUERPO (remera batik, chaleco de crochet, corderoy) son modelos 3D del
 * personaje aprobado (`docs/arte/nene-concepto.jpg`): `nene-cabeza.glb` y `nene-cuerpo.glb`, sin cara ni brazos. Lo que ACTÚA es
 * código: ojos con párpados y cejas, boca que mastica, cintura que se dobla (dos huesos), brazos de goma (`arm.ts`) y manos de una sola piel (`hand.ts`).
 * Marco local: origen en el piso entre los pies, mirando a +Z, y arriba +Y (1,45 m de alto).
 */
/** `scared`: la bola de fuego (manos en los cachetes, grito). `cry`: llora a chorros; corriendo (`run`), con los brazos en alto. */
export type KidMood = 'eat' | 'look' | 'sus' | 'disgust' | 'scared' | 'cry';

export interface KidPose {
  /** Punto (mundo) que mira. */
  look: THREE.Vector3;
  mood: KidMood;
  /** Mano derecha: punto (mundo) adonde va, o null = comiendo (la maneja `eat`). Si no llega, el brazo SE ESTIRA (de goma). */
  reach: THREE.Vector3 | null;
  /** Qué tan rápido va la mano hacia `reach` (1/s; por defecto 9). Alto = la mano va exacta (el que la mueve ya la suaviza). */
  reachRate?: number;
  /** Dedos de la derecha: 0 abiertos … 1 agarrando con dos dedos (como quien levanta un bicho). */
  curl: number;
  /** La derecha agarra desde arriba: los dedos apuntan para abajo (0…1). */
  hang?: number;
  /** Corre (se va): rebota y revolea los brazos. */
  run?: boolean;
  /** Ciclo de comer (0…1): mano al plato, agarra, a la boca, mastica. −1 = no come. */
  eat: number;
  /** Cuánto se inclina sobre la mesa (0…1). */
  lean: number;
}

export interface KidView {
  /** Ya se le ve el cuerpo y la cabeza. */
  ready: Promise<void>;
  root: THREE.Group;
  /** El plato de brócolis (va en la mesa, en coordenadas de mundo). */
  plate: THREE.Group;
  update(dt: number, p: KidPose): void;
  /** Entre las yemas de la derecha (mundo): ahí queda lo que agarra y de ahí sale lo que tira. */
  palm(out: THREE.Vector3): THREE.Vector3;
  /** Muñeca (mundo): el punto que sigue `reach`. */
  wrist(out: THREE.Vector3): THREE.Vector3;
  /** Centro de la cabeza (mundo). */
  head(out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** Tamaño (m) del cuerpo y la cabeza: los GLB miden 1. */
const BODY = 1.1;
const HEAD = 0.58;

let parts: Promise<[THREE.Mesh, THREE.Mesh]> | null = null;
/** Baja (una sola vez) la cabeza y el cuerpo. */
export function loadKid(): Promise<[THREE.Mesh, THREE.Mesh]> {
  const one = async (f: string): Promise<THREE.Mesh> => {
    const g = (await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/models/${f}.glb`)).scene;
    prepareGlb(g);
    return g.getObjectByProperty('isMesh', true) as THREE.Mesh;
  };
  return (parts ??= Promise.all([one('nene-cabeza'), one('nene-cuerpo')]));
}

function tieDye(): THREE.CanvasTexture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d')!;
  const img = x.createImageData(n, n);
  const col = new THREE.Color();
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n - 0.5;
      const v = j / n - 0.5;
      const r = Math.hypot(u, v);
      const a = Math.atan2(v, u);
      // Espiral de colores con vetas blancas, como teñida a mano.
      const h = ((r * 2.3 + a / (Math.PI * 2)) % 1 + 1) % 1;
      const vein = Math.pow(Math.abs(Math.sin(a * 9 + r * 9)), 6);
      col.setHSL(h, 0.52, 0.5 + vein * 0.2);
      const k = (j * n + i) * 4;
      img.data[k] = col.r * 255;
      img.data[k + 1] = col.g * 255;
      img.data[k + 2] = col.b * 255;
      img.data[k + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}

export function buildKid(): KidView {
  const root = new THREE.Group();
  root.name = 'nene';
  root.userData.adv = 'skip';
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const G = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const M = <T extends THREE.Material>(m: T): T => (mats.push(m), m);
  const skinLook = { color: '#e6c6b2', roughness: 0.7, sheen: 0.3, sheenColor: new THREE.Color('#ffd8c6') };
  const skin = M(new THREE.MeshPhysicalMaterial(skinLook));
  const dye = tieDye();
  texs.push(dye);
  const shirt = M(new THREE.MeshStandardMaterial({ map: dye, roughness: 0.9 }));
  const white = M(new THREE.MeshPhysicalMaterial({ color: '#fbfbf6', roughness: 0.2, clearcoat: 0.6 }));
  const pupilM = M(new THREE.MeshPhysicalMaterial({ color: '#2b1a10', roughness: 0.25, clearcoat: 1 }));
  const brow = M(new THREE.MeshStandardMaterial({ color: '#6b4024', roughness: 0.8 }));
  const mouthM = M(new THREE.MeshStandardMaterial({ color: '#5a1a1e', roughness: 0.6 }));
  const tongueM = M(new THREE.MeshPhysicalMaterial({ color: '#ff6f86', roughness: 0.35, clearcoat: 0.5 }));
  const sphere = G(new THREE.SphereGeometry(1, 32, 22));
  const lowS = G(new THREE.SphereGeometry(1, 16, 12));
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, pos: THREE.Vector3, sc: THREE.Vector3 | number = 1): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.position.copy(pos);
    if (typeof sc === 'number') o.scale.setScalar(sc);
    else o.scale.copy(sc);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };

  // ── Cuerpo y cabeza (GLB, llegan cuando terminan de bajar). El cuerpo es UNA piel con dos huesos: se dobla en la cintura. ──
  const hips = new THREE.Bone();
  const torso = new THREE.Bone();
  torso.position.set(0, 0.5, 0);
  root.add(hips, torso);
  const neck = new THREE.Group();
  neck.position.set(0, 1.04, 0.015);
  root.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.108, 0.01);
  neck.add(head);
  let alive = true;
  const ready = loadKid().then(([hm, bm]) => {
    if (!alive) return;
    const h = mesh(hm.geometry, hm.material as THREE.Material, head, V(0, 0, 0), HEAD);
    h.receiveShadow = false; // el flequillo le tapaba los ojos con su sombra
    const g = G(bm.geometry.clone());
    g.scale(BODY, BODY, BODY * 1.2).translate(0, BODY / 2, 0);
    const y = g.attributes.position;
    const si = new Uint16Array(y.count * 4);
    const sw = new Float32Array(y.count * 4);
    for (let i = 0; i < y.count; i++) {
      const w = THREE.MathUtils.smoothstep(y.getY(i), 0.42, 0.62);
      si.set([0, 1, 0, 0], i * 4);
      sw.set([1 - w, w, 0, 0], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const b = new THREE.SkinnedMesh(g, bm.material);
    b.castShadow = b.receiveShadow = true;
    b.frustumCulled = false;
    root.add(b);
    const inv0 = [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, -0.5, 0)];
    b.bind(new THREE.Skeleton([hips, torso], inv0), new THREE.Matrix4());
  });
  const eyes: { ball: THREE.Mesh; pupil: THREE.Mesh; glint: THREE.Mesh; lid: THREE.Mesh; low: THREE.Mesh; brow: THREE.Mesh; home: THREE.Vector3; side: number }[] = [];
  for (const sx of [-1, 1]) {
    // Ojo casi esférico (los párpados giran sobre él sin despegarse), hundido en la cuenca de la cara.
    const home = V(sx * 0.06, 0.05, 0.116);
    const ball = mesh(sphere, white, head, home, V(0.033, 0.035, 0.03));
    const pupil = mesh(sphere, pupilM, head, home.clone().add(V(0, 0, 0.026)), V(0.016, 0.018, 0.007));
    const glint = mesh(lowS, white, head, home.clone().add(V(0.006, 0.008, 0.032)), 0.0045);
    glint.castShadow = false;
    // Párpados: media esfera de piel que baja sobre el ojo (arriba) y otra que sube (abajo).
    const lid = mesh(G(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2)), skin, head, home, V(0.0355, 0.0355, 0.0335));
    const low = mesh(G(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), skin, head, home, V(0.0355, 0.0355, 0.0335));
    const b = mesh(G(new THREE.CapsuleGeometry(0.008, 0.04, 4, 10)), brow, head, home.clone().add(V(0, 0.042, 0.012)));
    b.rotation.z = Math.PI / 2;
    eyes.push({ ball, pupil, glint, lid, low, brow: b, home, side: sx });
  }
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.066, 0.155);
  head.add(mouth);
  const lips = mesh(sphere, mouthM, mouth, V(0, 0, 0), V(0.032, 0.008, 0.012));
  const teeth = mesh(lowS, white, mouth, V(0, 0.017, 0.004), V(0.024, 0.006, 0.01));
  const tongue = mesh(sphere, tongueM, mouth, V(0, -0.012, 0.01), V(0.019, 0.026, 0.009));
  // ── Brazos y manos (`arm.ts`, `hand.ts`): el brazo de un nene gordito, con la manga corta teñida. ──
  const armSkin = M(new THREE.MeshPhysicalMaterial({ ...skinLook, vertexColors: true }));
  const shirtDS = M((shirt as THREE.MeshStandardMaterial).clone());
  shirtDS.side = THREE.DoubleSide;
  const arms = [-1, 1].map((side) => ({
    side,
    shoulder: V(side * 0.2, 0.345, 0),
    rig: createArm(root, {
      side,
      shoulder: V(side * 0.2, 0.345, 0),
      l1: 0.215,
      l2: 0.2,
      profile: [[0, 0.07], [0.03, 0.073], [0.09, 0.067], [0.15, 0.06], [0.195, 0.051], [0.215, 0.046], [0.245, 0.044], [0.29, 0.045], [0.35, 0.036], [0.395, 0.027], [0.42, 0.024]],
      skin: armSkin,
      sleeve: { mat: shirtDS, to: 0.1, wide: [0.012, 0.024] },
      hand: { scale: 1.12, slim: 1 },
    }),
  }));
  // Hombros de la remera (la manga se une al torso sin hueco aunque el brazo suba).
  for (const a of arms) mesh(sphere, shirt, torso, a.shoulder.clone().add(V(-a.side * 0.012, -0.006, 0)), V(0.086, 0.084, 0.096));

  // ── El plato de brócolis (en la mesa: lo agrega quien lo usa). ──
  const plate = new THREE.Group();
  plate.name = 'plato-nene';
  const ceramic = M(new THREE.MeshPhysicalMaterial({ color: '#f7f1e6', roughness: 0.2, clearcoat: 0.7 }));
  mesh(G(new THREE.CylinderGeometry(0.1, 0.085, 0.012, 40)), ceramic, plate, V(0, 0.006, 0));
  const veg = M(broccoliMaterial());
  const bro = G(broccoliGeometry(1, false, 3));
  [[0, 0], [-0.045, 0.02], [0.04, 0.032], [-0.02, -0.045], [0.043, -0.03], [-0.012, 0.055]].forEach(([x, z], i) => {
    mesh(bro, veg, plate, V(x, 0.012, z), 1 + 0.15 * Math.sin(i * 7)).rotation.y = 0.8 * Math.sin(i * 2.3);
  });
  // El que se lleva a la boca, agarrado del tallo con la copa para arriba; después del primer mordisco le falta un pedazo.
  const FOOD = 1.5;
  const bite = mesh(bro, veg, root, V(0, 0, 0), FOOD);
  const gone = G(bro.clone());
  {
    const at = gone.attributes.position;
    const col = gone.attributes.color;
    const c0 = V(0.002, 0.05, -0.012);
    const v = V(0, 0, 0);
    for (let i = 0; i < at.count; i++) {
      const d = v.fromBufferAttribute(at, i).distanceTo(c0);
      if (d > 0.0235 || v.y < 0.02) continue;
      v.sub(c0).setLength(0.0235 - 0.0012 * Math.sin(i * 1.7)).add(c0);
      at.setXYZ(i, v.x, Math.max(0.021, v.y), v.z);
      col.setXYZ(i, 0.55, 0.7, 0.3);
    }
    gone.computeVertexNormals();
  }
  const CRUMBS = 9;
  const crumbs = new THREE.InstancedMesh(lowS, M(new THREE.MeshStandardMaterial({ color: '#4f9a34', roughness: 0.8 })), CRUMBS);
  crumbs.frustumCulled = false;
  crumbs.visible = false;
  root.add(crumbs);
  let bitAt = -9;
  let wasE = -1;
  const pinOff = V(0.09, 0.03, 0);
  const mouthAt = V(0, 1.08, 0.2);
  // Lágrimas: saltan de los dos ojos en arco.
  const tearM = M(new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 }));
  const TEARS = 26;
  const tears = new THREE.InstancedMesh(lowS, tearM, TEARS);
  tears.frustumCulled = false;
  tears.visible = false;
  head.add(tears);

  // ── Animación ──
  let t = 0;
  let blink = 0;
  let yaw = 0;
  let pitch = 0;
  let disgust = 0;
  let sus = 0;
  let leanS = 0;
  let twist = 0;
  let bend = 0;
  let reaching = false;
  const handPos = arms.map((a) => a.shoulder.clone().add(V(0, 0.1, 0.05)));
  const tmp = V(0, 0, 0);
  const inv = new THREE.Matrix4();
  const toLocal = (w: THREE.Vector3): THREE.Vector3 => w.clone().applyMatrix4(inv);
  let hang = 0;
  let panic = 0;
  const M4 = new THREE.Matrix4();

  return {
    ready,
    root,
    plate,
    update(dt, p) {
      t += dt;
      root.updateMatrixWorld(true);
      inv.copy(root.matrixWorld).invert();
      const disg = p.mood === 'disgust' ? 1 : 0;
      disgust += (disg - disgust) * Math.min(1, dt * 10);
      sus += ((p.mood === 'sus' ? 1 : 0) - sus) * Math.min(1, dt * 6);
      const scared = p.mood === 'scared';
      const cry = p.mood === 'cry';
      panic += ((scared || cry ? 1 : 0) - panic) * Math.min(1, dt * 14);
      leanS += (p.lean - leanS) * Math.min(1, dt * 4);
      // Torso: respira y se inclina sobre la mesa; con asco se echa para atrás.
      torso.scale.set(1 + Math.sin(t * 2.2) * 0.012, 1, 1 + Math.sin(t * 2.2) * 0.016);
      // Con la mano lejos, el cuerpo la acompaña: se inclina sobre la mesa y gira hacia donde va el brazo (y al revolear, el
      // torso se va atrás con el envión y adelante con el tiro).
      const hl = handPos[0];
      const far = THREE.MathUtils.clamp((Math.hypot(hl.x, hl.z) - 0.3) / 0.6, 0, 1);
      const wantTwist = reaching ? THREE.MathUtils.clamp(Math.atan2(hl.x + 0.1, Math.max(0.05, hl.z) + (hl.z < 0 ? -0.3 : 0)) * 0.45, -0.65, 0.65) : 0;
      twist += (wantTwist - twist) * Math.min(1, dt * 6);
      bend += ((reaching ? Math.max(leanS, far * 0.8) : leanS) - bend) * Math.min(1, dt * 5);
      torso.rotation.set(bend * 0.6 - disgust * 0.12 - (scared ? 0.14 * panic : 0) + (p.run ? 0.16 : 0), yaw * 0.25 + twist, -twist * 0.12 + (p.run ? Math.sin(t * 13) * 0.1 : 0) + (scared ? Math.sin(t * 47) * 0.012 : 0), 'YXZ');
      torso.position.y = 0.5 + (p.run ? Math.abs(Math.sin(t * 13)) * 0.045 : cry ? Math.abs(Math.sin(t * 8)) * 0.008 : 0);
      torso.updateMatrix();
      neck.position.set(0, 0.54, 0.015).applyMatrix4(torso.matrix);
      // Cabeza: gira (tope 75°) y cabecea hacia lo que mira; los ojos completan el resto.
      const L = toLocal(p.look);
      const hp = V(0, 1.18, 0.03);
      const dx = L.x - hp.x;
      const dz = L.z - hp.z;
      const wantYaw = Math.atan2(dx, dz);
      // Para morder levanta la cara del plato.
      const lift = p.eat >= 0 && !p.reach ? THREE.MathUtils.smoothstep(p.eat, 0.36, 0.52) * (1 - THREE.MathUtils.smoothstep(p.eat, 0.9, 1)) : 0;
      const wantPitch = -Math.atan2(hp.y - L.y, Math.hypot(dx, dz)) * (1 - 0.8 * lift);
      const hy = THREE.MathUtils.clamp(wantYaw, -1.3, 1.3);
      yaw += (hy - yaw) * Math.min(1, dt * 7);
      pitch += (THREE.MathUtils.clamp(wantPitch, -0.85, 0.5) * 0.85 - pitch) * Math.min(1, dt * 7);
      head.rotation.set(-pitch - disgust * 0.15 - (cry ? 0.3 * panic : 0), yaw, sus * 0.18 - disgust * 0.05, 'YXZ');
      head.position.set(0, 0.108, 0.01).addScaledVector(V(Math.sin(yaw), 0, Math.cos(yaw)), Math.max(0, -pitch) * 0.09); // la papada pasa por delante del pecho
      // Ojos: las pupilas apuntan hacia lo que mira (más allá de lo que gira la cabeza).
      const ey = THREE.MathUtils.clamp(wantYaw - yaw, -0.5, 0.5);
      const ep = THREE.MathUtils.clamp(-wantPitch * 0.15 + (pitch - wantPitch) * 0.6, -0.5, 0.5);
      blink -= dt;
      if (blink < -3.2) blink = 0.12;
      const closed = blink > 0 ? 1 : 0;
      for (const e of eyes) {
        const off = V(ey * 0.016, -ep * 0.02 - 0.002, 0.026 - Math.abs(ey) * 0.008);
        e.pupil.position.copy(e.home).add(off);
        e.glint.position.copy(e.home).add(off).add(V(0.006, 0.008, 0.006));
        // Párpado de arriba: comiendo, medio cerrado; sospechando, entrecerrado; con asco, apretado.
        const top = cry ? 0.05 + 0.95 * panic : scared ? 0 : Math.max(closed, p.mood === 'eat' ? 0.4 : 0.05, sus * 0.55, disgust * 0.55);
        // El susto le agranda los ojos y le achica las pupilas.
        const big = scared ? 1 + 0.22 * panic : 1;
        e.ball.scale.set(0.033 * big, 0.035 * big, 0.03);
        e.pupil.scale.set(0.016 / big ** 2, 0.018 / big ** 2, 0.007);
        // Media esfera: girada hacia atrás queda adentro de la cabeza (abierto); hacia adelante tapa el ojo.
        e.lid.rotation.x = (scared ? -1.9 : -1.5) + top * 3;
        e.low.rotation.x = (scared ? 1.9 : 1.5) - disgust * 0.75 - (cry ? 0.5 * panic : 0);
        e.pupil.visible = top < 0.92;
        e.glint.visible = top < 0.45;
        // Cejas: asco = juntas y abajo; sospecha = una arriba.
        const browY = 0.042 - disgust * 0.01 + (sus > 0.3 && e.side > 0 ? 0.008 * sus : 0) + panic * (scared ? 0.016 : 0.004);
        e.brow.position.copy(e.home).add(V(-e.side * disgust * 0.008, browY, 0.02));
        e.brow.rotation.z = Math.PI / 2 + e.side * (disgust * 0.5 - (sus > 0.3 && e.side > 0 ? 0.2 : 0) - panic * 0.5);
      }
      // Boca: mastica comiendo; con asco, abierta en mueca y la lengua afuera ("¡puaj!").
      const eats = p.eat >= 0 && !p.reach && panic < 0.3;
      // Dos mordiscos (0,58 y 0,8): abre grande justo antes y cierra de golpe; entre medio y después, mastica.
      const gape = eats ? Math.max(THREE.MathUtils.smoothstep(p.eat, 0.47, 0.565) * (p.eat < 0.58 ? 1 : 0), THREE.MathUtils.smoothstep(p.eat, 0.73, 0.785) * (p.eat < 0.8 ? 1 : 0)) : 0;
      const chewing = eats && ((p.eat > 0.58 && p.eat < 0.73) || p.eat > 0.8) ? Math.abs(Math.sin(t * 11)) : 0;
      if (eats && ((wasE < 0.58 && p.eat >= 0.58) || (wasE < 0.8 && p.eat >= 0.8)) && p.eat - wasE < 0.3) bitAt = t;
      wasE = p.eat;
      const wail = panic * (0.85 + 0.15 * Math.sin(t * 17));
      lips.scale.set(0.032 + disgust * 0.012 + wail * (cry ? 0.012 : -0.002) - chewing * 0.007, 0.008 + chewing * 0.007 + gape * 0.026 + disgust * 0.02 + wail * 0.03, 0.012);
      lips.position.set(chewing * 0.005 * Math.sin(t * 5.5), -wail * 0.012 - gape * 0.01, 0);
      teeth.visible = disgust > 0.3 || panic > 0.4;
      tongue.visible = disgust > 0.4 || (cry && panic > 0.4);
      tongue.position.y = -0.012 - disgust * 0.01;
      tongue.position.z = 0.01 + disgust * 0.012;
      mouth.rotation.z = Math.sin(t * 1.5) * 0.02;
      tears.visible = cry;
      if (cry) {
        for (let i = 0; i < TEARS; i++) {
          const u = (t * 1.3 + i / TEARS) % 1;
          const sd = i % 2 ? 1 : -1;
          const k = 0.0065 * (1 - u * 0.4) * (0.7 + 0.6 * ((i * 0.618) % 1));
          tears.setMatrixAt(i, M4.makeScale(k, k * 1.5, k).setPosition(sd * (0.066 + 0.13 * u + 0.02 * Math.sin(i * 3)), 0.05 + 0.24 * u - 0.62 * u * u, 0.14 + 0.09 * u));
        }
        tears.instanceMatrix.needsUpdate = true;
      }
      // Mano derecha (la de comer): al plato, agarra, a la boca, mastica. O adonde se le pida.
      const plateW = plate.getWorldPosition(tmp.set(0, 0, 0)).add(V(0, 0.03, 0));
      const plateL = toLocal(plateW);
      plateL.add(V(-0.02, 0.012, -0.02));
      head.updateMatrix();
      neck.updateMatrix();
      mouthAt.copy(mouth.position).applyMatrix4(head.matrix).applyMatrix4(neck.matrix);
      let feed: number | null = null;
      let target: THREE.Vector3;
      let shape: HandShape = p.curl > 0.5 ? 'pinch' : 'relax';
      reaching = !!p.reach;
      const cheek = (sd: number): THREE.Vector3 => {
        head.updateMatrix();
        neck.updateMatrix();
        return V(sd * 0.165, -0.13, 0.115).applyMatrix4(head.matrix).applyMatrix4(neck.matrix);
      };
      const flap = (sd: number): THREE.Vector3 => V(sd * (0.36 + 0.05 * Math.sin(t * 19 + sd)), 1.2 + 0.09 * Math.sin(t * 17 + sd * 1.3), 0.12);
      if (p.reach) target = toLocal(p.reach);
      else if (panic > 0.3) target = p.run ? flap(-1) : cheek(-1);
      else if (p.eat >= 0) {
        // Lo que se ubica es el BRÓCOLI (en el plato, y la copa justo contra la boca); la muñeca va donde haga falta (`pinOff`).
        const e = p.eat;
        const S = THREE.MathUtils.smoothstep;
        feed = S(e, 0.36, 0.56) * (1 - S(e, 0.86, 1));
        const near = 1 - 0.75 * S(e, 0.6, 0.66) * (1 - S(e, 0.72, 0.785)); // entre los dos mordiscos la aleja un poco
        const atMouth = mouthAt.clone().add(V(0.002 - 0.035 * (1 - near), -0.05 - 0.05 * (1 - near) - 0.14 * S(e, 0.82, 0.95), 0.04 + 0.06 * (1 - near)));
        target = plateL.clone().lerp(atMouth, feed).add(V(0, 0.05 * Math.sin(feed * Math.PI), 0.03 * Math.sin(feed * Math.PI))).sub(pinOff);
        shape = e > 0.28 && e < 0.84 ? 'pinch' : 'relax';
        bite.visible = e > 0.3 && e < 0.8;
        bite.geometry = e < 0.58 ? bro : gone;
      } else target = V(-0.27, 0.62, 0.2);
      if (!(p.eat >= 0) || panic > 0.3) bite.visible = false;
      if (panic > 0.3 && !p.reach) shape = 'flat';
      handPos[0].lerp(target, Math.min(1, dt * (p.reach ? p.reachRate ?? 9 : panic > 0.3 ? 12 : p.eat >= 0 ? 13 : 7)));
      hang += ((p.hang ?? 0) - hang) * Math.min(1, dt * 9);
      const [R, L2] = arms;
      if (hang > 0.02) {
        // Agarra desde arriba: la muñeca se quiebra, los dedos cuelgan y la palma mira para su lado.
        const out = handPos[0].clone().sub(R.shoulder).setY(0).normalize();
        R.rig.solve(handPos[0], torso.matrix, { fingers: out.clone().multiplyScalar(1 - hang * 0.75).add(V(0, -hang, 0)), palm: out.clone().multiplyScalar(-1).add(V(0.35, 0, 0)) });
      } else if (panic > 0.3) R.rig.solve(handPos[0], torso.matrix, p.run ? { palm: V(0, 0, 1) } : { fingers: V(0.12, 1, -0.05), palm: V(1, 0, -0.35), elbow: V(-1, -0.6, 0.2) });
      else if (feed !== null) {
        // Lo toma del tallo, de costado (como quien da la mano), y lo gira hacia la boca: la palma queda mirándolo a él.
        R.rig.solve(handPos[0], torso.matrix, { fingers: V(0.25, -0.45, 0.85).lerp(V(0.85, 0.35, -0.2), feed), palm: V(1, -0.1, -0.2).lerp(V(0.2, 0.1, -1), feed), elbow: V(-0.9, -0.9, 0.1) });
      } else R.rig.solve(handPos[0], torso.matrix);
      R.rig.hand.shape(shape, dt, 11);
      const pin = toLocal(R.rig.hand.pinch(tmp));
      pinOff.lerp(pin.clone().sub(R.rig.hand.root.position), Math.min(1, dt * 20));
      if (bite.visible) {
        // Del tallo, entre las yemas, con la copa para arriba y apenas volcada hacia la boca.
        bite.rotation.set(-0.35 * (feed ?? 0), 0.4, 0.1 * (feed ?? 0));
        bite.position.copy(pin).add(V(0, -0.012 * FOOD, 0).applyEuler(bite.rotation));
      }
      // Miguitas verdes con cada mordisco.
      const ca = t - bitAt;
      crumbs.visible = ca < 0.7;
      if (crumbs.visible) for (let i = 0; i < CRUMBS; i++) {
        const an = i * 2.4;
        const k = 0.0034 * (0.5 + ((i * 0.618) % 1)) * (1 - ca / 0.75);
        crumbs.setMatrixAt(i, M4.makeScale(k, k, k).setPosition(mouthAt.x + Math.cos(an) * (0.02 + 0.09 * ca), mouthAt.y - 0.01 + (0.25 + 0.2 * Math.sin(an)) * ca - 2.4 * ca * ca, mouthAt.z + 0.03 + 0.12 * ca * (0.6 + 0.4 * Math.sin(an * 3))));
      }
      crumbs.instanceMatrix.needsUpdate = true;
      // Mano izquierda: apoyada en el borde de la mesa.
      const left = panic > 0.3 ? (p.run ? flap(1) : cheek(1)) : V(0.22, 0.775, 0.36 + leanS * 0.05);
      handPos[1].lerp(left, Math.min(1, dt * (panic > 0.3 ? 12 : 6)));
      L2.rig.solve(handPos[1], torso.matrix, panic > 0.3 ? (p.run ? { palm: V(0, 0, 1) } : { fingers: V(-0.12, 1, -0.05), palm: V(-1, 0, -0.35), elbow: V(1, -0.6, 0.2) }) : { palm: V(-0.25, -1, 0.1), fingers: V(-0.35, 0.05, 1) });
      L2.rig.hand.shape(panic > 0.3 ? 'flat' : 'relax', dt, 11);
    },
    palm(out) {
      return arms[0].rig.hand.pinch(out);
    },
    wrist(out) {
      return arms[0].rig.hand.root.getWorldPosition(out);
    },
    head(out) {
      return head.getWorldPosition(out);
    },
    dispose() {
      alive = false;
      root.removeFromParent();
      plate.removeFromParent();
      tears.dispose();
      crumbs.dispose();
      arms.forEach((a) => a.rig.dispose());
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((x) => x.dispose());
    },
  };
}
