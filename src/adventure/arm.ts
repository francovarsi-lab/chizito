/**
 * UN BRAZO (del nene y de los grandes): una piel continua (hombro redondo, codo, antebrazo que se afina) sobre dos huesos, la manga
 * encima y la mano de `hand.ts`. Llega a un punto con dos huesos; si queda lejos SE ESTIRA como de goma (arco sobre la mesa).
 */
import * as THREE from 'three';
import { createHand, type Hand } from './hand';

export interface ArmSpec {
  /** −1 = derecha (en −X, mirando a +Z), 1 = izquierda. */
  side: number;
  /** Hombro, en el marco del dueño, y del torso (`torso` 0…: alto donde pivota). */
  shoulder: THREE.Vector3;
  /** Largo del brazo y del antebrazo. */
  l1: number;
  l2: number;
  /** Radio de la piel: pares [distancia al hombro, radio]. */
  profile: [number, number][];
  skin: THREE.Material;
  /** Manga: material, de dónde a dónde y cuánto más ancha (al principio y al final). */
  sleeve?: { mat: THREE.Material; to: number; wide: [number, number] };
  hand: { scale: number; slim: number };
}

export interface ArmAim {
  /** Hacia dónde apuntan los dedos y hacia dónde mira la palma (marco del dueño); sin eso, siguen al antebrazo. */
  fingers?: THREE.Vector3;
  palm?: THREE.Vector3;
  /** Codo: hacia dónde sale (por defecto, afuera y abajo). */
  elbow?: THREE.Vector3;
}

export interface Arm {
  side: number;
  hand: Hand;
  /** Lleva la muñeca a `target` (marco del dueño); el hombro va con `torso`. */
  solve(target: THREE.Vector3, torso: THREE.Matrix4, aim?: ArmAim): void;
  dispose(): void;
}

const UPV = new THREE.Vector3(0, 1, 0);
/** Cuánto pasa la piel de la muñeca (tapada por la mano) y largo de su punta redonda. */
const PAST = 0.008;
const WRIST = 0.014;

export function createArm(root: THREE.Object3D, o: ArmSpec): Arm {
  const { side, l1: L1, l2: L2 } = o;
  const S0 = o.shoulder;
  const bin: { dispose(): void }[] = [];
  const radius = (s: number): number => {
    const P = o.profile;
    if (s <= P[0][0]) return P[0][1];
    for (let i = 1; i < P.length; i++) {
      const [s1, r1] = P[i];
      const [s0, r0] = P[i - 1];
      if (s <= s1) return r0 + (r1 - r0) * THREE.MathUtils.smoothstep(s, s0, s1);
    }
    return P[P.length - 1][1];
  };
  /** Tubo pesado a dos huesos (0 = brazo, 1 = antebrazo), en la pose de unión: brazo recto hacia +Y desde el hombro.
   *  Con `hem` es una manga: el puño se dobla hacia adentro hasta la piel (abierta se veía el caño hueco). */
  const tube = (s0: number, s1: number, rad: (s: number) => number, rings: number, hem = 0): THREE.BufferGeometry => {
    const seg = 24;
    const pos: number[] = [];
    const idx: number[] = [];
    const si: number[] = [];
    const sw: number[] = [];
    const uv: number[] = [];
    const ringS: number[] = [];
    const cap = o.profile[0][1] * 0.72;
    for (let i = 0; i < 6; i++) ringS.push(s0 - cap * Math.cos((i / 6) * Math.PI / 2));
    const end = hem ? s1 : s1 - WRIST;
    for (let i = 0; i <= rings; i++) ringS.push(s0 + (end - s0) * (i / rings));
    // La punta de la muñeca, redonda (con la mano quebrada se veía el caño hueco).
    if (!hem) for (let i = 1; i <= 6; i++) ringS.push(end + WRIST * Math.sin((i / 6) * Math.PI / 2));
    else ringS.push(end, end, end - 0.02);
    const soft = L1 * 0.16;
    const fore = (s: number): number => THREE.MathUtils.smoothstep(s, L1 - soft, L1 + soft);
    ringS.forEach((s, n) => {
      let r = rad(Math.max(s, s0));
      if (hem && n >= ringS.length - 3) r = n === ringS.length - 3 ? r - hem * 0.25 : radius(s) + 0.0015;
      if (s < s0) r *= Math.sqrt(Math.max(0, 1 - ((s0 - s) / cap) ** 2));
      if (s > end) r *= Math.sqrt(Math.max(0, 1 - ((s - end) / WRIST) ** 2));
      const flat = 1 - 0.1 * fore(s);
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        pos.push(S0.x + Math.cos(a) * r, S0.y + s, S0.z + Math.sin(a) * r * flat);
        uv.push(j / seg, 0.3 + s * 0.8);
        const w = fore(s);
        si.push(0, 1, 0, 0);
        sw.push(1 - w, w, 0, 0);
      }
    });
    for (let i = 0; i < ringS.length - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j;
        const b = i * seg + ((j + 1) % seg);
        idx.push(a, a + seg, b, b, a + seg, b + seg);
      }
    const g = new THREE.BufferGeometry();
    bin.push(g);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const upB = new THREE.Bone();
  upB.position.copy(S0);
  const foreB = new THREE.Bone();
  foreB.position.copy(S0).add(new THREE.Vector3(0, L1, 0));
  // Se arma con el dueño en el origen: los huesos se miden sin su giro.
  const holder = new THREE.Group();
  holder.add(upB, foreB);
  const meshes = [new THREE.SkinnedMesh(tube(0, L1 + L2 + PAST, radius, 40), o.skin)];
  const sl = o.sleeve;
  if (sl) meshes.push(new THREE.SkinnedMesh(tube(-0.02, sl.to, (s) => radius(s) + sl.wide[0] + (sl.wide[1] - sl.wide[0]) * THREE.MathUtils.smoothstep(s, sl.to * 0.3, sl.to), 26, sl.wide[1]), sl.mat));
  holder.updateMatrixWorld(true);
  const skel = new THREE.Skeleton([upB, foreB]);
  for (const m of meshes) {
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    holder.add(m);
    m.bind(skel);
  }
  const hand = createHand(side, o.hand.scale, o.hand.slim, o.skin);
  holder.add(hand.root);
  root.add(holder);
  const q = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  return {
    side,
    hand,
    solve(target, torso, aim = {}) {
      const S = S0.clone().applyMatrix4(torso);
      const d = target.clone().sub(S);
      const k = Math.max(1, d.length() / ((L1 + L2) * 0.96));
      const l1 = L1 * k;
      const l2 = L2 * k;
      const dist = THREE.MathUtils.clamp(d.length(), Math.abs(l1 - l2) + 0.03, l1 + l2 - 0.002);
      d.setLength(dist);
      const T = S.clone().add(d);
      const A = Math.acos(THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1));
      const dir = d.clone().normalize();
      const pole = (aim.elbow?.clone() ?? new THREE.Vector3(side * 0.8, -1, -0.4)).normalize().lerp(UPV, THREE.MathUtils.clamp((k - 1) * 3, 0, 1)).normalize();
      const out = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const E = S.clone().add(dir.multiplyScalar(Math.cos(A) * l1)).add(out.multiplyScalar(Math.sin(A) * l1));
      const th = Math.max(0.8, Math.pow(k, -0.25));
      const ud = E.clone().sub(S).normalize();
      const fd = T.clone().sub(E).normalize();
      upB.position.copy(S);
      upB.quaternion.setFromUnitVectors(UPV, ud);
      upB.scale.set(th, k, th);
      foreB.position.copy(E);
      // El antebrazo no gira sobre su eje distinto que el brazo (si no, la piel del codo se retuerce): mismo giro, más el doblez.
      foreB.quaternion.setFromUnitVectors(ud, fd).multiply(upB.quaternion);
      // Estirado, lo que pasa de la muñeca no se estira.
      foreB.scale.set(th, (l2 + PAST) / (L2 + PAST), th);
      // La mano: sigue al antebrazo, o se quiebra en la muñeca (hasta 75°) hacia donde se le pida.
      const f = fd.clone();
      if (aim.fingers) {
        const w = aim.fingers.clone().normalize();
        const ang = fd.angleTo(w);
        if (ang > 1e-3) f.lerp(w, Math.min(1, 1.3 / ang)).normalize();
      }
      const z = aim.palm ? aim.palm.clone() : new THREE.Vector3(0, 0, 1).applyQuaternion(q.setFromUnitVectors(UPV, f)).applyAxisAngle(f, side < 0 ? Math.PI - 0.6 : 0.3);
      z.addScaledVector(f, -z.dot(f)).normalize();
      hand.root.position.copy(T);
      hand.root.quaternion.setFromRotationMatrix(m4.makeBasis(new THREE.Vector3().crossVectors(f, z), f, z));
      hand.root.scale.setScalar(o.hand.scale * Math.max(0.85, th));
    },
    dispose() {
      holder.removeFromParent();
      bin.forEach((g) => g.dispose());
    },
  };
}
