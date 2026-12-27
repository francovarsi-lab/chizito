import * as THREE from 'three';

/**
 * Montones de snacks que se ven APOYADOS de verdad: un mapa de alturas (cada 0,8 mm) dice hasta dónde llega lo que ya hay. `rest`
 * apoya una pieza sin atravesar nada y `shade` hornea en los colores por vértice la sombra que se hacen entre ellas (gratis al dibujar).
 */
const CELL = 0.0008;

export class PileMap {
  private readonly n: number;
  private readonly h: Float32Array;

  constructor(private readonly half: number, floor: (rho: number) => number) {
    this.n = Math.ceil((2 * half) / CELL);
    this.h = new Float32Array(this.n * this.n);
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) this.h[j * this.n + i] = floor(Math.hypot((i + 0.5) * CELL - half, (j + 0.5) * CELL - half));
  }

  private at(x: number, z: number): number {
    const i = Math.floor((x + this.half) / CELL);
    const j = Math.floor((z + this.half) / CELL);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : this.h[j * this.n + i];
  }

  /** Recorre las celdas que tapa cada triángulo del objeto (en el marco del montón) con su altura ahí. */
  private raster(o: THREE.Object3D, cell: (k: number, y: number) => void): void {
    o.updateWorldMatrix(true, true);
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.getAttribute('position');
      const idx = m.geometry.index;
      const count = idx ? idx.count : pos.count;
      for (let t = 0; t < count; t += 3) {
        v.forEach((p, k) => p.fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k).applyMatrix4(m.matrixWorld));
        const [a, b, c2] = v;
        const x = v.map((p) => (p.x + this.half) / CELL - 0.5);
        const z = v.map((p) => (p.z + this.half) / CELL - 0.5);
        const det = (z[1] - z[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (z[0] - z[2]);
        // Triángulo de canto (sin área vista de arriba): alcanza con sus vértices.
        if (Math.abs(det) < 1e-4) {
          v.forEach((p, k) => {
            const i = Math.round(x[k]);
            const j = Math.round(z[k]);
            if (i >= 0 && j >= 0 && i < this.n && j < this.n) cell(j * this.n + i, p.y);
          });
          continue;
        }
        const E = 0.08; // un poco más que el triángulo: sin rendijas entre celdas
        for (let j = Math.max(0, Math.floor(Math.min(...z))); j <= Math.min(this.n - 1, Math.ceil(Math.max(...z))); j++)
          for (let i = Math.max(0, Math.floor(Math.min(...x))); i <= Math.min(this.n - 1, Math.ceil(Math.max(...x))); i++) {
            const u = ((z[1] - z[2]) * (i - x[2]) + (x[2] - x[1]) * (j - z[2])) / det;
            const w = ((z[2] - z[0]) * (i - x[2]) + (x[0] - x[2]) * (j - z[2])) / det;
            if (u < -E || w < -E || u + w > 1 + E) continue;
            cell(j * this.n + i, u * a.y + w * b.y + (1 - u - w) * c2.y);
          }
      }
    });
  }

  /** Cuánto hay que subir (o bajar) la pieza para que apoye. Con `soft` se hunde un pelo en lo que toca (si no, quedan torres en el aire). */
  rest(o: THREE.Object3D, soft = 0.04): number {
    const gap: number[] = [];
    this.raster(o, (k, y) => gap.push(this.h[k] - y));
    gap.sort((a, b) => a - b);
    return gap[Math.floor((gap.length - 1) * (1 - soft))] ?? 0;
  }
  add(o: THREE.Object3D): void {
    this.raster(o, (k, y) => (this.h[k] = Math.max(this.h[k], y)));
  }

  /** Oscurece los vértices según cuánto cielo les tapa el montón (del lado al que miran). Lo tapado queda más cálido, no gris. */
  shade(o: THREE.Object3D, depth = 0.5): void {
    o.updateWorldMatrix(true, true);
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    const DIRS = 10;
    const STEPS = [0.0016, 0.0035, 0.007, 0.013];
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const pos = m.geometry.getAttribute('position');
      const nor = m.geometry.getAttribute('normal');
      nm.getNormalMatrix(m.matrixWorld);
      let col = m.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      const mat = m.material as THREE.MeshPhysicalMaterial;
      if (mat.transparent || mat.transmission > 0) return; // vidrio y papel film: sin sombra adentro
      if (!mat.vertexColors) {
        col = undefined; // si traía colores no se usaban: se pisan
        m.material = mat.clone();
        (m.material as THREE.MeshStandardMaterial).vertexColors = true;
      }
      if (!col) m.geometry.setAttribute('color', (col = new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3)));
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        let open = 0;
        let all = 0;
        for (let d = 0; d < DIRS; d++) {
          const a = ((d + 0.5) / DIRS) * Math.PI * 2;
          const w = Math.max(0, n.x * Math.cos(a) + n.z * Math.sin(a) + Math.max(0, n.y) * 0.8);
          if (!w) continue;
          let top = 0;
          for (const s of STEPS) top = Math.max(top, (this.at(p.x + Math.cos(a) * s, p.z + Math.sin(a) * s) - p.y - 0.0006) / s);
          all += w;
          open += w / Math.sqrt(1 + top * top);
        }
        // La cara de abajo ve la mesa: penumbra pareja.
        const k = 1 - depth * (1 - (all ? open / all : 0.45));
        col.setXYZ(i, col.getX(i) * k, col.getY(i) * k ** 1.18, col.getZ(i) * k ** 1.3);
      }
    });
  }
}
