// Aventura A1 (motor puro, sin navegador): la mano avisa con la sombra antes de bajar, agarra al que se queda quieto, el que
// aprieta rápido se escapa, a la tercera te comen, los recipientes no se atraviesan y llegar a la torta gana. Determinista.
// Uso: node scripts/adventure-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { ADV, createAdventure, stepAdventure } = await server.ssrLoadModule('/src/adventure/engine.ts');
  const mi = { id: 't', title: '', goalText: '', start: { x: -0.7, z: 0.1 }, goal: { x: 0.34, z: -0.78, r: 0.11 }, bounds: { x0: -0.92, x1: 0.92, z0: -1.17, z1: 0.27 }, obstacles: [{ x: -0.5, z: 0.1, r: 0.05 }], seed: 7 };
  const run = (bot, max = 60 * 120) => {
    const s = createAdventure(mi);
    const ev = [];
    for (let i = 0; i < max && s.phase !== 'won' && s.phase !== 'lost'; i++) {
      stepAdventure(s, mi, bot(s, i));
      for (const e of s.events) ev.push([s.frame, e.type, s.hand.phase]);
    }
    return { s, ev };
  };
  // Quieto: la mano avisa, baja y lo agarra; sin forcejear, te comen.
  const still = run(() => ({ x: 0, z: 0 }));
  const warn = still.ev.find((e) => e[1] === 'warn'), slam = still.ev.find((e) => e[1] === 'slam');
  ok(warn && slam && slam[0] - warn[0] >= 60 * ADV.hand.warn, `la sombra avisa ${ADV.hand.warn} s antes de bajar (${warn?.[0]} → ${slam?.[0]})`);
  ok(still.s.phase === 'lost' && still.s.grabs === 1, `quieto y sin forcejear: te comen (${still.s.phase}, ${still.s.grabs})`);
  // Quieto pero forcejeando: se escapa dos veces y a la tercera lo comen.
  const mash = run((s, i) => ({ x: 0, z: 0, mash: s.phase === 'grabbed' && i % 6 === 0 }));
  ok(mash.ev.filter((e) => e[1] === 'escape').length === 2 && mash.s.phase === 'lost' && mash.s.grabs === 3, `forcejeando se escapa 2 veces y a la tercera lo comen (${mash.s.grabs} agarres)`);
  // Caminando hacia la derecha choca con el recipiente y no lo atraviesa.
  const wall = run(() => ({ x: 1, z: 0 }), 60);
  ok(wall.s.x <= -0.5 - 0.05 - ADV.radius + 1e-6 || Math.hypot(wall.s.x + 0.5, wall.s.z - 0.1) >= 0.05 + ADV.radius - 1e-6, `el recipiente no se atraviesa (x ${wall.s.x.toFixed(3)})`);
  // El que esquiva (al ver la sombra se corre de costado) y va hacia la torta, llega.
  const dodge = (s) => {
    const h = s.hand;
    const dx = mi.goal.x - s.x, dz = mi.goal.z - s.z;
    let x = Math.sign(dx), z = Math.sign(dz);
    if ((h.phase === 'warn' || h.phase === 'down') && Math.hypot(s.x - h.x, s.z - h.z) < 0.12) { x = s.x > h.x ? 1 : -1; z = s.z > h.z ? 1 : -1; }
    if (Math.abs(s.z + 0.1 - 0.1) < 0.08 && s.x < -0.44) z = -1; // rodea el recipiente
    return { x, z, mash: s.phase === 'grabbed' };
  };
  const pro = run(dodge);
  ok(pro.s.phase === 'won', `esquivando llega a la torta (${pro.s.phase}, ${(pro.s.frame / 60).toFixed(1)} s, ${pro.s.grabs} agarres)`);
  // Derecho a la torta sin esquivar: la mano apunta adelante de donde va, lo agarra alguna vez.
  const straight = run((s) => ({ x: Math.sign(mi.goal.x - s.x), z: Math.sign(mi.goal.z - s.z), mash: s.phase === 'grabbed' }));
  ok(straight.s.grabs >= 1, `yendo derecho sin esquivar lo agarran (${straight.s.grabs}, ${straight.s.phase})`);
  // Determinista.
  const again = run(dodge);
  ok(again.s.frame === pro.s.frame && again.s.x === pro.s.x, 'mismo resultado con las mismas entradas');
  // Saltar no saca de la mesa y vuelve a apoyar.
  const jump = run((s, i) => ({ x: 0, z: 0, jump: i === 5 }), 60);
  ok(jump.ev.some((e) => e[1] === 'land') && jump.s.y === 0, 'salta y vuelve a la mesa');
} finally {
  await server.close();
}
console.log(`aventura: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
