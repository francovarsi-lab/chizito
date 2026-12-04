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
await shot('0-constructor-mision');
await page.evaluate(() => window.__adv.btn.click());
await shot('1-historia-de-frente', 40);
for (let i = 0; i < 2; i++) await key('Space');
await page.evaluate(() => { window.__adv.state().hand.t = -99999; });
await shot('2-arranca-camara-baja', 30);
await walk(['ArrowUp'], 24);
await shot('3-corriendo', 1);
// Cerca de la torta (lejísimos del arranque): llega y la cámara la mira de abajo hacia arriba.
await set({ x: 1.8, z: -3.35, heading: Math.atan2(0.3, 0.35) });
await walk(['ArrowUp'], 30);
await shot('4-llegando-a-la-torta', 1);
for (let i = 0; i < 6 && !(await page.evaluate(() => window.__adv.state().events.some((e) => e.type === 'step'))); i++) await walk(['ArrowUp'], 20);
await shot('5-torta-de-abajo-arriba', 120, 1 / 30);
for (let i = 0; i < 2; i++) await key('Space');
await shot('6-llegaste', 2);
// Se cae de la mesa: plano cenital que cae con él, en cámara súper lenta, con cara de preocupado.
await page.evaluate(() => document.querySelector('#adv [data-a=again]').click());
await skip();
await page.evaluate(() => { const s = window.__adv.state(); Object.assign(s, { x: -1.5, z: 0.24, heading: Math.PI }); s.hand.t = -99999; });
await walk(['ArrowUp'], 12);
await shot('7-cae-arranca', 20);
await shot('8-cae-boca-arriba', 40, 1 / 20);
await shot('9-cae-cerca-del-piso', 40, 1 / 10);
await shot('10-se-parte', 40, 1 / 10);
console.log(errors);
await browser.close();
