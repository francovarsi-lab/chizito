// El vuelo del avión de papel (motor puro, sin navegador): se llega con los dos papeles y con criaturas livianas, pesadas y torcidas;
// picar da velocidad y subir la gasta; sin velocidad entra en pérdida y se recupera; sin aros no alcanza; chocar devuelve al último aro.
// Uso: node scripts/fly-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { createFly, createFlight, stepFlight, flyHit, autopilot, PAPERS, FLY } = await server.ssrLoadModule('/src/adventure/fly.ts');
  const pro = (o) => (p) => autopilot(p, o);
  const fly = (o, bot, max = 60 * 90) => {
    const p = createFlight(o), ev = [];
    for (let i = 0; i < max && p.phase !== 'end'; i++) { stepFlight(p, o, bot(p)); ev.push(...p.events); }
    return { p, ev, t: p.frame / 60 };
  };
  for (const [id, paper] of Object.entries(PAPERS))
    for (const [name, load, side] of [['normal', 1, 0], ['liviana', 0.75, 0], ['pesada', 2, 0], ['torcida', 1.2, 0.012]]) {
      const o = createFly(paper, load, side);
      const r = fly(o, pro(o));
      ok(r.p.phase === 'end' && r.p.crashes <= 2, `${id} ${name}: llega a la caja (${r.p.phase}, ${r.p.crashes} choques ${JSON.stringify(r.ev.filter((e) => e.type === 'crash').map((e) => e.id))}, ${r.p.got}/${o.rings.length} aros)`);
      ok(r.t > 14 && r.t < 60, `${id} ${name}: dura ${r.t.toFixed(1)} s`);
      if (process.argv.includes('-v')) console.log(id, name, r.t.toFixed(1), 's', r.p.crashes, 'choques', r.p.got, 'aros');
    }
  const o = createFly(PAPERS.selva);
  o.solids = [];
  const only = (ud, n, p = createFlight({ ...o, start: { x: 0, y: 1, z: 0, yaw: 0 } })) => { for (let i = 0; i < n; i++) stepFlight(p, { ...o, rings: [] }, { lr: 0, ud }); return p; };
  const level = only(0, 60 * 20);
  const far = Math.hypot(level.x, level.z) / (1 - level.y);
  ok(far > 5 && far < 9, `suelto planea ${far.toFixed(1)} m por metro`);
  ok(Math.abs(level.v - o.v0) < 0.08, 'y se queda en su velocidad de crucero');
  ok(only(-1, 45).v > o.v0 * 1.5, 'picar da velocidad');
  const up = createFlight({ ...o, start: { x: 0, y: 1, z: 0, yaw: 0 } });
  let stalled = false, back = false;
  for (let i = 0; i < 600; i++) { stepFlight(up, { ...o, rings: [] }, { lr: 0, ud: stalled ? 0 : 1 }); stalled ||= up.stalled; back ||= stalled && !up.stalled; }
  ok(stalled && back, 'tirando siempre para arriba entra en pérdida, y soltando se recupera');
  const E = (p) => FLY.g * p.y + p.v * p.v / 2;
  const free = createFlight({ ...o, start: { x: 0, y: 1, z: 0, yaw: 0 } });
  let e0 = E(free), gains = 0;
  for (let i = 0; i < 900; i++) { stepFlight(free, { ...o, rings: [] }, { lr: Math.sin(i / 40), ud: Math.sin(i / 25) }); if (E(free) > e0 + 1e-3) gains++; e0 = E(free); }
  ok(gains === 0, 'sin aros nunca gana energía');
  const w = createFly(PAPERS.servilleta), none = { ...w, rings: [] };
  const lost = createFlight(none), bot = pro(w);
  let hitFloor = false;
  const ghost = { ...w, rings: w.rings };
  let k = 0;
  for (let i = 0; i < 60 * 60 && !hitFloor && lost.phase === 'fly'; i++) {
    while (k < ghost.rings.length && Math.hypot(ghost.rings[k].x - lost.x, ghost.rings[k].z - lost.z) < 0.25) k++;
    stepFlight(lost, none, bot({ ...lost, next: k }));
    hitFloor = lost.events.some((e) => e.type === 'crash');
  }
  ok(hitFloor && k < 13, `sin la velocidad de los aros no alcanza (llegó hasta el ${k})`);
  ok(w.rings.every((r) => !flyHit(w, r.x, r.y, r.z, 0.06, 0)), 'ningún aro está adentro de algo');
  const c = createFlight(w); for (let i = 0; i < 400 && c.phase !== 'crash'; i++) stepFlight(c, w, { lr: 1, ud: 0 });
  const was = c.from; for (let i = 0; i < FLY.crash + 2; i++) stepFlight(c, w, { lr: 0, ud: 0 });
  ok(c.phase === 'fly' && c.crashes === 1 && c.next === was + 1, 'chocar devuelve al último aro, volando');
  const a = fly(w, pro(w)), b = fly(w, pro(w));
  ok(JSON.stringify(a.p) === JSON.stringify(b.p), 'determinista');
} finally {
  await server.close();
}
console.log(`vuelo: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
