/**
 * LAS PRESAS DE LA TORTA, dibujadas (motor: `climb.ts`): almendras, arándanos (tiemblan y se caen), rodajas de banana (rebotan), ramitas
 * de canela y obleas (se rajan y se parten). Cada una pegada con un copete de yogur, para que se lea sobre la miga. El aro marca a cuál
 * va la mano; el dorado, a cuál llega SALTANDO.
 */
import * as THREE from 'three';
import { CLIMB, tierAt, type ClimbState, type ClimbWorld, type HoldKind } from './climb';

export interface HoldsView {
  /** Centro de la presa (mundo): ahí va la punta de la mano. */
  at(i: number, a?: number): THREE.Vector3;
  update(s: ClimbState, dt: number): void;
  /** La banana `i` rebotó. */
  boing(i: number): void;
  dispose(): void;
}

const crackG = new THREE.BoxGeometry(1, 0.0006, 0.0011);
type Small = Exclude<HoldKind, 'oblea' | 'cima'>;

export function buildHolds(scene: THREE.Scene, w: ClimbWorld): HoldsView {
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (bin.push(x), x);
  const root = new THREE.Group();
  scene.add(root);
  const out = (a: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const wall = (a: number, h: number, o: number): THREE.Vector3 => {
    const T = w.tiers[tierAt(w, h - 0.002)];
    return new THREE.Vector3(T.x + Math.cos(a) * (T.r + o), h, T.z + Math.sin(a) * (T.r + o));
  };
  // Geometrías en el marco de la pared: +Z hacia afuera, +Y arriba.
  const look: Record<Small, { g: THREE.BufferGeometry; m: THREE.Material; o: number }> = {
    almendra: { g: keep(new THREE.SphereGeometry(0.0085, 18, 12).scale(1.55, 0.85, 1)), m: keep(new THREE.MeshStandardMaterial({ color: '#a9612c', roughness: 0.62 })), o: 0.004 },
    arandano: { g: keep(new THREE.SphereGeometry(0.0105, 20, 14)), m: keep(new THREE.MeshPhysicalMaterial({ color: '#2f3f8f', roughness: 0.5, sheen: 0.9, sheenColor: new THREE.Color('#a9b6ea') })), o: 0.006 },
    banana: { g: keep(new THREE.CylinderGeometry(0.0175, 0.0175, 0.008, 28).rotateX(Math.PI / 2)), m: keep(new THREE.MeshStandardMaterial({ color: '#f7df82', roughness: 0.5 })), o: 0.005 },
    palito: { g: keep(new THREE.CylinderGeometry(0.0042, 0.0046, 0.05, 14).rotateX(Math.PI / 2)), m: keep(new THREE.MeshStandardMaterial({ color: '#7c3f1c', roughness: 0.8 })), o: 0.012 },
  };
  const dabG = keep(new THREE.SphereGeometry(0.014, 18, 10).scale(1.25, 1, 0.3));
  const dabM = keep(new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: 0.4, clearcoat: 0.3 }));
  const small = w.holds.map((h, i) => ({ h, i })).filter(({ h }) => h.kind !== 'oblea' && h.kind !== 'cima');
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const Z = new THREE.Vector3(0, 0, 1);
  const dabs = new THREE.InstancedMesh(dabG, dabM, small.length);
  small.forEach(({ h }, j) => dabs.setMatrixAt(j, m4.compose(wall(h.a, h.h, -0.001), q.setFromUnitVectors(Z, out(h.a)), one.setScalar(h.kind === 'banana' ? 1.35 : 1))));
  one.setScalar(1);
  root.add(dabs);
  const slot = new Map<number, { im: THREE.InstancedMesh; j: number }>();
  for (const kind of Object.keys(look) as Small[]) {
    const list = small.filter(({ h }) => h.kind === kind);
    const im = new THREE.InstancedMesh(look[kind].g, look[kind].m, Math.max(1, list.length));
    im.count = list.length;
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    list.forEach(({ i }, j) => slot.set(i, { im, j }));
    root.add(im);
  }
  dabs.frustumCulled = false;
  dabs.receiveShadow = true;
  /** Cómo está cada presa: cuánto cayó, aplaste de la banana. */
  const st = w.holds.map(() => ({ y: 0, v: 0, sq: 0 }));
  const put = (i: number, shake = 0): void => {
    const sl = slot.get(i);
    const h = w.holds[i];
    if (!sl) return;
    const p = wall(h.a, h.h, look[h.kind as Small].o + Math.min(0.03, st[i].y * 0.25));
    p.y -= st[i].y;
    p.x += shake * Math.sin(i + performance.now() * 0.09) * 0.0011;
    p.y += shake * Math.cos(performance.now() * 0.11) * 0.0008;
    const sq = st[i].sq;
    sl.im.setMatrixAt(sl.j, m4.compose(p, q.setFromUnitVectors(Z, out(h.a)), one.set(1 + sq * 0.25, 1 - sq * 0.45, 1)));
    sl.im.instanceMatrix.needsUpdate = true;
  };
  small.forEach(({ i }) => put(i));
  // ── Obleas: un arco que sale de la pared, con cuadritos; dos rajas que aparecen y dos mitades que caen. ──
  const waferC = document.createElement('canvas');
  waferC.width = waferC.height = 128;
  const x = waferC.getContext('2d')!;
  x.fillStyle = '#e8bd72';
  x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#c08c3e';
  x.lineWidth = 7;
  for (let i = 0; i <= 4; i++) {
    x.strokeRect(i * 32 - 16, -10, 32, 160);
    x.strokeRect(-10, i * 32 - 16, 160, 32);
  }
  const waferT = keep(new THREE.CanvasTexture(waferC));
  waferT.colorSpace = THREE.SRGBColorSpace;
  waferT.wrapS = waferT.wrapT = THREE.RepeatWrapping;
  waferT.repeat.set(28, 28);
  const waferM = keep(new THREE.MeshStandardMaterial({ map: waferT, roughness: 0.75 }));
  const crackM = keep(new THREE.MeshBasicMaterial({ color: '#4a2508' }));
  const half = CLIMB.shelfHalf + 0.07;
  const shelves = w.shelves.map((k) => {
    const T = w.tiers[k.tier];
    const g = new THREE.Group();
    g.position.set(T.x, k.h, T.z);
    g.rotation.y = -k.a;
    const halves = [-1, 1].map((sd) => {
      const s = new THREE.Shape();
      const r0 = T.r - 0.01;
      const r1 = T.r + 0.034;
      const a0 = sd < 0 ? -half : 0;
      const a1 = sd < 0 ? 0 : half;
      s.absarc(0, 0, r1, a0, a1, false);
      s.absarc(0, 0, r0, a1, a0, true);
      const m = new THREE.Mesh(keep(new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 2, curveSegments: 14 }).rotateX(Math.PI / 2)), waferM);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      g.add(m);
      return m;
    });
    // Rajas: zigzags finitos sobre la oblea.
    const cracks = [0.06, -0.12].map((a0, n) => {
      const c = new THREE.Group();
      let r = T.r + 0.001;
      let a = a0;
      for (let i = 0; i < 6; i++) {
        const r2 = r + 0.0056;
        const a2 = a0 + (i % 2 ? 0.014 : -0.012) * (n ? 1 : -1);
        const p = new THREE.Vector3(Math.cos(a) * r, 0.0014, -Math.sin(a) * r);
        const p2 = new THREE.Vector3(Math.cos(a2) * r2, 0.0014, -Math.sin(a2) * r2);
        const seg = new THREE.Mesh(crackG, crackM);
        seg.position.copy(p).lerp(p2, 0.5);
        seg.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), p2.clone().sub(p).normalize());
        seg.scale.x = p.distanceTo(p2) * 1.15;
        c.add(seg);
        r = r2;
        a = a2;
      }
      g.add(c);
      return c;
    });
    root.add(g);
    return { g, halves, cracks, v: 0, y: 0 };
  });
  // ── El aro: la próxima presa (blanco) o a la que se llega saltando (dorado). ──
  const ringM = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.0155, 0.019, 40)), ringM);
  ring.frustumCulled = false;
  ring.renderOrder = 5;
  root.add(ring);
  let t = 0;
  let last = -1;
  const at = (i: number, a?: number): THREE.Vector3 => {
    const h = w.holds[i];
    // Los bordes (oblea y cima) se agarran donde esté; las demás, en la fruta misma.
    if (h.kind === 'cima') return wall(a ?? h.a, h.h, -0.006);
    if (h.kind === 'oblea') return wall(a ?? h.a, h.h, 0.03);
    return wall(h.a, h.h, look[h.kind].o + (h.kind === 'palito' ? 0.012 : 0.004)).add(new THREE.Vector3(0, h.kind === 'palito' ? 0.003 : 0.004, 0));
  };
  return {
    at,
    boing: (i) => void (st[i].sq = 1),
    update(s, dt) {
      t += dt;
      for (const { h, i } of small) {
        const b = st[i];
        if (h.kind === 'arandano') {
          if (s.gone[i]) {
            b.v += 2.4 * dt;
            b.y += b.v * dt;
            put(i);
          } else if (s.loose[i] !== undefined) put(i, Math.min(1, (s.frame - s.loose[i]) / 30));
          else if (b.y) {
            b.y = b.v = 0;
            put(i);
          }
        } else if (b.sq > 0.01) {
          b.sq *= Math.exp(-dt * 7);
          const k = b.sq;
          b.sq = k * Math.cos(t * 30);
          put(i);
          b.sq = k;
        }
      }
      shelves.forEach((k, i) => {
        const n = s.cracks[i];
        k.cracks.forEach((c, j) => (c.visible = n > j && n < CLIMB.cracks));
        if (n >= CLIMB.cracks) {
          k.v += 1.8 * dt;
          k.y += k.v * dt;
        } else k.v = k.y = 0;
        k.halves.forEach((m, j) => {
          m.visible = k.y < 1.4;
          m.position.y = -k.y;
          m.rotation.z = -Math.min(1.2, k.y * 3) * (j ? 1 : 0.7);
        });
      });
      const go = s.phase === 'climb' && !s.mv ? (s.target >= 0 ? s.target : s.leap) : -1;
      const leap = go >= 0 && go === s.leap;
      if (go >= 0) {
        const h = w.holds[go];
        ring.position.copy(at(go, s.a)).addScaledVector(out(h.a), 0.012);
        ring.quaternion.setFromUnitVectors(Z, out(h.kind === 'oblea' || h.kind === 'cima' ? s.a : h.a));
        ringM.color.set(leap ? '#ffd23f' : '#ffffff');
      }
      if (go !== last) ringM.opacity = 0;
      last = go;
      ringM.opacity += ((go >= 0 ? 0.95 : 0) - ringM.opacity) * Math.min(1, dt * 14);
      ring.scale.setScalar((leap ? 1.2 : 1) + 0.12 * Math.sin(t * 9));
    },
    dispose() {
      root.removeFromParent();
      root.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose());
      bin.forEach((b) => b.dispose());
    },
  };
}
