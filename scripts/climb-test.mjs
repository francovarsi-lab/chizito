// Escalada (motor puro, sin navegador): NINGÚN botón falla (↑ o ESPACIO siempre llevan más arriba, y lo apretado antes de tiempo no se
// pierde); los arándanos se sueltan, la banana rebota, en el palito se descansa y se vuelve ahí, lo que cae pega si no te corrés, el
// resbalón pasa una vez, se saltea y vuelve AL MISMO LUGAR, y la cima empieza cuando la MANO toca el borde.
//   Uso: node scripts/climb-test.mjs [-v]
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
  /** Como una persona: sube con ↑ (o ESPACIO si `leap`), tarda `late` cuadros por movida, descansa en los palitos y se corre de lo que cae. */
  const climber = (w, { late = 0, dodge = true, rest = 0.8, leap = 0, seed = 1, save = 1 } = {}) => {
    let wait = 0, r = seed * 99991;
    const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    return (s) => {
      if (s.phase === 'hang') return { lr: 0, jump: rnd() < 0.12 * save };
      if (s.phase === 'fall') return { lr: 0, jump: s.grabAt >= 0 && rnd() < 0.15 * save };
      if (s.mv || s.wait > 0) { wait = 0; return { lr: 0 }; }
      const rr = tiers[C.tierAt(w, s.h + K.hand)].r;
      const over = dodge && s.drops.find((d) => !d.done && d.warn < 30 && Math.abs(wrap(d.a - s.a)) * rr < 0.024 && d.h > s.h);
      if (over && s.on >= 0) for (const lr of [1, -1]) if (C.best(s, w, lr, 0, K.reach) >= 0) return { lr };
      if (w.holds[s.on]?.kind === 'palito' && s.grip < rest) return { lr: 0 };
      if (wait++ < late) return { lr: 0 };
      return rnd() < leap ? { lr: 0, jump: true } : { lr: 0, up: true };
    };
  };
  const run = (w, s, bot, max = 60 * 240, over = (q) => q.phase === 'summit' || q.phase === 'broken') => {
    const ev = [];
    let high = 0;
    for (let i = 0; i < max && !over(s); i++) { C.stepClimb(s, w, bot(s, i)); ev.push(...s.events); high = Math.max(high, s.h); }
    return { ev, high, t: s.frame / 60, n: (k) => ev.filter((e) => e.type === k).length };
  };
  const calm = (s) => { s.nextDrop = 1e9; return s; };
  const on = (w, s, i) => Object.assign(s, { on: i, slipped: true, a: w.holds[i].a, h: w.holds[i].h - K.hand, grip: 1, wait: 0, mv: null });
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1);

  // ── NINGÚN BOTÓN FALLA: de cualquier presa de cualquier torta, ↑ y ESPACIO llevan más arriba. ──
  {
    let up = 0, jump = 0, all = 0;
    for (const q of seeds) {
      const [w] = mk(q);
      w.holds.forEach((h, i) => {
        if (h.kind === 'cima') return;
        for (const press of ['up', 'jump']) {
          const s = calm(C.createClimb(w, 0.4));
          on(w, s, i);
          const h0 = s.h;
          C.stepClimb(s, w, { lr: 0, [press]: true });
          for (let n = 0; n < 60 && s.mv; n++) C.stepClimb(s, w, { lr: 0 });
          if (s.h > h0 + 0.01 || s.phase === 'summit') press === 'up' ? up++ : jump++;
        }
        all++;
      });
    }
    ok(up === all && jump === all, `↑ y ESPACIO suben desde cualquier presa (${up} y ${jump} de ${all})`);
    const [w, s] = mk();
    on(w, calm(s), w.main[4]);
    C.stepClimb(s, w, { lr: 0, up: true });
    for (let n = 0; n < 3; n++) C.stepClimb(s, w, { lr: 0 });
    C.stepClimb(s, w, { lr: 0, jump: true }); // apretado en medio de la movida
    const r = run(w, s, () => ({ lr: 0 }), 40);
    ok(r.n('jump') === 1, 'ESPACIO apretado antes de tiempo no se pierde');
    ok(['almendra', 'arandano', 'banana', 'palito', 'cima'].every((k) => w.holds.some((h) => h.kind === k)), `presas de todos los tipos (${w.holds.length})`);
    const sticks = seeds.map((q) => mk(q)[0].holds.filter((h) => h.kind === 'palito').length);
    ok(sticks.every((n) => n === K.sticks.length), 'un palito de canela para descansar en cada tramo');
  }
  // ── Jugarla ──
  const many = (opt, tries = 1) => {
    const o = { won: 0, falls: 0, t: 0, slip: 0, hang: 0 };
    for (const q of seeds) {
      const [w, s] = mk(q);
      const bot = climber(w, { ...opt, seed: q });
      const ev = [];
      for (let i = 0; i < tries; i++) {
        ev.push(...run(w, s, bot).ev);
        if (s.phase !== 'broken') break;
        if (i < tries - 1) C.respawnClimb(s, w);
      }
      o.won += s.phase === 'summit';
      if (s.phase !== 'summit') log.push(`     semilla ${q}: ${s.phase} h ${s.h.toFixed(3)}`);
      o.falls += s.falls;
      o.t += s.frame / 60;
      o.hang += ev.filter((e) => e.type === 'hang').length / seeds.length;
      o.slip += ev.filter((e) => e.type === 'slip').length === 1;
    }
    for (const k of ['won', 'falls', 't']) o[k] /= seeds.length;
    return o;
  };
  const show = (o) => `${(o.won * 100).toFixed(0)} % llega, ${o.falls.toFixed(1)} caídas, ${o.hang.toFixed(1)} sustos, ${o.t.toFixed(0)} s`;
  const good = many({ late: 8, rest: 0.98 }, 3);
  ok(good.won === 1 && good.falls < 2, `el que juega bien llega (${show(good)})`);
  ok(good.t > 30 && good.t < 90, 'y no es un trámite');
  ok(good.slip === seeds.length, 'resbala una sola vez');
  const rushed = many({ rest: 0, dodge: false });
  ok(rushed.hang > good.hang + 0.5, `apurarse sin descansar ni mirar arriba se paga (${show(rushed)})`);
  const fast = many({ late: 8, rest: 0.98, leap: 0.4 }, 3);
  ok(fast.t < good.t, `los saltos (ESPACIO) son el atajo (${show(fast)})`);
  const novice = many({ late: 40, dodge: false, rest: 0.6, save: 0.5 }, 6);
  ok(novice.won >= 0.9 && novice.falls > good.falls, `el que recién aprende también llega, cayéndose (${show(novice)})`);
  // ── La cima: la mano toca el borde y el cuerpo queda abajo. ──
  {
    const [w, s] = mk();
    const r = run(w, calm(s), climber(w));
    ok(s.phase === 'summit' && Math.abs(s.h + K.hand - topY) < 1e-6 && r.high < topY - 0.05, `la cima empieza con la mano en el borde (pies a ${((topY - s.h) * 100).toFixed(1)} cm de arriba)`);
  }
  // ── Las presas ──
  {
    const [w, s] = mk();
    const i = w.holds.findIndex((k) => k.kind === 'arandano');
    on(w, calm(s), i);
    s.loose[i] = 0;
    const r = run(w, s, () => ({ lr: 0 }), 100, (q) => q.falls > 0);
    ok(r.n('gone') === 1 && r.n('fall') === 1, 'el arándano se suelta y te caés');
    const [w2, s2] = mk();
    const b = w2.main.find((k) => w2.holds[k].kind === 'banana');
    on(w2, calm(s2), w2.main[w2.main.indexOf(b) - 1]);
    s2.mv = { t: 14, n: 15, a0: s2.a, h0: s2.h, to: b, from: s2.on, air: false };
    const h0 = w2.holds[b].h - K.hand;
    const r2 = run(w2, s2, () => ({ lr: 0 }), 40);
    ok(r2.n('bounce') === 1 && r2.high > h0 + 0.1, `la banana te tira para arriba (${((r2.high - h0) * 100).toFixed(0)} cm)`);
    const [w3, s3] = mk();
    on(w3, calm(s3), w3.holds.findIndex((k) => k.kind === 'palito'));
    s3.grip = 0.4;
    run(w3, s3, () => ({ lr: 0 }), 60);
    ok(s3.grip > 0.8, 'del palito se cuelga y descansa');
  }
  // ── Sin agarre ──
  {
    const [w, s] = mk();
    const i = w.main.find((k, n) => n > 8 && w.holds[k].kind === 'almendra');
    on(w, calm(s), i);
    s.grip = 0.001;
    const r = run(w, s, (q) => ({ lr: 0, jump: q.phase === 'hang' && q.frame % 6 === 0 }), 60);
    ok(r.n('hang') === 1 && r.n('saved') === 1, 'sin agarre cuelga; ESPACIO ESPACIO ESPACIO lo salva');
    const [w2, s2] = mk();
    on(w2, calm(s2), i);
    s2.grip = 0.001;
    const r2 = run(w2, s2, (q) => ({ lr: 0, jump: q.phase === 'fall' && q.t % 5 === 0 }), 60 * 6, (q) => q.falls && q.phase === 'climb' && !q.mv);
    ok(r2.n('fall') === 1 && r2.n('catch') === 1 && s2.on >= 0, 'cayendo, ESPACIO se agarra de la primera que pasa');
    const [w3, s3] = mk();
    s3.check = w3.holds.findIndex((k) => k.kind === 'palito');
    on(w3, calm(s3), i);
    s3.grip = 0.001;
    run(w3, s3, () => ({ lr: 0 }), 60 * 9);
    ok(s3.phase === 'broken', 'sin hacer nada se rompe contra la mesa');
    C.respawnClimb(s3, w3);
    ok(s3.phase === 'climb' && w3.holds[s3.on].kind === 'palito' && s3.grip === 1, 'vuelve colgado del último palito');
  }
  // ── El resbalón ──
  {
    const slip = () => {
      const [w, s] = mk();
      const r = run(w, calm(s), climber(w), 60 * 200, (q) => q.phase === 'slip');
      return [w, s, r];
    };
    const [w, s] = slip();
    const from = s.h, i = s.on;
    ok(w.holds[i].h / topY >= 0.75 && w.holds[i].h / topY < 0.8, `patina al 75 % (${((w.holds[i].h / topY) * 100).toFixed(0)} %)`);
    let n = 0, jump = 0, low = s.h, h = s.h;
    while (s.phase === 'slip' && n++ < 1000) { C.stepClimb(s, w, { lr: 0 }); jump = Math.max(jump, Math.abs(s.h - h)); h = s.h; low = Math.min(low, h); }
    ok(n === C.SLIP_END && jump < 0.013 && from - low > 0.1, `la escena dura ${n} cuadros, cae ${((from - low) * 100).toFixed(0)} cm y la altura no salta (${jump.toFixed(4)})`);
    ok(s.on === i && s.h === from && s.grip === 1, 'y sigue desde ahí mismo, con el agarre lleno');
    const [w2, s2] = slip();
    for (let k = 0; k < 40; k++) C.stepClimb(s2, w2, { lr: 0 });
    C.stepClimb(s2, w2, { lr: 0, jump: true });
    ok(s2.phase === 'climb' && Math.abs(s2.h - (w2.holds[s2.on].h - K.hand)) < 1e-9, 'ESPACIO la saltea');
  }
  // ── Lo que cae ──
  {
    const [w] = mk();
    const at = () => { const s = calm(C.createClimb(w, 0.4)); on(w, s, w.main.find((i, n) => n > 4 && ['almendra', 'palito'].includes(w.holds[i].kind) && C.best(on(w, C.createClimb(w, 0.4), i), w, 1, 0, K.reach) >= 0)); s.drops.push({ kind: 'almond', a: s.a, h: s.h + 0.25, warn: 40, vy: 0, done: false }); return s; };
    const a = at(), b = at();
    const r1 = run(w, a, () => ({ lr: 0 }), 200), r2 = run(w, b, (q, i) => ({ lr: i < 2 ? 1 : 0 }), 200);
    ok(r1.n('dropHit') === 1 && r1.n('fall') === 0 && r2.n('dropHit') === 0, 'quieto pega (y no tira); corriéndose, no');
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
