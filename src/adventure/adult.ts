/**
 * LOS GRANDES, SIN ROSTRO: la madre y el padre jipis y el tío nostálgico. El cuerpo es un modelo 3D (`madre|padre|tio.glb`, conceptos en
 * `docs/arte/`) sin cabeza ni brazos: se los filma siempre del cuello para abajo. Lo que actúa es código: brazos (`arm.ts`), manos
 * (`hand.ts`), la cintura que se dobla y el paso. Marco local: origen en el piso entre los pies, mirando a +Z.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { prepareGlb } from '../assets/AssetRegistry';
import { createArm, type Arm, type ArmAim } from './arm';
import type { Hand, HandShape } from './hand';

export type AdultId = 'madre' | 'padre' | 'tio';

/** Alto (hasta el cuello), hombro (en partes del alto, desde el medio), manga y piel de cada uno. `cut`: desde dónde las mangas del modelo
 *  (cortas y huecas) se pliegan adentro del hombro; `low`, hasta qué altura. */
const WHO: Record<AdultId, { h: number; sx: number; sy: number; sz: number; cut: number; low: number; sleeve: string; to: number; arm: number; slim: number; girth: number }> = {
  madre: { h: 1.5, sx: 0.108, sy: 0.372, sz: -0.018, cut: 0.1, low: 0.22, sleeve: '#7f9d80', to: 0.62, arm: 0.047, slim: 0.76, girth: 0.03 },
  padre: { h: 1.6, sx: 0.132, sy: 0.342, sz: -0.03, cut: 0.125, low: 0.17, sleeve: '#d9cbb0', to: 0.8, arm: 0.052, slim: 0.86, girth: 0.03 },
  tio: { h: 1.48, sx: 0.192, sy: 0.292, sz: -0.042, cut: 0.2, low: 0.08, sleeve: '#8f3aa8', to: 1.72, arm: 0.06, slim: 0.98, girth: 0.03 },
};

export interface HandPose {
  /** Muñeca (marco del cuerpo); null = el brazo cuelga. */
  at: THREE.Vector3 | null;
  aim?: ArmAim;
  shape?: HandShape;
}

export interface Adult {
  root: THREE.Group;
  ready: Promise<void>;
  h: number;
  /** `lean` se inclina adelante (rad), `turn` gira el torso, `walk` 0…1 camina. */
  update(dt: number, p: { right?: HandPose; left?: HandPose; lean?: number; turn?: number; walk?: number; rate?: number }): void;
  hand(side: -1 | 1): Hand;
  dispose(): void;
}

const files = new Map<AdultId, Promise<THREE.Mesh>>();
export function loadAdult(id: AdultId): Promise<THREE.Mesh> {
  const old = files.get(id);
  if (old) return old;
  const p = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/models/${id}.glb`).then(({ scene }) => {
    prepareGlb(scene);
    return scene.getObjectByProperty('isMesh', true) as THREE.Mesh;
  });
  files.set(id, p);
  return p;
}

export function createAdult(id: AdultId): Adult {
  const W = WHO[id];
  const H = W.h;
  const root = new THREE.Group();
  root.name = id;
  root.userData.adv = 'skip';
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (bin.push(x), x);
  const skin = keep(new THREE.MeshPhysicalMaterial({ color: '#dcb397', roughness: 0.68, sheen: 0.3, sheenColor: new THREE.Color('#ffd8c6'), vertexColors: true }));
  const cloth = keep(new THREE.MeshStandardMaterial({ color: W.sleeve, roughness: 0.95, side: THREE.DoubleSide }));
  const waist = H * 0.6;
  const hips = new THREE.Bone();
  const torso = new THREE.Bone();
  torso.position.y = waist;
  root.add(hips, torso);
  let alive = true;
  const ready = loadAdult(id).then((m) => {
    if (!alive) return;
    const g = keep(m.geometry.clone());
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i));
      if (x < W.cut || p.getY(i) < W.low) continue;
      const w = THREE.MathUtils.smoothstep(x, W.cut, W.cut + 0.05) * 0.55;
      p.setXYZ(i, Math.sign(p.getX(i)) * (W.cut + (x - W.cut) * 0.1), THREE.MathUtils.lerp(p.getY(i), W.sy, w), THREE.MathUtils.lerp(p.getZ(i), W.sz, w));
    }
    g.scale(H, H, H).translate(0, H / 2, 0);
    const y = g.attributes.position;
    const si = new Uint16Array(y.count * 4);
    const sw = new Float32Array(y.count * 4);
    for (let i = 0; i < y.count; i++) {
      const w = THREE.MathUtils.smoothstep(y.getY(i), waist - H * 0.09, waist + H * 0.07);
      si.set([0, 1, 0, 0], i * 4);
      sw.set([1 - w, w, 0, 0], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const b = new THREE.SkinnedMesh(g, m.material);
    b.castShadow = b.receiveShadow = true;
    b.frustumCulled = false;
    root.add(b);
    b.bind(new THREE.Skeleton([hips, torso], [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, -waist, 0)]), new THREE.Matrix4());
  });
  const L1 = H * 0.185;
  const L2 = H * 0.165;
  const R = W.arm;
  const arms = ([-1, 1] as const).map((side): Arm =>
    createArm(root, {
      side,
      shoulder: new THREE.Vector3(side * W.sx * H, (0.5 + W.sy) * H - waist, W.sz * H),
      l1: L1,
      l2: L2,
      profile: [[0, R], [L1 * 0.4, R * 0.98], [L1, R * 0.8], [L1 + L2 * 0.25, R * 0.84], [L1 + L2 * 0.7, R * 0.62], [L1 + L2, R * 0.5]],
      skin,
      sleeve: { mat: cloth, to: L1 * W.to, wide: [W.girth * 0.6, W.girth] },
      hand: { scale: 1.42, slim: W.slim },
    }),
  );
  const at = arms.map((a) => new THREE.Vector3(a.side * (W.sx + 0.07) * H, H * 0.5, 0.05));
  let t = 0;
  let lean = 0;
  let turn = 0;
  return {
    root,
    ready,
    h: H,
    update(dt, p) {
      t += dt;
      const k = Math.min(1, dt * 5);
      lean += ((p.lean ?? 0) - lean) * k;
      turn += ((p.turn ?? 0) - turn) * k;
      const w = p.walk ?? 0;
      torso.rotation.set(lean, turn, w * Math.sin(t * 7) * 0.05, 'YXZ');
      torso.position.y = waist + w * Math.abs(Math.sin(t * 7)) * 0.022;
      const br = 1 + Math.sin(t * 1.7) * 0.008;
      torso.scale.set(br, 1, br);
      torso.updateMatrix();
      arms.forEach((a, i) => {
        const h = i ? p.left : p.right;
        const rest = new THREE.Vector3(a.side * (W.sx + 0.085) * H, H * 0.53, 0.06 + w * a.side * Math.sin(t * 7) * 0.12);
        at[i].lerp(h?.at ?? rest, Math.min(1, dt * (p.rate ?? 9)));
        a.solve(at[i], torso.matrix, { elbow: new THREE.Vector3(a.side * 0.75, -1, -0.25), ...(h?.aim ?? (h?.at ? {} : { fingers: new THREE.Vector3(0, -1, 0.12), palm: new THREE.Vector3(-a.side, 0, -0.2) })) });
        a.hand.shape(h?.shape ?? 'relax', dt, 9);
      });
    },
    hand: (side) => arms[side < 0 ? 0 : 1].hand,
    dispose() {
      alive = false;
      root.removeFromParent();
      arms.forEach((a) => a.dispose());
      bin.forEach((b) => b.dispose());
    },
  };
}
