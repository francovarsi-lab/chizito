// Escalada y esquí (motor puro, sin navegador): sube y descansa en los bordes, sin agarre resbala al borde de abajo, las gotas de
// yogur gastan más, el alero no se pasa salvo por la grieta, la duda pasa una vez y devuelve el agarre, los arándanos pegan si
// no te corrés, llega a la cima; el esquí baja hasta abajo, saltar esquiva frutas, tres golpes seguidos te tiran del río.
// Uso: node scripts/climb-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const C = await server.ssrLoadModule('/src/adventure/climb.ts');
  const tiers = Array.from({ length: 15 }, (_, k) => ({ x: 0, z: 0, r: 0.244 - k * 0.0098, y0: 0.006 + k * 0.094, top: 0.006 + (k + 1) * 0.094 }));
  const world = (o = {}) => ({ tiers, drips: [], eave: { tier: 10, crack: 1.5, gap: 0.2 }, seed: 3, ...o });
  let maxH = 0;
  const run = (w, s, bot, max) => {
    const ev = [];
    maxH = 0;
    for (let i = 0; i < max; i++) {
      C.stepClimb(s, w, bot(s, i));
      maxH = Math.max(maxH, s.h);
      for (const e of s.events) ev.push(e.type);
      if (s.phase === 'summit') break;
    }
    return ev;
  };
  const noBerries = (s) => (s.nextBerry = 1e9);
  // Sube del todo apretando ↑, sin arándanos: se para en cada borde y necesita volver a apretar (sigue apretando: sigue subiendo).
  {
    const w = world();
    const s = C.createClimb(w, 0);
    noBerries(s);
    let rest = 0;
    const ev = run(w, s, (s) => {
      if (s.ledge && s.grip < 0.95 && rest++ < 200) return { lr: 0, ud: 0 };
      if (!s.ledge) rest = 0;
      return { lr: 0, ud: 1 };
    }, 60 * 60);
    const firstSlip = ev.indexOf('slip');
    ok(ev.includes('ledge') && !ev.includes('summit') && (firstSlip < 0 || firstSlip > ev.indexOf('doubt')), 'sube descansando en los bordes y no resbala antes del alero');
    ok(maxH <= tiers[10].top - C.CLIMB.eaveHead + 1e-9 && maxH > tiers[9].top, `el alero frena (máx. ${maxH.toFixed(3)})`);
    ok(ev.includes('doubt') && ev.includes('resolve'), 'la duda pasa y se resuelve');
  }
  // Sin descansar se queda sin agarre y resbala al borde de abajo (no a la mesa).
  {
    const w = world();
    const s = C.createClimb(w, 0);
    noBerries(s);
    s.h = tiers[4].top;
    const ev = run(w, s, (s) => ({ lr: s.phase === 'climb' && !s.ledge ? 1 : s.ledge ? 0.5 : 0, ud: s.ledge ? 0.2 : 0 }), 60 * 30);
    ok(ev.includes('slip') && ev.includes('caught'), 'sin agarre resbala y se ataja');
    ok(s.h > 0.05, `resbala hasta un borde, no a la mesa (h ${s.h.toFixed(3)})`);
  }
  // En el borde recarga el agarre.
  {
    const w = world();
    const s = C.createClimb(w, 0);
    noBerries(s);
    s.h = tiers[3].top;
    s.grip = 0.2;
    run(w, s, () => ({ lr: 0, ud: 0 }), 120);
    ok(s.grip > 0.9, `en el borde recarga (${s.grip.toFixed(2)})`);
  }
  // Gotas de yogur: colgado quieto sobre una gota gasta 3 veces más.
  {
    const w0 = world();
    const w1 = world({ drips: [{ tier: 5, a: 0 }] });
    const a = C.createClimb(w0, 0), b = C.createClimb(w1, 0);
    for (const s of [a, b]) { noBerries(s); s.h = tiers[5].top - 0.02; }
    run(w0, a, () => ({ lr: 0, ud: 0 }), 60);
    run(w1, b, () => ({ lr: 0, ud: 0 }), 60);
    ok(1 - b.grip > 2.5 * (1 - a.grip), `la gota resbala (${(1 - a.grip).toFixed(3)} vs ${(1 - b.grip).toFixed(3)})`);
  }
  // Por la grieta se pasa el alero y llega a la cima (con descansos).
  {
    const w = world();
    const s = C.createClimb(w, 1.5);
    noBerries(s);
    s.doubted = true;
    let rest = 0;
    const ev = run(w, s, (s) => {
      if (s.ledge && s.grip < 0.95 && rest++ < 200) return { lr: 0, ud: 0 };
      if (!s.ledge) rest = 0;
      return { lr: 0, ud: 1 };
    }, 60 * 120);
    ok(s.phase === 'summit' && ev.includes('crack'), `por la grieta llega a la cima (fase ${s.phase}, h ${s.h.toFixed(3)})`);
  }
  // Arándanos: quieto debajo, pega; corriéndose, no.
  {
    const w = world();
    const still = C.createClimb(w, 0);
    still.h = tiers[2].top;
    still.nextBerry = 1;
    still.rng = 5;
    let hit = 0;
    for (let i = 0; i < 400; i++) { C.stepClimb(still, w, { lr: 0, ud: 0 }); if (still.events.some((e) => e.type === 'berryHit')) hit++; if (i === 2) still.nextBerry = 1e9; }
    const dodge = C.createClimb(w, 0);
    dodge.h = tiers[2].top;
    dodge.nextBerry = 1;
    dodge.rng = 5;
    let hit2 = 0;
    for (let i = 0; i < 400; i++) { C.stepClimb(dodge, w, { lr: i > 3 && i < 50 ? 1 : 0, ud: 0 }); if (dodge.events.some((e) => e.type === 'berryHit')) hit2++; if (i === 2) dodge.nextBerry = 1e9; }
    ok(hit2 === 0, `corriéndose no pega (${hit2})`);
    ok(still.berries.length === 1, 'cayó un arándano');
    ok(hit === (Math.abs(still.berries[0].a - still.a) < 0.05 ? 1 : 0), `quieto pega si cae encima (${hit})`);
  }
  // Determinista.
  {
    const w = world();
    const bot = (s, i) => ({ lr: Math.sin(i * 0.01), ud: s.ledge && s.grip < 0.9 ? 0 : 1 });
    const a = C.createClimb(w, 0.3), b = C.createClimb(w, 0.3);
    run(w, a, bot, 3000);
    run(w, b, bot, 3000);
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
