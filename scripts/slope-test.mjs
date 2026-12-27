// La bajada de la torta (motor puro, sin navegador): cae derecho hacia el bowl y casi vertical, siempre hay por dónde pasar, el que ve
// venir las frutas las esquiva, chocar sólo hace perder tiempo y nunca se queda trabado. Uso: node scripts/slope-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { createSlope, createSlopeRun, stepSlope, rockW, SLOPE } = await server.ssrLoadModule('/src/adventure/slope.ts');
  const make = (seed) => createSlope({ center: [4.35, -3.7], top: 1.416, to: [-0.2, -0.35], seed });
  const run = (o, bot, max = 60 * 90) => {
    const p = createSlopeRun(), ev = [];
    for (let i = 0; i < max && p.phase === 'ski'; i++) { stepSlope(p, o, bot(p, i)); ev.push(...p.events.map((e) => ({ ...e, s: p.s }))); }
    return { p, ev, t: p.frame / 60 };
  };
  const steer = (p, to, dead = 0.006) => ({ lr: Math.abs(to - p.w) < dead ? 0 : Math.sign(to - p.w) });
  /** Una persona: mira lo que tiene adelante (hasta 45 cm), elige por dónde pasar y las teclas le salen `late` cuadros tarde. */
  const human = (o, late) => {
    const q = [];
    return (p) => {
      // Cuenta con lo que ya apretó y todavía no salió (una persona no se pasa de largo por eso).
      const now = p.w + q.reduce((x, k) => x + (k.lr * SLOPE.side) / 60, 0) + p.vw / SLOPE.grip;
      let best = 0, score = 1e9;
      for (let w = -o.half(p.s) + 0.02; w < o.half(p.s) - 0.02; w += 0.008) {
        let c = Math.abs(w - now) * 0.6 + Math.abs(w) * 0.05;
        o.rocks.forEach((k, i) => {
          const ds = k.s - p.s;
          if (ds < -0.01 || ds > 0.45 || p.gone[i]) return;
          const gap = Math.abs(w - rockW(k, p.frame)) - k.r - SLOPE.body;
          if (gap < 0.008) c += (0.5 - ds) * 4 * (0.008 - gap) / 0.03;
        });
        if (c < score) (score = c), (best = w);
      }
      q.push(steer({ w: now }, best));
      return q.length > late ? q.shift() : { lr: 0 };
    };
  };
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const all = seeds.map(make);

  for (const [i, o] of all.entries()) {
    const m = `semilla ${seeds[i]}: `;
    const top = o.at(0, 0), end = o.at(o.len, 0);
    ok(Math.abs(top[1] - 1.416) < 1e-6 && Math.abs(end[1]) < 0.004, m + `de la cima a la mesa (${top[1].toFixed(3)} → ${end[1].toFixed(4)})`);
    // Una sola dirección: siempre baja y siempre avanza hacia el bowl, sin curvas.
    let down = true, straight = true, steepest = 0;
    for (let s = 0.02; s < o.len; s += 0.02) {
      const a = o.axis(s - 0.02), b = o.axis(s), q = o.at(s, 0);
      if (b.y > a.y + 1e-9 || b.u <= a.u) down = false;
      const side = (q[0] - 4.35) * o.right[0] + (q[2] + 3.7) * o.right[1];
      if (Math.abs(side) > 1e-6) straight = false;
      steepest = Math.max(steepest, (b.a * 180) / Math.PI);
    }
    ok(down && straight, m + 'baja derecho');
    ok(steepest > 68 && steepest < 80, m + `casi vertical (${steepest.toFixed(0)}°)`);
    ok(o.at(0.6, 0.05)[1] > 0 && o.normal(0.6, 0)[1] > 0, m + 'la superficie mira para afuera');
    // El camino libre está libre de verdad, y se llega a tiempo de una fila a la otra.
    let clear = 9, slope = 0;
    for (const r of o.rocks) for (const f of [0, 40, 80, 120, 160, 200]) clear = Math.min(clear, Math.abs(o.safe(r.s) - rockW(r, f)) - r.r - SLOPE.body);
    for (let s = 0.1; s < o.len; s += 0.01) slope = Math.max(slope, Math.abs(o.safe(s) - o.safe(s - 0.01)) / 0.01);
    ok(clear > 0.004, m + `lugar para pasar (${(clear * 1000).toFixed(1)} mm)`);
    ok(slope * SLOPE.speed < SLOPE.side, m + `da el tiempo para ir de un hueco al otro (${(slope * SLOPE.speed).toFixed(2)} m/s)`);
    ok(o.rocks.length > 18, m + `${o.rocks.length} frutas`);
  }
  const pro = all.map((o) => run(o, (p) => steer(p, o.safe(p.s + 0.015), 0.003)));
  ok(pro.every((r) => r.p.phase === 'end' && r.p.hits === 0), 'por el camino libre: ' + pro.map((r) => r.p.hits).join(' ') + ' choques');
  const avg = (a, f) => a.reduce((x, r) => x + f(r), 0) / a.length;
  ok(avg(pro, (r) => r.t) > 11 && avg(pro, (r) => r.t) < 17, `dura ${avg(pro, (r) => r.t).toFixed(1)} s`);
  const hum = all.map((o) => run(o, human(o, 16)));
  ok(avg(hum, (r) => r.p.hits) < 1.2, `una persona (0,27 s de reflejos) choca ${avg(hum, (r) => r.p.hits).toFixed(1)} veces`);
  const slow = all.map((o) => run(o, human(o, 30)));
  ok(avg(slow, (r) => r.p.hits) < 4, `distraída (0,5 s) choca ${avg(slow, (r) => r.p.hits).toFixed(1)} veces`);
  const none = all.map((o) => run(o, () => ({ lr: 0 })));
  ok(none.every((r) => r.p.phase === 'end'), 'sin tocar nada igual llega (nunca se traba)');
  ok(avg(none, (r) => r.p.hits) > 1.5 && avg(none, (r) => r.t) > avg(pro, (r) => r.t) + 1.5, `…pero choca ${avg(none, (r) => r.p.hits).toFixed(1)} veces y pierde ${(avg(none, (r) => r.t) - avg(pro, (r) => r.t)).toFixed(1)} s`);
  const o = all[0];
  const fast = run(o, (p) => ({ ...steer(p, o.safe(p.s + 0.07), 0.003), tuck: true })), brake = run(o, (p) => ({ ...steer(p, o.safe(p.s + 0.03), 0.003), brake: true }));
  ok(fast.t < pro[0].t * 0.75 && brake.t > pro[0].t * 1.5, `↓ ${fast.t.toFixed(1)} s, sin nada ${pro[0].t.toFixed(1)} s, ↑ ${brake.t.toFixed(1)} s`);
  // Saltar una fruta baja.
  const low = { ...o, rocks: [{ s: 0.6, w: 0, r: 0.0115, h: 0.02, kind: 'arandano', roll: 0, ph: 0 }] };
  const jump = run(low, (p) => ({ lr: 0, jump: p.s > 0.56 && p.s < 0.565 })), hit = run(low, () => ({ lr: 0 }));
  ok(jump.p.hits === 0 && hit.p.hits === 1, 'ESPACIO salta un arándano; sin saltar, lo choca');
  const again = run(o, human(o, 16));
  ok(again.t === hum[0].t && again.p.w === hum[0].p.w, 'determinista');
  console.log(`bajada: largo ${o.len.toFixed(2)} m, avanza ${o.axis(o.len).u.toFixed(2)} m · bien ${avg(pro, (r) => r.t).toFixed(1)} s · persona ${avg(hum, (r) => r.t).toFixed(1)} s (${avg(hum, (r) => r.p.hits).toFixed(1)}) · distraída ${avg(slow, (r) => r.t).toFixed(1)} s (${avg(slow, (r) => r.p.hits).toFixed(1)}) · nada ${avg(none, (r) => r.t).toFixed(1)} s (${avg(none, (r) => r.p.hits).toFixed(1)})`);
} finally { await server.close(); }
console.log(`bajada: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
