// La bajada de la torta (motor puro, sin navegador): llega a la mesa, el canal dobla pero se puede seguir, todo lo que hay en el camino se
// puede pasar, la ola alcanza al que no juega y no al que juega, y cada rampa y cada error se notan. Uso: node scripts/slope-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { createSlope, createSlopeRun, stepSlope, SLOPE } = await server.ssrLoadModule('/src/adventure/slope.ts');
  const make = (seed) => createSlope({ center: [4.35, -3.7], top: 1.416, to: [-0.2, -0.35], seed });
  const run = (o, bot, tries = 0, max = 60 * 90) => {
    const p = createSlopeRun(), n = {}; let min = 9;
    for (let i = 0; i < max && p.phase === 'ski'; i++) { stepSlope(p, o, bot(p, i), tries); for (const e of p.events) n[e.type] = (n[e.type] ?? 0) + 1; min = Math.min(min, p.s - p.wave); }
    return { p, n, t: p.frame / 60, min, won: p.phase === 'end' };
  };
  /** Una persona: mira `see` m adelante, esquiva o salta, busca las rampas si `greedy`, y las teclas le salen `late` cuadros tarde. */
  const human = (o, late, greedy = true, see = 0.12) => {
    const q = [];
    return (p) => {
      const s = p.s + see, H = o.half(s) - 0.02;
      let to = o.mid(s);
      const c = o.cracks.find((k) => k.s > p.s - 0.01 && k.s < p.s + 0.3);
      if (c && (c.a > -1 || c.b < 1)) to = o.mid(c.s) + (c.a > -1 ? (c.a - 1) / 2 : (c.b + 1) / 2) * o.half(c.s);
      const r = greedy && o.ramps.find((k) => k.s > p.s && k.s < p.s + 0.3);
      if (r) to = o.mid(r.s) + r.x * o.half(r.s);
      to = Math.min(o.mid(p.s + 0.04) + H, Math.max(o.mid(p.s + 0.04) - H, to));
      const now = p.w + q.reduce((x, k) => x + (k.lr * SLOPE.side) / 60, 0) + p.vw / SLOPE.grip;
      const lead = (p.vs * late) / 60;
      const full = c && o.crackAt(c.s, p.w) >= 0 && c.s - c.d - (p.s + lead) < 0.03;
      q.push({ lr: Math.abs(to - now) < 0.008 ? 0 : Math.sign(to - now), jump: !!full && !q.some((k) => k.jump) });
      return q.length > late ? q.shift() : { lr: 0 };
    };
  };
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const all = seeds.map(make);
  const avg = (a, f) => a.reduce((x, r) => x + f(r), 0) / a.length;
  for (const [i, o] of all.entries()) {
    const m = `semilla ${seeds[i]}: `;
    ok(Math.abs(o.at(0, 0)[1] - 1.416) < 1e-6 && Math.abs(o.at(o.len, 0)[1]) < 0.004, m + 'de la cima a la mesa');
    let down = true, bend = 0;
    for (let s = 0.02; s < o.len; s += 0.02) {
      if (o.axis(s).y > o.axis(s - 0.02).y + 1e-9) down = false;
      bend = Math.max(bend, Math.abs(o.mid(s) - o.mid(s - 0.02)) / 0.02);
    }
    ok(down && o.normal(0.6, 0)[1] > 0, m + 'siempre baja y mira para afuera');
    ok(bend > 0.3 && bend * SLOPE.fast < SLOPE.side, m + `dobla de verdad y se puede seguir aun con envión (${bend.toFixed(2)})`);
    ok(o.cracks.length >= 5 && o.ramps.length >= 2, m + `${o.cracks.length} grietas, ${o.ramps.length} rampas`);
    // Media grieta: queda por dónde pasar. Entera: un salto la cruza.
    const air = (2 * SLOPE.jump) / SLOPE.g * SLOPE.speed;
    ok(o.cracks.every((c) => (c.a > -1 || c.b < 1 ? (c.a > -1 ? c.a + 1 : 1 - c.b) * o.half(c.s) > 0.05 : 2 * c.d < air * 0.6)), m + 'todas las grietas se pueden pasar');
  }
  const rep = (name, a) => console.log(`  ${name}: gana ${a.filter((r) => r.won).length}/${a.length} · ${avg(a, (r) => r.t).toFixed(1)} s · caídas ${avg(a, (r) => r.p.falls).toFixed(1)} · paredes ${avg(a, (r) => r.n.wall ?? 0).toFixed(1)} · rampas ${avg(a, (r) => r.n.ramp ?? 0).toFixed(1)} · lo más cerca ${(avg(a, (r) => r.min) * 100).toFixed(0)} cm`);
  const wins = (a) => a.filter((r) => r.won).length / a.length;
  const good = all.map((o) => run(o, human(o, 10))), plain = all.map((o) => run(o, human(o, 14, false))), slow = all.map((o) => run(o, human(o, 22, true, 0.1))), kind = all.map((o) => run(o, human(o, 22, true, 0.1), 4)), none = all.map((o) => run(o, () => ({ lr: 0 }))), mash = all.map((o) => run(o, (p, i) => ({ lr: 0, jump: i % 8 === 0 })));
  rep('atenta (0,17 s)', good); rep('sin buscar rampas (0,23 s)', plain); rep('distraída (0,37 s)', slow); rep('distraída, quinto intento', kind); rep('sin tocar nada', none); rep('aporreando ESPACIO', mash);
  ok(wins(good) >= 0.9, 'el que juega bien llega');
  ok(wins(slow) < 0.8 && wins(slow) > 0.05, 'el distraído a veces no');
  ok(wins(kind) >= wins(slow), 'cada intento, un poco más de aire');
  ok(wins(none) === 0 && wins(mash) === 0, 'sin doblar no se llega nunca');
  ok(avg(good, (r) => r.t) > 9 && avg(good, (r) => r.t) < 18, `dura ${avg(good, (r) => r.t).toFixed(1)} s`);
  const o = all[0], again = run(o, human(o, 10));
  ok(again.t === good[0].t && again.p.w === good[0].p.w, 'determinista');
  console.log(`  largo ${o.len.toFixed(2)} m, avanza ${o.axis(o.len).u.toFixed(2)} m`);
} finally { await server.close(); }
console.log(`bajada: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
