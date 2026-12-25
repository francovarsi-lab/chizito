/**
 * LA EMBOSCADA: la vianda de comida sana cae entre el chizito y el bowl, se le vuela la tapa y salen los tres matones (los MISMOS
 * de la pelea: EL BROCOLOCO, HUEVO RE DURO y MONSTRUO DE QUINOA). Esto arma y mueve la utilería; la escena la filma `climbMode.ts`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { loadBroccoliParts } from '../creature/fight/brocoli';
import { createMatch, IDLE, stepMatch } from '../creature/fight/engine';
import { rivalFighter, type FighterModel } from '../creature/fight/fighter';
import { rivalView, type FighterView } from '../creature/fight/render';
import { GROUND } from '../creature/fight/stage';
import { buildBlob } from './blob';

/** Segundos: cae la vianda · tiembla la tapa · vuela la tapa · hablan · se plantan · guerra · fin. */
export const AMB = { shadow: 1.7, slam: 3.0, rattle: 4.1, pop: 5.1, talk: 5.9, stand: 8.9, war: 10.4, end: 11.8 };
const W = 0.2;
const D = 0.115;
const H = 0.062;

export interface Ambush {
  group: THREE.Group;
  /** `t` segundos de escena; `talk` 0…1 abre la boca del brócoli. */
  update(t: number, dt: number, talk: number): void;
  /** Punto del mundo: 0 brócoli, 1 huevo, 2 quinoa (la cabeza). */
  head(i: number): THREE.Vector3;
  dispose(): void;
}

function label(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff6df';
  x.fillRect(0, 0, 512, 160);
  x.fillStyle = '#d8402f';
  x.fillRect(0, 0, 512, 10);
  x.fillRect(0, 150, 512, 10);
  x.fillStyle = '#1f7a45';
  x.textAlign = 'center';
  x.font = '400 68px "Bagel Fat One", Impact, sans-serif';
  x.fillText('COMIDA SANA', 256, 84);
  x.font = '800 38px "Baloo 2", sans-serif';
  x.fillStyle = '#d8402f';
  x.fillText('con amor, mamá ♥', 256, 130);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Arma todo escondido. `at` = dónde cae; `dir` = hacia dónde miran (hacia el chizito). */
export async function createAmbush(scene: THREE.Scene, mine: FighterModel, at: THREE.Vector3, dir: THREE.Vector3): Promise<Ambush> {
  const parts = await loadBroccoliParts();
  const group = new THREE.Group();
  group.position.copy(at);
  // +Z del grupo = hacia el chizito.
  group.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(group);
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (bin.push(x), x);

  // ── La vianda: caja de plástico esmerilado con tapa verde y cuatro trabas ──
  const box = new THREE.Group();
  group.add(box);
  const ring = new THREE.Shape();
  const rr = (s: THREE.Shape | THREE.Path, w: number, d: number, r: number): void => {
    s.moveTo(-w + r, -d).lineTo(w - r, -d).quadraticCurveTo(w, -d, w, -d + r).lineTo(w, d - r).quadraticCurveTo(w, d, w - r, d).lineTo(-w + r, d).quadraticCurveTo(-w, d, -w, d - r).lineTo(-w, -d + r).quadraticCurveTo(-w, -d, -w + r, -d);
  };
  rr(ring, W / 2, D / 2, 0.016);
  const hole = new THREE.Path();
  rr(hole, W / 2 - 0.0028, D / 2 - 0.0028, 0.014);
  ring.holes.push(hole);
  const plastic = keep(new THREE.MeshPhysicalMaterial({ color: '#cfeee2', roughness: 0.32, transparent: true, opacity: 0.62, clearcoat: 0.5, side: THREE.DoubleSide }));
  const walls = new THREE.Mesh(keep(new THREE.ExtrudeGeometry(ring, { depth: H, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2)), plastic);
  const floor = new THREE.Mesh(keep(new RoundedBoxGeometry(W - 0.004, 0.003, D - 0.004, 2, 0.0014).translate(0, 0.0015, 0)), plastic);
  const tag = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.11, 0.0344)), keep(new THREE.MeshStandardMaterial({ map: keep(label()), roughness: 0.7 })));
  tag.position.set(0, H * 0.5, D / 2 + 0.0006);
  tag.rotation.z = -0.03;
  const lidMat = keep(new THREE.MeshPhysicalMaterial({ color: '#23b26b', roughness: 0.4, clearcoat: 0.6 }));
  const lid = new THREE.Group();
  lid.add(new THREE.Mesh(keep(new RoundedBoxGeometry(W + 0.007, 0.009, D + 0.007, 4, 0.0042)), lidMat));
  lid.add(new THREE.Mesh(keep(new RoundedBoxGeometry(W - 0.03, 0.004, D - 0.03, 4, 0.0018).translate(0, 0.0055, 0)), lidMat));
  const latch = keep(new RoundedBoxGeometry(0.036, 0.018, 0.004, 3, 0.0018));
  for (const [x, z, r] of [[0, D / 2 + 0.006, 0], [0, -D / 2 - 0.006, 0], [W / 2 + 0.006, 0, Math.PI / 2], [-W / 2 - 0.006, 0, Math.PI / 2]]) {
    const m = new THREE.Mesh(latch, lidMat);
    m.position.set(x, -0.007, z);
    m.rotation.y = r;
    lid.add(m);
  }
  box.add(walls, floor, tag, lid);
  // Un colchón de hojas adentro: de ahí asoman.
  const leafG = keep(new THREE.SphereGeometry(0.02, 10, 7).scale(1, 0.28, 0.75));
  const leafM = keep(new THREE.MeshStandardMaterial({ color: '#5fb244', roughness: 0.7 }));
  const leaves = new THREE.InstancedMesh(leafG, leafM, 26);
  for (let i = 0; i < 26; i++) leaves.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(((i * 0.618) % 1 - 0.5) * (W - 0.045), 0.012 + 0.006 * ((i * 0.37) % 1), ((i * 0.414) % 1 - 0.5) * (D - 0.04)), new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 1.3, i * 2.1, i * 0.7)), new THREE.Vector3(1, 1, 1)));
  box.add(leaves);
  box.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = o.receiveShadow = true)));

  // ── Los tres, con la guardia de la pelea (medio segundo de motor para que se acomoden) ──
  const spots: [number, number, number][] = [[0, 0.115, 0], [-0.095, 0.075, 0.35], [0.1, 0.072, -0.35]];
  const gang: { g: THREE.Group; v: FighterView; pose: Parameters<FighterView['apply']>[0] }[] = [];
  for (const lv of [1, 2, 3]) {
    const model = rivalFighter(lv);
    const g = new THREE.Group();
    group.add(g);
    const v = rivalView(scene, model, lv, parts);
    g.add(v.root);
    const m = createMatch([mine, model]);
    for (let i = 0; i < 40; i++) stepMatch(m, [IDLE, IDLE]);
    const f = m.f[1];
    gang.push({ g, v, pose: { x: 0, y: f.y, tilt: 0, facing: -1, yaw: Math.PI / 2, roll: 0, qs: f.limbs.map((s) => [...s.q] as (typeof f.limbs)[number]['q']), broken: [], st: [...f.st], power: null, hp: f.hp } });
    v.root.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = true)));
  }
  const shadow = buildBlob();
  shadow.position.y = 0.003;
  group.add(shadow);
  // Vapor al volar la tapa.
  const puffM = keep(new THREE.MeshStandardMaterial({ color: '#f3fff2', roughness: 1, transparent: true, opacity: 0, depthWrite: false }));
  const puffG = keep(new THREE.IcosahedronGeometry(0.03, 2));
  const puffs = Array.from({ length: 12 }, (_, i) => {
    const p = new THREE.Mesh(puffG, puffM);
    p.userData.d = new THREE.Vector3(Math.cos(i * 2.4) * 0.11, 0.03 + ((i * 0.37) % 1) * 0.07, Math.sin(i * 2.4) * 0.08);
    group.add(p);
    return p;
  });

  const back = (x: number): number => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
  const update = (t: number, dt: number, talk: number): void => {
    group.visible = t >= AMB.shadow;
    // Cae girando apenas, se aplasta y rebota.
    const f = THREE.MathUtils.clamp((t - AMB.slam + 0.42) / 0.42, 0, 1);
    const after = t - AMB.slam;
    const hop = after > 0 ? Math.abs(Math.sin(after * 9)) * 0.022 * Math.exp(-after * 6) : 0;
    const rattle = t > AMB.rattle && t < AMB.pop ? (t - AMB.rattle) / (AMB.pop - AMB.rattle) : 0;
    box.visible = t > AMB.slam - 0.42;
    box.position.y = (1 - f * f) * 0.95 + hop;
    box.rotation.set(0, (1 - f) * 0.5, after > 0 ? Math.sin(after * 17) * 0.05 * Math.exp(-after * 5) + Math.sin(t * 61) * 0.02 * rattle : 0.12 * (1 - f));
    box.scale.y = after > 0 ? 1 - 0.22 * Math.exp(-after * 9) * Math.cos(after * 30) : 1.06;
    shadow.scale.setScalar(0.02 + 0.17 * THREE.MathUtils.smoothstep(t, AMB.shadow, AMB.slam));
    (shadow.material as THREE.MeshBasicMaterial).opacity = after < 0 ? 0.5 * THREE.MathUtils.smoothstep(t, AMB.shadow, AMB.slam) : 0;
    // La tapa sale volando para arriba y para atrás.
    const l = t - AMB.pop;
    lid.position.set(l > 0 ? l * 0.1 : 0, H + 0.001 + (l > 0 ? l * 0.95 - l * l * 1.1 : Math.abs(Math.sin(t * 43)) * 0.005 * rattle), l > 0 ? -l * 0.34 : 0);
    lid.rotation.set(l > 0 ? -l * 7 : 0, 0, l > 0 ? l * 2 : Math.sin(t * 37) * 0.05 * rattle);
    lid.visible = l < 1.1;
    puffM.opacity = l > 0 ? 0.7 * Math.max(0, 1 - l / 0.8) : 0;
    puffs.forEach((p) => {
      const d = p.userData.d as THREE.Vector3;
      const k = 1 - Math.exp(-Math.max(0, l) * 3.4);
      p.visible = l > 0 && l < 1.1;
      p.position.set(d.x * k * 1.3, H + d.y * k * 1.7, d.z * k * 1.3);
      p.scale.setScalar(0.25 + 0.75 * k);
    });
    gang.forEach(({ g, v, pose }, i) => {
      // Asoman adentro de la caja y saltan afuera, de a uno.
      const up = THREE.MathUtils.clamp((l - 0.08 - i * 0.12) / 0.35, 0, 1);
      const out = THREE.MathUtils.clamp((t - AMB.talk - 0.15 - i * 0.22) / 0.42, 0, 1);
      g.visible = up > 0;
      const [sx, sz, turn] = spots[i];
      g.position.set(THREE.MathUtils.lerp((i === 0 ? 0 : i === 1 ? -1 : 1) * 0.058, sx, out), -GROUND + (up < 1 ? -0.06 + 0.06 * back(up) : 0) + Math.sin(out * Math.PI) * 0.075, THREE.MathUtils.lerp(0, sz, out));
      g.rotation.y = turn * out;
      const breathe = Math.sin(t * (3 + i * 0.6) + i) * 0.0009;
      v.apply({ ...pose, y: pose.y + breathe, tilt: Math.sin(t * 2 + i * 2) * 0.03 }, 0, dt);
      v.face?.(i === 0 ? 0.1 + 0.8 * talk : 0.25 + 0.2 * Math.abs(Math.sin(t * 5 + i)), -1);
    });
  };
  update(0, 0, 0);
  return {
    group,
    update,
    head: (i) => gang[i].v.head(),
    dispose() {
      gang.forEach((x) => x.v.dispose());
      group.removeFromParent();
      shadow.geometry.dispose();
      (shadow.material as THREE.Material).dispose();
      bin.forEach((b) => b.dispose());
    },
  };
}
