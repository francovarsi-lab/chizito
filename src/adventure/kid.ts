import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prepareGlb } from '../assets/AssetRegistry';

/**
 * EL NENE: el hijo gordito de los padres jipis, parado al lado de la mesa (pies en el piso, la panza contra el borde). La CABEZA
 * (pelo, vincha de crochet con margarita, trencitas) y el CUERPO (remera batik, chaleco de crochet, corderoy) son modelos 3D del
 * personaje aprobado (`docs/arte/nene-concepto.jpg`): `nene-cabeza.glb` y `nene-cuerpo.glb`, sin cara ni brazos. Lo que ACTÚA es
 * código: ojos con párpados y cejas, boca que mastica, cintura que se dobla (dos huesos), brazos de goma y manos que se cierran.
 * Marco local: origen en el piso entre los pies, mirando a +Z, y arriba +Y (1,45 m de alto).
 */
export type KidMood = 'eat' | 'look' | 'sus' | 'disgust';

export interface KidPose {
  /** Punto (mundo) que mira. */
  look: THREE.Vector3;
  mood: KidMood;
  /** Mano derecha: punto (mundo) adonde va, o null = comiendo (la maneja `eat`). Si no llega, el brazo SE ESTIRA (de goma). */
  reach: THREE.Vector3 | null;
  /** Qué tan rápido va la mano hacia `reach` (1/s; por defecto 9). Alto = la mano va exacta (el que la mueve ya la suaviza). */
  reachRate?: number;
  /** Puño de la derecha (0 abierta … 1 cerrada). */
  curl: number;
  /** Ciclo de comer (0…1): mano al plato, agarra, a la boca, mastica. −1 = no come. */
  eat: number;
  /** Cuánto se inclina sobre la mesa (0…1). */
  lean: number;
}

export interface KidView {
  /** Ya se le ve el cuerpo y la cabeza. */
  ready: Promise<void>;
  root: THREE.Group;
  /** El plato de brocoloquitos (va en la mesa, en coordenadas de mundo). */
  plate: THREE.Group;
  update(dt: number, p: KidPose): void;
  /** Palma derecha (mundo): de ahí sale lo que tira. */
  palm(out: THREE.Vector3): THREE.Vector3;
  /** Muñeca (mundo): el punto que sigue `reach`. */
  wrist(out: THREE.Vector3): THREE.Vector3;
  /** Centro de la cabeza (mundo). */
  head(out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UPV = V(0, 1, 0);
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

/** Un BROCOLOQUITO: el rival de la pelea, versión bocado (copa de ramitos, tallo, cara de malo). Una malla con color por vértice. */
export function brocoloquito(): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const add = (g: THREE.BufferGeometry, hex: string, m: THREE.Matrix4, dark = 0): void => {
    const o = (g.index ? g.toNonIndexed() : g).applyMatrix4(m);
    o.deleteAttribute('uv');
    const p = o.attributes.position;
    const a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      // Ramitos: más claros arriba, granulados.
      c.set(hex).multiplyScalar(1 + dark * ((p.getY(i) - 0.03) * 22 + (((Math.sin(i * 91.7) * 4375.5) % 1) * 0.25)));
      a.set([c.r, c.g, c.b], i * 3);
    }
    o.setAttribute('color', new THREE.BufferAttribute(a, 3));
    all.push(o);
  };
  const at = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx, rz = 0): THREE.Matrix4 => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), V(sx, sy, sz));
  add(new THREE.CylinderGeometry(0.0085, 0.0062, 0.026, 14), '#b9d27a', at(0, 0.013, 0, 1));
  for (let i = 0; i < 15; i++) {
    const u = i / 15;
    const r = 0.0135 * Math.sqrt(1 - (1 - u) ** 2 * 0.15) * (i < 9 ? 1 : i < 14 ? 0.55 : 0);
    const th = i * 2.4;
    add(new THREE.IcosahedronGeometry(1, 2), '#4f9a35', at(Math.cos(th) * r, 0.029 + (i < 9 ? 0 : i < 14 ? 0.0065 : 0.009), Math.sin(th) * r, 0.0078 + 0.0012 * Math.sin(i * 5)), 1);
  }
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(1, 12, 9), '#fbfbf4', at(s * 0.0036, 0.0185, 0.0076, 0.0031, 0.0033, 0.0018));
    add(new THREE.SphereGeometry(1, 8, 6), '#20130c', at(s * 0.0031, 0.0182, 0.0091, 0.0013, 0.0015, 0.0007));
    add(new THREE.BoxGeometry(1, 1, 1), '#c8321f', at(s * 0.0037, 0.0222, 0.0092, 0.0062, 0.0014, 0.0014, s * 0.45));
  }
  add(new THREE.SphereGeometry(1, 12, 8), '#4a1512', at(0, 0.0115, 0.0072, 0.0042, 0.0016, 0.0012));
  const g = mergeGeometries(all)!;
  g.computeVertexNormals();
  return g;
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
  const skin = M(new THREE.MeshPhysicalMaterial({ color: '#e6c6b2', roughness: 0.7, sheen: 0.3, sheenColor: new THREE.Color('#ffd8c6') }));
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
  // ── Brazos: UNA piel continua por brazo (hombro redondo, bíceps regordete, codo, antebrazo que se afina en la muñeca) que se
  //    dobla con dos huesos (`SkinnedMesh`: en el codo la piel se reparte entre los dos, no hay "píldoras" sueltas). La manga corta
  //    teñida es otra piel sobre los mismos huesos. Mano de verdad: palma redondeada, cuatro dedos de tres falanges con uñas y un
  //    pulgar opuesto sobre su colchoncito; los dedos se cierran de a falange. ──
  const L1 = 0.215;
  const L2 = 0.2;
  interface Arm { side: number; upB: THREE.Bone; foreB: THREE.Bone; hand: THREE.Group; joints: THREE.Group[][]; shoulder: THREE.Vector3 }
  // Radio de la piel según la distancia al hombro (s), en el brazo de un nene gordito.
  const ARM_R: [number, number][] = [[0, 0.07], [0.03, 0.073], [0.09, 0.067], [0.15, 0.06], [0.195, 0.051], [L1, 0.046], [0.245, 0.044], [0.29, 0.045], [0.35, 0.038], [0.395, 0.032], [L1 + L2, 0.03]];
  const armR = (s: number): number => {
    if (s <= 0) return ARM_R[0][1];
    for (let i = 1; i < ARM_R.length; i++) {
      const [s1, r1] = ARM_R[i];
      const [s0, r0] = ARM_R[i - 1];
      if (s <= s1) return r0 + (r1 - r0) * THREE.MathUtils.smoothstep(s, s0, s1);
    }
    return ARM_R[ARM_R.length - 1][1];
  };
  /** Tubo pesado a dos huesos (0 = brazo, 1 = antebrazo), armado en la pose de unión: brazo recto hacia +Y desde el hombro. */
  const skinTube = (S0: THREE.Vector3, s0: number, s1: number, rad: (s: number) => number, rings: number, capTop: boolean, capBot: boolean): THREE.BufferGeometry => {
    const seg = 24;
    const pos: number[] = [];
    const idx: number[] = [];
    const si: number[] = [];
    const sw: number[] = [];
    const uv: number[] = [];
    const ringS: number[] = [];
    // Tapa de arriba: domo (el hombro redondo).
    const cap = 0.05;
    if (capTop) for (let i = 0; i < 6; i++) ringS.push(s0 - cap * Math.cos((i / 6) * Math.PI / 2));
    for (let i = 0; i <= rings; i++) ringS.push(s0 + (s1 - s0) * (i / rings));
    if (capBot) for (let i = 1; i <= 4; i++) ringS.push(s1 + 0.012 * Math.sin((i / 4) * Math.PI / 2));
    const fore = (s: number): number => THREE.MathUtils.smoothstep(s, L1 - 0.035, L1 + 0.035);
    for (const s of ringS) {
      let r = rad(Math.min(Math.max(s, s0), s1));
      if (s < s0) r *= Math.sqrt(Math.max(0, 1 - ((s0 - s) / cap) ** 2));
      if (s > s1) r *= Math.cos(((s - s1) / 0.012) * Math.PI / 2) * 0.9 + 0.1;
      // Antebrazo apenas más chato (de canto) que el brazo.
      const flat = 1 - 0.1 * fore(s);
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        pos.push(S0.x + Math.cos(a) * r, S0.y + s, S0.z + Math.sin(a) * r * flat);
        uv.push(j / seg, 0.3 + s * 0.8);
        const w = fore(s);
        si.push(0, 1, 0, 0);
        sw.push(1 - w, w, 0, 0);
      }
    }
    const n = ringS.length;
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j;
        const b = i * seg + ((j + 1) % seg);
        const c = a + seg;
        const d = b + seg;
        idx.push(a, c, b, b, c, d);
      }
    const g = G(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // Palma: caja de bordes redondeados (más ancha arriba, en los nudillos), la palma apenas ahuecada.
  const palmG = G(new THREE.BoxGeometry(1, 1, 1, 8, 8, 4));
  {
    const pa = palmG.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    const inner = new THREE.Vector3(0.3, 0.3, 0.12);
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i);
      const c = v.clone().clamp(inner.clone().negate(), inner);
      const d = v.clone().sub(c);
      v.copy(c).add(d.setLength(d.length() > 0 ? 0.2 * Math.min(1, d.length() / 0.2) + 0.0 : 0));
      const y = v.y + 0.5;
      v.x *= 0.058 * (0.86 + 0.18 * y);
      v.y = y * 0.066;
      v.z = v.z * 0.03 - (v.z > 0 ? 0.004 * Math.sin(Math.PI * y) : 0);
      pa.setXYZ(i, v.x, v.y, v.z);
    }
    palmG.computeVertexNormals();
  }
  const nailM = M(new THREE.MeshPhysicalMaterial({ color: '#f6c9bd', roughness: 0.3, clearcoat: 0.6 }));
  const nailG = G(new THREE.SphereGeometry(1, 10, 6));
  const shirtDS = M((shirt as THREE.MeshStandardMaterial).clone());
  shirtDS.side = THREE.DoubleSide;
  const arms: Arm[] = [-1, 1].map((side) => {
    const S0 = V(side * 0.2, 0.845, 0);
    const upB = new THREE.Bone();
    upB.position.copy(S0);
    const foreB = new THREE.Bone();
    foreB.position.copy(S0).add(V(0, L1, 0));
    root.add(upB, foreB);
    root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton([upB, foreB]);
    const skinMesh = new THREE.SkinnedMesh(skinTube(S0, 0, L1 + L2, armR, 40, true, true), skin);
    const sleeve = new THREE.SkinnedMesh(skinTube(S0, -0.02, 0.1, (s) => armR(s) + 0.012 + 0.012 * THREE.MathUtils.smoothstep(s, 0.03, 0.1), 8, true, false), shirtDS);
    for (const m of [skinMesh, sleeve]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      root.add(m);
      m.bind(skel);
    }
    const hand = new THREE.Group();
    root.add(hand);
    mesh(palmG, skin, hand, V(0, 0, 0));
    // Colchoncito del pulgar (la palma, del lado del pulgar).
    mesh(sphere, skin, hand, V(-side * 0.019, 0.02, 0.006), V(0.017, 0.024, 0.012));
    const joints: THREE.Group[][] = [];
    const FING: [number, number[]][] = [[0.0085, [0.022, 0.014, 0.012]], [0.0088, [0.024, 0.015, 0.013]], [0.0083, [0.022, 0.014, 0.012]], [0.0075, [0.017, 0.011, 0.01]]];
    const finger = (parent: THREE.Object3D, base: THREE.Vector3, r: number, lens: number[]): THREE.Group[] => {
      const out: THREE.Group[] = [];
      let par = parent;
      let at = base;
      lens.forEach((len, k) => {
        const jg = new THREE.Group();
        jg.position.copy(at);
        par.add(jg);
        const rr = r * (1 - k * 0.08);
        const ph = mesh(sphere, skin, jg, V(0, len / 2, 0), V(rr, len / 2 + rr * 0.9, rr * 0.92));
        ph.castShadow = true;
        if (k === lens.length - 1) mesh(nailG, nailM, jg, V(0, len * 0.6, -rr * 0.72), V(rr * 0.75, len * 0.42, rr * 0.25));
        out.push(jg);
        par = jg;
        at = V(0, len, 0);
      });
      return out;
    };
    // Dedos: índice del lado del pulgar.
    FING.forEach(([r, lens], i) => joints.push(finger(hand, V((-side * (1.5 - i)) * 0.0152, 0.062 - Math.abs(i - 1.3) * 0.002, 0.001), r, lens)));
    const th = new THREE.Group();
    th.position.set(-side * 0.027, 0.016, 0.012);
    th.rotation.set(0.5, 0, side * 0.85);
    hand.add(th);
    joints.push(finger(th, V(0, 0, 0), 0.0098, [0.02, 0.017]));
    return { side, upB, foreB, hand, joints, shoulder: S0.clone().sub(V(0, 0.5, 0)) };
  });
  // Hombros de la remera (la manga se une al torso sin hueco aunque el brazo suba).
  for (const a of arms) mesh(sphere, shirt, torso, a.shoulder.clone().add(V(-a.side * 0.012, -0.006, 0)), V(0.086, 0.084, 0.096));

  // ── El plato de brocoloquitos (en la mesa: lo agrega quien lo usa). ──
  const plate = new THREE.Group();
  plate.name = 'plato-nene';
  const ceramic = M(new THREE.MeshPhysicalMaterial({ color: '#f7f1e6', roughness: 0.2, clearcoat: 0.7 }));
  mesh(G(new THREE.CylinderGeometry(0.1, 0.085, 0.012, 40)), ceramic, plate, V(0, 0.006, 0));
  const veg = M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  const bro = G(brocoloquito());
  [[0, 0], [-0.045, 0.02], [0.04, 0.032], [-0.02, -0.045], [0.043, -0.03], [-0.012, 0.055]].forEach(([x, z], i) => {
    mesh(bro, veg, plate, V(x, 0.012, z), 1 + 0.15 * Math.sin(i * 7)).rotation.y = 0.8 * Math.sin(i * 2.3);
  });
  // El que se lleva a la boca, agarrado del tallo.
  const bite = mesh(bro, veg, arms[0].hand, V(0.012, 0.062, 0.026), 1.45);
  bite.rotation.set(0.5, 0, -0.35);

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
  const q = new THREE.Quaternion();
  const toLocal = (w: THREE.Vector3): THREE.Vector3 => w.clone().applyMatrix4(inv);
  /**
   * Dos huesos: codo hacia afuera y abajo (la articulación se dobla hacia adentro). Si el punto queda más lejos que el brazo, el
   * brazo SE ESTIRA como de goma (más largo y más finito, con el codo apenas doblado hacia arriba: hace un arco sobre la mesa).
   */
  const solve = (a: Arm, target: THREE.Vector3): void => {
    // El hombro va con el torso (se inclina y gira con él).
    const S = a.shoulder.clone().applyMatrix4(torso.matrix);
    const d = target.clone().sub(S);
    const k = Math.max(1, d.length() / ((L1 + L2) * 0.96));
    const l1 = L1 * k;
    const l2 = L2 * k;
    const dist = THREE.MathUtils.clamp(d.length(), 0.08, l1 + l2 - 0.002);
    d.setLength(dist);
    const T = S.clone().add(d);
    const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const A = Math.acos(THREE.MathUtils.clamp(cosA, -1, 1));
    const dir = d.clone().normalize();
    const pole = V(a.side * 0.8, -1, -0.4).normalize().lerp(UPV, THREE.MathUtils.clamp((k - 1) * 3, 0, 1)).normalize();
    const side = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const E = S.clone().add(dir.clone().multiplyScalar(Math.cos(A) * l1)).add(side.multiplyScalar(Math.sin(A) * l1));
    const th = Math.max(0.8, Math.pow(k, -0.25));
    const ud = E.clone().sub(S).normalize();
    const fd = T.clone().sub(E).normalize();
    a.upB.position.copy(S);
    a.upB.quaternion.setFromUnitVectors(UPV, ud);
    a.upB.scale.set(th, k, th);
    a.foreB.position.copy(E);
    // El antebrazo no gira sobre su eje distinto que el brazo (si no, la piel del codo se retuerce): mismo giro, más el doblez.
    a.foreB.quaternion.setFromUnitVectors(ud, fd).multiply(a.upB.quaternion);
    a.foreB.scale.set(th, k, th);
    a.hand.position.copy(T);
    // La mano sigue al antebrazo, con la palma hacia abajo (girada hacia adentro).
    a.hand.quaternion.setFromUnitVectors(UPV, fd);
    q.setFromAxisAngle(fd, a.side < 0 ? Math.PI - 0.6 : 0.3); // la izquierda, apoyada en la mesa
    a.hand.quaternion.premultiply(q);
    a.hand.scale.setScalar(Math.max(0.85, th));
  };
  const curlHand = (a: Arm, c: number): void => {
    a.joints.forEach((js, i) => js.forEach((j, k) => (j.rotation.x = c * (i === 4 ? [0.5, 0.9][k] : [1.05, 1.3, 0.9][k]) + 0.12)));
  };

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
      torso.rotation.set(bend * 0.6 - disgust * 0.12, yaw * 0.25 + twist, -twist * 0.12, 'YXZ');
      torso.updateMatrix();
      neck.position.set(0, 0.54, 0.015).applyMatrix4(torso.matrix);
      // Cabeza: gira (tope 75°) y cabecea hacia lo que mira; los ojos completan el resto.
      const L = toLocal(p.look);
      const hp = V(0, 1.18, 0.03);
      const dx = L.x - hp.x;
      const dz = L.z - hp.z;
      const wantYaw = Math.atan2(dx, dz);
      const wantPitch = -Math.atan2(hp.y - L.y, Math.hypot(dx, dz));
      const hy = THREE.MathUtils.clamp(wantYaw, -1.3, 1.3);
      yaw += (hy - yaw) * Math.min(1, dt * 7);
      pitch += (THREE.MathUtils.clamp(wantPitch, -0.85, 0.5) * 0.85 - pitch) * Math.min(1, dt * 7);
      head.rotation.set(-pitch - disgust * 0.15, yaw, sus * 0.18 - disgust * 0.05, 'YXZ');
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
        const top = Math.max(closed, p.mood === 'eat' ? 0.4 : 0.05, sus * 0.55, disgust * 0.55);
        // Media esfera: girada hacia atrás queda adentro de la cabeza (abierto); hacia adelante tapa el ojo.
        e.lid.rotation.x = -1.5 + top * 3;
        e.low.rotation.x = 1.5 - disgust * 0.75;
        e.pupil.visible = top < 0.92;
        e.glint.visible = top < 0.45;
        // Cejas: asco = juntas y abajo; sospecha = una arriba.
        const browY = 0.042 - disgust * 0.01 + (sus > 0.3 && e.side > 0 ? 0.008 * sus : 0);
        e.brow.position.copy(e.home).add(V(-e.side * disgust * 0.008, browY, 0.02));
        e.brow.rotation.z = Math.PI / 2 + e.side * (disgust * 0.5 - (sus > 0.3 && e.side > 0 ? 0.2 : 0));
      }
      // Boca: mastica comiendo; con asco, abierta en mueca y la lengua afuera ("¡puaj!").
      const chewing = p.eat > 0.72 ? Math.abs(Math.sin(t * 11)) : 0;
      lips.scale.set(0.032 + disgust * 0.012, 0.008 + chewing * 0.012 + disgust * 0.02, 0.012);
      teeth.visible = disgust > 0.3;
      tongue.visible = disgust > 0.4;
      tongue.position.y = -0.012 - disgust * 0.01;
      tongue.position.z = 0.01 + disgust * 0.012;
      mouth.rotation.z = Math.sin(t * 1.5) * 0.02;
      // Mano derecha (la de comer): al plato, agarra, a la boca, mastica. O adonde se le pida.
      const plateW = plate.getWorldPosition(tmp.set(0, 0, 0)).add(V(0, 0.03, 0));
      const plateL = toLocal(plateW);
      const mouthL = V(-0.075, 0.955 - leanS * 0.02, 0.27 + leanS * 0.07);
      let target: THREE.Vector3;
      let curl = p.curl;
      reaching = !!p.reach;
      if (p.reach) target = toLocal(p.reach);
      else if (p.eat >= 0) {
        const e = p.eat;
        if (e < 0.35) target = mouthL.clone().lerp(plateL, THREE.MathUtils.smoothstep(e, 0, 0.35));
        else if (e < 0.5) target = plateL.clone().add(V(0, -0.01 * Math.sin(((e - 0.35) / 0.15) * Math.PI), 0));
        else if (e < 0.72) target = plateL.clone().lerp(mouthL, THREE.MathUtils.smoothstep(e, 0.5, 0.72));
        else target = V(-0.2, 0.84, 0.3); // mastica con la mano abajo (se le ve la cara)
        curl = e > 0.42 && e < 0.72 ? 0.7 : 0.15;
        bite.visible = e > 0.42 && e < 0.72;
      } else target = V(-0.27, 0.62, 0.2);
      if (!(p.eat >= 0)) bite.visible = false;
      handPos[0].lerp(target, Math.min(1, dt * (p.reach ? p.reachRate ?? 9 : 7)));
      solve(arms[0], handPos[0]);
      curlHand(arms[0], curl);
      // Mano izquierda: apoyada en el borde de la mesa.
      const left = V(0.22, 0.775, 0.36 + leanS * 0.05);
      handPos[1].lerp(left, Math.min(1, dt * 6));
      solve(arms[1], handPos[1]);
      curlHand(arms[1], 0.2);
    },
    palm(out) {
      return arms[0].hand.localToWorld(out.set(0, 0.05, 0.012));
    },
    wrist(out) {
      return arms[0].hand.getWorldPosition(out);
    },
    head(out) {
      return head.getWorldPosition(out);
    },
    dispose() {
      alive = false;
      root.removeFromParent();
      plate.removeFromParent();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((x) => x.dispose());
    },
  };
}
