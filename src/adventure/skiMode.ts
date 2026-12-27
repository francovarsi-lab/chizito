/**
 * LA BAJADA (motor puro: `slope.ts`; la montaña: `slopeView.ts`), EL CRUCE DE LA MESA y LA EMBOSCADA (`ambush.ts`), dibujados.
 * Arriba de la torta encuentra dos láminas de almendra, se las pone de esquíes y baja con la vela en alto; en la mesa se los saca y CORRE
 * al bowl (eso lo mueve la aventura de siempre, `mount.ts`; acá quedan la vela y el reloj). SE PUEDE PERDER, de una sola manera: la mamá
 * llega antes. Se vuelve a empezar desde donde se perdió, con un poco más de tiempo. ESPACIO saltea las escenas.
 */
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Crumbs } from '../fx/Crumbs';
import { ROOM } from '../render/Room';
import { keyHints } from '../ui/keyHints';
import { BOARD } from '../creature/fight/stage';
import { AMB, createAmbush, STEPS, type Ambush } from './ambush';
import { createCandle } from './candle';
import { mountain, type ClimbCtx, type ClimbMode } from './climbMode';
import { gaitOf } from './engine';
import type { V3 } from '../creature/types';
import { limbRig } from './rig';
import { createShots, crowdOf } from './shots';
import { createSlopeRun, SLOPE, stepSlope, type SlopeInput, type SlopeState } from './slope';

const CSS = `
#adv.sloping .eye,#adv.sloping .clock,#adv.sloping .goal,#adv.crossing .eye,#adv.crossing .clock,#adv.crossing .goal,#adv.crossing .act{display:none}
#adv .mom{position:absolute;left:50%;top:20px;transform:translateX(-50%);display:none;align-items:center;gap:16px}
#adv.sloping .mom,#adv.crossing .mom{display:flex}#adv.cine .mom{opacity:0}
#adv .mom b{font:400 46px/1 var(--display);min-width:62px;text-align:right;-webkit-text-stroke:.17em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024}
#adv .mom.low b{color:#ff5a4a;animation:advCue .3s infinite alternate}
#adv .mom .track{position:relative;width:min(380px,34vw);height:12px;border-radius:8px;background:#fffc;box-shadow:0 0 0 3px #0d1024}
#adv .mom .track>*{position:absolute;top:50%;transform:translate(-50%,-50%);line-height:1}
#adv .mom .track i{left:0;font:normal 30px/1 var(--text);filter:drop-shadow(0 2px 0 #0d1024)}
#adv .mom .track u{left:0;width:15px;height:30px;border-radius:9px;background:#f6cb43;box-shadow:0 0 0 3px #0d1024}
#adv .mom .track s{left:100%;font:normal 30px/1 var(--text);text-decoration:none;filter:drop-shadow(0 2px 0 #0d1024)}
@keyframes advCue{to{transform:scale(1.12)}}
#adv .nite{position:absolute;inset:0;background:#05060d;opacity:0;pointer-events:none}
`;

const sm = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const UP = new THREE.Vector3(0, 1, 0);
/** La escena de la cima (s): mira para abajo · ve las almendras · se las pone · la mamá · sale. */
const TOP = { see: 1.6, wear: 2.6, on: 3.3, mom: 3.7, go: 6.1 };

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
  hud.innerHTML = `<div class="nite"></div><div class="mom"><div class="track"><s>🥣</s><u></u><i>👩</i></div><b></b></div>`;
  const els = Array.from(hud.children) as HTMLElement[];
  // El velo negro va DEBAJO de los textos de película.
  ui.prepend(...els);
  const [nite, momEl] = els;
  const momAt = momEl.querySelector('i') as HTMLElement;
  const meAt = momEl.querySelector('u') as HTMLElement;
  const secsEl = momEl.querySelector('b') as HTMLElement;
  const keysEl = ui.querySelector('.keys') as HTMLElement;
  const keysOld = keysEl.innerHTML;
  const hint = (t: string): void => {
    keysEl.innerHTML = keyHints(t);
    keysEl.classList.remove('soft');
  };
  hint('← → esquivar · ↓ más rápido · ↑ frenar · ESPACIO saltar · ESC salir');
  ui.classList.add('sloping');
  ctx.cine(true);

  const cake = scene.getObjectByName('torta')!;
  const crowd = crowdOf(scene);
  const candle = createCandle(scene, cake, ctx.model, ctx.rootPoint);
  const { slope, hill, covers } = mountain(scene, cake, crowd.at, 7);
  hill.melt(1);
  const crumbs = new Crumbs(scene, '#f2c95a');
  const fwd = new THREE.Vector3(slope.dir[0], 0, slope.dir[1]);
  const right = new THREE.Vector3(slope.right[0], 0, slope.right[1]);

  const { limbs, poseLimbs, tipOf } = limbRig(ctx);
  const legs = limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.role === 'leg').map(({ k }) => k);
  let squat = 0;
  const body = new THREE.Vector3();
  /** Parado (o esquiando, o corriendo con `gait`) sobre el punto `at` (plano de normal `n`), hacia `dir`. `skis`: 0 sin esquíes, 1 puestos. */
  const ride = (dt: number, at: THREE.Vector3, dir: THREE.Vector3, n: THREE.Vector3, o: { bank?: number; pitch?: number; roll?: number; lift?: number; tuck?: boolean; air?: boolean; t: number; wild?: number; gait?: number; skis?: number }): void => {
    squat = Math.max(0, squat - dt * 3.2);
    const crouch = Math.min(1, squat + (o.tuck ? 0.8 : 0.15) + (o.air ? 0.35 : 0));
    const q = ctx.standing(Math.atan2(dir.x, -dir.z), o.bank ?? 0, (o.pitch ?? 0) + (o.tuck ? 0.35 : 0.1) + (o.roll ?? 0));
    const c = at.clone().addScaledVector(o.roll ? n : UP, o.roll ? ctx.foot * 0.75 : ctx.foot);
    const hug = candle.arms(o.tuck ? 0.15 : (o.lift ?? 1));
    const pose = (k: number, sd: number, role: string): V3 | null => {
      if (role === 'head') return null;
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
      const lift = Math.min(...feet.map((f) => f.y - 0.0015 - plane(f)));
      c.y -= lift;
      feet.forEach((f) => (f.y -= lift));
      place();
      // El recorte de lo que queda adentro del cuerpo se calcula con el cuerpo ya en su lugar (si no, se comía las piernas).
      poseLimbs(0, pose);
    }
    const nn = o.roll ? n.clone().applyAxisAngle(new THREE.Vector3().crossVectors(UP, dir).normalize(), o.roll) : n;
    if (o.skis !== undefined) hill.skis(feet, dir, nn, o.skis);
    candle.hold(c, q, hug.grip);
    body.copy(c);
  };

  // ── Estado ──
  let mode: 'top' | 'run' | 'cross' | 'lost' | 'ambush' | 'done' = 'top';
  let run: SlopeState = createSlopeRun();
  let tries = 0;
  let acc = 0;
  let mT = 0;
  let bank = 0;
  /** EL RELOJ: cuánto le falta a la mamá. Cruzar corriendo lleva `need` s; el total da para bajar y cruzar con algunos golpes. */
  const end = slope.at(slope.len + 0.12, 0);
  // Donde lo va a cortar la madre: del lado de acá de la tabla.
  const goal = { x: 0.32, z: CONFIG.chizitoCenter.z + BOARD.dz, r: 0.3 };
  const far = Math.hypot(goal.x - end[0], goal.z - end[2]) - goal.r;
  const need = far / Math.max(0.2, gaitOf(ctx.model).run);
  const TOTAL = 19 + need * 1.35;
  let clock = TOTAL;
  let steps = 0;
  /** Dónde perdió: de ahí sigue. */
  let back: 'run' | 'cross' = 'run';
  const froze = new THREE.Vector3();

  const go = (m: typeof mode): void => {
    mode = m;
    mT = 0;
    shots.reset();
    ctx.cine(m === 'top');
  };
  const showClock = (me: number): void => {
    const low = clock < 9;
    momEl.classList.toggle('low', low);
    secsEl.textContent = String(Math.max(0, Math.ceil(clock)));
    momAt.style.left = `${clamp(1 - clock / TOTAL, 0, 1) * 94}%`;
    meAt.style.left = `${clamp(me, 0, 1) * 94}%`;
  };
  /** Se la oye venir: los pasos, cada vez más cerca y más seguidos. */
  const tick = (dt: number): void => {
    clock -= dt;
    const near = clamp(1 - clock / TOTAL, 0, 1);
    steps -= dt;
    if (steps <= 0) {
      steps = lerp(1.1, 0.36, near);
      audio('pisada', 0.12 + 0.75 * near ** 2);
      if (near > 0.7) shots.shake(0.0025 * near);
    }
    once('mama1', clock < TOTAL * 0.55, () => (audio('madre-voz', 0.6), ctx.subtitle('—¡Ya voy, mi amor!', 1.5)));
    once('mama2', clock < 9, () => (audio('madre-voz', 0.9), ctx.subtitle('—¿Qué pasó? ¡Ahí llego!', 1.5)));
    if (clock <= 0) lose();
  };
  const lose = (): void => {
    back = mode === 'cross' ? 'cross' : 'run';
    froze.set(body.x, 0, body.z);
    ui.classList.remove('crossing');
    ui.classList.add('sloping');
    go('lost');
    audio('madre-grito', 1);
    audio('golpe-pesado', 0.8);
    shots.shake(0.03);
    ctx.drama('¡LLEGÓ LA MAMÁ!', 1.9);
  };
  /** A pie por la mesa: la aventura lo mueve; de acá salen la vela, los brazos que la llevan y el reloj. */
  const cross = (): void => {
    go('cross');
    ui.classList.remove('sloping');
    ui.classList.add('crossing');
    clock = Math.max(clock, need * 1.25 + tries * 3);
    hint('← ↑ ↓ → correr · ESPACIO saltar · ESC salir');
    ctx.say('¡AL BOWL!', 1.5);
    audio('logro', 0.6);
    // Los esquíes quedan tirados donde se los sacó.
    hill.skis([-1, 1].map((d) => new THREE.Vector3(end[0], 0.0012, end[2]).addScaledVector(right, d * 0.02).addScaledVector(fwd, -0.03 + d * 0.012)), fwd.clone().applyAxisAngle(UP, 0.35), UP);
    const at = (s: number) => {
      const { y } = slope.axis(s);
      const p = slope.at(s, 0);
      return { x: p[0], z: p[2], r: slope.half(s) * 1.1 + 0.2 * y, top: y };
    };
    ctx.onTable({ x: end[0], z: end[2], goal, covers, hill: [{ x: cake.position.x, z: cake.position.z, r: 0.25, top: slope.top }, ...[0.35, 0.5, 0.65, 0.78].map((f) => at(f * slope.len))] });
  };

  const input = (): SlopeInput => {
    const h = (...c: string[]): boolean => c.some((k) => ctx.keys.has(k));
    return { lr: (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0), tuck: h('ArrowDown', 'KeyS'), brake: h('ArrowUp', 'KeyW'), jump: ctx.edges.has('Space') };
  };

  const events = (): void => {
    for (const e of run.events) {
      if (e.type === 'hit') {
        const r = slope.rocks[e.i];
        audio('golpe', 0.8);
        audio('arandano', 1);
        shots.shake(0.012);
        shots.hit(0.7);
        hill.splash(hill.point(r.s, r.w), 26, 0.4);
        crumbs.emit(body, UP, 4);
        ctx.say('¡PUM!', 0.6);
      }
      if (e.type === 'jump') audio('salto', 0.7);
      if (e.type === 'land') {
        audio('drop', 0.5);
        squat = 1;
        hill.splash(hill.point(run.s, run.w), 12, 0.25);
      }
      if (e.type === 'edge') {
        audio('escalada-resbala', 0.25);
        hill.splash(hill.point(run.s, run.w), 8, 0.2);
      }
      if (e.type === 'end') cross();
    }
  };

  const look = new THREE.Vector3();
  const drawRun = (dt: number, inp: SlopeInput): void => {
    const p = run;
    mT += dt;
    const top = mode === 'top';
    const t = p.frame / 60 + mT;
    const { a } = slope.axis(p.s);
    const speed = Math.hypot(p.vs, p.vw);
    const n = hill.normal(p.s, p.w);
    const at = hill.point(p.s, p.w).addScaledVector(n, p.up);
    const yaw = Math.atan2(p.vw, Math.max(0.1, p.vs)) * 0.8;
    // En la cima mira para abajo, se da vuelta a buscar las almendras y vuelve.
    const turn = top ? 2.3 * sm(mT, TOP.see - 0.25, TOP.see + 0.15) * (1 - sm(mT, TOP.wear, TOP.wear + 0.35)) : 0;
    const dir = fwd.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(right, Math.sin(yaw)).applyAxisAngle(UP, -turn);
    bank += ((p.up > 0 ? 0 : (p.vw / SLOPE.side) * 0.34) - bank) * Math.min(1, dt * 9);
    const roll = p.tumble > 0 ? (1 - p.tumble / SLOPE.tumble) * Math.PI * 2 : 0;
    const wear = top ? sm(mT, TOP.wear, TOP.on) : 1;
    const peek = top ? 0.5 * sm(mT, 0.4, 0.8) * (1 - sm(mT, TOP.see - 0.3, TOP.see)) : 0;
    ride(dt, at, dir, p.up > 0.004 ? n.clone().lerp(UP, 0.3).normalize() : n, { bank, pitch: a * 0.9 + peek - (p.up > 0 ? 0.15 : 0), roll, tuck: !!inp.tuck && p.up <= 0 && !top, air: p.up > 0, t, wild: p.tumble > 0 ? 0.8 : 0, skis: wear });

    const down = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(UP, -Math.sin(a));
    // Cámara: atrás y separada de la pared (no por encima): se ve la bajada entera y lo que viene, siempre derecho.
    // Con la pared como piso: al pasar el borde el cuadro se vuelca hacia el vacío.
    const nn = hill.normal(p.s, p.w * 0.6);
    const tan = new THREE.Vector3().crossVectors(right, nn).normalize();
    if (tan.dot(down) < 0) tan.negate();
    const eye = hill.point(p.s, p.w * 0.6).addScaledVector(tan, -0.185).addScaledVector(nn, 0.13);
    look.copy(hill.point(p.s, p.w * 0.6)).addScaledVector(tan, 0.1);
    const wall = nn.lerp(UP, 0.12).normalize();
    const V = (o: THREE.Vector3, f: number, r: number, y: number): THREE.Vector3 => o.clone().addScaledVector(fwd, f).addScaledVector(right, r).addScaledVector(UP, y);
    if (!top) {
      shots.to(eye, look, 8, lerp(21, 17, clamp(speed * 3, 0, 1)), dt, false, -bank * 0.12, wall);
      shots.focus(body, 16);
    } else {
      const shot = mT < TOP.see ? 0 : mT < TOP.on + 0.15 ? 1 : mT < TOP.go - 1.1 ? 2 : 3;
      const cut = shots.is(shot);
      // Por encima del hombro, el vacío · las almendras clavadas en el yogur · él, de frente, con el fuego · y a bajar.
      if (shot === 0) shots.to(V(body, -0.1 + 0.02 * mT, 0.03, 0.085), V(body, 0.14, 0, -0.06), 5, 20, dt, cut);
      else if (shot === 1) shots.to(V(hill.rack, 0.1, 0.12, 0.05), V(hill.rack, 0.03 * wear, 0, -0.006), 5, 34 - 6 * wear, dt, cut);
      else if (shot === 2) shots.to(V(body, 0.13, -0.11, 0), V(body, 0, 0, 0.012), 4, 30, dt, cut, 0.012 * Math.sin(mT * 9));
      else shots.to(eye, look, 6, 21, dt, cut, 0, wall);
      shots.focus(shot === 1 ? hill.rack : body, 16);
      once('abajo', mT > 0.35, () => ctx.subtitle('¿Y ahora… cómo bajo?', 1.2));
      once('ve', mT > TOP.see + 0.1, () => ctx.drama('¡ESQUÍES!', 0.9));
      once('clac', mT > TOP.on - 0.08, () => (audio('crack', 0.7), shots.shake(0.004)));
      once('mama', mT > TOP.mom, () => {
        audio('madre-voz', 0.55);
        ctx.subtitle('—¡¿Hijo?! ¡Ya voy!', 1.3);
      });
      once('rapido', mT > TOP.mom + 1.1, () => (ctx.cine(false), ctx.say('¡RÁPIDO!<small>al bowl, antes de que llegue la mamá</small>', 2.4)));
      once('sale', mT > TOP.go - 0.3, () => audio('esqui', 0.7));
      if (mT > TOP.go) go('run');
    }
    candle.fire(1, fwd.clone().multiplyScalar(p.vs * 3));
    hill.frame(dt, p, top ? 0 : p.tumble > 0 ? 0.8 : Math.min(1, Math.abs(p.vw) * 2.4 + (inp.tuck ? 0.35 : 0.08) + (inp.brake ? 0.5 : 0)));
    shots.sun(body);
    crumbs.update(dt);
    showClock((p.s / slope.len) * 0.35);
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
    g.stage.renderer.compile(scene, g.stage.camera);
    a.update(0, 0);
  });
  const hidden: THREE.Object3D[] = [];
  const light = { sun: g.stage.sun.intensity, color: g.stage.sun.color.clone(), env: scene.environmentIntensity, bg: scene.backgroundIntensity, vig: g.stage.vignette.darkness };
  const from = new THREE.Vector3();
  const startAmbush = (): void => {
    go('ambush');
    ui.classList.remove('sloping', 'crossing');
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
  };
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
    const V = (o: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => o.clone().add(new THREE.Vector3(x, y, z));
    // Llegando, mira para donde corre; después, a la tabla.
    const face = dir.clone().lerp(new THREE.Vector3(-1, 0, 0), sm(k, 0.85, 1)).normalize();
    ride(dt, c, face, UP, { bank: scared ? Math.sin(t * 47) * 0.02 : 0.05 * Math.sin(t * 5) * (1 - k), pitch: -0.32 * lookUp - 0.4 * jump - 0.12 * sm(t, AMB.bro, AMB.all) * (1 - brave) + 0.12 * brave - 0.2 * jolt * (t > AMB.no ? 1 : 0), lift: t < AMB.mom ? 1 : scared ? 0.35 : 0.6 + 0.3 * brave, air: after > 0 && hop < 1, t, gait: k < 1 ? t * 21 : undefined });
    candle.fire(Math.max(0.001, flame), face.clone().multiplyScalar(0.9 * (1 - k)));
    amb.update(t, dt);

    once('ya', t > 0.15, () => ctx.subtitle('¡YA LLEGO! ¡Les traigo el fuego!', 1.1));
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
      ctx.subtitle('—¿QUÉ PASÓ? ¿QUÉ PASÓ?', 1);
    });
    once('golpe', after > 0, () => {
      audio('tabla', 1);
      audio('golpe-pesado', 0.8);
      ctx.drama('¡PLAF!', 0.7);
      shots.shake(0.06);
      shots.hit(1.2);
      crumbs.emit(V(at, 0.22, 0.02, 0), UP, 14);
    });
    once('voy', t > AMB.leave + 0.25, () => {
      audio('madre-voz', 0.8);
      ctx.subtitle('—¡Ya voy, mi amor!', 1.1);
    });
    for (let i = 0; i < 4; i++) once(`tac${i}`, t > AMB.rattle + 0.15 + i * 0.42, () => audio(i % 2 ? 'caja' : 'crunch', 0.6));
    once('luz', t > AMB.dark, () => audio('apagon', 1));
    once('quien', t > AMB.dark + 0.3, () => ctx.subtitle('—¿Q-quién anda ahí…?', 1));
    once('latido1', t > AMB.dark + 0.45, () => audio('latido', 1));
    once('tapa', t > AMB.pop, () => {
      audio('caja', 1);
      shots.shake(0.02);
    });
    // LO SANO, de a uno, terminando la frase del otro.
    once('bro', t > AMB.bro, () => {
      audio('golpe-pesado', 0.9);
      audio('retumbe', 0.8);
      shots.shake(0.035);
    });
    for (const [i, d] of [0.75, 1.15].entries()) once(`bro${i}`, t > AMB.bro + d, () => (audio('pisada', 0.9), shots.shake(0.012)));
    once('sano1', t > AMB.bro + 0.3, () => {
      audio('grunido', 1);
      ctx.subtitle('—En este cumpleaños…', 1.4);
    });
    for (const [i, d] of [0, 0.34, 0.58].entries()) once(`egg${i}`, t > AMB.egg + d, () => (audio('boing', 0.95 - i * 0.25), shots.shake(0.014 / (i + 1))));
    once('sano2', t > AMB.egg + 0.35, () => {
      audio('grunido', 0.8);
      ctx.subtitle('—…sólo se come…', 1.4);
    });
    once('arena', t > AMB.qui, () => audio('poder-metralla', 0.6));
    once('sano3', t > AMB.qui + 0.95, () => {
      audio('poder-rearme', 0.8);
      audio('pelea', 1);
      ctx.drama('¡SANO!', 1.2);
      shots.shake(0.03);
      shots.hit(1);
    });
    once('latido2', t > AMB.all + 0.1, () => audio('latido', 1));
    once('rico', t > AMB.rico + 0.25, () => {
      audio('chizito-voz', 1);
      ctx.subtitle('—¿Sano? ¡Pero si yo soy RICO!', 1.5);
    });
    once('no', t > AMB.no + 0.1, () => {
      audio('grunido', 1);
      ctx.subtitle('—Al bowl no pasás.', 1.8);
    });
    STEPS.forEach((x, i) => once(`step${i}`, t > x, () => {
      audio('pisada', 1);
      audio('golpe-pesado', 0.4 + 0.2 * i);
      shots.shake(0.014 + 0.008 * i);
    }));
    once('sopla', t > AMB.out - 0.05, () => audio('apaga', 1));

    const shot = [AMB.crowd, AMB.mom, AMB.over + 0.1, AMB.leave + 0.25, AMB.dark + 0.45, AMB.bro - 0.32, AMB.egg - 0.32, AMB.qui - 0.15, AMB.all, AMB.rico, AMB.no].findIndex((x) => t < x);
    const cut = shots.is(shot);
    const chest = V(body, 0, 0.012, 0);
    const [bro, egg, qui] = amb.spots;
    let focus = body;
    const back = body.clone().addScaledVector(dir, -0.2);
    if (shot === 0) shots.to(V(body, dir.x * 0.17, 0.0, dir.z * 0.17 + 0.18), V(body, dir.x * 0.02, 0.006, 0), 14, 24, dt, cut, 0.05);
    else if (shot === 1) {
      // Desde atrás del bowl: los suyos a los saltos y él que llega.
      const e = crowd.at.clone().addScaledVector(crowd.at.clone().sub(stop).setY(0).normalize(), 0.23);
      shots.to(V(e, 0, 0.115, 0), chest.clone().lerp(crowd.at, 0.25), 6, 27, dt, cut);
      focus = crowd.at.clone().lerp(body, 0.4);
    } else if (shot === 2) shots.to(V(body, 0.13, 0.0, -0.17 - 0.02 * (t - AMB.mom)), new THREE.Vector3(-0.02, 0.1, 0.62), 4, 23, dt, cut, 0.02 * Math.sin(t * 9));
    else if (shot === 3) shots.to(V(at, 0.52, 0.05, -0.3), V(at, 0.13, 0.05 - 0.02 * sm(after, -0.2, 0.1), 0.02), 5, 22, dt, cut);
    else if (shot === 4) {
      // El tupper se mueve solo. Se corta la luz.
      const q = clamp((t - AMB.leave) / 1.9, 0, 1);
      shots.to(V(amb.box, 0.27 - 0.05 * q, 0.045, -0.13), V(amb.box, 0, 0.032, 0), 4, 27 + 5 * q, dt, cut);
      focus = amb.box;
    } else if (shot === 5) {
      shots.to(V(amb.box, 0.25, 0.012, 0.14), V(amb.box, 0, 0.05, 0), 4, 26, dt, cut);
      focus = amb.box;
    } else if (shot === 6) {
      // Desde arriba, contra la tabla iluminada: SÓLO PIES y la sombra larga que se viene.
      shots.to(V(bro, 0.135 - 0.008 * (t - AMB.bro), 0.062, 0.05), V(bro, 0.03, 0.002, 0), 5, 40, dt, cut);
      focus = bro;
    } else if (shot === 7) {
      shots.to(V(egg, 0.13, 0.058, -0.055 + 0.01 * (t - AMB.egg)), V(egg, 0.03, 0.004, 0), 5, 40, dt, cut);
      focus = egg;
    } else if (shot === 8) {
      const up = sm(t, AMB.qui + 0.8, AMB.qui + 1.3);
      shots.to(V(qui, 0.19 + 0.05 * up, 0.014 - 0.006 * up, -0.075), V(qui, 0, 0.018 + 0.014 * up, 0), 5, 40 - 10 * up, dt, cut);
      focus = qui;
    } else if (shot === 9) {
      // LOS TRES contra la luz, y él chiquito con la vela.
      const q = (t - AMB.all) / (AMB.rico - AMB.all);
      shots.to(V(back, 0.0 - 0.02 * q, 0.03, 0.06).setY(0.045), V(bro, 0, 0.034, 0.012), 3, 27, dt, cut);
      focus = bro.clone().lerp(body, 0.4);
    } else if (shot === 10) {
      // Él, desde donde lo miran ellos: chiquito, con la luz en la cara.
      shots.to(V(body, -0.125, 0.07, 0.1 - 0.015 * (t - AMB.rico)), V(chest, 0, 0, -0.004), 5, 32, dt, cut);
    } else {
      // Se le vienen encima: cada paso, un golpe de cámara.
      shots.to(V(body, 0.075, -0.006, 0.055).setY(0.028), V(bro, 0.02 * push, 0.036, 0.004), 5, 27 + 2.5 * push, dt, cut);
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
      if (mode === 'cross') return;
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
      if (mode === 'top') {
        if (inp.jump && mT > 0.3) go('run');
        ctx.edges.clear();
      }
      if (mode === 'run') {
        tick(dt);
        acc += dt;
        for (let n = 0; acc >= SLOPE.dt && mode === 'run'; n++) {
          acc = n > 5 ? 0 : acc - SLOPE.dt;
          stepSlope(run, slope, n ? { ...inp, jump: false } : inp);
          // Recién cuando el motor las leyó: si no, la que cae en un cuadro sin paso se pierde.
          ctx.edges.clear();
          events();
        }
        if ((mode as string) === 'cross') return;
      }
      if (mode === 'lost') {
        ctx.edges.clear();
        nite.style.opacity = `${0.55 * sm(mT, 0.1, 0.6) * (1 - sm(mT, 1.9, 2.2))}`;
        if (back === 'cross') {
          // Se queda helado donde estaba, mirando para arriba.
          mT += dt;
          ride(dt, froze, fwd, UP, { pitch: -0.3 * sm(mT, 0, 0.3), lift: 0.4, t: mT, bank: 0.02 * Math.sin(mT * 45) });
          candle.fire(1);
        }
        if (mT > 2.2) {
          tries++;
          clock = TOTAL + tries * 3;
          nite.style.opacity = '0';
          if (back === 'cross') {
            clock = 0;
            return cross();
          }
          run = createSlopeRun();
          go('run');
          ctx.say('¡OTRA VEZ!', 1.2);
        }
        if (back === 'cross') return shots.tick(dt);
      }
      drawRun(dt, inp);
      shots.tick(dt);
    },
    hug: () => candle.arms(1).dirs,
    carry(dt, c, q) {
      const hug = candle.arms(1);
      candle.hold(c, q, hug.grip);
      candle.fire(1, fwd.clone().multiplyScalar(0.4));
      body.copy(c);
      if (mode !== 'cross') return;
      tick(dt);
      showClock(0.35 + 0.65 * (1 - (Math.hypot(goal.x - c.x, goal.z - c.z) - goal.r) / far));
    },
    lost: () => mode === 'lost',
    quiet: () => mode === 'ambush' && mT > AMB.slam,
    retry: cross,
    arrive: () => startAmbush(),
    kid: () => ({ mood: 'cry', away: Infinity }),
    dispose() {
      gone = true;
      amb?.dispose();
      hidden.forEach((o) => (o.visible = true));
      night(0, 1);
      crumbs.clear();
      candle.dispose();
      hill.dispose();
      crowd.home();
      ctx.cine(false);
      g.stage.aberration.offset.set(0, 0);
      ui.classList.remove('sloping', 'crossing', 'ambush');
      els.forEach((e) => e.remove());
      keysEl.innerHTML = keysOld;
      st.remove();
    },
    debug: () => ({ mode, t: mT, tries, clock, total: TOTAL, run: { s: run.s, w: run.w, vs: run.vs, up: run.up, hits: run.hits, phase: run.phase, frame: run.frame }, len: slope.len, slope, amb: !!amb }),
    cheat(what) {
      if (what === 'go') go('run');
      if (what === 'end') Object.assign(run, { s: slope.len + 0.08, w: 0, vs: 0.15 }), go('run');
      if (what === 'late') clock = 0.05;
      if (what === 'ambush') startAmbush();
      const f = /^at:([\d.]+)$/.exec(what);
      if (f && mode === 'ambush') mT = +f[1];
      else if (f) Object.assign(run, { s: +f[1] * slope.len, w: slope.safe(+f[1] * slope.len), vs: SLOPE.speed, vw: 0, up: 0, vup: 0, tumble: 0 }), go('run');
    },
  };
}
