/** Extremidades en las escenas dibujadas (escalada, bajada, vuelo): hacia dónde apunta cada una (marco del luchador: f adelante, u arriba, s costado), suavizado. */
import * as THREE from 'three';
import type { FighterModel } from '../creature/fight/fighter';
import type { FighterView } from '../creature/fight/render';
import { qFromTo, QI, type Q } from '../creature/fight/quat';
import type { V3 } from '../creature/types';

export interface RigCtx {
  view: FighterView;
  model: FighterModel;
  /** Marco del luchador ↔ marco del chizito y del mundo. */
  rootPoint(v: readonly number[]): THREE.Vector3;
  fighterDir(w: THREE.Vector3, q: THREE.Quaternion): V3;
}

const nrm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function limbRig(ctx: RigCtx) {
  const limbs = ctx.model.limbs;
  const sideOf = limbs.map((l) => (l.dir[2] >= 0 ? 1 : -1));
  const aimNow: V3[] = limbs.map((l) => [...l.dir] as V3);
  const poseLimbs = (dt: number, target: (k: number, side: number, role: string) => V3 | null, rate = 14): void => {
    const qs: Q[] = limbs.map((l, k) => {
      const t = l.rigid ? null : target(k, sideOf[k], l.role);
      if (!t) return QI();
      aimNow[k] = nrm(mix(aimNow[k], nrm(t), Math.min(1, dt * rate)));
      return qFromTo(l.dir, aimNow[k]);
    });
    ctx.view.limbs!(qs);
  };
  const toWorld = (v: THREE.Vector3, c: THREE.Vector3, q: THREE.Quaternion): THREE.Vector3 => v.applyQuaternion(q).add(c);
  const hip = (k: number, c: THREE.Vector3, q: THREE.Quaternion): THREE.Vector3 => toWorld(ctx.rootPoint(limbs[k].pivot), c, q);
  /** Punta de una extremidad, con la dirección `d` (o la que tiene ahora). */
  const tipOf = (k: number, c: THREE.Vector3, q: THREE.Quaternion, d: V3 = aimNow[k]): THREE.Vector3 => {
    const l = limbs[k];
    const n = nrm(d);
    return toWorld(ctx.rootPoint([l.pivot[0] + n[0] * l.reach, l.pivot[1] + n[1] * l.reach, l.pivot[2] + n[2] * l.reach]), c, q);
  };
  /** Dirección para que la extremidad `k` toque el punto `p` del mundo. */
  const aimAt = (k: number, c: THREE.Vector3, q: THREE.Quaternion, p: THREE.Vector3): V3 => ctx.fighterDir(p.clone().sub(hip(k, c, q)), q);
  return { limbs, sideOf, aimNow, poseLimbs, toWorld, hip, tipOf, aimAt };
}
