/**
 * LA BAJADA dibujada: la mitad de la torta que mira al bowl se ablanda y se viene abajo SOBRE SÍ MISMA: es LA MISMA MASA. Cada punto de
 * la lengua (`slope.ts`) sale de un punto del costado de la torta y viaja hasta su lugar, con sus capas de bizcochuelo y yogur, que se
 * estiran con él, y sus frutas, que bajan clavadas. La otra mitad queda firme, con el corte a la vista. `melt(k)`: 0 = la torta entera,
 * 1 = la montaña. También dibuja los esquíes, la huella y las salpicaduras.
 */
import * as THREE from 'three';
import type { Tier } from './climb';
import { rockW, SLOPE, type RockKind, type Slope, type SlopeState } from './slope';

export interface SlopeView {
  /** 0 = la torta entera, 1 = media torta hecha montaña. */
  melt(k: number): void;
  /** Un cuadro de la bajada: frutas que ruedan, huella y salpicadura (`spray` 0…1). */
  frame(dt: number, p: SlopeState, spray: number): void;
  /** Un golpe de yogur en el aire (caer, chocar). */
  splash(at: THREE.Vector3, n: number, v: number): void;
  /** Punto del terreno (mundo) y su normal. */
  point(s: number, w: number, out?: THREE.Vector3): THREE.Vector3;
  normal(s: number, w: number): THREE.Vector3;
  /** Los esquíes (dos láminas de almendra): `on` 0 = clavados en el yogur de la cima, 1 = en los pies. */
  skis(feet: THREE.Vector3[], dir: THREE.Vector3, up: THREE.Vector3, on?: number): void;
  /** Dónde están clavados (mundo). */
  rack: THREE.Vector3;
  dispose(): void;
}

/** Filas a lo largo y columnas: 9 de faldón, 25 de lengua, 9 de faldón. */
const NS = 230;
const COLS: [number, number][] = [
  ...Array.from({ length: 9 }, (_, i): [number, number] => [-1, 1 - i / 9]),
  ...Array.from({ length: 25 }, (_, i): [number, number] => [-1 + i / 12, 0]),
  ...Array.from({ length: 9 }, (_, i): [number, number] => [1, (i + 1) / 9]),
];
/** La lengua dibujada es un poco más ancha que la que se pisa (el borde levantado). */
const WIDE = 1.12;

export function buildSlopeView(scene: THREE.Scene, o: Slope, cake: THREE.Object3D): SlopeView {
  const root = new THREE.Group();
  root.name = 'montana';
  scene.add(root);
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (bin.push(x), x);
  const crumb = (cake.children.map((c) => (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined).find((m) => m?.map)?.map ?? null) as THREE.Texture | null;
  const smooth = THREE.MathUtils.smoothstep;
  const lerp = THREE.MathUtils.lerp;
  const tiers = cake.userData.tiers as Tier[];
  const [nx, nz] = o.dir;
  const [rx, rz] = o.right;
  const [cx, cz] = o.center;

  const point = (s: number, w: number, out = new THREE.Vector3()): THREE.Vector3 => out.set(...o.at(s, w));
  const normal = (s: number, w: number): THREE.Vector3 => new THREE.Vector3(...o.normal(s, w));

  // ── De dónde sale cada punto: `f` = a lo largo (0 cima … 1 pie de la torta), `a` = para qué lado mira (rad, 0 = hacia el bowl). ──
  const source = (f: number, a: number, out = new THREE.Vector3()): THREE.Vector3 => {
    const cap = 0.05;
    const y = f < cap ? o.top : o.top * (1 - (f - cap) / (1 - cap));
    const T = tiers.find((q) => y <= q.top + 1e-6) ?? tiers[tiers.length - 1];
    const r = T.r * Math.min(1, f / cap);
    return out.set(T.x + (nx * Math.cos(a) + rx * Math.sin(a)) * r, y, T.z + (nz * Math.cos(a) + rz * Math.sin(a)) * r);
  };
  /** Cuánto viajó lo que está en `f` cuando va `k`: primero cede la base y se abre; lo de arriba baja después. */
  const gone = (f: number, k: number): number => smooth(k * 1.55 - 0.55 * (1 - f), 0, 1);
  const lump = (x: number, y: number, z: number): number => Math.sin(x * 61 + y * 23) * Math.sin(z * 57 - y * 31) * 0.6 + Math.sin(x * 140 + z * 90) * Math.sin(y * 120) * 0.4;

  const NC = COLS.length;
  const rest = new Float32Array((NS + 1) * NC * 3);
  const from = new Float32Array(rest.length);
  const orig = new Float32Array((NS + 1) * NC * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i <= NS; i++) {
    const f = i / NS;
    const s = f * o.len;
    // Pegado a la torta, el faldón baja con su mismo ancho; más adelante la masa se abre como una pirámide.
    const spread = 0.12 + 0.24 * smooth(s, 0.05, 0.5);
    for (let j = 0; j < NC; j++) {
      const [x, d] = COLS[j];
      const ang = (j / (NC - 1) - 0.5) * Math.PI;
      point(s, x * o.half(s) * WIDE, v);
      if (d) {
        const n = lump(v.x, v.y * (1 - d), v.z) * 0.009 * Math.min(1, d * 3) * Math.min(1, v.y * 8);
        const out = spread * v.y * d ** 0.92 + n + 0.006 * d;
        v.x += rx * Math.sign(x) * out + nx * n;
        v.z += rz * Math.sign(x) * out + nz * n;
        v.y *= (1 - d) ** 1.12;
        if (d === 1) v.y = -0.002;
      }
      const at = (i * NC + j) * 3;
      v.toArray(rest, at);
      source(f, ang, v).toArray(from, at);
      orig.set([ang, v.y], (i * NC + j) * 2);
    }
  }
  const index = (rows: number, cols: number): number[] => {
    const idx: number[] = [];
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
      }
    return idx;
  };
  const massG = keep(new THREE.BufferGeometry());
  const massP = new THREE.BufferAttribute(from.slice(), 3);
  massG.setAttribute('position', massP);
  massG.setAttribute('aFrom', new THREE.BufferAttribute(orig, 2));
  massG.setIndex(index(NS, NC));

  // ── La mitad FIRME: el corte de la torta a la vista. ──
  const RC = tiers.length * 6;
  const cutG = keep(new THREE.BufferGeometry());
  {
    const xyz: number[] = [];
    const fr: number[] = [];
    for (let i = 0; i <= RC; i++) {
      const T = tiers[Math.min(tiers.length - 1, Math.floor(i / 6))];
      const y = i === RC ? T.top : T.y0 + ((i % 6) / 6) * (T.top - T.y0);
      for (let j = 0; j < 41; j++) {
        const u = (j / 20 - 1) * T.r * 0.99;
        const n = 0.0045 * lump(u * 2, y, 0.3) + 0.002;
        xyz.push(T.x + rx * u + nx * n, y, T.z + rz * u + nz * n);
        fr.push(u * 5, y);
      }
    }
    cutG.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    cutG.setAttribute('aFrom', new THREE.Float32BufferAttribute(fr, 2));
    cutG.setIndex(index(RC, 41));
    cutG.computeVertexNormals();
  }
  const uK = { value: 0 };
  const mat = keep(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.62, clearcoat: 0.3, clearcoatRoughness: 0.4, side: THREE.DoubleSide }));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrumb = { value: crumb };
    sh.uniforms.uK = uK;
    sh.uniforms.uTop = { value: o.top };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFrom;varying vec2 vFrom;varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFrom=aFrom;vWp=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uCrumb;uniform float uK,uTop;varying vec2 vFrom;varying vec3 vWp;\nfloat h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\nfloat n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Las capas de la torta, por la altura que tenían ANTES de derretirse: viajan y se estiran con la masa. El yogur se corre en hilos.
        float run=n2(vec2(vFrom.x*13.,vFrom.y*3.));
        float fine=n2(vec2(vFrom.x*40.,vFrom.y*14.));
        // En el medio corre más rápido: las capas se vuelven guirnaldas, como la lava.
        float ty=(vFrom.y-.006)/.094+uK*((n2(vec2(vFrom.x*2.2,vFrom.y*5.))-.5)*1.1-run*.22+1.5*pow(max(cos(vFrom.x),0.),2.));
        float ly=fract(ty);
        vec3 sponge=texture2D(uCrumb,vec2(vFrom.x*.4775*mix(1.,1.9,uK)+fine*.02*uK,mix(clamp(ly/.86,.02,.98),abs(fract(vFrom.y*8.+run*.2)*2.-1.),uK))).rgb;
        sponge*=mix(1.,.86+.22*fine,uK);
        vec3 cream=mix(vec3(1.,.93,.82),vec3(1.,.985,.95),fine);
        float yog=smoothstep(.82,.87,ly+(fine-.5)*.08*uK)*(1.-smoothstep(.985,1.,ly)*.4);
        // Charcos de yogur que se escurren, y la tapa de arriba, que es toda de yogur.
        yog=max(yog,uK*smoothstep(.66,.74,n2(vec2(vFrom.x*6.+run,vFrom.y*4.))*.8+fine*.2)*.95);
        yog=max(yog,smoothstep(uTop-.014,uTop-.01,vFrom.y));
        diffuseColor.rgb*=mix(sponge,cream,yog);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.34,yog*uK);');
  };
  const mass = new THREE.Mesh(massG, mat);
  const cut = new THREE.Mesh(cutG, mat);
  for (const m of [mass, cut]) {
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.visible = false;
    root.add(m);
  }
  mass.castShadow = true;
  // La torta de verdad se recorta: de la mitad que se derrite se ocupa la malla (que arranca igual a ella).
  const keepHalf = new THREE.Plane(new THREE.Vector3(-nx, 0, -nz), cx * nx + cz * nz);
  const cakeMats = new Set<THREE.Material>();
  cake.children.forEach((c, i) => {
    if (i && c.name !== 'vela') cakeMats.add((c as THREE.Mesh).material as THREE.Material);
  });
  const all = new THREE.Plane(new THREE.Vector3(0, -1, 0), 9);
  const clipCake = (on: boolean): void =>
    cakeMats.forEach((m) => {
      m.clippingPlanes = on ? [keepHalf, all] : null;
      m.clipIntersection = on;
      m.clipShadows = on;
      m.needsUpdate = true;
    });
  clipCake(true);
  let K = -1;
  const melt = (k: number): void => {
    if (k === K) return;
    K = k;
    uK.value = smooth(k, 0.05, 0.8);
    const a = massP.array as Float32Array;
    for (let i = 0; i <= NS; i++) {
      const g = gone(i / NS, k);
      // Mientras viaja se hincha un poco: es espeso.
      const fat = 0.05 * Math.sin(g * Math.PI);
      for (let q = i * NC * 3; q < (i + 1) * NC * 3; q += 3) {
        a[q] = lerp(from[q], rest[q], g) + nx * fat;
        a[q + 1] = lerp(from[q + 1], rest[q + 1], g);
        a[q + 2] = lerp(from[q + 2], rest[q + 2], g) + nz * fat;
      }
    }
    massP.needsUpdate = true;
    massG.computeVertexNormals();
    // `clipIntersection`: se borra lo que queda del lado que se derrite Y por encima de este plano.
    all.constant = k > 0 ? -0.004 : 9;
    mass.visible = cut.visible = fruit.visible = k > 0;
    setRocks(0);
  };

  // ── Las frutas ──
  const fruit = new THREE.Group();
  root.add(fruit);
  const M = (c: string, r = 0.6, extra: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial => keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: r, ...extra }));
  const cream = M('#fff8ec', 0.4, { clearcoat: 0.3 });
  const green = M('#3f9b45');
  const lumpy = (r: number, amp: number, det = 3): THREE.BufferGeometry => {
    const g = keep(new THREE.IcosahedronGeometry(r, det));
    const p = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const u = v.clone().normalize();
      const n = Math.sin(u.x * 5.1 + 1) * Math.sin(u.y * 4.3 + 2) * Math.sin(u.z * 5.7) + 0.4 * Math.sin(u.x * 13 + u.y * 11) * Math.sin(u.z * 12);
      v.multiplyScalar(1 + n * amp);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  };
  const straw = keep(new THREE.LatheGeometry(Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    return new THREE.Vector2(Math.sin(Math.PI * Math.min(1, t * 1.12 + 0.02)) * 0.016 * (0.62 + 0.55 * t) + 0.0002, 0.034 - t * 0.034);
  }), 22));
  const leaf = keep(new THREE.SphereGeometry(1, 10, 6));
  /** Partes de cada cosa (geometría, material, dónde y a qué escala) para una de tamaño normal, apoyada en el origen. */
  type Part = [THREE.BufferGeometry, THREE.Material, THREE.Matrix4];
  const at = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const ring = (n: number, r: number, y: number, len: number, droop: number, turn: number): Part[] =>
    Array.from({ length: n }, (_, i): Part => {
      const a = (i / n) * Math.PI * 2 + turn;
      return [leaf, green, at(Math.cos(a) * r, y, Math.sin(a) * r, len, 0.0012, len * 0.5, 0, -a, -droop)];
    });
  const kinds: Record<RockKind, Part[]> = {
    frutilla: [[straw, M('#d81e2c', 0.28, { clearcoat: 0.7 }), at(0, -0.002, 0)], ...ring(5, 0.005, 0.033, 0.0075, 0.2, 0)],
    arandano: [[keep(new THREE.SphereGeometry(0.0115, 18, 14)), M('#2f3a7a', 0.5, { sheen: 0.9, sheenColor: new THREE.Color('#9aa6d8') }), at(0, 0.0095, 0)], [keep(new THREE.TorusGeometry(0.0036, 0.0012, 6, 8)), M('#1d2450'), at(0, 0.0206, 0, 1, 1, 1, Math.PI / 2)]],
    almendra: [[keep(new THREE.SphereGeometry(0.012, 18, 12)), M('#b5713a', 0.7), at(0, 0.006, 0, 1.45, 0.62, 0.95, 0, 0, 0.12)]],
    menta: [[keep(new THREE.CylinderGeometry(0.0011, 0.0018, 0.05, 6)), M('#5f8f3f'), at(0, 0.024, 0)], ...ring(6, 0.009, 0.014, 0.0125, 0.5, 0), ...ring(6, 0.007, 0.026, 0.01, 0.45, 0.5), ...ring(5, 0.005, 0.037, 0.0075, 0.35, 0.2), ...ring(4, 0.002, 0.047, 0.005, -0.5, 0.7)],
    bizcocho: [[lumpy(0.036, 0.22), keep(new THREE.MeshStandardMaterial({ map: crumb, roughness: 0.9 })), at(0, 0.012, 0, 1, 0.9, 1)], [lumpy(0.031, 0.16), cream, at(0, 0.031, 0, 0.95, 0.42, 0.95)]],
  };
  /** Tamaño del dibujo respecto del que usa el motor. */
  const LOOK: Record<RockKind, number> = { frutilla: 0.95, arandano: 1.04, almendra: 0.85, menta: 0.9, bizcocho: 0.62 };
  const up = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Matrix4();
  const placed = o.rocks.map(() => new THREE.Matrix4());
  const sets = (Object.keys(kinds) as RockKind[]).map((kind) => {
    const ids = o.rocks.map((r, i) => (r.kind === kind ? i : -1)).filter((i) => i >= 0);
    return {
      ids,
      parts: kinds[kind].map(([g, m, local]) => {
        const im = new THREE.InstancedMesh(g, m, Math.max(1, ids.length));
        im.count = ids.length;
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        fruit.add(im);
        return { im, local };
      }),
    };
  });
  const popped: Record<number, true> = {};
  /** Cada fruta sale del costado de la torta y baja clavada en la masa hasta su lugar; las que ruedan, ruedan. */
  const setRocks = (frame: number): void => {
    o.rocks.forEach((r, i) => {
      const f = r.s / o.len;
      const g = gone(f, K);
      const w = rockW(r, frame);
      const k = popped[i] ? 0 : (r.r / SLOPE.rock[r.kind][0]) * LOOK[r.kind];
      const p = point(r.s, w);
      const n = normal(r.s, w);
      if (g < 1) {
        const a = ((w / (o.half(r.s) * WIDE)) * 12 * Math.PI) / (NC - 1);
        p.lerpVectors(source(f, a), p, g).addScaledVector(v.set(nx, 0, nz), 0.05 * Math.sin(g * Math.PI));
        n.lerp(v.set(nx * Math.cos(a) + rx * Math.sin(a), 0.2, nz * Math.cos(a) + rz * Math.sin(a)), 1 - g).normalize();
      }
      const q = new THREE.Quaternion().setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, r.ph));
      if (r.roll) q.premultiply(new THREE.Quaternion().setFromAxisAngle(v.set(nx * n.y, -Math.hypot(n.x, n.z), nz * n.y), (w - r.w) / r.r));
      placed[i].compose(p, q, new THREE.Vector3(k, k, k));
    });
    for (const { ids, parts } of sets)
      for (const { im, local } of parts) {
        ids.forEach((id, i) => im.setMatrixAt(i, tmp.multiplyMatrices(placed[id], local)));
        im.instanceMatrix.needsUpdate = true;
      }
  };

  // ── LOS ESQUÍES: dos láminas de almendra que estaban clavadas en el yogur de la cima (del lado firme). ──
  const skiG = keep(new THREE.CapsuleGeometry(0.0056, 0.036, 4, 14).rotateX(Math.PI / 2).scale(1, 0.22, 1));
  {
    // La punta de adelante, levantada.
    const p = skiG.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.max(0, p.getZ(i) - 0.013) ** 2 * 60);
    skiG.computeVertexNormals();
  }
  const skiM = M('#f3dcae', 0.6);
  const rack = new THREE.Vector3(cx - nx * 0.032, o.top + 0.016, cz - nz * 0.032);
  const stuck = [-1, 1].map((d) => ({
    p: rack.clone().add(new THREE.Vector3(rx, 0, rz).multiplyScalar(d * 0.0085)),
    q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(rx, 0, rz), new THREE.Vector3(nx, 0, nz), new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(nx, 0, nz), d * 0.16))),
  }));
  const skiMesh = stuck.map(({ p, q }) => {
    const m = new THREE.Mesh(skiG, skiM);
    m.castShadow = true;
    m.frustumCulled = false;
    m.position.copy(p);
    m.quaternion.copy(q);
    root.add(m);
    return m;
  });
  // Huella: cada tramo es un par de cintas sueltas (en el aire o rodando se corta).
  const TR = 260;
  const trailG = keep(new THREE.BufferGeometry());
  const trailP = new THREE.Float32BufferAttribute(new Float32Array(TR * 8 * 3), 3);
  trailG.setAttribute('position', trailP);
  trailG.setIndex(Array.from({ length: TR * 2 }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => i * 4 + k)).flat());
  const trail = new THREE.Mesh(trailG, keep(new THREE.MeshBasicMaterial({ color: '#c9a27c', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })));
  trail.frustumCulled = false;
  root.add(trail);
  let trailN = 0;
  let trailT = 0;
  let trailLast: number[] | null = null;
  const NP = 260;
  const dropsG = keep(new THREE.SphereGeometry(0.0021, 6, 5));
  const drops = new THREE.InstancedMesh(dropsG, cream, NP);
  drops.frustumCulled = false;
  root.add(drops);
  const dp = Array.from({ length: NP }, () => ({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), t: 0, k: 1 }));
  let dn = 0;
  const splash = (c: THREE.Vector3, n: number, v: number): void => {
    for (let i = 0; i < n; i++) {
      const d = dp[dn++ % NP];
      const a = Math.random() * Math.PI * 2;
      d.p.copy(c);
      d.v.set(Math.cos(a) * v * Math.random(), v * (0.5 + Math.random() * 0.9), Math.sin(a) * v * Math.random());
      d.t = 0.35 + Math.random() * 0.4;
      d.k = 0.5 + Math.random();
    }
  };
  const lastFeet = [new THREE.Vector3(), new THREE.Vector3()];
  let lastSide = new THREE.Vector3(1, 0, 0);
  const view: SlopeView = {
    melt,
    point,
    normal,
    splash,
    rack,
    skis(feet, dir, n, on = 1) {
      const x = new THREE.Vector3().crossVectors(n, dir).normalize();
      const z = new THREE.Vector3().crossVectors(x, n).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z));
      skiMesh.forEach((m, i) => {
        if (!feet[i]) return;
        // Del yogur a los pies, saltando por el aire.
        m.position.copy(stuck[i].p).lerp(v.copy(feet[i]).addScaledVector(z, 0.004), on);
        m.position.y += 0.05 * Math.sin(on * Math.PI);
        m.quaternion.copy(stuck[i].q).slerp(q, on);
        lastFeet[i].copy(feet[i]);
      });
      lastSide = x;
    },
    frame(dt, p, spray) {
      for (const i of Object.keys(p.gone)) popped[+i] = true;
      if (!p.hits) for (const i of Object.keys(popped)) delete popped[+i];
      setRocks(p.frame);
      trailT += dt;
      if (p.up > 0 || p.tumble > 0) trailLast = null;
      else if (trailT > 0.025) {
        trailT = 0;
        const cur = lastFeet.flatMap((f) => [-1, 1].flatMap((e) => {
          const q = f.clone().addScaledVector(lastSide, e * 0.0028);
          return [q.x, q.y + 0.0012, q.z];
        }));
        // (Un salto de lugar —empezar de nuevo— no deja una huella de lado a lado.)
        if (trailLast && Math.hypot(cur[0] - trailLast[0], cur[1] - trailLast[1], cur[2] - trailLast[2]) < 0.04) {
          const at0 = (trailN++ % TR) * 24;
          for (const k of [0, 1]) trailP.array.set([...trailLast.slice(k * 6, k * 6 + 6), ...cur.slice(k * 6, k * 6 + 6)], at0 + k * 12);
          trailP.needsUpdate = true;
        }
        trailLast = cur;
      }
      if (spray > 0.05 && p.up <= 0) for (let i = 0; i < 1 + spray * 4; i++) splash(lastFeet[i % 2], 1, 0.12 + spray * 0.35);
      const h = Math.min(dt, 1 / 30);
      dp.forEach((d, i) => {
        d.t -= h;
        d.v.y -= 2.6 * h;
        d.p.addScaledVector(d.v, h);
        const k = d.t > 0 ? d.k * Math.min(1, d.t * 6) : 0;
        drops.setMatrixAt(i, tmp.makeScale(k, k, k).setPosition(d.p));
      });
      drops.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      clipCake(false);
      scene.remove(root);
      root.traverse((c) => void ((c as THREE.InstancedMesh).isInstancedMesh && (c as THREE.InstancedMesh).dispose()));
      bin.forEach((b) => b.dispose());
    },
  };
  for (let i = 0; i < NP; i++) drops.setMatrixAt(i, tmp.makeScale(0, 0, 0));
  melt(0);
  return view;
}
