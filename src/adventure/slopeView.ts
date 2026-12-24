/**
 * LA MONTAÑA (la torta derretida) dibujada: el terreno de `slope.ts` hecho malla —yogur arriba; en los acantilados se ven las capas
 * de la torta—, pinos de menta, peñascos de bizcochuelo nevados, frutillas, arándanos, mandarinas que ruedan, puertas de
 * banderines y rampas de oblea. `melt(k)` la hace crecer desde la torta como lava. `ride` posa la bajada: esquís de almendra,
 * huella, salpicadura de yogur y la cámara que lo persigue.
 */
import * as THREE from 'three';
import { mulberry32 } from '../util/noise';
import { rockW, SLOPE, type RockKind, type Slope, type SlopeState } from './slope';

export interface SlopeView {
  /** 0 = nada, 1 = la montaña entera. */
  melt(k: number): void;
  /** Un cuadro de la bajada: rocas que ruedan, banderines, huella y salpicadura (`spray` 0…1). */
  frame(dt: number, p: SlopeState, spray: number): void;
  /** Un golpe de yogur en el aire (caer, chocar). */
  splash(at: THREE.Vector3, n: number, v: number): void;
  /** Punto del terreno (mundo) y su normal. */
  point(s: number, w: number, out?: THREE.Vector3): THREE.Vector3;
  normal(s: number, w: number): THREE.Vector3;
  /** Puerta pasada: el banderín salta. */
  gate(i: number): void;
  /** Pone los esquís (uno por pie) con la dirección y la normal del piso. */
  skis(feet: THREE.Vector3[], dir: THREE.Vector3, up: THREE.Vector3): void;
  dispose(): void;
}

const NS = 240;
/** Columnas: 8 de acantilado, 28 de pista, 8 de acantilado. */
const COLS: [number, number][] = [
  ...Array.from({ length: 8 }, (_, i): [number, number] => [-1, 1 - i / 8]),
  ...Array.from({ length: 29 }, (_, i): [number, number] => [-1 + i / 14, 0]),
  ...Array.from({ length: 8 }, (_, i): [number, number] => [1, (i + 1) / 8]),
];

export function buildSlopeView(scene: THREE.Scene, o: Slope, cake: THREE.Object3D): SlopeView {
  const rnd = mulberry32(77);
  const root = new THREE.Group();
  root.name = 'montana';
  scene.add(root);
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (bin.push(x), x);
  const crumb = (cake.children.map((c) => (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined).find((m) => m?.map)?.map ?? null) as THREE.Texture | null;

  const point = (s: number, w: number, out = new THREE.Vector3()): THREE.Vector3 => {
    const p = o.at(s, w);
    return out.set(p.x, o.ground(s, w), p.z);
  };
  const normal = (s: number, w: number): THREE.Vector3 => {
    const e = 0.006;
    const a = point(s + e, w).sub(point(s - e, w));
    const b = point(s, w + e).sub(point(s, w - e));
    const n = b.cross(a).normalize();
    return n.y < 0 ? n.negate() : n;
  };

  // ── El terreno ──
  const nc = COLS.length;
  const rest = new Float32Array((NS + 1) * nc * 4); // s, w, altura, |w|/W
  const geo = keep(new THREE.BufferGeometry());
  const pos = new THREE.Float32BufferAttribute(new Float32Array((NS + 1) * nc * 3), 3);
  const edge = new THREE.Float32BufferAttribute(new Float32Array((NS + 1) * nc), 1);
  for (let i = 0; i <= NS; i++) {
    const s = (i / NS) * o.len;
    const W = o.half(s);
    const skirt = 0.055 + 0.2 * Math.pow(1 - s / o.len, 1.25);
    for (let j = 0; j < nc; j++) {
      const [x, d] = COLS[j];
      const w = x * W + Math.sign(x) * d * skirt;
      rest.set([s, w, o.ground(s, w), Math.abs(w) / W], (i * nc + j) * 4);
      edge.setX(i * nc + j, Math.abs(w) / W);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < NS; i++)
    for (let j = 0; j < nc - 1; j++) {
      const a = i * nc + j;
      idx.push(a, a + 1, a + nc, a + 1, a + nc + 1, a + nc);
    }
  geo.setAttribute('position', pos);
  geo.setAttribute('aEdge', edge);
  geo.setIndex(idx);
  const mat = keep(new THREE.MeshPhysicalMaterial({ color: '#fff4e2', roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, side: THREE.DoubleSide }));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrumb = { value: crumb };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEdge;varying float vEdge;varying vec3 vWp;varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge=aEdge;vWp=(modelMatrix*vec4(position,1.)).xyz;vWn=normalize(mat3(modelMatrix)*normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uCrumb;varying float vEdge;varying vec3 vWp;varying vec3 vWn;\nfloat h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\nfloat n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float up=abs(normalize(vWn).y);
        // Yogur con vetas de frutilla en las orillas; en los acantilados, las capas de la torta (bizcochuelo y yogur).
        float ns=n2(vWp.xz*26.)*.6+n2(vWp.xz*90.)*.4;
        vec3 snow=mix(vec3(1.,.93,.82),vec3(1.,.985,.95),smoothstep(.25,.75,ns));
        snow=mix(snow,vec3(.93,.35,.36),smoothstep(.8,.97,vEdge+(ns-.5)*.25)*(1.-smoothstep(1.02,1.2,vEdge))*.75);
        float ly=fract((vWp.y-.006)/.094+(ns-.5)*.12);
        vec3 sponge=texture2D(uCrumb,vec2((vWp.x-vWp.z)*2.2,vWp.y*9.)).rgb;
        vec3 strata=mix(sponge,vec3(1.,.95,.86),smoothstep(.8,.86,ly)*(1.-smoothstep(.97,1.,ly)));
        diffuseColor.rgb*=mix(snow,strata,smoothstep(.62,.42,up+(ns-.5)*.2)*smoothstep(.02,.07,vWp.y));`,
      );
  };
  const land = new THREE.Mesh(geo, mat);
  land.frustumCulled = false;
  land.receiveShadow = true;
  root.add(land);

  const smooth = THREE.MathUtils.smoothstep;
  const melt = (k: number): void => {
    // La lava avanza: lo que todavía no llegó queda amontonado en el frente; atrás, crece hasta su altura.
    const front = o.len * 1.02 * (k * k * (3 - 2 * k));
    const n = (NS + 1) * nc;
    for (let i = 0; i < n; i++) {
      const s = Math.min(rest[i * 4], front);
      const late = 0.2 + 0.7 * (rest[i * 4] / o.len);
      const h = rest[i * 4 + 2] * (k >= 1 ? 1 : smooth(front - rest[i * 4], 0, late));
      const spread = k >= 1 ? 1 : 0.55 + 0.45 * smooth(front - rest[i * 4], 0, late);
      const p = o.at(s, rest[i * 4 + 1] * spread);
      pos.setXYZ(i, p.x, h + 0.0008, p.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    land.visible = k > 0;
    props.visible = k >= 1;
  };

  // ── Las cosas de la pista ──
  const props = new THREE.Group();
  root.add(props);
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
    naranja: [[keep(new THREE.SphereGeometry(0.029, 26, 18)), M('#f58a1f', 0.45, { clearcoat: 0.5 }), at(0, 0.028, 0, 1, 0.93, 1)], [keep(new THREE.CylinderGeometry(0.002, 0.0035, 0.004, 7)), green, at(0, 0.055, 0)]],
    cosa: [],
  };
  const tmp = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const rollers: { i: number; parts: THREE.Mesh[]; g: THREE.Group; spin: number; last: number }[] = [];
  for (const kind of Object.keys(kinds) as RockKind[]) {
    const list = o.rocks.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === kind && !r.roll);
    const place = (r: (typeof o.rocks)[number]): THREE.Matrix4 => {
      const k = r.kind === 'cosa' ? 1 : r.r / SLOPE.rock[r.kind][0];
      // Los pinos, derechos; el resto, apoyado en la pendiente.
      const q = new THREE.Quaternion().setFromUnitVectors(up, kind === 'menta' ? up : normal(r.s, r.w)).multiply(new THREE.Quaternion().setFromAxisAngle(up, r.ph));
      return new THREE.Matrix4().compose(point(r.s, r.w), q, new THREE.Vector3(k, k, k));
    };
    for (const [g, m, local] of kinds[kind]) {
      if (list.length) {
        const im = new THREE.InstancedMesh(g, m, list.length);
        list.forEach(({ r }, i) => im.setMatrixAt(i, tmp.multiplyMatrices(place(r), local)));
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        props.add(im);
      }
    }
    o.rocks.forEach((r, i) => {
      if (r.kind !== kind || !r.roll) return;
      const g = new THREE.Group();
      const inner = new THREE.Group();
      const k = r.r / SLOPE.rock.naranja[0];
      const parts = kinds[kind].map(([gg, m, local]) => {
        const me = new THREE.Mesh(gg, m);
        me.applyMatrix4(local);
        me.position.y -= 0.028;
        me.castShadow = true;
        inner.add(me);
        return me;
      });
      inner.scale.setScalar(k);
      g.add(inner);
      props.add(g);
      rollers.push({ i, parts, g, spin: 0, last: rockW(r, 0) });
    });
  }
  // Copos de avena y semillas sueltas sobre el yogur: dan escala y velocidad.
  const flakes = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.0042, 0.0036, 0.0012, 8)), M('#e3c27e', 0.85), 420);
  for (let i = 0; i < 420; i++) {
    const s = 0.1 + rnd() * (o.len - 0.15);
    const w = (rnd() * 2 - 1) * o.half(s) * 1.05;
    const k = 0.5 + rnd();
    flakes.setMatrixAt(i, tmp.compose(point(s, w), new THREE.Quaternion().setFromUnitVectors(up, normal(s, w)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7))), new THREE.Vector3(k, k, k * 0.7)));
  }
  flakes.receiveShadow = true;
  flakes.frustumCulled = false;
  props.add(flakes);
  // Puertas: dos escarbadientes con banderín (rojo y azul alternados).
  const stickG = keep(new THREE.CylinderGeometry(0.001, 0.0007, 0.07, 8));
  const stickM = M('#e4c48d', 0.7);
  const flagG = keep(new THREE.PlaneGeometry(0.026, 0.016, 6, 1).translate(0.013, 0, 0));
  const flagM = ['#e0262b', '#2f6fd4'].map((c) => {
    const m = M(c, 0.6, { side: THREE.DoubleSide });
    return m;
  });
  const flags: { m: THREE.Mesh; gate: number; hop: number }[] = [];
  o.gates.forEach((g, i) => {
    for (const d of [-1, 1]) {
      const w = g.w + d * (SLOPE.gateHalf + 0.012);
      const st = new THREE.Mesh(stickG, stickM);
      st.position.copy(point(g.s, w)).y += 0.032;
      st.castShadow = true;
      const f = new THREE.Mesh(flagG, flagM[i % 2]);
      f.position.y = 0.024;
      const a = o.axis(g.s);
      f.rotation.y = Math.atan2(-(a.tx * d), -(a.tz * d)) + Math.PI;
      st.add(f);
      props.add(st);
      flags.push({ m: st, gate: i, hop: 0 });
    }
  });
  // Rampas: una oblea apoyada en el lomo.
  const wafer = M('#d9a257', 0.75);
  for (const r of o.ramps) {
    const g = keep(new THREE.BoxGeometry(0.115, 0.003, 0.105));
    const m = new THREE.Mesh(g, wafer);
    const a = point(r.s - 0.1, r.w);
    const b = point(r.s - 0.002, r.w);
    const dir = b.clone().sub(a);
    m.position.copy(a.clone().add(b).multiplyScalar(0.5)).y += 0.0035;
    const z = dir.clone().normalize();
    const x = new THREE.Vector3().crossVectors(up, z).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
    m.castShadow = m.receiveShadow = true;
    props.add(m);
    // La cuadrícula de la oblea.
    for (let i = -4; i <= 4; i++) {
      const rib = new THREE.Mesh(keep(new THREE.BoxGeometry(0.0016, 0.0014, 0.104)), wafer);
      rib.position.set(i * 0.0125, 0.0019, 0);
      m.add(rib);
      if (Math.abs(i) < 4) {
        const r2 = new THREE.Mesh(keep(new THREE.BoxGeometry(0.114, 0.0014, 0.0016)), wafer);
        r2.position.set(0, 0.0019, i * 0.0125);
        m.add(r2);
      }
    }
  }

  // ── Esquís (láminas de almendra), huella y salpicadura ──
  const skiG = keep(new THREE.CapsuleGeometry(0.0042, 0.03, 4, 12).rotateX(Math.PI / 2).scale(1, 0.24, 1));
  {
    // La punta de adelante, levantada.
    const p = skiG.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.max(0, p.getZ(i) - 0.011) ** 2 * 70);
    skiG.computeVertexNormals();
  }
  const skiM = M('#f3dcae', 0.6);
  const skiMesh = [0, 1].map(() => {
    const m = new THREE.Mesh(skiG, skiM);
    m.castShadow = true;
    m.visible = false;
    m.frustumCulled = false;
    root.add(m);
    return m;
  });
  // Huella: cada tramo es un par de cintas sueltas (en el aire o rodando se corta).
  const TR = 170;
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
  let time = 0;
  const M4 = new THREE.Matrix4();
  const view: SlopeView = {
    melt,
    point,
    normal,
    splash,
    gate(i) {
      for (const f of flags) if (f.gate === i) f.hop = 1;
    },
    skis(feet, dir, n) {
      const x = new THREE.Vector3().crossVectors(n, dir).normalize();
      const z = new THREE.Vector3().crossVectors(x, n).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z));
      skiMesh.forEach((m, i) => {
        m.visible = !!feet[i];
        if (!feet[i]) return;
        m.position.copy(feet[i]).addScaledVector(z, 0.004);
        m.quaternion.copy(q);
        lastFeet[i].copy(feet[i]);
      });
      lastSide = x;
    },
    frame(dt, p, spray) {
      time += dt;
      for (const r of rollers) {
        const R = o.rocks[r.i];
        const w = rockW(R, p.frame);
        r.spin += (w - r.last) / R.r;
        r.last = w;
        r.g.position.copy(point(R.s, w)).y += R.r * 0.93;
        const a = o.axis(R.s);
        r.g.quaternion.setFromAxisAngle(new THREE.Vector3(a.tx, 0, a.tz), r.spin);
      }
      for (const f of flags) {
        f.hop = Math.max(0, f.hop - dt * 1.6);
        const fm = f.m.children[0] as THREE.Mesh;
        fm.scale.set(1 + 0.12 * Math.sin(time * 9 + f.gate), 1 + 0.7 * Math.sin(f.hop * Math.PI), 1);
        f.m.rotation.z = Math.sin(f.hop * 14) * 0.25 * f.hop;
      }
      trailT += dt;
      if (p.air || p.tumble > 0) trailLast = null;
      else if (trailT > 0.025) {
        trailT = 0;
        const cur = lastFeet.flatMap((f) => [-1, 1].flatMap((e) => {
          const q = f.clone().addScaledVector(lastSide, e * 0.0028);
          return [q.x, q.y + 0.0012, q.z];
        }));
        if (trailLast) {
          const at0 = (trailN++ % TR) * 24;
          for (const k of [0, 1]) trailP.array.set([...trailLast.slice(k * 6, k * 6 + 6), ...cur.slice(k * 6, k * 6 + 6)], at0 + k * 12);
          trailP.needsUpdate = true;
        }
        trailLast = cur;
      }
      if (spray > 0.05 && !p.air) for (let i = 0; i < 1 + spray * 4; i++) splash(lastFeet[i % 2], 1, 0.12 + spray * 0.35);
      const h = Math.min(dt, 1 / 30);
      dp.forEach((d, i) => {
        d.t -= h;
        d.v.y -= 2.6 * h;
        d.p.addScaledVector(d.v, h);
        const k = d.t > 0 ? d.k * Math.min(1, d.t * 6) : 0;
        drops.setMatrixAt(i, M4.makeScale(k, k, k).setPosition(d.p));
      });
      drops.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(root);
      root.traverse((c) => void ((c as THREE.InstancedMesh).isInstancedMesh && (c as THREE.InstancedMesh).dispose()));
      bin.forEach((b) => b.dispose());
    },
  };
  for (let i = 0; i < NP; i++) drops.setMatrixAt(i, M4.makeScale(0, 0, 0));
  melt(0);
  return view;
}
