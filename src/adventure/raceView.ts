/** LA CARRERA A LA COCINA, utilería: la tira de papel, los premios y trampas, la puerta de la cocina y los tres rivales sobre rodajas. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { broccoliGeometry, broccoliMaterial } from '../assets/procedural/broccoli';
import { loadBroccoliParts } from '../creature/fight/brocoli';
import { createMatch, IDLE, stepMatch } from '../creature/fight/engine';
import { rivalFighter, type FighterModel } from '../creature/fight/fighter';
import { qRot } from '../creature/fight/quat';
import { rivalView } from '../creature/fight/render';
import { GROUND } from '../creature/fight/stage';
import { ROOM } from '../render/Room';
import { Simplex3 } from '../util/noise';
import { glowTexture } from './candle';
import { DROP, dropAt, lineS, RACE, type Racer, type Track } from './race';

const F = ROOM.floorY;
/** La puerta de la cocina, en la pared de la izquierda, al final de la recta del frente. */
export const DOOR = { x: ROOM.cx - ROOM.sideX + 0.02, z: 0.66, w: 0.86, h: 1.95 };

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

/** Papel: la tira blanca con los bordes rayados, apenas arrugada. Se repite a lo largo (0,4 m). */
const paperTex = (): THREE.CanvasTexture => {
  const t = canvasTex(512, 512, (x) => {
    x.fillStyle = '#fbf3e2';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      const v = (i * 97.3) % 512;
      x.strokeStyle = i % 2 ? '#e9dcc2' : '#ffffff';
      x.lineWidth = 1 + (i % 3);
      x.beginPath();
      x.moveTo((i * 53) % 512, v);
      x.lineTo(((i * 53) % 512) + 60 + ((i * 31) % 120), v + ((i * 17) % 30) - 15);
      x.stroke();
    }
    for (let i = 0; i < 4; i++) for (const s of [0, 1]) {
      x.fillStyle = (i + s) % 2 ? '#ffffff' : '#e0262b';
      x.fillRect(s ? 472 : 0, i * 128, 40, 128);
    }
    x.fillStyle = '#2f9fd4';
    for (const v of [0, 256]) x.fillRect(250, v + 40, 12, 120);
  });
  t.wrapT = THREE.RepeatWrapping;
  return t;
};

export interface RaceView {
  frame(frame: number, dt: number): void;
  /** Un corredor (1..3) en su lugar. */
  rival(i: number, c: Racer, dt: number): void;
  rivalAt(i: number, p: THREE.Vector3, yaw: number, dt: number): void;
  /** Destello en las ruedas: `k` 0..1 y de qué color. */
  spark(i: number, at: THREE.Vector3, k: number, color: string): void;
  /** Puerta: 0 cerrada, 1 abierta. */
  door(k: number): void;
  dispose(): void;
}

export async function buildRaceView(scene: THREE.Scene, t: Track, mine: FighterModel): Promise<RaceView> {
  const parts = await loadBroccoliParts();
  const root = new THREE.Group();
  root.name = 'carrera';
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T): T => (bin.push(d), d);
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, to: THREE.Object3D = root): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  const noise = new Simplex3(9);
  const yawAt = (s: number): number => {
    const c = t.at(s);
    return Math.atan2(c.tx, -c.tz);
  };
  /** Apoya algo sobre la pista mirando para adelante (−Z local = hacia donde se corre). */
  const lay = (o: THREE.Object3D, s: number, w: number, y = 0, turn = 0): void => {
    const [x, z] = t.point(s, w);
    o.position.set(x, F + y, z);
    o.rotation.y = -yawAt(s) + turn;
  };

  // ── La tira de papel, con los bordes apenas levantados. ──
  {
    const N = Math.round(t.len / 0.04);
    const W = [-RACE.half - 0.012, -RACE.half + 0.02, 0, RACE.half - 0.02, RACE.half + 0.012];
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * t.len;
      W.forEach((w, k) => {
        const [x, z] = t.point(s, w);
        const lift = k === 0 || k === 4 ? 0.0035 + 0.0035 * noise.noise(s * 3, k, 2) : 0;
        pos.push(x, F + 0.0016 + lift, z);
        uv.push((w + RACE.half + 0.012) / (2 * RACE.half + 0.024), (i / N) * Math.round(t.len / 0.4));
        if (i < N && k < 4) {
          const a = i * 5 + k;
          idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5);
        }
      });
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = mesh(g, keep(new THREE.MeshStandardMaterial({ map: keep(paperTex()), color: '#efe6d6', roughness: 0.92, side: THREE.DoubleSide })));
    m.castShadow = false;
    m.frustumCulled = false;
  }

  // ── Llegada: damero en el papel y un pasacalle entre dos palitos. ──
  const check = keep(canvasTex(256, 64, (x) => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j) % 2 ? '#0d1024' : '#ffffff';
      x.fillRect(i * 16, j * 16, 16, 16);
    }
  }));
  const L = lineS(t);
  const strip = mesh(keep(new THREE.PlaneGeometry(RACE.half * 2, 0.1).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ map: check, roughness: 0.9 })));
  lay(strip, L, 0, 0.0026);
  const wood = keep(new THREE.MeshStandardMaterial({ color: '#d4a15e', roughness: 0.85 }));
  const arch = new THREE.Group();
  const pole = keep(new THREE.CylinderGeometry(0.0055, 0.0055, 0.3, 12).translate(0, 0.15, 0));
  for (const s of [-1, 1]) mesh(pole, wood, s * (RACE.half + 0.035), 0, 0, arch);
  const sign = keep(canvasTex(1024, 200, (x) => {
    x.fillStyle = '#e0262b';
    x.fillRect(0, 0, 1024, 200);
    x.fillStyle = '#fff';
    x.font = '400 128px "Bagel Fat One", Impact, sans-serif';
    x.textAlign = 'center';
    x.fillText('A LA COCINA', 512, 146);
    for (let i = 0; i < 32; i++) {
      x.fillStyle = i % 2 ? '#0d1024' : '#fff';
      x.fillRect(i * 32, 0, 32, 16);
      x.fillRect(i * 32 + (i % 2 ? -32 : 32), 184, 32, 16);
    }
  }));
  const cloth = new THREE.PlaneGeometry(RACE.half * 2 + 0.07, 0.088, 24, 2);
  {
    const p = cloth.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) - 0.012 * (1 - (p.getX(i) / 0.235) ** 2), 0.006 * Math.sin(p.getX(i) * 40));
    cloth.computeVertexNormals();
  }
  // Se lee viniendo: la cara de la tela mira hacia los que llegan (+Z local).
  mesh(keep(cloth), keep(new THREE.MeshStandardMaterial({ map: sign, roughness: 0.9, side: THREE.DoubleSide })), 0, 0.25, 0, arch);
  lay(arch, L, 0);
  root.add(arch);

  // ── Flechas de cartón por afuera de las curvas cerradas. ──
  const arrow = keep(canvasTex(256, 128, (x) => {
    x.fillStyle = '#ffd23f';
    x.fillRect(0, 0, 256, 128);
    x.strokeStyle = '#0d1024';
    x.lineWidth = 22;
    x.lineJoin = 'miter';
    for (const k of [34, 104, 174]) {
      x.beginPath();
      x.moveTo(k, 22);
      x.lineTo(k + 42, 64);
      x.lineTo(k, 106);
      x.stroke();
    }
  }));
  const arrowL = keep(arrow.clone());
  arrowL.wrapS = THREE.RepeatWrapping;
  arrowL.repeat.x = -1;
  const board = keep(new THREE.BoxGeometry(0.13, 0.065, 0.003).translate(0, 0.05, 0));
  const plain = keep(new THREE.MeshStandardMaterial({ color: '#c9a877', roughness: 0.95 }));
  const face = [arrow, arrowL].map((map) => keep(new THREE.MeshStandardMaterial({ map, roughness: 0.9 })));
  for (let s = 0, last = -9; s < t.len; s += 0.1) {
    const b = t.bend(s + 0.25);
    if (Math.abs(b) < 1.3 || s - last < 0.9) continue;
    last = s;
    const m = new THREE.Mesh(board, [plain, plain, plain, plain, face[b > 0 ? 0 : 1], plain]);
    m.castShadow = true;
    lay(m, s + 0.3, -Math.sign(b) * (RACE.half + 0.05), 0, Math.sign(b) * -0.35);
    root.add(m);
  }

  // ── Aceite (acelera): un charquito dorado con flechas. Ketchup (trompo): un manchón rojo y gordo. ──
  const blob = (r: number, h: number, seed: number): THREE.BufferGeometry => {
    const g = keep(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2));
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(z, x);
      const k = r * (1 + 0.2 * noise.noise(Math.cos(a) * 1.3, Math.sin(a) * 1.3, seed));
      uv.setXY(i, 0.5 + x * 0.5, 0.5 - z * 0.5);
      p.setXYZ(i, x * k, h * Math.pow(y, 0.6), z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const oilTex = keep(canvasTex(256, 256, (x) => {
    x.fillStyle = '#ffb81c';
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#fffbe0';
    x.lineWidth = 24;
    x.lineCap = x.lineJoin = 'round';
    for (const k of [92, 142, 192]) {
      x.beginPath();
      x.moveTo(82, k);
      x.lineTo(128, k - 40);
      x.lineTo(174, k);
      x.stroke();
    }
  }));
  const oil = keep(new THREE.MeshPhysicalMaterial({ map: oilTex, roughness: 0.12, clearcoat: 1, emissive: '#ff9a00', emissiveIntensity: 0.22, emissiveMap: oilTex }));
  t.pads.forEach((p, i) => {
    const m = mesh(blob(0.07, 0.004, i * 3), oil);
    m.castShadow = false;
    lay(m, p.s, p.w, 0.001);
    root.add(m);
  });
  const ketchup = keep(new THREE.MeshPhysicalMaterial({ color: '#c3150f', roughness: 0.2, clearcoat: 1 }));
  t.puddles.forEach((p, i) => {
    const m = mesh(blob(p.r, 0.007, 20 + i * 5), ketchup);
    lay(m, p.s, p.w, 0.001, i);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.9 + i;
      mesh(blob(0.007 + 0.004 * (k % 3), 0.004, k), ketchup, Math.cos(a) * p.r * 1.45, 0, Math.sin(a) * p.r * 1.45, m);
    }
  });
  // ── Ladrillitos: lo peor que se puede pisar. ──
  const stud = new THREE.CylinderGeometry(0.0052, 0.0052, 0.0042, 14);
  const brick = keep(mergeGeometries([
    new THREE.BoxGeometry(0.05, 0.02, 0.033).translate(0, 0.01, 0),
    ...[-1, 0, 1].flatMap((x) => [-1, 1].map((z) => stud.clone().translate(x * 0.0165, 0.022, z * 0.0083))),
  ]));
  const plastic = ['#e0262b', '#2166d1', '#2fa84f', '#8a4fd0'].map((color) => keep(new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.6 })));
  for (const b of t.bricks) lay(mesh(brick, plastic[b.c % 4]), b.s, b.w, 0.001, b.yaw);

  // ── Brócolis que se le caen al nene: sombra que crece y PAF. ──
  const veg = keep(broccoliMaterial());
  const dark = keep(new THREE.MeshBasicMaterial({ color: '#141020', transparent: true, opacity: 0.4, depthWrite: false }));
  const disc = keep(new THREE.CircleGeometry(0.05, 32).rotateX(-Math.PI / 2));
  const drops = t.drops.map((d, i) => {
    const m = mesh(keep(broccoliGeometry(31 + i, false)), veg);
    const shade = mesh(disc, dark);
    shade.castShadow = shade.receiveShadow = false;
    lay(shade, d.s, d.w, 0.0036);
    lay(m, d.s, d.w, 0.012, i);
    return { d, m, shade, at: m.position.clone() };
  });

  // ── La puerta de la cocina: marco blanco, luz cálida y el horno prendido al fondo. ──
  const door = new THREE.Group();
  door.position.set(DOOR.x, F, DOOR.z);
  door.rotation.y = Math.PI / 2; // +Z local = hacia la habitación
  root.add(door);
  const white = keep(new THREE.MeshStandardMaterial({ color: '#fdfaf6', roughness: 0.5 }));
  const oven = keep(canvasTex(256, 384, (x) => {
    x.fillStyle = '#4a2f26';
    x.fillRect(0, 0, 256, 384);
    x.fillStyle = '#2b1a17';
    x.fillRect(0, 0, 256, 50);
    for (let i = 0; i < 4; i++) {
      x.fillStyle = '#ffd98f';
      x.beginPath();
      x.arc(40 + i * 58, 25, 12, 0, 7);
      x.fill();
    }
    const o = x.createRadialGradient(128, 260, 10, 128, 220, 170);
    o.addColorStop(0, '#fff7c4');
    o.addColorStop(0.4, '#ffb02e');
    o.addColorStop(1, '#e2420c');
    x.fillStyle = o;
    x.fillRect(26, 100, 204, 210);
    x.fillStyle = '#c9a98f';
    x.fillRect(18, 70, 220, 13);
    x.strokeStyle = '#5a2a18';
    x.lineWidth = 6;
    for (const y of [168, 238]) {
      x.beginPath();
      x.moveTo(26, y);
      x.lineTo(230, y);
      x.stroke();
    }
  }));
  // La cocina no está modelada: el vano traza el rayo contra una caja (piso en damero, azulejos, horno), así tiene fondo de verdad.
  const inside = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(DOOR.w, DOOR.h).translate(0, DOOR.h / 2, 0)),
    keep(
      new THREE.ShaderMaterial({
        uniforms: { oven: { value: oven } },
        vertexShader: 'varying vec3 p; varying vec3 c; void main(){ p = position; c = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform sampler2D oven; varying vec3 p; varying vec3 c;
          vec3 lin(float r, float g, float b){ return pow(vec3(r, g, b), vec3(2.2)); }
          float grid(vec2 u){ vec2 f = abs(fract(u) - .5), w = fwidth(u); return 1. - smoothstep(.47 - max(w.x, w.y), .49, max(f.x, f.y)); }
          void main(){
            vec3 d = p - c;
            const float D = 1.7, X = .95, O = 1.25;
            float tb = (-D - c.z) / d.z, tx = ((d.x > 0. ? X : -X) - c.x) / d.x, tf = d.y < 0. ? -c.y / d.y : 1e5, t = min(tb, min(tx, tf));
            vec3 q = c + d * t, k;
            if (t == tf) {
              vec2 u = q.xz / .19, w = fwidth(u);
              vec2 s = smoothstep(-w, w, abs(fract(u * .5) - .5) - .25);
              k = mix(lin(.72, .33, .16), lin(.98, .89, .72), mix(s.x, 1. - s.x, s.y));
            } else {
              vec2 u = (t == tb ? q.xy : q.zy) / vec2(.16, .1);
              k = q.y < 1.15 ? mix(lin(.62, .85, .82), lin(.86, .97, .94), grid(u)) : lin(1., .82, .5);
              if (t == tx) k *= .8;
            }
            // Luz del horno: cae con la distancia.
            k *= vec3(1., .82, .55) * (.42 + 1.5 * exp(-length(q - vec3(0., .4, -O)) * 1.7));
            vec3 o = c + d * ((-O - c.z) / d.z);
            vec2 v = vec2(o.x / .64 + .5, o.y / .96);
            if (v.x > 0. && v.x < 1. && v.y > 0. && v.y < 1. && (-O - c.z) / d.z < t) k = texture2D(oven, v).rgb * (texture2D(oven, v).r > .75 ? 1.5 : 1.);
            gl_FragColor = vec4(k, 1.);
          }`,
      }),
    ),
  );
  inside.position.z = -0.004;
  door.add(inside);
  for (const s of [-1, 1]) mesh(keep(new THREE.BoxGeometry(0.075, DOOR.h + 0.07, 0.03)), white, s * (DOOR.w / 2 + 0.037), (DOOR.h + 0.07) / 2, 0, door);
  mesh(keep(new THREE.BoxGeometry(DOOR.w, 0.075, 0.03)), white, 0, DOOR.h + 0.035, 0, door);
  const leaf = new THREE.Group();
  leaf.position.set(-DOOR.w / 2, 0, 0.018);
  door.add(leaf);
  const teal = keep(new THREE.MeshStandardMaterial({ color: '#2a9d9a', roughness: 0.55 }));
  mesh(keep(new THREE.BoxGeometry(DOOR.w, DOOR.h, 0.03).translate(DOOR.w / 2, DOOR.h / 2, 0)), teal, 0, 0, 0, leaf);
  const panel = keep(new THREE.MeshStandardMaterial({ color: '#23807f', roughness: 0.6 }));
  mesh(keep(new THREE.SphereGeometry(0.032, 20, 14)), keep(new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.3 })), DOOR.w - 0.07, 0.92, 0.045, leaf);
  for (const [y, h] of [[0.5, 0.7], [1.38, 0.8]]) mesh(keep(new THREE.BoxGeometry(DOOR.w - 0.26, h, 0.036).translate(DOOR.w / 2, y, 0)), panel, 0, 0, 0, leaf);
  const beamTex = keep(canvasTex(128, 128, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,190,90,.75)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }));
  const beam = new THREE.Mesh(keep(new THREE.PlaneGeometry(DOOR.w, 1.2).rotateX(-Math.PI / 2).translate(0, 0.0045, 0.6)), keep(new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  door.add(beam);
  const setDoor = (k: number): void => {
    leaf.rotation.y = -1.72 * k;
    (beam.material as THREE.MeshBasicMaterial).opacity = k;
  };
  setDoor(1);

  // ── Los tres rivales de la pelea, parados sobre rodajas (zanahoria, tomate, pepino). ──
  const slice = (skin: string, flesh: string, core: string, dots: boolean): THREE.Material[] => {
    const map = keep(canvasTex(256, 256, (x) => {
      x.fillStyle = flesh;
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = core;
      x.beginPath();
      x.arc(128, 128, 62, 0, 7);
      x.fill();
      x.strokeStyle = core;
      x.lineWidth = 5;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        x.beginPath();
        x.moveTo(128 + Math.cos(a) * 60, 128 + Math.sin(a) * 60);
        x.lineTo(128 + Math.cos(a) * (dots ? 70 : 104), 128 + Math.sin(a) * (dots ? 70 : 104));
        x.stroke();
        if (!dots) continue;
        x.fillStyle = flesh;
        x.beginPath();
        x.ellipse(128 + Math.cos(a) * 42, 128 + Math.sin(a) * 42, 13, 6, a, 0, 7);
        x.fill();
      }
    }));
    const m = keep(new THREE.MeshPhysicalMaterial({ map, roughness: 0.45, clearcoat: 0.4 }));
    return [keep(new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.4, clearcoat: 0.4 })), m, m];
  };
  const SL = [slice('#f07818', '#ff9a34', '#ffb45e', false), slice('#d8281e', '#f0584a', '#ffb09a', true), slice('#2f7d32', '#d8f0b0', '#c0e08e', true)];
  const R = 0.0165;
  const tire = keep(new THREE.CylinderGeometry(R, R, 0.007, 36).rotateZ(Math.PI / 2));
  const gang = [1, 2, 3].map((lv) => {
    const model = rivalFighter(lv);
    const g = new THREE.Group();
    root.add(g);
    const v = rivalView(scene, model, lv, parts);
    g.add(v.root);
    const m = createMatch([mine, model]);
    for (let i = 0; i < 40; i++) stepMatch(m, [IDLE, IDLE]);
    const f = m.f[1];
    const qs = f.limbs.map((s) => [...s.q] as (typeof f.limbs)[number]['q']);
    // Las ruedas, a la altura de cada pie (el costado `s` del luchador es −X mirando hacia +Z).
    const feet = model.limbs.flatMap((l, i) => (l.role === 'leg' ? [l.pivot[2] + qRot(qs[i], l.dir)[2] * l.reach] : []));
    const x = Math.max(0.012, ...feet.map(Math.abs));
    const wheels = [-x, x].map((q) => {
      const w = new THREE.Mesh(tire, SL[lv - 1]);
      w.castShadow = true;
      w.position.set(q, R, 0);
      g.add(w);
      return w;
    });
    v.root.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = true)));
    return { g, v, wheels, bank: 0, ang: 0, t: lv, pose: { x: 0, y: f.y - GROUND + R, tilt: 0, facing: -1 as const, yaw: Math.PI / 2, roll: 0, qs, broken: [], st: [...f.st], power: null, hp: f.hp } };
  });
  const setRival = (i: number, x: number, z: number, yaw: number, v: number, bank: number, dt: number): void => {
    const k = gang[i - 1];
    k.bank += (bank - k.bank) * Math.min(1, dt * 7);
    k.ang += (v * dt) / R;
    k.t += dt;
    k.g.position.set(x, F + 0.002, z);
    // La cara mira a +Z del grupo; se inclina adentro de la curva.
    k.g.rotation.set(0, Math.PI - yaw, 0);
    k.g.rotateZ(k.bank);
    k.wheels.forEach((w) => (w.rotation.x = k.ang));
    k.v.apply({ ...k.pose, y: k.pose.y + Math.abs(Math.sin(k.ang * 0.5)) * 0.0012, tilt: Math.sin(k.t * 7) * 0.05 }, 0, dt);
  };

  // ── Fuego en las ruedas (derrape y turbo), uno por corredor. ──
  const glow = keep(glowTexture());
  const sparks = [0, 1, 2, 3].map(() => {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
    root.add(s);
    return s;
  });

  scene.add(root);
  return {
    frame(frame) {
      for (const { d, m, shade, at } of drops) {
        const q = dropAt(d, frame);
        const u = (frame + d.ph) % d.every;
        const fall = THREE.MathUtils.clamp((u - DROP.warn + 24) / 24, 0, 1);
        const end = THREE.MathUtils.clamp((u - DROP.warn - DROP.lie + 30) / 30, 0, 1);
        shade.visible = u < DROP.warn;
        shade.scale.setScalar(0.25 + 0.85 * q.warn);
        m.visible = u > DROP.warn - 24 && end < 1;
        const hop = u >= DROP.warn ? Math.abs(Math.sin((u - DROP.warn) * 0.16)) * 0.03 * Math.exp(-(u - DROP.warn) * 0.09) : 0;
        m.position.set(at.x, at.y + 0.95 * (1 - fall * fall) + hop, at.z);
        m.rotation.set(1.25 * fall + (1 - fall) * u * 0.2, d.ph, 0.2 * end);
        m.scale.setScalar(1.35 * (1 - end ** 3));
      }
      oil.emissiveIntensity = 0.24 + 0.16 * Math.sin(frame * 0.16);
    },
    rival(i, c, dt) {
      const spin = c.spin ? (1 - c.spin / RACE.spin) * Math.PI * 4 : 0;
      setRival(i, c.x, c.z, c.yaw + spin + c.drift * 0.35, Math.hypot(c.vx, c.vz), c.steer * 0.22, dt);
    },
    rivalAt: (i, p, yaw, dt) => setRival(i, p.x, p.z, yaw, 0.6, 0, dt),
    spark(i, at, k, color) {
      const s = sparks[i];
      s.visible = k > 0.01;
      const r = 0.02 + 0.045 * k * (0.8 + 0.4 * Math.random());
      s.scale.setScalar(r);
      s.position.copy(at).setY(F + r * 0.5); // entero sobre el piso: si lo cruza, se ve el corte
      s.material.opacity = Math.min(1, k);
      s.material.color.set(color);
    },
    door: setDoor,
    dispose() {
      gang.forEach((x) => x.v.dispose());
      root.removeFromParent();
      bin.forEach((b) => b.dispose());
    },
  };
}
