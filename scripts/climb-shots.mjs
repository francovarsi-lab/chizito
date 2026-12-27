// Capturas de la torta (con `npx vite --port 5173`), una hoja por escena: node scripts/climb-shots.mjs <dir> escalada|resbalon|cima|esqui|emboscada [esquí]
// (se pueden correr a la vez). Arma sola la criatura: cara, dos piernas, dos brazos y, para bajar, los esquís (papita, nacho o palito-selva).
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'docs/capturas/torta', part = 'escalada', ski = 'papita'] = process.argv.slice(2);
const url = process.env.URL ?? 'http://localhost:5173/';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const [W, H] = (process.env.TAM ?? '640x360').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const down = part === 'esqui' || part === 'emboscada';
await page.goto(`${url}?capture&seed=3&mision=${down ? 3 : 2}&calidad=${process.env.CALIDAD ?? 3}`);
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 180000 });
await page.evaluate(() => { document.getElementById('boot')?.remove(); document.body.classList.add('ready'); });
await page.evaluate(async ([down, ski]) => {
  const b = await (await fetch('/assets/creatures/criatura-20261011-1623.json')).json();
  const root = b.pieces[0].parentId;
  const rod = (id, x, y) => ({ id, type: 'palito', parentId: root, seed: 5, attach: { mode: 'pierce', entryPoint: [x, y, 0], direction: x < 0 ? [0.95, -Math.sign(y) * 0.3, 0] : [-0.2, -Math.sign(y), 0], depth: 0.012, spin: 0 } });
  const TAIL = { papita: [[0, 0.025, 0.0008], [0, 0, -1]], nacho: [[0, 0.025, 0.0009], [0, 0, -1]], 'palito-selva': [[0, 0.0225, 0.0036], [0, 0, -1]] }[ski];
  b.pieces = [...b.pieces.filter((p) => p.type === 'ketchup'), rod('L0', -0.017, 0.006), rod('L1', -0.017, -0.006), rod('A0', 0.006, 0.009), rod('A1', 0.006, -0.009),
    ...(down ? [0, 1].map((i) => ({ id: `S${i}`, type: ski, parentId: `L${i}`, seed: 9 + i, attach: { mode: 'tail', entryPoint: TAIL[0], direction: TAIL[1], depth: 0.004, spin: 0 } })) : [])];
  window.__chizito.persistence.loadText(JSON.stringify(b));
}, [down, ski]);
const run = (n, dt = 1 / 60) => page.evaluate(([n, dt]) => void window.__chizito.renderFrames(n, dt), [n, dt]);
const shots = [];
/** Avanza `secs` (motor a 60, dibujo cada `skip` cuadros) y saca una. */
const shot = async (name, secs = 1 / 60, dt = 1 / 30) => {
  await run(Math.max(1, Math.round(secs / dt)), dt);
  const file = `${out}/${part}-${name}.png`;
  await page.waitForTimeout(40);
  await page.screenshot({ path: file });
  shots.push(file);
  if (process.env.VER) console.log(name, JSON.stringify(await page.evaluate(() => { const d = window.__adv.climb()?.debug(); return d && { mode: d.mode, sT: d.sT, t: d.t, climb: d.climb, run: d.run }; })));
};
const hold = async (keys, secs) => {
  for (const k of keys) await page.keyboard.down(k);
  await run(Math.round(secs * 30), 1 / 30);
  for (const k of keys) await page.keyboard.up(k);
};
const cheat = (w) => page.evaluate((w) => void window.__adv.climb().cheat(w), w);
await page.waitForTimeout(300);
await page.evaluate(() => window.__adv.open());
await run(4);
if (part === 'escalada') {
  await shot('1-arranca', 0.5);
  await hold(['ArrowUp'], 1.4);
  await shot('2-trepa');
  await hold(['ArrowUp'], 0.5);
  await shot('3-trepa');
  await cheat('drop');
  await shot('4-cae-algo', 0.7);
  await page.keyboard.down('KeyC');
  await shot('5-mira-abajo', 0.8);
  await page.keyboard.up('KeyC');
  await cheat('high');
  await shot('6-canela', 0.8);
  await hold(['ArrowUp'], 1);
  await shot('7-alto');
  await cheat('hang');
  await shot('8-cuelga', 0.5);
  await shot('9-cae', 3.2);
} else if (part === 'resbalon') {
  await cheat('slip');
  await hold(['ArrowUp'], 0.3);
  const n = +(process.env.N ?? 16);
  for (let i = 1; i <= n; i++) await shot(String(i).padStart(2, '0'), 13 / n);
} else if (part === 'cima') {
  await cheat('summit');
  const [a, b, n] = (process.env.TRAMO ?? '0,31,20').split(',').map(Number);
  if (a) { await run(12); await page.evaluate((a) => { const c = window.__adv.climb(); for (let i = 0; i < a * 15; i++) c.update(1 / 15); }, a); }
  for (let i = 1; i <= n; i++) await shot(String(i).padStart(2, '0'), (b - a) / n);
} else if (part === 'esqui') {
  await shot('01-largada', 0.4);
  await shot('02-largada', 0.9);
  await cheat('go');
  for (const [i, f] of (process.env.TRAMOS ?? '0.06,0.2,0.32,0.45,0.58,0.7,0.84,0.95').split(',').entries()) { await cheat(`at:${f}`); await shot(String(i + 3).padStart(2, '0'), 0.5); }
  await cheat('at:0.4');
  await hold(['ArrowRight'], 1.2);
  await shot('20-vacio', 0.1);
  await cheat('burn');
  await shot('21-sigue', 0.6);
} else {
  const [a, b, n] = (process.env.TRAMO ?? '0,14,20').split(',').map(Number);
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__adv.climb()?.debug().amb)); i++) await page.waitForTimeout(250);
  await cheat('end');
  await run(14, 1 / 30);
  if (a) await cheat(`at:${a}`);
  for (let i = 1; i <= n; i++) await shot(String(i).padStart(2, '0'), (b - a) / n);
}
console.log(part, shots.length, 'capturas', errors);
await browser.close();
