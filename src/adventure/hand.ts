/**
 * LA MANO (del nene y de los grandes): UNA piel continua, no dedos pegados. Palma y dedos son cápsulas unidas con suavidad (campo de
 * distancia), malladas una sola vez con "surface nets" y pesadas a 16 huesos (palma + 5 cadenas de 3): al cerrarse, la piel se dobla en
 * los nudillos. Marco: muñeca en el origen, dedos hacia +Y, palma hacia +Z; mano DERECHA (pulgar en +X; la izquierda se espeja).
 */
import * as THREE from 'three';

type P3 = [number, number, number];
/** Cadenas: índice, mayor, anular, meñique y pulgar. Base, dirección, hacia dónde se cierra, largos y radios (base → yema). */
const CHAINS: { base: P3; dir: P3; flex: P3; len: P3; r: [number, number] }[] = [
  { base: [0.0205, 0.056, 0.001], dir: [0.1, 1, 0.02], flex: [0, 0, 1], len: [0.0225, 0.015, 0.0125], r: [0.0087, 0.0071] },
  { base: [0.0066, 0.0595, 0], dir: [0.02, 1, 0], flex: [0, 0, 1], len: [0.0245, 0.0165, 0.013], r: [0.0089, 0.0073] },
  { base: [-0.0072, 0.057, 0], dir: [-0.06, 1, 0], flex: [0, 0, 1], len: [0.0225, 0.015, 0.0125], r: [0.0085, 0.007] },
  { base: [-0.0198, 0.051, 0.001], dir: [-0.17, 1, 0.02], flex: [0, 0, 1], len: [0.017, 0.0115, 0.011], r: [0.0075, 0.0062] },
  { base: [0.013, 0.01, 0.006], dir: [0.66, 0.72, 0.34], flex: [-0.75, 0.1, 0.66], len: [0.026, 0.02, 0.016], r: [0.0118, 0.0086] },
];
/** Doblez con el que se malla cada nudillo (a mitad de recorrido la piel se deforma menos para los dos lados). */
const REST = 0.22;

const V = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

interface HandBase {
  geo: THREE.BufferGeometry;
  /** Matriz de reposo de cada articulación (hijas de la anterior; la primera, de la palma). */
  joints: { q: THREE.Quaternion; p: THREE.Vector3 }[][];
}
const cache = new Map<string, HandBase>();

/** `side` −1 = derecha, 1 = izquierda (como los brazos del nene, que mira a +Z); `slim` 1 = regordeta (nene), 0,8 = de grande. */
function handBase(side: number, slim: number): HandBase {
  const key = `${side}:${slim}`;
  const old = cache.get(key);
  if (old) return old;
  if (side > 0) {
    const m = mirror(handBase(-1, slim));
    cache.set(key, m);
    return m;
  }
  // ── Huesos en reposo (mano derecha) ──
  const bones: { a: THREE.Vector3; b: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3; len: number; r0: number; r1: number; chain: number; k: number }[] = [];
  const joints = CHAINS.map((c, chain) => {
    const y = V(c.dir).normalize();
    const z = V(c.flex).addScaledVector(y, -V(c.flex).dot(y)).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
    const at = V(c.base);
    const world = q.clone();
    const bend = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), REST);
    const out: { q: THREE.Quaternion; p: THREE.Vector3 }[] = [];
    const total = c.len[0] + c.len[1] + c.len[2];
    let done = 0;
    c.len.forEach((len, k) => {
      world.multiply(bend);
      out.push({ q: k ? new THREE.Quaternion() : q.clone(), p: k ? new THREE.Vector3(0, c.len[k - 1], 0) : at.clone() });
      const a = at.clone();
      const yy = new THREE.Vector3(0, 1, 0).applyQuaternion(world);
      at.addScaledVector(yy, len);
      const rad = (u: number): number => (c.r[0] + (c.r[1] - c.r[0]) * u) * slim;
      bones.push({ a, b: at.clone(), y: yy, z: new THREE.Vector3(0, 0, 1).applyQuaternion(world), len, r0: rad(done / total), r1: rad((done + len) / total), chain, k });
      done += len;
    });
    return out;
  });
  // ── El campo de distancia ──
  const ab = new THREE.Vector3();
  const ap = new THREE.Vector3();
  const cone = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number): number => {
    ab.subVectors(b, a);
    ap.subVectors(p, a);
    const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
    return ap.addScaledVector(ab, -t).length() - (ra + (rb - ra) * t);
  };
  const meta = CHAINS.slice(0, 4).map((c) => [V([c.base[0] * 0.5, 0.006, 0]), V([c.base[0] * 0.98, c.base[1] - 0.003, -0.0005])]);
  const hyp = [V([-0.012, 0.01, 0.004]), V([-0.0185, 0.034, 0.004])];
  // Termina redonda: es la articulación (queda adentro del antebrazo y no se ve hueca al quebrar la muñeca).
  const wr = [V([0, -0.008, 0]), V([0, 0.006, 0])];
  const flatP = new THREE.Vector3();
  const palm = (p: THREE.Vector3): number => {
    let d = 1;
    for (const [a, b] of meta) d = smin(d, cone(p, a, b, 0.0118 * slim, 0.0108 * slim), 0.009);
    d = smin(d, cone(p, hyp[0], hyp[1], 0.0115 * slim, 0.0105 * slim), 0.012);
    // La muñeca, apenas más chata que ancha.
    flatP.set(p.x, p.y, p.z * 1.22);
    return smin(d, cone(flatP, wr[0], wr[1], 0.0225 * slim, 0.0205 * slim), 0.016);
  };
  const chainD = (p: THREE.Vector3, c: number): number => {
    let d = 1;
    for (const b of bones) if (b.chain === c) d = smin(d, cone(p, b.a, b.b, b.r0, b.r1), 0.002);
    return d;
  };
  const sdf = (p: THREE.Vector3): number => {
    const pd = palm(p);
    let d = pd;
    // Cada dedo se funde con la palma, no con el de al lado.
    for (let c = 0; c < 5; c++) d = Math.min(d, smin(pd, chainD(p, c), c === 4 ? 0.014 : 0.0075));
    return d;
  };
  // ── Surface nets ──
  const H = 0.0021;
  const lo = V([-0.042, -0.036, -0.022]);
  const n: P3 = [54, 78, 38];
  const val = new Float32Array(n[0] * n[1] * n[2]);
  const id = (i: number, j: number, k: number): number => (k * n[1] + j) * n[0] + i;
  const p = new THREE.Vector3();
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) val[id(i, j, k)] = sdf(p.set(lo.x + i * H, lo.y + j * H, lo.z + k * H));
  const cell = new Int32Array(val.length).fill(-1);
  const pos: THREE.Vector3[] = [];
  const nor: THREE.Vector3[] = [];
  const grad = (q: THREE.Vector3): THREE.Vector3 => {
    const e = 0.0006;
    const g = new THREE.Vector3();
    (['x', 'y', 'z'] as const).forEach((ax) => {
      const s = q[ax];
      q[ax] = s + e;
      const a = sdf(q);
      q[ax] = s - e;
      g[ax] = a - sdf(q);
      q[ax] = s;
    });
    return g.normalize();
  };
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        const sum = new THREE.Vector3();
        let m = 0;
        for (let ax = 0; ax < 3; ax++)
          for (let u = 0; u < 2; u++)
            for (let v = 0; v < 2; v++) {
              const o = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0];
              const a = val[id(i + o[0], j + o[1], k + o[2])];
              const b = val[id(i + o[0] + (ax === 0 ? 1 : 0), j + o[1] + (ax === 1 ? 1 : 0), k + o[2] + (ax === 2 ? 1 : 0))];
              if (a < 0 === b < 0) continue;
              const t = a / (a - b);
              sum.add(V([o[0] + (ax === 0 ? t : 0), o[1] + (ax === 1 ? t : 0), o[2] + (ax === 2 ? t : 0)]));
              m++;
            }
        if (!m) continue;
        const q = sum.divideScalar(m).add(V([i, j, k])).multiplyScalar(H).add(lo);
        q.addScaledVector(grad(q), -sdf(q));
        cell[id(i, j, k)] = pos.push(q) - 1;
        nor.push(grad(q));
      }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const a = val[id(i, j, k)] < 0;
        if (a !== val[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !a);
        if (a !== val[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !a);
        if (a !== val[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !a);
      }
  // ── Pesos y color (yemas y nudillos apenas más rosados) ──
  const si: number[] = [];
  const sw: number[] = [];
  const col: number[] = [];
  const st = THREE.MathUtils.smoothstep;
  for (const q of pos) {
    let c = 0;
    let near = 1;
    for (let k = 0; k < 5; k++) {
      const d = chainD(q, k);
      if (d < near) {
        near = d;
        c = k;
      }
    }
    const mine = bones.filter((b) => b.chain === c);
    let k = 0;
    let dk = 1;
    mine.forEach((b, i) => {
      const d = cone(q, b.a, b.b, b.r0, b.r1);
      if (d < dk) {
        dk = d;
        k = i;
      }
    });
    const b = mine[k];
    const u = q.clone().sub(b.a).dot(b.y);
    const B = 1 + c * 3 + k;
    const soft = 0.0042;
    let w: [number, number][];
    if (k === 0) {
      const f = st(u, c === 4 ? -0.004 : -0.005, c === 4 ? 0.014 : 0.01) * (1 - st(near, 0.002, c === 4 ? 0.012 : 0.008));
      const nx = st(u, b.len - soft, b.len + soft);
      w = [[0, 1 - f], [B, f * (1 - nx)], [B + 1, f * nx]];
    } else {
      const pv = 1 - st(u, -soft, soft);
      const nx = k < 2 ? st(u, b.len - soft, b.len + soft) : 0;
      w = [[B - 1, pv], [B, 1 - pv - nx], [Math.min(15, B + 1), nx]];
    }
    for (let i = 0; i < 4; i++) {
      si.push(w[i]?.[0] ?? 0);
      sw.push(Math.max(0, w[i]?.[1] ?? 0));
    }
    const tip = k === 2 ? st(u, 0.002, b.len) : 0;
    const knuckle = Math.exp(-((u / 0.005) ** 2)) * (k > 0 || c < 4 ? 0.6 : 0);
    const blush = Math.max(tip * 0.9, knuckle);
    col.push(1, 1 - 0.11 * blush, 1 - 0.13 * blush);
  }
  // Uñas: un óvalo apenas saliente en el lomo de cada yema (misma malla).
  const oval = new THREE.SphereGeometry(1, 14, 9);
  const op = oval.attributes.position;
  for (const b of bones) {
    if (b.k !== 2) continue;
    const r = (b.r0 + b.r1) / 2;
    const x = new THREE.Vector3().crossVectors(b.y, b.z);
    const at0 = b.a.clone().addScaledVector(b.y, b.len * 0.78).addScaledVector(b.z, -r * 0.74);
    const first = pos.length;
    for (let i = 0; i < op.count; i++) {
      const e = V([op.getX(i), op.getY(i), op.getZ(i)]);
      pos.push(at0.clone().addScaledVector(x, e.x * r * 0.68).addScaledVector(b.y, e.y * r * 0.86).addScaledVector(b.z, e.z * r * 0.32));
      nor.push(x.clone().multiplyScalar(e.x / 0.68).addScaledVector(b.y, e.y / 0.86).addScaledVector(b.z, e.z / 0.32).normalize());
      si.push(1 + b.chain * 3 + 2, 0, 0, 0);
      sw.push(1, 0, 0, 0);
      col.push(1.08, 0.95, 0.93);
    }
    for (const i of Array.from(oval.index!.array)) idx.push(first + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos.flatMap((q) => [q.x, q.y, q.z]), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor.flatMap((q) => [q.x, q.y, q.z]), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx);
  const out = { geo, joints };
  cache.set(key, out);
  return out;
}

/** La izquierda es la derecha espejada (el eje de doblar queda igual: se cierra hacia la palma). */
function mirror(b: HandBase): HandBase {
  const geo = b.geo.clone();
  for (const k of ['position', 'normal']) {
    const at = geo.getAttribute(k);
    for (let i = 0; i < at.count; i++) at.setX(i, -at.getX(i));
  }
  const ix = geo.index!;
  for (let i = 0; i < ix.count; i += 3) {
    const t = ix.getX(i + 1);
    ix.setX(i + 1, ix.getX(i + 2));
    ix.setX(i + 2, t);
  }
  return { geo, joints: b.joints.map((ch) => ch.map((j) => ({ p: new THREE.Vector3(-j.p.x, j.p.y, j.p.z), q: new THREE.Quaternion(j.q.x, -j.q.y, -j.q.z, j.q.w) }))) };
}

/** Formas de la mano: doblez (rad) de cada articulación, de índice a meñique y pulgar; `open` abre el abanico. */
export type HandShape = 'relax' | 'flat' | 'fist' | 'pinch' | 'tray' | 'grab' | 'point';
const SHAPES: Record<HandShape, { f: P3[]; open: number }> = {
  relax: { f: [[0.22, 0.3, 0.2], [0.3, 0.36, 0.22], [0.36, 0.4, 0.25], [0.42, 0.42, 0.25], [0.12, 0.16, 0.15]], open: 1 },
  flat: { f: [[0.02, 0.05, 0.04], [0.02, 0.05, 0.04], [0.02, 0.05, 0.04], [0.02, 0.06, 0.04], [-0.2, 0.05, 0.05]], open: 1.6 },
  fist: { f: [[1.35, 1.55, 0.95], [1.4, 1.6, 0.95], [1.45, 1.6, 0.95], [1.5, 1.55, 0.95], [0.75, 0.75, 0.85]], open: 0.2 },
  // El dedo acusador.
  point: { f: [[0.05, 0.08, 0.05], [1.4, 1.6, 0.95], [1.45, 1.6, 0.95], [1.5, 1.55, 0.95], [0.7, 0.75, 0.8]], open: 0.2 },
  // Con dos dedos, como quien levanta un bicho: índice y mayor contra el pulgar, los otros dos levantados.
  pinch: { f: [[0.86, 0.72, 0.36], [0.9, 0.7, 0.36], [0.34, 0.42, 0.3], [0.1, 0.22, 0.18], [0.42, 0.34, 0.34]], open: 0.45 },
  // Los cuatro dedos por abajo de una bandeja y el pulgar arriba.
  tray: { f: [[0.12, 0.1, 0.06], [0.12, 0.1, 0.06], [0.12, 0.1, 0.06], [0.14, 0.1, 0.06], [0.65, 0.3, 0.1]], open: 0.8 },
  // Agarra algo ancho (la taza, la caja): garra abierta.
  grab: { f: [[0.5, 0.75, 0.5], [0.52, 0.78, 0.5], [0.55, 0.78, 0.5], [0.6, 0.78, 0.5], [0.3, 0.35, 0.3]], open: 0.9 },
};

export interface Hand {
  root: THREE.Group;
  /** Va hacia una forma (`rate` por segundo; sin dt, de golpe). */
  shape(s: HandShape, dt?: number, rate?: number): void;
  /** Entre las yemas del índice, el mayor y el pulgar (mundo): ahí queda lo que agarra con dos dedos. */
  pinch(out: THREE.Vector3): THREE.Vector3;
}

export function createHand(side: number, scale: number, slim: number, skin: THREE.Material): Hand {
  const base = handBase(side, slim);
  const root = new THREE.Group();
  const palm = new THREE.Bone();
  const bones: THREE.Bone[] = [palm];
  const qz = new THREE.Quaternion();
  const qx = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const now = SHAPES.relax.f.map((a) => [...a] as P3);
  let open = 1;
  const pose = (): void =>
    base.joints.forEach((ch, c) =>
      ch.forEach((j, k) => {
        const b = bones[1 + c * 3 + k];
        qx.setFromAxisAngle(X, now[c][k]);
        // El abanico se cierra al cerrar el puño.
        if (k === 0 && c < 4) qx.premultiply(qz.setFromAxisAngle(Z, (side < 0 ? 1 : -1) * CHAINS[c].dir[0] * (1 - open)));
        b.quaternion.copy(j.q).multiply(qx);
      }),
    );
  base.joints.forEach((ch) => {
    let parent: THREE.Object3D = palm;
    for (const j of ch) {
      const b = new THREE.Bone();
      b.position.copy(j.p);
      parent.add(b);
      bones.push(b);
      parent = b;
    }
  });
  now.forEach((a) => a.fill(REST));
  pose();
  const mesh = new THREE.SkinnedMesh(base.geo, skin);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(palm, mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  root.scale.setScalar(scale);
  const tip = new THREE.Vector3();
  const shape = (s: HandShape, dt = 9, rate = 10): void => {
    const k = Math.min(1, dt * rate);
    const S = SHAPES[s];
    now.forEach((a, c) => a.forEach((_, i) => (a[i] += (S.f[c][i] - a[i]) * k)));
    open += (S.open - open) * k;
    pose();
  };
  shape('relax');
  return {
    root,
    shape,
    pinch(out) {
      root.updateWorldMatrix(true, true);
      out.set(0, 0, 0);
      for (const [c, w] of [[0, 0.25], [1, 0.25], [4, 0.5]]) out.addScaledVector(bones[3 + c * 3].localToWorld(tip.set(0, CHAINS[c].len[2], CHAINS[c].r[1] * 0.6)), w);
      return out;
    },
  };
}
