// La bajada de la torta (motor puro, sin navegador): la pista llega de la cima a la mesa, la línea segura no choca nada quieto,
// cruzarse frena y agacharse acelera, saltar pasa la hilera, chocar achica la llama y apagarse devuelve a la última puerta.
// Uso: node scripts/slope-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { createSlope, createSlopeRun, stepSlope, rockW } = await server.ssrLoadModule('/src/adventure/slope.ts');
  const make = (seed, blocks = []) => createSlope({ from: [2.1, -3.7], to: [0, -0.62], top: 1.416, seed, blocks });
  const run = (o, bot, max = 60 * 60) => {
    const p = createSlopeRun(o), ev = [];
    let top = 0;
    for (let i = 0; i < max && p.phase !== 'end'; i++) { stepSlope(p, o, bot(p, i)); ev.push(...p.events.map((e) => e.type)); top = Math.max(top, Math.hypot(p.vs, p.vw)); }
    return { p, ev, t: p.frame / 60, top };
  };
  // Sigue la línea segura, salta las hileras y frena si algo rueda justo adelante.
  const pro = (o) => (p) => {
    // Como una persona: va por la línea libre y, si una mandarina va a cruzarse justo, pasa por detrás de ella.
    let to = o.safe(p.s + 0.09);
    for (const r of o.rocks) {
      const ds = r.s - p.s;
      if (!r.roll || ds < 0 || ds > 0.34) continue;
      const f = p.frame + (ds / Math.max(0.1, p.vs)) * 60;
      const b = rockW(r, f);
      if (Math.abs(b - to) < r.r + 0.045) to = b - Math.sign(rockW(r, f + 4) - b) * (r.r + 0.06);
    }
    const e = Math.atan2(to - p.w, 0.09) - p.yaw;
    const wall = o.rocks.some((r) => r.s - p.s > 0 && r.s - p.s < 0.05 && Math.abs(rockW(r, p.frame) - p.w) < r.r + 0.02);
    const ball = false;
    return { lr: Math.abs(e) < 0.04 ? 0 : Math.sign(e), jump: wall && !p.air, brake: ball };
  };
  const o = make(3);
  ok(Math.abs(o.ground(0.0, 0) - 1.43) < 0.02 && o.ground(o.len, 0) < 0.02, `arranca en la cima y termina en la mesa (${o.ground(0, 0).toFixed(3)} → ${o.ground(o.len, 0).toFixed(3)})`);
  ok(o.ground(1, o.half(1) + 0.4) < 0.001, 'afuera de la pista la montaña cae a la mesa');
  ok(o.rocks.length > 45, `hay cosas para esquivar (${o.rocks.length})`);
  let hits = 0, out = 0, time = 0;
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  for (const s of seeds) { const w = make(s); const r = run(w, pro(w)); hits += r.p.hits; out += r.p.phase === 'end' ? 0 : 1; time += r.t; }
  ok(out === 0, 'el que juega bien siempre llega');
  ok(hits <= seeds.length * 1.5, `y casi no choca (${hits} choques en ${seeds.length} bajadas)`);
  ok(time / seeds.length > 12 && time / seeds.length < 32, `la bajada dura lo justo (${(time / seeds.length).toFixed(1)} s)`);
  const lazy = run(o, () => ({ lr: 0 }));
  ok(lazy.p.phase === 'end' && lazy.p.hits >= 3, `sin tocar nada choca (${lazy.p.hits}) pero llega (${lazy.t.toFixed(1)} s)`);
  const clean = { ...o, rocks: [], ramps: [] };
  const plain = run(clean, () => ({ lr: 0 })), tuck = run(clean, () => ({ lr: 0, tuck: true })), zig = run(clean, (p, i) => ({ lr: Math.sin(i * 0.08) > 0 ? 1 : -1 }));
  ok(tuck.t < plain.t * 0.85, `agachado baja más rápido (${plain.t.toFixed(1)} → ${tuck.t.toFixed(1)} s)`);
  ok(zig.t > plain.t * 1.02, `cruzarse de lado a lado frena (${zig.t.toFixed(1)} s)`);
  const stop = run(clean, () => ({ lr: 0, brake: true }), 60 * 6);
  ok(stop.p.s < plain.p.s * 0.4, 'en cuña casi se para');
  ok(run({ ...o, rocks: [] }, pro(o)).ev.includes('ramp'), 'la línea segura pasa por una rampa y vuela');
  const seen = run(o, () => ({ lr: 0 }));
  ok(seen.ev.includes('hit'), 'choca');
  const wall = { ...clean, rocks: Array.from({ length: 5 }, (_, k) => ({ s: 0.6 + k * 0.25, w: 0, r: 0.2, h: 1, kind: 'bizcocho', roll: 0, ph: 0 })), gates: [{ s: 0.3, w: 0 }] };
  const dead = run(wall, () => ({ lr: 0 }), 60 * 30);
  ok(dead.ev.includes('out'), 'tres choques seguidos apagan la vela');
  ok(dead.p.gate === 0, 'y vuelve a la última puerta');
  const cup = make(3, [{ ...o.at(o.len - 0.4, 0.1), r: 0.033, top: 0.2 }, { ...o.at(1, 0.1), r: 0.033, top: 0.09 }]);
  ok(cup.rocks.filter((r) => r.kind === 'cosa').length === 1, 'lo que asoma del yogur es obstáculo, lo tapado no');
  const a = run(o, pro(o)), b = run(make(3), pro(o));
  ok(a.p.frame === b.p.frame && a.p.w === b.p.w, 'determinista');
} catch (e) { fail++; console.log(e); }
console.log(`bajada: ${pass} OK, ${fail} fallas`);
await server.close();
process.exit(fail ? 1 : 0);
