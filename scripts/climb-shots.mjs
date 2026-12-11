// Capturas de la ESCALADA, la CIMA y el ESQUÍ (con `npx vite --port 5173`): node scripts/climb-shots.mjs [dir]
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] ?? 'docs/capturas/escalada';
// Tercer argumento 'cima': sólo la duda, la cima y el esquí.
const onlyTop = process.argv[3] === 'cima';
const url = 'http://localhost:5173/';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}?capture&seed=3&mision2`);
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
  console.log('captura', name, JSON.stringify(await page.evaluate(() => window.__adv.climb()?.debug())));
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
if (!onlyTop) {
await shot('1-arranca', 30);
await climbTaps(4);
await shot('2-trepando-contrapicado', 1);
await climbTaps(4);
await shot('3-borde', 1);
await page.evaluate(() => window.__adv.climb().cheat('drop'));
await shot('4-cae-algo-avisa', 8);
await shot('4b-cae', 40);
await hold(['KeyC'], 30);
await shot('5-mira-abajo', 1);
await page.evaluate(() => window.__adv.climb().cheat('hang'));
await shot('5b-cuelga-miedo', 30);
await shot('5c-se-cae', 110);
await shot('5d-agarrate', 30);
await shot('5e-cae-mas', 200);
await shot('5f-se-parte', 60);
await shot('5g-de-nuevo', 200);
await page.evaluate(() => window.__adv.climb().cheat('gust'));
await shot('5h-viento-avisa', 20);
await shot('5i-rafaga', 70);
}
await page.evaluate(() => window.__adv.climb().cheat('doubt'));
await climbTaps(1);
await shot('6-duda-a', 50);
await shot('7-duda-b-bowl-lejos', 150);
await shot('8-duda-c', 130);
await shot('9-sigue-nubes', 160);
await page.evaluate(() => window.__adv.climb().cheat('summit'));
await shot('9b-llega', 2);
await shot('10-cima', 60);
await shot('11-vela', 80);
await shot('12-senal-bowl', 70);
await shot('13-globo', 150);
await shot('14-fuego', 30);
await shot('15-tostado', 60);
await shot('16-derrite', 110);
await shot('17-esqui', 60);
await hold(['ArrowLeft'], 40);
await shot('18-esqui-cruza', 1);
await shot('19-esqui-baja', 200, 1 / 30);
console.log(errors);
await browser.close();
