/**
 * LA VELA agarrada de verdad: los brazos la aprietan de los dos lados y ella queda DONDE los brazos llegan (varas rígidas: el punto
 * de agarre se acerca hasta que las dos la tocan). Acompaña al cuerpo, y la llama se echa atrás con la velocidad.
 */
import * as THREE from 'three';
import type { FighterModel } from '../creature/fight/fighter';
import type { V3 } from '../creature/types';

/** Textura redonda que se desvanece (brillo de la vela, bola de fuego). */
/** Resplandor redondo: centro blanco, `mid` y `edge` = tintes (r,g,b) hacia afuera. */
export function glowTexture(mid = '255,220,140', edge = '255,140,40'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, `rgba(${mid},.8)`);
  g.addColorStop(1, `rgba(${edge},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface CandleRig {
  /** Dirección de cada brazo que la agarra (marco del luchador), el punto de agarre y a qué altura de la vela; `lift` 0 = adelante del pecho, 1 = en alto, sobre la frente. */
  arms(lift: number): { dirs: Map<number, V3>; grip: V3; frac: number };
  /** La pone en el agarre, siguiendo al cuerpo (`c`, `q`); `frac` = a qué altura de la vela están las manos (0 = abajo); `lean` = cruzada (rad), como una espada en la espalda. */
  hold(c: THREE.Vector3, q: THREE.Quaternion, grip: V3, frac?: number, lean?: number): void;
  /** Suelta, parada en un punto (la base). */
  stand(base: THREE.Vector3, tilt?: THREE.Quaternion): void;
  /** Tamaño de la llama (0 apagada … 1) y viento que le pega (m/s, mundo). */
  fire(k: number, wind?: THREE.Vector3): void;
  /** Brillo extra (la señal). */
  glow(size: number, opacity: number): void;
  tip(out?: THREE.Vector3): THREE.Vector3;
  home(): THREE.Vector3;
  reset(): void;
  dispose(): void;
}

const RADIUS = 0.006;
const HEIGHT = 0.07;

export function createCandle(scene: THREE.Scene, cake: THREE.Object3D, model: FighterModel, rootPoint: (v: readonly number[]) => THREE.Vector3): CandleRig {
  const vela = cake.getObjectByName('vela')!;
  const flame = vela.children[1] as THREE.Mesh;
  const base = (vela.children[0] as THREE.Mesh).position.clone().add(new THREE.Vector3(0, -HEIGHT / 2, 0));
  const flameHome = flame.position.clone();
  const tex = glowTexture();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#ffc46b', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  halo.frustumCulled = false;
  scene.add(halo);
  const movable = model.limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'arm' && !l.rigid);
  const left = movable.find(({ l }) => l.dir[2] < 0);
  const right = movable.find(({ l }) => l.dir[2] >= 0);
  const pair = left && right ? [left, right] : movable.slice(0, 2);
  const top = Math.max(...model.body.map((b) => Math.max(b.a[1], b.b[1]) + b.r));
  const front = Math.max(...model.body.map((b) => b.r)) + RADIUS + 0.001;
  const up = new THREE.Vector3(0, 1, 0);
  let k = 1;
  const wind = new THREE.Vector3();
  const place = (at: THREE.Vector3, q: THREE.Quaternion): void => {
    vela.quaternion.copy(q);
    vela.position.copy(cake.worldToLocal(at.clone())).sub(base.clone().applyQuaternion(q));
    vela.updateMatrixWorld(true);
  };
  const tip = (out = new THREE.Vector3()): THREE.Vector3 => flame.getWorldPosition(out);
  return {
    arms(lift) {
      // LOS DOS brazos estirados y la vela ENTRE las manos, bien separada del cuerpo (pegada al costado, los brazos no se veían). En alto,
      // la base queda sobre la frente: la cara que le dibujaron se ve entera.
      const [x0, x1] = [front + 0.007, front - 0.001];
      const y1 = top - 0.003;
      const grip: [number, number, number] = [x0 + (x1 - x0) * lift, y1 * lift, 0];
      const frac = 0.32 - 0.25 * lift;
      // Un chupetín o una vara atravesada no se mueven: la vela va pegada a la primera que haya.
      if (!pair.length) return { dirs: new Map(), grip, frac };
      for (let i = 0; i < 6; i++)
        for (const { l } of pair) {
          const d = grip.map((g, j) => g - l.pivot[j]);
          const len = Math.hypot(...d);
          const over = len - l.reach * 0.93;
          if (over > 0) for (let j = 0; j < 3; j++) grip[j] -= (d[j] / len) * over;
        }
      // Nunca adentro del cuerpo: más arriba, la punta redonda deja más lugar.
      const r = front - RADIUS;
      const up = Math.max(0, grip[1] - (top - r));
      grip[0] = Math.max(grip[0], Math.sqrt(Math.max(0, r * r - up * up)) + RADIUS);
      const dirs = new Map<number, V3>();
      pair.forEach(({ l, k: i }) => {
        const side = Math.sign(l.pivot[2] - grip[2]) || 1;
        dirs.set(i, [grip[0] - l.pivot[0], grip[1] - l.pivot[1], grip[2] + side * (RADIUS + 0.0015) - l.pivot[2]]);
      });
      return { dirs, grip, frac };
    },
    hold(c, q, grip, frac = 0.3, lean = 0) {
      // La vela va derecha en el cuerpo: su eje es el "arriba" del chizito (eje X de la raíz).
      const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      if (lean) axis.applyAxisAngle(rootPoint([1, 0, 0]).sub(rootPoint([0, 0, 0])).applyQuaternion(q).normalize(), lean);
      place(rootPoint(grip).applyQuaternion(q).add(c).addScaledVector(axis, -HEIGHT * frac), new THREE.Quaternion().setFromUnitVectors(up, axis));
    },
    stand: (at, tilt) => place(at, tilt ?? new THREE.Quaternion()),
    fire(kk, w) {
      k = kk;
      flame.userData.k = Math.max(0.001, kk);
      if (w) wind.lerp(w, 0.2);
      const lean = wind.clone().multiplyScalar(-0.35).clampLength(0, 1.1);
      const local = lean.applyQuaternion(vela.quaternion.clone().invert());
      flame.quaternion.setFromUnitVectors(up, new THREE.Vector3(local.x, 1, local.z).normalize());
      flame.position.copy(flameHome).add(new THREE.Vector3(local.x, 0, local.z).multiplyScalar(0.006));
      halo.position.copy(tip());
      halo.scale.setScalar(0.03 + 0.05 * kk);
      halo.material.opacity = 0.75 * kk;
    },
    glow(size, opacity) {
      halo.position.copy(tip());
      halo.scale.setScalar(size);
      halo.material.opacity = opacity * k;
    },
    tip,
    home: () => cake.localToWorld(base.clone()),
    reset() {
      vela.position.set(0, 0, 0);
      vela.quaternion.identity();
      flame.quaternion.identity();
      flame.position.copy(flameHome);
      flame.userData.k = 1;
      halo.material.opacity = 0;
    },
    dispose() {
      this.reset();
      scene.remove(halo);
      tex.dispose();
      halo.material.dispose();
    },
  };
}
