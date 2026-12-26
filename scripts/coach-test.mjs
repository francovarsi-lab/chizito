// El TUTORIAL jugado con el mouse de verdad: cara → dos piernas → ¡A CORRER!, tocando sólo lo que el velo deja tocar.
// Uso: node scripts/coach-test.mjs [dir de capturas]   (con `npm run dev` corriendo)
import { chromium } from 'playwright';
const dir = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 562 } });
let ok = 0, bad = 0;
const check = (name, v) => { v ? ok++ : bad++; console.log(v ? 'OK   ' : 'FALLA', name); };
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const frames = (n = 3) => page.evaluate((n) => void window.__chizito.renderFrames(n), n);
const shot = async (n) => { if (dir) { await frames(2); await page.screenshot({ path: `${dir}/${n}.png` }); } };
const coach = () => page.evaluate(() => { const c = document.getElementById('coach'); const r = [...c.querySelectorAll('.ring')].map((x) => x.getBoundingClientRect()).map((b) => [b.x + b.width / 2, b.y + b.height / 2, b.width, b.height]); return { on: c.classList.contains('on'), card: c.classList.contains('carded') ? c.querySelector('h2').textContent : '', label: c.querySelector('.label').textContent, rings: r, foot: c.querySelector('.foot').textContent }; });
/** Espera (dibujando cuadros) a que el tutorial cumpla `f`. */
const wait = async (f, max = 40) => { for (let i = 0; i < max; i++) { const c = await coach(); if (f(c)) return c; await frames(2); await page.waitForTimeout(130); } return coach(); };
await page.goto('http://localhost:5173/?capture&seed=3&calidad=5');
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 120000 });
await page.evaluate(() => { document.getElementById('boot')?.remove(); document.body.classList.add('ready'); });
await frames(60);
let c = await wait((c) => c.card);
check(`cartel que tapa todo: "${c.card}"`, c.card.includes('CARA'));
await shot('1-cartel-cara');
await page.keyboard.press('Space');
c = await wait((c) => !c.card && c.rings.length === 1);
check('señala el ketchup', c.label === 'KETCHUP');
await shot('2-ketchup');
// Lo que no está señalado no se puede tocar: en el centro de los palitos está el velo.
await page.mouse.click(500, 280);
await frames(3);
check('lo demás está bloqueado', await page.evaluate(() => document.elementFromPoint(500, 280)?.closest('#coach') !== null));
await page.mouse.click(c.rings[0][0], c.rings[0][1]);
c = await wait((c) => c.label === 'DIBUJÁ');
check('pide dibujar', c.label === 'DIBUJÁ');
const [fx, fy] = c.rings[0];
await page.mouse.move(fx - 14, fy - 20); await frames(6);
await page.mouse.down();
for (let i = 0; i <= 8; i++) { await page.mouse.move(fx - 14 + i * 3.5, fy - 20 + Math.sin((i / 8) * Math.PI) * 8); await frames(2); }
await page.mouse.up();
c = await wait((c) => c.foot);
check('con un trazo aparece ¡LISTO!', c.foot.includes('LISTO'));
await shot('3-dibujar');
await page.click('#coach .foot button', { timeout: 3000 });
c = await wait((c) => c.card);
check(`cartel: "${c.card}"`, c.card.includes('PIERNAS'));
await page.mouse.click(500, 280);
for (let leg = 1; leg <= 2; leg++) {
  c = await wait((c) => !c.card && c.label === 'PALITO');
  check(`pierna ${leg}: señala sólo los palitos`, c.label === 'PALITO' && c.rings.length === 1);
  if (leg === 1) await shot('4-palito');
  await page.mouse.click(c.rings[0][0], c.rings[0][1]);
  c = await wait((c) => c.label === 'MANTENÉ');
  if (leg === 1) await shot('5-clavar');
  await page.mouse.move(c.rings[0][0], c.rings[0][1]); await frames(12);
  await page.mouse.down(); await frames(26); await page.mouse.up(); await frames(4);
}
c = await wait((c) => c.label === '¡DALE!');
check('queda armado y señala ¡A CORRER!', c.label === '¡DALE!');
await shot('6-correr');
await page.mouse.click(c.rings[0][0], c.rings[0][1]);
await frames(4);
check('sale a correr', await page.evaluate(() => !!window.__adv.state()));
// Etapa 3: los ESQUÍES en los pies (papitas, nachos o palitos de la selva), también con el mouse.
await page.goto('http://localhost:5173/?capture&seed=3&calidad=5&mision=3');
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 120000 });
await page.evaluate(async () => {
  document.getElementById('boot')?.remove(); document.body.classList.add('ready');
  const b = await (await fetch('/assets/creatures/criatura-20261011-1623.json')).json();
  const root = b.pieces[0].parentId;
  const rod = (i, x, y) => ({ id: 'T' + i, type: 'palito', parentId: root, seed: 5 + i, attach: { mode: 'pierce', entryPoint: [x, y, 0], direction: x < 0 ? [0.95, -Math.sign(y) * 0.3, 0] : [-0.2, -Math.sign(y), 0], depth: 0.012, spin: 0 } });
  b.pieces = [...b.pieces.filter((p) => p.type === 'ketchup'), rod(0, -0.017, 0.006), rod(1, -0.017, -0.006), rod(2, 0.006, 0.009), rod(3, 0.006, -0.009)];
  window.__chizito.persistence.loadText(JSON.stringify(b));
});
await frames(60);
c = await wait((c) => c.card);
check(`cartel de los esquíes: "${c.card}"`, c.card.includes('ESQU'));
await page.keyboard.press('Space');
for (let foot = 1; foot <= 2; foot++) {
  c = await wait((c) => c.label === 'ELEGÍ');
  check(`esquí ${foot}: tres para elegir`, c.rings.length === 3);
  if (foot === 1) await shot('7-elegir-esqui');
  const pick = c.rings[foot === 1 ? 0 : 0];
  await page.mouse.click(pick[0], pick[1]);
  c = await wait((c) => c.label === 'MANTENÉ');
  await page.mouse.move(c.rings[0][0], c.rings[0][1]); await frames(16);
  if (foot === 1) await shot('8-esqui-en-el-pie');
  await page.mouse.down(); await frames(30); await page.mouse.up(); await frames(6);
}
c = await wait((c) => c.label === '¡DALE!');
check('con los dos puestos señala ¡A ESQUIAR!', c.label === '¡DALE!');
await shot('9-esquiar');
if (process.env.DUMP) console.log(await page.evaluate(() => { let t = ''; const P = window.__chizito.persistence; t = P.toText ? P.toText() : ''; return t; }));
await page.mouse.click(c.rings[0][0], c.rings[0][1]);
await frames(6);
check('sale esquiando', await page.evaluate(() => ['intro', 'run'].includes(window.__adv.climb()?.debug().mode)));
await shot('10-pista');
check('sin errores' + (errs.length ? ': ' + errs[0] : ''), !errs.length);
console.log(`tutorial: ${ok} OK, ${bad} fallas`);
await browser.close();
process.exit(bad ? 1 : 0);
