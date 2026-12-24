// La historia de corrido, en el navegador: abajo de la torta → emboscada del tupper → PELEA (3 rivales) → "Seguir" → misión 4 → vuelo.
// Uso: node scripts/story-test.mjs   (con `npm run dev` corriendo). Los golpes se simulan bajándole la vida al rival.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
let ok = 0, bad = 0;
const check = (name, v) => { v ? ok++ : bad++; console.log(v ? 'OK   ' : 'FALLA', name); };
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const ev = (f, a) => page.evaluate(f, a);
/** Avanza el juego de a `n` cuadros hasta que `f` dé verdadero. */
const until = async (f, n = 30, max = 60) => { for (let i = 0; i < max; i++) { if (await ev(f)) return true; await ev((n) => void window.__chizito.renderFrames(n), n); } return ev(f); };
await page.goto('http://localhost:5173/?capture&seed=3&calidad=5&mision=2');
await page.waitForFunction(() => document.body.dataset.ready && window.__adv && window.__fight, null, { timeout: 120000 });
await ev(async () => { window.__chizito.persistence.loadText(await (await fetch('/assets/creatures/criatura-20261011-1623.json')).text()); });
await page.waitForTimeout(400);
await ev(() => window.__adv.btn.click());
await until(() => !!window.__adv.state(), 2);
await ev(() => { window.__adv.climbStart(); window.__chizito.renderFrames(5); window.__adv.climb().cheat('ambush'); });
check('la emboscada termina en la pelea', await until(() => window.__fight.isOpen() && !!window.__fight.match()));
check('la aventura se cerró', await ev(() => !document.body.classList.contains('adv')));
for (let lvl = 1; lvl <= 3; lvl++) {
  await until(() => window.__fight.match()?.phase === 'fight');
  await ev(() => { const m = window.__fight.match(); m.wins[0] = 1; m.f[1].hp = 0.01; m.f[1].bleed = m.f[1].bleed ?? 0; });
  const over = await until(() => { const m = window.__fight.match(); if (m?.phase === 'fight') m.f[1].hp = 0; return m?.phase === 'over'; }, 60, 40);
  check(`gana contra el rival ${lvl}`, over);
  await page.waitForSelector('#cfh .menu.on button', { timeout: 8000 }).catch(() => {});
  const label = await ev(() => document.querySelector('#cfh .menu.on button')?.textContent ?? '');
  check(`el botón que sigue es "${label}"`, lvl < 3 ? label.startsWith(`Nivel ${lvl + 1}`) : label.startsWith('Seguir'));
  await ev(() => document.querySelector('#cfh .menu.on button')?.click());
}
check('vuelve al constructor', await until(() => !window.__fight.isOpen(), 10));
await ev(() => void window.__chizito.renderFrames(5));
await page.waitForTimeout(600); // el cartel se rehace cada 250 ms
check('cartel de la misión 4 con los dos papeles', await ev(() => document.querySelector('#adv-mission')?.textContent.includes('MISIÓN 4') && document.querySelectorAll('#adv-mission .paper button').length === 2));
await ev(() => window.__adv.btn.click());
check('sale a volar', await until(() => document.querySelector('#adv')?.classList.contains('flying'), 5, 20));
check('sin errores en la página' + (errs.length ? ': ' + errs[0] : ''), errs.length === 0);
console.log(`historia: ${ok} OK, ${bad} fallas`);
await browser.close();
process.exit(bad ? 1 : 0);
