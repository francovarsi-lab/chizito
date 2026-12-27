// Las VIÑETAS del principio: posa los modelos del juego y saca la foto; después `python3 scripts/comic-ink.py` les da tinta y trama.
// Con `npm run dev`: node scripts/comic-shots.mjs <dir> [1,2,…]   (deja 1.png … 6.png)
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out, only] = process.argv.slice(2);
const want = (only ?? '1,2,3,4,5,6').split(',').map(Number);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
const table = want.some((n) => n === 2 || n === 3);
await page.goto(`http://localhost:5173/?capture&seed=3&calidad=5${table ? '&intro' : '&sinintro'}`);
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 120000 });
await page.evaluate(() => { document.getElementById('boot')?.remove(); document.body.classList.add('ready'); });
// 2 y 3: la mesa de verdad, con la película andando.
if (table) {
  await page.evaluate(() => window.__chizito.startGame());
  await page.waitForFunction(() => (window.__adv.comic()?.skip(), window.__adv.film()), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  let now = 0;
  for (const [n, t] of [[2, 0.9], [3, 4.6]]) {
    if (!want.includes(n)) continue;
    await page.evaluate(([k]) => void window.__chizito.renderFrames(k, 1 / 30), [Math.round((t - now) * 30)]);
    now = t;
    await page.addStyleTag({ content: '#adv,#title,#help,#info-card,button{display:none!important}' });
    // La mesa entera desde atrás del bowl: la fiesta y la torta, enorme, allá al fondo.
    if (n === 2) await page.evaluate(() => {
      const { stage, THREE } = window.__chizito;
      const V = new THREE.Vector3();
      const b = stage.scene.getObjectByName('hinchada').getWorldPosition(new THREE.Vector3());
      const c = stage.scene.getObjectByName('torta').getWorldPosition(new THREE.Vector3());
      const dir = V.subVectors(c, b).setY(0).normalize().clone();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      stage.camera.setFocalLength(30);
      stage.camera.position.copy(b).addScaledVector(dir, -0.3).addScaledVector(side, 0.07).setY(0.15);
      stage.camera.lookAt(b.clone().addScaledVector(dir, 0.9).addScaledVector(side, 0.02).setY(0.26));
      stage.focusTarget.copy(b); stage.dof.focusBand = 40; stage.dry = false;
      Object.getPrototypeOf(stage).render.call(stage, 1 / 60);
    });
    await page.screenshot({ path: `${out}/${n}.png` });
  }
}
// Las otras, en un estudio aparte: los mismos modelos, con otra luz.
const studio = want.filter((n) => n !== 2 && n !== 3);
if (studio.length) {
  await page.evaluate(async () => {
    const { THREE, assets } = window.__chizito;
    const { buildKid } = await import('/src/adventure/kid.ts');
    const { buildKitchen, KITCHEN } = await import('/src/adventure/kitchen.ts');
    const canvas = document.body.appendChild(document.createElement('canvas'));
    canvas.style.cssText = 'position:fixed;inset:0;z-index:99999';
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    r.setSize(1500, 900);
    r.toneMapping = THREE.NeutralToneMapping;
    r.shadowMap.enabled = true;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const base = (bg, key, fill, pos, r0 = 0.12) => {
      const s = new THREE.Scene();
      s.background = new THREE.Color(bg);
      s.add(new THREE.HemisphereLight(fill, '#6b3a2a', 1.3));
      const d = new THREE.DirectionalLight(key, 3);
      d.position.copy(pos);
      d.castShadow = true;
      d.shadow.mapSize.set(2048, 2048);
      Object.assign(d.shadow.camera, { left: -r0, right: r0, top: r0, bottom: -r0, near: 0.01, far: 4 });
      d.shadow.bias = -0.0004;
      s.add(d, d.target);
      return { s, d };
    };
    const cam = new THREE.PerspectiveCamera(30, 1500 / 900, 0.005, 50);
    const shoot = (s, fov, eye, look) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(eye); cam.lookAt(look); r.render(s, cam); };
    const chizito = (seed, parent, at, rot, k = 1) => {
      const o = assets.create('chizito', seed);
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.castShadow = m.receiveShadow = true;
        m.material = m.material.clone();
        m.material.normalScale?.setScalar(0.3);
        m.material.emissive.set('#ffa800');
        m.material.emissiveIntensity = 0.3;
      });
      o.position.copy(at); o.rotation.set(...rot); o.scale.setScalar(k);
      parent.add(o);
      return o;
    };
    window.__studio = {
      // Adentro de la bolsa: apretados, mirando la luz de arriba.
      1: () => {
        const { s, d } = base('#ffe9a8', '#fff3c4', '#ffb070', V(0.05, 0.5, 0.12));
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.085, 0.34, 72, 24, true), new THREE.MeshStandardMaterial({ color: '#ff5a24', roughness: 0.6, side: THREE.BackSide, emissive: '#c22a08', emissiveIntensity: 0.35 }));
        const p = wall.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.045 * Math.sin(a * 9 + p.getY(i) * 30); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
        wall.geometry.computeVertexNormals();
        wall.position.y = 0.045;
        s.add(wall);
        let i = 0;
        for (const [n, rad, y] of [[1, 0, 0.002], [6, 0.03, 0], [12, 0.066, 0.006]]) for (let k = 0; k < n; k++, i++) {
          const a = (k / n) * 6.283 + rad * 20;
          if (Math.sin(a) * rad > 0.035) continue; // ahí está la cámara
          chizito(i + 2, s, V(Math.cos(a) * rad, y + 0.004 * Math.sin(i * 5), Math.sin(a) * rad), [0, i * 1.3, Math.PI / 2 + 0.12 * Math.sin(i * 3.1)]);
        }
        d.target.position.set(0, 0, 0);
        wall.material.side = THREE.DoubleSide;
        shoot(s, 58, V(0.004, 0.012, 0.079), V(0, 0.062, -0.05));
      },
      // Una mano elige a uno.
      4: async () => {
        const { s, d } = base('#39b3e6', '#fff4de', '#ffffff', V(-0.5, 1.6, 1.5), 0.3);
        const kid = buildKid();
        s.add(kid.root);
        await kid.ready;
        const at = V(-0.1, 0.98, 0.78);
        for (let n = 0; n < 70; n++) kid.update(1 / 30, { look: at, mood: 'look', reach: at, curl: 1, hang: 1, eat: -1, lean: 0.1 });
        const palm = kid.palm(V(0, 0, 0));
        chizito(4, s, palm.clone().add(V(0, -0.034, 0.004)), [0.1, 0.4, Math.PI / 2 + 0.2], 1.15);
        for (let i = 0; i < 22; i++) chizito(20 + i, s, palm.clone().add(V(((i % 11) - 5) * 0.025 + (i > 10 ? 0.012 : 0), -0.118 - (i > 10 ? 0 : 0.012) + 0.007 * Math.sin(i * 2.2), i > 10 ? -0.03 : 0.012)), [0, i, Math.PI / 2 + 0.13 * Math.sin(i * 2.6)], 1.15);
        for (const o of [kid.plate]) o.visible = false;
        kid.root.traverse((m) => { if (m.isMesh && (!m.isSkinnedMesh || m.parent === kid.root)) m.visible = false; }); // sólo el brazo
        const box = new THREE.Box3();
        kid.root.traverse((m) => { if (m.isSkinnedMesh) { m.computeBoundingBox(); box.copy(m.boundingBox).applyMatrix4(m.matrixWorld); if (!box.expandByScalar(0.03).containsPoint(palm)) m.visible = false; } });
        d.position.copy(palm).add(V(0.35, 0.35, 0.8)); d.target.position.copy(palm);
        shoot(s, 34, palm.clone().add(V(0.115, -0.03, 0.2)), palm.clone().add(V(-0.012, -0.035, 0)));
      },
      // ¡CRUNCH!
      5: () => {
        const { s, d } = base('#ffd21f', '#fff8e6', '#ffffff', V(-0.2, 0.5, 0.5));
        const o = chizito(7, s, V(0, 0, 0), [0.35, 0.25, 0.5]);
        const m = o.getObjectByProperty('isMesh', true);
        const g = m.geometry; const p = g.attributes.position; const c = g.attributes.color; const v = V(0, 0, 0);
        const C = V(0.027, 0.006, 0.004);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          const R = 0.0175 + 0.0013 * Math.sin(v.y * 900) * Math.cos(v.z * 800);
          if (v.distanceTo(C) > R) continue;
          v.sub(C).setLength(R).add(C);
          p.setXYZ(i, v.x, v.y, v.z);
          c?.setXYZ(i, 1, 0.93, 0.62);
        }
        g.computeVertexNormals();
        const lump = new THREE.IcosahedronGeometry(1, 1);
        const crumb = new THREE.MeshStandardMaterial({ color: '#f3b62c', roughness: 0.9 });
        for (let i = 0; i < 46; i++) {
          const a = Math.sin(i * 78.2) * 3.3; const d1 = 0.006 + 0.034 * ((Math.sin(i * 12.99) * 43758) % 1 + 1) % 1;
          const q = new THREE.Mesh(lump, crumb);
          q.position.set(0.022 + Math.cos(a) * d1, 0.012 + Math.sin(a) * d1, 0.012 * Math.sin(i * 7));
          q.scale.set(1, 0.7, 0.8).multiplyScalar(0.0008 + 0.0022 * ((i * 0.377) % 1));
          q.rotation.set(i, i * 2, 0);
          s.add(q);
        }
        d.target.position.set(0, 0, 0);
        shoot(s, 19, V(0, 0.01, 0.21), V(0.005, 0.003, 0));
      },
      // El tacho.
      6: async () => {
        const { s, d } = base('#241433', '#bcd0ff', '#7a86c8', V(0, 1, 1), 1);
        const k = buildKitchen(s);
        await k.ready;
        const act = { chop: false, stab: 0, uncle: 0, sad: 0, momNo: 0, dadNo: 0, shove: 0, point: 0, trash: 0.44, pour: 0, roast: 0, fire: 0 };
        for (let i = 0; i < 40; i++) k.update(i / 30, 1 / 30, act);
        d.position.copy(k.binAt).add(V(-0.45, 1.3, 1.5)); d.target.position.copy(k.binAt).add(V(0, 0.4, 0));
        shoot(s, 34, k.binAt.clone().add(V(-0.35, 0.95, 1.25)), k.binAt.clone().add(V(0.06, 0.55, 0)));
      },
    };
  });
  for (const n of studio) {
    await page.evaluate((n) => window.__studio[n](), n);
    await page.screenshot({ path: `${out}/${n}.png` });
  }
}
await browser.close();
console.log('listo', want.join(' '));
