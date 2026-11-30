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
await shot('2-arranca-camara-baja', 30);
await page.evaluate(() => { window.__adv.state().hand.t = -99999; });
await walk(['ArrowUp'], 50);
await shot('3-caminando', 1);
// Al lado de la torta, la mano avisa.
await set({ x: 0.7, z: -1.2, heading: Math.atan2(0.25, 0.28) });
await page.evaluate(() => { const h = window.__adv.state().hand; h.t = -1; });
await walk(['ArrowUp'], 40);
await shot('4-sombra-de-mano', 1);
await page.evaluate(() => { window.__adv.state().hand.t = -99999; window.__adv.state().hand.phase = 'wait'; });
// Trepando la torta (la historia que sale al llegar se pasa sola).
const skip = () => page.evaluate(() => window.__adv.step(0, { turn: 0, move: 0 }));
await walk(['ArrowUp'], 20);
await skip();
await walk(['ArrowUp'], 100);
await shot('5-trepando', 1);
await walk(['ArrowUp'], 300);
await skip();
await walk(['ArrowUp'], 200);
await shot('6-arriba', 1);
await skip();
// La vela y la vuelta: se teletransporta cerca del bowl con la vela.
const st = await page.evaluate(() => ({ phase: window.__adv.state().phase, step: window.__adv.state().step, y: window.__adv.state().y }));
console.log(st);
await page.evaluate(() => { const s = window.__adv.state(); s.step = 2; s.carrying = true; });
await set({ x: -0.2, z: -0.22, y: 0, heading: Math.PI });
await walk(['ArrowUp'], 20);
await shot('7-final-historia', 30);
for (let i = 0; i < 3; i++) await key('Space');
await shot('8-final-manos', 300);
console.log(await page.evaluate(() => window.__adv.state().phase), errors);
await browser.close();
