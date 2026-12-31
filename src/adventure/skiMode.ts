/**
 * LA BAJADA (motor puro: `slope.ts`; la torta derretida y la ola: `slopeView.ts`) y LA EMBOSCADA (`ambush.ts`), dibujadas.
 * La torta se le viene encima: "Brazos ya no necesito": se saca los dos palitos de los brazos, se los pone en los pies y la vela queda
 * clavada en la espalda. LA OLA LO PERSIGUE: si lo alcanza, lo tapa (asoma la vela, que se apaga) y se empieza de nuevo. No hay reloj. En
 * la última rampa sale volando, cae en el mantel y la ola se frena a un centímetro. Después corre al bowl y le salen al cruce.
 * ESPACIO saltea las escenas.
 */
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Crumbs } from '../fx/Crumbs';
import { ROOM } from '../render/Room';
import { keyHints } from '../ui/keyHints';
import { AMB, createAmbush, STEPS, type Ambush } from './ambush';
import { createCandle } from './candle';
import { mountain, type ClimbCtx, type ClimbMode } from './climbMode';
import type { V3 } from '../creature/types';
import { limbRig } from './rig';
import { createShots, crowdOf } from './shots';
import { createSlopeRun, SLOPE, stepSlope, type SlopeInput, type SlopeState } from './slope';

const CSS = `
#adv.sloping .eye,#adv.sloping .clock,#adv.sloping .goal{display:none}
#adv .nite{position:absolute;inset:0;background:#05060d;opacity:0;pointer-events:none}
`;

const sm = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const UP = new THREE.Vector3(0, 1, 0);
/** Arriba (s): mira para abajo · se mira los brazos · se los saca · ya son esquíes · viene la ola · sale. */
const TOP = { arms: 1.5, swap: 3, on: 3.8, wave: 4.1, go: 5.9 };
/** El vuelo de la última rampa (s): cae · se da vuelta · la ola se frena · habla · le contestan · se vuelve a poner los brazos · sigue. */
const FLY = { land: 1.5, turn: 2.1, stop: 2.5, say: 2.9, again: 4.4, arms: 5.6, end: 6.2 };
const CAUGHT = 2;

export function startSki(ctx: ClimbCtx): ClimbMode {
  const g = ctx.game();
  const scene = g.stage.scene;
  const ui = ctx.ui;
  const shots = createShots(g);
  const once = shots.once;
  const audio = (id: Parameters<typeof g.audio.play>[0], k = 1): void => g.audio.play(id, k);
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const nite = document.createElement('div');
  nite.className = 'nite';
  // El velo negro va DEBAJO de los textos de película.
  ui.prepend(nite);
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const keysOld = keysEl.innerHTML;
  keysEl.innerHTML = keyHints('← → doblar · ESPACIO saltar · ESC salir');
  keysEl.classList.remove('soft');
  ui.classList.add('sloping');
  ctx.cine(true);

  const cake = scene.getObjectByName('torta')!;
  const crowd = crowdOf(scene);
  const candle = createCandle(scene, cake, ctx.model, ctx.rootPoint);
  const { slope, hill } = mountain(scene, cake, crowd.at, 7);
  hill.melt(1);
  const crumbs = new Crumbs(scene, '#f2c95a');
  const fwd = new THREE.Vector3(slope.dir[0], 0, slope.dir[1]);
  const right = new THREE.Vector3(slope.right[0], 0, slope.right[1]);

  const { limbs, poseLimbs, tipOf } = limbRig(ctx);
  const legs = limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'leg').map(({ k }) => k);

  // ── LOS BRAZOS SON LOS ESQUÍES: los mismos dos palitos (copias sueltas: los de verdad siguen siendo del cuerpo y se esconden). ──
  const sticks = limbs.filter((l) => l.role === 'arm' && !l.rigid).slice(0, 2).map((l) => {
    const src = g.construction.get(l.id)!.object;
    const o = src.clone(true);
    const mats: THREE.Material[] = [];
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const was = m.material as THREE.Material;
      const mine = was.clone();
      // `clone()` no copia el shader propio; y el recorte de "lo que queda adentro del cuerpo" acá no va.
      mine.onBeforeCompile = was.onBeforeCompile;
      mine.customProgramCacheKey = was.customProgramCacheKey;
      mine.clippingPlanes = null;
      m.material = mine;
      m.castShadow = true;
      mats.push(mine);
    });
    o.visible = false;
    scene.add(o);
    return { src, o, mats, len: l.reach + 0.008 };
  });
  /** 0 = brazos, 1 = esquíes en los pies (`feet`), yendo hacia `dir` sobre un plano de normal `n`. */
  const skis = (on: number, feet: THREE.Vector3[], dir: THREE.Vector3, n: THREE.Vector3): void => {
    const x = new THREE.Vector3().crossVectors(dir, n).normalize();
    const z = new THREE.Vector3().crossVectors(n, x).normalize();
    // La vara va a lo largo de su Y.
    const flat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z, new THREE.Vector3().crossVectors(x, z)));
    sticks.forEach(({ src, o, len }, i) => {
      src.visible = on <= 0;
      o.visible = on > 0;
      if (on <= 0 || !feet[i]) return;
      src.matrixWorld.decompose(o.position, o.quaternion, o.scale);
      const k = sm(on, 0, 1);
      o.position.lerp(feet[i].clone().addScaledVector(z, -len * 0.42).addScaledVector(n, 0.0018), k).addScaledVector(UP, 0.03 * Math.sin(k * Math.PI));
      o.quaternion.slerp(flat, k);
    });
    hill.feet(feet, x);
  };
  const front = Math.max(...ctx.model.body.map((b) => b.r)) + 0.004;
  let squat = 0;
  const body = new THREE.Vector3();
  /** Parado (o esquiando, o corriendo con `gait`) sobre el punto `at` (plano de normal `n`), hacia `dir`. `on`: 0 brazos, 1 esquíes (y la vela en la espalda). */
  const ride = (dt: number, at: THREE.Vector3, dir: THREE.Vector3, n: THREE.Vector3, o: { bank?: number; pitch?: number; roll?: number; lift?: number; air?: boolean; t: number; wild?: number; gait?: number; on?: number; show?: boolean }): void => {
    squat = Math.max(0, squat - dt * 3.2);
    const crouch = Math.min(1, squat + 0.15 + (o.air ? 0.35 : 0));
    const q = ctx.standing(Math.atan2(dir.x, -dir.z), o.bank ?? 0, (o.pitch ?? 0) + 0.1 + (o.roll ?? 0));
    const c = at.clone().addScaledVector(o.roll ? n : UP, o.roll ? ctx.foot * 0.75 : ctx.foot);
    const on = o.on ?? 0;
    const hug = candle.arms(o.lift ?? 1);
    const pose = (k: number, sd: number, role: string): V3 | null => {
      if (role === 'head') return null;
      if (role === 'arm' && o.show) return [1, 0.12 + 0.16 * Math.sin(o.t * 5 + sd), sd * 0.55];
      if (role === 'arm') return hug.dirs.get(k) ?? [0.1, 0.35 + 0.3 * Math.sin(o.t * 7 + k), sd];
      if (o.gait !== undefined) return [0.75 * Math.sin(o.gait + (sd > 0 ? Math.PI : 0)), -1, sd * 0.25];
      if (o.wild) return [0.7 * Math.sin(o.t * 15 + k * 3) * o.wild, -1, sd * (0.4 + 0.3 * o.wild)];
      return [0.08 + 0.12 * sd + 0.3 * crouch, -1, sd * (0.42 + 0.35 * crouch)];
    };
    const place = (): void => {
      g.pivot.position.copy(c);
      g.pivot.quaternion.copy(q);
      g.pivot.scale.set(1, 1, 1);
      g.pivot.updateMatrixWorld(true);
    };
    place();
    poseLimbs(dt, pose, o.gait === undefined ? 12 : 26);
    // El plano del suelo debajo de cada pie.
    const plane = (p: THREE.Vector3): number => at.y - (n.x * (p.x - at.x) + n.z * (p.z - at.z)) / Math.max(0.3, n.y);
    const feet = legs.map((k) => tipOf(k, c, q));
    if (!o.roll && feet.length) {
      const lift = Math.min(...feet.map((f) => f.y - 0.0015 - 0.0034 * on - plane(f)));
      c.y -= lift;
      feet.forEach((f) => (f.y -= lift));
      place();
      // El recorte de lo que queda adentro del cuerpo se calcula con el cuerpo ya en su lugar (si no, se comía las piernas).
      poseLimbs(0, pose);
    }
    const nn = o.roll ? n.clone().applyAxisAngle(new THREE.Vector3().crossVectors(UP, dir).normalize(), o.roll) : n;
    skis(on, feet, dir, nn);
    // La vela, de las manos a la espalda (por arriba del hombro).
    const b = o.show ? 1 : sm(on, 0, 0.7);
    const grip: V3 = [lerp(hug.grip[0], -front, b), lerp(hug.grip[1], 0.004, b) + 0.02 * Math.sin(b * Math.PI), lerp(hug.grip[2], 0, b)];
    candle.hold(c, q, grip, lerp(0.3, 0.42, b), 0.85 * b);
    body.copy(c);
  };

  // ── Estado ──
  let mode: 'top' | 'run' | 'caught' | 'fly' | 'ambush' | 'done' = 'top';
  let run: SlopeState = createSlopeRun();
  let tries = 0;
  let acc = 0;
  let mT = 0;
  let clock = 0;
  let bank = 0;
  let rumble = 0;
  /** El batido de la ola: se va frenando con ella. */
  let churn = 0;
  const go = (m: typeof mode): void => {
    mode = m;
    mT = 0;
    shots.reset();
    ctx.cine(m === 'top' || m === 'fly');
  };
  const start = (): void => {
    run = createSlopeRun();
    acc = 0;
    go('run');
    ctx.say(tries ? '¡OTRA VEZ!' : '¡QUE NO TE TAPE!<small>doblá · saltá las grietas · agarrá las rampas</small>', tries ? 1 : 2.4);
    audio('esqui', 0.7);
  };

  const input = (): SlopeInput => {
    const h = (...c: string[]): boolean => c.some((k) => ctx.keys.has(k));
    return { lr: (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0), jump: ctx.edges.has('Space') };
  };

  const events = (): void => {
    const at = (): THREE.Vector3 => hill.point(run.s, run.w);
    for (const e of run.events) {
      if (e.type === 'jump') audio('salto', 0.7);
      if (e.type === 'land') {
        audio('drop', 0.5);
        squat = 1;
        hill.splash(at(), 12, 0.25);
      }
      if (e.type === 'wall') {
        audio('escalada-resbala', 0.35);
        shots.shake(0.004);
        hill.splash(at(), 14, 0.3);
      }
      if (e.type === 'ramp') {
        audio('boing', 0.8);
        audio('esqui', 0.8);
        hill.splash(at(), 18, 0.4);
      }
      if (e.type === 'crack') {
        audio('golpe', 0.8);
        shots.shake(0.014);
        shots.hit(0.6);
        hill.splash(at(), 26, 0.4);
        crumbs.emit(body, UP, 4);
        audio('chizito-voz', 0.8);
        ctx.subtitle('—¡No, no, no, no!', 1);
      }
      if (e.type === 'caught') {
        go('caught');
        audio('derrite', 1);
        audio('golpe-pesado', 0.9);
        shots.shake(0.03);
      }
      if (e.type === 'end') go('fly');
    }
  };

  const V = (o: THREE.Vector3, f: number, r: number, y: number): THREE.Vector3 => o.clone().addScaledVector(fwd, f).addScaledVector(right, r).addScaledVector(UP, y);
  /** Cámara de la bajada: atrás, alta y separada de la torta: se ve lo que viene (arriba) y LA OLA (abajo), cada vez más cerca. */
  const chase = (): [THREE.Vector3, THREE.Vector3, THREE.Vector3] => {
    const p = run;
    const w = lerp(slope.mid(p.s), p.w, 0.55);
    const n = hill.normal(p.s, slope.mid(p.s));
    const tan = new THREE.Vector3().crossVectors(right, n).normalize();
    if (tan.dot(fwd) < 0) tan.negate();
    const near = 1 - sm(p.s - p.wave, 0.04, 0.26);
    const o = hill.point(p.s, w);
    return [o.clone().addScaledVector(tan, -0.2 + 0.03 * near).addScaledVector(n, 0.22 + 0.08 * near), o.clone().addScaledVector(tan, 0.075 - 0.04 * near), n.clone().lerp(UP, 0.35).normalize()];
  };
  const drawRun = (dt: number): void => {
    const p = run;
    const top = mode === 'top';
    const lost = mode === 'caught';
    const t = clock;
    const { a } = slope.axis(p.s);
    const n = hill.normal(p.s, p.w);
    const at = hill.point(p.s, p.w).addScaledVector(n, p.up);
    // Trabado en la grieta: se hunde y patalea. Tapado por la ola: queda abajo.
    const sunk = p.stuck > 0 ? sm(p.stuck, 0, 8) * 0.013 : 0;
    at.addScaledVector(n, -sunk - (lost ? 0.05 * sm(mT, 0, 0.35) : 0));
    const yaw = Math.atan2(p.vw, Math.max(0.12, p.vs)) * 0.9;
    const back = top ? 2.6 * sm(mT, TOP.wave + 0.1, TOP.wave + 0.4) * (1 - sm(mT, TOP.go - 0.45, TOP.go - 0.15)) : 0;
    const dir = fwd.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(right, Math.sin(yaw)).applyAxisAngle(UP, -back);
    bank += ((p.up > 0 ? 0 : (p.vw / SLOPE.side) * 0.42) - bank) * Math.min(1, dt * 9);
    const on = top ? sm(mT, TOP.swap, TOP.on) : 1;
    const peek = top ? 0.5 * sm(mT, 0.3, 0.7) * (1 - sm(mT, TOP.arms - 0.3, TOP.arms)) : 0;
    ride(dt, at, dir, p.up > 0.004 ? n.clone().lerp(UP, 0.3).normalize() : n, { bank, pitch: a * 0.85 + peek - (p.up > 0 ? 0.25 : 0), air: p.up > 0, t, wild: p.stuck > 0 ? 1 : back ? 0.5 : 0, on, show: top && mT > TOP.arms - 0.2 });
    const [eye, look, tilt] = chase();
    const gap = p.s - p.wave;
    if (top) {
      const shot = mT < TOP.arms ? 0 : mT < TOP.on + 0.2 ? 1 : mT < TOP.go - 0.7 ? 2 : 3;
      const cutNow = shots.is(shot);
      const rise = sm(mT, TOP.wave - 0.3, TOP.wave + 1.2);
      // Por encima del hombro, la bajada · él se mira los brazos · atrás se levanta la ola · y a bajar.
      if (shot === 0) shots.to(V(body, -0.12 + 0.02 * mT, 0.04, 0.095), V(body, 0.2, 0, -0.07), 5, 20, dt, cutNow);
      else if (shot === 1) shots.to(V(body, 0.15, 0.06, -0.012), V(body, 0, 0, -0.012 * on), 4, 30, dt, cutNow);
      else if (shot === 2) shots.to(V(body, 0.17, -0.07, -0.05), V(body, -0.05, 0, 0.022), 4, 23, dt, cutNow, 0.012 * Math.sin(mT * 9));
      else shots.to(eye, look, 6, 19, dt, cutNow, 0, tilt);
      hill.wave(p.wave + 0.24 * (1 - sm(mT, TOP.go - 0.7, TOP.go)), rise, t);
      if (rise > 0 && mT > TOP.wave) shots.shake(0.004);
      once('abajo', mT > 0.3, () => ctx.subtitle('¿Y ahora… cómo bajo?', 1.1));
      once('brazos', mT > TOP.arms + 0.15, () => (audio('chizito-voz', 0.9), ctx.subtitle('—Brazos ya no necesito.', 1.6)));
      once('saca', mT > TOP.swap, () => audio('out', 1));
      once('clac', mT > TOP.on - 0.1, () => (audio('crack', 0.8), shots.shake(0.004)));
      once('ola', mT > TOP.wave, () => (audio('derrite', 1), audio('retumbe', 0.8)));
      once('no', mT > TOP.wave + 0.5, () => (audio('chizito-voz', 1), ctx.subtitle('—¡No, no, no, no!', 1.2)));
      if (mT > TOP.go) start();
    } else if (lost) {
      const k = sm(mT, 0, 0.5);
      hill.wave(Math.min(p.s + 0.05, p.wave + 0.12 * k), 1 - 0.35 * sm(mT, 0.2, 1), t * (1 - 0.7 * k));
      // Asoma sólo la vela… y se apaga.
      const nn = hill.normal(p.s, slope.mid(p.s));
      candle.stand(hill.point(p.s, p.w).addScaledVector(nn, 0.035 + 0.012 * k), new THREE.Quaternion().setFromUnitVectors(UP, nn.clone().lerp(UP, 0.7).addScaledVector(right, 0.12 * Math.sin(mT * 7) * (1 - k)).normalize()));
      shots.to(hill.point(p.s, p.w).addScaledVector(fwd, 0.36).addScaledVector(right, 0.1).addScaledVector(UP, 0.27), hill.point(p.s, p.w).addScaledVector(nn, 0.05), 5, 26, dt);
      once('apaga', mT > 1.05, () => audio('apaga', 1));
    } else {
      shots.to(eye, look, 9, lerp(20, 16.5, sm(p.vs, SLOPE.speed, SLOPE.fast)), dt, false, -bank * 0.12, tilt);
      hill.wave(p.wave, 1, t);
      // Cuanto más cerca, más tiembla y más se la oye.
      const near = 1 - sm(gap, 0.03, 0.3);
      if (near > 0.25) shots.shake(0.0035 * near);
      rumble -= dt;
      if (rumble <= 0) {
        rumble = lerp(0.9, 0.42, near);
        audio('retumbe', 0.15 + 0.6 * near);
      }
      if (near > 0.72) once(`cerca${Math.floor(p.s / 0.7)}`, true, () => ctx.say('¡LA TENÉS ENCIMA!', 0.8));
    }
    candle.fire(lost ? 1 - sm(mT, 0.95, 1.2) || 0.001 : 1, fwd.clone().multiplyScalar(p.vs * 3));
    hill.frame(dt, p, top || lost ? 0 : p.stuck > 0 ? 0.8 : Math.min(1, Math.abs(p.vw) * 2.4 + 0.12 + 0.6 * p.scrape));
    shots.focus(body, 18);
    shots.sun(body);
    crumbs.update(dt);
  };

  // ═════════ EL VUELO: la última rampa, el mantel, y la ola que se frena a un centímetro ═════════
  const lip = slope.len - SLOPE.kick;
  const landS = slope.len + 0.32;
  const drawFly = (dt: number): void => {
    const t = mT;
    // En el aire, cámara lenta: sale rápido, flota arriba y cae.
    const q = clamp(t / FLY.land, 0, 1);
    const k = q < 1 ? q + 0.09 * Math.sin(q * Math.PI * 2) : 1;
    const slide = sm(t, FLY.land, FLY.land + 0.5) * 0.045;
    const at = hill.point(lip, run.w).addScaledVector(UP, 0.045).lerp(hill.point(landS, slope.mid(landS)), k).addScaledVector(fwd, slide);
    at.y += 0.17 * 4 * k * (1 - k);
    // Mira la ola frenada en la nariz y se da vuelta, hacia los suyos.
    const turn = Math.PI * (sm(t, FLY.land + 0.1, FLY.land + 0.4) - sm(t, FLY.turn + 0.45, FLY.turn + 0.8));
    const dir = fwd.clone().applyAxisAngle(UP, turn - 0.3 * sm(t, FLY.turn + 0.45, FLY.turn + 0.8));
    const brave = sm(t, FLY.say, FLY.say + 0.3);
    ride(dt, at, dir, UP, { pitch: q < 1 ? -0.2 : 0.35 * Math.exp(-(t - FLY.land) * 7) - 0.12 * brave, roll: q < 1 ? Math.PI * 2 * sm(q, 0.12, 0.86) : 0, air: q < 1, t: clock, on: 1 - sm(t, FLY.arms - 0.5, FLY.arms), lift: 0.7, wild: q < 1 ? 0.25 : 0 });
    const w = lerp(run.wave, landS + 0.045 - 0.052, sm(t, 0, FLY.stop));
    hill.wave(w, 1 - 0.45 * sm(t, FLY.land, FLY.stop + 0.3), (churn += dt * (1 - 0.97 * sm(t, FLY.land, FLY.stop))));
    candle.fire(1, fwd.clone().multiplyScalar(q < 1 ? 0.8 : 0));
    once('sale', true, () => (audio('boing', 1), audio('esqui', 1), shots.shake(0.008)));
    once('cae', q >= 1, () => {
      audio('drop', 1);
      audio('golpe', 0.6);
      squat = 1;
      shots.shake(0.015);
      hill.splash(at, 26, 0.35);
    });
    if (t > FLY.land && t < FLY.stop) shots.shake(0.004);
    once('para', t > FLY.stop, () => audio('retumbe', 0.6));
    once('eso', t > FLY.say, () => (audio('chizito-voz', 1), ctx.subtitle('—¿Vieron eso?', 1.3)));
    once('otra', t > FLY.again + 0.1, () => (audio('chizito-voz', 0.8), ctx.subtitle('—Hacelo de nuevo.', 1.1)));
    once('brazos', t > FLY.arms - 0.45, () => audio('out', 0.8));
    const shot = t < FLY.land + 0.15 ? 0 : t < FLY.again ? 1 : 2;
    const cutNow = shots.is(shot);
    let focus = body;
    // De costado, todo el salto con la ola atrás · de frente a él, con la ola frenada en la nuca · el bowl.
    if (shot === 0) shots.to(V(hill.point(lerp(lip, landS, k), 0), 0.12, 0.42, 0.075), V(body, -0.05 * (1 - k), 0, -0.012), 6, 25, dt, cutNow);
    else if (shot === 1) shots.to(V(at, 0.17, 0.1, 0.045), V(at, -0.02, 0, 0.034), 4, 25, dt, cutNow);
    else {
      const from = V(crowd.at, 0.16, 0.05, 0.1);
      if (cutNow) crowd.cast(from);
      const h = crowd.speak(1, t - FLY.again).clone().addScaledVector(UP, 0.012);
      shots.to(V(h, -0.115, 0.05, 0.014), h, 6, 44, dt, cutNow);
      focus = h;
    }
    if (shot !== 2) crowd.home();
    shots.focus(focus, 16);
    shots.sun(focus);
    hill.frame(dt, { ...run, up: 1 }, 0);
    crumbs.update(dt);
    if (t > FLY.end) startAmbush();
  };

  // ═════════ LA EMBOSCADA ═════════
  const z0 = CONFIG.chizitoCenter.z;
  let amb: Ambush | null = null;
  let gone = false;
  let wait = 0;
  void createAmbush(scene, ctx.model, z0, ROOM.floorY).then((a) => {
    if (gone) return a.dispose();
    amb = a;
    // Se compila escondida, mientras baja (en plena escena trabaría).
    a.update(AMB.all, 0);
    void g.stage.compile();
    a.update(0, 0);
  });
  const hidden: THREE.Object3D[] = [];
  const light = { sun: g.stage.sun.intensity, color: g.stage.sun.color.clone(), env: scene.environmentIntensity, bg: scene.backgroundIntensity, vig: g.stage.vignette.darkness };
  const from = new THREE.Vector3();
  function startAmbush(): void {
    go('ambush');
    ui.classList.remove('sloping');
    ui.classList.add('ambush');
    from.set(body.x, 0, body.z);
    ctx.say('', 0);
    ctx.cine(true);
    // La mesa donde se armaba queda libre: ahí cae la tabla.
    for (const o of scene.getObjectByName('backdrop')?.children ?? []) {
      if (o.name === 'mesa' || o.name === 'far-props' || !o.visible) continue;
      o.visible = false;
      hidden.push(o);
    }
    crowd.cast(new THREE.Vector3(0.2, 0.1, -0.2));
  }
  /** Noche: `k` 0 = la fiesta, 1 = a oscuras, con la luz de la cocina por atrás (`key`). El sol se muda: una luz nueva recompilaría todo. */
  const night = (k: number, key: number): void => {
    const s = g.stage;
    s.sun.intensity = lerp(light.sun, key, k);
    s.sun.color.copy(light.color).lerp(new THREE.Color('#f0f0cc'), k);
    scene.environmentIntensity = lerp(light.env, light.env * 0.09, k);
    scene.backgroundIntensity = lerp(light.bg, light.bg * 0.03, k);
    s.vignette.darkness = lerp(light.vig, 0.75, k);
  };
  const drawAmbush = (dt: number): void => {
    if (!amb) {
      // Todavía se está cargando (se llegó muy rápido): espera un poco; si no llega, se sigue sin la escena.
      // shortcut: si a los 6 s la escena no cargó, se sigue sin ella; precargarla antes si pasa seguido.
      wait += dt;
      if (wait < 6) return;
      mode = 'done';
      return ctx.arrived();
    }
    mT += dt;
    const t = mT;
    const at = amb.at;
    // Viene CORRIENDO hasta el borde de donde cae la tabla.
    const stop = new THREE.Vector3(at.x + 0.3, 0, at.z);
    const dir = stop.clone().sub(from).setY(0);
    if (dir.x > -0.1) dir.set(-1, 0, 0.15);
    dir.normalize();
    const k = clamp(t / AMB.mom, 0, 1);
    const c = stop.clone().addScaledVector(dir, -(1 - k) * 0.42 * AMB.mom);
    const after = t - AMB.slam;
    const hop = clamp(after / 0.42, 0, 1);
    c.x += 0.035 * hop;
    const jump = Math.sin(hop * Math.PI);
    c.y = 0.0005 + 0.035 * (after > 0 ? jump : 0);
    // Retrocede un pasito con cada paso de ellos.
    const push = STEPS.reduce((a, x) => a + sm(t, x, x + 0.18), 0);
    c.x += 0.009 * push;
    const dark = t < AMB.dark ? 0 : t < AMB.dark + 0.32 ? (Math.floor((t - AMB.dark) * 22) % 2 ? 0.25 : 0.9) : 1;
    const puff = sm(t, AMB.out - 0.05, AMB.out + 0.12);
    // Cada caída hace temblar la llama.
    const jolt = Math.max(0, ...[AMB.slam, AMB.bro, AMB.egg, AMB.qui + 0.9, ...STEPS].map((x) => (t > x ? Math.exp(-(t - x) * 6) : 0)));
    const flame = (1 - 0.55 * jolt) * (1 - puff);
    night(dark, (t > AMB.rico && t < AMB.no ? 3.4 : 5.2) * (1 - puff) * sm(t, AMB.dark + 0.4, AMB.dark + 1.1) + (t < AMB.dark + 0.4 ? 1.2 : 0));
    nite.style.opacity = `${puff}`;
    const lookUp = sm(t, AMB.mom + 0.2, AMB.mom + 0.7) * (1 - sm(t, AMB.slam - 0.05, AMB.slam + 0.05));
    const scared = t > AMB.bro && t < AMB.rico;
    const brave = sm(t, AMB.rico, AMB.rico + 0.3);
    const V3 = (o: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => o.clone().add(new THREE.Vector3(x, y, z));
    // Llegando, mira para donde corre; después, a la tabla.
    const face = dir.clone().lerp(new THREE.Vector3(-1, 0, 0), sm(k, 0.85, 1)).normalize();
    ride(dt, c, face, UP, { bank: scared ? Math.sin(t * 47) * 0.02 : 0.05 * Math.sin(t * 5) * (1 - k), pitch: -0.32 * lookUp - 0.4 * jump - 0.12 * sm(t, AMB.bro, AMB.all) * (1 - brave) + 0.12 * brave - 0.2 * jolt * (t > AMB.no ? 1 : 0), lift: t < AMB.mom ? 1 : scared ? 0.35 : 0.6 + 0.3 * brave, air: after > 0 && hop < 1, t, gait: k < 1 ? t * 21 : undefined });
    candle.fire(Math.max(0.001, flame), face.clone().multiplyScalar(0.9 * (1 - k)));
    amb.update(t, dt);

    once('ya', t > 0.15, () => ctx.subtitle('—¡La traje! ¡La traje!', 1.1));
    once('viene', t > AMB.crowd + 0.1, () => {
      audio('chizito-voz', 1);
      ctx.subtitle('—¡Ahí viene! ¡Ahí viene!', 1.2);
    });
    once('grito', t > AMB.mom + 0.12, () => {
      audio('madre-grito', 1);
      ctx.drama('¡HIJO!', 1.1);
    });
    for (let i = 0; i < 4; i++) once(`paso${i}`, t > AMB.mom + 0.25 + i * 0.44, () => (audio('pisada', 0.9), shots.shake(0.008)));
    once('que', t > AMB.mom + 1.35, () => {
      audio('madre-voz', 1);
      ctx.subtitle('—¿QUÉ PASÓ ACÁ?', 1.1);
    });
    once('golpe', after > 0, () => {
      audio('tabla', 1);
      audio('golpe-pesado', 0.8);
      ctx.drama('¡PLAF!', 0.7);
      shots.shake(0.06);
      shots.hit(1.2);
      crumbs.emit(V3(at, 0.22, 0.02, 0), UP, 14);
    });
    once('voy', t > AMB.leave + 0.25, () => {
      audio('madre-voz', 0.8);
      ctx.subtitle('—¡Hay que hacer OTRA torta!', 1.4);
    });
    for (let i = 0; i < 4; i++) once(`tac${i}`, t > AMB.rattle + 0.15 + i * 0.42, () => audio(i % 2 ? 'caja' : 'crunch', 0.6));
    once('luz', t > AMB.dark, () => audio('apagon', 1));
    once('quien', t > AMB.dark + 0.3, () => ctx.subtitle('—¿Q-quién anda ahí…?', 1));
    once('latido1', t > AMB.dark + 0.45, () => audio('latido', 1));
    once('tapa', t > AMB.pop, () => {
      audio('caja', 1);
      shots.shake(0.02);
    });
    // De a uno, y por qué: si los chizitos se tuestan, a los que se comen es a ellos.
    once('bro', t > AMB.bro, () => {
      audio('golpe-pesado', 0.9);
      audio('retumbe', 0.8);
      shots.shake(0.035);
    });
    for (const [i, d] of [0.75, 1.15].entries()) once(`bro${i}`, t > AMB.bro + d, () => (audio('pisada', 0.9), shots.shake(0.012)));
    once('sano1', t > AMB.bro + 0.3, () => {
      audio('grunido', 1);
      ctx.subtitle('—¿A dónde vas con esa velita?', 1.5);
    });
    for (const [i, d] of [0, 0.34, 0.58].entries()) once(`egg${i}`, t > AMB.egg + d, () => (audio('boing', 0.95 - i * 0.25), shots.shake(0.014 / (i + 1))));
    once('sano2', t > AMB.egg + 0.35, () => {
      audio('grunido', 0.8);
      ctx.subtitle('—Si ustedes se tuestan, los comidos vamos a ser NOSOTROS.', 1.9);
    });
    once('arena', t > AMB.qui, () => audio('poder-metralla', 0.6));
    once('sano3', t > AMB.qui + 0.95, () => {
      audio('poder-rearme', 0.8);
      audio('pelea', 1);
      ctx.subtitle('—¡A nosotros nos van a comer!', 1.7);
      shots.shake(0.03);
      shots.hit(1);
    });
    once('latido2', t > AMB.all + 0.1, () => audio('latido', 1));
    once('rico', t > AMB.rico + 0.25, () => {
      audio('chizito-voz', 1);
      ctx.subtitle('—Yo voy al BOWL.', 1.3);
    });
    once('no', t > AMB.no + 0.1, () => {
      audio('grunido', 1);
      ctx.subtitle('—Por acá no pasás.', 1.8);
    });
    STEPS.forEach((x, i) => once(`step${i}`, t > x, () => {
      audio('pisada', 1);
      audio('golpe-pesado', 0.4 + 0.2 * i);
      shots.shake(0.014 + 0.008 * i);
    }));
    once('sopla', t > AMB.out - 0.05, () => audio('apaga', 1));

    const shot = [AMB.crowd, AMB.mom, AMB.over + 0.1, AMB.leave + 0.25, AMB.dark + 0.45, AMB.bro - 0.32, AMB.egg - 0.32, AMB.qui - 0.15, AMB.all, AMB.rico, AMB.no].findIndex((x) => t < x);
    const cut = shots.is(shot);
    const chest = V3(body, 0, 0.012, 0);
    const [bro, egg, qui] = amb.spots;
    let focus = body;
    const back = body.clone().addScaledVector(dir, -0.2);
    if (shot === 0) shots.to(V3(body, dir.x * 0.17, 0.0, dir.z * 0.17 + 0.18), V3(body, dir.x * 0.02, 0.006, 0), 14, 24, dt, cut, 0.05);
    else if (shot === 1) {
      // Desde atrás del bowl: los suyos a los saltos y él que llega.
      const e = crowd.at.clone().addScaledVector(crowd.at.clone().sub(stop).setY(0).normalize(), 0.23);
      shots.to(V3(e, 0, 0.115, 0), chest.clone().lerp(crowd.at, 0.25), 6, 27, dt, cut);
      focus = crowd.at.clone().lerp(body, 0.4);
    } else if (shot === 2) shots.to(V3(body, 0.13, 0.0, -0.17 - 0.02 * (t - AMB.mom)), new THREE.Vector3(-0.02, 0.1, 0.62), 4, 23, dt, cut, 0.02 * Math.sin(t * 9));
    else if (shot === 3) shots.to(V3(at, 0.52, 0.05, -0.3), V3(at, 0.13, 0.05 - 0.02 * sm(after, -0.2, 0.1), 0.02), 5, 22, dt, cut);
    else if (shot === 4) {
      // El tupper se mueve solo. Se corta la luz.
      const q = clamp((t - AMB.leave) / 1.9, 0, 1);
      shots.to(V3(amb.box, 0.27 - 0.05 * q, 0.045, -0.13), V3(amb.box, 0, 0.032, 0), 4, 27 + 5 * q, dt, cut);
      focus = amb.box;
    } else if (shot === 5) {
      shots.to(V3(amb.box, 0.25, 0.012, 0.14), V3(amb.box, 0, 0.05, 0), 4, 26, dt, cut);
      focus = amb.box;
    } else if (shot === 6) {
      // Desde arriba, contra la tabla iluminada: SÓLO PIES y la sombra larga que se viene.
      shots.to(V3(bro, 0.135 - 0.008 * (t - AMB.bro), 0.062, 0.05), V3(bro, 0.03, 0.002, 0), 5, 40, dt, cut);
      focus = bro;
    } else if (shot === 7) {
      shots.to(V3(egg, 0.13, 0.058, -0.055 + 0.01 * (t - AMB.egg)), V3(egg, 0.03, 0.004, 0), 5, 40, dt, cut);
      focus = egg;
    } else if (shot === 8) {
      const up = sm(t, AMB.qui + 0.8, AMB.qui + 1.3);
      shots.to(V3(qui, 0.19 + 0.05 * up, 0.014 - 0.006 * up, -0.075), V3(qui, 0, 0.018 + 0.014 * up, 0), 5, 40 - 10 * up, dt, cut);
      focus = qui;
    } else if (shot === 9) {
      // LOS TRES contra la luz, y él chiquito con la vela.
      const q = (t - AMB.all) / (AMB.rico - AMB.all);
      shots.to(V3(back, 0.0 - 0.02 * q, 0.03, 0.06).setY(0.045), V3(bro, 0, 0.034, 0.012), 3, 27, dt, cut);
      focus = bro.clone().lerp(body, 0.4);
    } else if (shot === 10) {
      // Él, desde donde lo miran ellos: chiquito, con la luz en la cara.
      shots.to(V3(body, -0.125, 0.07, 0.1 - 0.015 * (t - AMB.rico)), V3(chest, 0, 0, -0.004), 5, 32, dt, cut);
    } else {
      // Se le vienen encima: cada paso, un golpe de cámara.
      shots.to(V3(body, 0.075, -0.006, 0.055).setY(0.028), V3(bro, 0.02 * push, 0.036, 0.004), 5, 27 + 2.5 * push, dt, cut);
      focus = bro;
    }
    if (shot === 1) crowd.jump(t, 0.014);
    else crowd.home();
    shots.focus(focus, shot >= 6 && shot <= 8 ? 7 : 14);
    // De día, el sol de siempre; de noche la luz viene de la cocina, por atrás de ellos y cada vez más rasante: sombras largas.
    if (dark < 1) shots.sun(shot === 1 ? crowd.at : body.clone().lerp(at, 0.4));
    else {
      const s = g.stage.sun;
      const low = shot === 10 ? 0.7 : lerp(0.42, 0.17, sm(t, AMB.all, AMB.no));
      s.target.position.copy(at).add(new THREE.Vector3(0.12, 0, 0));
      s.position.copy(s.target.position).add(new THREE.Vector3(-1, low, -0.3));
      s.target.updateMatrixWorld();
    }
    crumbs.update(dt);
    if (t > AMB.end) {
      mode = 'done';
      ctx.arrived();
    }
  };

  return {
    update(dt) {
      const inp = input();
      if (mode === 'ambush') {
        ctx.edges.clear();
        if (inp.jump && mT > 0.8) {
          mode = 'done';
          return ctx.arrived();
        }
        drawAmbush(dt);
        return shots.tick(dt);
      }
      mT += dt;
      clock += dt;
      if (mode === 'top' || mode === 'fly') {
        ctx.edges.clear();
        if (inp.jump && mT > 0.4) {
          if (mode === 'fly') return startAmbush();
          start();
        }
      }
      if (mode === 'run') {
        acc += dt;
        for (let n = 0; acc >= SLOPE.dt && mode === 'run'; n++) {
          acc = n > 5 ? 0 : acc - SLOPE.dt;
          stepSlope(run, slope, n ? { ...inp, jump: false } : inp, tries);
          // Recién cuando el motor las leyó: si no, la que cae en un cuadro sin paso se pierde.
          ctx.edges.clear();
          events();
        }
      }
      if (mode === 'caught') {
        ctx.edges.clear();
        nite.style.opacity = `${sm(mT, CAUGHT - 0.35, CAUGHT)}`;
        if (mT > CAUGHT) {
          tries++;
          nite.style.opacity = '0';
          start();
          shots.is(-2);
        }
      }
      if ((mode as string) === 'fly') drawFly(dt);
      else drawRun(dt);
      shots.tick(dt);
    },
    kid: () => ({ mood: 'cry', away: Infinity }),
    dispose() {
      gone = true;
      amb?.dispose();
      hidden.forEach((o) => (o.visible = true));
      night(0, 1);
      crumbs.clear();
      for (const s of sticks) {
        s.src.visible = true;
        scene.remove(s.o);
        s.mats.forEach((m) => m.dispose());
      }
      candle.dispose();
      hill.dispose();
      crowd.home();
      ctx.cine(false);
      g.stage.aberration.offset.set(0, 0);
      ui.classList.remove('sloping', 'ambush');
      nite.remove();
      keysEl.innerHTML = keysOld;
      st.remove();
    },
    debug: () => ({ mode, t: mT, tries, run: { ...run, events: [] }, len: slope.len, slope, amb: !!amb }),
    cheat(what) {
      if (what === 'go') start();
      if (what === 'end') start(), Object.assign(run, { s: lip - 0.02, w: slope.mid(lip), wave: lip - 0.2 });
      if (what === 'late') run.wave = run.s;
      if (what === 'fly') Object.assign(run, { s: lip, w: slope.mid(lip), wave: lip - 0.2 }), go('fly');
      if (what === 'ambush') startAmbush();
      const f = /^at:([\d.]+)$/.exec(what);
      if (f && mode !== 'run') mT = +f[1];
      else if (f) Object.assign(run, { s: +f[1] * slope.len, w: slope.mid(+f[1] * slope.len), wave: +f[1] * slope.len - 0.2, vs: SLOPE.speed, vw: 0, up: 0, vup: 0, stuck: 0, boost: 0 });
    },
  };
}
