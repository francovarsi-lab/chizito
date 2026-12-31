// Cómo se VE la pelea alrededor de un golpe: camina hasta el rival, pega hasta acertar y saca los cuadros que siguen al impacto.
// SWING=4 para en el 4.º cuadro del golpe, antes de que llegue. SINHUD=1 esconde el estallido (para ver la estela y las chispas de atrás).
// MIN=8 espera un golpe FUERTE (el estallido de Effekseer).
// Uso (con `npm run dev`): node scripts/fight-look.mjs <dir> [nivel] [tecla KeyQ|KeyW|KeyA|KeyS|KeyE|KO] [cuadros separados por coma, desde el impacto] [criatura]
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'shots/golpe', lvl = '1', key = 'KeyQ', list = '1,4,8,14', id = 'criatura-20261011-1623'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto(`${process.env.URL ?? "http://localhost:5173/"}?capture&seed=3&sinintro&calidad=${process.env.CALIDAD ?? 0}&nivel=${lvl}`);
await p.waitForFunction(() => document.body.dataset.ready && window.__fight?.onOpen, null, { timeout: 300000 });
await p.evaluate(async (id) => window.__chizito.persistence.loadText(await (await fetch(`/assets/creatures/${id}.json`)).text()), id);
await p.evaluate(() => { document.body.classList.add('ready'); return window.__fight.open(); });
await p.waitForTimeout(5000); // Effekseer baja aparte: lo que sigue es un solo tirón sin respiro
const st = () => p.evaluate(() => { const m = window.__fight.match(); return { ph: m.phase, gap: +Math.abs(m.f[0].x - m.f[1].x).toFixed(3), fr: m.frame, hp: m.f.map((f) => Math.round(f.hp)) }; });
// Sin dibujar: pasa la entrada, se arrima y pega hasta que uno ACIERTA (el cuadro 0 de la lista es el del impacto).
const ok = await p.evaluate(([key, swing, min]) => {
  const run = (n) => window.__chizito.renderFrames(n, 1 / 60, false);
  const press = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
  const m = () => window.__fight.match();
  for (let k = 0; k < 900 && m().phase !== 'fight'; k++) run(4);
  if (key === 'KO') m().f[1].hp = 1;
  for (let n = 0; n < 40; n++) {
    const far = () => Math.abs(m().f[0].x - m().f[1].x) > 0.06;
    if (key === 'KeyE') m().f[0].meter = 100;
    const go = m().f[0].facing > 0 ? 'ArrowRight' : 'ArrowLeft';
    press(go, true);
    for (let k = 0; k < 90 && far(); k++) run(1);
    press(go, false);
    const code = key === 'KO' ? 'KeyW' : key;
    const hp = m().f[1].hp;
    let struck = 0;
    press(code, true);
    for (let k = 0; k < 110; k++) {
      document.querySelectorAll('#cfh .boom,#cfh .lines').forEach((e) => (e.classList.contains('boom') ? e.remove() : e.classList.remove('on')));
      run(1);
      if (k === 2) press(code, false);
      if (swing && m().f[0].limbs.some((l) => l.phase === 'strike') && ++struck >= swing) return true;
      if (key === 'KO' ? m().phase === 'ko' : hp - m().f[1].hp >= min) return true;
    }
  }
  return false;
}, [key, Number(process.env.SWING ?? 0), Number(process.env.MIN ?? 3)]);
if (!ok) console.log('no acertó ninguno');
// Las animaciones del HUD van con el reloj de verdad y acá un cuadro tarda segundos: quedan congeladas a la mitad.
await p.addStyleTag({ content: `${process.env.NOINK ? '#cfh .manga{display:none!important}' : ''}#cfh .boom{animation:none!important${process.env.SINHUD ? ';display:none' : ''}}#cfh .lines{${process.env.SWING ? 'display:none' : ''}}#cfh .lines.on{animation:none!important;opacity:.7}` });
let t = 0;
for (const at of list.split(',').map(Number)) {
  // Los del medio no se dibujan: con el WebGL por software tardan segundos cada uno.
  const d = await p.evaluate((n) => { if (n > 6) window.__chizito.renderFrames(n - 6, 1 / 60, false); return window.__chizito.renderFrames(Math.min(n, 6)); }, Math.max(1, at - t));
  t = at;
  if (at > 10) await p.evaluate(() => document.querySelectorAll('#cfh .boom,#cfh .lines').forEach((e) => e.remove()));
  await p.evaluate((src) => { let i = document.getElementById('__s'); if (!i) { i = document.createElement('img'); i.id = '__s'; Object.assign(i.style, { position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 50, pointerEvents: 'none' }); document.body.appendChild(i); } i.src = src; return i.decode(); }, d);
  await p.screenshot({ path: `${out}/${String(at).padStart(3, '0')}.png` });
  console.log(at, JSON.stringify(await st()));
}
await b.close();
