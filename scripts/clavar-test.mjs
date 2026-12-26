// Clavar en UN gesto (con `npx vite --port 5173`): un toque apenas la prende, mantener la hunde a los tirones, arrastrar la inclina, y en la
// misión 1 toda vara termina siendo pierna aunque se la ponga arriba. Uso: node scripts/clavar-test.mjs [dir]
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] ?? 'shots/clavar';
fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => ok(false, e.message));
const boot = async (q) => {
  await page.goto(`http://localhost:5173/?capture&seed=3&calidad=5${q}`);
  await page.waitForFunction(() => document.body.dataset.ready && window.__adv, null, { timeout: 300000 });
  // Acá se prueba el clavado suelto: sin el velo del tutorial (que tiene su prueba: coach-test.mjs).
  await page.addStyleTag({ content: '#coach{display:none!important}' });
  await page.waitForTimeout(400);
};
const frames = (n) => page.evaluate((n) => { window.__chizito.renderFrames(n); }, n);
const bowl = (type) => page.evaluate((type) => {
  const c = window.__chizito;
  for (let y = 0.95; y > -0.98; y -= 0.03) for (let x = -0.97; x < 0.98; x += 0.03) if (c.picker.pickBowl(x, y) === type) return [(x * 0.5 + 0.5) * innerWidth, (-y * 0.5 + 0.5) * innerHeight];
  return null;
}, type);
/** Punto en pantalla sobre el chizito: `along` a lo largo (−1 abajo … 1 arriba), `side` a la derecha (−1…1). */
const at = (along, side) => page.evaluate(([along, side]) => {
  const c = window.__chizito, v = new c.THREE.Vector3(along * c.pivot.userData.half, -side * 0.009, 0).applyMatrix4(c.pivot.matrixWorld).project(c.stage.camera);
  return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
}, [along, side]);
const pieces = () => page.evaluate(() => {
  const c = window.__chizito, h = c.pivot.userData.half;
  return [...c.construction.nodes.values()].filter((n) => n.parent).map((n) => ({ type: n.data.type, depth: n.data.depth, along: n.data.entryPoint[0] / h, up: -n.data.direction[0], mount: n.data.mount }));
});
const state = () => page.evaluate(() => window.__chizito.interaction.state);
/** Agarra una pieza y aprieta en `p`, manteniendo `hold` cuadros y arrastrando `drag` px. */
const nail = async (type, p, hold = 0, drag = 0) => {
  const b = await bowl(type);
  await page.mouse.move(...b); await page.mouse.down(); await page.mouse.up();
  await frames(4);
  await page.mouse.move(...p); await frames(4);
  await page.mouse.down();
  if (drag) await page.mouse.move(p[0] + drag, p[1], { steps: 5 });
  if (hold) await frames(hold);
  await page.mouse.up();
  await frames(40);
};
const shot = async (n) => fs.writeFileSync(`${out}/${n}.png`, Buffer.from((await page.evaluate(() => window.__chizito.renderFrames(30))).split(',')[1], 'base64'));

await boot('&mision2');
await nail('palito', await at(0.1, 1));
let P = await pieces();
ok(P.length === 1 && P[0].depth > 0.002 && P[0].depth < 0.006, `un toque apenas prende la punta (${JSON.stringify(P)})`);
ok(await state() === 'PLACED', `queda clavado (${await state()})`);
await nail('palito', await at(0.1, -1), 60);
P = await pieces();
ok(P[1]?.depth > P[0].depth + 0.008, `mantener lo hunde más (${P[1]?.depth} > ${P[0].depth})`);
await nail('palito', await at(-0.45, -0.5));
await nail('palito', await at(-0.45, 0.5));
P = await pieces();
ok(P[2]?.up < -0.6 && P[3]?.up < -0.6, `las piernas salen para abajo (${P[2]?.up}, ${P[3]?.up})`);
await nail('escarbadientes', await at(0.3, 0), 0, 60);
P = await pieces();
const tilt = await page.evaluate(() => { const n = [...window.__chizito.construction.nodes.values()].at(-1).data; return Math.abs(n.direction[1]); });
ok(tilt > 0.25, `arrastrar lo inclina (${tilt.toFixed(2)})`);
await shot('1-armado');
// Aceituna: apretar el palito la ensarta en la punta.
const tail = await page.evaluate(() => {
  const c = window.__chizito, n = [...c.construction.nodes.values()][1], v = new c.THREE.Vector3(0, 0.02, 0).applyMatrix4(n.object.matrixWorld).project(c.stage.camera);
  // Cada palito tiene su curva (semilla al azar): se busca dónde está de verdad alrededor del eje.
  const hits = []; for (let d = -0.06; d <= 0.06; d += 0.004) if (c.picker.pickPlaced(v.x, v.y + d) === n) hits.push(v.y + d);
  v.y = hits[hits.length >> 1] ?? v.y;
  return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
});
await nail('aceituna', tail);
P = await pieces();
ok(P.at(-1).type === 'aceituna' && P.at(-1).mount === 'tail' && P.at(-1).depth > 0.002, `la aceituna se ensarta de un toque (${JSON.stringify(P.at(-1))})`);
await shot('2-aceituna');
// Apretar en el vacío suelta la pieza y gira el chizito (no la hunde).
const before = (await pieces()).map((x) => x.depth).join();
await page.mouse.move(600, 480); await page.mouse.down(); await frames(20); await page.mouse.up(); await frames(2);
ok(await state() === 'IDLE' && (await pieces()).map((x) => x.depth).join() === before, 'apretar en el vacío no hunde nada');

await boot('');
await nail('palito', await at(0.4, 0.7));
await nail('palito', await at(0, -0.7));
P = await pieces();
ok(P.length === 2 && P.every((x) => x.along < -0.25), `misión 1: las varas van a las piernas (${P.map((x) => x.along.toFixed(2))})`);
await page.waitForTimeout(400);
ok((await page.textContent('#adv-mission')).includes('2/2'), 'misión 1: el cartel cuenta las dos piernas');
await shot('3-mision-1');
console.log(`clavar: ${pass} OK, ${fail} fallas`);
await browser.close();
process.exit(fail ? 1 : 0);
