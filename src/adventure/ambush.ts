/**
 * LA EMBOSCADA: justo cuando llega al bowl con el fuego, aparece LA MADRE (sin rostro) a los gritos con LA TABLA y el TUPPER, los suelta
 * entre él y los suyos y se va corriendo a ver al nene. Se corta la luz, queda sólo la puerta de la cocina abierta, atrás: a CONTRALUZ,
 * del tupper bajan los tres de a uno, cada uno a su manera (EL BROCOLOCO cae pesado, EL HUEVO rebota como gelatina, LA QUINOA se
 * vuelca grano por grano y se levanta). Se ven pies, sombras y siluetas: la cara, recién en la pelea. Lo filma `skiMode.ts`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { loadBroccoliParts } from '../creature/fight/brocoli';
import { createMatch, IDLE, stepMatch } from '../creature/fight/engine';
import { qAxis, qMul, qRot, type Q } from '../creature/fight/quat';
import { rivalFighter, type FighterModel } from '../creature/fight/fighter';
import { GRAIN } from '../creature/fight/rivals3d';
import { rivalView, type FighterView } from '../creature/fight/render';
import { BOARD, GROUND, makeBoard, preloadFightSet } from '../creature/fight/stage';
import { createAdult, type HandPose } from './adult';
import { glowTexture } from './candle';

/**
 * Segundos: lo ven · entra la madre · baja la tabla · golpe · se va · tiembla · se corta la luz · vuela la tapa · caen los tres (de a
 * uno) · los tres juntos, a contraluz · él contesta · avanzan · negro (la vela sigue prendida) · fin.
 */
export const AMB = { crowd: 1.2, mom: 2.7, over: 4.6, slam: 5.2, leave: 5.9, rattle: 6.6, dark: 7.5, pop: 8.4, bro: 9.3, egg: 11.6, qui: 13.9, all: 16.6, rico: 17.7, no: 19.3, out: 21.7, end: 22.7 };
/** Los pasos con que se le vienen encima. */
export const STEPS = [AMB.no + 0.35, AMB.no + 0.95, AMB.no + 1.55];
const W = 0.2;
const D = 0.115;
const H = 0.062;

export interface Ambush {
  /** Centro de la tabla (en la mesa) y del tupper. */
  at: THREE.Vector3;
  box: THREE.Vector3;
  /** Dónde para cada uno de los tres (mundo). */
  spots: THREE.Vector3[];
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
export function makeTupper(keep: <T extends { dispose(): void }>(x: T) => T): { box: THREE.Group; lid: THREE.Group; glow(k: number): void } {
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
  // A contraluz se enciende como un farol: el plástico y la etiqueta (el papel deja pasar la luz).
  const paper = tag.material as THREE.MeshStandardMaterial;
  plastic.emissive.set('#b9d6a8');
  paper.emissive.set('#ffffff');
  paper.emissiveMap = paper.map;
  const glow = (k: number): void => {
    plastic.emissiveIntensity = 0.42 * k;
    paper.emissiveIntensity = 0.3 * k;
  };
  glow(0);
  return { box, lid, glow };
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

  const { box, lid, glow: lantern } = makeTupper(keep);
  group.add(box);

  // ── Los tres, con la guardia de la pelea (medio segundo de motor para que se acomoden) ──
  const spots: [number, number, number][] = [[0, 0.155, 0], [-0.092, 0.12, 0.25], [0.095, 0.115, -0.25]];
  const LAND = [AMB.bro, AMB.egg, AMB.qui + 0.9];
  type Pose = Parameters<FighterView['apply']>[0];
  const gang: { g: THREE.Group; v: FighterView; pose: Pose; step(ph: number, amp: number): Pose }[] = [];
  for (const lv of [1, 2, 3]) {
    const model = rivalFighter(lv);
    const g = new THREE.Group();
    group.add(g);
    const v = rivalView(scene, model, lv, parts);
    g.add(v.root);
    const m = createMatch([mine, model]);
    for (let i = 0; i < 40; i++) stepMatch(m, [IDLE, IDLE]);
    const f = m.f[1];
    const pose: Pose = { x: 0, y: f.y, tilt: 0, facing: -1, yaw: Math.PI / 2, roll: 0, qs: f.limbs.map((s) => [...s.q] as Q), broken: [], st: [...f.st], power: null, hp: f.hp };
    const legs = model.limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'leg');
    const low = (qs: Q[]): number => Math.min(...legs.map(({ l, k }) => l.pivot[1] + qRot(qs[k], l.dir)[1] * l.reach));
    const low0 = low(pose.qs);
    // Un PASO: una pierna adelante y la otra atrás, la que viaja se levanta, y el cuerpo sube y baja sobre la que apoya.
    const step = (ph: number, amp: number): Pose => {
      const qs = pose.qs.map((q) => [...q] as Q);
      legs.forEach(({ l, k }, i) => {
        const a = ph + i * Math.PI;
        const lift = Math.max(0, Math.cos(a)) * amp * 0.9;
        qs[k] = qMul(qAxis([1, 0, 0], -Math.sign(l.pivot[2] || (i ? 1 : -1)) * lift), qMul(qAxis([0, 0, 1], amp * Math.sin(a)), qs[k]));
      });
      return { ...pose, qs, y: pose.y + low0 - low(qs), roll: 0.12 * amp * Math.sin(ph * 2) };
    };
    gang.push({ g, v, pose, step });
    v.root.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = true)));
  }
  // Nube: vapor al volar la tapa y polvo en cada caída.
  const puffM = keep(new THREE.SpriteMaterial({ map: keep(glowTexture('255,255,255', '255,255,255')), color: '#7d8a72', transparent: true, opacity: 0, depthWrite: false }));
  const puffs = Array.from({ length: 14 }, (_, i) => {
    const p = new THREE.Sprite(puffM);
    p.userData.d = new THREE.Vector3(Math.cos(i * 2.4) * 0.11, 0.03 + ((i * 0.37) % 1) * 0.07, Math.sin(i * 2.4) * 0.08);
    group.add(p);
    return p;
  });
  // La QUINOA se vuelca por el borde como arena: cada grano cae, queda en el montón y el montón se levanta.
  const NG = 2600;
  const grains = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(GRAIN * 1.15, 5, 3).scale(1, 0.72, 1)), keep(new THREE.MeshStandardMaterial({ color: '#ecd9a4', roughness: 0.6 })), NG);
  grains.frustumCulled = false;
  grains.castShadow = true;
  group.add(grains);
  const heap = Array.from({ length: NG }, (_, i) => {
    const r = Math.sqrt(((i * 0.618) % 1) * (0.35 + (0.65 * i) / NG)) * 0.036;
    const a = i * 2.399;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: Math.max(0, 0.02 * (i / NG) * (1 - r / 0.036)), t: 0.62 * (i / NG) + 0.05 * ((i * 0.37) % 1), u: ((i * 0.41) % 1) - 0.5 };
  });
  // LA PUERTA DE LA COCINA quedó abierta: un resplandor detrás de ellos.
  const glowM = keep(new THREE.MeshBasicMaterial({ map: keep(glowTexture('214,226,190', '150,170,120')), color: '#e6e2b8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.5, 1)), glowM);
  glow.position.set(at.x - 0.62, 0.1, at.z);
  glow.rotation.y = Math.PI / 2;
  scene.add(glow);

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
    // De noche el tupper no tapa la luz de atrás.
    box.traverse((o) => void (o.castShadow = t < AMB.dark));
    glowM.opacity = 0.62 * sm(t, AMB.dark + 0.4, AMB.dark + 1.1) * (1 - sm(t, AMB.out - 0.05, AMB.out + 0.1));
    glow.visible = glowM.opacity > 0;
    lantern(glowM.opacity);
    // La última nube: la tapa o la caída de cada uno.
    const from = [AMB.pop, ...LAND].filter((x) => x <= t).pop() ?? 99;
    const pu = t - from;
    const who = LAND.indexOf(from);
    puffM.opacity = pu > 0 ? 0.5 * Math.max(0, 1 - pu / 0.8) : 0;
    puffs.forEach((p) => {
      const d = p.userData.d as THREE.Vector3;
      const k = 1 - Math.exp(-Math.max(0, pu) * (who < 0 ? 3.4 : 6));
      p.visible = pu > 0 && pu < 1.1;
      if (who < 0) p.position.set(d.x * k * 1.3, H + d.y * k * 1.7, d.z * k * 1.3);
      else p.position.set(spots[who][0] + d.x * k * 0.75, 0.004 + d.y * k * 0.16, spots[who][1] + d.z * k * 0.9);
      p.scale.setScalar(who < 0 ? 0.03 + 0.07 * k : 0.014 + 0.034 * k);
    });
    // ── Bajan de a uno ──
    const march = STEPS.reduce((a, x) => a + sm(t, x - 0.42, x), 0);
    gang.forEach(({ g, v, step }, i) => {
      const u = t - LAND[i];
      const [sx, sz, turn] = spots[i];
      g.visible = i === 2 ? u > -0.12 : u > -0.4;
      if (!g.visible) return;
      let y = 0;
      let [wide, high] = [1, 1];
      let ph = 0;
      let amp = 0;
      if (i === 0) {
        // Pesado: cae de golpe, se hunde, se endereza y pisa dos veces.
        y = u < 0 ? 0.16 * -u * (1 - u * 2.4) * 2.5 : 0;
        const s = u > 0 ? Math.exp(-u * 7) : 0;
        high = 1 - 0.2 * s;
        wide = 1 + 0.13 * s;
        const w = sm(u, 0.45, 0.75) + sm(u, 0.85, 1.15);
        ph = w * Math.PI;
        amp = 0.42 * Math.sin(Math.min(1, w / 2) * Math.PI);
      } else if (i === 1) {
        // Gelatina: rebota tres veces, cada vez más bajo, y queda temblando.
        const hops = [0.34, 0.24, 0.16];
        let r = u;
        let h = 0.03;
        if (u < 0) y = 0.3 * -u;
        else
          for (const d of hops) {
            if (r < d) {
              y = h * 4 * (r / d) * (1 - r / d);
              break;
            }
            r -= d;
            h *= 0.42;
          }
        const w = u > 0 ? 0.3 * Math.exp(-u * 2.1) * Math.cos(u * 27) : -0.12;
        high = 1 - w;
        wide = 1 + w * 0.55;
      } else {
        // El montón se levanta: sube de golpe, se pasa y vuelve.
        const s = 1 - Math.exp(-Math.max(0, u + 0.12) * 5.5) * Math.cos(Math.max(0, u + 0.12) * 11);
        high = Math.max(0.04, s);
        wide = 1 + 0.55 * (1 - Math.min(1.15, s));
      }
      // Los tres pasos juntos.
      const st = march - Math.floor(march);
      if (march > 0) {
        ph = (march + i * 0.0) * Math.PI;
        amp = 0.45 * Math.sin(st * Math.PI) + 0.05;
      }
      g.position.set(sx, -GROUND + y, sz + march * 0.02);
      g.rotation.y = turn * (1 - 0.5 * Math.min(1, march));
      // El aplastón, desde el piso de la tabla.
      g.scale.set(wide, high, wide);
      g.position.y += GROUND * (1 - high);
      const p = step(ph, amp);
      v.apply({ ...p, y: p.y + Math.sin(t * (2.6 + i * 0.6) + i) * 0.0008, tilt: Math.sin(t * 1.7 + i * 2) * 0.03 }, 0, dt);
      // A ojos cerrados; EL BROCOLOCO los abre en la oscuridad justo antes de hablarle.
      v.face?.(0, -1, i > 0 || t < AMB.no);
    });
    // ── Los granos ──
    const gt = t - AMB.qui;
    grains.visible = gt > 0 && t < LAND[2] + 0.5;
    if (grains.visible) {
      const melt = 1 - sm(t, LAND[2] - 0.05, LAND[2] + 0.35);
      heap.forEach((p, i) => {
        const k = THREE.MathUtils.clamp((gt - p.t) / 0.3, 0, 1);
        const e = k * k;
        tmpV.set(lerp(spots[2][0] + p.u * 0.03, spots[2][0] + p.x, k), lerp(H + 0.004, p.y + 0.0015, e), lerp(D / 2 + 0.002, spots[2][1] + p.z, k));
        grains.setMatrixAt(i, tmpM.makeScale(k > 0 ? melt : 0, k > 0 ? melt : 0, k > 0 ? melt : 0).setPosition(tmpV));
      });
      grains.instanceMatrix.needsUpdate = true;
    }
  };
  const tmpV = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();
  const lerp = THREE.MathUtils.lerp;
  return {
    at,
    box: at.clone().add(boxOff),
    // (El grupo está girado: su adelante es +x.)
    spots: spots.map(([x, z]) => new THREE.Vector3(z, 0, -x).add(at).add(boxOff)),
    update,
    dispose() {
      gang.forEach((x) => x.v.dispose());
      mom.dispose();
      group.removeFromParent();
      glow.removeFromParent();
      grains.dispose();
      board.removeFromParent();
      board.geometry.dispose();
      (board.material as THREE.Material).dispose();
      bin.forEach((b) => b.dispose());
    },
  };
}
