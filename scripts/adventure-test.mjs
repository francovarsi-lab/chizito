// Aventura (motor puro, sin navegador): el NENE come mirando su plato (ve sólo cerca del plato), levanta la cabeza y barre la
// mesa; si te ve el tiempo suficiente: asco → te agarra → te tira (perdiste). Lo alto que queda en el medio tapa la mirada
// (cubrirse de espaldas a un vaso, esconderse debajo de uno dado vuelta); correr se ve más que caminar; tirar algo de la mesa
// lo distrae. Además: las cosas no se atraviesan, lo bajo se sube de un salto, la torta se trepa, fuera de la mesa te caés,
// los confites te llevan puesto, cada cantidad de piernas se mueve distinto, la misión se cumple en orden. Determinista.
// Uso: node scripts/adventure-test.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { ADV, createAdventure, stepAdventure, groundAt, lineOfSight, kidSees } = await server.ssrLoadModule('/src/adventure/engine.ts');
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
  // El nene parado afuera de la mesa, a la derecha (x 1,3), con los ojos 38 cm arriba de la mesa y el plato al borde.
  const KID = { x: 1.3, z: 0, eye: 0.38, plate: { x: 0.92, z: 0.1 } };
  const withKid = (mi) => ({ ...mi, kid: KID });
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
  /** El nene mirando fijo hacia (x, z) un rato largo (barriendo sin moverse). */
  const stare = (x, z) => (s) => { const y = Math.atan2(z - KID.z, x - KID.x); Object.assign(s.kid, { phase: 'scan', t: 0, dur: 1e9, yaw: y, a0: y, a1: y }); };

  console.log('El nene:');
  // Come, levanta la cabeza (aviso), barre y vuelve a comer. Comiendo no ve lo que está lejos del plato.
  const cyc = run(withKid({ ...base(), plats: [] }), () => idle, 60 * 30);
  const up = cyc.ev.find((e) => e[1] === 'kidUp');
  ok(up && up[0] >= 300, `come al menos 5 s antes de levantar la cabeza (levanta en el ${up?.[0]})`);
  const saw0 = cyc.ev.find((e) => e[1] === 'saw');
  ok(saw0 && saw0[0] > up[0], `a la vista, después de levantar la cabeza te encuentra (cuadro ${saw0?.[0]})`);
  const eatS = createAdventure(withKid(base()), 2);
  ok(kidSees(withKid(base()), eatS) === 0, 'comiendo, no ve al chizito lejos de su plato');
  Object.assign(eatS, { x: 0.85, z: 0.12 });
  ok(kidSees(withKid(base()), eatS) > 0, 'comiendo, ve lo que está al lado de su plato');
  // A la vista y mirándolo: asco → agarra → tira. Perdiste.
  const seen = run(withKid({ ...base(), plats: [] }), () => idle, 60 * 10, 2, stare(0, 0));
  const tl = ['saw', 'grabbed', 'thrown'].map((t) => seen.ev.find((e) => e[1] === t)?.[0]);
  ok(tl.every((f) => f) && tl[0] < tl[1] && tl[1] < tl[2], `te ve → te agarra → te tira (${tl})`);
  ok(seen.s.phase === 'lost' && seen.s.falls === 1, `lo tiraron: perdió (${seen.s.phase})`);
  ok(tl[0] > 60, `quieto tarda en llenar la mirada (lo vio en el cuadro ${tl[0]})`);
  // Correr se ve más que caminar (el medidor se llena más rápido).
  const meterAfter = (inp) => run(withKid({ ...base(), plats: [] }), () => inp, 20, 2, (s) => { stare(0, -0.3)(s); s.heading = Math.PI / 2; s.x = -0.2; s.z = -0.3; }).s.kid.meter;
  const mWalk = meterAfter({ turn: 0, move: 1 }), mRun = meterAfter({ turn: 0, move: 1, run: true }), mStill = meterAfter(idle);
  ok(mRun > mWalk * 1.5 && mWalk > mStill * 1.5, `quieto ${mStill.toFixed(2)} < caminando ${mWalk.toFixed(2)} < corriendo ${mRun.toFixed(2)}`);

  console.log('Taparse:');
  // Línea de visión: un vaso pegado al chizito tapa; el mismo vaso lejos, no (el nene mira desde arriba).
  const cupNear = { ...base(), plats: [{ x: 0.07, z: 0, r: 0.05, top: 0.1 }] };
  const cupFar = { ...base(), plats: [{ x: 0.6, z: 0, r: 0.05, top: 0.1 }] };
  const eye = { x: KID.x, y: KID.eye, z: KID.z }, head = { x: 0, y: 0.05, z: 0 };
  ok(!lineOfSight(cupNear, eye, head) && lineOfSight(cupFar, eye, head), 'el vaso tapa si está pegado, no si está lejos');
  // E al lado de un vaso: se cubre del lado contrario al nene, de espaldas al vaso; mirándolo fijo, no lo ve.
  const cov = withKid({ ...base(), plats: [{ x: 0, z: 0, r: 0.035, top: 0.09 }] });
  const cv = run(cov, (s, i) => ({ ...idle, act: i === 0 }), 60 * 8, 2, (s) => { stare(0, 0)(s); s.x = -0.06; s.z = 0.02; });
  ok(cv.s.cover === 0 && cv.s.x < 0, `se cubre detrás del vaso, del lado contrario al nene (x ${cv.s.x.toFixed(3)})`);
  ok(Math.abs(Math.sin(cv.s.heading) + 1) < 0.01, `de espaldas al vaso (mira hacia −x: rumbo ${cv.s.heading.toFixed(2)})`);
  ok(cv.s.phase === 'play' && cv.s.kid.meter === 0, `cubierto, el nene mirándolo no lo ve (medidor ${cv.s.kid.meter.toFixed(2)})`);
  // Girar cambia el lado por donde espía; avanzar sale.
  const pk = run(cov, (s, i) => ({ turn: i === 3 ? -1 : 0, move: i === 8 ? 1 : 0, act: i === 0 }), 9, 2, (s) => { s.x = -0.06; s.z = 0.02; });
  ok(pk.ev.some((e) => e[1] === 'uncover') && pk.s.cover === -1, 'avanzar lo saca de la cobertura');
  const pk2 = run(cov, (s, i) => ({ turn: i === 12 ? -1 : 0, move: 0, act: i === 0 }), 14, 2, (s) => { s.x = -0.06; s.z = 0.02; });
  ok(pk2.s.peek === -1, 'girar cambia el lado por donde espía');
  // Desde 10 cm va solo hasta el lado contrario al nene (rodeando el vaso), y al salir vuelve a mirar hacia donde iba.
  const far2 = run(cov, (s, i) => ({ ...idle, act: i === 0 || (s.cover === 0 && i === 70) }), 72, 2, (s) => { s.x = 0.09; s.z = 0.07; s.heading = 1.1; });
  ok(far2.ev.some((e) => e[1] === 'cover') && far2.ev.find((e) => e[1] === 'cover')[0] < 40, `de lejos llega caminando a cubrirse (cuadro ${far2.ev.find((e) => e[1] === 'cover')?.[0]})`);
  ok(far2.s.cover === -1 && Math.abs(far2.s.heading - 1.1) < 1e-9, `sale mirando hacia donde iba (rumbo ${far2.s.heading.toFixed(2)})`);
  // Sin brazos no levanta el vaso dado vuelta: se cubre detrás.
  const noArms = (() => { const s = createAdventure(withKid({ ...base(), plats: [{ x: 0, z: -0.06, r: 0.036, top: 0.09, shelter: true }] }), 2, 0); return s; })();
  const shm = withKid({ ...base(), plats: [{ x: 0, z: -0.06, r: 0.036, top: 0.09, shelter: true }] });
  for (let i = 0; i < 40; i++) stepAdventure(noArms, shm, { ...idle, act: i === 2 });
  ok(noArms.hidden === -1 && noArms.cover === 0, `sin brazos no se mete debajo del vaso: se cubre detrás (escondido ${noArms.hidden}, cubierto ${noArms.cover})`);
  // Avisa: entre que levanta la cabeza y empieza a mirar pasa más de un segundo (no ve nada mientras tanto).
  ok(ADV.kid.up >= 60, `levanta la cabeza ${ADV.kid.up} cuadros antes de mirar`);
  // Debajo de un vaso dado vuelta: no lo ve nadie.
  const sh = withKid({ ...base(), plats: [{ x: 0, z: -0.06, r: 0.036, top: 0.09, shelter: true }] });
  const hid = run(sh, (s, i) => ({ ...idle, act: i === 2 }), 60 * 6, 2, stare(0, -0.06));
  ok(hid.s.hidden === 0 && hid.s.phase === 'play' && hid.s.kid.meter === 0, `escondido debajo del vaso no lo ve (${hid.s.phase})`);
  // E otra vez: sale de abajo del vaso (antes el mismo E lo volvía a meter en el mismo paso).
  const out = run(sh, (s, i) => ({ ...idle, act: i === 2 || i === 30 }), 40);
  ok(out.s.hidden === -1 && out.ev.some((e) => e[1] === 'unhide'), `E sale de abajo del vaso (escondido ${out.s.hidden})`);
  // Caminando debajo del vaso, el vaso va con él (no sale).
  const shw = withKid({ ...base(), plats: [{ x: 0, z: -0.06, r: 0.036, top: 0.09, shelter: true, home: { x: 0, z: -0.06 } }] });
  const walk = run(shw, (s, i) => ({ ...idle, act: i === 2, move: i > 5 ? 1 : 0 }), 90);
  ok(walk.s.hidden === 0 && Math.hypot(shw.plats[0].x - 0, shw.plats[0].z + 0.06) > 0.02 && shw.plats[0].x === walk.s.x, `debajo del vaso camina y el vaso va con él (${shw.plats[0].x.toFixed(3)}, ${shw.plats[0].z.toFixed(3)})`);
  // Un vaso que camina se ve: el nene mirando llena el medidor; quieto, no.
  const shs = withKid({ ...base(), plats: [{ x: 0, z: -0.06, r: 0.036, top: 0.09, shelter: true, home: { x: 0, z: -0.06 } }] });
  const mov = run(shs, (s, i) => ({ ...idle, act: i === 2, move: i > 5 ? 1 : 0 }), 60 * 3, 2, stare(0, -0.06));
  ok(mov.s.kid.meter > 0.3 || mov.s.phase === 'caught', `el nene ve el vaso que camina (medidor ${mov.s.kid.meter.toFixed(2)}, ${mov.s.phase})`);
  // Distraer: tirar un vaso de la mesa hace que el nene mire para allá.
  const pe = withKid({ ...base(), bounds: { x0: -1, x1: 1, z0: -0.2, z1: 0.3 }, plats: [{ x: 0, z: -0.1, r: 0.035, top: 0.09, push: true, home: { x: 0, z: -0.1 } }] });
  const pr = run(pe, () => ({ turn: 0, move: pe.plats[0].gone ? 0 : 1 }), 240);
  const look = pr.ev.find((e) => e[1] === 'look');
  ok(pe.plats[0].gone && pr.ev.some((e) => e[1] === 'toppled') && look, 'lo tira de la mesa y el nene mira el ruido');
  ok(Math.abs(pr.s.kid.noise.z + 0.2) < 1e-9, `mira donde cayó (z ${pr.s.kid.noise.z})`);
  ok(createAdventure(pe, 2) && pe.plats[0].z === -0.1 && !pe.plats[0].gone, 'al empezar de nuevo, el vaso vuelve a su lugar');

  console.log('Moverse:');
  // Avanza hacia −z: el vaso alto (10 cm) lo frena.
  const cup = run(base(), () => ({ turn: 0, move: 1 }), 120);
  ok(cup.s.z > -0.3 + 0.05 && cup.s.y === 0, `el vaso alto no se atraviesa ni se sube (z ${cup.s.z.toFixed(3)})`);
  // Las servilletas (1,6 cm) se suben de un salto con carrera (saltando desde el lugar justo).
  const naps = [];
  for (let at = 4; at <= 20; at++) naps.push(run(base(), (s, i) => ({ turn: 0, move: s.y > 0.01 && s.vy === 0 ? 0 : 1, jump: i === at }), 70, 2, (s) => { s.x = 0.4; s.z = 0.12; }).s.y);
  ok(naps.some((y) => Math.abs(y - 0.016) < 1e-6), `saltando con carrera sube a las servilletas (${naps.map((y) => y.toFixed(3)).join(' ')})`);
  // La torta se trepa (dos pisos) manteniendo ↑ contra la crema.
  const climb = run(base(), (s) => ({ turn: 0, move: s.y >= 0.15 ? 0 : 1 }), 60 * 8, 2, (s) => { s.x = -0.5; s.z = -0.5 + 0.2; });
  ok(climb.ev.filter((e) => e[1] === 'top').length >= 2 && Math.abs(climb.s.y - 0.15) < 1e-6, `trepa los dos pisos de la torta (y ${climb.s.y.toFixed(3)})`);
  ok(groundAt(base(), -0.5, -0.5, 0.2) === 0.15 && groundAt(base(), 2, 0, 0) === -Infinity, 'piso: la torta arriba, nada fuera de la mesa');
  // Fuera de la mesa: se cae y se terminó.
  const fall = run(base(), () => ({ turn: 0, move: -1 }), 360);
  ok(fall.ev.some((e) => e[1] === 'fall') && fall.s.phase === 'lost', `se cae por el borde y pierde (${fall.s.phase})`);
  // Empujar: un vaso parado se corre caminando contra él.
  const pm = { ...base(), plats: [{ x: 0, z: -0.1, r: 0.035, top: 0.09, push: true, home: { x: 0, z: -0.1 } }] };
  run(pm, () => ({ turn: 0, move: 1 }), 120);
  ok(pm.plats[0].z < -0.15, `empuja el vaso (z ${pm.plats[0].z.toFixed(3)})`);
  // Salto con lógica: primero se agacha, despega después.
  const jp = run({ ...base(), plats: [] }, (s, i) => ({ turn: 0, move: 0, jump: i === 0 }), 30);
  const j0 = jp.ev.find((e) => e[1] === 'jump');
  ok(j0 && j0[0] >= ADV.squat[2], `se agacha ${ADV.squat[2]} cuadros antes de despegar (salta en el ${j0?.[0]})`);
  // Flechas según la cámara (`aim`): se da vuelta rápido hacia ahí y camina.
  const aimR = run({ ...base(), plats: [] }, () => ({ turn: 0, move: 0, aim: Math.PI / 2 }), 60);
  ok(aimR.s.x > 0.1 && Math.abs(aimR.s.heading - Math.PI / 2) < 1e-6 && Math.abs(aimR.s.z) < 0.01, `con aim hacia +x camina para allá (x ${aimR.s.x.toFixed(3)}, z ${aimR.s.z.toFixed(3)})`);
  // Correr es más rápido que caminar.
  const far = (run_) => Math.abs(run({ ...base(), plats: [] }, () => ({ turn: 0, move: 1, run: run_ }), 40).s.z);
  ok(far(true) > far(false) * 1.3, `corriendo llega más lejos (${far(true).toFixed(3)} contra ${far(false).toFixed(3)} m)`);
  // Charco de gaseosa: pegajoso.
  const slow = (pud) => run({ ...base(), plats: [], puddles: pud }, () => ({ turn: 0, move: 1 }), 30).s.z;
  ok(Math.abs(slow([{ x: 0, z: 0, r: 0.5 }])) < Math.abs(slow([])) * 0.6, 'el charco te hace lento');
  // Un confite lo lleva puesto.
  const lane = { ...base(), plats: [], lanes: [{ z: 0, x0: -1, x1: 1 }] };
  const hit = run(lane, () => idle, 60 * 12, 2, (s) => { s.nextConfite = 1; });
  ok(hit.ev.some((e) => e[1] === 'bump'), 'un confite lo lleva puesto');
  // Las piernas: dos camina rápido, una avanza a saltitos, sin piernas se arrastra lento.
  const dist = (legs) => { const r = run(base(), () => ({ turn: 0, move: -1 }), 40, legs, (s) => { s.heading = Math.PI; }); return { d: Math.abs(r.s.z), hops: r.ev.filter((e) => e[1] === 'hop').length }; };
  const [l0, l1, l2] = [dist(0), dist(1), dist(2)];
  ok(l2.d > l0.d * 1.6 && l1.hops >= 2 && l2.hops === 0, `dos piernas ${l2.d.toFixed(3)} m, una pierna a saltitos (${l1.hops}), sin piernas ${l0.d.toFixed(3)} m`);
  // Misión en orden: ir a la torta y volver a la zona de armado.
  const mi = { ...base(), plats: [], steps: [{ kind: 'goto', id: 'torta', x: 0, z: -0.2, r: 0.03 }, { kind: 'goto', id: 'armado', x: 0, z: 0.05, r: 0.03 }] };
  const ms = run(mi, (s) => ({ turn: 0, move: s.step === 0 ? 1 : -1 }), 60 * 6);
  ok(ms.s.phase === 'won' && ms.ev.filter((e) => e[1] === 'step').map((e) => e[2]).join() === 'torta,armado', `pasos en orden (${ms.s.phase})`);
  // Determinista (con el nene).
  const bot = (s, i) => ({ turn: i % 90 < 30 ? 1 : 0, move: 1, run: i % 200 < 50, act: i % 300 === 0 });
  const a = run(withKid(base()), bot, 60 * 30);
  const b = run(withKid(base()), bot, 60 * 30);
  ok(a.s.frame === b.s.frame && a.s.x === b.s.x && a.s.kid.meter === b.s.kid.meter && a.s.kid.phase === b.s.kid.phase, 'mismo resultado con las mismas entradas');
} finally {
  await server.close();
}
console.log(`aventura: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
