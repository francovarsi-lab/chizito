// Capturas del vuelo y su aterrizaje (con `npx vite --port 5173`, u otra dirección en URL): node scripts/fly-shots.mjs <dir> [segundos,del,aterrizaje]
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'docs/capturas/vuelo', at = '1.8,3.4,6,8,9.9'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${process.env.URL ?? 'http://localhost:5173/'}?capture&seed=3&mision=5&calidad=3`);
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 180000 });
await page.evaluate(async () => {
  document.getElementById('boot')?.remove();
  document.body.classList.add('ready');
  window.__chizito.persistence.loadText(await (await fetch('/assets/creatures/criatura-20261011-1623.json')).text());
});
const run = (n, draw = true) => page.evaluate(([n, draw]) => void window.__chizito.renderFrames(n, 1 / 30, draw), [n, draw]);
const shot = async (name) => { await run(1); await page.waitForTimeout(60); await page.screenshot({ path: `${out}/vuelo-${name}.png` }); };
await run(6);
await page.waitForTimeout(500);
await shot('0-cartel');
await page.evaluate(() => document.querySelector('#coach .card .btns button')?.click());
await page.evaluate(() => window.__adv.open());
await run(20);
await page.evaluate(() => window.__adv.climb().cheat('slope'));
await run(45, false);
await shot('1-aire');
await page.evaluate(() => window.__adv.climb().cheat('finish'));
for (let i = 0; i < 200 && (await page.evaluate(() => window.__adv.climb().debug().mode)) !== 'land'; i++) await run(2, false);
let t = 0;
for (const [i, s] of at.split(',').map(Number).entries()) {
  await run(Math.round((s - t) * 30) - 1, false);
  t = s;
  await shot(`${2 + i}-${s}`);
}
console.log(out, errors.length ? 'ERRORES: ' + errors.slice(0, 3).join(' | ') : 'sin errores');
await browser.close();
