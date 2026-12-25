// Cuánto cuesta dibujar: triángulos y llamadas por rama de la escena, y milisegundos de JS por cuadro.
// Uso: node scripts/perf-probe.mjs "<query>" [aventura]   (con `npm run dev` corriendo)
import { chromium } from 'playwright';
const [q = '', mode = ''] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`http://localhost:5173/?capture&seed=3&${q}`);
await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 180000 });
if (mode) {
  await page.evaluate(async () => { window.__chizito.persistence.loadText(await (await fetch('/assets/creatures/criatura-20261011-1623.json')).text()); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.__adv.btn.click(); window.__chizito.renderFrames(60); });
}
const out = await page.evaluate(() => {
  const { stage } = window.__chizito;
  const r = stage.renderer;
  const rows = {};
  const add = (k, m) => {
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3 * (m.isInstancedMesh ? m.count : 1);
    const x = (rows[k] ??= { tris: 0, calls: 0, sombra: 0 });
    x.tris += n; x.calls += Array.isArray(m.material) ? m.material.length : 1; if (m.castShadow) x.sombra += n;
  };
  const walk = (o, path, depth) => {
    if (!o.visible) return;
    const p = depth <= 3 && o.name ? `${path}/${o.name}` : path;
    if (o.isMesh || o.isPoints) add(p || '(raíz)', o);
    o.children.forEach((c) => walk(c, p, depth + 1));
  };
  walk(stage.scene, '', 0);
  r.info.autoReset = false; r.info.reset();
  window.__chizito.renderFrames(1);
  const info = { calls: r.info.render.calls, tris: r.info.render.triangles };
  r.info.autoReset = true;
  stage.dry = true;
  return { rows, info };
});
console.log('POR CUADRO (con sombras y pasadas):', out.info);
console.table(Object.fromEntries(Object.entries(out.rows).sort((a, b) => b[1].tris - a[1].tris).slice(0, 25)));
await browser.close();
