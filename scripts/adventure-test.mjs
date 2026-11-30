// Aventura (motor puro, sin navegador): la mano avisa con la sombra antes de bajar, agarra al que se queda quieto, el que
// aprieta rápido se escapa, a la tercera te comen; las cosas de la mesa no se atraviesan, lo bajo se sube de un salto, la torta
// se trepa; fuera de la mesa te caés; los confites te llevan puesto; cada cantidad de piernas se mueve distinto; la misión
// (llegar, agarrar la vela, volver) se cumple en orden. Determinista. Uso: node scripts/adventure-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { ADV, createAdventure, stepAdventure, groundAt } = await server.ssrLoadModule('/src/adventure/engine.ts');
  const base = () => ({
    id: 't', start: { x: 0, z: 0, heading: 0 }, bounds: { x0: -1, x1: 1, z0: -1, z1: 0.3 },
    plats: [
      { x: 0, z: -0.3, r: 0.05, top: 0.1 }, // vaso alto: no se sube
      { x: 0.4, z: 0, r: 0.04, top: 0.016 }, // servilletas: de un salto
      { x: -0.5, z: -0.5, r: 0.12, top: 0.08, climb: true }, // piso 1 de la torta
      { x: -0.5, z: -0.5, r: 0.07, top: 0.15, climb: true }, // piso 2
    ],
    lanes: [], puddles: [], steps: [{ kind: 'goto', id: 'lejos', x: 0.9, z: -0.9, r: 0.02 }], seed: 7,
  });
  const run = (mi, bot, max = 60 * 60, legs = 2, prep) => {
    const s = createAdventure(mi, legs);
    prep?.(s);
    const ev = [];
    for (let i = 0; i < max && s.phase !== 'won' && s.phase !== 'lost'; i++) {
      stepAdventure(s, mi, bot(s, i));
      for (const e of s.events) ev.push([s.frame, e.type, e.id]);
    }
    return { s, ev };
  };
  const idle = { turn: 0, move: 0 };
  const noHand = (s) => { s.hand.t = -1e9; };

  // La mano: avisa 1 s antes, agarra al quieto; sin forcejear te comen; forcejeando te escapás dos veces.
  const still = run(base(), () => idle);
  const warn = still.ev.find((e) => e[1] === 'warn'), slam = still.ev.find((e) => e[1] === 'slam');
  ok(warn && slam && slam[0] - warn[0] >= 60 * ADV.hand.warn, `la sombra avisa ${ADV.hand.warn} s antes de bajar`);
  ok(still.s.phase === 'lost' && still.s.grabs === 1, `quieto y sin forcejear: te comen (${still.s.phase})`);
  const mash = run(base(), (s, i) => ({ ...idle, mash: s.phase === 'grabbed' && i % 6 === 0 }));
  ok(mash.ev.filter((e) => e[1] === 'escape').length === 2 && mash.s.grabs === 3 && mash.s.phase === 'lost', 'forcejeando se escapa 2 veces y a la tercera lo comen');

  // Avanza hacia −z: el vaso alto (10 cm) lo frena.
  const cup = run(base(), () => ({ turn: 0, move: 1 }), 120, 2, noHand);
  ok(cup.s.z > -0.3 + 0.05 && cup.s.y === 0, `el vaso alto no se atraviesa ni se sube (z ${cup.s.z.toFixed(3)})`);
  // Las servilletas (1,6 cm) se suben de un salto.
  const nap = run(base(), (s, i) => ({ turn: 0, move: i < 30 ? 1 : 0, jump: i === 20 }), 70, 2, (s) => { noHand(s); s.x = 0.4; s.z = 0.12; });
  ok(Math.abs(nap.s.y - 0.016) < 1e-6, `salta arriba de las servilletas (y ${nap.s.y.toFixed(3)})`);
  // La torta se trepa (dos pisos) manteniendo ↑ contra la crema.
  const climb = run(base(), (s) => ({ turn: 0, move: s.y >= 0.15 ? 0 : 1 }), 60 * 8, 2, (s) => { noHand(s); s.x = -0.5; s.z = -0.5 + 0.2; });
  ok(climb.ev.filter((e) => e[1] === 'top').length >= 2 && Math.abs(climb.s.y - 0.15) < 1e-6, `trepa los dos pisos de la torta (y ${climb.s.y.toFixed(3)})`);
  ok(groundAt(base(), -0.5, -0.5, 0.2) === 0.15 && groundAt(base(), 2, 0, 0) === -Infinity, 'piso: la torta arriba, nada fuera de la mesa');
  // Fuera de la mesa: se cae y se terminó (hay que empezar de nuevo).
  const fall = run(base(), () => ({ turn: 0, move: -1 }), 180, 2, noHand);
  ok(fall.ev.some((e) => e[1] === 'fall') && fall.s.phase === 'lost', `se cae por el borde y pierde (${fall.s.phase})`);
  // La mano que barre: avisa, pasa a ras de la mesa y revolea al que no salta.
  const sw = run({ ...base(), plats: [] }, () => idle, 60 * 30, 2, (s) => { noHand(s); s.sweep.t = -1; });
  ok(sw.ev.some((e) => e[1] === 'sweepWarn') && sw.ev.some((e) => e[1] === 'swept'), 'la mano que barre lo revolea si no salta');
  const swj = run({ ...base(), plats: [] }, (s) => ({ ...idle, jump: s.sweep.phase === 'go' && Math.abs(s.sweep.x - s.x) < 0.12 }), 60 * 3, 2, (s) => { noHand(s); s.sweep.t = -1; });
  ok(!swj.ev.some((e) => e[1] === 'swept'), 'saltándola, pasa por abajo');
  // Charco de gaseosa: pegajoso.
  const slow = (pud) => run({ ...base(), plats: [], puddles: pud }, () => ({ turn: 0, move: 1 }), 30, 2, noHand).s.z;
  ok(Math.abs(slow([{ x: 0, z: 0, r: 0.5 }])) < Math.abs(slow([])) * 0.6, 'el charco te hace lento');
  // Un confite lo lleva puesto; saltando por arriba no.
  const lane = { ...base(), plats: [], lanes: [{ z: 0, x0: -1, x1: 1 }] };
  const hit = run(lane, () => idle, 60 * 12, 2, (s) => { noHand(s); s.nextConfite = 1; });
  ok(hit.ev.some((e) => e[1] === 'bump'), 'un confite lo lleva puesto');
  // Las piernas: dos camina rápido, una avanza a saltitos, sin piernas se arrastra lento.
  const dist = (legs) => { const r = run(base(), () => ({ turn: 0, move: -1 }), 40, legs, (s) => { noHand(s); s.heading = Math.PI; }); return { d: Math.abs(r.s.z), hops: r.ev.filter((e) => e[1] === 'hop').length }; };
  const [l0, l1, l2] = [dist(0), dist(1), dist(2)];
  ok(l2.d > l0.d * 2 && l1.hops >= 2 && l2.hops === 0, `dos piernas ${l2.d.toFixed(3)} m, una pierna a saltitos (${l1.hops}), sin piernas ${l0.d.toFixed(3)} m`);
  // Misión en orden: llegar y agarrar.
  const mi = { ...base(), plats: [], steps: [{ kind: 'goto', id: 'a', x: 0, z: -0.2, r: 0.03 }, { kind: 'take', id: 'b', x: 0, z: -0.4, r: 0.03, y: 0 }] };
  const ms = run(mi, () => ({ turn: 0, move: 1 }), 60 * 4, 2, noHand);
  ok(ms.s.phase === 'won' && ms.s.carrying && ms.ev.filter((e) => e[1] === 'step').map((e) => e[2]).join() === 'a,b', `pasos en orden (${ms.s.phase})`);
  // Determinista.
  const a = run(base(), (s, i) => ({ turn: i % 90 < 30 ? 1 : 0, move: 1, mash: s.phase === 'grabbed' }), 60 * 30);
  const b = run(base(), (s, i) => ({ turn: i % 90 < 30 ? 1 : 0, move: 1, mash: s.phase === 'grabbed' }), 60 * 30);
  ok(a.s.frame === b.s.frame && a.s.x === b.s.x && a.s.lives === b.s.lives, 'mismo resultado con las mismas entradas');
} finally {
  await server.close();
}
console.log(`aventura: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
