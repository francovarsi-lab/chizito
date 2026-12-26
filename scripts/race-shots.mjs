// Capturas de la carrera (con `npx vite --port 5173`, u otra dirección en URL): node scripts/race-shots.mjs <dir> [rueda] [largada|carrera|gana|pierde|arma]
// Arma sola la criatura: cara, dos piernas, dos brazos y una rueda en cada pie (aceituna, papita, nacho o palito-selva).
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'docs/capturas/carrera', wheel = 'aceituna', part = 'carrera'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const [W, H] = (process.env.TAM ?? '640x360').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${process.env.URL ?? 'http://localhost:5173/'}?capture&seed=3&mision=6&calidad=${process.env.CALIDAD ?? 3}`);
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 180000 });
await page.evaluate(() => { document.getElementById('boot')?.remove(); document.body.classList.add('ready'); });
await page.evaluate(async (wheel) => {
  const b = await (await fetch('/assets/creatures/criatura-20261011-1623.json')).json();
  const root = b.pieces[0].parentId;
  const rod = (id, x, y) => ({ id, type: 'palito', parentId: root, seed: 5, attach: { mode: 'pierce', entryPoint: [x, y, 0], direction: x < 0 ? [0.95, -Math.sign(y) * 0.3, 0] : [-0.2, -Math.sign(y), 0], depth: 0.012, spin: 0 } });
  const HUB = { papita: [[0, 0, 0], [0, 1, 0], 0.022], nacho: [[0, 0, 0], [0, 1, 0], 0.021], aceituna: [[-0.0075, 0.01, 0], [1, 0, 0], 0.0075], 'palito-selva': [[-0.0036, 0.0225, 0], [1, 0, 0], 0.0036] }[wheel];
  b.pieces = [...b.pieces.filter((p) => p.type === 'ketchup'), rod('L0', -0.017, 0.006), rod('L1', -0.017, -0.006), rod('A0', 0.006, 0.009), rod('A1', 0.006, -0.009),
    ...[0, 1].map((i) => ({ id: `W${i}`, type: wheel, parentId: `L${i}`, seed: 9 + i, attach: { mode: 'tail', entryPoint: HUB[0], direction: HUB[1], depth: HUB[2], spin: 0 } }))];
  window.__chizito.persistence.loadText(JSON.stringify(b));
}, wheel);
const run = (n, dt = 1 / 30, draw = true) => page.evaluate(([n, dt, draw]) => void window.__chizito.renderFrames(n, dt, draw), [n, dt, draw]);
const cheat = (w) => page.evaluate((w) => void window.__adv.climb().cheat(w), w);
const shots = [];
const shot = async (name, secs = 0) => {
  await run(Math.max(1, Math.round(secs * 30)));
  const file = `${out}/${part}-${wheel}-${name}.png`;
  await page.waitForTimeout(40);
  await page.screenshot({ path: file });
  shots.push(file);
  if (process.env.VER) console.log(name, JSON.stringify(await page.evaluate(() => window.__adv.climb()?.debug())));
};
await page.waitForTimeout(300);
if (part === 'arma') await shot('constructor', 0.2);
else {
  await page.evaluate(() => window.__adv.open());
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__adv.climb()?.debug().ready)); i++) (await run(1, 1 / 60, false), await page.waitForTimeout(100));
  if (part === 'largada') {
    await shot('1', 0.5);
    await shot('2', 1.4);
    await shot('3', 1.5);
  } else {
    await cheat('auto');
    await cheat('go');
    if (part === 'carrera') {
      const at = (process.env.EN ?? '0.12,0.3,0.45,0.62,0.8,1.05').split(',');
      for (const k of at) {
        await cheat(`run:${k}`);
        await shot(k, 0.55);
      }
    } else {
      await run(4, 1 / 30, false);
      await cheat(part === 'gana' ? 'last' : 'lose');
      for (const [i, s] of (part === 'gana' ? [0.9, 0.8, 0.9, 0.8] : [0.9, 0.7, 0.4, 0.8]).entries()) await shot(`${i + 1}`, s);
    }
  }
}
console.log(shots.join(' '), errors.length ? 'ERRORES: ' + errors.slice(0, 3).join(' | ') : 'sin errores');
await browser.close();
