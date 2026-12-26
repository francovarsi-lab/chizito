// Escalada (motor puro, sin navegador): el camino siempre se puede hacer, de presa en presa y saltando; los arándanos se sueltan, la
// banana rebota, la oblea se raja, lo que cae pega si no te corrés, el resbalón pasa una vez, la cima empieza cuando la MANO toca el
// borde (el cuerpo nunca pasa la torta) y se puede perder. La bajada: slope-test.mjs.   Uso: node scripts/climb-test.mjs [-v]
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const log = [];
const ok = (c, m) => { log.push(`  ${c ? 'ok' : 'MAL'} ${m}`); c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const C = await server.ssrLoadModule('/src/adventure/climb.ts');
  const K = C.CLIMB;
  const tiers = Array.from({ length: 15 }, (_, k) => ({ x: 0, z: 0, r: 0.244 - k * 0.0098, y0: 0.006 + k * 0.094, top: 0.006 + (k + 1) * 0.094 }));
  const topY = tiers[14].top;
  const mk = (seed = 3) => { const w = C.createWorld(tiers, seed, 0.4); return [w, C.createClimb(w, 0.4)]; };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  /** Sigue el camino bueno como una persona: `late` cuadros de más por movida, `dodge` = mira arriba y espera/corre. */
  const climber = (w, { late = 0, dodge = true, err = 0, seed = 1 } = {}) => {
    let wait = 0, r = seed * 99991;
    const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    return (s) => {
      if (s.phase === 'hang') return { lr: 0, jump: s.frame % 8 === 0 };
      if (s.phase === 'fall') return { lr: 0, jump: s.grabAt >= 0 && rnd() < 0.5 };
      const hy = s.h + K.hand, rr = tiers[C.tierAt(w, hy)].r;
      const next = w.main.map((i) => ({ i, k: w.holds[i] })).find(({ i, k }) => k.h > hy + 0.004 && !s.gone[i]);
      if (!next) return { lr: 0, up: true };
      const x = wrap(C.holdA(next.k, s.a) - s.a) * rr, y = next.k.h - hy;
      if (s.phase === 'jump') return { lr: Math.abs(x) < 0.006 ? 0 : Math.sign(x) };
      if (s.mv || s.wait > 0) { wait = 0; return { lr: 0 }; }
      if (s.ledge && s.grip < 0.95) return { lr: 0 };
      // Viene algo derecho a la cabeza: esperar en la oblea o correrse al costado.
      const danger = dodge && s.drops.some((d) => !d.done && d.warn < 40 && Math.abs(wrap(d.a - s.a)) * rr < K.kinds[d.kind].r + 0.004 && d.h > s.h);
      if (danger && s.ledge) return { lr: s.a - (s.shelf < 0 ? w.holds[w.main[0]].a : w.shelves[s.shelf].a) > 0 ? -1 : 1 };
      if (wait++ < late) return { lr: 0 };
      if (rnd() < err) return { lr: rnd() < 0.5 ? 1 : -1, jump: rnd() < 0.3 };
      const far = Math.hypot(x, y) > K.reach;
      if (far && s.ledge && Math.abs(x) > 0.012) return { lr: Math.sign(x) };
      if (far) return { lr: 0, jump: true };
      return { lr: Math.abs(x) < Math.abs(y) * 0.4 ? 0 : Math.sign(x), up: y > Math.abs(x) * 0.4, down: false };
    };
  };
  const run = (w, s, bot, max = 60 * 240) => {
    const ev = [];
    let high = 0;
    for (let i = 0; i < max && s.phase !== 'summit' && s.phase !== 'broken'; i++) { C.stepClimb(s, w, bot(s, i)); ev.push(...s.events); high = Math.max(high, s.h); }
    return { ev, high, t: s.frame / 60, n: (k) => ev.filter((e) => e.type === k).length };
  };
  const calm = (s) => { s.nextDrop = 1e9; return s; };
  // ── El mapa ──
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
  {
    let bad = 0, need = 0;
    for (const q of seeds) {
      const [w] = mk(q);
      let hy = K.hand, a = 0.4;
      w.main.forEach((i, n) => {
        const k = w.holds[i], prev = n ? w.holds[w.main[n - 1]] : null;
        const d = Math.hypot(wrap(C.holdA(k, a) - a) * tiers[C.tierAt(w, hy)].r, k.h - hy);
        const max = prev?.kind === 'banana' ? 0.142 : 0.082;
        if (d > max) bad++;
        if (d > K.reach) need++;
        a = C.holdA(k, a);
        hy = k.kind === 'oblea' ? k.h + K.hand : k.h;
      });
    }
    ok(bad === 0, `cada presa del camino queda a mano o a un salto (${bad} imposibles)`);
    ok(need / seeds.length > 4, `y hay que saltar de verdad (${(need / seeds.length).toFixed(1)} por torta)`);
    const [w] = mk();
    ok(['almendra', 'arandano', 'banana', 'palito', 'oblea', 'cima'].every((k) => w.holds.some((h) => h.kind === k)), `presas de todos los tipos (${w.holds.length})`);
  }
  // ── Jugarla ──
  const many = (opt) => { let won = 0, falls = 0, t = 0, slip = 0; for (const q of seeds) { const [w, s] = mk(q); const r = run(w, s, climber(w, { ...opt, seed: q })); won += s.phase === 'summit'; if (s.phase !== 'summit') log.push(`     semilla ${q}: ${s.phase} h ${s.h.toFixed(3)} on ${s.on} ${w.holds[s.on]?.kind} ${s.falls} caídas`); falls += s.falls; t += r.t; slip += r.n('slip') === 1; } return { won: won / seeds.length, falls: falls / seeds.length, t: t / seeds.length, slip }; };
  const good = many({ late: 6 });
  ok(good.won === 1, `el que juega bien llega (${(good.won * 100).toFixed(0)} %, ${good.falls.toFixed(1)} caídas, ${good.t.toFixed(0)} s)`);
  ok(good.t > 20 && good.t < 90, 'y no es un trámite, ni jugando perfecto');
  ok(good.slip === seeds.length, 'resbala una sola vez');
  const mid = many({ late: 34, err: 0.05 });
  ok(mid.falls > good.falls + 0.5, `el que recién aprende se cae (${(mid.won * 100).toFixed(0)} % llega, ${mid.falls.toFixed(1)} caídas, ${mid.t.toFixed(0)} s)`);
  {
    const [w, s] = mk();
    const r = run(w, calm(s), () => ({ lr: 0, up: true }), 60 * 60);
    ok(s.phase !== 'summit', `con ↑ apretada y nada más NO se llega (${(r.high * 100).toFixed(0)} cm)`);
  }
  // ── La cima: la mano toca el borde y el cuerpo queda abajo. ──
  {
    const [w, s] = mk();
    const r = run(w, calm(s), climber(w));
    ok(s.phase === 'summit' && Math.abs(s.h + K.hand - topY) < 1e-6 && r.high < topY - 0.05, `la cima empieza con la mano en el borde (pies a ${((topY - s.h) * 100).toFixed(1)} cm de arriba)`);
  }
  const on = (w, s, i) => Object.assign(s, { on: i, shelf: -1, ledge: false, slipped: true, a: w.holds[i].a, h: w.holds[i].h - K.hand, grip: 1, wait: 0 });
  // ── Las presas ──
  {
    const [w, s] = mk();
    const i = w.holds.findIndex((k) => k.kind === 'arandano');
    const j = w.main[w.main.indexOf(i) - 1];
    on(w, calm(s), i);
    s.loose[i] = 0;
    const r = run(w, s, () => ({ lr: 0 }), 100);
    ok(r.n('gone') === 1 && r.n('fall') === 1, 'el arándano se suelta y te caés');
    ok(j === undefined || r.n('smash') === 0, 'pero no te rompés');
    const [w2, s2] = mk();
    const b = w2.main.find((k) => w2.holds[k].kind === 'banana');
    on(w2, calm(s2), w2.main[w2.main.indexOf(b) - 1]);
    const h0 = w2.holds[b].h - K.hand;
    const r2 = run(w2, s2, climber(w2), 130);
    ok(r2.n('bounce') === 1 && r2.high > h0 + 0.1, `la banana te tira para arriba (${((r2.high - h0) * 100).toFixed(0)} cm)`);
    const [w3, s3] = mk();
    on(w3, calm(s3), w3.holds.findIndex((k) => k.kind === 'palito'));
    s3.grip = 0.4;
    run(w3, s3, () => ({ lr: 0 }), 60);
    ok(s3.grip > 0.55, 'del palito se cuelga y descansa');
  }
  // ── Sin agarre ──
  {
    const [w, s] = mk();
    on(w, calm(s), w.main[9]);
    s.grip = 0.001;
    const r = run(w, s, (q) => ({ lr: 0, jump: q.phase === 'hang' && q.frame % 6 === 0 }), 60);
    ok(r.n('hang') === 1 && r.n('saved') === 1, 'sin agarre cuelga; ESPACIO ESPACIO ESPACIO lo salva');
    const [w2, s2] = mk();
    on(w2, calm(s2), w2.main[9]);
    s2.grip = 0.001;
    const r2 = run(w2, s2, () => ({ lr: 0 }), 60 * 6);
    ok(r2.n('fall') === 1 && r2.n('crack') === 1 && s2.ledge, 'si no reacciona cae en la oblea, que se raja');
  }
  // ── La oblea se parte a la tercera, y contra la mesa se rompe. ──
  {
    const [w, s] = mk();
    s.cracks[0] = 2;
    on(w, calm(s), w.main[9]);
    s.grip = 0.001;
    const r = run(w, s, () => ({ lr: 0 }), 60 * 8);
    ok(r.n('break') === 1 && s.phase === 'broken', 'a la tercera la oblea se parte y se rompe contra la mesa');
    C.respawnClimb(s, w);
    ok(s.phase === 'climb' && s.h === 0 && s.grip === 1 && s.cracks[0] === 0, 'vuelve a empezar desde abajo');
  }
  // ── El resbalón ──
  {
    const [w, s] = mk();
    calm(s);
    const i = w.main.find((k) => w.holds[k].h > 0.75 * topY && w.holds[k].kind !== 'oblea');
    on(w, s, i);
    s.slipped = false;
    C.stepClimb(s, w, { lr: 0 });
    ok(s.phase === 'slip', 'al 75 % patina');
    const from = s.h;
    let n = 0, jump = 0, h = s.h;
    while (s.phase === 'slip' && n++ < 1000) { C.stepClimb(s, w, { lr: 0 }); jump = Math.max(jump, Math.abs(s.h - h)); h = s.h; }
    ok(n === C.SLIP_END && jump < 0.013, `la escena dura ${n} cuadros y la altura no salta (${jump.toFixed(4)})`);
    ok(s.ledge && w.shelves[s.shelf].h === s.h && from - s.h > 0.1 && s.grip === 1, `queda parado en la oblea de abajo (${from.toFixed(2)} → ${s.h.toFixed(2)})`);
  }
  // ── Lo que cae ──
  {
    const [w] = mk();
    const at = () => { const s = C.createClimb(w, 0.4); s.slipped = true; Object.assign(s, { shelf: 1, h: w.shelves[1].h, a: w.shelves[1].a, nextDrop: 1e9 }); s.drops.push({ kind: 'almond', a: s.a, h: s.h + 0.25, warn: 40, vy: 0, done: false }); return s; };
    const a = at(), b = at();
    const r1 = run(w, a, () => ({ lr: 0 }), 200), r2 = run(w, b, () => ({ lr: 1 }), 200);
    ok(r1.n('dropHit') === 1 && r2.n('dropHit') === 0, 'quieto pega; corriéndose, no');
  }
  {
    const [w, a] = mk(), [, b] = mk();
    run(w, a, climber(w), 3000);
    run(w, b, climber(w), 3000);
    ok(a.h === b.h && a.a === b.a && a.grip === b.grip, 'determinista');
  }
} catch (e) {
  fail++;
  console.log(e);
}
if (process.argv.includes('-v')) console.log(log.join('\n'));
console.log(`escalada: ${pass} OK, ${fail} fallas`);
await server.close();
process.exit(fail ? 1 : 0);
