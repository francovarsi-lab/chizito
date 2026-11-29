// Capturas del modo AVENTURA (A1) con el HUD. Uso (con `npx vite --port 5173`): node scripts/adventure-shots.mjs [dir]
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
await shot('0-constructor-boton');
await page.evaluate(() => window.__adv.open());
await shot('1-arranca', 40);
// Juega con el teclado de verdad (simulación y cámara avanzan juntas): camina hacia la torta hasta que avisa la mano.
const walk = async (keys, frames) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.evaluate((n) => window.__chizito.renderFrames(n), frames);
  for (const k of keys) await page.keyboard.up(k);
};
for (let i = 0; i < 30 && (await page.evaluate(() => window.__adv.state().hand.phase)) !== 'warn'; i++) await walk(['ArrowRight', 'ArrowUp'], 10);
await walk(['ArrowRight', 'ArrowUp'], 30);
await shot('2-sombra-de-aviso', 1);
for (let i = 0; i < 20 && (await page.evaluate(() => window.__adv.state().hand.phase)) !== 'close'; i++) await walk(['ArrowRight', 'ArrowUp'], 4);
await shot('3-mano-baja', 1);
await walk([], 24);
await shot('4-agarrado', 1);
const st = await page.evaluate(() => ({ phase: window.__adv.state().phase, lives: window.__adv.state().lives }));
console.log(st, errors);
await browser.close();
