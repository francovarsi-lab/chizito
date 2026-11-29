// R3/R4: las funciones de Vercel (`api/corrida.js`, `api/ranking.js`, `api/desafio.js`) contra un Redis FALSO en memoria (se
// intercepta fetch), con repeticiones jugadas por bots. Prueba también que `api/_lib/sim.js` (el motor empaquetado para el
// servidor) esté al día con `src/` (si falla: `npm run sim`).
// Uso: node scripts/api-test.mjs
import { createServer } from 'vite';
import fs from 'node:fs';

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };

// ── Redis falso: sólo los comandos que usan las funciones ──
const kv = new Map();
const z = (k) => (kv.has(k) ? kv.get(k) : (kv.set(k, new Map()), kv.get(k)));
const h = z;
const run1 = ([c, k, ...a]) => {
  switch (c) {
    case 'SET': { if (a.includes('NX') && kv.has(k)) return null; kv.set(k, a[0]); return 'OK'; }
    case 'GET': return kv.get(k) ?? null;
    case 'INCR': { const n = Number(kv.get(k) ?? 0) + 1; kv.set(k, String(n)); return n; }
    case 'EXPIRE': return 1;
    case 'HSET': h(k).set(a[0], a[1]); return 1;
    case 'HGET': return kv.get(k)?.get(a[0]) ?? null;
    case 'HINCRBY': { const m = h(k); const n = Number(m.get(a[0]) ?? 0) + Number(a[1]); m.set(a[0], String(n)); return n; }
    case 'ZADD': z(k).set(a[1], Number(a[0])); return 1;
    case 'ZINCRBY': { const m = z(k); const n = (m.get(a[1]) ?? 0) + Number(a[0]); m.set(a[1], n); return String(n); }
    case 'ZSCORE': { const v = kv.get(k)?.get(a[0]); return v == null ? null : String(v); }
    case 'ZREVRANK': { const s = [...(kv.get(k) ?? new Map())].sort((x, y) => y[1] - x[1]); const i = s.findIndex(([d]) => d === a[0]); return i < 0 ? null : i; }
    case 'ZREVRANGE': return [...(kv.get(k) ?? new Map())].sort((x, y) => y[1] - x[1]).slice(Number(a[0]), Number(a[1]) + 1).flatMap(([d, s]) => [d, String(s)]);
    default: throw new Error(`comando sin simular: ${c}`);
  }
};
process.env.KV_REST_API_URL = 'https://redis.falso';
process.env.KV_REST_API_TOKEN = 'x';
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://redis.falso/pipeline')) throw new Error(`fetch inesperado: ${url}`);
  const out = JSON.parse(init.body).map((c) => ({ result: run1(c) }));
  return new Response(JSON.stringify(out), { status: 200 });
};
const post = (body, ip = '1.1.1.1') => new Request('https://x/api', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } });

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { createMatch, stepMatch } = await server.ssrLoadModule('/src/creature/fight/engine.ts');
  const { rivalFighter } = await server.ssrLoadModule('/src/creature/fight/fighter.ts');
  const { aiInput, newAi } = await server.ssrLoadModule('/src/creature/fight/ai.ts');
  const R = await server.ssrLoadModule('/src/creature/fight/run.ts');
  const S = await import('../api/_lib/sim.js');
  const corrida = (await import('../api/corrida.js')).POST;
  const ranking = (await import('../api/ranking.js')).GET;
  const desafio = (await import('../api/desafio.js')).POST;
  const clean = (raw) => ({ x: raw.x, up: !!raw.up, down: !!raw.down, guard: !!raw.guard, quad: raw.quad, power: !!raw.power, quadHeld: raw.quadHeld ?? null });

  // Una corrida que gana al menos un rival (el boxeador con la IA de nivel 3 apretando las teclas).
  const snapshot = JSON.parse(fs.readFileSync('src/creature/fixtures/arq/boxeador.snapshot.json', 'utf8'));
  const playRun = (salt) => {
    const model = R.playerModel(snapshot);
    const replay = { v: 1, snapshot, levels: [] };
    for (let level = 1; level <= 3; level++) {
      const seed = 17 * level + salt;
      const m = createMatch([model, rivalFighter(level)]);
      const ai = newAi(seed, level), me = newAi(seed * 31 + 7, 3);
      const rec = new R.InputRecorder(level, seed);
      while (m.phase !== 'over') {
        const inp = clean(aiInput(m, me, 0));
        rec.push(inp);
        stepMatch(m, [inp, aiInput(m, ai, 1)]);
      }
      replay.levels.push(rec.rep);
      if (m.winner !== 0) break;
    }
    return replay;
  };
  const replay = playRun(48);
  const local = R.simulateRun(replay);
  ok(local.total > 0, `la corrida de prueba suma puntos (${local.total})`);
  ok(S.simulateRun(JSON.parse(JSON.stringify(replay))).total === local.total, 'api/_lib/sim.js da lo mismo que src/ (si falla: npm run sim)');
  ok(fs.readFileSync('api/_lib/sim.js', 'utf8').includes('simulateDuel'), 'sim.js tiene el desafío');

  // ── /api/corrida ──
  const A = 'aaaaaaaaaaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  let r = await corrida(post({ nick: 'Franco', device: A, replay }));
  let d = await r.json();
  ok(r.status === 200 && d.total === local.total && d.best && d.rank === 1, `corrida guardada: ${JSON.stringify(d)}`);
  const cheat = JSON.parse(JSON.stringify(replay));
  cheat.levels[0].changes = cheat.levels[0].changes.slice(0, 40); // entradas recortadas: la re-simulación no gana
  r = await corrida(post({ nick: 'Tramposo', device: B, replay: cheat, total: 99999 }));
  d = await r.json();
  ok(r.status === 400 || (d.total ?? 0) < local.total, `la repetición trucha no saca el puntaje que dice (${r.status} ${JSON.stringify(d).slice(0, 80)})`);
  r = await corrida(post({ nick: 'pu7o', device: B, replay }));
  ok(r.status === 400, 'apodo con mala palabra rechazado');
  r = await corrida(post({ nick: 'Fr', device: B, replay }));
  ok(r.status === 400, 'apodo de 2 letras rechazado');
  r = await corrida(post({ nick: 'Amigo', device: B, replay: playRun(5) }));
  d = await r.json();
  ok(r.status === 200, `segunda corrida (${d.total})`);
  // Peor corrida que la ya guardada: no baja el mejor.
  r = await corrida(post({ nick: 'Franco', device: A, replay: { ...replay, levels: replay.levels.slice(0, 1).map((l) => ({ ...l, frames: 10 })) } }));
  ok(r.status === 400, 'repetición que no termina la pelea: rechazada');

  // ── /api/ranking ──
  r = await ranking(new Request(`https://x/api/ranking?device=${A}`));
  d = await r.json();
  ok(d.top.length >= 1 && d.top.some((t) => t.me && t.nick === 'Franco'), `tabla: ${JSON.stringify(d.top)}`);
  ok(d.me && d.me.total >= local.total && d.endsInMs > 0, 'tu puesto y cuánto falta');

  // Límite de envíos por dispositivo (6 cada 10 min).
  let last = 0;
  for (let i = 0; i < 8; i++) last = (await corrida(post({ nick: 'Spam', device: 'cccccccccccccccccccccccc', replay: { v: 9 } }, `9.9.9.${i}`))).status;
  ok(last === 429, `límite de envíos (${last})`);

  // ── /api/desafio: dos lados, misma pelea ──
  const snap2 = JSON.parse(fs.readFileSync('src/creature/fixtures/arq/mazo.snapshot.json', 'utf8'));
  const m = createMatch([R.playerModel(snapshot), R.playerModel(snap2)]);
  const ia = [newAi(3, 3), newAi(9, 3)];
  const rec = new R.InputRecorder(0, 0);
  while (m.phase !== 'over') {
    const pair = [clean(aiInput(m, ia[0], 0)), clean(aiInput(m, ia[1], 1))];
    rec.push(pair);
    stepMatch(m, pair);
  }
  const duel = { v: 1, room: 'sala-prueba', gen: 1, sides: [{ snapshot, device: A, nick: 'Franco' }, { snapshot: snap2, device: B, nick: 'Amigo' }], inputs: { frames: rec.rep.frames, changes: rec.rep.changes } };
  ok(R.simulateDuel(JSON.parse(JSON.stringify(duel))).winner === m.winner, 'el desafío re-simulado da el mismo ganador');
  r = await desafio(post({ nick: 'Franco', device: A, replay: duel }));
  d = await r.json();
  ok(d.pending === true, `primer envío: espera al otro (${JSON.stringify(d)})`);
  r = await desafio(post({ nick: 'Amigo', device: B, replay: duel }));
  d = await r.json();
  const bWon = m.winner === 1;
  ok(r.status === 200 && d.points === (bWon ? 30 : 5) && d.record[0] + d.record[1] === 1, `segundo envío acredita: ${JSON.stringify(d)}`);
  r = await desafio(post({ nick: 'Amigo', device: B, replay: duel }));
  d = await r.json();
  r = await ranking(new Request(`https://x/api/ranking?device=${A}`));
  const board = await r.json();
  ok(board.challenges.length === 2 && board.challenges.reduce((s, c) => s + c.total, 0) === 35, `no se acredita dos veces (${JSON.stringify(board.challenges)})`);
  // Un tercero no puede mandar un desafío ajeno.
  r = await desafio(post({ nick: 'Otro', device: 'dddddddddddddddddddddddd', replay: { ...duel, gen: 2 } }));
  ok(r.status === 400, 'un tercero no puede mandar el desafío de otros');
  // Tope de 5 por semana entre los mismos dos.
  for (let g = 2; g <= 7; g++) {
    await desafio(post({ nick: 'Franco', device: A, replay: { ...duel, gen: g } }, '2.2.2.2'));
    d = await (await desafio(post({ nick: 'Amigo', device: B, replay: { ...duel, gen: g } }, '3.3.3.3'))).json();
  }
  ok(d.capped === true, `el sexto desafío de la semana no suma (${JSON.stringify(d)})`);
} finally {
  await server.close();
}
console.log(`${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
