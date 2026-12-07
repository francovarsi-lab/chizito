// Capturas del modo AVENTURA con el HUD. Uso (con `npx vite --port 5173`): node scripts/adventure-shots.mjs [dir]
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] ?? 'docs/capturas/aventura';
const url = 'http://localhost:5173/';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}?capture&seed=3`);
await page.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 300000 });
await page.waitForFunction(() => !!window.__adv, null, { timeout: 120000 });
const text = await (await fetch(`${url}assets/creatures/criatura-20261011-1623.json`)).text();
await page.evaluate((t) => window.__chizito.persistence.loadText(t), text);
const shot = async (name, frames = 1, dt = 1 / 60) => {
  const d = await page.evaluate(([n, t]) => window.__chizito.renderFrames(n, t), [frames, dt]);
  await page.evaluate((src) => {
    let img = document.getElementById('__shot');
    if (!img) { img = document.createElement('img'); img.id = '__shot'; Object.assign(img.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: '44', pointerEvents: 'none' }); document.body.appendChild(img); }
    img.src = src;
  }, d);
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('captura', name);
};
const key = async (k) => { await page.keyboard.down(k); await page.keyboard.up(k); };
const walk = async (keys, frames, dt) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.evaluate(([n, d]) => window.__chizito.renderFrames(n, d), [frames, dt ?? 1 / 60]);
  for (const k of keys) await page.keyboard.up(k);
};
const set = (o) => page.evaluate((o) => Object.assign(window.__adv.state(), o), o);
const skip = () => page.evaluate(() => window.__adv.step(0, { turn: 0, move: 0 }));
await page.waitForTimeout(600); // el cartel de misión se actualiza cada 250 ms
const kid = (o) => page.evaluate((o) => Object.assign(window.__adv.state().kid, o), o);
/** El nene mirando fijo al chizito (barriendo sin moverse). */
const stare = (meter = 0) => page.evaluate((m) => { const s = window.__adv.state(), K = window.__adv.mission().kid; const y = Math.atan2(s.z - K.z, s.x - K.x); Object.assign(s.kid, { phase: 'scan', t: 0, dur: 1e9, yaw: y, a0: y, a1: y, meter: m }); }, meter);
const eatLong = () => kid({ phase: 'eat', t: 0, dur: 1e9, meter: 0 });
await shot('0-constructor-mision');
await page.evaluate(() => window.__adv.btn.click());
await shot('1-historia-de-frente', 40);
for (let i = 0; i < 3; i++) await key('Space');
await eatLong();
await shot('2-arranca-camara-baja', 30);
await walk(['ArrowUp'], 14);
await shot('3-caminando', 1);
// Flechas según la cámara: → camina hacia la derecha de la pantalla (la cámara no gira con él).
await walk(['ArrowRight'], 30);
await shot('3b-de-costado', 1);
await walk(['ArrowUp'], 20);
await walk(['ArrowUp', 'ShiftLeft'], 10);
await shot('4-corriendo', 1);
await key('Space');
await shot('5-salto', 14);
// Cubrirse detrás de lo más cercano al nene que sirva (alto, no trepable): la cámara sobre el hombro, se lo ve comer.
await page.evaluate(() => {
  const mi = window.__adv.mission(), K = mi.kid, s = window.__adv.state();
  const c = mi.plats.filter((p) => !p.climb && !p.shelter && p.top > 0.03 && p.r < 0.3 && Math.hypot(p.x - K.x, p.z - K.z) > 0.5).sort((a, b) => Math.hypot(a.x - K.x, a.z - K.z) - Math.hypot(b.x - K.x, b.z - K.z))[0];
  const u = Math.atan2(c.z - K.z, c.x - K.x);
  Object.assign(s, { x: c.x + Math.cos(u) * (c.r + 0.03), z: c.z + Math.sin(u) * (c.r + 0.03), vx: 0, vz: 0, y: 0 });
});
await walk([], 4);
await shot('6a-cartel-E', 2);
await key('KeyE');
await shot('6-cubierto-sobre-el-hombro', 50);
// Sale con E: vuelve a mirar hacia donde iba.
await key('KeyE');
await shot('6b-sale-como-iba', 30);
// El aviso: levanta la cabeza (1,3 s antes de mirar): "!" amarillo, el ojo de arriba late, cartel.
await kid({ phase: 'up', t: 0, dur: 1e9, meter: 0 });
await shot('6c-aviso-va-a-mirar', 20);
await eatLong();
// Debajo de un vaso dado vuelta (con brazos): lo levanta y se mete.
const hasCup = await page.evaluate(() => {
  const mi = window.__adv.mission(), s = window.__adv.state();
  const c = mi.plats.find((p) => p.shelter);
  if (!c) return false;
  Object.assign(s, { x: c.x + c.r + 0.03, z: c.z + 0.01, vx: 0, vz: 0, y: 0, heading: -Math.PI / 2, cover: -1 });
  return true;
});
if (hasCup) {
  await walk([], 30);
  await key('KeyE');
  await shot('6d-levanta-el-vaso', 16);
  await shot('6e-debajo-del-vaso', 40);
  await key('KeyE');
  await walk([], 20);
}
// A la vista del nene: sospecha (?) → te ve (!) con asco → te agarra → te tira al piso.
await key('ArrowUp');
await page.evaluate(() => { const s = window.__adv.state(); Object.assign(s, { x: 2.35, z: -2.45, cover: -1, hidden: -1, goCover: null }); });
await eatLong();
await walk([], 40); // que la cámara llegue (el salto de lugar es de la prueba)
await stare(0.32);
await shot('7-sospecha', 10);
await stare(0.995);
await shot('8-te-vio-asco', 24);
await shot('9-brazo-de-goma', 55);
await shot('9b-te-agarra', 37);
await shot('10-te-tiene-con-asco', 68);
await shot('10b-toma-enviones', 46);
await shot('11-cae-del-nene', 30, 1 / 20);
await shot('12-cae-cerca-del-piso', 60, 1 / 10);
await shot('13-tirado', 40, 1 / 10);
// Llega a la torta: la cámara la mira de abajo hacia arriba; para treparla hacen falta brazos.
await page.evaluate(() => document.querySelector('#adv [data-a=again]').click());
await skip();
await eatLong();
await set({ x: 1.8, z: -3.35, heading: Math.atan2(0.3, 0.35) });
for (let i = 0; i < 12 && !(await page.evaluate(() => window.__adv.state().step > 0)); i++) await page.evaluate(() => window.__adv.step(5, { turn: 0, move: 1 }));
await shot('14-torta-de-abajo-arriba', 120, 1 / 30);
console.log(errors);
await browser.close();
