/** Lo que comparten las escenas filmadas (escalada, cima, esquí, emboscada): cámara con lente y temblor, sol, público del bowl y "una vez". */
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Game } from '../creature/fight/mount';

export interface Shots {
  /** `rate` por segundo; `cut` = corte seco; `roll` inclina el cuadro; `up` = para dónde es arriba (bajando una pared, la pared). */
  to(eye: THREE.Vector3, look: THREE.Vector3, rate: number, focal: number, dt: number, cut?: boolean, roll?: number, up?: THREE.Vector3): void;
  /** Temblor (m); se apaga solo. */
  shake(k: number): void;
  sun(p: THREE.Vector3): void;
  /** Foco: a qué y qué tan ancha la banda nítida. */
  focus(p: THREE.Vector3, band?: number): void;
  /** Golpe de color en los bordes. */
  hit(k?: number): void;
  /** True en el primer cuadro de cada plano. */
  is(shot: number): boolean;
  once(id: string, at: boolean, f: () => void): void;
  /** Empieza otra escena: olvida planos y lo que ya pasó una vez. */
  reset(): void;
  tick(dt: number): void;
}

export function createShots(g: Game): Shots {
  const cam = g.stage.camera;
  const pos = cam.position.clone();
  const look = cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(0.3).add(pos);
  let lens = cam.getFocalLength();
  let shk = 0;
  let last = -1;
  const done = new Set<string>();
  const r = (): number => (Math.random() - 0.5) * shk;
  return {
    to(eye, at, rate, focal, dt, cut = false, roll = 0, up) {
      const k = cut ? 1 : 1 - Math.exp(-dt * rate);
      pos.lerp(eye, k);
      look.lerp(at, k);
      lens += (focal - lens) * (cut ? 1 : Math.min(1, dt * 3));
      cam.setFocalLength(lens);
      cam.position.copy(pos);
      if (shk > 1e-4) cam.position.add(new THREE.Vector3(r(), r(), r()));
      if (up) cam.up.copy(up);
      else cam.up.set(0, 1, 0);
      cam.lookAt(look);
      if (roll) cam.rotateZ(roll);
      cam.updateMatrixWorld();
    },
    shake: (k) => void (shk = Math.max(shk, k)),
    sun(p) {
      const sun = g.stage.sun;
      sun.target.position.copy(p);
      sun.position.copy(p).addScaledVector(CONFIG.light.direction, 1.5);
      sun.target.updateMatrixWorld();
    },
    focus(p, band = 12) {
      g.stage.dof.focusBand = band;
      g.stage.focusTarget.copy(p);
    },
    hit: (k = 1) => void g.stage.aberration.offset.set(0.007 * k, 0.0025 * k),
    is(shot) {
      const cut = shot !== last;
      last = shot;
      return cut;
    },
    once(id, at, f) {
      if (!at || done.has(id)) return;
      done.add(id);
      f();
    },
    reset() {
      last = -1;
      done.clear();
    },
    tick(dt) {
      shk *= Math.exp(-dt * 8);
      g.stage.aberration.offset.multiplyScalar(Math.exp(-dt * 5));
    },
  };
}

/** LOS CHIZITOS DEL BOWL: saltan, hablan de a uno (sin tocarles la cara) y vuelven a su lugar. */
export interface Crowd {
  at: THREE.Vector3;
  /** Todos saltan (alto en m). */
  jump(t: number, k: number): void;
  /** El que habla (de los cuatro de adelante, vistos desde `eye`): dónde está su cabeza. Se mueve sólo él. */
  speak(i: number, t: number): THREE.Vector3;
  /** Los cuatro que hablan: los de adelante mirando desde `eye`. */
  cast(eye: THREE.Vector3): void;
  home(): void;
}

export function crowdOf(scene: THREE.Object3D): Crowd {
  const bowl = scene.getObjectByName('hinchada');
  const at = bowl ? bowl.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(-0.2, 0, -0.35);
  const all: { o: THREE.Object3D; y: number; rot: THREE.Euler; ph: number; c: THREE.Vector3 }[] = [];
  bowl?.traverse((o) => {
    if (o !== bowl && o.parent && o.parent !== bowl && (o as THREE.Mesh).isMesh) all.push({ o, y: o.position.y, rot: o.rotation.clone(), ph: Math.random() * 6, c: new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) });
  });
  let cast = all.slice(0, 4);
  const home = (): void => all.forEach((p) => {
    p.o.position.y = p.y;
    p.o.rotation.copy(p.rot);
  });
  return {
    at,
    jump: (t, k) => all.forEach((p) => (p.o.position.y = p.y + Math.max(0, Math.sin(t * 9 + p.ph)) * k)),
    speak(i, t) {
      home();
      const p = cast[i % cast.length];
      if (!p) return at;
      // Habla a los saltitos: dos cabezazos por sílaba, apenas.
      const k = Math.max(0, Math.sin(t * 13)) * Math.max(0, 1 - t / 1.5);
      p.o.position.y = p.y + 0.011 + 0.006 * k;
      p.o.rotation.z = p.rot.z + 0.09 * Math.sin(t * 6.5) * Math.max(0, 1 - t / 1.6);
      return p.c;
    },
    cast(eye) {
      const near = [...all].sort((a, b) => a.c.distanceToSquared(eye) - a.c.y * 0.6 - (b.c.distanceToSquared(eye) - b.c.y * 0.6));
      // Bien separados entre sí, para que se note que son cuatro distintos.
      cast = [];
      for (const p of near) if (cast.length < 4 && cast.every((q) => q.c.distanceTo(p.c) > 0.024)) cast.push(p);
      if (!cast.length) cast = near.slice(0, 4);
    },
    home,
  };
}
