/**
 * LA EMBOSCADA: justo cuando llega al bowl con el fuego, aparece LA MADRE (sin rostro) a los gritos con LA TABLA y el TUPPER, los suelta
 * entre él y los suyos y se va corriendo a ver al nene. Se corta la luz, vuela la tapa y baja ALGO: sólo se ven pies y sombras (los
 * tres rivales de verdad, sin mostrarlos: la cara recién en la pelea). La tabla queda donde se pelea. Lo filma `skiMode.ts`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { loadBroccoliParts } from '../creature/fight/brocoli';
import { createMatch, IDLE, stepMatch } from '../creature/fight/engine';
import { rivalFighter, type FighterModel } from '../creature/fight/fighter';
import { rivalView, type FighterView } from '../creature/fight/render';
import { BOARD, GROUND, makeBoard, preloadFightSet } from '../creature/fight/stage';
import { createAdult, type HandPose } from './adult';

/** Segundos: llega · lo ven · entra la madre · baja la tabla · golpe · la madre se va · tiembla · se corta la luz · vuela la tapa · bajan. */
export const AMB = { crowd: 1.7, mom: 3.1, over: 5.0, slam: 5.6, leave: 6.3, rattle: 7.0, dark: 7.9, pop: 8.7, feet: 9.2, who: 11.0, out: 12.6, war: 12.8, end: 14.2 };
/** Cuándo pisa la tabla cada uno (brócoli, huevo, quinoa). */
export const STOMP = [9.75, 10.2, 10.65];
const W = 0.2;
const D = 0.115;
const H = 0.062;

export interface Ambush {
  /** Centro de la tabla (en la mesa) y del tupper. */
  at: THREE.Vector3;
  box: THREE.Vector3;
  update(t: number, dt: number): void;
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

/** El TUPPER: caja de plástico esmerilado con tapa verde, cuatro trabas y un colchón de hojas. El mismo en la cocina y en la emboscada. */
export function makeTupper(keep: <T extends { dispose(): void }>(x: T) => T): { box: THREE.Group; lid: THREE.Group } {
  const box = new THREE.Group();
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
  return { box, lid };
}

/** Arma todo escondido. `z0` = el z de la pelea; el chizito llega por la derecha (+x). */
export async function createAmbush(scene: THREE.Scene, mine: FighterModel, z0: number, floorY: number): Promise<Ambush> {
  await preloadFightSet();
  const parts = await loadBroccoliParts();
  const at = new THREE.Vector3(0, 0, z0 + BOARD.dz);
  const group = new THREE.Group();
  scene.add(group);
  const board = makeBoard();
  board.castShadow = board.receiveShadow = true;
  scene.add(board);
  const mom = createAdult('madre');
  await mom.ready;
  mom.root.traverse((o) => (o.frustumCulled = false));
  scene.add(mom.root);
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => (bin.push(x), x);

  const { box, lid } = makeTupper(keep);
  group.add(box);

  // ── Los tres, con la guardia de la pelea (medio segundo de motor para que se acomoden) ──
  const spots: [number, number, number][] = [[0, 0.15, 0], [-0.075, 0.115, 0.3], [0.08, 0.11, -0.3]];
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
  // Vapor al volar la tapa.
  const puffM = keep(new THREE.MeshStandardMaterial({ color: '#f3fff2', roughness: 1, transparent: true, opacity: 0, depthWrite: false }));
  const puffG = keep(new THREE.IcosahedronGeometry(0.03, 2));
  const puffs = Array.from({ length: 12 }, (_, i) => {
    const p = new THREE.Mesh(puffG, puffM);
    p.userData.d = new THREE.Vector3(Math.cos(i * 2.4) * 0.11, 0.03 + ((i * 0.37) % 1) * 0.07, Math.sin(i * 2.4) * 0.08);
    group.add(p);
    return p;
  });

  const boxOff = new THREE.Vector3(-0.07, GROUND, 0);
  const carry = new THREE.Vector3();
  const update = (t: number, dt: number): void => {
    const sm = THREE.MathUtils.smoothstep;
    const after = t - AMB.slam;
    // ── La madre: entra caminando con la tabla como bandeja, se agacha sobre la mesa, la SUELTA y sale corriendo. ──
    const inn = sm(t, AMB.mom, AMB.over);
    const gone = Math.max(0, t - AMB.leave);
    const mx = -1.15 * (1 - inn) + gone * gone * 1.6;
    mom.root.visible = t > AMB.mom - 0.05 && gone < 1.3;
    mom.root.position.set(mx, floorY, 0.66);
    mom.root.rotation.y = Math.PI - 0.7 * sm(gone, 0, 0.4) + 0.35 * (1 - inn);
    const over = sm(t, AMB.over, AMB.slam - 0.14);
    const drop = Math.max(0, t - (AMB.slam - 0.14)) / 0.14;
    carry.set(mx, 0.36 + 0.012 * Math.abs(Math.sin(t * 7)) * (1 - over), 0.33);
    board.position.copy(carry).lerp(new THREE.Vector3(0, 0.13, at.z), over);
    board.rotation.set(0.05 * (1 - over) * Math.sin(t * 7), 0, 0.06 * (1 - over) * Math.sin(t * 6));
    if (drop > 0) board.position.y = Math.max(0, 0.13 * (1 - drop * drop));
    if (after > 0) {
      // Rebota apenas y queda.
      board.position.set(0, Math.abs(Math.sin(after * 15)) * 0.006 * Math.exp(-after * 9), at.z);
      board.rotation.set(0, 0, 0.012 * Math.sin(after * 30) * Math.exp(-after * 8));
    }
    const boardTop = board.position.clone();
    board.position.y += GROUND / 2;
    board.visible = t > AMB.mom - 0.05;
    const hands = sm(after, -0.12, 0.1);
    mom.root.updateMatrixWorld(true);
    const grab = (sd: number): HandPose => {
      // `sd` del mundo (+x) → mano contraria en su marco (nos mira de frente).
      const w = board.position.clone().add(new THREE.Vector3(sd * (BOARD.w / 2 - 0.03), -0.012, 0.09)).lerp(new THREE.Vector3(mx + sd * 0.3, 0.36, 0.2), hands);
      return { at: mom.root.worldToLocal(w), shape: hands > 0.3 ? 'flat' : 'tray', aim: hands > 0.3 ? undefined : { fingers: new THREE.Vector3(0, 0, 1), palm: new THREE.Vector3(0, 1, 0) } };
    };
    mom.update(dt, gone > 0.25 ? { lean: 0.15, walk: 1, rate: 8 } : { right: grab(1), left: grab(-1), lean: 0.1 + 0.36 * over * (1 - sm(after, 0.15, 0.7)), walk: inn < 0.98 ? 1 : 0, rate: 40 });

    // ── El tupper viaja arriba de la tabla; con el golpe salta, y queda temblando. ──
    group.position.copy(boardTop).add(boxOff);
    group.rotation.y = Math.PI / 2;
    group.visible = board.visible;
    const hop = after > 0 ? Math.abs(Math.sin(after * 8)) * 0.045 * Math.exp(-after * 4.2) : 0;
    const rattle = t > AMB.rattle && t < AMB.pop ? 0.35 + (0.65 * (t - AMB.rattle)) / (AMB.pop - AMB.rattle) : 0;
    box.position.y = hop;
    box.rotation.set(0, 0, after > 0 ? Math.sin(after * 17) * 0.09 * Math.exp(-after * 4) + Math.sin(t * 61) * 0.02 * rattle : 0);
    box.scale.y = after > 0 ? 1 - 0.2 * Math.exp(-after * 9) * Math.cos(after * 30) : 1;
    // La tapa sale volando para arriba y para atrás.
    const l = t - AMB.pop;
    lid.position.set(l > 0 ? l * 0.1 : 0, H + 0.001 + (l > 0 ? l * 0.95 - l * l * 1.1 : Math.abs(Math.sin(t * 43)) * 0.006 * rattle), l > 0 ? -l * 0.34 : 0);
    lid.rotation.set(l > 0 ? -l * 7 : 0, 0, l > 0 ? l * 2 : Math.sin(t * 37) * 0.06 * rattle);
    lid.visible = l < 1.1;
    puffM.opacity = l > 0 ? 0.5 * Math.max(0, 1 - l / 0.8) : 0;
    puffs.forEach((p) => {
      const d = p.userData.d as THREE.Vector3;
      const k = 1 - Math.exp(-Math.max(0, l) * 3.4);
      p.visible = l > 0 && l < 1.1;
      p.position.set(d.x * k * 1.3, H + d.y * k * 1.7, d.z * k * 1.3);
      p.scale.setScalar(0.25 + 0.75 * k);
    });
    // ── Bajan de a uno: un salto alto y PUM en la tabla; después avanzan pesados. ──
    gang.forEach(({ g, v, pose }, i) => {
      const land = STOMP[i];
      const out = THREE.MathUtils.clamp((t - land + 0.45) / 0.45, 0, 1);
      g.visible = t > land - 0.45;
      if (!g.visible) return;
      const [sx, sz, turn] = spots[i];
      const walk = Math.max(0, t - land - 0.5) * 0.012;
      g.position.set(THREE.MathUtils.lerp((i === 0 ? 0 : i === 1 ? -1 : 1) * 0.05, sx, out), -GROUND + Math.sin(out * Math.PI * 0.94 + 0.19) * 0.09 * (out < 1 ? 1 : 0), THREE.MathUtils.lerp(0, sz, out) + walk);
      g.rotation.y = turn * out;
      const squash = Math.max(0, 1 - Math.max(0, t - land) * 5) * (out >= 1 ? 1 : 0);
      v.apply({ ...pose, y: pose.y - 0.004 * squash + Math.sin(t * (3 + i * 0.6) + i) * 0.0009, tilt: Math.sin(t * 2 + i * 2) * 0.03 }, 0, dt);
    });
  };
  return {
    at,
    box: at.clone().add(boxOff),
    update,
    dispose() {
      gang.forEach((x) => x.v.dispose());
      mom.dispose();
      group.removeFromParent();
      board.removeFromParent();
      board.geometry.dispose();
      (board.material as THREE.Material).dispose();
      bin.forEach((b) => b.dispose());
    },
  };
}
