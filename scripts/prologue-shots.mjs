// Capturas de la película del principio (con `npx vite --port 5173`): node scripts/prologue-shots.mjs <dir> [desde,hasta,cuántas]
// T=8,10.5,30 = esos segundos. Sin tramo saca tres cuadros por plano. TAM=640x360 cambia el tamaño.
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'docs/capturas/pelicula', span] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const [W, H] = (process.env.TAM ?? '640x360').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
await page.goto(`http://localhost:5173/?capture&intro&seed=3&calidad=${process.env.CALIDAD ?? 3}`);
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 180000 });
await page.evaluate(() => { document.getElementById('boot')?.remove(); document.body.classList.add('ready'); });
const run = (n, dt = 1 / 30) => page.evaluate(([n, dt]) => void window.__chizito.renderFrames(n, dt), [n, dt]);
await run(2);
await page.screenshot({ path: `${out}/00-titulo.png` });
await page.evaluate(() => window.__chizito.startGame());
await page.waitForFunction(() => (window.__adv.comic()?.skip(), window.__adv.film()), null, { timeout: 60000 });
await page.waitForTimeout(4000); // se bajan los grandes
const cuts = await page.evaluate(() => window.__adv.film().cuts);
let times;
if (process.env.T) times = process.env.T.split(',').map(Number);
else if (span) {
  const [a, b, n] = span.split(',').map(Number);
  times = Array.from({ length: n }, (_, i) => a + ((b - a) * i) / Math.max(1, n - 1));
} else times = cuts.slice(0, -1).flatMap((c, i) => [0.2, 0.55, 0.92].map((u) => c + u * (cuts[i + 1] - c)));
let now = await page.evaluate(() => window.__adv.film().t);
for (const t of times) {
  if (t > now) await run(Math.max(1, Math.round((t - now) * 30)));
  now = await page.evaluate(() => window.__adv.film()?.t ?? 1e9);
  await page.waitForTimeout(30);
  await page.screenshot({ path: `${out}/${t.toFixed(1).padStart(4, '0')}.png` });
}
if (process.env.T) { console.log('listo'); await browser.close(); process.exit(0); }
await run(75);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/99-armado.png` });
console.log('listo', cuts.map((c) => c.toFixed(1)).join(' '));
await browser.close();
