// R2 de punta a punta: una corrida jugada en el JUEGO REAL (navegador, mount.ts) se graba, y la re-simulación en Node
// (la misma que hace el servidor) da la misma huella y el mismo puntaje. Uso (con `npx vite --port 5173`):
// node scripts/run-browser-test.mjs [url]
import { chromium } from 'playwright';
import { createServer } from 'vite';
const url = process.argv[2] ?? 'http://localhost:5173/';
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(`${c ? 'OK ' : 'FALLA'} ${m}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}?capture&seed=3`);
await page.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 300000 });
await page.waitForFunction(() => !!window.__fight, null, { timeout: 120000 });
const text = await (await fetch(`${url}assets/creatures/criatura-20261011-1623.json`)).text();
await page.evaluate((t) => window.__chizito.persistence.loadText(t), text);
await page.evaluate(() => window.__fight.open());
await page.waitForFunction(() => window.__fight.match()?.phase === 'intro' || window.__fight.match()?.phase === 'fight', null, { timeout: 120000 });
// Un "jugador" con reglas fijas: camina, pega con los cuatro botones y se cubre de a ratos, hasta que termina.
const res = await page.evaluate(() => {
  const F = window.__fight;
  const quads = ['LA', 'RA', 'LL', 'RL'];
  for (let n = 0; n < 60 * 60 * 8 && F.match().phase !== 'over'; n++) {
    F.advance(1, () => {
      const f = F.match().frame;
      const k = f % 97;
      return { x: k < 30 ? 1 : k < 40 ? -1 : 0, up: f % 211 === 0, down: false, guard: k > 80, quad: f % 19 === 0 ? quads[(f / 19) % 4] : undefined, power: f % 301 === 0, quadHeld: f % 61 < 20 ? 'RA' : null };
    });
  }
  return { phase: F.match().phase, winner: F.match().winner, run: F.lastRun() };
});
ok(res.phase === 'over' && res.run, `la pelea terminó y la corrida quedó grabada (ganó ${res.winner === 0 ? 'TU CHIZITO' : 'el rival'})`);
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const R = await server.ssrLoadModule('/src/creature/fight/run.ts');
  const rep = JSON.parse(JSON.stringify(res.run.replay));
  const model = R.playerModel(rep.snapshot);
  const sim = R.simulateLevel(model, rep.levels[0]);
  ok(sim.hash === res.run.hashes[0], `misma huella final en Node (${sim.hash} / ${res.run.hashes[0]})`);
  ok(sim.winner === res.winner, 'mismo ganador');
  if (res.winner !== 0) ok(res.run.total === 0, 'perdió el primer rival: corrida de 0');
  else ok(R.levelScore(1, sim.rounds).total === res.run.total, `mismo puntaje (${res.run.total})`);
  console.log(`  ${rep.levels[0].frames} cuadros, ${rep.levels[0].changes.length} cambios de entrada, ${(JSON.stringify(rep).length / 1024).toFixed(0)} KB`);
} finally {
  await server.close();
}
ok(!errors.length, `sin errores en la página ${errors.join(' | ')}`);
await browser.close();
process.exit(bad ? 1 : 0);
