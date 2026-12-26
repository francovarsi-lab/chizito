/**
 * EL VUELO dibujado (motor puro: `fly.ts`; utilería: `flyView.ts`). DESPEGUE: el papel se pliega solo en el borde de la mesa, el
 * chizito se sube de un salto, mira para abajo y se tira. VUELO: cámara de atrás que se inclina con él. LLEGADA: patina adentro de la
 * caja del kiosco, se da vuelta… y desde la mesa bajan TODOS los demás. ESPACIO saltea las escenas.
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import { keyHints } from '../ui/keyHints';
import type { V3 } from '../creature/types';
import { CONFIG } from '../config';
import { Crumbs } from '../fx/Crumbs';
import { ROOM } from '../render/Room';
import type { ClimbCtx, ClimbMode } from './climbMode';
import { autopilot, createFlight, createFly, FLY, PAPERS, stepFlight, type FlyInput, type PaperId } from './fly';
import { buildFlyView, deckOf, foldGeometry, paperMaterial } from './flyView';
import { limbRig } from './rig';

export interface FlyCtx extends ClimbCtx {
  paper: PaperId;
  /** Lo alto que hay en la mesa (se choca). */
  blocks: { x: number; z: number; r: number; top: number }[];
  /** Cuánto se corre el centro de masa a la derecha (m). */
  side: number;
}
export interface FlyMode extends ClimbMode {
  /** Para capturas: `n` cuadros con piloto automático (sin dibujar en el medio). */
  auto(n: number): void;
  /** A quién mira el nene. */
  at(): THREE.Vector3;
}

const CSS = `
#adv.flying .eye,#adv.flying .clock,#adv.flying .goal{display:none}
#adv .fly{position:absolute;right:28px;top:26px;display:none;align-items:center;gap:16px;font:400 17px/1 var(--display);-webkit-text-stroke:.22em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024}
#adv.flying:not(.cine) .fly{display:flex}
#adv .fly .rings{display:flex;align-items:center;gap:8px;font-size:24px}
#adv .fly .rings i{width:26px;height:26px;border-radius:50%;box-shadow:inset 0 0 0 7px #ff9a1f,0 0 0 3px #0d1024}
#adv .fly .spd{position:relative;width:250px;height:18px;border-radius:10px;overflow:hidden;background:linear-gradient(90deg,#e0262b 0 24%,#0d1024aa 24%);box-shadow:0 0 0 3px #0d1024}
#adv .fly .spd i{position:absolute;left:0;top:0;bottom:0;border-radius:0 9px 9px 0;background:linear-gradient(#fff,#8fd8ff);transition:background .2s}
#adv .fly.low .spd i{background:#ffd23f}#adv .fly.low .spd{animation:advGrip .3s infinite alternate}
#adv .aim{position:absolute;left:0;top:0;width:0;height:0;border-left:13px solid transparent;border-right:13px solid transparent;border-bottom:24px solid #ffb01f;filter:drop-shadow(0 0 2px #0d1024) drop-shadow(0 3px 0 #0d1024);display:none}
`;

const sm = THREE.MathUtils.smoothstep;
const UP = new THREE.Vector3(0, 1, 0);
const F = ROOM.floorY;
/** Segundos: pliegues, salto arriba, mirar para abajo, largada. */
const TAKE = { fold: 3, hop: 3.5, look: 5.6, go: 6.3 };
const LAND = { turn: 1.5, call: 2.6, come: 3.2, close: 8.4, end: 10.8 };

export function startFly(ctx: FlyCtx): FlyMode {
  const g = ctx.game();
  const { scene, camera: cam } = g.stage;
  const ui = ctx.ui;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const hud = document.createElement('div');
  hud.className = 'fly';
  hud.innerHTML = '<div class="rings"><i></i><b>0</b></div><span>VELOCIDAD</span><div class="spd"><i></i></div>';
  const arrow = document.createElement('div');
  arrow.className = 'aim';
  ui.append(hud, arrow);
  ui.classList.add('flying');
  const ringN = hud.querySelector('b') as HTMLElement;
  const spd = hud.querySelector('.spd i') as HTMLElement;
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const oldKeys = keysEl.innerHTML;
  keysEl.innerHTML = keyHints('← → inclinar · ↑ sube (gasta velocidad) · ↓ pica (la gana) · ESC salir');

  const paper = PAPERS[ctx.paper];
  const w = createFly(paper, ctx.model.mass / 0.008, ctx.side, ctx.blocks);
  let p = createFlight(w);
  const view = buildFlyView(scene, w);
  const { geo, fold } = foldGeometry(paper);
  const paperMat = paperMaterial(ctx.paper);
  const plane = new THREE.Mesh(geo, paperMat);
  plane.castShadow = plane.receiveShadow = true;
  plane.frustumCulled = false;
  scene.add(plane);
  const deck = deckOf(paper);
  const crumbs = new Crumbs(scene, '#ffb01f');
  const rig = limbRig(ctx);
  const { limbs, poseLimbs, hip } = rig;

  // Estelas de las puntas de las alas (cinta que se afina).
  const TR = 34;
  const trails = [-1, 1].map((s) => {
    const tg = new THREE.BufferGeometry();
    const pos = new THREE.Float32BufferAttribute(new Float32Array(TR * 6), 3);
    tg.setAttribute('position', pos);
    tg.setIndex(Array.from({ length: TR - 1 }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => i * 2 + k)).flat());
    const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    m.frustumCulled = false;
    scene.add(m);
    return { s, m, pos, pts: [] as THREE.Vector3[] };
  });
  /** Debajo de la mesa entra menos luz: el cuarto se apaga de a poco. */
  const env0 = scene.environmentIntensity;
  const wipe = (): void => trails.forEach((t) => (t.pts.length = 0));

  const audio = (id: Parameters<Game['audio']['play']>[0], k = 1): void => g.audio.play(id, k);
  const done = new Set<string>();
  const once = (id: string, at: boolean, f: () => void): void => {
    if (!at || done.has(id)) return;
    done.add(id);
    f();
  };

  // ── Cámara (posición y mirada suavizadas; un corte = de golpe). ──
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let lens = 24;
  let camRoll = 0;
  let shake = 0;
  const camTo = (tp: THREE.Vector3, tl: THREE.Vector3, rate: number, focal: number, dt: number, cut = false): void => {
    const k = cut ? 1 : 1 - Math.exp(-dt * rate);
    camPos.lerp(tp, k);
    camLook.lerp(tl, cut ? 1 : 1 - Math.exp(-dt * rate * 1.8));
    lens += (focal - lens) * (cut ? 1 : Math.min(1, dt * 4));
    cam.setFocalLength(lens);
    cam.position.copy(camPos);
    if (shake > 1e-4) cam.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake));
    shake *= Math.exp(-dt * 7);
    cam.up.copy(UP);
    cam.lookAt(camLook);
    if (camRoll) cam.rotateZ(camRoll);
    cam.updateMatrixWorld();
  };
  const sunTo = (at: THREE.Vector3): void => {
    g.stage.sun.target.position.copy(at);
    g.stage.sun.position.copy(at).addScaledVector(CONFIG.light.direction, 1.5);
    g.stage.sun.target.updateMatrixWorld();
  };

  // ── El avión y el chizito arriba. ──
  const planeQ = (yaw: number, pitch: number, bank: number): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, -yaw, -bank, 'YXZ'));
  const legLen = Math.max(0, ...limbs.map((l) => (l.role === 'leg' ? l.reach : 0)));
  /** Del ala al centro del cuerpo: con las piernas abiertas (sin piernas, sentado). */
  const seat = legLen ? ctx.foot - legLen * 0.28 : ctx.tall / 2;
  const lagArm = { bank: 0, pitch: 0 };
  let bob = 0;
  const place = (c: THREE.Vector3, q: THREE.Quaternion): void => {
    g.pivot.position.copy(c);
    g.pivot.quaternion.copy(q);
    g.pivot.scale.set(1, 1, 1);
    g.pivot.updateMatrixWorld(true);
  };
  /** Parado en el ala: pies apoyados, brazos de equilibrista (se abren contra la inclinación; al picar van para atrás). */
  const ride = (dt: number, pos: THREE.Vector3, yaw: number, pitch: number, bank: number, cheer = 0): THREE.Vector3 => {
    const pq = planeQ(yaw, pitch, bank);
    plane.position.copy(pos);
    plane.quaternion.copy(pq);
    bob += (pitch - lagArm.pitch) * 0.4;
    lagArm.bank += (bank - lagArm.bank) * (1 - Math.exp(-dt * 5));
    lagArm.pitch += (pitch - lagArm.pitch) * (1 - Math.exp(-dt * 5));
    bob *= Math.exp(-dt * 6);
    // Se recuesta hacia adentro de la curva y se agacha cuando la trompa sube de golpe.
    const crouch = THREE.MathUtils.clamp(bob, 0, 0.25) * 0.03;
    const q = pq.clone().multiply(ctx.standing(0, 0.25 * bank, 0.16 - 0.35 * pitch));
    const c = new THREE.Vector3(0, deck + seat - crouch, 0.012).applyQuaternion(pq).add(pos);
    const inv = pq.clone().invert();
    poseLimbs(
      dt,
      (k, side, role) => {
        if (role === 'leg') {
          // Pie en el ala: baja lo que hay de la cadera al ala y abre el resto.
          const h = hip(k, c, q).sub(pos).applyQuaternion(inv);
          const drop = Math.min(limbs[k].reach * 0.96, h.y - deck);
          const open = Math.sqrt(limbs[k].reach ** 2 - drop ** 2);
          return ctx.fighterDir(new THREE.Vector3(side * open * 0.92, -drop, side * open * 0.35).applyQuaternion(pq), q);
        }
        const up = 0.25 + side * (bank * 1.1 + (bank - lagArm.bank) * 1.6) + cheer * 1.6;
        return [0.15 + Math.min(0, pitch) * 1.3, up + Math.sin(p.frame * 0.35 + k) * 0.05, side] as V3;
      },
      10,
    );
    place(c, q);
    return c;
  };

  let mode: 'take' | 'fly' | 'land' | 'done' = 'take';
  let t = 0;
  let acc = 0;
  let shot = -1;
  const S = w.start;
  const f0 = new THREE.Vector3(Math.sin(S.yaw), 0, -Math.cos(S.yaw));
  const r0 = new THREE.Vector3(-f0.z, 0, f0.x);
  /** Dónde se pliega: en la mesa, un poco antes del borde. */
  const pad = new THREE.Vector3(S.x, 0.0015, S.z).addScaledVector(f0, -0.17);
  const at = (o: THREE.Vector3, f: number, r: number, y: number): THREE.Vector3 => o.clone().addScaledVector(f0, f).addScaledVector(r0, r).setY(o.y + y);
  const toBox = new THREE.Vector3(w.box.x - 0.12, 0, w.box.z).sub(pad).setY(0).normalize();
  const show = (on: boolean): void => {
    trails.forEach((x) => (x.m.visible = on));
    arrow.style.display = 'none';
  };

  const drawTake = (dt: number): void => {
    ctx.cine(true);
    show(false);
    t += dt;
    const k = t < TAKE.fold ? (Math.min(2.7, Math.max(0, t - 0.35)) / 2.7) * 3 : 3;
    // Cada doblez: rápido y asentado, con un rebotito de la hoja.
    const step = Math.floor(k) + sm(k % 1, 0.1, 0.62);
    fold(Math.min(3, step));
    for (let i = 0; i < 3; i++) once(`doblez${i}`, k > i + 0.1, () => audio('papel', 1));
    const hop = THREE.MathUtils.clamp((t - TAKE.fold) / (TAKE.hop - TAKE.fold), 0, 1);
    const run = Math.max(0, t - TAKE.look) / (TAKE.go - TAKE.look);
    const pos = at(pad, 0.17 * run * run, 0, hop > 0.98 ? 0 : 0.006 * Math.sin((k % 1) * Math.PI));
    const side = at(pad, -0.02, -paper.w * 0.5 - 0.045, ctx.foot);
    let head: THREE.Vector3;
    if (hop < 1) {
      plane.position.copy(pos);
      plane.quaternion.copy(planeQ(S.yaw, 0, 0));
      const on = new THREE.Vector3(pos.x, deck + seat, pos.z).addScaledVector(f0, -0.012);
      const c = side.lerp(on, hop);
      c.y += Math.sin(hop * Math.PI) * 0.045 + (t < TAKE.fold ? Math.abs(Math.sin(t * 6)) * 0.003 : 0);
      // De costado, dirigiendo los dobleces con los brazos; después gira hacia adelante en el aire.
      const q = ctx.standing(S.yaw + (1 - hop) * 1.9, 0, 0.12 * Math.sin(t * 6) * (1 - hop));
      poseLimbs(dt, (i, sd, role) => (role === 'leg' ? [0, -1, sd * (0.16 + 0.5 * Math.sin(hop * Math.PI))] : [0.9, 0.3 + 0.8 * Math.sin(t * 7 + i), sd * 0.7]), 12);
      place(c, q);
      head = c;
    } else {
      once('arriba', true, () => {
        audio('papel', 0.8);
        ctx.subtitle('—Ahí abajo está la caja del KIOSCO. ¡Nos vamos a casa!', 2.4);
      });
      head = ride(dt, pos, S.yaw, 0, Math.sin(t * 3) * 0.03);
    }
    once('larga', run > 0, () => audio('avion', 0.9));
    const s = t < TAKE.fold ? 0 : t < TAKE.hop + 0.35 ? 1 : t < TAKE.look ? 2 : 3;
    const cut = s !== shot;
    shot = s;
    camRoll = 0;
    if (s === 0) camTo(at(pad, 0.2 - 0.02 * t, 0.12, 0.17), at(pad, 0, -0.02, 0.012), 5, 30, dt, cut);
    else if (s === 1) camTo(at(pad, 0.24, 0.1, 0.05), at(pad, 0, 0, 0.05), 5, 27, dt, cut);
    // Por encima del hombro: el vacío, el piso y la caja allá abajo.
    else if (s === 2) camTo(head.clone().addScaledVector(toBox, -0.17 + 0.02 * (t - TAKE.hop)).setY(0.17), head.clone().addScaledVector(toBox, 0.1).setY(0.035), 5, 19, dt, cut);
    else camTo(at(pad, -0.3, 0, 0.13), at(pad, 0.4, 0, 0), 5, 20, dt, cut);
    g.stage.dof.focusBand = 12;
    g.stage.focusTarget.copy(head);
    sunTo(head);
    if (t >= TAKE.go) goFly();
  };
  const goFly = (): void => {
    mode = 'fly';
    fold(3);
    ctx.cine(false);
    ctx.subtitle('', 0.01);
    ctx.say('¡A VOLAR!<small>pasá por los AROS', 2.6);
    done.add('arriba');
  };

  const events = (): void => {
    for (const e of p.events) {
      if (e.type === 'ring') {
        const r = w.rings[e.i];
        view.eat(e.i);
        const c = new THREE.Vector3(r.x, r.y, r.z);
        const rt = new THREE.Vector3(Math.cos(r.yaw), 0, Math.sin(r.yaw));
        for (let i = 0; i < 12; i++) {
          const d = rt.clone().multiplyScalar(Math.cos((i / 12) * 7)).addScaledVector(UP, Math.sin((i / 12) * 7));
          crumbs.emit(c.clone().addScaledVector(d, 0.15), d, 2);
        }
        audio('aro', 0.7 + e.i * 0.02);
      }
      if (e.type === 'miss') once('miss', true, () => ctx.say('¡SE TE PASÓ UN ARO!<small>sin aros no llegás: buscá la flecha</small>', 1.8));
      if (e.type === 'stall') {
        audio('miedo', 0.8);
        ctx.say('¡SIN VELOCIDAD!<small>↓ picá para recuperarla</small>', 1.2);
      }
      if (e.type === 'crash') {
        shake = 0.02;
        audio(e.id === 'globo' ? 'salto' : 'caja', 1);
        const face = new THREE.Vector3(p.x, p.y, p.z);
        crumbs.emit(face, new THREE.Vector3(-Math.sin(p.yaw), 0.6, Math.cos(p.yaw)), 10);
        ctx.drama(({ globo: '¡BOING!', chicle: '¡PEGADO!', piso: '¡AL PISO!', mantel: '¡EL MANTEL!' } as Record<string, string>)[e.id] ?? '¡CRASH!', 0.9);
        ctx.face()?.set(1);
      }
      if (e.type === 'back') {
        wipe();
        ctx.face()?.set(0);
        shot = -1;
      }
      if (e.type === 'end') {
        mode = 'land';
        t = 0;
        shot = -1;
        audio('escalada-resbala', 0.8);
      }
    }
  };

  const drawFly = (dt: number): void => {
    const pos = new THREE.Vector3(p.x, p.y, p.z);
    const f = new THREE.Vector3(Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    let head = pos;
    if (p.phase === 'crash') {
      // Rebota y cae dando vueltas (abollado).
      const k = p.t / FLY.crash;
      const drop = pos.clone().addScaledVector(f, -0.12 * k).setY(Math.max(F + 0.02, p.y + 0.05 * k - 0.5 * k * k));
      fold(3 - 1.4 * sm(k, 0, 0.3));
      head = ride(dt, drop, p.yaw + k * 2.2, p.pitch - 1.2 * k, p.bank + 5 * k, 1);
    } else {
      if (shot < 0) fold(3);
      ride(dt, pos, p.yaw, p.pitch, p.bank);
      for (const tr of trails) {
        const tip = plane.localToWorld(new THREE.Vector3(tr.s * paper.w * 0.5, deck * 1.35, paper.l * 0.42));
        tr.pts.unshift(tip);
        if (tr.pts.length > TR) tr.pts.pop();
        tr.pts.forEach((q, i) => {
          const wd = 0.0013 * (1 - i / TR);
          tr.pos.setXYZ(i * 2, q.x, q.y + wd, q.z);
          tr.pos.setXYZ(i * 2 + 1, q.x, q.y - wd, q.z);
        });
        for (let i = tr.pts.length; i < TR; i++) for (const j of [0, 1]) tr.pos.setXYZ(i * 2 + j, tr.pts[tr.pts.length - 1].x, tr.pts[tr.pts.length - 1].y, tr.pts[tr.pts.length - 1].z);
        tr.pos.needsUpdate = true;
        (tr.m.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp((p.v / w.v0 - 0.9) * 0.5, 0.05, 0.45);
      }
    }
    trails.forEach((x) => (x.m.visible = p.phase === 'fly'));
    // Atrás y arriba, mirando adonde va; con velocidad se abre el lente. Debajo de la mesa baja con él (no atraviesa el mantel).
    const fast = p.v / w.v0;
    const want = pos.clone().addScaledVector(f, -0.33).setY(p.y + 0.115 - Math.sin(p.pitch) * 0.13);
    const T = ROOM.table;
    if (Math.abs(want.x - ROOM.cx) < T.halfW + 0.09 && want.z < T.zFront + 0.09 && p.y < 0) want.y = Math.min(want.y, -ROOM.clothDrop - 0.05);
    want.set(THREE.MathUtils.clamp(want.x, ROOM.cx - ROOM.sideX + 0.05, ROOM.cx + ROOM.sideX - 0.05), Math.max(want.y, F + 0.06), Math.min(want.z, ROOM.frontZ - 0.05));
    camRoll += (-p.bank * 0.28 - camRoll) * (1 - Math.exp(-dt * 5));
    camTo(want, pos.clone().addScaledVector(f, 0.3).setY(p.y + 0.03 + Math.sin(p.pitch) * 0.2), 7, 23 - 5 * THREE.MathUtils.clamp(fast - 1, 0, 0.8), dt, shot < 0);
    shot = 0;
    const under = Math.abs(p.x) < T.halfW && p.z < T.zFront && p.y < 0 ? 0.62 : 1;
    scene.environmentIntensity += (env0 * under - scene.environmentIntensity) * (1 - Math.exp(-dt * 3));
    g.stage.dof.focusBand = 12;
    g.stage.focusTarget.copy(head);
    sunTo(pos);
    ringN.textContent = `${p.got}`;
    spd.style.width = `${Math.min(100, (fast / FLY.max) * 100)}%`;
    hud.classList.toggle('low', fast < FLY.stall * 1.25);
    // Flecha al próximo aro (o a la caja) si no está a la vista.
    const nx = w.rings[p.next] ?? { x: w.box.x, y: F + 0.2, z: w.box.z };
    const n = new THREE.Vector3(nx.x, nx.y, nx.z).project(cam);
    const behind = n.z > 1;
    const off = behind || Math.abs(n.x) > 0.92 || Math.abs(n.y) > 0.88;
    arrow.style.display = off && p.phase === 'fly' ? 'block' : 'none';
    if (off) {
      const a = Math.atan2(behind ? -n.y : n.y, behind ? -n.x : n.x);
      arrow.style.transform = `translate(${innerWidth * (0.5 + 0.4 * Math.cos(a)) - 13}px,${innerHeight * (0.5 - 0.38 * Math.sin(a)) - 12}px) rotate(${Math.PI / 2 - a}rad)`;
    }
  };

  const from = new THREE.Vector3();
  const drawLand = (dt: number): void => {
    ctx.cine(true);
    show(false);
    scene.environmentIntensity = env0;
    if (!t) {
      from.set(p.x, p.y, p.z);
      ctx.say('', 0);
    }
    t += dt;
    const B = w.box;
    const base = new THREE.Vector3(B.x, F + 0.008, B.z + B.d * 0.5);
    // Toca, patina levantando migas y queda cruzado.
    const k = 1 - (1 - Math.min(1, t / 1)) ** 3;
    const pos = from.clone().lerp(base, k).setY(Math.max(F + 0.008, from.y + (base.y - from.y) * sm(t, 0, 0.35)));
    if (t < 0.8 && t > 0.3) crumbs.emit(pos, new THREE.Vector3(0, 0.3, -1), 1);
    const yaw = Math.PI + (p.yaw > 0 ? p.yaw - Math.PI : p.yaw + Math.PI) * (1 - k);
    const turn = sm(t, LAND.turn, LAND.turn + 0.5);
    const cheer = t > LAND.come + 0.6 ? 0.5 + 0.5 * Math.sin(t * 9) : 0;
    let head: THREE.Vector3;
    if (turn <= 0) head = ride(dt, pos, yaw + 0.5 * sm(t, 0.3, 1), 0, 0.12 * Math.sin(t * 14) * Math.exp(-t * 3));
    else {
      // Se baja de un salto y se da vuelta hacia la mesa.
      plane.position.copy(pos);
      plane.quaternion.copy(planeQ(yaw + 0.5, 0, 0));
      const c = pos.clone().add(new THREE.Vector3(-0.1 * turn, 0, 0)).setY(F + 0.006 + THREE.MathUtils.lerp(deck + seat, ctx.foot, turn) + Math.sin(turn * Math.PI) * 0.03 + Math.max(0, Math.sin(t * 9)) * 0.016 * (cheer ? 1 : 0));
      poseLimbs(dt, (i, sd, role) => (role === 'leg' ? [0, -1, sd * 0.18] : [0.35, -0.4 + 1.7 * cheer + 0.25 * Math.sin(t * 12 + i), sd]), 12);
      place(c, ctx.standing(Math.PI * (1 - turn) + 0.5 * (1 - turn), 0, 0));
      head = c;
    }
    once('casa', t > 0.9, () => ctx.subtitle('—¡Llegué! ¡CHIZITOS! ¡SE PUEDE!', 1.7));
    once('vienen', t > LAND.come, () => {
      ctx.drama('¡VIENEN TODOS!', 1.6);
      audio('japish', 1);
      audio('avion', 0.9);
    });
    // Él llegó tostado; los demás siguen crudos: a la cocina (la carrera).
    once('crudos', t > LAND.close - 1.5, () => ctx.subtitle('—¡Seguimos crudos! ¡Una velita no alcanza!', 2.2));
    once('horno', t > LAND.close + 0.9, () => {
      ctx.drama('¡AL HORNO!', 1.6);
      audio('hinchada-eh', 0.9);
    });
    const come = THREE.MathUtils.clamp((t - LAND.come + 1.3) / (LAND.close + 1.1 - LAND.come), 0, 1);
    view.family(come);
    const shut = sm(t, LAND.close, LAND.close + 0.7);
    view.lid(shut);
    once('cierra', t > LAND.close + 0.55, () => audio('caja', 1));
    const s = t < LAND.call ? 0 : t < LAND.close - 1.4 ? 1 : 2;
    const cut = s !== shot;
    shot = s;
    camRoll = 0;
    // Desde el fondo de la caja: la boca encuadra la mesa. Después, de afuera: todos adentro y el cartel.
    if (s === 0) camTo(new THREE.Vector3(B.x + 0.17, F + 0.13, B.z + B.d - 0.03), new THREE.Vector3(B.x - 0.03, F + 0.07, B.z + 0.14), 5, 20, dt, cut);
    else if (s === 1) camTo(new THREE.Vector3(B.x + 0.1, F + 0.06, B.z + B.d - 0.015), new THREE.Vector3(B.x - 0.04, F + 0.2, B.z + 0.06), 4, 14, dt, cut);
    else camTo(new THREE.Vector3(B.x - 0.3 + 0.03 * (t - LAND.close), F + 0.4, B.z - 0.74), new THREE.Vector3(B.x, F + 0.27, B.z + 0.05), 5, 21, dt, cut);
    g.stage.dof.focusBand = 12;
    g.stage.focusTarget.copy(head);
    sunTo(new THREE.Vector3(B.x, F + 0.1, B.z));
    if (t > LAND.end) {
      mode = 'done';
      ctx.arrived();
    }
  };

  return {
    update(dt) {
      const h = (...c: string[]): boolean => c.some((x) => ctx.keys.has(x));
      const inp: FlyInput = { lr: (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0), ud: (h('ArrowUp', 'KeyW') ? 1 : 0) - (h('ArrowDown', 'KeyS') ? 1 : 0) };
      const skip = ctx.edges.has('Space') || ctx.edges.has('Enter');
      ctx.edges.clear();
      if (skip && mode === 'take' && t > 0.4) goFly();
      if (skip && mode === 'land' && t > 0.6) t = Math.max(t, LAND.end);
      if (mode === 'take') drawTake(dt);
      else if (mode === 'fly') {
        acc += dt;
        let n = 0;
        while (acc >= FLY.dt && n < 6 && p.phase !== 'end') {
          acc -= FLY.dt;
          n++;
          stepFlight(p, w, inp);
          events();
        }
        if (n === 6) acc = 0;
        if (mode === 'fly') drawFly(dt);
      }
      if (mode === 'land' || mode === 'done') drawLand(dt);
      view.frame(p.frame + (mode === 'fly' ? 0 : t * 60), p.next, dt);
      crumbs.update(dt);
    },
    dispose() {
      view.dispose();
      plane.removeFromParent();
      geo.dispose();
      paperMat.dispose();
      for (const x of trails) {
        x.m.removeFromParent();
        x.m.geometry.dispose();
        (x.m.material as THREE.Material).dispose();
      }
      crumbs.clear();
      scene.environmentIntensity = env0;
      ctx.face()?.set(0);
      ctx.cine(false);
      ui.classList.remove('flying');
      hud.remove();
      arrow.remove();
      st.remove();
      keysEl.innerHTML = oldKeys;
    },
    at: () => new THREE.Vector3(p.x, p.y, p.z),
    auto(n) {
      for (let i = 0; i < n && mode === 'fly'; i++) {
        stepFlight(p, w, autopilot(p, w));
        events();
        if (mode === 'fly') drawFly(FLY.dt);
      }
    },
    debug: () => ({ mode, t, p, rings: w.rings.length }),
    /** `slope` = ya volando · `finish` = la llegada. */
    cheat(what) {
      if (what === 'slope') goFly();
      if (what === 'finish') {
        goFly();
        p = { ...createFlight(w), x: w.box.x, y: F + 0.2, z: w.box.z - 0.15, yaw: Math.PI, pitch: -0.1, next: w.rings.length };
      }
    },
  };
}
