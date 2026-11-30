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
const shot = async (name, frames = 1) => {
  const d = await page.evaluate((n) => window.__chizito.renderFrames(n), frames);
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
const walk = async (keys, frames) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.evaluate((n) => window.__chizito.renderFrames(n), frames);
  for (const k of keys) await page.keyboard.up(k);
};
const set = (o) => page.evaluate((o) => Object.assign(window.__adv.state(), o), o);
await shot('0-constructor');
await page.evaluate(() => window.__adv.btn.click());
await shot('1-historia-de-frente', 40);
for (let i = 0; i < 3; i++) await key('Space');
await page.evaluate(() => { window.__adv.state().hand.t = -99999; window.__adv.state().sweep.t = -99999; });
await shot('2-arranca-camara-baja', 30);
await walk(['ArrowUp'], 24);
await shot('3-caminando-con-las-piernas', 1);
// Al lado de la torta (lejísimos del arranque).
const skip = () => page.evaluate(() => window.__adv.step(0, { turn: 0, move: 0 }));
await set({ x: 1.75, z: -3.3, heading: Math.atan2(0.35, 0.4) }); // hacia la torta (2,1; −3,7): atan2(dx, −dz)
await walk(['ArrowUp'], 30);
await skip();
await shot('4-torta', 1);
await walk(['ArrowUp'], 90);
await shot('5-trepando', 1);
for (let i = 0; i < 12 && (await page.evaluate(() => window.__adv.state().step)) < 2; i++) { await walk(['ArrowUp'], 60); await skip(); }
await shot('6-arriba-con-la-vela', 20);
// Con la vela en la mano, caminando por la mesa.
await set({ x: -0.9, z: -1.2, y: 0, vy: 0, climb: -1, heading: 0.6 });
await page.evaluate(() => { window.__adv.state().hand.t = -99999; window.__adv.state().hand.phase = 'wait'; });
await walk(['ArrowUp'], 30);
await shot('7-con-la-vela', 1);
console.log(await page.evaluate(() => ({ step: window.__adv.state().step, carrying: window.__adv.state().carrying })));
// Empujar un vaso: se para detrás del vaso empujable más cercano al centro y camina contra él.
const cup = await page.evaluate(() => { const m = window.__adv.mission(); const p = m.plats.filter((q) => q.push).sort((a, b) => Math.hypot(a.x + 1, a.z + 1) - Math.hypot(b.x + 1, b.z + 1))[0]; return { x: p.x, z: p.z, r: p.r }; });
await set({ x: cup.x, z: cup.z + cup.r + 0.03, y: 0, vy: 0, heading: 0 });
await walk(['ArrowUp'], 50);
await shot('8-empujando-un-vaso', 1);
// Esconderse debajo de un vaso dado vuelta.
const sh = await page.evaluate(() => { const m = window.__adv.mission(); const p = m.plats.filter((q) => q.shelter && q.top < 0.1)[0]; return { x: p.x, z: p.z, r: p.r }; });
await set({ x: sh.x, z: sh.z + sh.r + 0.02, y: 0, vy: 0, heading: 0 });
await walk([], 10);
await key('KeyE');
await shot('8b-escondido', 30);
await key('KeyE');
// Se cae de la mesa: cámara lenta y se parte contra el piso.
await page.evaluate(() => document.querySelector('#adv [data-a=again]').click());
await skip();
await page.evaluate(() => { const s = window.__adv.state(); Object.assign(s, { x: -1.5, z: 0.22, heading: Math.PI }); s.hand.t = -99999; s.sweep.t = -99999; });
await walk(['ArrowUp'], 25);
await shot('9-cayendo', 60);
await shot('10-se-parte', 400);
console.log(errors);
await browser.close();
