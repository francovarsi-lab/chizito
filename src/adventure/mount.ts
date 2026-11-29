/**
 * Modo AVENTURA "¡QUE NO TE COMAN!" (prototipo A1): botón AVENTURA en el constructor. Tu chizito armado (sus mallas reales) baja
 * a la mesa de la fiesta y la tiene que cruzar hasta la torta con la cámara siguiéndolo de atrás y arriba, mientras una mano de
 * nene baja a agarrarlo. Motor en `engine.ts` (puro); acá: cámara, mano 3D, sombras de aviso, HUD y teclado.
 */
import * as THREE from 'three';
import type { Game } from '../creature/fight/mount';
import { ROOM } from '../render/Room';
import { ADV, createAdventure, stepAdventure, type AdvInput, type AdvState, type Circle, type Mission } from './engine';
import { buildBlob, buildHand, type HandView } from './hand3d';

const css = `
#adv-btn{position:fixed;right:396px;bottom:26px;z-index:41;border:0;border-radius:14px;padding:11px 16px 10px;cursor:pointer;font:400 13px/1 "Bungee",Impact,sans-serif;letter-spacing:.04em;color:#fff;background:#e2231a;box-shadow:0 0 0 3px #0d1024,0 5px 0 3px #0d1024;transition:transform .12s}
#adv-btn:hover{transform:translateY(-2px)}#adv-btn[hidden]{display:none}
body.adv #cf-btn,body.adv #cf-vs,body.adv #rk-btn,body.adv #adv-btn,body.adv #help,body.adv #cf-nag{display:none!important}
#adv{position:fixed;inset:0;z-index:45;pointer-events:none;display:none;font:800 16px/1.2 "Baloo 2",Nunito,sans-serif;color:#fff}
#adv.on{display:block}
#adv .top{position:absolute;left:0;right:0;top:16px;display:flex;justify-content:space-between;align-items:flex-start;padding:0 22px}
#adv .lives{display:flex;gap:6px}#adv .lives i{width:16px;height:34px;border-radius:9px;background:#f6cb43;box-shadow:0 0 0 2px #0d1024,inset -3px -4px 0 #d9a22c;transition:opacity .3s,transform .3s}
#adv .lives i.off{opacity:.18;transform:scale(.8)}
#adv .goal{padding:8px 16px;border-radius:14px;background:#0d1024cc;text-align:center}#adv .goal b{display:block;font:400 18px/1 "Bungee",sans-serif;color:#ffd23f}
#adv .clock{font:400 22px/1 "Bungee",sans-serif;text-shadow:0 3px 0 #0d1024}
#adv .big{position:absolute;left:0;right:0;top:34%;text-align:center;font:400 46px/1 "Bungee",sans-serif;color:#ffd23f;text-shadow:0 4px 0 #0d1024,0 0 30px #0008;opacity:0;transition:opacity .2s}
#adv .big.on{opacity:1}#adv .big small{display:block;margin-top:10px;font:800 20px/1.2 "Baloo 2",sans-serif;color:#fff}
#adv .bar{width:240px;height:14px;margin:12px auto 0;border-radius:8px;background:#0d1024;box-shadow:0 0 0 2px #fff}#adv .bar i{display:block;height:100%;border-radius:8px;background:#7ae582;width:0}
#adv .keys{position:absolute;left:22px;bottom:18px;padding:8px 12px;border-radius:12px;background:#0d1024aa;font-size:13px}
#adv .end{position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;background:rgba(8,10,28,.45)}
#adv .end.on{display:flex}
#adv .card{padding:24px 30px;border-radius:22px;background:#13163a;box-shadow:0 0 0 3px #ffd23f;text-align:center}
#adv .card h2{margin:0 0 6px;font:400 40px/1 "Bungee",sans-serif;color:#ffd23f}#adv .card p{margin:0 0 16px;color:#cfd3f5}
#adv .card button{margin:0 6px;border:0;border-radius:12px;padding:11px 18px 10px;cursor:pointer;font:400 14px/1 "Bungee",sans-serif;background:#ffd23f;color:#0d1024}#adv .card button.alt{background:#fff}
`;

/** "Cruzá la mesa": de la punta de adelante a la izquierda hasta la torta. Los recipientes salen de la escena real. */
function crossTable(obstacles: Circle[], cake: Circle): Mission {
  const t = ROOM.table;
  return {
    id: 'cruza-la-mesa',
    title: 'CRUZÁ LA MESA',
    goalText: 'Llegá a la TORTA sin que te agarren',
    start: { x: -0.72, z: 0.16 },
    goal: { x: cake.x, z: cake.z, r: cake.r + 0.012 },
    bounds: { x0: -t.halfW + 0.03, x1: t.halfW - 0.03, z0: t.zBack + 0.03, z1: t.zFront - 0.03 },
    obstacles,
    seed: 7,
  };
}

const visible = (o: THREE.Object3D | null): boolean => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};

/** Lo que está parado sobre la mesa y es más alto que 1,2 cm (recipientes, vasos, la torta, la gaseosa): círculos que no se pasan. */
function sceneObstacles(scene: THREE.Scene, skip: THREE.Object3D): Circle[] {
  const out: Circle[] = [];
  const box = new THREE.Box3();
  const t = ROOM.table;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !visible(mesh)) return;
    for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (p === skip) return;
    box.setFromObject(mesh);
    if (box.min.y > 0.02 || box.max.y < 0.012 || box.max.y > 0.6) return;
    const hx = (box.max.x - box.min.x) / 2;
    const hz = (box.max.z - box.min.z) / 2;
    if (Math.max(hx, hz) > 0.2) return;
    const x = (box.min.x + box.max.x) / 2;
    const z = (box.min.z + box.max.z) / 2;
    if (Math.abs(x) > t.halfW || z < t.zBack || z > t.zFront) return;
    out.push({ x, z, r: Math.max(hx, hz) * 0.92 });
  });
  return out;
}

export function mountAdventure(game: () => Game): { btn: HTMLButtonElement; open(): void; close(): void; state(): AdvState | null; step(n: number, inp: AdvInput): void } {
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const btn = document.createElement('button');
  btn.id = 'adv-btn';
  btn.textContent = 'AVENTURA';
  btn.title = '¡Que no te coman! Cruzá la mesa con tu chizito';
  const ui = document.createElement('div');
  ui.id = 'adv';
  ui.innerHTML = `<div class="top"><div class="lives"><i></i><i></i><i></i></div><div class="goal"><b></b><span></span></div><div class="clock">0:00</div></div>
<div class="big"></div><div class="keys">← ↑ → ↓ o WASD caminar · ESPACIO saltar · Esc salir</div>
<div class="end"><div class="card"><h2></h2><p></p><button data-a="again">OTRA VEZ</button><button class="alt" data-a="exit">VOLVER A ARMAR</button></div></div>`;
  document.body.append(btn, ui);
  const $ = <T extends HTMLElement>(s: string): T => ui.querySelector(s) as T;
  const big = $('.big');

  let open = false;
  let s: AdvState | null = null;
  let mi: Mission | null = null;
  let hand: HandView | null = null;
  let warnBlob: THREE.Mesh | null = null;
  let myBlob: THREE.Mesh | null = null;
  let goalRing: THREE.Mesh | null = null;
  let saved: { pos: THREE.Vector3; quat: THREE.Quaternion; focal: number; enabled: boolean; pivotPos: THREE.Vector3; pivotQuat: THREE.Quaternion; shadow: boolean } | null = null;
  let foot = 0;
  /** Alto del chizito parado: la palma baja hasta su cabeza (no lo atraviesa) y los dedos lo envuelven. */
  let tall = 0.05;
  let acc = 0;
  let bigT = 0;
  let warned = 0;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const keys = new Set<string>();
  const edges = new Set<string>();

  const say = (html: string, secs = 1.4): void => {
    big.innerHTML = html;
    big.classList.add('on');
    bigT = secs;
  };
  const readInput = (): AdvInput => {
    const h = (...c: string[]): boolean => c.some((k) => keys.has(k));
    const e = (...c: string[]): boolean => c.some((k) => edges.has(k));
    const inp: AdvInput = {
      x: ((h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0)) as -1 | 0 | 1,
      z: ((h('ArrowDown', 'KeyS') ? 1 : 0) - (h('ArrowUp', 'KeyW') ? 1 : 0)) as -1 | 0 | 1,
      jump: e('Space'),
      mash: e('Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyS', 'KeyD', 'KeyW'),
    };
    edges.clear();
    return inp;
  };

  const upright = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  /** Chizito parado (eje largo X hacia arriba) con la cara (+Z) hacia donde camina. */
  const standing = (heading: number, roll = 0): THREE.Quaternion => {
    const f = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
    const y = new THREE.Vector3().crossVectors(f, UP);
    basis.makeBasis(UP, y, f);
    upright.setFromRotationMatrix(basis);
    if (roll) upright.premultiply(new THREE.Quaternion().setFromAxisAngle(f, roll));
    return upright;
  };

  const onEvents = (): void => {
    if (!s) return;
    const a = game().audio;
    for (const e of s.events) {
      if (e.type === 'warn' && warned++ < 2) say('¡CUIDADO!<small>¡una mano! salí de la sombra</small>', 1.2);
      if (e.type === 'slam') a.play('crack', 0.6);
      if (e.type === 'grab') {
        a.play('golpe-pesado', 1);
        say('¡TE AGARRÓ!<small>¡apretá ESPACIO rápido para escaparte!</small><div class="bar"><i></i></div>', 99);
      }
      if (e.type === 'escape') {
        a.play('out', 1);
        say('¡TE ESCAPASTE!', 1.2);
      }
      if (e.type === 'jump') a.play('pick', 0.4);
      if (e.type === 'eaten') {
        a.play('ko', 1);
        end('¡TE COMIERON!', s.lives <= 0 ? 'Te agarraron tres veces. Moverse en zigzag ayuda: la mano apunta adonde vas.' : 'No te escapaste a tiempo: apretá más rápido.');
      }
      if (e.type === 'won') {
        a.play('round', 1);
        const t = s.frame / 60;
        end('¡LLEGASTE A LA TORTA!', `En ${t.toFixed(1)} s, ${s.grabs ? `te agarraron ${s.grabs} ${s.grabs === 1 ? 'vez' : 'veces'}` : '¡sin que te agarren!'}`);
      }
    }
  };
  const end = (title: string, sub: string): void => {
    big.classList.remove('on');
    $('.end h2').textContent = title;
    $('.end p').textContent = sub;
    $('.end').classList.add('on');
  };
  ui.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a;
    if (a === 'again') start();
    if (a === 'exit') controller.close();
  });

  const start = (): void => {
    if (!mi) return;
    s = createAdventure(mi);
    acc = 0;
    warned = 0;
    camPos.set(s.x, 0.16, s.z + 0.3);
    camLook.set(s.x, 0.02, s.z - 0.1);
    $('.end').classList.remove('on');
    $('.goal b').textContent = mi.title;
    $('.goal span').textContent = mi.goalText;
    say(`${mi.title}<small>${mi.goalText}</small>`, 2.2);
  };

  const update = (dt: number): void => {
    if (!s || !mi || !hand) return;
    const g = game();
    acc += dt;
    let n = 0;
    while (acc >= ADV.dt && n < 6) {
      acc -= ADV.dt;
      n++;
      stepAdventure(s, mi, readInput());
      onEvents();
    }
    if (n === 6) acc = 0;
    // ── Tu chizito: parado, mirando adonde camina, bamboleándose al paso; agarrado, forcejea. ──
    const w = s.stride * 70;
    const wiggle = s.phase === 'grabbed' ? Math.sin(s.frame * 0.9) * 0.35 : 0;
    g.pivot.quaternion.copy(standing(s.heading + wiggle * 0.5, Math.sin(w) * 0.12 + wiggle));
    g.pivot.position.set(s.x, s.y + foot + Math.abs(Math.sin(w)) * 0.004, s.z);
    g.pivot.updateMatrixWorld(true);
    // ── La mano y su sombra de aviso. ──
    const H = s.hand;
    const sec = H.t / 60;
    const shown = H.phase !== 'wait';
    hand.root.visible = shown;
    hand.root.position.set(H.x, H.h + tall * 0.9 + (H.phase === 'warn' ? ADV.hand.top + 0.25 * (1 - Math.min(1, sec / ADV.hand.warn)) : 0), H.z - 0.012);
    hand.setCurl(H.phase === 'close' ? H.curl : H.phase === 'up' ? 1 : 0);
    const k = H.phase === 'warn' ? Math.min(1, sec / ADV.hand.warn) : H.phase === 'down' || H.phase === 'close' ? 1 : H.phase === 'up' ? 1 - Math.min(1, sec / ADV.hand.up) : 0;
    const wm = warnBlob!.material as THREE.MeshBasicMaterial;
    wm.opacity = shown ? 0.12 + 0.5 * k : 0;
    const r = H.phase === 'warn' ? 0.12 - 0.05 * k : 0.07 + (H.h / ADV.hand.top) * 0.05;
    warnBlob!.scale.setScalar(r);
    warnBlob!.position.set(H.x, 0.0015, H.z + 0.01);
    myBlob!.position.set(s.x, 0.0012, s.z);
    myBlob!.scale.setScalar(0.022 * (1 + s.y * 6));
    (myBlob!.material as THREE.MeshBasicMaterial).opacity = 0.45 / (1 + s.y * 30);
    goalRing!.position.set(mi.goal.x, 0.002, mi.goal.z);
    goalRing!.scale.setScalar(1 + 0.06 * Math.sin(performance.now() / 200));
    // ── Cámara de seguimiento: atrás y arriba, suave; se levanta un poco si te agarran. ──
    const lift = s.phase === 'grabbed' ? 0.12 : 0;
    const tp = new THREE.Vector3(s.x, 0.12 + lift + s.y * 0.5, s.z + 0.24);
    const tl = new THREE.Vector3(s.x, 0.015 + s.y * 0.8, s.z - 0.12);
    const a = 1 - Math.exp(-dt * 4);
    camPos.lerp(tp, a);
    camLook.lerp(tl, a);
    const cam = g.stage.camera;
    cam.position.copy(camPos);
    cam.lookAt(camLook);
    cam.updateMatrixWorld();
    g.stage.focusTarget.set(s.x, s.y + 0.02, s.z);
    // ── HUD ──
    ui.querySelectorAll('.lives i').forEach((el, i) => el.classList.toggle('off', i >= s!.lives));
    const t = Math.floor(s.frame / 60);
    $('.clock').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (s.phase === 'grabbed') {
      const bar = ui.querySelector<HTMLElement>('.bar i');
      if (bar) bar.style.width = `${Math.min(100, (s.mash / ADV.mashNeed) * 100)}%`;
    }
    if (bigT > 0 && s.phase !== 'grabbed' && (bigT -= dt) <= 0) big.classList.remove('on');
  };

  const onKey = (down: boolean) => (e: KeyboardEvent): void => {
    if (!open || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!down) return void keys.delete(e.code);
    if (e.code === 'Escape') return controller.close();
    if (!e.repeat) edges.add(e.code);
    keys.add(e.code);
  };
  window.addEventListener('keydown', onKey(true), true);
  window.addEventListener('keyup', onKey(false), true);
  window.addEventListener('wheel', (e) => { if (open) e.stopImmediatePropagation(); }, true);
  window.addEventListener('blur', () => keys.clear());
  // El botón se ve cuando se ve PELEAR (no en la intro ni en la pelea).
  window.setInterval(() => {
    btn.hidden = open || (document.getElementById('cf-btn')?.hidden ?? true);
  }, 200);

  const controller = {
    btn,
    open(): void {
      const g = game();
      if (open || g.rig.inIntro) return;
      for (let k = 0; k < 2; k++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      const cam = g.stage.camera;
      saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), focal: cam.getFocalLength(), enabled: g.interaction.enabled, pivotPos: g.pivot.position.clone(), pivotQuat: g.pivot.quaternion.clone(), shadow: g.contactShadow?.decal.visible ?? false };
      g.interaction.enabled = false;
      g.interaction.hideFront();
      if (g.contactShadow) g.contactShadow.decal.visible = false;
      // Dónde quedan los pies: lo más bajo del chizito parado.
      g.pivot.position.set(0, 0, 0);
      g.pivot.quaternion.copy(standing(0));
      g.pivot.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g.pivot);
      foot = -bb.min.y;
      tall = bb.max.y - bb.min.y;
      const scene = g.stage.scene;
      const cakeObj = scene.getObjectByName('torta');
      const cb = cakeObj ? new THREE.Box3().setFromObject(cakeObj) : null;
      const cake: Circle = cb ? { x: (cb.min.x + cb.max.x) / 2, z: (cb.min.z + cb.max.z) / 2, r: (cb.max.x - cb.min.x) / 2 } : { x: 0.34, z: -0.78, r: 0.1 };
      mi = crossTable(sceneObstacles(scene, g.pivot), cake);
      hand = buildHand();
      scene.add(hand.root);
      warnBlob = buildBlob();
      myBlob = buildBlob('#2a1a10');
      goalRing = new THREE.Mesh(new THREE.RingGeometry(cake.r + 0.012, cake.r + 0.022, 64), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85, depthWrite: false }));
      goalRing.rotation.x = -Math.PI / 2;
      scene.add(warnBlob, myBlob, goalRing);
      cam.setFocalLength(26);
      open = true;
      document.body.classList.add('adv');
      ui.classList.add('on');
      const stage = g.stage;
      const render = stage.render.bind(stage);
      stage.render = (dt: number) => {
        if (open) update(dt);
        render(dt);
      };
      start();
    },
    close(): void {
      if (!open) return;
      open = false;
      const g = game();
      delete (g.stage as { render?: unknown }).render;
      hand?.dispose();
      for (const m of [warnBlob, myBlob, goalRing]) {
        if (!m) continue;
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      hand = warnBlob = myBlob = goalRing = null;
      if (saved) {
        const cam = g.stage.camera;
        cam.position.copy(saved.pos);
        cam.quaternion.copy(saved.quat);
        cam.setFocalLength(saved.focal);
        cam.updateMatrixWorld();
        g.pivot.position.copy(saved.pivotPos);
        g.pivot.quaternion.copy(saved.pivotQuat);
        g.pivot.updateMatrixWorld(true);
        g.interaction.enabled = saved.enabled;
        if (g.contactShadow) g.contactShadow.decal.visible = saved.shadow;
      }
      saved = null;
      s = null;
      keys.clear();
      document.body.classList.remove('adv');
      ui.classList.remove('on');
      $('.end').classList.remove('on');
      big.classList.remove('on');
    },
    state: () => s,
    /** Para pruebas: avanza `n` pasos con una entrada fija (sin dibujar). */
    step(n: number, inp: AdvInput): void {
      for (let i = 0; i < n && s && mi; i++) {
        stepAdventure(s, mi, inp);
        onEvents();
      }
    },
  };
  btn.addEventListener('click', () => controller.open());
  return controller;
}
