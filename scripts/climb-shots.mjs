// Capturas de la torta (con `npx vite --port 5173`): node scripts/climb-shots.mjs <dir> escalada|resbalon|cima|bajada   (se pueden correr a la vez)
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] ?? 'docs/capturas/escalada';
const part = process.argv[3] ?? 'escalada';
const url = 'http://localhost:5173/';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}?capture&seed=3&mision=2&calidad=${process.env.CALIDAD ?? 2}`);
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
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 });
  console.log('captura', name, await page.evaluate(() => window.__adv.climb()?.debug().mode));
};
const hold = async (keys, frames, dt = 1 / 60) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.evaluate(([n, d]) => window.__chizito.renderFrames(n, d), [frames, dt]);
  for (const k of keys) await page.keyboard.up(k);
};
// Trepar con ritmo: Q y W alternadas, una cada `gap` cuadros.
const climbTaps = async (n, gap = 18) => {
  for (let i = 0; i < n; i++) {
    const k = i % 2 ? 'KeyW' : 'KeyQ';
    await page.keyboard.down(k);
    await page.keyboard.up(k);
    await page.evaluate((g) => window.__chizito.renderFrames(g, 1 / 60), gap);
  }
};
await page.waitForTimeout(600);
await page.evaluate(() => window.__adv.btn.click());
await page.evaluate(() => window.__chizito.renderFrames(5, 1 / 60));
for (let i = 0; i < 4; i++) { await page.keyboard.down('Space'); await page.keyboard.up('Space'); }
await page.evaluate(() => { const s = window.__adv.state(); Object.assign(s, { x: 1.8, z: -3.35 }); s.kid.phase = 'eat'; s.kid.dur = 1e9; });
await page.evaluate(() => window.__chizito.renderFrames(3, 1 / 60));
await page.evaluate(() => window.__adv.climbStart());
await page.evaluate(() => window.__chizito.renderFrames(5, 1 / 60)); // la montaña se compila en los dos primeros cuadros
const cheat = (w) => page.evaluate((w) => { window.__adv.climb().cheat(w); }, w);
if (part === 'escalada') {
  await shot('1-arranca', 30);
  await climbTaps(4);
  await shot('2-trepando', 1);
  await cheat('drop');
  await shot('3-cae-algo', 30);
  await cheat('hang');
  await shot('4-cuelga', 30);
} else if (part === 'resbalon') {
  await cheat('slip');
  await climbTaps(1);
  for (let i = 1; i <= 6; i++) await shot(`5-se-suelta-${i}`, 60);
} else if (part === 'cima') {
  await cheat('summit');
  for (let i = 1; i <= 10; i++) await shot(`6-cima-${i}`, 60, 1 / 30);
} else {
  await cheat('slope');
  await shot('7-bajada-arranca', 40);
  await hold(['ArrowLeft'], 40);
  await shot('8-bajada-gira', 1);
  await shot('9-bajada-sigue', 90, 1 / 30);
  await cheat('ambush');
  for (let i = 1; i <= 4; i++) await shot(`10-emboscada-${i}`, 60, 1 / 30);
}
console.log(errors);
await browser.close();
