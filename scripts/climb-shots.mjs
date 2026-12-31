// Capturas de la torta (con `npx vite --port 5173`), una hoja por escena: node scripts/climb-shots.mjs <dir> escalada|resbala|cima|arriba|bajada|apagada|vuelo|emboscada
// (se pueden correr a la vez). Arma sola la criatura: cara, dos piernas y dos brazos.
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'docs/capturas/torta', part = 'escalada'] = process.argv.slice(2);
const url = process.env.URL ?? 'http://localhost:5173/';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const [W, H] = (process.env.TAM ?? '640x360').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const down = ['arriba', 'bajada', 'apagada', 'vuelo', 'emboscada'].includes(part);
await page.goto(`${url}?capture&seed=3&mision=${down ? 3 : 2}&calidad=${process.env.CALIDAD ?? 3}`);
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 180000 });
await page.evaluate(() => { document.getElementById('boot')?.remove(); document.body.classList.add('ready'); });
await page.evaluate(async () => {
  const b = await (await fetch('/assets/creatures/criatura-20261011-1623.json')).json();
  const root = b.pieces[0].parentId;
  const rod = (id, x, y) => ({ id, type: 'palito', parentId: root, seed: 5, attach: { mode: 'pierce', entryPoint: [x, y, 0], direction: x < 0 ? [0.95, -Math.sign(y) * 0.3, 0] : [-0.2, -Math.sign(y), 0], depth: 0.012, spin: 0 } });
  b.pieces = [...b.pieces.filter((p) => p.type === 'ketchup'), rod('L0', -0.017, 0.006), rod('L1', -0.017, -0.006), rod('A0', 0.006, 0.009), rod('A1', 0.006, -0.009)];
  window.__chizito.persistence.loadText(JSON.stringify(b));
});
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
if (!down) { await run(20); await page.evaluate(() => { const o = window.__adv.mission().steps.at(-1); Object.assign(window.__adv.state(), { x: o.x, z: o.z }); }); }
if (true) for (let i = 0; i < 80 && !(await page.evaluate(() => !!window.__adv.climb())); i++) await run(4, 1 / 15); // (sale del armado y corta a la torta)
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
} else if (part === 'resbala') {
  await cheat('slip');
  for (let i = 1; i <= 18; i++) await shot(String(i).padStart(2, '0'), 0.66);
} else if (part === 'cima') {
  await cheat('summit');
  const [a, b, n] = (process.env.TRAMO ?? '0,31,20').split(',').map(Number);
  if (a) { await run(12); await page.evaluate((a) => { const c = window.__adv.climb(); for (let i = 0; i < a * 15; i++) c.update(1 / 15); }, a); }
  for (let i = 1; i <= n; i++) await shot(String(i).padStart(2, '0'), (b - a) / n);
} else if (part === 'arriba') {
  for (let i = 1; i < 13; i++) await shot(String(i).padStart(2, '0'), 0.5);
} else if (part === 'bajada') {
  // Juega sola: dobla siguiendo el canal, salta las grietas y busca las rampas.
  await cheat('go');
  await page.evaluate(() => {
    const keys = { ArrowLeft: 0, ArrowRight: 0 };
    const set = (k, on) => { if (!!keys[k] !== on) { keys[k] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k, key: k, bubbles: true })); } };
    window.__bot = () => {
      const { run: p, slope: o } = window.__adv.climb().debug();
      const c = o.cracks.find((k) => k.s > p.s - 0.01 && k.s < p.s + 0.3), r = o.ramps.find((k) => k.s > p.s && k.s < p.s + 0.3);
      let to = o.mid(p.s + 0.12);
      if (c && (c.a > -1 || c.b < 1)) to = o.mid(c.s) + (c.a > -1 ? (c.a - 1) / 2 : (c.b + 1) / 2) * o.half(c.s);
      if (r) to = o.mid(r.s) + r.x * o.half(r.s);
      const d = to - p.w - p.vw * 0.15;
      set('ArrowLeft', d < -0.008), set('ArrowRight', d > 0.008);
      if (c && o.crackAt(c.s, p.w) >= 0 && c.s - c.d - p.s < 0.03) for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true }));
    };
  });
  for (let i = 1; i <= 16; i++) {
    for (let k = 0; k < 20; k++) { await page.evaluate(() => window.__adv.climb()?.debug().mode === 'run' && window.__bot()); await run(1, 1 / 30); }
    await shot(String(i).padStart(2, '0'));
  }
} else if (part === 'apagada') {
  await cheat('go');
  await cheat('at:0.4');
  await run(10, 1 / 30);
  await cheat('late');
  for (let i = 1; i < 9; i++) await shot(String(i).padStart(2, '0'), 0.3);
} else if (part === 'vuelo') {
  await cheat('fly');
  for (let i = 1; i < 17; i++) await shot(String(i).padStart(2, '0'), 0.38);
} else {
  const [a, b, n] = (process.env.TRAMO ?? '0,14,20').split(',').map(Number);
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__adv.climb()?.debug().amb)); i++) await page.waitForTimeout(250);
  await cheat('ambush');
  await run(2, 1 / 30);
  if (a) await cheat(`at:${a}`);
  for (let i = 1; i <= n; i++) await shot(String(i).padStart(2, '0'), (b - a) / n);
}
console.log(part, shots.length, 'capturas', errors);
await browser.close();
