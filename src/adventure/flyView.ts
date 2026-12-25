/** Lo que se ve en EL VUELO (`fly.ts`): el avión que se pliega por sus dobleces, los aros de snack, los obstáculos y la caja del kiosco. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paperTexture } from '../assets/procedural/palitoSelva';
import { ROOM } from '../render/Room';
import { mulberry32, Simplex3 } from '../util/noise';
import { ballY, type FlyWorld, type Paper, type PaperId } from './fly';

const canvasTex = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Servilleta de papel: blanca, con el borde estampado, los dobleces marcados y una mancha de ketchup. */
const napkinTexture = (): THREE.CanvasTexture =>
  canvasTex(512, 512, (x) => {
    x.fillStyle = '#fbf6ec';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = '#7cc4e8';
    x.lineWidth = 7;
    x.strokeRect(26, 26, 460, 460);
    x.lineWidth = 3;
    x.strokeRect(42, 42, 428, 428);
    for (let i = 0; i < 64; i++) {
      const u = (i % 16) * 32 + 16;
      const s = Math.floor(i / 16);
      x.fillStyle = ['#e8604f', '#ffd23f', '#3fb950'][i % 3];
      x.beginPath();
      x.arc(s < 2 ? u : s === 2 ? 13 : 499, s < 2 ? (s ? 499 : 13) : u, 5, 0, 7);
      x.fill();
    }
    x.strokeStyle = '#d9cfbd';
    x.lineWidth = 2;
    for (const v of [170, 341]) {
      x.beginPath();
      x.moveTo(v, 0);
      x.lineTo(v, 512);
      x.moveTo(0, v);
      x.lineTo(512, v);
      x.stroke();
    }
    const rnd = mulberry32(5);
    x.fillStyle = '#c7362acc';
    for (let i = 0; i < 16; i++) {
      x.beginPath();
      x.ellipse(372 + rnd() * 46, 140 + rnd() * 36, 6 + rnd() * 20, 5 + rnd() * 13, rnd() * 3, 0, 7);
      x.fill();
    }
  });

/**
 * El avión: la hoja partida en los 8 pedazos planos que dejan los dobleces (dos por esquina doblada, panza y ala de cada lado).
 * `fold(k)`: 0 hoja lisa · 1 las esquinas dobladas al medio · 2 cerrada como un libro · 3 las alas abiertas. Trompa hacia −Z.
 */
export function foldGeometry(p: Paper): { geo: THREE.BufferGeometry; fold(k: number): void } {
  const W = p.w / 2;
  const L = p.l;
  const b = p.w * 0.15;
  // Pedazos en la hoja: [x, z] con la trompa en z = L; `c` = es esquina (se dobla sobre la diagonal z = L − x).
  const half: { c: boolean; v: [number, number][] }[] = [
    { c: false, v: [[0, 0], [b, 0], [b, L - b], [0, L]] },
    { c: false, v: [[b, 0], [W, 0], [W, L - W], [b, L - b]] },
    { c: true, v: [[0, L], [b, L - b], [W, L - b], [W, L]] },
    { c: true, v: [[b, L - b], [W, L - W], [W, L - b]] },
  ];
  const src: { x: number; z: number; s: number; c: boolean }[] = [];
  for (const s of [-1, 1])
    for (const { c, v } of half)
      for (let i = 1; i + 1 < v.length; i++) for (const [x, z] of s > 0 ? [v[0], v[i], v[i + 1]] : [v[0], v[i + 1], v[i]]) src.push({ x, z, s, c });
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.Float32BufferAttribute(new Float32Array(src.length * 3), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(src.flatMap((q) => [0.5 + (q.s * q.x) / p.w, q.z / L]), 2));
  const sm = THREE.MathUtils.smoothstep;
  const fold = (k: number): void => {
    const corner = sm(k, 0, 1) * Math.PI;
    const close = sm(k, 1, 2) * 1.42;
    const wing = THREE.MathUtils.lerp(close, 0.12, sm(k, 2, 3));
    src.forEach((q, i) => {
      let { x, z } = q;
      let h = 0;
      if (q.c) {
        // Distancia a la diagonal (hacia afuera) y su giro alrededor de ella.
        const d = (x + z - L) / Math.SQRT2;
        const n = (d * (Math.cos(corner) - 1)) / Math.SQRT2;
        x += n;
        z += n;
        h = d * Math.sin(corner) + 0.0006 * sm(k, 0.6, 1);
      }
      const inX = Math.min(x, b);
      const out = Math.max(0, x - b);
      const a = out > 1e-6 ? wing : close;
      pos.setXYZ(i, q.s * (inX * Math.cos(close) + out * Math.cos(wing) - h * Math.sin(a)), inX * Math.sin(close) + out * Math.sin(wing) + h * Math.cos(a), L / 2 - z);
    });
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
  fold(0);
  return { geo, fold };
}
/** Alto de las alas sobre la panza (donde pisa el chizito) con el avión armado. */
export const deckOf = (p: Paper): number => p.w * 0.15 * Math.sin(1.42);

export const paperMaterial = (id: PaperId): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ map: id === 'selva' ? paperTexture() : napkinTexture(), roughness: 0.8, side: THREE.DoubleSide });

export interface FlyView {
  /** `next` = el aro que sigue (late); los de antes ya no están. */
  frame(frame: number, next: number, dt: number): void;
  /** Se comió un aro. */
  eat(i: number): void;
  /** Tapas de la caja: 0 abierta … 1 cerrada. */
  lid(k: number): void;
  /** Los demás aviones: `k` 0 (en la mesa) … 1 (adentro de la caja). */
  family(k: number): void;
  dispose(): void;
}

export function buildFlyView(scene: THREE.Scene, o: FlyWorld): FlyView {
  const root = new THREE.Group();
  root.name = 'vuelo';
  scene.add(root);
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T): T => (bin.push(d), d);
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, to: THREE.Object3D = root): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  const std = (color: string, roughness = 0.7): THREE.MeshStandardMaterial => keep(new THREE.MeshStandardMaterial({ color, roughness }));
  const noise = new Simplex3(31);
  const thread = keep(new THREE.CylinderGeometry(0.0009, 0.0009, 1, 4).translate(0, 0.5, 0));
  const threadMat = std('#fff6e4', 0.9);
  const inside = (x: number, z: number): boolean => Math.abs(x - ROOM.cx) < ROOM.table.halfW && z < ROOM.table.zFront;

  // ── Aros de queso (snack inflado: gordos, desparejos, con polvo naranja), colgados de un hilo. ──
  const ringGeo = keep(new THREE.TorusGeometry(0.15, 0.021, 20, 72));
  {
    const p = ringGeo.getAttribute('position');
    const n = ringGeo.getAttribute('normal');
    const col = new Float32Array(p.count * 3);
    const light = new THREE.Color('#ffc24a');
    const dark = new THREE.Color('#e07a12');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const g = noise.noise(x * 26, y * 26, z * 26) * 0.6 + noise.noise(x * 90, y * 90, z * 90) * 0.4;
      p.setXYZ(i, x + n.getX(i) * g * 0.005, y + n.getY(i) * g * 0.005, z + n.getZ(i) * g * 0.005);
      c.copy(dark).lerp(light, THREE.MathUtils.clamp(0.55 + g * 0.8, 0, 1)).toArray(col, i * 3);
    }
    ringGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ringGeo.computeVertexNormals();
  }
  const rings = o.rings.map((r) => {
    const g = new THREE.Group();
    g.position.set(r.x, r.y, r.z);
    g.rotation.y = -r.yaw;
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, emissive: '#ff9a1f', emissiveIntensity: 0 }));
    mesh(ringGeo, mat, 0, 0, 0, g);
    const t = mesh(thread, threadMat, 0, 0.165, 0, g);
    t.scale.y = (inside(r.x, r.z) ? -0.03 : ROOM.ceilingY) - r.y - 0.165;
    t.castShadow = false;
    root.add(g);
    return { g, mat };
  });

  // ── Globos atados (suben y bajan), con su hilo hasta el piso. ──
  const balloonGeo = keep(new THREE.SphereGeometry(1, 36, 28));
  {
    // Forma de gota: angosta hacia el nudo.
    const p = balloonGeo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = y < 0 ? 1 - 0.22 * y * y : 1;
      p.setXYZ(i, p.getX(i) * k, y * 1.12, p.getZ(i) * k);
    }
    balloonGeo.computeVertexNormals();
  }
  const knot = keep(new THREE.ConeGeometry(0.009, 0.014, 12));
  const COLORS = ['#e8352b', '#2f9fd4', '#f2b01e', '#8a4fd0'];
  const balls = o.solids.flatMap((s, i) => (s.k === 'ball' ? [{ s, i }] : [])).map(({ s }, i) => {
    const g = new THREE.Group();
    const mat = keep(new THREE.MeshPhysicalMaterial({ color: COLORS[i % 4], roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.3 }));
    mesh(balloonGeo, mat, 0, 0, 0, g).scale.setScalar(s.r * 0.94);
    mesh(knot, mat, 0, -s.r * 1.08, 0, g);
    const t = mesh(thread, threadMat, 0, -s.r * 1.08, 0, g);
    root.add(g);
    return { s, g, t };
  });

  // ── Debajo de la mesa: torres de cubos de madera con letras y chicles pegados que cuelgan. ──
  const faces = ['C', 'H', 'I', 'Z', 'T', 'O'].map((ch, i) =>
    std('#ffffff', 0.6).setValues({
      map: keep(
        canvasTex(128, 128, (x) => {
          x.fillStyle = '#e9c48c';
          x.fillRect(0, 0, 128, 128);
          x.strokeStyle = ['#e8352b', '#2f9fd4', '#3fa34d', '#f2a51e', '#8a4fd0', '#e8604f'][i];
          x.lineWidth = 12;
          x.strokeRect(10, 10, 108, 108);
          x.fillStyle = x.strokeStyle;
          x.font = '400 86px "Bagel Fat One", Impact, sans-serif';
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(ch, 64, 70);
        }),
      ),
    }),
  ) as unknown as THREE.Material[];
  const gum = keep(new THREE.MeshPhysicalMaterial({ color: '#ff86b3', roughness: 0.35, clearcoat: 0.6 }));
  let n = 0;
  for (const s of o.solids) {
    if (s.k !== 'cyl') continue;
    if (s.id === 'cubos') {
      const h = (s.y1 - s.y0) / 3;
      const side = s.r * 1.75;
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(keep(new THREE.BoxGeometry(side, h * 0.99, side)), faces.map((_, f) => faces[(f + i + n) % 6]));
        c.position.set(s.x + noise.noise(n, i, 1) * 0.008, s.y0 + h * (i + 0.5), s.z + noise.noise(n, i, 5) * 0.008);
        c.rotation.y = noise.noise(n * 3, i * 2, 9) * 0.5;
        c.castShadow = c.receiveShadow = true;
        root.add(c);
      }
      n++;
    } else if (s.id === 'chicle') {
      // El pegote contra la tabla, el hilo que se afina y la gota.
      const H = s.y1 - s.y0 - 0.03;
      const prof: [number, number][] = [[0, 0], [0.012, 0.004], [0.018, 0.016], [0.013, 0.03], [0.005, 0.06], [0.0035, H * 0.5], [0.005, H * 0.85], [0.016, H - 0.012], [0.034, H - 0.002], [0.03, H]];
      const g = keep(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20));
      mesh(g, gum, s.x, s.y0, s.z);
    }
  }

  // ── La caja del kiosco: cartón, acostada, con la boca hacia la mesa y las cuatro tapas abiertas. ──
  const B = o.box;
  const F = ROOM.floorY;
  const kraft = std('#cfbea6', 0.95);
  const kraftIn = std('#b9a88f', 0.95);
  const sign = keep(
    canvasTex(1024, 512, (x) => {
      x.fillStyle = '#ddccb2';
      x.fillRect(0, 0, 1024, 512);
      x.textAlign = 'center';
      x.fillStyle = '#d8281e';
      x.font = '400 210px "Bagel Fat One", Impact, sans-serif';
      x.fillText('KIOSCO', 512, 230);
      x.fillStyle = '#5a3414';
      x.font = '800 62px "Baloo 2", sans-serif';
      x.fillText('DEVOLUCIÓN · CHIZITOS', 512, 330);
      x.font = '800 44px "Baloo 2", sans-serif';
      x.fillText('motivo: “acá comemos sano”', 512, 400);
      x.strokeStyle = '#d8281e';
      x.lineWidth = 10;
      x.strokeRect(24, 24, 976, 464);
    }),
  );
  const t = 0.006;
  const crate = new THREE.Group();
  crate.position.set(B.x, F, B.z);
  root.add(crate);
  const panel = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = kraft): THREE.Mesh => mesh(keep(new THREE.BoxGeometry(w, h, d)), m, x, y, z, crate);
  panel(t, B.h, B.d, -B.w / 2, B.h / 2, B.d / 2);
  panel(t, B.h, B.d, B.w / 2, B.h / 2, B.d / 2);
  panel(B.w, t, B.d, 0, B.h, B.d / 2);
  panel(B.w, t, B.d, 0, t / 2, B.d / 2, kraftIn);
  panel(B.w, B.h, t, 0, B.h / 2, B.d, kraftIn);
  // Tapas: giran en su canto. [bisagra x, y, eje, ancho, alto, signo]
  const flaps: { g: THREE.Group; axis: 'x' | 'y'; s: number }[] = [];
  const flap = (x: number, y: number, axis: 'x' | 'y', w: number, h: number, ox: number, oy: number, s: number, m: THREE.Material = kraft): void => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    crate.add(g);
    mesh(keep(new THREE.BoxGeometry(w, h, t * 0.7)), m, ox, oy, 0, g);
    flaps.push({ g, axis, s });
  };
  flap(-B.w / 2, B.h / 2, 'y', B.w / 2, B.h, B.w / 4, 0, 1);
  flap(B.w / 2, B.h / 2, 'y', B.w / 2, B.h, -B.w / 4, 0, -1);
  flap(0, B.h, 'x', B.w, B.h / 2, 0, -B.h / 4, 1);
  flap(0, t, 'x', B.w, B.h / 2, 0, B.h / 4, -1);
  // El cartel: parado arriba de la caja (se lee desde que se sale de abajo del mantel).
  const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.44, 0.22)), keep(new THREE.MeshStandardMaterial({ map: sign, roughness: 0.9, side: THREE.DoubleSide })));
  board.position.set(0, B.h + 0.11, 0.012);
  board.rotation.set(-0.1, Math.PI, 0);
  board.castShadow = true;
  crate.add(board);
  const lid = (k: number): void => {
    for (const f of flaps) f.g.rotation[f.axis] = f.s * THREE.MathUtils.lerp(f.axis === 'y' ? 2.5 : f.s > 0 ? 2.2 : 1.57, 0, k);
  };
  lid(0);

  // ── La familia: todos los demás chizitos, cada uno en su avioncito (dos mallas instanciadas). ──
  const N = 26;
  const mini: Paper = { ...o.paper, w: 0.075, l: 0.09 };
  const fg = foldGeometry(mini);
  fg.fold(3);
  keep(fg.geo);
  const planes = new THREE.InstancedMesh(fg.geo, std('#ffffff', 0.8).setValues({ side: THREE.DoubleSide }) as unknown as THREE.Material, N);
  const eye = (x: number): THREE.BufferGeometry => new THREE.SphereGeometry(0.0022, 8, 6).translate(x, 0.012, -0.0095);
  const bodyG = keep(new THREE.CapsuleGeometry(0.0095, 0.024, 6, 14));
  const eyesG = keep(mergeGeometries([eye(-0.004), eye(0.004)]));
  const bodies = new THREE.InstancedMesh(bodyG, std('#f6cb43', 0.85), N);
  const eyes = new THREE.InstancedMesh(eyesG, std('#c0301f', 0.4), N);
  const rnd = mulberry32(77);
  const kin = Array.from({ length: N }, (_, i) => {
    planes.setColorAt(i, new THREE.Color(['#fffaf0', '#f7c9d6', '#ffe08a', '#b9e3f5', '#c9ecb4'][i % 5]));
    return { x: B.x + (rnd() - 0.5) * 2.6, y: 0.1 + rnd() * 0.25, z: 0.1 + rnd() * 0.2, late: rnd() * 0.55, tx: (rnd() - 0.5) * 0.38, ty: 0.012 + i * 0.0022, tz: 0.1 + rnd() * 0.26, ph: rnd() * 6 };
  });
  for (const m of [planes, bodies, eyes]) {
    m.castShadow = true;
    m.visible = false;
    m.frustumCulled = false;
    root.add(m);
  }
  const at = (q: (typeof kin)[number], k: number, out: THREE.Vector3): THREE.Vector3 => {
    // De la mesa hacia el frente de la habitación y de vuelta… en picada hasta la boca de la caja.
    const s = THREE.MathUtils.smoothstep(k, 0, 1);
    return out.set(THREE.MathUtils.lerp(q.x, B.x + q.tx, s) + Math.sin(k * 9 + q.ph) * 0.04 * (1 - k), THREE.MathUtils.lerp(q.y, F + q.ty, s * s) + Math.sin(k * 7 + q.ph) * 0.03 * (1 - k), THREE.MathUtils.lerp(q.z, B.z + q.tz, k));
  };
  const M = new THREE.Matrix4();
  const a = new THREE.Vector3();
  const c = new THREE.Vector3();
  const d = new THREE.Object3D();
  const family = (k: number): void => {
    const on = k > 0;
    planes.visible = bodies.visible = eyes.visible = on;
    if (!on) return;
    kin.forEach((q, i) => {
      const u = THREE.MathUtils.clamp((k * 1.55 - q.late) / 1, 0, 1);
      at(q, u, a);
      at(q, Math.min(1.02, u + 0.02), c);
      d.position.copy(a);
      d.up.set(Math.sin(u * 9 + q.ph) * 0.4, 1, 0);
      if (u < 1) d.lookAt(a.clone().multiplyScalar(2).sub(c)); // la trompa es −Z
      else d.rotation.set(0.1 * Math.sin(q.ph), q.ph, 0.3 * Math.sin(q.ph * 5)); // amontonados en la caja
      d.updateMatrix();
      planes.setMatrixAt(i, d.matrix);
      M.copy(d.matrix).multiply(new THREE.Matrix4().makeTranslation(0, 0.034, 0.012));
      bodies.setMatrixAt(i, M);
      eyes.setMatrixAt(i, M);
    });
    for (const m of [planes, bodies, eyes]) m.instanceMatrix.needsUpdate = true;
  };

  return {
    frame(frame, next, dt) {
      void dt;
      rings.forEach(({ g, mat }, i) => {
        const hot = i === next;
        g.visible = i >= next;
        g.rotation.z = Math.sin(frame * 0.02 + i) * 0.05;
        g.scale.setScalar(hot ? 1 + 0.04 * Math.sin(frame * 0.12) : 0.96);
        mat.emissiveIntensity = hot ? 0.45 + 0.25 * Math.sin(frame * 0.12) : 0;
      });
      for (const { s, g, t: line } of balls) {
        const y = ballY(s, frame);
        g.position.set(s.x, y, s.z);
        g.rotation.z = Math.sin(frame * 0.013 + s.ph) * 0.06;
        line.scale.y = -(y - s.r * 1.08 - F);
      }
    },
    eat(i) {
      rings[i].g.visible = false;
    },
    lid,
    family,
    dispose() {
      root.removeFromParent();
      for (const m of [planes, bodies, eyes]) m.dispose();
      for (const b of bin) b.dispose();
    },
  };
}
