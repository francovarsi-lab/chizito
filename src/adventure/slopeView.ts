/**
 * LA BAJADA dibujada: la mitad de la torta que mira al bowl se ablanda y se viene abajo: es LA MISMA MASA. Cada punto de la lengua
 * (`slope.ts`) sale de un punto del costado de la torta y viaja hasta su lugar, con sus capas de bizcochuelo y yogur, que se estiran con
 * él. La otra mitad queda firme, con el corte a la vista. `melt(k)`: 0 = la torta entera, 1 = la bajada. Encima: las grietas, las rampas
 * (porciones de torta con flechas de frutilla), LA OLA que persigue, la huella y las salpicaduras. En el canal no hay nada plantado: las
 * frutas quedaron hundidas afuera, en los bordes.
 */
import * as THREE from 'three';
import type { Tier } from './climb';
import { SLOPE, type Slope, type SlopeState } from './slope';

export interface SlopeView {
  /** 0 = la torta entera, 1 = media torta hecha montaña. */
  melt(k: number): void;
  /** Un cuadro de la bajada: huella y salpicadura (`spray` 0…1). */
  frame(dt: number, p: SlopeState, spray: number): void;
  /** LA OLA: su frente en `s`, qué tan alta (0 = no está) y el reloj de su batido. */
  wave(s: number, k: number, t: number): void;
  /** Por dónde pasan los pies (la huella). */
  feet(at: THREE.Vector3[], side: THREE.Vector3): void;
  /** Un golpe de yogur en el aire (caer, chocar). */
  splash(at: THREE.Vector3, n: number, v: number): void;
  /** Punto del terreno (mundo) y su normal. */
  point(s: number, w: number, out?: THREE.Vector3): THREE.Vector3;
  normal(s: number, w: number): THREE.Vector3;
  dispose(): void;
}

/** Filas a lo largo y columnas: 9 de faldón, 25 de lengua, 9 de faldón. */
const COLS: [number, number][] = [
  ...Array.from({ length: 9 }, (_, i): [number, number] => [-1, 1 - i / 9]),
  ...Array.from({ length: 25 }, (_, i): [number, number] => [-1 + i / 12, 0]),
  ...Array.from({ length: 9 }, (_, i): [number, number] => [1, (i + 1) / 9]),
];
/** La lengua dibujada es un poco más ancha que la que se pisa (el borde levantado). */
const WIDE = 1.12;

/** Perfil de la ola: [a lo largo, para afuera] (m), de la cola a la cresta que se dobla y vuelve a la base. */
const CURL: [number, number][] = [[-0.5, -0.012], [-0.36, 0.012], [-0.24, 0.026], [-0.15, 0.044], [-0.08, 0.06], [-0.03, 0.069], [0.004, 0.067], [0.022, 0.058], [0.027, 0.047], [0.018, 0.039], [0.007, 0.033], [0, 0.023], [0.002, 0.011], [0.012, -0.006]];
const [WR, WC] = [44, 33];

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
  /** Filas: parejas, y apretadas en los bordes de cada grieta. */
  const rows = [...Array.from({ length: 241 }, (_, i) => (i / 240) * o.len), ...o.cracks.flatMap((c) => [-1.3, -1, -0.75, -0.4, 0.4, 0.75, 1, 1.3].map((k) => c.s + k * c.d))].sort((a, b) => a - b);
  const NS = rows.length - 1;
  /** Qué tan adentro de una grieta (0…1): bordes desparejos. */
  const crackK = (s: number, x: number): number =>
    Math.max(0, ...o.cracks.map((c) => {
      const jag = 0.18 * Math.sin(x * 9 + c.s * 40) + 0.1 * Math.sin(x * 23 + c.s * 17);
      return (1 - smooth(Math.abs(s - c.s) / c.d + jag, 0.72, 1.12)) * smooth(x, c.a - 0.12, c.a + 0.06) * (1 - smooth(x, c.b - 0.06, c.b + 0.12));
    }));
  const rest = new Float32Array((NS + 1) * NC * 3);
  const from = new Float32Array(rest.length);
  const orig = new Float32Array((NS + 1) * NC * 2);
  const deep = new Float32Array((NS + 1) * NC);
  const v = new THREE.Vector3();
  for (let i = 0; i <= NS; i++) {
    const s = rows[i];
    const f = s / o.len;
    // Pegado a la torta, el faldón baja con su mismo ancho; más adelante la masa se abre como una pirámide.
    const spread = 0.12 + 0.24 * smooth(s, 0.05, 0.5);
    for (let j = 0; j < NC; j++) {
      const [x, d] = COLS[j];
      const ang = (j / (NC - 1) - 0.5) * Math.PI;
      point(s, o.mid(s) + x * o.half(s) * WIDE, v);
      const hole = d ? 0 : crackK(s, x * WIDE);
      // Positivo = grieta; negativo = el canal, alisado de yogur (él, dorado, se tiene que ver).
      deep[i * NC + j] = hole > 0.01 || d ? hole : -(1 - smooth(Math.abs(x) * WIDE, 0.72, 1.02)) * smooth(s, 0, 0.1);
      if (hole) v.addScaledVector(normal(s, o.mid(s)), -0.042 * hole);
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
  massG.setAttribute('aDeep', new THREE.BufferAttribute(deep, 1));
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
    cutG.setAttribute('aDeep', new THREE.BufferAttribute(new Float32Array(xyz.length / 3), 1));
    cutG.setIndex(index(RC, 41));
    cutG.computeVertexNormals();
  }
  const uK = { value: 0 };
  const mat = keep(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.62, clearcoat: 0.3, clearcoatRoughness: 0.4, side: THREE.DoubleSide }));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrumb = { value: crumb };
    sh.uniforms.uK = uK;
    sh.uniforms.uTop = { value: o.top };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFrom;attribute float aDeep;varying vec2 vFrom;varying float vDeep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFrom=aFrom;vDeep=aDeep;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uCrumb;uniform float uK,uTop;varying vec2 vFrom;varying float vDeep;\nfloat h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\nfloat n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}')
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
        // La grieta: el labio de yogur y, adentro, el bizcochuelo cada vez más oscuro.
        float hole=max(vDeep,0.)*uK;
        yog=max(yog,smoothstep(.35,.6,-vDeep*(.72+.5*run))*uK);
        cream*=1.-.1*uK*smoothstep(.3,.8,-vDeep)*fine;
        yog=max(yog*(1.-smoothstep(.3,.6,hole)),smoothstep(.02,.12,hole)*(1.-smoothstep(.3,.5,hole)));
        diffuseColor.rgb*=mix(sponge,cream,yog)*mix(vec3(1.),vec3(.13,.05,.025),smoothstep(.35,.85,hole));`,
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
      const g = gone(rows[i] / o.len, k);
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
    setFruit();
    slabs.visible = k > 0.9;
    slabs.children.forEach((m) => m.scale.setScalar(smooth(k, 0.9, 1) || 1e-3));
  };

  // ── Las frutas que tenía la torta: hundidas en los faldones, fuera del canal. ──
  const fruit = new THREE.Group();
  root.add(fruit);
  const M = (c: string, r = 0.6, extra: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial => keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: r, ...extra }));
  const cream = M('#fff8ec', 0.4, { clearcoat: 0.3 });
  const green = M('#3f9b45');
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
  const kinds: Part[][] = [
    [[straw, M('#d81e2c', 0.28, { clearcoat: 0.7 }), at(0, -0.002, 0)], ...ring(5, 0.005, 0.033, 0.0075, 0.2, 0)],
    [[keep(new THREE.SphereGeometry(0.0115, 18, 14)), M('#2f3a7a', 0.5, { sheen: 0.9, sheenColor: new THREE.Color('#9aa6d8') }), at(0, 0.0095, 0)], [keep(new THREE.TorusGeometry(0.0036, 0.0012, 6, 8)), M('#1d2450'), at(0, 0.0206, 0, 1, 1, 1, Math.PI / 2)]],
  ];
  const berries = Array.from({ length: 46 }, (_, i) => {
    const h = (n: number): number => Math.abs(Math.sin(i * 127.1 + n * 311.7) * 43758.5) % 1;
    const s = 0.25 + h(1) * (o.len - 0.35);
    const sd = i % 2 ? 1 : -1;
    return { kind: h(2) < 0.55 ? 0 : 1, s, sd, d: 0.12 + 0.5 * h(3), k: 1.1 + 0.7 * h(4), ph: h(5) * 6.28 };
  });
  const up = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Matrix4();
  const placed = berries.map(() => new THREE.Matrix4());
  const sets = kinds.map((parts, kind) => {
    const ids = berries.map((b, i) => (b.kind === kind ? i : -1)).filter((i) => i >= 0);
    return {
      ids,
      parts: parts.map(([g, m, local]) => {
        const im = new THREE.InstancedMesh(g, m, ids.length);
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        fruit.add(im);
        return { im, local };
      }),
    };
  });
  /** Van pegadas al vértice de la masa que tienen más cerca: viajan con ella. */
  const setFruit = (): void => {
    const a = massP.array as Float32Array;
    berries.forEach((b, i) => {
      const row = Math.min(NS, Math.max(0, rows.findIndex((s) => s >= b.s)));
      const col = b.sd < 0 ? Math.round(9 * (1 - b.d)) : 33 + Math.round(9 * b.d);
      const q = (row * NC + col) * 3;
      const n = new THREE.Vector3(nx * 0.5 + rx * b.sd, 0.7, nz * 0.5 + rz * b.sd).normalize();
      placed[i].compose(new THREE.Vector3(a[q], a[q + 1], a[q + 2]).addScaledVector(n, -0.006), new THREE.Quaternion().setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9 * Math.sin(b.ph), b.ph, 0.9 * Math.cos(b.ph)))), new THREE.Vector3(b.k, b.k, b.k));
    });
    for (const { ids, parts } of sets)
      for (const { im, local } of parts) {
        ids.forEach((id, i) => im.setMatrixAt(i, tmp.multiplyMatrices(placed[id], local)));
        im.instanceMatrix.needsUpdate = true;
      }
  };

  // ── LAS RAMPAS: una porción de torta acostada, con flechas de frutilla encima. ──
  const slabs = new THREE.Group();
  root.add(slabs);
  {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff6e6';
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#e0162b';
    x.lineWidth = 17;
    x.lineCap = x.lineJoin = 'round';
    for (const y of [30, 68, 106]) {
      x.beginPath();
      x.moveTo(26, y + 12);
      x.lineTo(64, y - 14);
      x.lineTo(102, y + 12);
      x.stroke();
    }
    const tex = keep(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const top = keep(new THREE.MeshPhysicalMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.28, roughness: 0.35, clearcoat: 0.5 }));
    const side = keep(new THREE.MeshStandardMaterial({ map: crumb, roughness: 0.85 }));
    /** Cuña: ancho `W`, largo `L`, alto `H` en la punta. Marco: x a la derecha, y afuera, z hacia abajo de la cuesta. */
    const wedge = (W: number, L: number, H: number): THREE.BufferGeometry => {
      const [a, b, c2, d2] = [[-W, 0.001, -L], [W, 0.001, -L], [W, H, L], [-W, H, L]];
      const [e, f] = [[W, -0.02, L], [-W, -0.02, L]];
      const g = keep(new THREE.BufferGeometry());
      const tri = [a, d2, c2, a, c2, b, d2, f, e, d2, e, c2, b, c2, e, a, f, d2];
      g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0.9, 0, 0.2, 1, 0.2, 0, 0.9, 1, 0.2, 1, 0.9, 0, 0.5, 1, 0.9, 1, 0.2, 0, 0.5, 1, 0.2, 1, 0.9], 2));
      g.addGroup(0, 6, 0);
      g.addGroup(6, 12, 1);
      g.computeVertexNormals();
      return g;
    };
    const S = SLOPE;
    const put = (g: THREE.BufferGeometry, s: number, w: number): void => {
      const m = new THREE.Mesh(g, [top, side]);
      const n = normal(s, o.mid(s));
      const r = new THREE.Vector3(rx, 0, rz);
      m.position.copy(point(s, w));
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, n, new THREE.Vector3().crossVectors(r, n)));
      m.castShadow = m.receiveShadow = true;
      slabs.add(m);
    };
    const small = wedge(S.rampW, S.rampL, 0.02);
    for (const q of o.ramps) put(small, q.s, o.mid(q.s) + q.x * o.half(q.s));
    const last = o.len - S.kick;
    put(wedge(o.half(last) * 1.02, 0.07, 0.045), last - 0.05, o.mid(last));
  }

  // ── LA OLA: el resto de la torta, que se cae atrás de él. El mismo bizcochuelo y el mismo yogur, enroscándose. ──
  const curl = new THREE.CatmullRomCurve3(CURL.map(([a, b]) => new THREE.Vector3(a, b, 0))).getPoints(WR);
  const waveG = keep(new THREE.BufferGeometry());
  const waveP = new THREE.BufferAttribute(new Float32Array((WR + 1) * WC * 3), 3);
  const waveF = new THREE.BufferAttribute(new Float32Array((WR + 1) * WC * 2), 2);
  waveG.setAttribute('position', waveP);
  waveG.setAttribute('aFrom', waveF);
  waveG.setAttribute('aDeep', new THREE.BufferAttribute(new Float32Array((WR + 1) * WC), 1));
  waveG.setIndex(index(WR, WC));
  const wave = new THREE.Mesh(waveG, mat);
  wave.frustumCulled = false;
  wave.castShadow = wave.receiveShadow = true;
  wave.visible = false;
  root.add(wave);
  const NL = 26;
  const chunkG = keep(new THREE.IcosahedronGeometry(0.011, 2));
  {
    const p = chunkG.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + 0.3 * lump(v.x * 3, v.y * 3, v.z * 3 + 0.1));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    chunkG.computeVertexNormals();
  }
  const chunks = [cream, keep(new THREE.MeshStandardMaterial({ map: crumb, roughness: 0.9 }))].map((m) => {
    const im = new THREE.InstancedMesh(chunkG, m, NL / 2);
    im.frustumCulled = false;
    im.castShadow = true;
    im.visible = false;
    root.add(im);
    return im;
  });
  const setWave = (s: number, k: number, t: number): void => {
    wave.visible = k > 0.01;
    chunks.forEach((c) => (c.visible = wave.visible));
    if (!wave.visible) return;
    const M0 = o.mid(s);
    const H = o.half(s) * 1.5;
    // Un marco por fila (a lo largo cambia la pendiente); a lo ancho se comparte.
    for (let i = 0; i <= WR; i++) {
      const c = curl[i];
      const ss = s + c.x * (c.x < 0 ? 1 : k);
      const n = normal(ss, o.mid(ss));
      for (let j = 0; j < WC; j++) {
        const x = (j / (WC - 1)) * 2 - 1;
        // Los costados vienen más atrás y más bajos; la cresta late y se deshilacha.
        const lag = -0.09 * x * x + 0.012 * Math.sin(x * 7 + t * 5) + 0.007 * Math.sin(x * 17 - t * 9);
        const hi = k * (1 - 0.45 * x ** 4) * (0.92 + 0.13 * Math.sin(x * 5 - t * 6) + 0.07 * Math.sin(x * 13 + t * 11));
        const q = i * WC + j;
        point(ss + lag, lerp(o.mid(ss + lag), M0, 0.5) + x * H, v).addScaledVector(n, c.y * (c.y > 0 ? hi : 1) + 0.003 * lump(x, i * 0.05 + t, 0.4));
        v.toArray(waveP.array, q * 3);
        waveF.array[q * 2] = x * 1.4 + 0.3 * Math.sin(i * 0.3 + t);
        waveF.array[q * 2 + 1] = i * 0.011 + t * 0.35;
      }
    }
    waveP.needsUpdate = waveF.needsUpdate = true;
    waveG.computeVertexNormals();
    // Pedazos que ruedan adelante de la ola.
    for (let i = 0; i < NL; i++) {
      const h = Math.abs(Math.sin(i * 91.7) * 4375.8) % 1;
      const u = (t * (1.1 + h) + h * 7) % 1;
      const x = (((i * 0.618) % 1) * 2 - 1) * 0.92;
      const ss = s - 0.09 * x * x + 0.02 + 0.04 * u;
      point(ss, lerp(o.mid(ss), M0, 0.5) + x * H, v).addScaledVector(normal(ss, o.mid(ss)), k * (0.054 * (1 - u) ** 0.7 + 0.03 * Math.sin(u * Math.PI)));
      const z = k * (0.35 + 0.8 * h) * Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * (1 - smooth(u, 0.8, 1));
      chunks[i % 2].setMatrixAt(i >> 1, tmp.compose(v, new THREE.Quaternion().setFromEuler(new THREE.Euler(t * 9 + i, i, t * 5)), new THREE.Vector3(z, z, z)));
    }
    chunks.forEach((c) => (c.instanceMatrix.needsUpdate = true));
  };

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
    wave: setWave,
    feet(at, side) {
      at.slice(0, 2).forEach((f, i) => lastFeet[i].copy(f));
      lastSide = side;
    },
    frame(dt, p, spray) {
      trailT += dt;
      if (p.up > 0 || p.stuck > 0) trailLast = null;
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
