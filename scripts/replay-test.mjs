// R2 del ranking: una corrida jugada "en vivo" (un bot aprieta las teclas), grabada con InputRecorder, pasada por JSON y
// re-simulada con simulateRun tiene que dar EXACTAMENTE lo mismo (ganador, rounds, puntaje y huella del estado final).
// Uso: node scripts/replay-test.mjs
import { createServer } from 'vite';
import fs from 'node:fs';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { createMatch, stepMatch } = await server.ssrLoadModule('/src/creature/fight/engine.ts');
  const { rivalFighter } = await server.ssrLoadModule('/src/creature/fight/fighter.ts');
  const { aiInput, newAi } = await server.ssrLoadModule('/src/creature/fight/ai.ts');
  const R = await server.ssrLoadModule('/src/creature/fight/run.ts');

  // Puntaje (R1): cuentas a mano.
  const W = (hp, secs, perfect = false) => ({ result: 'W', hp, secs, perfect });
  const L = { result: 'L', hp: 0, secs: 40, perfect: false };
  const a = R.levelScore(1, [W(62.4, 51), W(80, 30)]);
  ok(a.base === 100 && a.life === 80 && a.sweep === 50 && a.time === 30 && a.perfect === 0 && a.total === 260, `2-0 nivel 1: ${JSON.stringify(a)}`);
  const b = R.levelScore(3, [W(100, 70, true), L, W(5, 2)]);
  ok(b.total === 300 + 5 + 0 + 2 + 100, `2-1 nivel 3 con un perfecto: ${b.total}`);
  ok(R.runTotal([a]) === 260 && R.runTotal([a, a, a]) === Math.round(780 * 1.25), 'total y ×1,25 con los 3');
  // Semana de Argentina: domingo 23:30 (ART) sigue siendo la semana del lunes anterior; lunes 00:30 ya es la nueva.
  ok(R.weekKey(Date.parse('2026-11-30T02:30:00Z')) === '2026-11-23', `domingo de noche: ${R.weekKey(Date.parse('2026-11-30T02:30:00Z'))}`);
  ok(R.weekKey(Date.parse('2026-11-30T03:30:00Z')) === '2026-11-30', 'lunes 00:30');
  ok(Math.abs(R.msToWeekEnd(Date.parse('2026-11-30T02:30:00Z')) - 1800e3) < 1, 'falta media hora para el cierre');

  // Corrida "en vivo" como la juega mount.ts: entrada del jugador + IA del rival, una por cuadro; perder termina.
  const snaps = fs.readdirSync('src/creature/fixtures/arq').map((f) => `src/creature/fixtures/arq/${f}`);
  for (const path of snaps) {
    const snapshot = JSON.parse(fs.readFileSync(path, 'utf8'));
    const model = R.playerModel(snapshot);
    const live = { levels: [], scores: [] };
    const replay = { v: 1, snapshot, levels: [] };
    for (let level = 1; level <= 3; level++) {
      const seed = 17 * level + path.length;
      const m = createMatch([model, rivalFighter(level)]);
      const ai = newAi(seed, level);
      const me = newAi(seed * 31 + 7, 3); // el "jugador": la IA en su mejor nivel apretando las teclas
      const rec = new R.InputRecorder(level, seed);
      const tr = new R.ScoreTracker(0);
      // Como en el juego: después de terminar sigue simulando un rato (menú abierto) y eso no se graba.
      for (let i = 0; i < 60 * 60 * 6 && m.phase !== 'over'; i++) {
        const raw = aiInput(m, me, 0);
        const inp = { x: raw.x, up: !!raw.up, down: !!raw.down, guard: !!raw.guard, quad: raw.quad, power: !!raw.power, quadHeld: raw.quadHeld ?? null, move: raw.move };
        rec.push(inp);
        stepMatch(m, [inp, aiInput(m, ai, 1)]);
        tr.feed(m);
      }
      replay.levels.push(rec.rep);
      const score = m.winner === 0 ? R.levelScore(level, tr.rounds) : null;
      live.levels.push({ winner: m.winner, rounds: tr.rounds, hash: R.matchHash(m) });
      if (!score) break;
      live.scores.push(score);
    }
    const wire = JSON.stringify(replay);
    const res = R.simulateRun(JSON.parse(wire));
    const name = path.split('/').pop().replace('.snapshot.json', '');
    ok(res.levels.length === live.levels.length, `${name}: mismos rivales jugados (${res.levels.length} / ${live.levels.length})`);
    res.levels.forEach((r, i) => {
      ok(r.winner === live.levels[i].winner, `${name} nivel ${i + 1}: mismo ganador`);
      ok(r.hash === live.levels[i].hash, `${name} nivel ${i + 1}: misma huella final`);
      ok(JSON.stringify(r.rounds) === JSON.stringify(live.levels[i].rounds), `${name} nivel ${i + 1}: mismos rounds`);
    });
    ok(res.total === R.runTotal(live.scores), `${name}: mismo puntaje (${res.total})`);
    const frames = replay.levels.reduce((s, l) => s + l.frames, 0);
    console.log(`  ${name}: ${res.scores.length} ganados, ${res.total} puntos, ${frames} cuadros, ${(wire.length / 1024).toFixed(0)} KB`);
  }

  // Anti-trampa: lo que no cierra se rechaza.
  const snapshot = JSON.parse(fs.readFileSync(snaps[0], 'utf8'));
  const bad = (rep, why) => { try { R.simulateRun(rep); ok(false, `debía rechazar: ${why}`); } catch { ok(true, why); } };
  bad({ v: 1, snapshot, levels: [{ level: 2, seed: 1, frames: 10, changes: [] }] }, 'empezar por el nivel 2');
  bad({ v: 1, snapshot, levels: [{ level: 1, seed: 1, frames: 1e9, changes: [] }] }, 'repetición eterna');
  bad({ v: 1, snapshot, levels: [{ level: 1, seed: 1, frames: 600, changes: [] }, { level: 2, seed: 1, frames: 10, changes: [] }] }, 'pelea sin terminar');
  bad({ v: 2, snapshot, levels: [] }, 'versión desconocida');
} finally {
  await server.close();
}
console.log(`${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
