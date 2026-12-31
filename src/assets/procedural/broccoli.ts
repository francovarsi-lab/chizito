import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, Simplex3 } from '../../util/noise';

/**
 * Un BRÓCOLI de comer (≈ 5 cm, parado en y = 0, +Z = frente): la misma verdura que el rival de la pelea, pero sin alma. Con
 * `eyes`, dos ojitos de muñeco hechos de verdura (rodaja de rabanito + arveja seca) que miran a la nada; nunca cejas ni boca.
 * Una sola malla con color por vértice (`broccoliMaterial`).
 */
const noise = new Simplex3(11);
const DARK = new THREE.Color('#1f4a16');
const MID = new THREE.Color('#3f8128');
const TIP = new THREE.Color('#79b04a');
const STALK = new THREE.Color('#a9cf78');
const PALE = new THREE.Color('#dcebb8');

export function broccoliGeometry(seed: number, eyes: boolean, detail = 3): THREE.BufferGeometry {
  const rnd = mulberry32(seed * 977 + 5);
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const p = new THREE.Vector3();
  /** Suma una pieza ya deformada, pintada con `f(posición, i)`. */
  const add = (g0: THREE.BufferGeometry, f: (i: number) => void): void => {
    const g = g0;
    g.deleteAttribute('uv');
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      f(i);
      c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  };
  // Tallo: se abre arriba hacia las ramas; el corte de abajo, más claro.
  const R = 0.0074 + rnd() * 0.0012;
  const stalk = new THREE.CylinderGeometry(R * 1.75, R, 0.03, 14, 5).translate(0, 0.015, 0);
  const sp = stalk.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i) / 0.03;
    const k = THREE.MathUtils.lerp(1, 1.75, y);
    const s = THREE.MathUtils.lerp(1, 1.75, y ** 3) / k;
    sp.setXYZ(i, sp.getX(i) * s, sp.getY(i), sp.getZ(i) * s);
  }
  stalk.computeVertexNormals();
  add(stalk, () => {
    c.copy(STALK).lerp(PALE, p.y < 0.0005 ? 0.8 : 0.25 * (0.5 + 0.5 * Math.sin(Math.atan2(p.z, p.x) * 9)));
    c.lerp(MID, 0.45 * THREE.MathUtils.smoothstep(p.y, 0.018, 0.03));
  });
  // Copa: racimos granulados, oscuros en los huecos y claros en las puntas.
  const n = 13;
  for (let i = 0; i < n; i++) {
    const ring = i < 7 ? 0 : i < 12 ? 1 : 2;
    const a = i * 2.4 + rnd() * 0.5;
    const r = [0.0155, 0.0085, 0][ring];
    const size = 0.0088 + rnd() * 0.002 + ring * 0.0008;
    // Soldada (si no, cada cara sale plana, como un cristal).
    const ico = new THREE.IcosahedronGeometry(1, detail);
    ico.deleteAttribute('normal');
    ico.deleteAttribute('uv');
    const g = mergeVertices(ico, 1e-4);
    const pos = g.attributes.position;
    const h = new Float32Array(pos.count);
    for (let v = 0; v < pos.count; v++) {
      p.fromBufferAttribute(pos, v);
      h[v] = (1 - Math.abs(noise.noise(p.x * 3 + i * 7 + seed, p.y * 3, p.z * 3))) ** 2;
      const k = size * (0.84 + 0.26 * h[v]);
      pos.setXYZ(v, p.x * k, p.y * k * (p.y < 0 ? 0.7 : 0.95), p.z * k);
    }
    g.translate(Math.cos(a) * r, 0.0325 + ring * 0.0058 + rnd() * 0.002, Math.sin(a) * r);
    g.computeVertexNormals();
    add(g, (v) => c.copy(DARK).lerp(MID, h[v]).lerp(TIP, h[v] ** 3 * 0.7 * THREE.MathUtils.smoothstep(p.y, 0.026, 0.045)));
  }
  if (eyes) {
    // Cada ojo mira para su lado, un poco caído: no miran a nadie.
    const gaze = (rnd() - 0.5) * 0.0016;
    for (const s of [-1, 1]) {
      const at = new THREE.Vector3(s * 0.0046, 0.0165 + rnd() * 0.0012, R * 1.08);
      const lay = (r: number, th: number, dx: number, dy: number, dz: number, hex: string): void => {
        const g = new THREE.SphereGeometry(1, 16, 8).scale(r, r, th).translate(at.x + dx, at.y + dy, at.z + dz);
        add(g, () => c.set(hex));
      };
      lay(0.0043, 0.0011, 0, 0, 0, '#d8437a');
      lay(0.0038, 0.0011, 0, 0, 0.0004, '#fdf6f2');
      lay(0.0017, 0.0008, gaze + s * 0.0009, -0.0004, 0.0013, '#2b2a1c');
    }
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((q) => q.dispose());
  return g;
}

export const broccoliMaterial = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });

/** Tres o cuatro brócolis TIRADOS uno sobre otro, como muñecos olvidados (para un plato de `radius`). Una sola malla. */
export function broccoliPile(seed: number, radius: number, detail = 3): THREE.BufferGeometry {
  const rnd = mulberry32(seed * 131 + 3);
  const n = 3 + Math.floor(rnd() * 2);
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const g = broccoliGeometry(seed * 10 + i, rnd() < 0.7, detail);
    // Acostado boca arriba (los ojos al techo) o de costado; la copa apoya sobre el plato.
    const roll = (rnd() - 0.5) * 1.7;
    const top = i === n - 1 && n > 3;
    const m = new THREE.Matrix4()
      .makeRotationY((i / n) * Math.PI * 2 + rnd() * 0.9)
      .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.28))
      .multiply(new THREE.Matrix4().makeRotationY(roll));
    g.applyMatrix4(m);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const a = (i / n) * Math.PI * 2 + rnd() * 0.6;
    const d = top ? 0 : radius * 0.42;
    g.translate(Math.cos(a) * d - (b.min.x + b.max.x) / 2, (top ? 0.017 : 0) - b.min.y, Math.sin(a) * d - (b.min.z + b.max.z) / 2);
    all.push(g);
  }
  const g = mergeGeometries(all)!;
  all.forEach((q) => q.dispose());
  return g;
}
