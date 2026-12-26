// La carrera a la cocina (motor puro, sin navegador): la pista cierra y no se pisa con nada, las cuatro ruedas llegan y se manejan
// distinto, el derrape rinde, sin tocar nada se PIERDE, manejando bien se gana, y los obstáculos hacen lo suyo.
// Uso: node scripts/race-test.mjs [-v]
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const V = process.argv.includes('-v');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); if (V && c) console.log('  ok', m); };
try {
  const { createTrack, createRace, stepRace, pilot, rivalPace, wheelOf, WHEELS, RACE, lineS, dropAt } = await server.ssrLoadModule('/src/adventure/race.ts');
  const { ROOM } = await server.ssrLoadModule('/src/render/Room.ts');
  const t = createTrack();
  // ── La pista ──
  ok(t.len > 13 && t.len < 22, `vuelta de ${t.len.toFixed(1)} m`);
  let tight = 9, out = '';
  for (let s = 0; s < t.len; s += 0.05) {
    tight = Math.min(tight, 1 / Math.max(1e-6, Math.abs(t.bend(s))));
    for (const w of [-RACE.wall, RACE.wall]) {
      const [x, z] = t.point(s, w);
      if (Math.abs(x - ROOM.cx) > ROOM.sideX - 0.02 || z > ROOM.frontZ - 0.02 || z < ROOM.backZ + 0.02) out ||= `pared en s=${s.toFixed(2)}`;
      for (const sx of [-1, 1]) for (const lz of [ROOM.table.zBack + 0.08, ROOM.table.zFront - 0.08]) if (Math.hypot(x - ROOM.cx - sx * (ROOM.table.halfW - 0.08), z - lz) < 0.045) out ||= `pata en s=${s.toFixed(2)}`;
    }
  }
  ok(!out, 'no atraviesa paredes ni patas ' + out);
  ok(tight > RACE.wall, `la curva más cerrada (${tight.toFixed(2)} m) da para doblar`);
  const q = t.point(3, 0.11), n = t.near(q[0], q[1], 3.1);
  ok(Math.abs(n.s - 3) < 0.03 && Math.abs(n.w - 0.11) < 0.01, 'proyecta bien sobre la pista');
  const b0 = t.at(lineS(t));
  ok(b0.tx < -0.9, 'la llegada mira hacia la puerta de la cocina');

  const rivals = [wheelOf(['papita']), wheelOf(['nacho']), wheelOf(['palito-selva'])];
  /** Corre una carrera entera: `me` maneja al 0. */
  const race = (wheel, me, ease = 0, alone = false) => {
    const r = createRace(t, alone ? [wheel] : [wheel, ...rivals]), ev = [];
    for (let i = 0; i < 60 * 150 && !(r.phase === 'over'); i++) {
      const inp = r.cars.map((_, k) => (k ? pilot(r, t, k, [0, 0.9, 0.6, 0.5][k], [0, -0.07, 0.07, 0][k]) : me(r)));
      stepRace(r, t, inp, r.cars.map((_, k) => (k ? rivalPace(r, k, ease) : 1)));
      ev.push(...r.events.map((e) => ({ ...e, f: r.frame })));
    }
    return { r, ev, t: (r.frame - RACE.count) / 60, won: !!r.cars[0].done };
  };
  const good = (r) => pilot(r, t, 0, 1);
  const soft = (r) => pilot(r, t, 0, 0.6);
  // ── Cada rueda ──
  const times = {};
  for (const id of Object.keys(WHEELS)) {
    const a = race(wheelOf([id]), good, 0, true);
    times[id] = a.t;
    ok(a.won && a.t > 38 && a.t < 80, `${id}: tres vueltas en ${a.t.toFixed(1)} s`);
    const slow = race(wheelOf([id]), soft, 0, true);
    ok(a.t < slow.t, `${id}: derrapar rinde (${a.t.toFixed(1)} contra ${slow.t.toFixed(1)} s)`);
    const vs = race(wheelOf([id]), good);
    ok(vs.won, `${id}: manejando bien se gana (${vs.r.cars.map((c) => c.run.toFixed(1))})`);
  }
  const ts = Object.values(times);
  ok(Math.max(...ts) - Math.min(...ts) < 6, `las cuatro ruedas sirven (${JSON.stringify(times)})`);
  ok(new Set(ts.map((x) => x.toFixed(1))).size > 2, 'y no son iguales');
  // ── Se puede perder ──
  const idle = race(wheelOf(['aceituna']), () => ({ lr: 0 }));
  ok(!idle.won && idle.r.phase === 'over', 'sin tocar nada se pierde');
  const meh = race(wheelOf(['aceituna']), (r) => (r.frame % 90 < 30 ? { lr: 0 } : soft(r)));
  ok(!meh.won, `manejando distraído se pierde (puesto ${meh.r.cars[0].place})`);
  const eased = race(wheelOf(['aceituna']), soft, 1);
  if (V) console.log('  parejo, tercer intento:', eased.won, eased.t.toFixed(1));
  ok(eased.won, 'al tercer intento, manejando parejo sin derrapar, se gana');
  // ── Obstáculos y contacto ──
  const put = (r, i, s, w, v) => { const c = t.at(s), [x, z] = t.point(s, w); Object.assign(r.cars[i], { x, z, s, w, run: s - lineS(t) + (s < lineS(t) ? t.len : 0), yaw: Math.atan2(c.tx, -c.tz), vx: c.tx * v, vz: c.tz * v }); };
  const solo = (wheel, s, w, frames, inp = { lr: 0 }, v = 0.9) => {
    const r = createRace(t, [wheel]); r.phase = 'race'; r.count = 0; put(r, 0, s, w, v);
    const ev = []; for (let i = 0; i < frames; i++) { stepRace(r, t, [inp]); ev.push(...r.events.map((e) => e.type)); }
    return { c: r.cars[0], ev };
  };
  const p = t.puddles[0];
  ok(solo(wheelOf(['aceituna']), p.s - 0.12, p.w, 20).ev.includes('spin'), 'el ketchup hace trompear');
  ok(!solo(wheelOf(['palito-selva']), p.s - 0.12, p.w, 20).ev.includes('spin'), 'al palito de la selva no');
  const pad = solo(wheelOf(['aceituna']), t.pads[0].s - 0.1, t.pads[0].w, 24);
  ok(pad.ev.includes('pad') && Math.hypot(pad.c.vx, pad.c.vz) > RACE.max * 1.15, 'el aceite acelera');
  const br = t.bricks[1];
  ok(solo(wheelOf(['aceituna']), br.s - 0.12, br.w, 20).ev.includes('bump'), 'el ladrillito frena');
  const grass = solo(wheelOf(['aceituna']), 1, 0.3, 60);
  ok(Math.abs(grass.c.w) > RACE.half ? Math.hypot(grass.c.vx, grass.c.vz) < RACE.max * 0.6 : true, 'fuera del papel va lento');
  const dr = solo(wheelOf(['aceituna']), t.len * 0.27, 0, 60, { lr: 1, drift: true });
  ok(dr.ev.includes('drift') && dr.c.charge > RACE.drift.small, 'derrapando carga el turbo');
  const r2 = createRace(t, [wheelOf(['aceituna']), rivals[0]]); r2.phase = 'race'; r2.count = 0;
  put(r2, 0, 1, 0, 1.3); put(r2, 1, 1.09, 0, 0.5); r2.cars[0].boost = 40;
  let hit = false; for (let i = 0; i < 20; i++) { stepRace(r2, t, [{ lr: 0 }, { lr: 0 }]); hit ||= r2.events.some((e) => e.type === 'spin' && e.i === 1); }
  ok(hit, 'chocar con turbo hace trompear al otro');
  const d = t.drops[0];
  ok(dropAt(d, d.every - d.ph + 20).warn > 0 && dropAt(d, d.every - d.ph + 100).down, 'el brócoli avisa antes de caer');
  // ── Determinista ──
  const [a, b] = [race(wheelOf(['nacho']), good), race(wheelOf(['nacho']), good)];
  ok(JSON.stringify(a.r.cars) === JSON.stringify(b.r.cars), 'determinista');
  const t0 = performance.now(); race(wheelOf(['aceituna']), good); const ms = performance.now() - t0;
  ok(ms / (60 * 55) < 0.5, `${((ms / (60 * 55)) * 1000).toFixed(0)} µs por cuadro`);
} finally {
  await server.close();
}
console.log(`carrera: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
