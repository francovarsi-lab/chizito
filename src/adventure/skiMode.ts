/**
 * EL ESQUÍ (motor puro: `slope.ts`; la montaña: `slopeView.ts`) y LA EMBOSCADA (`ambush.ts`), dibujados. Baja con los esquís que se
 * armó (papita, nacho o palito de la selva: cada uno se maneja distinto) y la vela en alto: chocar, caerse al vacío o que lo alcance la
 * OLA de yogur le apaga el fuego. SE PUEDE PERDER: sin llama, de nuevo desde la cima (cada intento la ola viene un poco más floja).
 * Al llegar cruza la mesa hasta el bowl… y cae la tabla. ESPACIO saltea las escenas.
 */
import * as THREE from 'three';
import { ownMeshes } from '../creature/resolve';
import { CONFIG } from '../config';
import { Crumbs } from '../fx/Crumbs';
import { ROOM } from '../render/Room';
import { keyHints } from '../ui/keyHints';
import { AMB, createAmbush, STOMP, type Ambush } from './ambush';
import { createCandle } from './candle';
import { mountain, type ClimbCtx, type ClimbMode } from './climbMode';
import type { V3 } from '../creature/types';
import { limbRig } from './rig';
import { createShots, crowdOf } from './shots';
import { createSlopeRun, GEAR, offPos, PLAIN, SLOPE, stepSlope, type SlopeInput, type SlopeState } from './slope';

const CSS = `
#adv.sloping .eye,#adv.sloping .clock,#adv.sloping .goal{display:none}
#adv .run{position:absolute;left:26px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:16px}
#adv .run .flame{width:58px;height:76px;display:grid;place-items:end center;filter:drop-shadow(0 3px 0 #0d1024)}
#adv .run .flame i{width:46px;height:62px;background:radial-gradient(ellipse at 50% 78%,#fff6c9 0 22%,#ffd23f 38%,#ff7a1a 78%);border-radius:52% 48% 50% 50%/72% 70% 34% 32%;transform-origin:50% 100%;transition:transform .25s;animation:advFl .28s infinite alternate}
@keyframes advFl{to{border-radius:46% 54% 50% 50%/78% 66% 32% 34%;filter:brightness(1.12)}}
#adv .run .flame.low i{background:radial-gradient(ellipse at 50% 78%,#fff,#7ab6ff 60%,#3b5bd0)}
#adv .run .hill{position:relative;width:10px;height:250px;border-radius:6px;background:#fff8;box-shadow:0 0 0 3px #0d1024}
#adv .run .hill i{position:absolute;left:50%;width:20px;height:20px;border-radius:50%;background:#ffd23f;box-shadow:0 0 0 3px #0d1024;transform:translate(-50%,-50%)}
#adv .run .hill b{position:absolute;left:0;right:0;top:0;background:#fffdf6;border-radius:6px;box-shadow:0 0 0 2px #5fa8ff}
#adv .run .hill s{position:absolute;left:-5px;width:20px;height:4px;border-radius:2px;background:#e0262b}#adv .run .hill s.ok{background:#3fb950}
#adv .cue{position:absolute;left:50%;top:26%;transform:translate(-50%,-50%);font:400 clamp(44px,5vw,76px)/1 var(--display);color:#fff;-webkit-text-stroke:.17em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #e0262b;text-align:center;display:none}
#adv .cue small{display:block;font:800 22px/1.5 var(--text);color:#ffd23f;-webkit-text-stroke-width:.26em;text-shadow:none}
#adv .cue.on{display:block;animation:advCue .2s infinite alternate}
@keyframes advCue{to{transform:translate(-50%,-50%) scale(1.08)}}
#adv .frost{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 40%,transparent 45%,#fffdf6 105%)}
#adv .nite{position:absolute;inset:0;background:#05060d;opacity:0;pointer-events:none}
`;

const sm = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const UP = new THREE.Vector3(0, 1, 0);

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
  const hud = document.createElement('div');
  hud.innerHTML = `<div class="nite"></div><div class="frost"></div><div class="run"><div class="hill"><b></b><i></i></div><div class="flame"><i></i></div></div><div class="cue"></div>`;
  const els = Array.from(hud.children) as HTMLElement[];
  // El velo negro va DEBAJO de los textos de película.
  ui.prepend(...els);
  const [nite, frost, runEl, cue] = els;
  const flameEl = runEl.querySelector('.flame i') as HTMLElement;
  const dot = runEl.querySelector('.hill i') as HTMLElement;
  const waveEl = runEl.querySelector('.hill b') as HTMLElement;
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const keysOld = keysEl.innerHTML;
  keysEl.innerHTML = keyHints('← → doblar · ESPACIO saltar · ↓ agacharte · ↑ frenar · ESC salir');
  ui.classList.add('sloping');

  const cake = scene.getObjectByName('torta')!;
  const crowd = crowdOf(scene);
  const candle = createCandle(scene, cake, ctx.model, ctx.rootPoint);
  const { slope, hill } = mountain(scene, cake, crowd.at, ctx.foot + 0.016, 7);
  hill.melt(1);
  const crumbs = new Crumbs(scene, '#f2c95a');
  for (const gt of slope.gates) {
    const m = document.createElement('s');
    m.style.top = `${(gt.s / slope.len) * 100}%`;
    runEl.querySelector('.hill')!.appendChild(m);
  }

  // ── LOS ESQUÍS que se armó: en cada cuadro se apoyan en el terreno (la pierna se dobla, el esquí no). ──
  const skis = [...g.construction.nodes.values()]
    .filter((n) => n.data.mount === 'tail' && GEAR[n.data.type])
    .map((n) => {
      const o = n.object;
      o.updateMatrix();
      const inv = o.matrixWorld.clone().invert();
      const bb = new THREE.Box3();
      for (const m of ownMeshes(n)) {
        m.geometry.computeBoundingBox();
        bb.union(m.geometry.boundingBox!.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)));
      }
      const size = bb.getSize(new THREE.Vector3());
      const order = [0, 1, 2].sort((a, b) => size.getComponent(a) - size.getComponent(b));
      const ax = (i: number): THREE.Vector3 => new THREE.Vector3().setComponent(i, 1);
      const long = ax(order[2]);
      const thin = ax(order[0]);
      const center = bb.getCenter(new THREE.Vector3());
      return { o, pos: o.position.clone(), quat: o.quaternion.clone(), center, at: center.clone().applyMatrix4(o.matrix), half: size.getComponent(order[0]) / 2, inv: new THREE.Matrix4().makeBasis(long, thin, long.clone().cross(thin)).transpose() };
    });
  const gear = GEAR[[...g.construction.nodes.values()].find((n) => n.data.mount === 'tail' && GEAR[n.data.type])?.data.type ?? ''] ?? PLAIN;

  const { limbs, poseLimbs, tipOf } = limbRig(ctx);
  const legs = limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'leg').map(({ k }) => k);
  let squat = 0;
  const body = new THREE.Vector3();
  const bodyQ = new THREE.Quaternion();
  /** Esquiando sobre el punto `at` (plano de normal `n`), hacia `dir`. */
  const ride = (dt: number, at: THREE.Vector3, dir: THREE.Vector3, n: THREE.Vector3, o: { bank?: number; pitch?: number; roll?: number; lift?: number; tuck?: boolean; air?: boolean; t: number; wild?: number }): void => {
    squat = Math.max(0, squat - dt * 3.2);
    const crouch = Math.min(1, squat + (o.tuck ? 0.8 : 0.15) + (o.air ? 0.35 : 0));
    const q = ctx.standing(Math.atan2(dir.x, -dir.z), o.bank ?? 0, (o.pitch ?? 0) + (o.tuck ? 0.5 : 0.1) + (o.roll ?? 0));
    const c = at.clone().add(new THREE.Vector3(0, ctx.foot + (o.roll ? 0.022 * Math.sin(Math.min(Math.PI, o.roll / 2)) : 0), 0));
    const hug = candle.arms(o.tuck ? 0.15 : (o.lift ?? 1));
    const pose = (k: number, sd: number, role: string): V3 | null => {
      if (role === 'head') return null;
      if (role === 'arm') return hug.dirs.get(k) ?? [0.1, 0.35 + 0.3 * Math.sin(o.t * 7 + k), sd];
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
    poseLimbs(dt, pose, 12);
    // El plano del suelo debajo de cada pie.
    const plane = (p: THREE.Vector3): number => at.y - (n.x * (p.x - at.x) + n.z * (p.z - at.z)) / Math.max(0.3, n.y);
    const feet = skis.length ? skis.map((k) => k.at.clone().applyMatrix4(k.o.parent!.matrixWorld)) : legs.map((k) => tipOf(k, c, q));
    if (!o.roll && feet.length) {
      const lift = Math.min(...feet.map((f, i) => f.y - (skis[i]?.half ?? 0.0015) - plane(f)));
      c.y -= lift;
      feet.forEach((f) => (f.y -= lift));
      place();
      // El recorte de lo que queda adentro del cuerpo se calcula con el cuerpo ya en su lugar (si no, se comía las piernas).
      poseLimbs(0, pose);
    }
    // Cada esquí: largo hacia donde va, chato contra el piso.
    const nn = o.roll ? new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(UP, dir).normalize(), o.roll)) : n;
    const z = new THREE.Vector3().crossVectors(dir, nn).normalize();
    const x = new THREE.Vector3().crossVectors(nn, z).normalize();
    const W = new THREE.Matrix4().makeBasis(x, nn, z);
    skis.forEach((k, i) => {
      const f = feet[i];
      if (!o.roll && !o.air) f.y = plane(f) + k.half;
      const Q = new THREE.Quaternion().setFromRotationMatrix(W.clone().multiply(k.inv));
      const pq = k.o.parent!.getWorldQuaternion(new THREE.Quaternion());
      k.o.quaternion.copy(pq.invert().multiply(Q));
      k.o.position.copy(k.o.parent!.worldToLocal(f.clone().sub(k.center.clone().applyQuaternion(Q))));
      k.o.updateMatrixWorld(true);
    });
    hill.skis(feet, dir, nn, skis.length > 0);
    candle.hold(c, q, hug.grip);
    body.copy(c);
    bodyQ.copy(q);
  };

  // ── Estado ──
  let mode: 'intro' | 'run' | 'lost' | 'ambush' | 'done' = 'intro';
  let run: SlopeState = createSlopeRun(slope);
  let tries = 0;
  let acc = 0;
  let mT = 0;
  let bank = 0;
  let spin = 0;

  const input = (): SlopeInput => {
    const h = (...c: string[]): boolean => c.some((k) => ctx.keys.has(k));
    const r = { lr: (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0), tuck: h('ArrowDown', 'KeyS'), brake: h('ArrowUp', 'KeyW'), jump: ctx.edges.has('Space') };
    ctx.edges.clear();
    return r;
  };
  const go = (m: typeof mode): void => {
    mode = m;
    mT = 0;
    shots.reset();
  };
  const restart = (): void => {
    run = createSlopeRun(slope);
    frost.style.opacity = '0';
    runEl.querySelectorAll('s').forEach((x) => x.classList.remove('ok'));
    go('intro');
  };

  const events = (): void => {
    for (const e of run.events) {
      if (e.type === 'hit' || e.type === 'bar') {
        audio('golpe', 0.9);
        audio('arandano', 1);
        shots.shake(0.024);
        shots.hit();
        hill.splash(body, 26, 0.5);
        crumbs.emit(body, UP, 4);
        if (run.flame > 0.02) ctx.say(run.flame < 0.4 ? '¡LA VELA!' : e.type === 'bar' ? '¡TOC!' : '¡PUM!', 0.9);
      }
      if (e.type === 'gate') {
        audio('aro', 0.7);
        hill.gate(run.gate);
        runEl.querySelectorAll('.hill s')[run.gate]?.classList.add('ok');
      }
      if (e.type === 'ramp') audio('zumbido', 0.6);
      if (e.type === 'jump') audio('salto', 0.7);
      if (e.type === 'land') {
        audio('drop', 0.6);
        squat = 1;
        shots.shake(0.004);
        hill.splash(hill.point(run.s, run.w), 18, 0.32);
      }
      if (e.type === 'edge') audio('escalada-resbala', 0.35);
      if (e.type === 'loose') audio('crunch', 0.8);
      if (e.type === 'crash') {
        const r = slope.rocks[e.i];
        audio('golpe-pesado', 0.55);
        shots.shake(0.012);
        hill.splash(hill.point(r.s, r.w), 22, 0.4);
        crumbs.emit(hill.point(r.s, r.w), UP, 8);
      }
      if (e.type === 'off') {
        audio('miedo', 1);
        audio('caida', 0.4);
        ctx.subtitle('—¡Aaaaah!', 0.8);
      }
      if (e.type === 'fell') {
        audio('golpe-pesado', 0.9);
        shots.shake(0.04);
        shots.hit();
        hill.splash(hill.point(run.s, run.w), 40, 0.6);
      }
      if (e.type === 'burnt' || e.type === 'swallowed') {
        go('lost');
        audio(e.type === 'burnt' ? 'apaga' : 'poder-avalancha', 1);
        ctx.drama(e.type === 'burnt' ? '¡SE APAGÓ!' : '¡TE TAPÓ LA OLA!', 1.7);
      }
      if (e.type === 'end') startAmbush();
    }
  };

  const look = new THREE.Vector3();
  const drawRun = (dt: number, inp: SlopeInput): void => {
    const p = run;
    mT += dt;
    const a = slope.axis(p.s);
    const fwd = new THREE.Vector3(a.tx, 0, a.tz);
    const right = new THREE.Vector3(-a.tz, 0, a.tx);
    const dir = fwd.clone().multiplyScalar(Math.cos(p.yaw)).addScaledVector(right, Math.sin(p.yaw));
    const speed = Math.hypot(p.vs, p.vw);
    const t = p.frame / 60 + mT;
    const fear = p.tumble > 0 || p.flame < 0.35 || !!p.off || p.s - p.wave < 0.22 ? 1 : 0;
    ctx.face()?.set(fear);
    const point = (s: number, w: number): THREE.Vector3 => {
      // Antes de la largada el eje sigue derecho para atrás.
      if (s >= 0) return hill.point(s, w);
      const b = slope.axis(0);
      return hill.point(0, w).add(new THREE.Vector3(b.tx * s, 0, b.tz * s));
    };
    if (p.off) {
      // AL VACÍO: desde arriba, cayendo con él hasta la vuelta de abajo.
      const [x, y, z] = offPos(p, slope);
      const k = p.off.t / SLOPE.offFrames;
      ride(dt, new THREE.Vector3(x, y, z), dir, UP, { bank: Math.sin(t * 9) * 0.5, roll: 0.001 + k * 5.4, air: true, t, wild: 1, lift: 1 });
      const cut = shots.is(1);
      shots.to(new THREE.Vector3(x, y + 0.2, z).addScaledVector(fwd, -0.09), new THREE.Vector3(x, y - 0.05, z), 14, 20, dt, cut, 0.5 * k);
      shots.focus(body, 16);
    } else {
      const n = hill.normal(p.s, p.w);
      const base = hill.point(p.s, p.w);
      base.y = p.y;
      bank += ((p.air ? 0 : clamp(p.yaw, -1, 1) * Math.min(1, speed * 3)) * 0.6 - bank) * Math.min(1, dt * 8);
      spin = p.tumble > 0 ? (1 - p.tumble / SLOPE.tumble) * Math.PI * 2 : 0;
      const incline = Math.asin(clamp(n.dot(dir), -0.9, 0.9));
      ride(dt, base, dir, p.air ? UP : n, { bank, pitch: incline * 0.65 + (p.air ? -0.12 : 0), roll: spin, tuck: !!inp.tuck && !p.air, air: p.air, t, wild: p.tumble > 0 ? 0.8 : 0 });
      // Cámara sobre rieles: viaja por el camino detrás de él (nunca adentro de la torta) y mira adonde va.
      const back = 0.2 + speed * 0.07;
      const eye = point(p.s - back, p.w * 0.45);
      eye.y = Math.max(eye.y + 0.052, body.y + 0.034) + 0.026;
      const ahead = point(Math.min(slope.len, p.s + 0.2), p.w * 0.4);
      look.copy(body).lerp(ahead, 0.4).add(new THREE.Vector3(0, 0.016, 0));
      if (mode === 'intro') {
        // Arranca de frente (se le ve la cara y el fuego) y gira hasta quedar atrás.
        const k = sm(mT, 0.7, 1.9);
        const ang = Math.PI * (1 - k);
        const rel = eye.clone().sub(body);
        eye.copy(body).add(rel.applyAxisAngle(UP, ang * 0.92).multiplyScalar(lerp(0.75, 1, k)));
        eye.y = lerp(body.y + 0.02, eye.y, k);
        look.lerpVectors(body.clone().add(new THREE.Vector3(0, 0.012, 0)), look, k);
      }
      const cut = shots.is(0);
      shots.to(eye, look, mode === 'intro' ? 30 : 9, lerp(24, 16, clamp(speed * 1.4, 0, 1)), dt, cut, -bank * 0.2);
      shots.focus(body, 16);
    }
    candle.fire(0.2 + 0.8 * p.flame, new THREE.Vector3(fwd.x, 0, fwd.z).multiplyScalar(p.vs * 2.2));
    hill.frame(dt, p, p.tumble > 0 ? 0.9 : Math.min(1, Math.abs(p.yaw) * speed * 3 + (inp.brake ? 0.6 : 0) + (speed > 0.3 ? 0.12 : 0)));
    shots.sun(body);
    crumbs.update(dt);
    flameEl.style.transform = `scale(${(0.3 + 0.7 * p.flame).toFixed(2)})`;
    flameEl.parentElement!.classList.toggle('low', p.flame < 0.4);
    dot.style.top = `${(p.s / slope.len) * 100}%`;
    waveEl.style.height = `${clamp(p.wave / slope.len, 0, 1) * 100}%`;
    const near = clamp(1 - (p.s - p.wave) / 0.42, 0, 1);
    frost.style.opacity = `${mode === 'lost' ? 1 : (near * 0.75).toFixed(2)}`;
    // Lo que viene: saltar o agacharse, con tiempo de reaccionar.
    const reach = 0.12 + p.vs * 0.55;
    const ahead = (s: number): boolean => s > p.s && s - p.s < reach;
    const what = mode !== 'run' || p.off || p.tumble > 0 || p.air ? '' : slope.gaps.some((q) => ahead(q.s0)) ? '¡SALTÁ!<small>ESPACIO</small>' : slope.bars.some(ahead) && !inp.tuck ? '¡AGACHATE!<small>↓</small>' : near > 0.35 ? '¡LA OLA!' : '';
    if (cue.dataset.w !== what) {
      cue.dataset.w = what;
      cue.innerHTML = what;
      cue.classList.toggle('on', !!what);
    }
    once('ola', mode === 'run' && near > 0.3, () => audio('poder-avalancha', 0.4));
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
    a.update(AMB.feet + 3, 0);
    g.stage.renderer.compile(scene, g.stage.camera);
    a.update(0, 0);
  });
  const hidden: THREE.Object3D[] = [];
  const light = { sun: g.stage.sun.intensity, color: g.stage.sun.color.clone(), env: scene.environmentIntensity, bg: scene.backgroundIntensity, vig: g.stage.vignette.darkness };
  const startAmbush = (): void => {
    go('ambush');
    ui.classList.remove('sloping');
    runEl.style.display = 'none';
    cue.classList.remove('on');
    frost.style.opacity = '0';
    ctx.say('', 0);
    ctx.cine(true);
    // La mesa donde se armaba queda libre: ahí cae la tabla.
    for (const o of scene.getObjectByName('backdrop')?.children ?? []) {
      if (o.name === 'mesa' || o.name === 'far-props' || !o.visible) continue;
      o.visible = false;
      hidden.push(o);
    }
    crowd.cast(new THREE.Vector3(0.2, 0.1, -0.2));
  };
  /** Noche: `k` 0 = la fiesta, 1 = sólo la vela. El sol se vuelve la luz de la vela (una luz nueva recompilaría todo). */
  const night = (k: number, flame: number): void => {
    const s = g.stage;
    s.sun.intensity = lerp(light.sun, 2.7 * flame, k);
    s.sun.color.copy(light.color).lerp(new THREE.Color('#ffd3a0'), k);
    scene.environmentIntensity = lerp(light.env, light.env * (0.03 + 0.09 * flame), k);
    scene.backgroundIntensity = lerp(light.bg, light.bg * 0.03, k);
    s.vignette.darkness = lerp(light.vig, 0.75, k);
  };
  const drawAmbush = (dt: number): void => {
    if (!amb) {
      // Todavía se está cargando (se llegó muy rápido): espera un poco; si no llega, se sigue sin la escena.
      wait += dt;
      if (wait < 6) return;
      mode = 'done';
      return ctx.arrived();
    }
    mT += dt;
    const t = mT;
    const at = amb.at;
    // Viene deslizándose por la mesa desde la torta hasta el borde de donde cae la tabla.
    const stop = new THREE.Vector3(at.x + 0.3, 0, at.z);
    const from = new THREE.Vector3(stop.x + 1.15, 0, at.z - 0.2);
    const k = clamp(t / AMB.mom, 0, 1);
    const slide = 1 - (1 - k) ** 1.8;
    const c = from.clone().lerp(stop, slide);
    const dir = stop.clone().sub(from).normalize();
    const after = t - AMB.slam;
    const hop = clamp(after / 0.42, 0, 1);
    c.x += 0.035 * hop;
    const jump = Math.sin(hop * Math.PI);
    c.y = 0.0005 + 0.035 * (after > 0 ? jump : 0);
    const dark = t < AMB.dark ? 0 : t < AMB.dark + 0.32 ? (Math.floor((t - AMB.dark) * 22) % 2 ? 0.25 : 0.9) : 1;
    const puff = sm(t, AMB.out - 0.05, AMB.out + 0.12);
    const flame = (after > 0 && after < 0.8 ? 0.35 : 1) * (t > STOMP[0] ? 0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 17) : 1) * (1 - puff);
    night(dark, 1 - puff);
    nite.style.opacity = `${puff}`;
    const lookUp = sm(t, AMB.mom + 0.2, AMB.mom + 0.7) * (1 - sm(t, AMB.slam - 0.05, AMB.slam + 0.05));
    const scared = t > AMB.feet;
    ride(dt, c, dir, UP, { bank: 0.18 * Math.sin(t * 5) * (1 - k) + (scared ? Math.sin(t * 47) * 0.02 : 0), pitch: -0.32 * lookUp - 0.4 * jump - 0.1 * sm(t, AMB.feet, AMB.who), lift: t < AMB.mom ? 1 : scared ? 0.35 : 0.6, air: after > 0 && hop < 1, t });
    candle.fire(Math.max(0.001, flame), new THREE.Vector3(dir.x, 0, 0).multiplyScalar(0.9 * (1 - k)));
    ctx.face()?.set(t > AMB.mom + 0.3 ? 1 : 0);
    amb.update(t, dt);
    const V = (o: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => o.clone().add(new THREE.Vector3(x, y, z));

    once('ya', t > 0.25, () => ctx.subtitle('¡YA LLEGO! ¡Les traigo el fuego!', 1.35));
    once('desliza', true, () => audio('esqui', 0.6));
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
      ctx.subtitle('—¿QUÉ PASÓ? ¿QUÉ PASÓ?', 1.3);
    });
    once('golpe', after > 0, () => {
      audio('tabla', 1);
      audio('golpe-pesado', 0.8);
      ctx.drama('¡PLAF!', 0.8);
      shots.shake(0.06);
      shots.hit(1.2);
      crumbs.emit(V(at, 0.22, 0.02, 0), UP, 14);
    });
    once('voy', t > AMB.leave + 0.05, () => {
      audio('madre-voz', 0.8);
      ctx.subtitle('—¡Ya voy, mi amor!', 1.1);
    });
    for (let i = 0; i < 4; i++) once(`tac${i}`, t > AMB.rattle + 0.15 + i * 0.4, () => audio(i % 2 ? 'caja' : 'crunch', 0.6));
    once('luz', t > AMB.dark, () => audio('apagon', 1));
    once('latido1', t > AMB.dark + 0.45, () => audio('latido', 1));
    once('tapa', t > AMB.pop, () => {
      audio('caja', 1);
      shots.shake(0.02);
    });
    STOMP.forEach((x, i) => once(`pie${i}`, t > x, () => {
      audio('pisada', 1);
      audio('golpe-pesado', 0.35 + 0.2 * i);
      shots.shake(0.016 + 0.006 * i);
    }));
    once('latido2', t > AMB.who, () => audio('latido', 1));
    once('quien', t > AMB.who + 0.25, () => ctx.subtitle('—¿Q-quién anda ahí…?', 1.2));
    once('sopla', t > AMB.out - 0.05, () => audio('apaga', 1));
    once('guerra', t > AMB.war + 0.15, () => {
      audio('pelea', 1);
      ctx.drama('¡GUERRA!', 1.3);
    });

    const shot = t < AMB.crowd ? 0 : t < AMB.mom ? 1 : t < AMB.over + 0.1 ? 2 : t < AMB.leave + 0.25 ? 3 : t < AMB.dark + 0.45 ? 4 : t < AMB.feet ? 5 : t < AMB.who ? 6 : 7;
    const cut = shots.is(shot);
    const chest = V(body, 0, 0.012, 0);
    let focus = body;
    if (shot === 0) shots.to(V(body, -0.17, 0.0, 0.2), V(body, -0.02, 0.006, 0), 14, 24, dt, cut, 0.05);
    else if (shot === 1) {
      // Desde atrás del bowl: los suyos a los saltos y él que llega.
      const e = crowd.at.clone().addScaledVector(crowd.at.clone().sub(stop).setY(0).normalize(), 0.23);
      shots.to(V(e, 0, 0.115, 0), chest.clone().lerp(crowd.at, 0.25), 6, 27, dt, cut);
      focus = crowd.at.clone().lerp(body, 0.4);
    } else if (shot === 2) shots.to(V(body, 0.13, 0.0, -0.17 - 0.02 * (t - AMB.mom)), new THREE.Vector3(-0.02, 0.1, 0.62), 4, 23, dt, cut, 0.02 * Math.sin(t * 9));
    else if (shot === 3) {
      shots.to(V(at, 0.52, 0.05, -0.3), V(at, 0.13, 0.05 - 0.02 * sm(after, -0.2, 0.1), 0.02), 5, 22, dt, cut);
    } else if (shot === 4) {
      // El tupper se mueve solo. Se corta la luz.
      const q = clamp((t - AMB.leave) / 1.9, 0, 1);
      shots.to(V(amb.box, 0.27 - 0.05 * q, 0.045, -0.13), V(amb.box, 0, 0.032, 0), 4, 27 + 5 * q, dt, cut);
      focus = amb.box;
    } else if (shot === 5) {
      shots.to(V(amb.box, 0.24, 0.02, 0.15), V(amb.box, 0, 0.055, 0), 4, 26, dt, cut);
      focus = amb.box;
    } else if (shot === 6) {
      // Al ras de la tabla: SÓLO PIES.
      const e = V(amb.box, 0.3, 0.006, -0.055 + 0.02 * (t - AMB.feet));
      shots.to(e, V(amb.box, 0.12, 0.0075, 0.004), 5, 74, dt, cut);
      focus = V(amb.box, 0.13, 0, 0);
    } else {
      shots.to(V(body, -0.095 + 0.012 * (t - AMB.who), 0.012, -0.135), V(chest, -0.008, 0.004, 0), 5, 36, dt, cut);
    }
    if (shot === 1) crowd.jump(t, 0.014);
    else crowd.home();
    shots.focus(focus, shot === 6 ? 6 : 14);
    // De día, el sol de siempre; de noche la luz sale de la vela, rasante: sombras largas.
    if (dark < 1) shots.sun(shot === 1 ? crowd.at : body.clone().lerp(at, 0.4));
    else {
      const s = g.stage.sun;
      const face = shot === 7;
      s.target.position.copy(face ? body : amb.box);
      s.position.copy(body).add(face ? new THREE.Vector3(-0.6, 0.26, -0.5) : new THREE.Vector3(0.75, 0.42, -0.12));
      s.target.updateMatrixWorld();
    }
    crumbs.update(dt);
    if (t > AMB.end) {
      mode = 'done';
      ctx.arrived();
    }
  };

  ctx.say('¡QUE NO SE APAGUE!', 2);
  audio('esqui', 0.7);

  return {
    update(dt) {
      const inp = input();
      if (mode === 'ambush') {
        if (inp.jump && mT > 0.8) {
          mode = 'done';
          return ctx.arrived();
        }
        drawAmbush(dt);
        return shots.tick(dt);
      }
      if (mode === 'intro' && mT > 2) mode = 'run';
      if (mode === 'run') {
        acc += dt;
        for (let n = 0; acc >= SLOPE.dt && mode === 'run'; n++) {
          acc = n > 5 ? 0 : acc - SLOPE.dt;
          stepSlope(run, slope, n ? { ...inp, jump: false } : inp, gear, Math.min(1, tries * 0.34));
          events();
        }
        if ((mode as string) === 'ambush') return;
      }
      if (mode === 'lost' && mT > 2.1) {
        tries++;
        restart();
        ctx.say('¡OTRA VEZ!', 1.2);
      }
      drawRun(dt, inp);
      shots.tick(dt);
    },
    kid: () => ({ mood: 'cry', away: Infinity }),
    dispose() {
      gone = true;
      amb?.dispose();
      hidden.forEach((o) => (o.visible = true));
      night(0, 1);
      for (const k of skis) {
        k.o.position.copy(k.pos);
        k.o.quaternion.copy(k.quat);
      }
      ctx.face()?.set(0);
      crumbs.clear();
      candle.dispose();
      hill.dispose();
      crowd.home();
      ctx.cine(false);
      g.stage.aberration.offset.set(0, 0);
      ui.classList.remove('sloping');
      els.forEach((e) => e.remove());
      keysEl.innerHTML = keysOld;
      st.remove();
    },
    debug: () => ({ mode, t: mT, tries, run: { s: run.s, w: run.w, vs: run.vs, vw: run.vw, yaw: run.yaw, flame: run.flame, wave: run.wave, off: !!run.off, air: run.air, phase: run.phase, gate: run.gate, frame: run.frame }, len: slope.len, slope, gear, amb: !!amb }),
    cheat(what) {
      if (what === 'go') mode = 'run';
      if (what === 'end') Object.assign(run, { s: slope.len - 0.08, w: 0, vs: 0.3 }), (mode = 'run');
      if (what === 'burn') run.flame = 0.01;
      const f = /^at:([\d.]+)$/.exec(what);
      if (f && mode === 'ambush') mT = +f[1];
      else if (f) Object.assign(run, { s: +f[1] * slope.len, w: slope.safe(+f[1] * slope.len), vs: 0.3, vw: 0, yaw: 0, wave: +f[1] * slope.len - 0.6, air: false, off: null, y: slope.ground(+f[1] * slope.len, slope.safe(+f[1] * slope.len)) }), (mode = 'run');
    },
  };
}
