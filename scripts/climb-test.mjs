// Escalada y esquí (motor puro, sin navegador): trepa alternando manos con ritmo y descansa en los bordes, la misma mano no
// sube, sin agarre cuelga y alternar lo salva, si no se cae y se ataja en un borde o se rompe contra la mesa, viento arriba, las
// gotas de yogur gastan más, la duda pasa una vez, lo que cae pega si no te corrés, llega a la cima; el esquí baja hasta abajo, saltar esquiva frutas, tres golpes seguidos te tiran del río.
// Uso: node scripts/climb-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const C = await server.ssrLoadModule('/src/adventure/climb.ts');
  const tiers = Array.from({ length: 15 }, (_, k) => ({ x: 0, z: 0, r: 0.244 - k * 0.0098, y0: 0.006 + k * 0.094, top: 0.006 + (k + 1) * 0.094 }));
  const world = (o = {}) => ({ tiers, drips: [], seed: 3, ...o });
  const top = tiers[14].top;
  const run = (w, s, bot, max) => {
    const ev = [];
    for (let i = 0; i < max; i++) {
      C.stepClimb(s, w, bot(s, i));
      for (const e of s.events) ev.push(e.type);
      if (s.phase === 'summit' || s.phase === 'broken') break;
    }
    return ev;
  };
  const calm = (s) => { s.nextDrop = 1e9; s.nextGust = 1e9; };
  // Bot que trepa con ritmo (alterna Q W cada tirón) y descansa en los bordes.
  const climber = (gap = 2) => {
    let hand = 1, wait = 0, rest = 0;
    return (s) => {
      if (s.phase === 'hang') return { lr: 0, hand: (hand = -hand) };
      if (s.ledge && s.grip < 0.95 && rest++ < 200) return { lr: 0 };
      if (!s.ledge) rest = 0;
      if (s.reach > 0) return { lr: 0 };
      if (wait++ < gap) return { lr: 0 };
      wait = 0;
      return { lr: 0, hand: (hand = -hand) };
    };
  };
  // Alternando con ritmo y descansando llega a la cima, pasa la duda (sin obstáculo) y no se queda sin agarre.
  {
    const w = world();
    const s = C.createClimb(w, 0);
    calm(s);
    const ev = run(w, s, climber(), 60 * 200);
    ok(s.phase === 'summit', `llega a la cima (fase ${s.phase}, h ${s.h.toFixed(3)})`);
    ok(ev.includes('doubt') && ev.includes('resolve'), 'la duda pasa y se resuelve');
    ok(!ev.includes('hang'), 'con ritmo y descansos no se queda sin agarre');
    ok(ev.includes('rhythm') && ev.includes('ledge'), 'marca ritmo y descansa en los bordes');
  }
  // ↑ mantenida trepa sola; la misma mano dos veces también sube.
  {
    const w = world();
    const s = C.createClimb(w, 0);
    calm(s);
    s.h = tiers[3].top;
    let ev = run(w, s, () => ({ lr: 0, hand: 0 }), 120);
    ok(s.h === tiers[3].top, 'sin manos no sube');
    const h1 = s.h;
    ev = run(w, s, (s, i) => ({ lr: 0, hand: i % 20 === 0 ? 1 : 0 }), 120);
    ok(!ev.includes('fumble') && s.h > h1 + C.CLIMB.pull * 3, 'la misma mano también sube (sin castigo)');
    const s4 = C.createClimb(w, 0);
    calm(s4);
    run(w, s4, () => ({ lr: 0, up: true }), 60 * 6);
    ok(s4.h > tiers[2].top && s4.phase !== 'hang', `con ↑ mantenida trepa sola (h ${s4.h.toFixed(3)} en 6 s)`);
  }
  // Con ritmo gasta menos agarre por tirón que sin ritmo.
  {
    const w = world();
    const a = C.createClimb(w, 0), b = C.createClimb(w, 0);
    for (const s of [a, b]) { calm(s); s.h = tiers[2].top + 0.001; s.ledge = false; }
    run(w, a, climber(2), 60 * 3);
    run(w, b, climber(40), 60 * 3);
    const perA = (1 - a.grip) / (a.h - tiers[2].top), perB = (1 - b.grip) / (b.h - tiers[2].top);
    ok(perA < perB, `con ritmo gasta menos por metro (${perA.toFixed(2)} vs ${perB.toFixed(2)})`);
  }
  // Sin agarre: cuelga de una mano; alternar rápido lo salva.
  {
    const w = world();
    const s = C.createClimb(w, 0);
    calm(s);
    s.h = tiers[6].top - 0.03;
    s.ledge = false;
    s.grip = 0.001;
    let k = 1;
    const ev = run(w, s, (s, i) => ({ lr: 0, hand: s.phase === 'hang' && i % 6 === 0 ? (k = -k) : 0 }), 120);
    ok(ev.includes('hang') && ev.includes('saved') && s.phase === 'climb', 'colgando, Q W alternadas lo salvan');
  }
  // Si no reacciona se cae; Q o W al pasar un borde lo ataja; sin tocar nada llega a la mesa y se rompe.
  {
    const w = world();
    const s = C.createClimb(w, 0);
    calm(s);
    s.h = tiers[6].top - 0.03;
    s.ledge = false;
    s.grip = 0.001;
    let grab = false;
    const ev = run(w, s, (s) => {
      if (s.events.some((e) => e.type === 'grabNow')) grab = true;
      const g = grab && s.phase === 'fall';
      grab = false;
      return { lr: 0, hand: g ? 1 : 0 };
    }, 60 * 10);
    ok(ev.includes('fall') && ev.includes('catch') && Math.abs(s.h - tiers[5].top) < 1e-9, `se cae y se ataja en el borde de abajo (h ${s.h.toFixed(3)})`);
    const s2 = C.createClimb(w, 0);
    calm(s2);
    s2.h = tiers[0].top - 0.01;
    s2.ledge = false;
    s2.grip = 0.001;
    const ev2 = run(w, s2, () => ({ lr: 0 }), 60 * 10);
    ok(ev2.includes('smash') && s2.phase === 'broken', 'cayendo del primer piso se rompe contra la mesa');
    C.respawnClimb(s2);
    ok(s2.phase === 'climb' && s2.h === 0 && s2.grip === 1, 'vuelve a empezar desde abajo');
    // Manotear todo el tiempo no sirve (a destiempo bloquea).
    const s3 = C.createClimb(w, 0);
    calm(s3);
    s3.h = tiers[6].top - 0.03; s3.ledge = false; s3.grip = 0.001;
    run(w, s3, () => ({ lr: 0 }), 60 * 10);
    ok(Math.abs(s3.h - tiers[5].top) < 1e-9 && s3.phase === 'climb', `sin apretar nada se agarra solo en el borde de abajo (h ${s3.h.toFixed(3)})`);
  }
  // En el borde recarga el agarre.
  {
    const w = world();
    const s = C.createClimb(w, 0);
    calm(s);
    s.h = tiers[3].top;
    s.grip = 0.2;
    run(w, s, () => ({ lr: 0 }), 120);
    ok(s.grip > 0.9, `en el borde recarga (${s.grip.toFixed(2)})`);
  }
  // Gotas de yogur: colgado quieto sobre una gota gasta el doble.
  {
    const w0 = world();
    const w1 = world({ drips: [{ tier: 5, a: 0 }] });
    const a = C.createClimb(w0, 0), b = C.createClimb(w1, 0);
    for (const s of [a, b]) { calm(s); s.h = tiers[5].top - 0.02; s.ledge = false; }
    run(w0, a, () => ({ lr: 0 }), 60);
    run(w1, b, () => ({ lr: 0 }), 60);
    ok(1 - b.grip > 1.8 * (1 - a.grip), `la gota resbala (${(1 - a.grip).toFixed(3)} vs ${(1 - b.grip).toFixed(3)})`);
  }
  // Viento: arriba avisa y sopla; tirar durante la ráfaga lo sopla.
  {
    const w = world();
    const s = C.createClimb(w, 0);
    s.nextDrop = 1e9;
    s.h = tiers[10].top;
    s.nextGust = 1;
    const ev = run(w, s, (s) => ({ lr: 0, hand: s.gust.t > 0 && s.reach === 0 ? (s.next || 1) : 0 }), 300);
    ok(ev.includes('gustWarn') && ev.includes('gust') && ev.includes('blown'), 'la ráfaga avisa, sopla y tumba al que tira');
    const low = C.createClimb(w, 0);
    low.h = tiers[2].top;
    low.nextGust = 1;
    low.nextDrop = 1e9;
    ok(!run(w, low, () => ({ lr: 0 }), 300).includes('gustWarn'), 'abajo no hay viento');
  }
  // Lo que cae: quieto debajo, pega; corriéndose, no.
  {
    const w = world();
    const mk = () => { const s = C.createClimb(w, 0); s.h = tiers[2].top; s.nextDrop = 1; s.nextGust = 1e9; s.rng = 5; return s; };
    const still = mk(), dodge = mk();
    let hit = 0, hit2 = 0;
    for (let i = 0; i < 400; i++) { C.stepClimb(still, w, { lr: 0 }); if (still.events.some((e) => e.type === 'dropHit')) hit++; if (i === 2) still.nextDrop = 1e9; }
    for (let i = 0; i < 400; i++) { C.stepClimb(dodge, w, { lr: i > 3 && i < 50 ? 1 : 0 }); if (dodge.events.some((e) => e.type === 'dropHit')) hit2++; if (i === 2) dodge.nextDrop = 1e9; }
    ok(hit2 === 0, `corriéndose no pega (${hit2})`);
    ok(still.drops.length === 1, 'cayó algo');
    ok(hit === (Math.abs(still.drops[0].a - still.a) < 0.05 ? 1 : 0), `quieto pega si cae encima (${hit})`);
  }
  // Determinista.
  {
    const w = world();
    const a = C.createClimb(w, 0.3), b = C.createClimb(w, 0.3);
    run(w, a, climber(), 3000);
    run(w, b, climber(), 3000);
    ok(a.h === b.h && a.a === b.a && a.grip === b.grip, 'determinista');
  }
  // ── Esquí ──
  const sw = (fruits = []) => ({ tiers, turns: 6, width: 0.05, fruits, a0: 0 });
  {
    const w = sw();
    const s = C.createSki();
    let n = 0;
    while (s.phase !== 'end' && n++ < 60 * 60) C.stepSki(s, w, { lr: 0, tuck: false, jump: false });
    const t1 = n;
    const s2 = C.createSki();
    n = 0;
    while (s2.phase !== 'end' && n++ < 60 * 60) C.stepSki(s2, w, { lr: 0, tuck: true, jump: false });
    ok(s.phase === 'end', 'el esquí llega abajo');
    ok(n < t1, `agachado baja más rápido (${t1} → ${n} cuadros)`);
    ok(t1 > 60 * 6 && t1 < 60 * 25, `la bajada dura lo justo (${(t1 / 60).toFixed(1)} s)`);
  }
  {
    const fruits = [0.2, 0.4, 0.6].map((u) => ({ u, x: 0, kind: 0 }));
    const s = C.createSki();
    let n = 0;
    while (s.phase !== 'end' && n++ < 60 * 60) C.stepSki(s, sw(fruits), { lr: 0, tuck: false, jump: false });
    ok(s.hits === 3, `por el medio choca las 3 frutas (${s.hits})`);
    const s2 = C.createSki();
    n = 0;
    while (s2.phase !== 'end' && n++ < 60 * 60) C.stepSki(s2, sw(fruits), { lr: n < 40 ? 1 : 0, tuck: false, jump: false });
    ok(s2.hits === 0, `por el costado las esquiva (${s2.hits})`);
    const P = C.skiPath(sw(fruits));
    const s3 = C.createSki();
    n = 0;
    while (s3.phase !== 'end' && n++ < 60 * 60) {
      const next = fruits.find((f) => f.u * P.len > s3.u);
      C.stepSki(s3, sw(fruits), { lr: 0, tuck: false, jump: !!next && next.u * P.len - s3.u < 0.035 });
    }
    ok(s3.hits === 0, `saltando las esquiva (${s3.hits})`);
  }
  {
    const fruits = [0.2, 0.205, 0.21, 0.215].map((u) => ({ u, x: 0, kind: 0 }));
    const s = C.createSki();
    const ev = [];
    let n = 0;
    while (s.phase !== 'end' && n++ < 60 * 60) { C.stepSki(s, sw(fruits), { lr: 0, tuck: false, jump: false }); ev.push(...s.events.map((e) => e.type)); }
    ok(ev.includes('wipe'), 'tres golpes seguidos: se cae del río');
  }
} catch (e) {
  fail++;
  console.log(e);
}
console.log(`escalada: ${pass} OK, ${fail} fallas`);
await server.close();
process.exit(fail ? 1 : 0);
