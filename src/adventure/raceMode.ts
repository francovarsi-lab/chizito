/**
 * LA CARRERA A LA COCINA dibujada (motor puro: `race.ts`; pista y rivales: `raceView.ts`). Una velita no alcanza para tostarlos a
 * todos: hay que llegar AL HORNO antes que los tres rivales, con las ruedas que se armó en los pies (aceituna, papita, nacho o palito
 * de la selva: cada una rueda y se maneja distinto). SE PUEDE PERDER: el primero que llega cierra la puerta. ESPACIO saltea el final.
 */
import * as THREE from 'three';
import { ownMeshes } from '../creature/resolve';
import type { V3 } from '../creature/types';
import { Crumbs } from '../fx/Crumbs';
import { ROOM } from '../render/Room';
import { keyHints } from '../ui/keyHints';
import type { ClimbCtx, ClimbMode } from './climbMode';
import { createRace, createTrack, lapOf, pilot, RACE, rivalPace, stepRace, WHEELS, wheelOf, type RaceInput, type RaceState } from './race';
import { buildRaceView, DOOR, type RaceView } from './raceView';
import { limbRig } from './rig';
import { createShots } from './shots';

const CSS = `
#adv.racing .eye,#adv.racing .clock,#adv.racing .goal{display:none}
#adv .race{position:absolute;inset:0;pointer-events:none;-webkit-text-stroke:.17em #0d1024;paint-order:stroke fill;text-shadow:0 .09em 0 #0d1024}
#adv.cine .race{display:none}
#adv .race .pos{position:absolute;left:30px;top:20px;font:400 104px/1 var(--display);color:#ffd23f}#adv .race .pos small{font-size:.45em}
#adv .race .pos.up{animation:advPos .35s}@keyframes advPos{40%{transform:scale(1.35) rotate(-6deg)}}
#adv .race .lap{position:absolute;right:30px;top:24px;font:400 34px/1 var(--display);color:#fff}
#adv .race svg{position:absolute;right:26px;top:70px;width:210px;height:126px;overflow:visible}
#adv .race .zoom{position:absolute;inset:0;opacity:0;background:repeating-conic-gradient(from 0deg at 50% 46%,#fff0 0 5deg,#fffb 5.5deg 6.1deg,#fff0 6.6deg 11deg);-webkit-mask:radial-gradient(ellipse at 50% 46%,#0000 42%,#000 92%);mask:radial-gradient(ellipse at 50% 46%,#0000 42%,#000 92%)}
`;
const F = ROOM.floorY;
const UP = new THREE.Vector3(0, 1, 0);
const sm = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
/** Cómo maneja cada rival: destreza y carril (Brocoloco pelea la punta). */
const SKILL = [0, 0.9, 0.62, 0.55];
const LANE = [0, -0.07, 0.08, 0];
const COLORS = ['#ffd23f', '#4fb83a', '#ffffff', '#d9a066'];

export interface RaceMode extends ClimbMode {
  at(): THREE.Vector3;
}

export function startRace(ctx: ClimbCtx): RaceMode {
  const g = ctx.game();
  const { scene } = g.stage;
  const ui = ctx.ui;
  const shots = createShots(g);
  const once = shots.once;
  const audio = (id: Parameters<typeof g.audio.play>[0], k = 1): void => g.audio.play(id, k);
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const track = createTrack();
  const hud = document.createElement('div');
  hud.className = 'race';
  const pts = Array.from({ length: 90 }, (_, i) => track.at((i / 90) * track.len)).map((p) => `${((p.x - ROOM.cx) * 28).toFixed(1)},${(p.z * 28).toFixed(1)}`);
  hud.innerHTML = `<div class="zoom"></div><div class="pos"></div><div class="lap"></div><svg viewBox="-105 -68 210 92"><polygon points="${pts.join(' ')}" fill="none" stroke="#0d1024" stroke-width="13" stroke-linejoin="round"/><polygon points="${pts.join(' ')}" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>${[3, 2, 1, 0].map((i) => `<circle r="${i ? 6 : 8}" fill="${COLORS[i]}" stroke="#0d1024" stroke-width="3" data-i="${i}"/>`).join('')}</svg>`;
  ui.prepend(hud);
  const $ = (q: string): HTMLElement => hud.querySelector(q) as HTMLElement;
  const [posEl, lapEl, zoomEl] = [$('.pos'), $('.lap'), $('.zoom')];
  const dots = [0, 1, 2, 3].map((i) => hud.querySelector(`[data-i="${i}"]`)!);
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const oldKeys = keysEl.innerHTML;
  keysEl.innerHTML = keyHints('← → doblar · ESPACIO (mantener) derrapar · ↓ frenar · ESC salir');
  ui.classList.add('racing');
  const crumbs = new Crumbs(scene, '#f2c95a');
  const chips = new Crumbs(scene, '#8a4a28');

  // ── LAS RUEDAS que se armó: giran de verdad sobre su eje y apoyan con su forma (el nacho, a los saltos). ──
  const worn = [...g.construction.nodes.values()].filter((n) => n.data.mount === 'tail' && WHEELS[n.data.type]);
  const wheels = worn.map((n) => {
    const o = n.object;
    o.updateMatrix();
    const inv = o.matrixWorld.clone().invert();
    const v: THREE.Vector3[] = [];
    for (const m of ownMeshes(n)) {
      const p = m.geometry.getAttribute('position');
      const M = inv.clone().multiply(m.matrixWorld);
      for (let i = 0; i < p.count; i += Math.ceil(p.count / 900)) v.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(M));
    }
    const bb = new THREE.Box3().setFromPoints(v);
    const size = bb.getSize(new THREE.Vector3());
    const order = [0, 1, 2].sort((a, b) => size.getComponent(a) - size.getComponent(b));
    // Lo chato (papita, nacho) rueda sobre su lado fino; lo alargado (aceituna, palito de la selva), sobre el largo.
    const flat = size.getComponent(order[0]) < size.getComponent(order[1]) * 0.4;
    const ax = (i: number): THREE.Vector3 => new THREE.Vector3().setComponent(i, 1);
    const axle = ax(flat ? order[0] : order[2]);
    const a = ax(flat ? order[1] : order[0]);
    const b = axle.clone().cross(a);
    const center = bb.getCenter(new THREE.Vector3());
    const at2 = v.map((p) => [p.clone().sub(center).dot(a), p.clone().sub(center).dot(b)]);
    /** Alto del eje sobre el piso según cuánto giró. */
    const table = Array.from({ length: 64 }, (_, i) => {
      const t = (i / 64) * Math.PI * 2;
      return -Math.min(...at2.map(([x, y]) => -x * Math.sin(t) + y * Math.cos(t)));
    });
    const r = table.reduce((s, x) => s + x, 0) / 64;
    return { o, pos: o.position.clone(), quat: o.quaternion.clone(), center, at: center.clone().applyMatrix4(o.matrix), inv: new THREE.Matrix4().makeBasis(a, b, axle).transpose(), high: (t: number): number => table[((Math.round((t / (Math.PI * 2)) * 64) % 64) + 64) % 64], r, ang: 0 };
  });
  const wheel = wheelOf(worn.map((n) => n.data.type));

  const { limbs, poseLimbs, tipOf } = limbRig(ctx);
  const legs = limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'leg').map(({ k }) => k);
  const body = new THREE.Vector3();
  let squash = 0;
  /** Sobre ruedas en `at` (piso), mirando a `yaw`. */
  const ride = (dt: number, at: THREE.Vector3, yaw: number, o: { v: number; lean?: number; pitch?: number; cheer?: number; wild?: number; back?: number; t: number }): void => {
    squash = Math.max(0, squash - dt * 3);
    const q = ctx.standing(yaw, o.lean ?? 0, o.pitch ?? 0);
    const c = new THREE.Vector3(at.x, F + ctx.foot + 0.03, at.z);
    const pose = (k: number, sd: number, role: string): V3 | null => {
      if (role === 'head') return null;
      if (role === 'leg') return [0.05 + 0.1 * squash, -1, sd * (0.34 + 0.35 * squash)];
      if (o.wild) return [0.4 * Math.sin(o.t * 21 + k * 2), 0.9 + 0.5 * Math.sin(o.t * 27 + k), sd];
      // Brazos: al viento con el turbo, de equilibrista en la curva, arriba festejando.
      return [0.25 - 1.1 * (o.back ?? 0), 0.1 - 0.35 * (o.back ?? 0) + sd * (o.lean ?? 0) * 2.2 + 1.7 * (o.cheer ?? 0) + 0.12 * Math.sin(o.t * 13 + k), sd * (1 - 0.3 * (o.back ?? 0))];
    };
    const place = (): void => {
      g.pivot.position.copy(c);
      g.pivot.quaternion.copy(q);
      g.pivot.scale.set(1, 1, 1);
      g.pivot.updateMatrixWorld(true);
    };
    place();
    poseLimbs(dt, pose, 12);
    for (const w of wheels) w.ang += (o.v * dt) / w.r;
    const hubs = wheels.length ? wheels.map((w) => w.at.clone().applyMatrix4(w.o.parent!.matrixWorld)) : legs.map((k) => tipOf(k, c, q));
    const high = (i: number): number => wheels[i]?.high(wheels[i].ang) ?? 0.0015;
    if (hubs.length) {
      const lift = Math.min(...hubs.map((h, i) => h.y - high(i) - F - 0.0022));
      c.y -= lift;
      hubs.forEach((h) => (h.y -= lift));
      place();
      poseLimbs(0, pose);
    }
    const dir = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    const W = new THREE.Matrix4().makeBasis(dir, UP, dir.clone().cross(UP));
    wheels.forEach((w, i) => {
      const h = hubs[i];
      h.y = F + 0.0022 + high(i);
      const Q = new THREE.Quaternion().setFromRotationMatrix(W.clone().multiply(new THREE.Matrix4().makeRotationZ(-w.ang)).multiply(w.inv));
      const pq = w.o.parent!.getWorldQuaternion(new THREE.Quaternion());
      w.o.quaternion.copy(pq.invert().multiply(Q));
      w.o.position.copy(w.o.parent!.worldToLocal(h.clone().sub(w.center.clone().applyQuaternion(Q))));
      w.o.updateMatrixWorld(true);
    });
    body.copy(c);
  };

  // ── Estado ──
  let view: RaceView | null = null;
  let gone = false;
  const cars = [wheel, wheelOf(['papita']), wheelOf(['nacho']), wheelOf(['palito-selva'])];
  let r: RaceState = createRace(track, cars);
  let mode: 'race' | 'win' | 'lose' | 'done' = 'race';
  let tries = 0;
  let acc = 0;
  let t = 0;
  let mT = 0;
  let place = 4;
  let lean = 0;
  let auto = false;
  /** La luz del cuarto (0 = abajo de la mesa, en penumbra). */
  const day = { env: scene.environmentIntensity, sun: g.stage.sun.intensity, k: 1 };
  const light = (k: number, dt: number): void => {
    day.k += (k - day.k) * (1 - Math.exp(-dt * 4));
    scene.environmentIntensity = day.env * lerp(0.42, 1, day.k);
    g.stage.sun.intensity = day.sun * lerp(0.3, 1, day.k);
  };
  void buildRaceView(scene, track, ctx.model).then((v) => {
    if (gone) return v.dispose();
    view = v;
    g.stage.renderer.compile(scene, g.stage.camera);
  });

  const input = (): RaceInput => {
    const h = (...c: string[]): boolean => c.some((k) => ctx.keys.has(k));
    return { lr: (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0), brake: h('ArrowDown', 'KeyS'), drift: h('Space') };
  };
  const at = (i: number): THREE.Vector3 => new THREE.Vector3(r.cars[i].x, F, r.cars[i].z);
  /** Cuánto se escucha lo que le pasa a otro (0 lejos, 1 al lado). */
  const near = (i: number): number => clamp(1.2 - Math.hypot(r.cars[i].x - r.cars[0].x, r.cars[i].z - r.cars[0].z) / 0.9, 0, 1);

  const events = (): void => {
    for (const e of r.events) {
      if (e.type === 'count') {
        ctx.say(`${e.n}`, 0.8);
        audio('caja', 0.7);
      }
      if (e.type === 'go') {
        ctx.say('¡YA!', 0.9);
        audio('round', 0.9);
        audio('hinchada-eh', 0.7);
        audio('zumbido', 0.8);
      }
      if (e.type === 'lap' && e.i === 0) {
        audio('logro', 0.7);
        ctx.say(e.n === RACE.laps - 1 ? '¡ÚLTIMA VUELTA!' : `VUELTA ${(e.n ?? 0) + 1}`, 1.3);
      }
      if (e.type === 'drift' && e.i === 0) audio('escalada-resbala', 0.35);
      if (e.type === 'turbo' && e.i === 0) {
        audio('avion', 0.9);
        if (e.big) ctx.say('¡TURBO!', 0.6);
      }
      if (e.type === 'pad' && e.i === 0) audio('aro', 0.8);
      if (e.type === 'bump') {
        const k = e.i ? near(e.i) : 1;
        if (k) audio('caja', 0.7 * k);
        if (e.i === 0) (shots.shake(0.012), (squash = 1), crumbs.emit(body, UP, 3));
      }
      if (e.type === 'touch') {
        const k = e.i === 0 || e.j === 0 ? 1 : near(e.i) * 0.6;
        if (k) audio('golpe', 0.6 * k);
        if (e.i === 0) (shots.shake(0.008), crumbs.emit(at(0).lerp(at(e.j), 0.5).setY(body.y), UP, 3));
      }
      if (e.type === 'spin') {
        const k = e.i ? near(e.i) : 1;
        if (k) (audio('golpe-pesado', 0.8 * k), audio('escalada-resbala', 0.6 * k));
        chips.emit(at(e.i).setY(F + 0.03), UP, 8);
        if (e.i === 0) {
          shots.shake(0.03);
          shots.hit();
          audio('miedo', 0.7);
        } else if (k > 0.5 && r.cars[0].boost) (ctx.say('¡PIMBA!', 0.7), audio('pimba', 1), shots.hit(0.6));
      }
      if (e.type === 'land') {
        const d = track.drops[e.k];
        const [x, z] = track.point(d.s, d.w);
        const k = clamp(1.2 - Math.hypot(x - r.cars[0].x, z - r.cars[0].z), 0, 1);
        if (k) (audio('golpe-pesado', 0.7 * k), shots.shake(0.014 * k));
      }
      if (e.type === 'over') {
        // Llegó el primero: adentro y PUM, la puerta.
        mode = r.cars[0].done ? 'win' : 'lose';
        mT = 0;
        shots.reset();
        ctx.cine(true);
        ctx.say('', 0);
        zoomEl.style.opacity = '0';
        audio(mode === 'win' ? 'hinchada-eh' : 'hinchada-uh', 1);
        from.copy(at(mode === 'win' ? 0 : r.cars.findIndex((c) => c.done)));
      }
    }
  };
  const from = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();

  const drawRivals = (dt: number, skip = -1): void => {
    for (const i of [1, 2, 3]) if (i !== skip) view!.rival(i, r.cars[i], dt);
    r.cars.forEach((c, i) => {
      const f = new THREE.Vector3(Math.sin(c.yaw), 0, -Math.cos(c.yaw));
      const k = c.boost ? 0.9 : c.drift && c.charge > 8 ? clamp(c.charge / RACE.drift.big, 0.25, 0.8) : 0;
      view!.spark(i, at(i).addScaledVector(f, -0.028), k, c.boost ? '#ffb347' : c.charge >= RACE.drift.big ? '#ff5fd0' : c.charge >= RACE.drift.small ? '#4fb8ff' : '#fff2d0');
    });
  };

  const drawRace = (dt: number): void => {
    const c = r.cars[0];
    const v = Math.hypot(c.vx, c.vz);
    const f = new THREE.Vector3(Math.sin(c.yaw), 0, -Math.cos(c.yaw));
    const spin = c.spin ? 1 - c.spin / RACE.spin : 0;
    lean += (c.steer * (c.drift ? 0.42 : 0.24) * Math.min(1, v) - lean) * Math.min(1, dt * 9);
    ride(dt, at(0), c.yaw + spin * Math.PI * 4 + c.drift * 0.4, { v: r.phase === 'count' ? 0 : v, lean, pitch: c.boost ? 0.22 : 0.06 + 0.1 * v, back: c.boost ? 1 : 0, wild: c.spin ? 1 : 0, t });
    ctx.face()?.set(c.spin ? 1 : 0);
    drawRivals(dt);
    if (c.drift && c.charge % 6 < 1) chips.emit(at(0).addScaledVector(f, -0.02).setY(F + 0.006), f.clone().negate().add(UP), 1);

    // Cámara: baja y pegada; al largar, da la vuelta desde adelante (se le ve la cara). Derrapando se abre para el otro lado.
    const dir = v > 0.3 ? new THREE.Vector3(c.vx / v, 0, c.vz / v).lerp(f, 0.6).normalize() : f.clone();
    const intro = r.phase === 'count' ? sm(r.count, 70, 190) : 0;
    const back = 0.2 + v * 0.045 + (c.boost ? 0.03 : 0);
    eye.copy(dir).multiplyScalar(-back).applyAxisAngle(UP, intro * Math.PI * 0.88).add(body);
    eye.y = lerp(F + 0.135, F + 0.05, intro);
    eye.x = clamp(eye.x, ROOM.cx - ROOM.sideX + 0.06, ROOM.cx + ROOM.sideX - 0.06);
    eye.z = Math.min(eye.z, ROOM.frontZ - 0.06);
    look.copy(body).addScaledVector(dir, 0.22 * (1 - intro)).setY(lerp(F + 0.055, body.y + 0.006, intro));
    shots.to(eye, look, 11, lerp(c.boost ? 15 : 20 - 2.5 * Math.min(1, v), 30, intro), dt, shots.is(0), -lean * 0.12);
    shots.focus(body, 16);
    const T = ROOM.table;
    light(Math.abs(c.x - ROOM.cx) < T.halfW && c.z < T.zFront ? 0 : 1, dt);
    shots.sun(body);

    if (c.place !== place) {
      if (r.phase === 'race' && c.place < place) {
        posEl.classList.remove('up');
        void posEl.offsetWidth;
        posEl.classList.add('up');
        if (c.place === 1) audio('japish', 0.6);
      }
      place = c.place;
    }
    const pos = `${c.place}<small>º</small>`;
    if (posEl.innerHTML !== pos) posEl.innerHTML = pos;
    const lap = `VUELTA ${lapOf(c, track)}/${RACE.laps}`;
    if (lapEl.textContent !== lap) lapEl.textContent = lap;
    r.cars.forEach((k, i) => dots[i].setAttribute('transform', `translate(${(k.x - ROOM.cx) * 28} ${k.z * 28})`));
    zoomEl.style.opacity = c.boost ? '.55' : '0';
  };

  const drawEnd = (dt: number): void => {
    mT += dt;
    const sill = new THREE.Vector3(DOOR.x, F, DOOR.z);
    const who = mode === 'win' ? 0 : r.cars.findIndex((c) => c.done);
    // El que ganó va derecho a la puerta; los demás siguen como venían.
    const go = clamp(mT / 1.5, 0, 1);
    const p = from.clone().lerp(sill.clone().add(new THREE.Vector3(mode === 'win' ? 0.16 : 0.03, 0, 0)), 1 - (1 - go) ** 1.6);
    const yaw = -Math.PI / 2;
    light(1, dt);
    if (mode === 'win') {
      const turn = sm(mT, 1.7, 2.15) * Math.PI;
      ride(dt, p, yaw + turn, { v: go < 1 ? 0.8 * (1 - go) : 0, cheer: 0.5 + 0.5 * Math.sin(mT * 9), t });
      drawRivals(dt);
      once('horno', mT > 0.35, () => ctx.subtitle('—¡EL HORNO! ¡Está prendido!', 1.6));
      once('todos', mT > 2.3, () => (ctx.subtitle('—¡Chizitos! ¡Acá entramos TODOS!', 1.9), audio('chizito-voz', 1)));
      once('logro', mT > 2.3, () => audio('logro', 1));
      const s = mT < 1.6 ? 1 : 2;
      const cut = shots.is(s);
      // Atrás de él, al ras del piso: chiquito contra la cocina enorme (la cámara se queda y él entra); después de frente.
      if (s === 1) shots.to(sill.clone().add(new THREE.Vector3(0.52 - 0.05 * mT, 0.075, 0.03)), sill.clone().add(new THREE.Vector3(0, 0.06, 0)), 4, 21, dt, cut);
      else shots.to(body.clone().add(new THREE.Vector3(0.17 - 0.008 * mT, 0.012, 0.03)), body.clone().add(new THREE.Vector3(0, -0.006, 0)), 5, 25, dt, cut);
      if (mT > 4.6) (mode = 'done'), ctx.arrived();
    } else {
      const shut = sm(mT, 1.35, 1.5);
      const c = r.cars[0];
      ride(dt, at(0), c.yaw, { v: Math.hypot(c.vx, c.vz), t });
      drawRivals(dt, who);
      view!.rivalAt(who, p.clone().add(new THREE.Vector3(-0.16 * sm(mT, 1, 1.4), 0, 0)), yaw, dt);
      view!.door(1 - shut);
      once('entra', mT > 0.1, () => audio('risa', 0.9));
      once('pum', shut > 0.9, () => {
        audio('tabla', 1);
        shots.shake(0.05);
        shots.hit();
        ctx.drama('¡TE CERRARON LA PUERTA!', 1.6);
      });
      ctx.face()?.set(1);
      shots.to(sill.clone().add(new THREE.Vector3(0.62 + 0.2 * sm(mT, 1.4, 1.8), 0.09, 0.05)), sill.clone().add(new THREE.Vector3(0, 0.15, 0)), 4, 19, dt, shots.is(3));
      if (mT > 3.3) restart();
    }
    shots.focus(mode === 'win' ? body : p, 16);
    shots.sun(mode === 'win' ? body : p);
  };
  const restart = (): void => {
    tries++;
    r = createRace(track, cars);
    place = 4;
    mode = 'race';
    shots.reset();
    view!.door(1);
    ctx.cine(false);
    ctx.face()?.set(0);
  };

  g.audio.musicOn(true, 'musica-carrera');

  return {
    at: () => body.clone().setY(F),
    update(dt) {
      if (mode === 'done') return;
      const skip = ctx.edges.has('Space') || ctx.edges.has('Enter');
      ctx.edges.clear();
      t += dt;
      if (!view) {
        // Se está armando la pista: él espera en la largada.
        ride(dt, at(0), r.cars[0].yaw, { v: 0, t });
        shots.to(body.clone().add(new THREE.Vector3(-0.15, 0.02, 0.05)), body, 6, 28, dt, shots.is(9));
        shots.focus(body, 16);
        shots.sun(body);
        return shots.tick(dt);
      }
      if (skip && mode === 'win' && mT > 0.8) return void ((mode = 'done'), ctx.arrived());
      acc += dt;
      const ease = Math.min(1, tries * 0.4);
      for (let n = 0; acc >= RACE.dt; n++) {
        acc = n > 5 ? 0 : acc - RACE.dt;
        const was: string = mode;
        stepRace(r, track, r.cars.map((_, i) => (i || auto ? pilot(r, track, i, i ? SKILL[i] : 1, LANE[i]) : input())), r.cars.map((_, i) => (i ? rivalPace(r, i, ease) : 1)));
        events();
        if (mode !== was) break;
      }
      view.frame(r.frame, dt);
      if (mode === 'race') drawRace(dt);
      else drawEnd(dt);
      crumbs.update(dt);
      chips.update(dt);
      shots.tick(dt);
    },
    kid: () => ({ mood: 'look', look: body.clone() }),
    dispose() {
      gone = true;
      view?.dispose();
      g.audio.musicOn(false);
      light(1, 9);
      for (const w of wheels) {
        w.o.position.copy(w.pos);
        w.o.quaternion.copy(w.quat);
      }
      ctx.face()?.set(0);
      crumbs.clear();
      chips.clear();
      ctx.cine(false);
      g.stage.aberration.offset.set(0, 0);
      ui.classList.remove('racing');
      hud.remove();
      keysEl.innerHTML = oldKeys;
      st.remove();
    },
    debug: () => ({ mode, t: mT, tries, ready: !!view, phase: r.phase, frame: r.frame, cars: r.cars.map((c) => ({ run: c.run, w: c.w, place: c.place, boost: c.boost, spin: c.spin, v: Math.hypot(c.vx, c.vz) })), len: track.len }),
    cheat(what) {
      if (what === 'auto') auto = true;
      if (what === 'go') r.count = 1;
      // `run:1.5` lo pone a mitad de la segunda vuelta; `last`/`lose` = a punto de terminar.
      const m = /^run:([\d.]+)$/.exec(what);
      const put = (i: number, run: number): void => {
        const s = (((r.cars[i].s - r.cars[i].run + run) % track.len) + track.len) % track.len;
        const c = track.at(s);
        Object.assign(r.cars[i], { x: c.x, z: c.z, s, w: 0, run, yaw: Math.atan2(c.tx, -c.tz), vx: c.tx * 0.9, vz: c.tz * 0.9 });
      };
      if (m) r.cars.forEach((_, i) => put(i, +m[1] * track.len + [0, 0.16, 0.3, -0.25][i]));
      if (what === 'last') put(0, track.len * RACE.laps - 0.3);
      if (what === 'lose') put(1, track.len * RACE.laps - 0.3);
    },
  };
}
