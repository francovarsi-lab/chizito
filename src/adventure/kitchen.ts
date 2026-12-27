/**
 * LA COCINA de los padres jipis: un decorado aparte, lejos de la fiesta (`KITCHEN`), que sólo existe mientras se lo filma. Marco local:
 * y = 0 es la mesada; la cámara va del lado +Z y los grandes trabajan enfrente, mirándola. Nunca se les ve la cara: ver `neckline`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { broccoliGeometry, broccoliMaterial } from '../assets/procedural/broccoli';
import { GROUND, makeBoard, preloadFightSet } from '../creature/fight/stage';
import { mulberry32 } from '../util/noise';
import { createAdult } from './adult';
import { makeTupper } from './ambush';

export const KITCHEN = new THREE.Vector3(0, 0, 24);
const FLOOR = -0.92;
/** Altura de los cuellos menos un dedo: el borde de arriba del cuadro va ahí. */
const NECK = 0.45;

/** Lo que pasa en la cocina en este momento (0…1 salvo aclaración). */
export interface KitchenAct {
  /** La madre corta zanahoria; si no, el cuchillo queda en el aire. */
  chop: boolean;
  /** Clava el cuchillo en la tabla (0 en alto … 1 clavado). */
  stab: number;
  /** Entró el tío: 0 en la puerta … 1 al lado de la mesada. */
  uncle: number;
  /** El tío estruja la bolsa con las dos manos. */
  sad: number;
  /** Palma en alto (¡no!) de la madre y del padre. */
  momNo: number;
  dadNo: number;
  /** El tío les sacude la bolsa en la cara; el padre señala; la bolsa cae al tacho (0 arriba … 1 tapa cerrada). */
  shove: number;
  point: number;
  trash: number;
  /** El padre vuelca los granos; tueste (verde → marrón); fuego prendido. */
  pour: number;
  roast: number;
  fire: number;
}

export interface Kitchen {
  root: THREE.Group;
  ready: Promise<void>;
  update(t: number, dt: number, a: KitchenAct): void;
  /** Dónde está el corte, la sartén y la bolsa (mundo). */
  chopAt: THREE.Vector3;
  panAt: THREE.Vector3;
  bagAt(): THREE.Vector3;
  binAt: THREE.Vector3;
  /** Cortes de cuchillo hechos (para el sonido). */
  cuts(): number;
  dispose(): void;
}

/** SIN CABEZAS: la cámara a la altura de los cuellos, mirando hacia abajo lo justo para que el borde de arriba del cuadro quede horizontal. */
export function neckline(cam: THREE.PerspectiveCamera, eye: [number, number], look: [number, number], lens: number, top = NECK): { eye: THREE.Vector3; look: THREE.Vector3 } {
  const k = ((cam.filmGauge / Math.max(cam.aspect, 1)) / (2 * lens)) * 0.82; // 0,82: lo que dejan ver las franjas de cine
  const d = Math.hypot(look[0] - eye[0], look[1] - eye[1]);
  return { eye: new THREE.Vector3(eye[0], top, eye[1]).add(KITCHEN), look: new THREE.Vector3(look[0], top - k * d, look[1]).add(KITCHEN) };
}

/** Zanahoria: grosor de la rodaja, cuántas se cortan, radio de la punta y cuánto crece por rodaja. */
const TH = 0.0098;
const PER = 8;
const R0 = 0.0125;
const Q = 1.045;
/** Dónde queda, desde la muñeca, lo que aprieta el puño (mano de grande: ver `adult.ts`). */
const grip = (fingers: THREE.Vector3, palm: THREE.Vector3): THREE.Vector3 => fingers.clone().multiplyScalar(0.0724).addScaledVector(palm, 0.02);

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

function paint(w: number, h: number, f: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const tiles = (): THREE.CanvasTexture =>
  paint(256, 256, (x) => {
    x.fillStyle = '#d8cdb8';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j * 3) % 7 === 0 ? '#e9a94a' : (i * 5 + j) % 9 === 0 ? '#7fae8d' : `hsl(42, 45%, ${90 + ((i * 7 + j * 11) % 5)}%)`;
      x.beginPath();
      x.roundRect(i * 64 + 2, j * 64 + 2, 60, 60, 5);
      x.fill();
    }
  });
const sky = (): THREE.CanvasTexture =>
  paint(256, 256, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#8fd0f2');
    g.addColorStop(0.7, '#fdf0c9');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    for (const [y, c] of [[170, '#8fbf72'], [205, '#5f9e55']] as const) {
      x.fillStyle = c;
      x.beginPath();
      x.moveTo(0, 256);
      for (let i = 0; i <= 256; i += 8) x.lineTo(i, y + Math.sin(i * 0.022 + y) * 16);
      x.lineTo(256, 256);
      x.fill();
    }
  });
const bagArt = (): THREE.CanvasTexture =>
  paint(384, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 384, 512);
    g.addColorStop(0, '#ff7a1c');
    g.addColorStop(1, '#e8352b');
    x.fillStyle = g;
    x.fillRect(0, 0, 384, 512);
    x.fillStyle = '#ffd23f';
    x.beginPath();
    for (let i = 0; i < 28; i++) x.lineTo(192 + Math.cos((i / 28) * Math.PI * 2) * (i % 2 ? 118 : 158), 322 + Math.sin((i / 28) * Math.PI * 2) * (i % 2 ? 100 : 136));
    x.fill();
    // Tres chizitos dibujados.
    for (const [cx, cy, r] of [[150, 330, -0.5], [222, 300, 0.5], [200, 372, 1.3]]) {
      x.save();
      x.translate(cx, cy);
      x.rotate(r);
      x.fillStyle = '#f0a81e';
      x.beginPath();
      x.roundRect(-20, -46, 40, 92, 20);
      x.fill();
      x.fillStyle = '#ffd967';
      x.beginPath();
      x.roundRect(-12, -38, 13, 62, 7);
      x.fill();
      x.restore();
    }
    x.textAlign = 'center';
    x.font = '400 76px "Bagel Fat One", Impact, sans-serif';
    x.lineJoin = 'round';
    x.lineWidth = 18;
    x.strokeStyle = '#8e1d16';
    x.strokeText('CHIZITOS', 192, 146);
    x.fillStyle = '#fff';
    x.fillText('CHIZITOS', 192, 146);
    x.fillStyle = '#0002';
    for (const y of [0, 486]) for (let i = 0; i < 48; i++) x.fillRect(i * 8, y, 4, 26);
  });

export function buildKitchen(scene: THREE.Scene): Kitchen {
  const root = new THREE.Group();
  root.position.copy(KITCHEN);
  scene.add(root);
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (bin.push(x), x);
  const mat = (color: string, roughness = 0.8, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => keep(new THREE.MeshStandardMaterial({ color, roughness, ...o }));
  const put = (g: THREE.BufferGeometry, m: THREE.Material, at: THREE.Vector3, parent: THREE.Object3D = root): THREE.Mesh => {
    const o = new THREE.Mesh(keep(g), m);
    o.position.copy(at);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const rnd = mulberry32(17);

  // ── El cuarto: azulejos, estante con frascos, ventana con macetas, puerta con cortina de cuentas ──
  const tile = keep(tiles());
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(12, 5);
  const wall = put(new THREE.PlaneGeometry(7.2, 3), mat('#ffffff', 0.45, { map: tile }), V(0, 0.55, -2.6));
  wall.castShadow = false;
  const paintM = mat('#e6d9bf', 0.95);
  for (const s of [-1, 1]) put(new THREE.PlaneGeometry(5, 3).rotateY((-s * Math.PI) / 2), paintM, V(s * 3.2, 0.55, -0.4)).castShadow = false;
  put(new THREE.PlaneGeometry(7, 5).rotateX(-Math.PI / 2), mat('#b98d70', 0.7), V(0, FLOOR, -0.4)).castShadow = false;
  const woodM = mat('#c9ad86', 0.6);
  const green = mat('#6f9a80', 0.7);
  // Mesada del fondo y la isla donde trabajan.
  put(new THREE.BoxGeometry(4.6, 0.05, 0.6), woodM, V(-0.9, -0.03, -2.28));
  put(new THREE.BoxGeometry(4.6, 0.86, 0.56), green, V(-0.9, -0.48, -2.28));
  put(new RoundedBoxGeometry(3.4, 0.05, 0.82, 4, 0.012), woodM, V(0.1, -0.025, 0));
  put(new THREE.BoxGeometry(3.3, 0.86, 0.72), green, V(0.1, -0.48, 0));
  // Ventana.
  const view = keep(sky());
  const glass = put(new THREE.PlaneGeometry(1.1, 0.8), keep(new THREE.MeshBasicMaterial({ map: view })), V(-1.35, 0.55, -2.585));
  glass.castShadow = false;
  const frame = mat('#fff7ea', 0.6);
  for (const [w, h, x, y] of [[1.2, 0.06, 0, 0.42], [1.2, 0.06, 0, -0.42], [0.06, 0.9, -0.58, 0], [0.06, 0.9, 0.58, 0], [0.04, 0.8, 0, 0], [1.1, 0.04, 0, 0.02]]) put(new THREE.BoxGeometry(w, h, 0.05), frame, V(-1.35 + x, 0.55 + y, -2.57));
  const pot = keep(new THREE.CylinderGeometry(0.075, 0.055, 0.12, 20));
  const clay = mat('#c8653a', 0.85);
  const leaf = keep(new THREE.IcosahedronGeometry(0.05, 1));
  const herb = mat('#5aa04a', 0.8);
  const herbs = new THREE.InstancedMesh(leaf, herb, 54);
  for (let i = 0; i < 54; i++) {
    const p = i % 3;
    const a = rnd() * 6.28;
    const r = rnd() * 0.085;
    herbs.setMatrixAt(i, new THREE.Matrix4().compose(V(-1.7 + p * 0.35 + Math.cos(a) * r, 0.13 + rnd() * 0.15, -2.32 + Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, r * 30, 0)), V(0.5 + rnd() * 0.5, 0.4 + rnd() * 0.5, 0.5 + rnd() * 0.5)));
  }
  root.add(herbs);
  bin.push(herbs);
  for (let i = 0; i < 3; i++) put(pot, clay, V(-1.7 + i * 0.35, 0.055, -2.32));
  // Frascos de semillas, en fila sobre la mesada y en el estante.
  put(new THREE.BoxGeometry(1.5, 0.035, 0.2), woodM, V(0.35, 0.36, -2.48));
  const jarG = keep(new THREE.CylinderGeometry(0.058, 0.058, 0.17, 20));
  const lidG = keep(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 20));
  const cork = mat('#b98a55', 0.9);
  const seeds = ['#d9a441', '#8a4a2a', '#e8d7a8', '#6d8f3c', '#c9502f', '#3e2a20', '#efe6cf'].map((c) => keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 })));
  for (let i = 0; i < 14; i++) {
    const at = i < 7 ? V(-0.26 + i * 0.2, 0.465, -2.48) : V(-0.45 + (i - 7) * 0.2, 0.085, -2.34);
    put(jarG, seeds[i % 7], at);
    put(lidG, cork, at.clone().add(V(0, 0.1, 0)));
  }
  // Signo de la paz pintado en un plato, colgado.
  const peace = new THREE.Group();
  peace.position.set(0.98, 0.1, -2.57);
  root.add(peace);
  const pm = mat('#e8352b', 0.6);
  put(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 40).rotateX(Math.PI / 2), frame, V(0, 0, 0), peace);
  put(new THREE.TorusGeometry(0.125, 0.014, 10, 40), pm, V(0, 0, 0.014), peace);
  for (const [r, l, y] of [[0, 0.25, 0], [0.75, 0.125, -0.044], [-0.75, 0.125, -0.044]]) put(new THREE.BoxGeometry(0.024, l, 0.012), pm, V(Math.sin(r) * 0.06, y, 0.014), peace).rotation.z = r;
  // Puerta.
  put(new THREE.PlaneGeometry(0.95, 2.2), mat('#5a3428', 1), V(1.95, 0.15, -2.59)).castShadow = false;
  for (const x of [1.45, 2.45]) put(new THREE.BoxGeometry(0.07, 2.2, 0.06), frame, V(x, 0.15, -2.57));
  const beadG = keep(new THREE.SphereGeometry(0.02, 10, 8));
  const STR = 15;
  const DOTS = 26;
  const beads = new THREE.InstancedMesh(beadG, mat('#ffffff', 0.35), STR * DOTS);
  bin.push(beads);
  root.add(beads);
  const pal = ['#e8352b', '#ffb000', '#2f9fd4', '#7b3ff2', '#3fb950', '#fff3d6'].map((c) => new THREE.Color(c));
  for (let i = 0; i < STR * DOTS; i++) beads.setColorAt(i, pal[(Math.floor(i / DOTS) * 2 + (i % DOTS)) % pal.length]);
  const bm = new THREE.Matrix4();

  // ── La isla: la tabla (LA de la pelea) con brócoli, el tupper que se va llenando, huevos y un bowl de quinoa ──
  const chopAt = V(-0.44, GROUND, -0.04);
  const ready = preloadFightSet().then(() => {
    const board = makeBoard();
    board.position.set(-0.52, GROUND / 2, -0.02);
    board.receiveShadow = board.castShadow = true;
    root.add(board);
    bin.push(board.geometry, board.material as THREE.Material);
  });
  const bm1 = keep(broccoliMaterial());
  const bg = [3, 8, 5].map((s) => keep(broccoliGeometry(s, false)));
  const brocs: THREE.Mesh[] = [];
  for (const [x, z, k, r] of [[-0.7, -0.1, 2.3, 0.4], [-0.66, 0.05, 2, 2.2], [-0.74, 0.1, 1.5, 1.1], [-0.31, 0.105, 1.5, 4], [-0.36, 0.125, 1.1, 5]]) {
    const o = put(bg[brocs.length % 3], bm1, V(x, GROUND, z));
    o.scale.setScalar(k);
    o.rotation.set(brocs.length > 2 ? 1.2 : 0, r, 0);
    if (brocs.length > 2) o.position.y += 0.012 * k;
    brocs.push(o);
  }
  // La zanahoria que corta la madre, acostada en X: rodajas que siguen la forma (cada una `Q` más ancha) y la punta que sostiene la mano.
  const cutFace = keep(paint(128, 128, (x) => {
    x.fillStyle = '#ff9a2e';
    x.fillRect(0, 0, 128, 128);
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    for (const [k, c] of [[0, '#ffc45c'], [0.42, '#ffb347'], [0.5, '#f58a1f'], [0.9, '#ff9a2e'], [1, '#e8741a']] as const) g.addColorStop(k, c);
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#ffd58a66';
    x.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      x.beginPath();
      x.moveTo(64 + Math.cos(i * 0.349) * 12, 64 + Math.sin(i * 0.349) * 12);
      x.lineTo(64 + Math.cos(i * 0.349) * 56, 64 + Math.sin(i * 0.349) * 56);
      x.stroke();
    }
  }));
  const rind = mat('#f07a1c', 0.55);
  const face = mat('#ffffff', 0.4, { map: cutFace });
  const slices = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(Q, 1, TH, 30).rotateZ(-Math.PI / 2)), [rind, face, face], PER * 2);
  slices.castShadow = slices.receiveShadow = true;
  slices.frustumCulled = false;
  bin.push(slices);
  root.add(slices);
  const X0 = chopAt.x - 0.045;
  const wide = R0 * Q ** PER;
  const held = put(new THREE.LatheGeometry([[0, 0], [1, 0], [1.13, 0.03], [1.2, 0.055], [1.12, 0.071], [0.7, 0.078], [0, 0.079]].map(([a, b]) => new THREE.Vector2(a * wide, b)), 30).rotateZ(-Math.PI / 2), rind, V(X0 + PER * TH, GROUND + wide, chopAt.z));
  put(new THREE.CylinderGeometry(wide * 0.3, wide * 0.42, 0.014, 12).rotateZ(-Math.PI / 2), mat('#7da447', 0.8), V(0.083, 0, 0), held);
  const tup = makeTupper(keep);
  tup.box.position.set(-0.08, 0, 0.02);
  tup.box.rotation.y = 0.25;
  tup.lid.position.set(0.02, 0.006, 0.16);
  tup.lid.rotation.z = 0.02;
  root.add(tup.box);
  const bowlM = keep(new THREE.MeshPhysicalMaterial({ color: '#f3efe6', roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide }));
  const bowlG = keep(new THREE.LatheGeometry([[0.03, 0], [0.06, 0.012], [0.085, 0.04], [0.095, 0.07]].map(([a, b]) => new THREE.Vector2(a, b)), 36));
  put(bowlG, bowlM, V(0.27, 0, 0.12));
  put(bowlG, bowlM, V(0.24, 0, -0.13));
  put(keep(new THREE.SphereGeometry(0.083, 24, 10, 0, 6.3, 0, 1.2)).scale(1, 0.45, 1), mat('#e2cd9a', 1), V(0.24, 0.028, -0.13));
  const egg = keep(new THREE.SphereGeometry(0.028, 20, 16).scale(1, 1.3, 1));
  const shell = mat('#f0c9a4', 0.6);
  for (const [x, z, r] of [[-0.035, 0, 1.2], [0.03, 0.025, -1], [0.02, -0.035, 0.5]]) put(egg, shell, V(0.27 + x, 0.045, 0.12 + z)).rotation.set(1.3, 0, r);

  // ── Hornalla y sartén con los granos ──
  const panAt = V(0.8, 0.052, -0.02);
  const iron = mat('#2b2b30', 0.45, { metalness: 0.4 });
  put(new RoundedBoxGeometry(0.4, 0.024, 0.36, 3, 0.01), mat('#c3c7c9', 0.35, { metalness: 0.3 }), V(panAt.x, 0.01, panAt.z));
  for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(0.12, 0.012, 0.014), iron, V(panAt.x + Math.cos(i * 1.571 + 0.78) * 0.09, 0.044, panAt.z + Math.sin(i * 1.571 + 0.78) * 0.09)).rotation.y = -(i * 1.571 + 0.78);
  const pan = new THREE.Group();
  pan.position.copy(panAt);
  root.add(pan);
  // Esmaltada: colorada por afuera y crema por dentro (los granos se leen de verdes a marrones).
  const panG = new THREE.LatheGeometry([[0, 0], [0.108, 0], [0.114, 0.004], [0.14, 0.046], [0.143, 0.046], [0.143, 0.049], [0.136, 0.049], [0.108, 0.008], [0, 0.007]].map(([a, b]) => new THREE.Vector2(a, b)), 48);
  const panC = new Float32Array(panG.attributes.position.count * 3);
  for (let i = 0; i < panC.length / 3; i++) new THREE.Color(i % 9 < 6 ? '#d1432f' : '#efe3cc').toArray(panC, i * 3);
  panG.setAttribute('color', new THREE.BufferAttribute(panC, 3));
  const panM = keep(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.7, side: THREE.DoubleSide }));
  put(panG, panM, V(0, 0, 0), pan);
  // El mango sale hacia la mano derecha del padre, de costado: se ve que lo agarra.
  pan.rotation.y = 0.95;
  const handle = put(new THREE.CapsuleGeometry(0.0125, 0.21, 6, 16).rotateX(Math.PI / 2), mat('#6d4427', 0.55), V(0, 0.066, -0.25), pan);
  handle.rotation.x = 0.13;
  const holdAt = V(0, 0, -0.035);
  const fires = new THREE.InstancedMesh(keep(new THREE.ConeGeometry(0.008, 0.04, 7).translate(0, 0.02, 0)), keep(new THREE.MeshBasicMaterial({ color: '#6db6ff', transparent: true, opacity: 0.85, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false })), 22);
  bin.push(fires);
  root.add(fires);
  const N = 150;
  const bean = new THREE.SphereGeometry(0.0085, 14, 10);
  const bp = bean.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    // Grano: ovalado, chato de un lado y con su rayita.
    const x = bp.getX(i);
    const y = bp.getY(i);
    bp.setXYZ(i, x * 1.35, y > 0 ? y * 0.5 - 0.002 * Math.exp(-((bp.getZ(i) / 0.0013) ** 2)) : y * 0.85, bp.getZ(i));
  }
  bean.computeVertexNormals();
  const beanM = keep(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.42, clearcoat: 0.5 }));
  const beans = new THREE.InstancedMesh(keep(bean), beanM, N);
  beans.castShadow = beans.receiveShadow = true;
  beans.frustumCulled = false;
  bin.push(beans);
  root.add(beans);
  const spots = Array.from({ length: N }, () => ({ r: Math.sqrt(rnd()) * 0.1, a: rnd() * 6.28, y: rnd() * 0.011, q: new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.6 + (rnd() < 0.4 ? Math.PI : 0), rnd() * 6.28, (rnd() - 0.5) * 0.9)), ph: rnd() * 6.28, c: rnd() }));
  const RAW = new THREE.Color('#9aa566');
  const MIDC = new THREE.Color('#b8813c');
  const DONE = new THREE.Color('#43210f');
  const col = new THREE.Color();
  // Humito.
  const puffM = keep(new THREE.MeshStandardMaterial({ color: '#fff6e8', transparent: true, opacity: 0.16, roughness: 1, depthWrite: false }));
  const puffs = Array.from({ length: 7 }, () => {
    const o = put(leaf, puffM, V(0, 0, 0));
    o.castShadow = false;
    return o;
  });

  // ── Los tres ──
  const mom = createAdult('madre');
  const dad = createAdult('padre');
  const tio = createAdult('tio');
  mom.root.position.set(-0.55, FLOOR, -0.62);
  dad.root.position.set(0.88, FLOOR, -0.62);
  for (const a of [mom, dad, tio]) root.add(a.root);
  // Cuchillo: el mango atraviesa el puño (eje X de la mano = hacia adelante) y el filo mira para abajo (+Y de la mano).
  const knife = new THREE.Group();
  /** El mango cruza el puño apenas en diagonal (la muñeca no se quiebra tanto). */
  const KN = 0.35;
  const bladeS = new THREE.Shape([[0.05, -0.012], [0.21, -0.012], [0.245, 0.006], [0.2, 0.03], [0.05, 0.034]].map(([a, b]) => new THREE.Vector2(a, b)));
  put(new THREE.ExtrudeGeometry(bladeS, { depth: 0.0016, bevelEnabled: false }), keep(new THREE.MeshStandardMaterial({ color: '#dfe6ea', roughness: 0.22, metalness: 0.75 })), V(0, 0, 0), knife);
  put(new RoundedBoxGeometry(0.12, 0.024, 0.018, 3, 0.008), mat('#4a2c1c', 0.5), V(0, 0, 0), knife);
  knife.scale.setScalar(1 / 1.42);
  knife.position.set(0, 0.051, 0.0141);
  knife.rotation.z = KN;
  mom.hand(-1).root.add(knife);
  // Bolsa de chizitos.
  const bagG = keep(new THREE.PlaneGeometry(0.17, 0.225, 18, 22));
  const gp = bagG.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const u = gp.getX(i) / 0.085;
    const v = gp.getY(i) / 0.1125;
    gp.setZ(i, 0.034 * Math.sqrt(Math.max(0, 1 - u * u)) * Math.pow(Math.max(0, 1 - v ** 6), 0.7) + 0.0016 * Math.sin(u * 9 + v * 5) * (1 - Math.abs(v)));
  }
  bagG.computeVertexNormals();
  const bagM = keep(new THREE.MeshPhysicalMaterial({ map: keep(bagArt()), roughness: 0.32, clearcoat: 0.6, side: THREE.DoubleSide }));
  const bag = new THREE.Group();
  root.add(bag);
  put(bagG, bagM, V(0, 0, 0), bag);
  put(bagG, bagM, V(0, 0, 0), bag).rotation.y = Math.PI;
  // Bolsita de papel madera del café.
  const kraft = new THREE.Group();
  put(new RoundedBoxGeometry(0.11, 0.17, 0.07, 3, 0.012), mat('#b98e5e', 1), V(0, 0, 0), kraft);
  put(new THREE.BoxGeometry(0.1, 0.012, 0.06), mat('#4b3423', 1), V(0, 0.081, 0), kraft);
  root.add(kraft);

  const local = (a: { root: THREE.Object3D }, p: THREE.Vector3): THREE.Vector3 => p.clone().sub(a.root.position).applyAxisAngle(V(0, 1, 0), -a.root.rotation.y);
  const STOP = { fingers: V(0, 1, 0.1), palm: V(0, 0.05, 1) };
  let chopPh = 0.3;
  let knock = 0;
  // Tacho a pedal: adonde va lo que sobra.
  const binAt = V(2.72, FLOOR, -2.05);
  const can = new THREE.Group();
  can.position.copy(binAt);
  root.add(can);
  const canIn = mat('#5f9e76', 0.35, { metalness: 0.15, side: THREE.DoubleSide });
  put(new THREE.CylinderGeometry(0.17, 0.145, 0.46, 40, 1, true), canIn, V(0, 0.25, 0), can);
  put(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 40), iron, V(0, 0.015, 0), can);
  put(new THREE.TorusGeometry(0.17, 0.012, 10, 44).rotateX(Math.PI / 2), mat('#26262b', 0.7), V(0, 0.48, 0), can);
  put(new THREE.CircleGeometry(0.166, 36).rotateX(-Math.PI / 2), mat('#141416', 1), V(0, 0.3, 0), can);
  put(new RoundedBoxGeometry(0.07, 0.014, 0.09, 3, 0.006), iron, V(0, 0.03, 0.18), can);
  const lid = new THREE.Group();
  lid.position.set(0, 0.488, -0.17);
  can.add(lid);
  put(new THREE.SphereGeometry(0.178, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.24, 1), canIn, V(0, 0, 0.17), lid);
  const bagHome = V(0, 0, 0);

  return {
    root,
    ready: Promise.all([ready, mom.ready, dad.ready, tio.ready]).then(() => undefined),
    chopAt: chopAt.clone().add(KITCHEN),
    panAt: panAt.clone().add(KITCHEN),
    bagAt: () => bag.getWorldPosition(new THREE.Vector3()),
    binAt: binAt.clone().add(KITCHEN),
    cuts: () => Math.floor(chopPh),
    update(t, dt, a) {
      const sm = THREE.MathUtils.smoothstep;
      const lerp = THREE.MathUtils.lerp;
      // Madre: cada golpe corta UNA rodaja justo donde baja el filo; la izquierda sostiene la zanahoria, siempre lejos.
      if (a.chop) chopPh += dt * 2.5;
      const n = Math.floor(chopPh);
      const ph = chopPh - n;
      const j = n % PER;
      const lift = a.chop ? (ph < 0.5 ? sm(ph, 0, 0.45) : 1 - ((ph - 0.5) * 2) ** 2) : lerp(1.9, 0, a.stab ** 3);
      const next = X0 + TH * (j + sm(ph, 0, 0.45));
      // En el primer corte de cada zanahoria, la nueva entra desde la derecha.
      const slide = n >= PER && j === 0 ? 0.07 * (1 - sm(ph, 0, 0.4)) : 0;
      const tilt = -0.1 * lift;
      const blade = V(0, Math.sin(tilt), Math.cos(tilt));
      const down = V(0, -Math.cos(tilt), Math.sin(tilt));
      const fing = down.clone().multiplyScalar(Math.cos(KN)).addScaledVector(blade, Math.sin(KN));
      const edge = V(next + 0.02 * (a.chop ? 0 : 1), GROUND - 0.004 * a.stab + 0.052 * lift, chopAt.z);
      const kn = edge.addScaledVector(blade, -0.135).addScaledVector(down, -0.033).sub(grip(fing, V(1, 0, 0)));
      const hx = X0 + PER * TH + 0.056 + slide;
      const hold = V(hx, GROUND + 0.088, chopAt.z - 0.105);
      held.position.x = X0 + PER * TH + slide;
      const stop = V(-0.33, 0.27, -0.3).add(V(0.02 * Math.sin(t * 9), 0, 0));
      mom.update(dt, {
        right: { at: local(mom, kn), aim: { fingers: fing, palm: V(1, 0, 0) }, shape: 'fist' },
        left: a.momNo > 0.02 ? { at: local(mom, hold.lerp(stop, a.momNo)), aim: STOP, shape: 'flat' } : { at: local(mom, hold), aim: { fingers: V(-0.12, -0.42, 1), palm: V(0.05, -1, -0.42) }, shape: 'grab' },
        lean: 0.16 - 0.1 * a.momNo + 0.1 * a.stab,
        turn: -0.05 + 0.3 * sm(a.uncle, 0.7, 1) * (a.chop ? 0.3 : 1),
        rate: 60,
      });
      // Rodajas: enteras hasta que las cortan; ahí caen de costado y empujan a las de antes.
      for (let i = 0; i < PER * 2; i++) {
        const cur = i < PER;
        const k = i % PER;
        const r = R0 * Q ** k;
        const wob = Math.sin(i * 12.9);
        if (cur ? false : n < PER) {
          slices.setMatrixAt(i, bm.makeScale(1e-4, 1e-4, 1e-4));
          continue;
        }
        const age = cur ? chopPh - (n - j) - k - 1 : 99; // en cortes, desde que la soltó el cuchillo
        const u = sm(age, 0, 0.35);
        const th = u * (1 + 0.16 * wob);
        const x = X0 + (k + 0.5) * TH + (cur ? slide : 0) - u * 0.0075 - Math.min(Math.max(0, age), PER) * TH * 0.8 - (cur ? 0 : 0.03);
        bm.compose(V(x, GROUND + r * Math.cos(th) + TH * 0.5 * Math.sin(th) + (1 - u) * r * (Q - 1), chopAt.z + u * 0.005 * wob + (cur ? 0 : 0.03)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, u * 0.18 * wob, th)), V(1, r, r));
        slices.setMatrixAt(i, bm);
      }
      slices.instanceMatrix.needsUpdate = true;
      // Tío: entra por la cortina, con la bolsa colgando; después la estruja contra la panza.
      const w = sm(a.uncle, 0, 1);
      const walking = a.uncle > 0.01 && a.uncle < 0.99;
      tio.root.position.set(lerp(1.95, 0.17, w), FLOOR, lerp(-2.5, -0.78, Math.pow(w, 0.8)));
      tio.root.rotation.y = lerp(-0.75, 0, sm(a.uncle, 0.6, 1));
      tio.root.visible = a.uncle > 0;
      const chest = V(tio.root.position.x, 0.17 + 0.006 * Math.sin(t * 2), tio.root.position.z + 0.33);
      const two = a.sad;
      const wring = Math.sin(t * 5) * 0.008 * two;
      const hang = V(tio.root.position.x - 0.3, 0.16 + 0.05 * Math.sin(t * 7) * (walking ? 1 : 0.15), tio.root.position.z + 0.28);
      // Les pone la bolsa delante de la cara y la sacude.
      const shoved = V(tio.root.position.x - 0.1 + 0.03 * Math.sin(t * 13), 0.36 + 0.02 * Math.sin(t * 26), tio.root.position.z + 0.46);
      tio.update(dt, {
        right: { at: local(tio, hang.lerp(V(chest.x - 0.135, chest.y + 0.02 + wring, chest.z - 0.03), two).lerp(shoved, a.shove)), aim: { fingers: V(0.7 * two, -0.2 + 0.5 * a.shove, 1), palm: V(0.5, -0.75 + two, 0) }, shape: two > 0.5 ? 'grab' : 'pinch' },
        left: a.shove > 0.3 ? { at: local(tio, V(tio.root.position.x + 0.42, 0.27 + 0.03 * Math.sin(t * 8), tio.root.position.z + 0.3)), aim: { fingers: V(0.7, 0.5, 0.6), palm: V(0, 0.7, 0.7) }, shape: 'relax' } : two > 0.02 ? { at: local(tio, V(chest.x + 0.135, chest.y + 0.02 - wring, chest.z - 0.03)), aim: { fingers: V(-0.7, -0.2, 1), palm: V(-0.5, 0.25, 0) }, shape: 'grab' } : undefined,
        walk: walking ? 0.8 : 0,
        lean: 0.12 * two,
        rate: 30,
      });
      tio.root.updateMatrixWorld(true);
      const pin = root.worldToLocal(tio.hand(-1).pinch(new THREE.Vector3()));
      bagHome.copy(pin).add(V(0, -0.1, 0.005)).lerp(chest, two);
      bag.position.copy(bagHome);
      bag.rotation.set(0.05 * two, tio.root.rotation.y * (1 - two), walking ? Math.sin(t * 7) * 0.14 : (0.04 + 0.16 * a.shove) * Math.sin(t * (1.6 + 11 * a.shove)));
      bag.scale.set(1 - 0.14 * two * (0.7 + 0.3 * Math.sin(t * 5)), 1, 1 + 0.25 * two);
      bag.visible = tio.root.visible;
      // Al tacho: la tapa se abre, la bolsa cae dando una vuelta y la tapa se cierra de golpe.
      can.visible = a.trash > 0;
      if (a.trash > 0) {
        const f = THREE.MathUtils.clamp((a.trash - 0.2) / 0.34, 0, 1);
        bag.visible = f < 1;
        bag.position.copy(binAt).add(V(0.01, lerp(1.02, 0.34, f * f), 0));
        bag.rotation.set(0.25 + f * 0.5, 0.35, 0.5 - f * 1.3);
        bag.scale.setScalar(1);
        lid.rotation.x = -1.75 * sm(a.trash, 0.02, 0.15) * (1 - sm(a.trash, 0.66, 0.74)) - 0.09 * Math.max(0, Math.sin((a.trash - 0.74) * 34)) * (a.trash > 0.74 ? Math.exp(-(a.trash - 0.74) * 18) : 0);
      }
      // Cortina de cuentas: se abre con el que pasa y queda meciéndose.
      knock = walking && w < 0.35 ? 1 : knock * Math.exp(-dt * 0.9);
      for (let s = 0; s < STR; s++) {
        const x = 1.53 + (s / (STR - 1)) * 0.84;
        const push = Math.sin(t * 5.2 + s * 0.9) * 0.1 * knock + 0.004 * Math.sin(t * 1.3 + s);
        for (let j = 0; j < DOTS; j++) {
          const k = j / (DOTS - 1);
          beads.setMatrixAt(s * DOTS + j, bm.makeTranslation(x + push * k * k, 1.12 - k * 1.75, -2.5 + push * 0.8 * k * k));
        }
      }
      beads.instanceMatrix.needsUpdate = true;

      // Padre: agarra la sartén DEL MANGO y la sacude (la mano va con ella); con la otra vuelca los granos. Discutiendo, señala.
      const shake = a.fire * Math.sin(t * 10) * 0.012 * sm(a.roast, 0.02, 0.1);
      const cook = a.pour > 0 || a.fire > 0;
      pan.position.set(panAt.x - shake * 0.8, panAt.y + Math.max(0, shake) * 0.5, panAt.z - shake * 0.55);
      pan.updateMatrix();
      handle.updateMatrix();
      const hAt = holdAt.clone().applyMatrix4(handle.matrix).applyMatrix4(pan.matrix);
      const along = V(0, 0, 1).transformDirection(handle.matrix).transformDirection(pan.matrix); // del puño a la sartén (pulgar)
      const hf = V(-0.12, -0.62, 0.7).addScaledVector(along, -V(-0.12, -0.62, 0.7).dot(along)).normalize();
      const hp = V(0, 0, 0).crossVectors(along, hf);
      const pouring = sm(a.pour, 0, 0.15) * (1 - sm(a.pour, 0.9, 1));
      const sack = V(0.98, 0.17, -0.12).lerp(V(0.9, 0.235, -0.03), pouring);
      const free = V(1.16, 0.085, -0.22);
      const leftAt = a.dadNo > 0.02 ? free.clone().lerp(V(1.08, 0.28, -0.27), a.dadNo) : !cook || a.pour >= 1 ? free : sack.clone().add(V(0.09, -0.02, -0.06));
      const fingerAt = V(0.62, 0.05, -0.24).lerp(V(0.58, 0.27 + 0.025 * Math.sin(t * 11), -0.24), a.point);
      dad.update(dt, {
        right: cook ? { at: local(dad, hAt.sub(grip(hf, hp))), aim: { fingers: hf, palm: hp }, shape: 'fist' } : { at: local(dad, fingerAt), aim: { fingers: V(-1, 0.08, 0.45), palm: V(0.1, -1, 0.1) }, shape: a.point > 0.05 ? 'point' : 'relax' },
        left: { at: local(dad, leftAt), aim: a.dadNo > 0.02 ? STOP : !cook || a.pour >= 1 ? { fingers: V(0.1, -0.2, 1), palm: V(-0.1, -1, -0.2) } : { fingers: V(-1, 0.1, 0.7), palm: V(-0.2, 0, 1) }, shape: a.dadNo > 0.02 ? 'flat' : !cook || a.pour >= 1 ? 'relax' : 'grab' },
        lean: 0.1 + 0.06 * pouring + 0.1 * a.point + (cook ? 0.05 : 0),
        turn: (cook ? 0.12 : 0.02) - 0.2 * a.dadNo + 0.22 * a.point,
        rate: 40,
      });
      kraft.visible = cook && a.pour < 1;
      kraft.position.copy(sack);
      kraft.rotation.z = 0.15 + 1.95 * pouring;

      // Granos: caen de la bolsa, saltan con cada sacudida y se van dorando.
      for (let i = 0; i < N; i++) {
        const s = spots[i];
        const born = (i / N) * 0.72 + 0.14;
        const age = (a.pour - born) / 0.1;
        const rest = V(pan.position.x + Math.cos(s.a) * s.r, panAt.y + 0.014 + s.y, pan.position.z + Math.sin(s.a) * s.r);
        const hop = a.roast > 0.03 ? Math.pow(Math.max(0, Math.sin(t * 10 + s.ph)), 3) * 0.02 * s.c : 0;
        const p = age >= 1 ? rest.add(V(0, hop, 0)) : V(0.84, 0.21, -0.03).lerp(rest, Math.max(0, age) ** 1.6);
        bm.compose(p, s.q, age <= 0 ? V(1e-4, 1e-4, 1e-4) : V(1, 1, 1));
        beans.setMatrixAt(i, bm);
        const r = THREE.MathUtils.clamp(a.roast * 1.25 - s.c * 0.25, 0, 1);
        beans.setColorAt(i, r < 0.5 ? col.copy(RAW).lerp(MIDC, r * 2) : col.copy(MIDC).lerp(DONE, r * 2 - 1));
      }
      beans.instanceMatrix.needsUpdate = true;
      beans.instanceColor!.needsUpdate = true;
      for (let i = 0; i < 22; i++) {
        const an = (i / 22) * 6.283;
        const f = a.fire * (0.75 + 0.4 * Math.sin(t * 23 + i * 2.1));
        bm.compose(V(panAt.x + Math.cos(an) * 0.075, 0.022, panAt.z + Math.sin(an) * 0.075), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(an) * 0.5, 0, -Math.cos(an) * 0.5)), V(1, Math.max(0.001, f), 1));
        fires.setMatrixAt(i, bm);
      }
      fires.instanceMatrix.needsUpdate = true;
      fires.visible = a.fire > 0.01;
      puffs.forEach((o, i) => {
        const k = (t * 0.35 + i / 7) % 1;
        o.visible = a.roast > 0.35;
        o.position.set(panAt.x + Math.sin(i * 2.4 + k * 3) * 0.05, 0.1 + k * 0.32, panAt.z + Math.cos(i * 1.7) * 0.04);
        o.scale.setScalar((0.3 + k) * Math.sin(k * Math.PI) * 1.1 + 0.001);
      });
    },
    dispose() {
      for (const a of [mom, dad, tio]) a.dispose();
      root.removeFromParent();
      bin.forEach((b) => b.dispose());
    },
  };
}
