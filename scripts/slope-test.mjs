// La bajada de la torta (motor puro, sin navegador): el camino baja en zigzag de la cima a la mesa sin pisarse, el que juega bien
// llega, el que no toca nada se cae y PIERDE (vela apagada o la ola), y cada peligro se esquiva con su tecla.
// Uso: node scripts/slope-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const log = [];
const ok = (c, m) => { log.push(`  ${c ? "ok" : "MAL"} ${m}`); c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { createSlope, createSlopeRun, stepSlope, rockW, dropK, GEAR, SLOPE } = await server.ssrLoadModule('/src/adventure/slope.ts');
  const make = (seed) => createSlope({ center: [4.35, -3.7], top: 1.416, zBack: -4.4, to: [-0.2, -0.35], seed });
  const run = (o, bot, { max = 60 * 90, gear, ease } = {}) => {
    const p = createSlopeRun(o), ev = [];
    let top = 0;
    for (let i = 0; i < max && p.phase === 'ski'; i++) { stepSlope(p, o, bot(p, i), gear, ease); ev.push(...p.events.map((e) => ({ ...e, s: p.s }))); top = Math.max(top, Math.hypot(p.vs, p.vw)); }
    return { p, ev, t: p.frame / 60, top, n: (k) => ev.filter((e) => e.type === k).length };
  };
  /** Como una persona que ve lo que viene: va por la línea libre, contra la curva, salta grietas y se agacha en los palos. `late` = cuadros de atraso; `sloppy` = ruido. */
  const pro = (o, { late = 0, sloppy = 0, seed = 1 } = {}) => {
    const q = [];
    let r = seed * 7919 + 13;
    const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    let noise = 0;
    return (p) => {
      if (p.frame % 25 === 0) noise = (rnd() - 0.5) * sloppy;
      let to = o.safe(p.s + 0.08) + noise;
      o.rocks.forEach((k, i) => {
        const ds = k.s - p.s;
        if (ds < -0.01 || ds > 0.26) return;
        if (k.drop) { if (p.loose[i] !== undefined && Math.abs(k.w - to) < k.r + 0.022) to = k.w + (k.w > 0 ? -1 : 1) * (k.r + 0.03); return; }
        if (!k.roll) return;
        const f = p.frame + (ds / Math.max(0.1, p.vs)) * 60, b = rockW(k, f);
        if (Math.abs(b - to) < k.r + 0.03) to = b - Math.sign(rockW(k, f + 4) - b) * (k.r + 0.036);
      });
      const e = Math.atan2(to - p.w - p.vw * 0.12, 0.075) - p.yaw;
      const gap = o.gaps.find((g) => p.s < g.s0 && g.s0 - p.s < 0.02 + p.vs * 0.05);
      const bar = o.bars.some((b) => b > p.s - 0.01 && b - p.s < 0.09);
      q.push({ lr: Math.abs(e) < 0.05 ? 0 : Math.sign(e), jump: !!gap && !p.air, tuck: bar || Math.abs(o.curve(p.s + 0.1)) < 3 && Math.abs(e) < 0.25, brake: Math.abs(o.curve(p.s + 0.06)) > 6 && p.vs > 0.32 });
      return q.length > late ? q.shift() : {};
    };
  };
  const o = make(3);
  // ── La forma ──
  ok(Math.abs(o.ground(0, 0) - 1.43) < 0.03 && o.ground(o.len, 0) < 0.03, `arranca en la cima y termina en la mesa (${o.ground(0, 0).toFixed(3)} → ${o.ground(o.len, 0).toFixed(3)}, ${o.len.toFixed(1)} m)`);
  let over = 1, back = 9, far = 0;
  const P = Array.from({ length: 700 }, (_, i) => ({ s: (i / 699) * o.len, ...o.axis((i / 699) * o.len) }));
  for (const a of P) { back = Math.min(back, a.z - o.half(a.s)); if (a.s < o.len - 0.95) far = Math.max(far, Math.hypot(a.x - 4.35, a.z + 3.7)); for (const b of P) if (b.s - a.s > 0.45) over = Math.min(over, Math.hypot(a.x - b.x, a.z - b.z)); }
  ok(over > SLOPE.W * 2 - 0.004, `las vueltas no se pisan (la más cercana a ${(over * 100).toFixed(1)} cm)`);
  ok(back > -4.4, `no se mete en la pared (${back.toFixed(2)})`);
  ok(far < 1.05, `la montaña queda pegada a la torta (${far.toFixed(2)} m)`);
  const kid = { x: 5.58, z: -2.6 };
  ok(P.every((a) => Math.hypot(a.x - kid.x, a.z - kid.z) > 1.2), 'y del lado contrario al nene');
  ok(o.rocks.length > 30 && o.gaps.length === 5 && o.bars.length === 3, `hay cosas para esquivar (${o.rocks.length})`);
  // ── Jugarla ──
  const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
  const stat = (opt, g) => { let won = 0, hits = 0, off = 0, t = 0; for (const s of seeds) { const w = make(s); const r = run(w, pro(w, { ...opt, seed: s }), g); won += r.p.phase === 'end'; hits += r.p.hits; off += r.n('off'); t += r.t; } return { won: won / seeds.length, hits: hits / seeds.length, off: off / seeds.length, t: t / seeds.length }; };
  const f = (x) => `gana ${(x.won * 100).toFixed(0)} %, ${x.hits.toFixed(1)} golpes (${x.off.toFixed(1)} caídas), ${x.t.toFixed(1)} s`;
  const good = stat({});
  ok(good.won > 0.9, `el que juega bien llega (${f(good)})`);
  ok(good.t > 18 && good.t < 45, `dura lo justo (${good.t.toFixed(1)} s)`);
  const mid = stat({ late: 7, sloppy: 0.05 });
  ok(mid.won > 0.3 && mid.won < 0.95, `el que recién aprende pierde a veces (${f(mid)})`);
  const eased = stat({ late: 7, sloppy: 0.05 }, { ease: 1 });
  ok(eased.won >= mid.won - 0.05, `reintentar afloja la ola (${f(eased)})`);
  for (const k of Object.keys(GEAR)) { const x = stat({ late: 3, sloppy: 0.03 }, { gear: GEAR[k] }); ok(x.won > 0.6, `con ${k} se puede (${f(x)})`); }
  const lazy = run(o, () => ({ lr: 0 }));
  ok(lazy.p.phase === 'lost' && lazy.n('off') > 0, `sin tocar nada se cae y pierde (${lazy.t.toFixed(1)} s, ${(lazy.p.s / o.len * 100).toFixed(0)} % del camino)`);
  const stop = run(o, (p, i) => ({ ...pro(o)(p, i), brake: true, tuck: false }));
  ok(stop.p.phase === 'lost' && stop.n('swallowed') === 1, `frenando siempre, lo tapa la ola (${(stop.p.s / o.len * 100).toFixed(0)} %)`);
  // ── Cada peligro ──
  const bare = { ...o, rocks: [], bars: [], gaps: [], ramps: [] };
  const nojump = run({ ...bare, gaps: o.gaps }, (p) => ({ ...pro(o)(p), jump: false }));
  ok(nojump.n('off') > 0, 'sin saltar se cae en la grieta');
  const nobar = run({ ...bare, bars: o.bars }, (p) => ({ ...pro(bare)(p), tuck: false }));
  ok(nobar.n('bar') > 0, 'sin agacharse se come el palo');
  ok(run({ ...bare, bars: o.bars }, (p) => ({ ...pro(bare)(p), tuck: true })).n('bar') === 0, 'agachado pasa');
  const d = run(o, pro(o));
  const crash = d.ev.find((e) => e.type === 'crash');
  ok(d.n('loose') === 5 && crash && dropK({ frame: 0, loose: [] }, { drop: true }, 0) === 1, 'los pedazos se desprenden al acercarse y caen');
  ok(d.n('gate') >= 4, `los banderines se agarran (${d.n('gate')})`);
  const a = run(o, pro(o)), b = run(make(3), pro(o));
  ok(a.p.frame === b.p.frame && a.p.w === b.p.w, 'determinista');
} catch (e) { fail++; console.log(e); }
if (process.argv.includes("-v")) console.log(log.join("\n"));
console.log(`bajada: ${pass} OK, ${fail} fallas`);
await server.close();
process.exit(fail ? 1 : 0);
