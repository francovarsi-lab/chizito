// Pelea (módulos puros, sin navegador): modelo de luchador ("palito clavado = brazo/pierna"), física, golpes, escudos, rounds e IA.
// Uso: node scripts/creature-fight-test.mjs
import { createServer } from 'vite';
import fs from 'node:fs';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FALLA:', m)); };
try {
  const { fighterFromSnapshot, broccoliFighter, rivalFighter } = await server.ssrLoadModule('/src/creature/fight/fighter.ts');
  const { createMatch, stepMatch } = await server.ssrLoadModule('/src/creature/fight/engine.ts');
  const { aiInput, newAi } = await server.ssrLoadModule('/src/creature/fight/ai.ts');
  const { FIGHT } = await server.ssrLoadModule('/src/creature/fight/tuning.ts');
  const snap = (id) => JSON.parse(fs.readFileSync(`src/creature/fixtures/${id}.snapshot.json`, 'utf8'));
  const IDS = ['A', 'B', 'C', 'D', 'E', 'F40', 'P', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'veg', 'criatura-20261011-1623'];
  const rot = (s) => 2 * Math.acos(Math.min(1, Math.abs(s.q[3])));
  const fight = (P) => {
    const m = createMatch([P, broccoliFighter(1)]);
    for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
    return m;
  };
  const lowest = (f) => {
    let low = Infinity;
    f.cur.forEach((a, k) => f.model.limbs[k].points.forEach((p, j) => { if (!p.inside) low = Math.min(low, a[2 * j + 1] - p.r * 0.5); }));
    return low;
  };

  // ── Modelo: cada vara clavada en el chizito es una extremidad con la articulación en su punto de clavado ──
  // Mi criatura con el frente REAL del juego (cara +Z, arriba +X), como la arma mount.ts.
  const mine = fighterFromSnapshot({ ...snap('criatura-20261011-1623'), orientation: { front: [0, 0, 1], up: [1, 0, 0] } });
  ok(mine.limbs.length === 4, `mi criatura: 4 extremidades (${mine.limbs.length})`);
  ok(mine.limbs.filter((l) => l.role === 'arm').length === 2 && mine.limbs.filter((l) => l.role === 'leg').length === 2, `mi criatura: 2 brazos y 2 piernas (${mine.limbs.map((l) => l.role)})`);
  const olive = mine.limbs.find((l) => l.label.includes('aceituna'));
  ok(olive && olive.kind === 'heavy' && olive.role === 'arm', 'el palito con aceituna es un brazo pesado');
  ok(Math.abs(mine.mass * 1000 - (3.3 + 0.4 * 3 + 4 + 1.1)) < 0.01, `masa = tabla de la realidad (${(mine.mass * 1000).toFixed(2)} g)`);
  ok(mine.limbs.every((l) => Math.hypot(...l.dir) > 0.99 && l.reach > 0.01), 'cada extremidad tiene dirección y alcance');
  for (const id of IDS) {
    const s = snap(id);
    const rods = s.links.filter((l) => l.parentId === s.coreId && ['palito', 'escarbadientes', 'palito-selva', 'chupetin'].includes(s.pieces.find((p) => p.id === l.childId)?.type));
    const P = fighterFromSnapshot(s);
    ok(P.limbs.length >= rods.length * 0.9, `${id}: las varas clavadas son extremidades (${P.limbs.length} de ${rods.length})`);
  }

  // ── Parado: apoyado en el piso, quieto y sin NaN; el contrapeso inclina hacia el lado pesado ──
  for (const id of IDS) {
    const m = fight(fighterFromSnapshot(snap(id)));
    for (let i = 0; i < 180; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
    const f = m.f[0];
    ok(Number.isFinite(f.x + f.y + f.tilt), `${id}: estado finito`);
    ok(f.grounded && Math.abs(f.vy) < 0.05, `${id}: quieto en el piso`);
    ok(Math.abs(f.wt) < 0.3, `${id}: no se bambolea solo (ω ${f.wt.toFixed(2)})`);
  }
  {
    const m = fight(mine);
    for (let i = 0; i < 180; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
    ok(m.f[0].tilt < -0.02, `mi criatura se inclina hacia la aceituna (atrás): ${m.f[0].tilt.toFixed(3)} rad`);
    ok(lowest(m.f[0]) > -1e-4 && lowest(m.f[0]) < 0.0025, `mi criatura apoya las piernas en el piso (${lowest(m.f[0]).toExponential(1)})`);
    const a = fight(fighterFromSnapshot(snap('A')));
    for (let i = 0; i < 180; i++) stepMatch(a, [{ x: 0 }, { x: 0 }]);
    ok(Math.abs(a.f[0].tilt) < 0.03, `A (simétrica) queda derecha (${a.f[0].tilt.toFixed(3)})`);
  }

  // ── Caminar: → avanza; más peso = más lento; sin piernas se arrastra ──
  const walk = (P) => {
    const m = fight(P);
    const x0 = m.f[0].x;
    for (let i = 0; i < 60; i++) stepMatch(m, [{ x: 1 }, { x: 0 }]);
    return m.f[0].x - x0;
  };
  const dMine = walk(mine);
  const dA = walk(fighterFromSnapshot(snap('A')));
  const dB = walk(fighterFromSnapshot(snap('B')));
  ok(dMine > 0.02, `mi criatura camina (${(dMine * 100).toFixed(1)} cm en 1 s)`);
  ok(dA > dMine, `más liviana = más rápida (A ${(dA * 100).toFixed(1)} cm vs ${(dMine * 100).toFixed(1)} cm)`);
  ok(fighterFromSnapshot(snap('B')).limbs.every((l) => l.role === 'arm') ? dB > 0.005 && dB < dA : true, `sin piernas se arrastra, más lento (${(dB * 100).toFixed(1)} cm)`);

  // ── Golpe: piña = el brazo siguiente; carga → golpe → vuelta; gira en su clavado; uno por vez ──
  {
    const m = fight(mine);
    const phases = new Set();
    let max = 0;
    const used = new Set();
    let both = false;
    // El segundo toque espera a que el primero termine (si pifió la aceituna, la traba es larga).
    for (let i = 0; i < 260; i++) {
      stepMatch(m, [{ x: 0, punch: i === 0 || i === 140 }, { x: 0 }]);
      const striking = m.f[0].limbs.filter((s) => s.phase === 'windup' || s.phase === 'strike').length;
      both ||= striking > 1;
      m.f[0].limbs.forEach((s, k) => { phases.add(s.phase); if (s.phase !== 'rest') used.add(k); max = Math.max(max, rot(s)); });
    }
    ok(['windup', 'strike', 'recover', 'rest'].every((p) => phases.has(p)), `fases del golpe (${[...phases]})`);
    ok(max > 1, `el brazo gira en su punto de clavado (${(max * 57.3).toFixed(0)}°)`);
    ok(m.f[0].arms.every((k) => used.has(k)), 'dos piñas = los dos brazos, en orden');
    ok(!both, 'nunca dos golpes a la vez');
    // Reposo = la postura (las piernas quedan giradas para apoyar todas y con el pie bajo el centro de masa; los brazos, derechos).
    const off = (s, q) => 2 * Math.acos(Math.min(1, Math.abs(s.q[0] * q[0] + s.q[1] * q[1] + s.q[2] * q[2] + s.q[3] * q[3])));
    ok(m.f[0].limbs.every((s, k) => s.phase === 'rest' && off(s, m.f[0].stance[k]) < 0.3), 'todo vuelve al reposo');
    // Patada: solo piernas.
    const k = fight(mine);
    let kicked = -1;
    for (let i = 0; i < 40; i++) {
      stepMatch(k, [{ x: 0, kick: i === 0 }, { x: 0 }]);
      k.f[0].limbs.forEach((s, j) => { if (s.phase === 'strike') kicked = j; });
    }
    ok(kicked >= 0 && k.f[0].legs.includes(kicked), 'la patada usa una pierna');
    const B = fight(fighterFromSnapshot(snap('B')));
    let any = false;
    for (let i = 0; i < 40; i++) {
      stepMatch(B, [{ x: 0, kick: i === 0 }, { x: 0 }]);
      any ||= B.f[0].limbs.some((s) => s.phase !== 'rest');
    }
    ok(!any, 'sin piernas no hay patada');
  }

  // ── Errar con peso: la aceituna que no pega sigue de largo, desestabiliza y cuesta tiempo de reacción ──
  {
    const whiffOf = (heavy) => {
      const m = fight(mine);
      m.f[1].x = 0.15; // lejos: no hay nada que pegar
      m.f[0].nextArm = m.f[0].arms.indexOf(m.f[0].model.limbs.findIndex((l, j) => m.f[0].arms.includes(j) && (l.kind === 'heavy') === heavy));
      let ev = null, tiltMax = 0;
      const tilt0 = m.f[0].tilt; // inclinación de reposo (depende de cómo está armada)
      const presses = heavy ? [0, 60] : [0];
      for (let i = 0; i < 200; i++) {
        stepMatch(m, [{ x: 0, punch: presses.includes(i) }, { x: 0 }]);
        for (const e of m.events) if (e.type === 'whiff' && e.heavy === heavy) ev = e;
        if (ev) tiltMax = Math.max(tiltMax, Math.abs(m.f[0].tilt - tilt0));
      }
      return { ev, tiltMax };
    };
    const light = whiffOf(false);
    const heavy = whiffOf(true);
    ok(light.ev && heavy.ev, 'errar se registra');
    if (light.ev && heavy.ev) {
      ok(heavy.ev.lock > light.ev.lock * 2, `errar con la aceituna cuesta mucho más (${heavy.ev.lock} vs ${light.ev.lock} cuadros)`);
      ok(heavy.tiltMax > light.tiltMax && heavy.tiltMax > 0.15, `la aceituna que erra desestabiliza al chizito (${heavy.tiltMax.toFixed(2)} vs ${light.tiltMax.toFixed(2)} rad)`);
    }
  }

  // ── Piezas fijas: el chupetín y lo que atraviesa el chizito no giran; lo que asoma < 1 cm no es extremidad ──
  {
    const s = snap('criatura-20261011-1623');
    const stick = s.pieces.find((p) => p.id === 'palito-mv47lm1n-2');
    stick.type = 'chupetin';
    // Como lo entrega el resolver: el palito + la bola de caramelo soldada en la punta libre (`<id>~caramelo`).
    const tip = stick.shape.b;
    s.pieces.push({ id: `${stick.id}~caramelo`, type: 'chupetin-caramelo', kind: 'blob', seed: 1, cosmetic: false, stability: 'stable', shape: { kind: 'capsule', a: tip, b: tip, radius: 0.0105 } });
    s.links.push({ ...s.links.find((l) => l.childId === stick.id), id: 'lk-bola', parentId: stick.id, childId: `${stick.id}~caramelo`, mode: 'tail', exit: null, crossings: [] });
    const P = fighterFromSnapshot(s);
    const pop = P.limbs.find((l) => l.id === 'palito-mv47lm1n-2');
    ok(pop && pop.rigid, 'el chupetín queda rígido');
    const m = fight(P);
    const k = P.limbs.indexOf(pop);
    for (let i = 0; i < 200; i++) stepMatch(m, [{ x: i < 60 ? 1 : 0, punch: i % 40 === 0, guard: i > 150 }, { x: 0 }]);
    ok(rot(m.f[0].limbs[k]) < 1e-6, 'el chupetín no gira sobre su clavado');
    // Pero pega con el cuerpo entero (fuerza centrípeta): carga echándose atrás y se balancea; pifiar cuesta muchísimo.
    const sw = fight(P);
    sw.f[1].x = 0.15;
    sw.f[0].nextArm = sw.f[0].arms.indexOf(k);
    let tiltSpan = [0, 0], whiff = null;
    for (let i = 0; i < 160; i++) {
      stepMatch(sw, [{ x: 0, punch: i === 0 }, { x: 0 }]);
      tiltSpan = [Math.min(tiltSpan[0], sw.f[0].tilt), Math.max(tiltSpan[1], sw.f[0].tilt)];
      for (const e of sw.events) if (e.type === 'whiff') whiff = e;
    }
    ok(tiltSpan[1] - tiltSpan[0] > 0.6, `con el chupetín se balancea el cuerpo entero (${tiltSpan.map((v) => v.toFixed(2))})`);
    ok(whiff && whiff.lock > 40, `pifiar con el chupetín deja expuesto mucho tiempo (${whiff?.lock} cuadros)`);
    // Pifiar con el chupetín: el peso lo arrastra y da una vuelta entera (360°) sobre sí mismo, y termina mirando al rival.
    {
      const w = fight(P);
      w.f[1].x = 0.15;
      w.f[0].nextArm = w.f[0].arms.indexOf(k);
      const base = w.f[0].yaw;
      let spun = 0;
      for (let i = 0; i < 200; i++) {
        stepMatch(w, [{ x: 0, punch: i === 0 }, { x: 0 }]);
        spun = Math.max(spun, w.f[0].whirl + Math.abs(w.f[0].twist));
      }
      ok(spun > Math.PI * 1.8 && w.f[0].whirl === 0 && Math.abs(w.f[0].yaw - base) < 0.3, `pifiar con el chupetín da una vuelta entera (${(spun * 57.3).toFixed(0)}°) y vuelve a mirar al rival`);
      // Para el mismo lado que giraba al pegar.
      const w2 = fight(P);
      w2.f[1].x = 0.15;
      w2.f[0].nextArm = w2.f[0].arms.indexOf(k);
      let twistSign = 0, dirSeen = 0;
      for (let i = 0; i < 120; i++) {
        stepMatch(w2, [{ x: 0, punch: i === 0 }, { x: 0 }]);
        if (w2.f[0].limbs[k].phase === 'strike') twistSign = Math.sign(w2.f[0].twist);
        if (w2.f[0].whirl > 1) dirSeen = w2.f[0].whirlDir;
      }
      ok(twistSign !== 0 && dirSeen === twistSign, `la vuelta sigue el giro del golpe (giraba ${twistSign}, vuelta ${dirSeen})`);
    }
    // El chupetín pesa: el cuerpo se inclina hacia donde está.
    const lean = fight(P);
    for (let i = 0; i < 180; i++) stepMatch(lean, [{ x: 0 }, { x: 0 }]);
    const pl = P.limbs[k];
    const side = Math.sign(pl.points.reduce((a, q) => a + q.m * q.p[0], 0));
    const base = fight(fighterFromSnapshot(snap('criatura-20261011-1623')));
    for (let i = 0; i < 180; i++) stepMatch(base, [{ x: 0 }, { x: 0 }]);
    ok(Math.sign(lean.f[0].tilt - base.f[0].tilt) === side, `el chupetín inclina el centro de gravedad hacia su lado (${base.f[0].tilt.toFixed(3)} → ${lean.f[0].tilt.toFixed(3)})`);
    const E = fighterFromSnapshot(snap('E'));
    const thr = E.limbs.filter((l) => l.through);
    ok(thr.length === 2 && thr.every((l) => l.rigid), `las varas que atraviesan el chizito quedan fijas (${thr.length})`);
    const t = snap('criatura-20261011-1623');
    const link = t.links.find((l) => l.childId === 'palito-mv47lm1n-2');
    const rod = t.pieces.find((p) => p.id === 'palito-mv47lm1n-2');
    rod.shape.b = link.anchor.map((v, i) => v + link.axis[i] * 0.006);
    const short = fighterFromSnapshot(t);
    ok(!short.limbs.some((l) => l.id === rod.id) && short.armor.some((q) => q.piece === rod.id), 'un palito que asoma 6 mm no es extremidad (es solo peso)');
  }

  // ── Piernas y peso: sin piernas no salta; si pesa más de lo que aguantan, camina lento y no salta ──
  {
    const B = fight(fighterFromSnapshot(snap('B')));
    ok(B.f[0].jump === 0, 'sin piernas no puede saltar');
    for (let i = 0; i < 30; i++) stepMatch(B, [{ x: 0, up: i === 0 }, { x: 0 }]);
    ok(B.f[0].grounded, 'apretar ↑ sin piernas no lo levanta');
    const A = fighterFromSnapshot(snap('A'));
    const heavyA = { ...A, armor: [...A.armor, { p: [0, 0, 0], m: 0.015, r: 0.001, piece: 'lastre', kind: 'light', inside: true }], mass: A.mass + 0.015 };
    const h = fight(heavyA);
    const a = fight(A);
    ok(a.f[0].jump > 0 && h.f[0].jump === 0, 'con 15 g de más ya no salta');
    let peak = 0;
    const y0 = h.f[0].y;
    for (let i = 0; i < 60; i++) { stepMatch(h, [{ x: 0, up: i === 0 }, { x: 0 }]); peak = Math.max(peak, h.f[0].y - y0); }
    ok(peak > 0.001 && peak < 0.02, `pero lo INTENTA: apenas se despega (${(peak * 1000).toFixed(1)} mm)`);
    ok(h.f[0].speed < a.f[0].speed * 0.6, `y camina mucho más lento (${(h.f[0].speed * 100).toFixed(1)} vs ${(a.f[0].speed * 100).toFixed(1)} cm/s)`);
  }

  // ── Daño: la aceituna pega más fuerte que el palito ──
  {
    const m = fight(mine);
    m.f[1].x = m.f[0].x + 0.034;
    const hits = [];
    // Separados más que la ventana de "repetido" (si no, el segundo golpe se ve venir y pega menos).
    for (let i = 0; i < 260; i++) {
      // Cada piña desde la misma distancia (el golpe anterior lo empuja).
      if (i % 110 === 0) m.f[1].x = m.f[0].x + 0.034;
      stepMatch(m, [{ x: 0, punch: i % 110 === 0 }, { x: 0 }]);
      for (const e of m.events) if (e.type === 'hit' && e.by === 0) hits.push(e);
    }
    // El brazo de la aceituna puede tocar primero con su palito: se lo reconoce por sus piezas, no por el punto que tocó.
    const oliveArm = olive.pieceIds;
    const heavy = hits.find((e) => oliveArm.includes(e.piece));
    const light = hits.find((e) => !oliveArm.includes(e.piece));
    ok(light && heavy, `pegan los dos brazos (${hits.map((e) => (oliveArm.includes(e.piece) ? 'aceituna' : 'palito') + ' ' + e.damage.toFixed(1))})`);
    if (light && heavy) ok(heavy.damage > light.damage * 1.3, `la aceituna pega más (${heavy.damage.toFixed(1)} vs ${light.damage.toFixed(1)})`);
  }

  // ── Carga: lo pesado tarda en cargar; si le pegan mientras carga, lo pierde ──
  {
    const windOf = (heavy) => {
      const m = fight(mine);
      m.f[1].x = 0.15;
      const k = m.f[0].arms.find((a) => (mine.limbs[a].kind === 'heavy') === heavy);
      m.f[0].nextArm = m.f[0].arms.indexOf(k);
      let wind = 0;
      for (let i = 0; i < 120; i++) {
        stepMatch(m, [{ x: 0, punch: i === 0 }, { x: 0 }]);
        if (m.f[0].limbs[k].phase === 'windup') wind++;
      }
      return wind;
    };
    const wl = windOf(false), wh = windOf(true);
    ok(wh > wl * 2 && wh >= 14, `la aceituna carga mucho más que el palito (${wh} vs ${wl} cuadros)`);
    // Cortarle la carga: el rival pega mientras carga la aceituna.
    const m = fight(mine);
    m.f[1].x = m.f[0].x + 0.045;
    const k = m.f[0].arms.find((a) => mine.limbs[a].kind === 'heavy');
    m.f[0].nextArm = m.f[0].arms.indexOf(k);
    let lost = false;
    for (let i = 0; i < 90 && !lost; i++) {
      stepMatch(m, [{ x: 0, punch: i === 0 }, { x: 0, punch: i === 2 }]);
      for (const e of m.events) if (e.type === 'hit' && e.by === 1 && m.f[0].limbs[k].phase !== 'windup' && m.f[0].limbs[k].phase !== 'strike') lost = true;
    }
    ok(lost, 'un golpe del rival mientras carga le corta la carga');
  }

  // ── Escudo de frente: al cubrirse se da vuelta, inclina la cabeza o se pone de cabeza según dónde lo tenga ──
  {
    const withShield = (x, y) => {
      const A = fighterFromSnapshot(snap('A'));
      A.shields = { esc: 2 };
      A.armor.push({ p: [x, y, 0], m: 0.001, r: 0.008, piece: 'esc', kind: 'shield', inside: false });
      A.mass += 0.001;
      const m = fight(A);
      for (let i = 0; i < 70; i++) stepMatch(m, [{ x: 0, guard: true }, { x: 0 }]);
      return m.f[0];
    };
    const back = withShield(-0.014, 0);
    const head = withShield(0.004, 0.03);
    const low = withShield(0.002, -0.03);
    ok(back.shieldPose?.turned && back.facing === -1, 'escudo en la espalda: se da vuelta para mostrarlo');
    ok(head.tilt > 0.6, `escudo en la cabeza: inclina la cabeza hacia adelante (${head.tilt.toFixed(2)})`);
    ok(low.tilt < -0.6, `escudo abajo: se pone de cabeza (${low.tilt.toFixed(2)})`);
  }

  // ── Guardia física: tapan los brazos (sin brazos no hay guardia) ──
  {
    const run = (guard, defender) => {
      const m = createMatch([fighterFromSnapshot(snap('A')), defender]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      m.f[1].x = m.f[0].x + 0.05;
      let dmg = 0, blocked = 0;
      for (let i = 0; i < 300; i++) {
        stepMatch(m, [{ x: 0, punch: i % 40 === 10 }, { x: 0, guard }]);
        for (const e of m.events) if (e.type === 'hit' && e.by === 0) { dmg += e.damage; if (e.blocked) blocked++; }
      }
      return { dmg, blocked };
    };
    const open = run(false, broccoliFighter(1));
    const g = run(true, broccoliFighter(1));
    ok(open.dmg > 0, `A le pega al brócoli (${open.dmg.toFixed(1)})`);
    ok(g.blocked > 0 && g.dmg < open.dmg * 0.75, `los brazos del brócoli tapan (${g.blocked} bloqueos, ${g.dmg.toFixed(1)} vs ${open.dmg.toFixed(1)})`);
    const noArms = fighterFromSnapshot(snap('A'));
    noArms.limbs = noArms.limbs.filter((l) => l.role === 'leg');
    const n = run(true, noArms);
    ok(n.blocked === 0, 'sin brazos, cubrirse no tapa nada');
  }

  // ── Escudos: E tiene una papita (en la espalda); un escudo adelante se gasta y salta ──
  {
    const E = fighterFromSnapshot(snap('E'));
    ok(Object.keys(E.shields).length > 0 && E.armor.some((p) => p.kind === 'shield'), `E tiene un escudo de papita (${Object.keys(E.shields)})`);
    const A = fighterFromSnapshot(snap('A'));
    A.shields = { 'papita-prueba': FIGHT.shieldHits.papita };
    for (let y = -0.012; y <= 0.016; y += 0.004) A.armor.push({ p: [0.014, y, 0], m: 0.0001, r: 0.006, piece: 'papita-prueba', kind: 'shield', inside: false });
    const m = createMatch([broccoliFighter(1), A]);
    for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
    let shieldHits = 0, breaks = 0, through = 0;
    for (let i = 0; i < 60 * 30 && m.phase === 'fight'; i++) {
      stepMatch(m, [{ x: Math.abs(m.f[1].x - m.f[0].x) > 0.045 ? 1 : 0, punch: i % 30 === 0 }, { x: 0 }]);
      for (const e of m.events) {
        if (e.type === 'hit' && e.shield) shieldHits++;
        if (e.type === 'hit' && !e.shield && breaks) through++;
        if (e.type === 'shieldBreak') breaks++;
      }
    }
    ok(shieldHits >= FIGHT.shieldHits.papita, `los golpes dan en el escudo (${shieldHits})`);
    ok(breaks === 1 && m.f[1].broken.includes('papita-prueba'), `la papita aguanta ${FIGHT.shieldHits.papita} golpes y salta (${breaks})`);
    ok(through > 0, `sin escudo, los golpes llegan al cuerpo (${through})`);
  }

  // ── Rounds: KO, al mejor de 3, tiempo, empate, determinismo ──
  const play = (P, seedA, seedB, lv = 2) => {
    const m = createMatch([P, broccoliFighter(1)]);
    const a = newAi(seedA, lv), b = newAi(seedB, 1);
    let nan = false;
    for (let i = 0; i < 60 * 400 && m.phase !== 'over'; i++) {
      stepMatch(m, [aiInput(m, a, 0), aiInput(m, b, 1)]);
      if (!Number.isFinite(m.f[0].x + m.f[1].x + m.f[0].tilt + m.f[1].tilt + m.f[0].hp + m.f[1].hp)) nan = true;
    }
    return { m, nan };
  };
  for (const id of ['A', 'E', 'D', 'criatura-20261011-1623']) {
    const { m, nan } = play(fighterFromSnapshot(snap(id)), 3, 7);
    ok(!nan, `${id}: pelea completa sin NaN`);
    ok(m.phase === 'over' && m.winner !== null && Math.max(...m.wins) === FIGHT.roundsToWin, `${id}: termina al mejor de 3 (${m.wins})`);
  }
  {
    const r1 = play(mine, 11, 12).m;
    const r2 = play(mine, 11, 12).m;
    ok(r1.frame === r2.frame && r1.f[0].hp === r2.f[0].hp && r1.f[1].x === r2.f[1].x, 'determinista: mismas entradas, misma pelea');
  }
  {
    const m = fight(fighterFromSnapshot(snap('A')));
    m.timer = 3;
    m.f[0].hp = 60;
    m.f[1].hp = 40;
    for (let i = 0; i < 10 + FIGHT.koFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
    ok(m.wins[0] === 1 && m.wins[1] === 0, `se acaba el tiempo: gana el que tiene más vida (${m.wins})`);
    const d = fight(fighterFromSnapshot(snap('A')));
    d.timer = 3;
    for (let i = 0; i < 10 + FIGHT.koFrames + FIGHT.endFrames; i++) stepMatch(d, [{ x: 0 }, { x: 0 }]);
    ok(d.wins[0] === 0 && d.wins[1] === 0 && d.round === 2, `empate exacto: ronda extra sin puntos (round ${d.round})`);
  }

  // ── Piernas según su pieza: palito de la selva = lento pero fuerte; escarbadientes = rápido pero débil ──
  {
    const A0 = fighterFromSnapshot(snap('A'));
    const legIds = fight(A0).f[0].legs.map((k) => A0.limbs[k].id);
    const legsAs = (type) => {
      const s = snap('A');
      for (const id of legIds) s.pieces.find((p) => p.id === id).type = type;
      return fighterFromSnapshot(s);
    };
    const [selva, pal, esc] = ['palito-selva', 'palito', 'escarbadientes'].map(legsAs);
    const [fs, fp, fe] = [selva, pal, esc].map((P) => fight(P).f[0]);
    ok(fs.jump > fp.jump && fp.jump > fe.jump, `salto: selva ${fs.jump.toFixed(2)} > palito ${fp.jump.toFixed(2)} > escarbadientes ${fe.jump.toFixed(2)} m/s`);
    ok(fe.speed > fp.speed && fp.speed > fs.speed, `marcha: escarbadientes ${(fe.speed * 100).toFixed(1)} > palito ${(fp.speed * 100).toFixed(1)} > selva ${(fs.speed * 100).toFixed(1)} cm/s`);
    // Antes de despegar se agacha: las piernas lentas tardan más.
    const jumpAt = (P) => {
      const m = fight(P);
      for (let i = 0; i < 30; i++) {
        stepMatch(m, [{ x: 0, up: i === 0 }, { x: 0 }]);
        if (m.events.some((e) => e.type === 'jump' && e.who === 0)) return i;
      }
      return -1;
    };
    const [js, je] = [jumpAt(selva), jumpAt(esc)];
    ok(je >= 2 && js > je, `se agacha antes de saltar (escarbadientes ${je} cuadros, selva ${js})`);
    // Más piernas suman fuerza, pero el peso la reparte: con lastre no salta más alto.
    const heavy = { ...pal, armor: [...pal.armor, { p: [0, 0, 0], m: 0.004, r: 0.001, piece: 'lastre', kind: 'light', inside: true }], mass: pal.mass + 0.004 };
    ok(fight(heavy).f[0].jump < fp.jump, 'con más peso salta menos');
  }

  // ── Golpe con lógica física: al pifiar el brazo sigue de largo y el cuerpo se va; al acertar frena contra el otro ──
  {
    const strikeOf = (gap) => {
      const m = fight(mine);
      m.f[1].x = m.f[0].x + gap;
      const f = m.f[0];
      const k = f.model.limbs.findIndex((l, j) => f.arms.includes(j) && l.kind !== 'heavy');
      f.nextArm = f.arms.indexOf(k);
      const x0 = f.x;
      let maxRot = 0, hit = false, whiff = false;
      for (let i = 0; i < 50; i++) {
        stepMatch(m, [{ x: 0, punch: i === 0 }, { x: 0 }]);
        maxRot = Math.max(maxRot, f.limbs[k].phi);
        for (const e of m.events) {
          if (e.type === 'hit' && e.by === 0) hit = true;
          if (e.type === 'whiff' && e.who === 0) whiff = true;
        }
      }
      return { maxRot, hit, whiff, dx: f.x - x0 };
    };
    const H = strikeOf(0.034);
    const Wf = strikeOf(0.2);
    ok(H.hit && Wf.whiff, `acierto y pifie (${H.hit}, ${Wf.whiff})`);
    ok(Wf.maxRot > H.maxRot + 0.3, `al pifiar el brazo sigue de largo (${(Wf.maxRot * 57.3).toFixed(0)}° vs ${(H.maxRot * 57.3).toFixed(0)}° al acertar)`);
    ok(Wf.dx > H.dx, `el que pifia se va para adelante, el que acierta frena (${(Wf.dx * 1000).toFixed(1)} vs ${(H.dx * 1000).toFixed(1)} mm)`);
    // Anticipación: al cargar el peso va atrás; al soltar, adelante.
    const m = fight(mine);
    m.f[1].x = 0.2;
    const f = m.f[0];
    f.nextArm = f.arms.indexOf(f.model.limbs.findIndex((l, j) => f.arms.includes(j) && l.kind !== 'heavy'));
    const t0 = f.tilt;
    let back = 0, fwd = 0;
    for (let i = 0; i < 30; i++) {
      stepMatch(m, [{ x: 0, punch: i === 0 }, { x: 0 }]);
      const ph = f.limbs.find((q) => q.phase === 'windup' || q.phase === 'strike')?.phase;
      if (ph === 'windup') back = Math.min(back, f.tilt - t0);
      if (ph === 'strike') fwd = Math.max(fwd, f.tilt - t0);
    }
    ok(back < -0.01 && fwd > back + 0.03, `el peso va atrás al cargar y adelante al soltar (${back.toFixed(3)} → ${fwd.toFixed(3)} rad)`);
  }

  // ── Combinaciones: después de acertar se encadena (UNO-DOS, PIÑA Y PATADA); después de bloquear, CONTRA ──
  {
    const chainOf = (second) => {
      const m = fight(mine);
      // Contra la pared: el empujón no lo saca de alcance.
      m.f[0].x = 0.111;
      m.f[1].x = 0.145;
      const f = m.f[0];
      f.nextArm = f.arms.indexOf(f.model.limbs.findIndex((l, j) => f.arms.includes(j) && l.kind !== 'heavy'));
      let first = -1, started = null, startAt = -1, hs = 0;
      const landed = [];
      for (let i = 0; i < 90; i++) {
        const press = first >= 0 && i === first + 3;
        stepMatch(m, [{ x: 0, punch: i === 0 || (second === 'punch' && press), kick: second === 'kick' && press }, { x: 0 }]);
        for (const e of m.events) if (e.type === 'hit' && e.by === 0) { if (first < 0) { first = i; hs = m.hitstop; } if (e.chain) landed.push(e.chain); }
        const c = f.limbs.find((q) => q.combo && q.phase !== 'rest');
        if (c && !started) { started = c.combo; startAt = i; }
      }
      return { first, started, wait: startAt - first, hs, landed };
    };
    const p2 = chainOf('punch');
    ok(p2.first >= 0 && p2.started === 'UNO-DOS', `piña que acierta + piña = UNO-DOS (${p2.started})`);
    // Sale apenas termina el congelamiento del impacto, sin pagar el castigo de acertar (`hitLock`).
    ok(p2.wait > 0 && p2.wait < p2.hs + FIGHT.hitLock, `la segunda sale sin esperar el castigo (${p2.wait} cuadros, congelamiento ${p2.hs})`);
    ok(p2.landed.includes('UNO-DOS'), `y pega (${p2.landed})`);
    const pk = chainOf('kick');
    ok(pk.started === 'PIÑA Y PATADA', `piña que acierta + patada = PIÑA Y PATADA (${pk.started})`);
    // Sin acertar no hay combinación: pifiar corta la cadena.
    const solo = fight(mine);
    solo.f[1].x = 0.2;
    let any = false;
    for (let i = 0; i < 120; i++) {
      stepMatch(solo, [{ x: 0, punch: i % 12 === 0 }, { x: 0 }]);
      any ||= solo.f[0].limbs.some((q) => q.combo);
    }
    ok(!any, 'sin acertar no hay combinación');
    // CONTRA: bloquea con la guardia y suelta una piña enseguida.
    const c = fight(mine);
    c.f[1].x = c.f[0].x + 0.045;
    let blockedAt = -1, contra = false;
    for (let i = 0; i < 260 && !contra; i++) {
      const guard = blockedAt < 0;
      stepMatch(c, [{ x: 0, guard, punch: blockedAt >= 0 && i === blockedAt + FIGHT.blockstun + 4 }, { x: 0, punch: i % 45 === 10 }]);
      for (const e of c.events) if (e.type === 'hit' && e.by === 1 && e.blocked && blockedAt < 0) blockedAt = i;
      contra ||= c.f[0].limbs.some((q) => q.combo === 'CONTRA');
    }
    ok(blockedAt >= 0 && contra, `después de bloquear, la piña sale como CONTRA (bloqueó en ${blockedAt})`);
  }

  // ── Chupetín: carga corta y visible; abajo (pierna fija) patea con el cuerpo entero si tiene otra pierna ──
  {
    const withPop = (id, loose) => {
      const s = snap('criatura-20261011-1623');
      const stick = s.pieces.find((p) => p.id === id);
      stick.type = 'chupetin';
      s.pieces.push({ id: `${id}~caramelo`, type: 'chupetin-caramelo', kind: 'blob', seed: 1, cosmetic: false, stability: 'stable', shape: { kind: 'capsule', a: stick.shape.b, b: stick.shape.b, radius: 0.0105 } });
      s.links.push({ ...s.links.find((l) => l.childId === id), id: `lk-${id}`, parentId: id, childId: `${id}~caramelo`, mode: 'tail', exit: null, crossings: [] });
      return fighterFromSnapshot(s, 'TU CHIZITO', loose);
    };
    // Caminando (aventura) el chupetín es una pierna que se mueve; peleando es fijo. (Era "solo tiembla, no se mueve".)
    const fixedLegs = (l) => withPop('palito-selva-mv47mu5p-6', l).limbs.filter((q) => q.rigid && q.role === 'leg').length;
    ok(fixedLegs(true) === 0 && fixedLegs(false) === 1, 'pierna de chupetín: camina en la aventura, fija en la pelea');
    const P = withPop('palito-mv47lm1n-2');
    const m = fight(P);
    const k = P.limbs.findIndex((l) => l.rigid);
    m.f[0].nextArm = m.f[0].arms.indexOf(k);
    let at = -1;
    for (let i = 0; i < 90 && at < 0; i++) {
      stepMatch(m, [{ x: 0, punch: i === 0 }, { x: 0 }]);
      if (m.f[0].limbs[k].phase === 'strike') at = i;
    }
    // El tope de la carga sube con el peso total clavado (`heavyLoad`).
    ok(at > 0 && at <= FIGHT.swing.windFrames + FIGHT.swing.maxCharge * (1 + FIGHT.swing.loadCharge * m.f[0].heavyLoad) + 2, `el chupetín suelta el golpe en ${at} cuadros (no espera un segundo)`);
    const peg = withPop('palito-selva-mv47mu5p-6');
    const g = fight(peg);
    const pk = peg.limbs.findIndex((l) => l.rigid);
    ok(g.f[0].pegs.includes(pk) && g.f[0].legs.length === 1, `el chupetín abajo es una pierna fija (${g.f[0].pegs}, piernas ${g.f[0].legs.length})`);
    let swung = false;
    for (let i = 0; i < 200; i++) {
      stepMatch(g, [{ x: 0, kick: i % 60 === 0 }, { x: 0 }]);
      swung ||= g.f[0].swing?.k === pk;
    }
    ok(swung, 'y patea balanceando el cuerpo entero');
  }

  // ── Secciones y botones por cuadrante: piernas abajo, cabeza arriba (no es brazo), brazos al medio; Q/W brazos
  //    izq/der, A/S piernas izq/der, cada botón de a una extremidad y cada cuadrante por su lado ──
  {
    const { zoneOf, ZONES, quadOf } = await server.ssrLoadModule('/src/creature/zones.ts');
    ok(zoneOf(-0.9, 1) === 'leg' && zoneOf(0, 1) === 'arm' && zoneOf(0.9, 1) === 'head', 'secciones: pierna abajo, brazo al medio, cabeza arriba');
    ok(1 + ZONES.legBelow < 0.8 && quadOf('head', 'L') === null && quadOf('leg', 'R') === 'RL', `la sección de piernas es menor que la de brazos y cabeza juntas (${((1 + ZONES.legBelow) * 50).toFixed(0)} % del largo) y la cabeza no tiene botón`);
    ok(mine.limbs.every((l) => l.side === 'L' || l.side === 'R'), 'cada extremidad tiene lado');
    // Los dos brazos del mismo lado: ese botón los usa de a uno, el del otro lado no hace nada.
    const both = { ...mine, limbs: mine.limbs.map((l) => (l.role === 'arm' ? { ...l, side: 'L' } : l)) };
    const m = fight(both);
    m.f[1].x = 0.2;
    const used = [];
    let other = false;
    for (let i = 0; i < 240; i++) {
      stepMatch(m, [{ x: 0, quad: i === 0 || i === 120 ? 'LA' : i === 200 ? 'RA' : undefined }, { x: 0 }]);
      m.f[0].limbs.forEach((q, k) => {
        if (q.phase === 'windup' && q.t === 1) (i >= 200 ? (other = true) : used.push(k));
      });
    }
    ok(used.length === 2 && used[0] !== used[1] && used.every((k) => both.limbs[k].role === 'arm'), `Q dos veces = los dos brazos de ese lado, de a uno (${used})`);
    ok(!other, 'W sin brazos en ese lado no hace nada');
    // Patada por cuadrante: sólo las piernas de ese lado.
    const legs = fight(mine);
    const legSide = mine.limbs.find((l) => l.role === 'leg').side;
    let kicked = -1;
    for (let i = 0; i < 40; i++) {
      stepMatch(legs, [{ x: 0, quad: i === 0 ? `${legSide}L` : undefined }, { x: 0 }]);
      legs.f[0].limbs.forEach((q, k) => q.phase === 'strike' && (kicked = k));
    }
    ok(kicked >= 0 && mine.limbs[kicked].role === 'leg' && mine.limbs[kicked].side === legSide, `A/S patea con la pierna de ese lado (${kicked})`);
  }

  // ── Cuerpo entero: el torso gira con el golpe y, al patear, la pierna que queda apoyada se acomoda bajo el cuerpo ──
  {
    const m = fight(mine);
    m.f[1].x = 0.2;
    const f = m.f[0];
    f.nextArm = f.arms.indexOf(f.model.limbs.findIndex((l, j) => f.arms.includes(j) && l.kind !== 'heavy'));
    let wind = 0, strike = 0;
    for (let i = 0; i < 30; i++) {
      stepMatch(m, [{ x: 0, punch: i === 0 }, { x: 0 }]);
      const ph = f.limbs.find((q) => q.phase === 'windup' || q.phase === 'strike')?.phase;
      if (ph === 'windup' && Math.abs(f.twist) > Math.abs(wind)) wind = f.twist;
      if (ph === 'strike') strike = f.twist;
    }
    ok(Math.abs(strike - wind) > 0.12 && Math.sign(strike - wind) !== Math.sign(wind), `el torso gira al pegar: atrás al cargar, adelante al soltar (${wind.toFixed(2)} → ${strike.toFixed(2)} rad)`);
    const k = fight(mine);
    const kf = k.f[0];
    for (let i = 0; i < 60; i++) stepMatch(k, [{ x: 0 }, { x: 0 }]);
    const rest = kf.limbs.map((q) => [...q.q]);
    let kicker = -1, moved = 0;
    for (let i = 0; i < 20; i++) {
      stepMatch(k, [{ x: 0, kick: i === 0 }, { x: 0 }]);
      kf.limbs.forEach((q, j) => (q.phase === 'windup' || q.phase === 'strike') && (kicker = j));
      for (const j of kf.legs) if (j !== kicker && kicker >= 0) moved = Math.max(moved, 2 * Math.acos(Math.min(1, Math.abs(kf.limbs[j].q.reduce((a, v, c) => a + v * rest[j][c], 0)))));
    }
    ok(kicker >= 0 && moved > 0.03, `al patear, la otra pierna se acomoda para sostenerlo (${(moved * 57.3).toFixed(1)}°)`);
  }

  // ── Rivales por nivel: 1 brócoli, 2 huevo re duro (brazos largos, menos defensa), 3 quinoa (defensa y se rearma) ──
  {
    // Mi criatura con el frente REAL del juego (cara +Z, arriba +X), como la arma mount.ts.
  const mine = fighterFromSnapshot({ ...snap('criatura-20261011-1623'), orientation: { front: [0, 0, 1], up: [1, 0, 0] } });
    const names = [1, 2, 3].map((l) => rivalFighter(l).name);
    ok(/BROCOLOCO/.test(names[0]) && /HUEVO/.test(names[1]) && /QUINOA/.test(names[2]), `un rival por nivel (${names.join(' / ')})`);
    const armReach = (R) => Math.max(...R.limbs.filter((l) => l.role === 'arm').map((l) => l.reach));
    ok(armReach(rivalFighter(2)) > armReach(rivalFighter(1)) * 1.5, 'el huevo tiene los brazos más largos (más alcance)');
    ok(rivalFighter(2).armorMul > 1 && rivalFighter(3).armorMul < 1, 'el huevo recibe más daño y la quinoa menos');
    for (const lvl of [2, 3]) {
      const m = createMatch([mine, rivalFighter(lvl)]);
      for (let i = 0; i < FIGHT.introFrames + 30; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      const f = m.f[1];
      ok(f.grounded && Math.abs(f.tilt) < 0.05 && f.legs.length === 2, `nivel ${lvl}: parado sobre sus dos patas (inclinación ${f.tilt.toFixed(3)})`);
      const x0 = f.x;
      for (let i = 0; i < 60; i++) stepMatch(m, [{ x: 0 }, { x: -1 }]);
      ok(x0 - f.x > 0.03, `nivel ${lvl}: camina (${((x0 - f.x) * 1000).toFixed(0)} mm en 1 s)`);
    }
    // T8: la quinoa no se regenera sola: absorbe lo rápido, revienta con lo cargado y deja granos que vuelven.
    const q = createMatch([mine, rivalFighter(3)]);
    for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(q, [{ x: 0 }, { x: 0 }]);
    q.f[1].hp = 50;
    for (let i = 0; i < 300; i++) stepMatch(q, [{ x: 0 }, { x: 0 }]);
    ok(q.f[1].hp === 50, 'la quinoa ya no se regenera sola');
    const box = fighterFromSnapshot(JSON.parse(fs.readFileSync('src/creature/fixtures/arq/boxeador.snapshot.json', 'utf8')));
    const strike = (hold) => {
      const m = createMatch([box, rivalFighter(3)]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      const ev = [];
      let hit = null;
      for (let i = 0; i < 90 && !hit; i++) {
        m.f[1].x = m.f[0].x + 0.05;
        m.f[1].stun = Math.max(m.f[1].stun, 2);
        stepMatch(m, [{ x: 0, quad: i === 0 ? 'RA' : undefined, quadHeld: i < hold ? 'RA' : null }, { x: 0 }]);
        for (const e of m.events) { ev.push(e); if (e.type === 'hit' && e.by === 0) hit = e; }
      }
      return { m, ev, hit };
    };
    const soft = strike(2), hard = strike(40);
    ok(soft.ev.some((e) => e.type === 'absorb') && !soft.ev.some((e) => e.type === 'grains'), 'el golpe rápido se hunde en la quinoa');
    ok(hard.ev.some((e) => e.type === 'grains') && hard.m.piles.length === 1, 'el cargado la revienta y deja un montoncito');
    ok(hard.hit && soft.hit && hard.hit.damage > soft.hit.damage * 2.5, `reventar saca mucho más (${hard.hit?.damage.toFixed(1)} vs ${soft.hit?.damage.toFixed(1)})`);
    {
      const m = hard.m;
      const hp0 = m.f[1].hp;
      for (let i = 0; i < FIGHT.grains.life + 40; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      ok(m.piles.length === 0 && m.f[1].hp > hp0, `los granos vuelven y recupera vida (${hp0.toFixed(1)} → ${m.f[1].hp.toFixed(1)})`);
    }
    {
      const m = strike(40).m;
      const pile = m.piles[0];
      let sc = false;
      for (let i = 0; i < 120 && !sc; i++) {
        m.f[1].x = pile.x + 0.06;
        m.f[0].x = pile.x - 0.03;
        stepMatch(m, [{ x: 0, down: true, quad: i === 30 ? 'LL' : undefined }, { x: 0 }]);
        sc ||= m.events.some((e) => e.type === 'scatter');
      }
      ok(sc, 'una barrida sobre el montón lo desparrama');
    }
  }

  // ── Daño por pieza: chupetín > aceituna > palito de la selva > palito > espadita > escarbadientes, siempre ──
  {
    const D = FIGHT.pieceDmg;
    const order = ['chupetin', 'aceituna', 'palito-selva', 'palito', 'escarbadientes:espadita', 'escarbadientes'];
    ok(order.every((t, i) => i === 0 || D[order[i - 1]] > D[t]), `con el mismo recorrido, el orden de daño se respeta (${order.map((t) => D[t]).join(' > ')})`);
    ok(FIGHT.legMul > 1, 'las piernas pegan un poco más');
  }

  // ── Apoyado pivota sobre lo que toca la mesa: el pie no patina ──
  {
    const m = fight(mine);
    const low = (f) => {
      let lo = Infinity, x = 0;
      f.cur.forEach((a, k) => f.model.limbs[k].points.forEach((p, j) => { if (!p.inside && a[2 * j + 1] < lo) { lo = a[2 * j + 1]; x = a[2 * j]; } }));
      return x;
    };
    const x0 = low(m.f[0]), b0 = m.f[0].x;
    m.f[0].wt = 8;
    let maxTilt = 0;
    for (let i = 0; i < 12; i++) { stepMatch(m, [{ x: 0 }, { x: 0 }]); maxTilt = Math.max(maxTilt, Math.abs(m.f[0].tilt)); }
    const slide = Math.abs(low(m.f[0]) - x0);
    ok(maxTilt > 0.05 && slide < 0.002, `se inclina pivotando sobre el pie (inclinación ${maxTilt.toFixed(2)} rad, el pie se corre ${(slide * 1000).toFixed(1)} mm, el cuerpo ${(Math.abs(m.f[0].x - b0) * 1000).toFixed(1)} mm)`);
  }

  // ── Aporrear no gana: pegar sin pausa marca un ritmo que el rival lee (pega menos, lo ataja y castiga) ──
  {
    let wins = 0;
    let worn = 1;
    for (let sd = 0; sd < 6; sd++) {
      const m = createMatch([mine, rivalFighter(2)]);
      const ai = newAi(sd * 7 + 2, 2);
      for (let fr = 0; fr < 60 * 400 && m.phase !== 'over'; fr++) {
        const near = Math.abs(m.f[1].x - m.f[0].x) < 0.05;
        stepMatch(m, [{ x: near ? 0 : m.f[1].x > m.f[0].x ? 1 : -1, quad: fr % 2 ? 'LA' : 'RA' }, aiInput(m, ai, 1)]);
        for (const k of m.f[0].arms) worn = Math.min(worn, m.f[0].limbs[k].worn);
      }
      if (m.winner === 0) wins++;
    }
    ok(wins <= 2, `aporreando Q y W sin parar contra el nivel 2 gana poco (${wins}/6)`);
    ok(worn < 0.7, `golpe tras golpe sin pausa pega menos (× ${worn.toFixed(2)})`);
  }

  // ── Desproporción: un chupetín que pesa más que el cuerpo lo hace más lento y le cuesta más pifiar ──
  {
    const s = snap('criatura-20261011-1623');
    const stick = s.pieces.find((p) => p.id === 'palito-mv47lm1n-2');
    stick.type = 'chupetin';
    const tip = stick.shape.b;
    s.pieces.push({ id: `${stick.id}~caramelo`, type: 'chupetin-caramelo', kind: 'blob', seed: 1, cosmetic: false, stability: 'stable', shape: { kind: 'capsule', a: tip, b: tip, radius: 0.0105 } });
    s.links.push({ ...s.links.find((l) => l.childId === stick.id), id: 'lk-bola', parentId: stick.id, childId: `${stick.id}~caramelo`, mode: 'tail', exit: null, crossings: [] });
    const H = fight(fighterFromSnapshot(s));
    const N = fight(mine);
    ok(H.f[0].heavyLoad > 0.5 && H.f[0].speed < N.f[0].speed * 0.8, `con el chupetín más pesado que el cuerpo camina más lento (${(H.f[0].speed * 100).toFixed(1)} vs ${(N.f[0].speed * 100).toFixed(1)} cm/s, carga ${H.f[0].heavyLoad.toFixed(2)})`);
    // La vuelta tras pifiar es el mismo movimiento: la velocidad del giro no se corta entre el golpe y la vuelta.
    const k = H.f[0].model.limbs.findIndex((l) => l.id === stick.id);
    H.f[1].x = 0.15;
    H.f[0].nextArm = H.f[0].arms.indexOf(k);
    let prev = H.f[0].yaw, maxGap = 0, started = false, inWhirl = false;
    const speeds = [];
    for (let i = 0; i < 160; i++) {
      stepMatch(H, [{ x: 0, punch: i === 0 }, { x: 0 }]);
      const v = (H.f[0].yaw - prev) * 60;
      prev = H.f[0].yaw;
      if (H.f[0].limbs[k].phase === 'strike') started = true;
      if (started && (H.f[0].limbs[k].phase === 'strike' || H.f[0].whirl > 0)) speeds.push(Math.abs(v));
      if (H.f[0].whirl > 0) inWhirl = true;
    }
    // Del final del golpe al arranque de la vuelta no hay frenada a cero (antes frenaba y arrancaba otro giro).
    const tail = speeds.slice(speeds.findIndex((v) => v > 5));
    for (let i = 1; i < Math.min(tail.length, 25); i++) maxGap = Math.max(maxGap, tail[i - 1] - tail[i]);
    ok(inWhirl && tail.length > 10 && Math.min(...tail.slice(0, 20)) > 3, `la vuelta sigue el golpe sin frenar (velocidad mínima ${Math.min(...tail.slice(0, 20)).toFixed(1)} rad/s)`);
  }

  // ── Apretar sin parar no gana: los golpes son lentos y de a uno ──
  {
    const m = fight(mine);
    m.f[1].x = m.f[0].x + 0.05;
    let starts = 0;
    for (let i = 0; i < 240; i++) {
      stepMatch(m, [{ x: 0, quad: ['LA', 'RA'][i % 2] }, { x: 0 }]);
      for (const e of m.events) if (e.type === 'swing' && e.who === 0) starts++;
    }
    ok(starts <= 9, `aporreando 4 s salen pocos golpes (${starts})`);
  }

  // ── Poderes: cada uno con su lógica (queso marea, vapor empuja, el huevo rueda, la quinoa tira granos) ──
  {
    const run = (A, B, gap, frames = 120, meter = FIGHT.power.max) => {
      const m = createMatch([A, B]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      m.f[1].x = m.f[0].x + gap;
      m.f[1].meter = meter;
      const ev = [];
      let maxShots = 0;
      const x0 = m.f[1].x;
      let minX = x0;
      for (let i = 0; i < frames; i++) {
        stepMatch(m, [{ x: 0 }, { x: 0, power: i === 0 }]);
        ev.push(...m.events);
        maxShots = Math.max(maxShots, m.shots.length);
        minX = Math.min(minX, m.f[1].x);
      }
      return { m, ev, maxShots, moved: x0 - minX };
    };
    const H = FIGHT.powerUse.half;
    const brok = run(mine, broccoliFighter(1), 0.05);
    ok(brok.ev.some((e) => e.type === 'roots' && e.hit) && brok.ev.some((e) => e.type === 'powerHit' && e.kind === 'raices'), 'EL BROCOLOCO (barra llena): RAÍCES bajo el que se queda parado');
    {
      // Las raíces ATAN: el que quedó agarrado no camina ni salta un rato.
      const m = createMatch([mine, broccoliFighter(1)]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      m.f[1].x = m.f[0].x + 0.1;
      m.f[1].meter = FIGHT.power.max;
      let at = -1;
      for (let i = 0; i < 120 && at < 0; i++) {
        stepMatch(m, [{ x: 0 }, { x: 0, power: i === 0 }]);
        if (m.events.some((e) => e.type === 'roots' && e.hit)) at = i;
      }
      for (let i = 0; i < 20; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      const x0 = m.f[0].x;
      for (let i = 0; i < 60; i++) stepMatch(m, [{ x: -1, up: i === 5 }, { x: 0 }]);
      ok(at >= 0 && Math.abs(m.f[0].x - x0) < 0.003 && m.f[0].grounded, `las RAÍCES atan: no camina ni salta (${((m.f[0].x - x0) * 1000).toFixed(1)} mm)`);
    }
    {
      // Saltar (o salirse) a tiempo esquiva las raíces.
      const m = createMatch([mine, broccoliFighter(1)]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      m.f[1].x = m.f[0].x + 0.1;
      m.f[1].meter = FIGHT.power.max;
      let hit = null;
      for (let i = 0; i < 140; i++) {
        stepMatch(m, [{ x: m.f[0].x > -0.15 ? -1 : 0 }, { x: 0, power: i === 0 }]);
        for (const e of m.events) if (e.type === 'roots') hit = e.hit;
      }
      ok(hit === false, 'las RAÍCES se esquivan saliéndose de la grieta');
    }
    {
      // Las cáscaras que no pegan quedan en la tabla y al pisarlas lastiman.
      const m = createMatch([mine, rivalFighter(2)]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      m.f[1].x = m.f[0].x + 0.1;
      m.traps.push({ id: 999, x: m.f[0].x + 0.03, by: 1, life: 600 });
      const hp = m.f[0].hp;
      let stepped = false;
      for (let i = 0; i < 120 && !stepped; i++) {
        stepMatch(m, [{ x: 1 }, { x: 0 }]);
        stepped = m.events.some((e) => e.type === 'trap' && e.step);
      }
      ok(stepped && m.f[0].hp < hp && !m.traps.length, `pisar una CÁSCARA lastima (${(hp - m.f[0].hp).toFixed(1)})`);
    }
    const arb = run(mine, broccoliFighter(1), 0.1, 120, H);
    ok(arb.ev.some((e) => e.type === 'powerHit' && e.kind === 'arbolitos'), 'EL BROCOLOCO (media barra) tira ARBOLITOS y pegan');
    const cas = run(mine, rivalFighter(2), 0.1, 120);
    ok(cas.ev.some((e) => e.type === 'powerHit' && e.kind === 'cascaras'), 'el HUEVO (barra llena) tira CÁSCARAS y pegan');
    const ava = run(mine, rivalFighter(3), 0.12, 160);
    ok(ava.ev.some((e) => e.type === 'powerHit' && e.kind === 'avalancha'), 'la QUINOA (barra llena) larga el TSUNAMI y pega al que no salta');
    {
      // Cubrirse resta daño de los poderes (Franco: "si me cubro, me saca lo mismo").
      const lost = (foe, gap, meter, guard) => {
        const m = createMatch([mine, foe]);
        for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
        m.f[1].x = m.f[0].x + gap;
        m.f[1].meter = meter;
        for (let i = 0; i < 260; i++) stepMatch(m, [{ x: 0, guard }, { x: 0, power: i === 0 }]);
        return 100 - m.f[0].hp;
      };
      for (const [name, foe, gap, meter] of [['arbolitos', broccoliFighter(1), 0.1, H], ['tsunami', rivalFighter(3), 0.12, FIGHT.power.max], ['raíces', broccoliFighter(1), 0.1, FIGHT.power.max]]) {
        const [open, held] = [lost(foe, gap, meter, false), lost(foe, gap, meter, true)];
        ok(open > 0 && held < open * 0.7, `cubierto, ${name} saca menos (${held.toFixed(1)} contra ${open.toFixed(1)})`);
      }
    }
    const egg = run(mine, rivalFighter(2), 0.14, 120, H);
    ok(egg.moved > 0.05 && egg.ev.some((e) => e.type === 'powerHit' && e.kind === 'rodada'), `el HUEVO rueda contra el rival y lo golpea (${(egg.moved * 100).toFixed(1)} cm)`);
    ok(egg.m.f[1].roll === 0, 'después de rodar queda parado (vuelta entera)');
    {
      // REAGRUPARSE (media barra de la quinoa): se frena, vuelven todos los montoncitos y se cura; un golpe que entra lo corta.
      const reg = (hitIt) => {
        const m = createMatch([mine, rivalFighter(3)]);
        for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
        m.f[1].x = m.f[0].x + (hitIt ? 0.045 : 0.15);
        m.f[1].hp = 50;
        m.f[1].meter = H;
        m.piles.push({ id: 991, x: m.f[1].x + 0.1, n: 10, t: 0 });
        let x = m.f[1].x, still = true;
        for (let i = 0; i < 170; i++) {
          stepMatch(m, [{ x: 0, punch: hitIt && i === 30 }, { x: 0, power: i === 0 }]);
          if (m.f[1].pw?.phase === 'go' && Math.abs(m.f[1].x - x) > 0.002) still = false;
          x = m.f[1].x;
        }
        return { m, still };
      };
      const a = reg(false);
      ok(a.m.f[1].hp > 57 && !a.m.piles.length && a.still, `la QUINOA se REAGRUPA: quieta, junta los montoncitos y se cura (50 → ${a.m.f[1].hp.toFixed(1)})`);
      const b = reg(true);
      ok(b.m.f[1].hp < a.m.f[1].hp - 3, `un golpe corta el REAGRUPARSE (${b.m.f[1].hp.toFixed(1)} contra ${a.m.f[1].hp.toFixed(1)})`);
    }
    const me = { ...mine, power: 'queso' };
    const ch = createMatch([me, broccoliFighter(1)]);
    for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(ch, [{ x: 0 }, { x: 0 }]);
    ch.f[1].x = ch.f[0].x + 0.05;
    ch.f[0].meter = FIGHT.powerUse.half;
    let dz = false;
    for (let i = 0; i < 60; i++) {
      stepMatch(ch, [{ x: 0, power: i === 0 }, { x: 0 }]);
      dz ||= ch.events.some((e) => e.type === 'dizzy' && e.who === 1);
    }
    ok(dz, 'el OLOR A PATA (media barra) de tu chizito marea al rival');
    // Sin la barra llena no sale.
    const no = createMatch([me, broccoliFighter(1)]);
    for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(no, [{ x: 0 }, { x: 0 }]);
    stepMatch(no, [{ x: 0, power: true }, { x: 0 }]);
    ok(!no.f[0].pw, 'sin la barra de PODER llena no hay poder');
  }

  ok(rivalFighter(2).jelly === true && !rivalFighter(3).jelly, 'el HUEVO es de gelatina (la quinoa no)');

  // ── Simetría con el frente REAL (cara +Z): en un arquetipo simétrico, Q (izquierdo) y W (derecho) recorren lo mismo ──
  {
    const arq = (id) => fighterFromSnapshot(JSON.parse(fs.readFileSync(`src/creature/fixtures/arq/${id}.snapshot.json`, 'utf8')));
    // Arco planeado (carga → fin) y cuadros hasta pegar, con el brócoli quieto a 4,5 cm (misma lógica que fight-probe.mjs).
    const swing = (P, quad) => {
      const m = fight(P);
      const pin = () => { m.f[1].x = m.f[0].x + 0.045; m.f[1].stun = 9999; };
      for (let i = 0; i < 20; i++) { pin(); stepMatch(m, [{ x: 0 }, { x: 0 }]); }
      pin();
      const t0 = m.frame;
      stepMatch(m, [{ x: 0, quad }, { x: 0 }]);
      let arc = 0, at = -1;
      for (let i = 0; i < 160 && at < 0; i++) {
        const s = m.f[0].limbs.find((q) => q.phase === 'windup');
        if (s && !arc) arc = s.target - s.windup;
        if (m.events.some((e) => e.type === 'hit' && e.by === 0)) at = m.frame - t0;
        pin();
        stepMatch(m, [{ x: 0 }, { x: 0 }]);
      }
      return { arc, at };
    };
    for (const id of ['boxeador', 'mazo', 'chupetin2']) {
      const P = arq(id);
      const L = swing(P, 'LA'), R = swing(P, 'RA');
      ok(L.at > 0 && R.at > 0, `${id}: los dos brazos pegan (izq ${L.at} c, der ${R.at} c)`);
      ok(Math.abs(L.arc - R.arc) <= 0.15 * Math.max(L.arc, R.arc), `${id}: mismo arco a los dos lados (izq ${L.arc.toFixed(2)}, der ${R.arc.toFixed(2)} rad)`);
      ok(Math.abs(L.at - R.at) <= 2, `${id}: mismos cuadros hasta pegar (izq ${L.at}, der ${R.at})`);
    }
  }

  // ── T3: rápido / cargado, gancho, barrida, pasito, atajada, guardia rota ──
  {
    const box = fighterFromSnapshot(JSON.parse(fs.readFileSync('src/creature/fixtures/arq/boxeador.snapshot.json', 'utf8')));
    // Pega con Q manteniéndolo `hold` cuadros (con `down` = gancho/barrida); el rival quieto a `gap`. Devuelve el primer golpe.
    const press = (P, quad, hold, { gap = 0.045, down = false, foeGuard = false, frames = 120, loose = false } = {}) => {
      const m = fight(P);
      const pin = () => { m.f[1].x = m.f[0].x + gap; };
      for (let i = 0; i < 20; i++) { pin(); stepMatch(m, [{ x: 0 }, { x: 0, guard: foeGuard }]); }
      let hit = null, at = -1;
      const ev = [];
      for (let i = 0; i < frames && !hit; i++) {
        if (!foeGuard) m.f[1].stun = Math.max(m.f[1].stun, 2);
        if (!loose || i === 0) pin();
        stepMatch(m, [{ x: 0, down, quad: i === 0 ? quad : undefined, ...(hold >= 0 ? { quadHeld: i < hold ? quad : null } : {}) }, { x: 0, guard: foeGuard }]);
        for (const e of m.events) { ev.push(e); if (e.type === 'hit' && e.by === 0) { hit = e; at = i; } }
      }
      return { m, hit, at, ev };
    };
    const quick = press(box, 'LA', 2), full = press(box, 'LA', 40), plain = press(box, 'LA', -1);
    ok(quick.hit && full.hit, `rápido y cargado pegan (${quick.hit?.damage.toFixed(1)} / ${full.hit?.damage.toFixed(1)})`);
    ok(quick.hit && full.hit && full.hit.damage > quick.hit.damage * 1.6, `el cargado pega mucho más que el rápido (${full.hit?.damage.toFixed(1)} vs ${quick.hit?.damage.toFixed(1)})`);
    ok(quick.at < full.at, `el rápido sale antes (${quick.at} vs ${full.at} cuadros)`);
    ok(plain.hit && quick.hit && quick.hit.damage < plain.hit.damage, 'tocar y soltar = rápido (pega menos que el golpe normal de la máquina)');
    // Carga completa contra la guardia: la rompe.
    const brk = press(box, 'LA', 40, { foeGuard: true });
    ok(brk.ev.some((e) => e.type === 'guardBreak' && e.who === 1), 'la carga completa rompe la guardia');
    // Gancho: levanta al rival.
    const up = press(box, 'LA', 0, { down: true });
    ok(up.ev.some((e) => e.type === 'launch'), `↓ + Q = gancho que levanta (${up.ev.filter((e) => e.type === 'hit').length} golpes)`);
    // Barrida: derriba y el derribado no recibe.
    const sw = press(box, 'LL', 0, { down: true, gap: 0.04, frames: 160 });
    ok(sw.ev.some((e) => e.type === 'down') && sw.m.f[1].down > 0, 'barrida (↓ + A) derriba');
    // Desde donde se pelea de verdad (6 cm) y con cualquiera de las dos piernas; el gancho, igual.
    for (const [q, what] of [['LL', 'down'], ['RL', 'down'], ['LA', 'launch'], ['RA', 'launch']])
      ok(press(box, q, 0, { down: true, gap: 0.06, frames: 160, loose: true }).ev.some((e) => e.type === what), `↓ + ${q} a 6 cm: ${what === 'down' ? 'derriba' : 'levanta'}`);
    // Pasito: doble toque de flecha.
    const d = fight(box);
    d.f[1].x = d.f[0].x + 0.2;
    const x0 = d.f[0].x;
    const seq = [1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
    let dashed = false;
    for (const x of seq) { stepMatch(d, [{ x }, { x: 0 }]); dashed ||= d.events.some((e) => e.type === 'dash'); }
    ok(dashed && d.f[0].x - x0 > 0.025, `doble toque = pasito (${((d.f[0].x - x0) * 100).toFixed(1)} cm)`);
    const back = fight(box);
    back.f[1].x = back.f[0].x + 0.2;
    for (const x of [-1, 0, -1]) stepMatch(back, [{ x }, { x: 0 }]);
    ok(back.f[0].inv > 0, 'el pasito atrás es invulnerable al principio');
    // Atajada: apretar la guardia justo antes del golpe.
    // Primero una corrida sin guardia para saber en qué cuadro llega el golpe; después D 5 cuadros antes.
    const run = (guardAt) => {
      const pr = fight(box);
      let hitAt = -1, parried = false;
      for (let i = 0; i < 120 && hitAt < 0 && !parried; i++) {
        pr.f[1].x = pr.f[0].x + 0.045;
        stepMatch(pr, [{ x: 0, guard: guardAt >= 0 && i >= guardAt }, { x: 0, move: i === 0 ? 'zanahoriazo' : undefined }]);
        if (pr.events.some((e) => e.type === 'hit' && e.by === 1)) hitAt = i;
        parried ||= pr.events.some((e) => e.type === 'parry');
      }
      return { pr, hitAt, parried };
    };
    const { hitAt } = run(-1);
    const { pr, parried } = run(hitAt - 5);
    ok(parried && pr.f[1].lock >= FIGHT.parry.open - 2, 'D justo antes del impacto = atajada (el otro queda abierto)');
    // 4 bloqueos seguidos rompen la guardia.
    const gb = fight(box);
    let broke = false;
    for (let i = 0; i < 600 && !broke; i++) {
      gb.f[1].x = gb.f[0].x + 0.045;
      stepMatch(gb, [{ x: 0, guard: i > 5 }, { x: 0, punch: i % 40 === 10 }]);
      broke ||= gb.events.some((e) => e.type === 'guardBreak' && e.who === 0);
    }
    ok(broke, '4 bloqueos en 3 s rompen la guardia');
  }

  // ── T4: poder en dos mitades (media = lo armado, también como remate; llena = olor a pata) y según lo armado ──
  {
    const arq = (id) => { const P = fighterFromSnapshot(JSON.parse(fs.readFileSync(`src/creature/fixtures/arq/${id}.snapshot.json`, 'utf8'))); P.power = 'queso'; return P; };
    const superKind = (id) => {
      const m = fight(arq(id));
      m.f[1].x = m.f[0].x + 0.05;
      m.f[0].meter = FIGHT.powerUse.half;
      let kind = null;
      for (let i = 0; i < 5 && !kind; i++) { stepMatch(m, [{ x: 0, power: i === 0 }, { x: 0 }]); for (const e of m.events) if (e.type === 'power') kind = e.kind; }
      return kind;
    };
    ok(['boxeador', 'chupetin2', 'mazo', 'pinchudo', 'tanque'].every((id) => superKind(id) === 'olor'),
      `media barra = olor a pata con cualquier armado (${['boxeador', 'chupetin2', 'mazo', 'pinchudo', 'tanque'].map(superKind).join(', ')})`);
    // El olor a pata NO saca vida (pedido del usuario): sólo marea y frena al brócoli quieto a 5 cm.
    for (const id of ['boxeador', 'chupetin2', 'mazo', 'pinchudo']) {
      const m = fight(arq(id));
      m.f[0].meter = FIGHT.powerUse.half;
      const hp0 = m.f[1].hp;
      let dizzy = false;
      for (let i = 0; i < 200; i++) { m.f[1].x = m.f[0].x + 0.05; stepMatch(m, [{ x: 0, power: i === 0 }, { x: 0 }]); dizzy ||= m.f[1].dizzyT > 0; }
      ok(m.f[1].hp === hp0 && dizzy, `${id}: el olor a pata marea sin sacar vida (${(hp0 - m.f[1].hp).toFixed(1)})`);
    }
    // Remate: acertar y apretar E con media barra.
    {
      const m = fight(arq('boxeador'));
      m.f[0].meter = 60;
      let landed = -1, remate = false;
      for (let i = 0; i < 80 && !remate; i++) {
        m.f[1].x = m.f[0].x + 0.045;
        stepMatch(m, [{ x: 0, quad: i === 0 ? 'LA' : undefined, power: landed >= 0 && i === landed + 2 }, { x: 0 }]);
        for (const e of m.events) { if (e.type === 'hit' && e.by === 0 && landed < 0) landed = i; if (e.type === 'power' && e.use === 'remate') remate = true; }
      }
      ok(remate && m.f[0].meter < 30, `E después de acertar = remate (barra ${m.f[0].meter.toFixed(0)})`);
    }
    // Barra llena = CALESITA DEL DOLOR: tres vueltas que pegan.
    {
      const m = fight(arq('boxeador'));
      m.f[1].x = m.f[0].x + 0.05;
      m.f[0].meter = FIGHT.power.max;
      const hp0 = m.f[1].hp;
      let kind = null;
      for (let i = 0; i < 90; i++) { m.f[1].x = m.f[0].x + 0.05; stepMatch(m, [{ x: 0, power: i === 0 }, { x: 0 }]); for (const e of m.events) if (e.type === 'power') kind = e.kind; }
      ok(kind === 'trompo' && m.f[1].hp < hp0 - 8 && m.f[0].meter < 10, `barra llena = calesita del dolor (saca ${(hp0 - m.f[1].hp).toFixed(1)})`);
    }
  }

  // ── Abierto: pegarle justo después de su ataque saca más; aporreando, no (y no le corta el ataque) ──
  {
    const { MOVES } = await server.ssrLoadModule('/src/creature/fight/moves.ts');
    const box = fighterFromSnapshot(JSON.parse(fs.readFileSync('src/creature/fixtures/arq/boxeador.snapshot.json', 'utf8')));
    const hit = (t, mash) => {
      const m = createMatch([box, broccoliFighter(1)]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      m.f[0].x = m.f[1].x - 0.045;
      if (t) m.f[1].mv = { id: 'zanahoriazo', t, hit: [true] };
      if (mash) Object.assign(m.f[0], { repeat: 3, lastStrikeF: m.frame });
      for (let i = 0; i < 40; i++) {
        stepMatch(m, [{ x: 0, quad: i === 0 ? 'LA' : undefined }, { x: 0 }]);
        const e = m.events.find((q) => q.type === 'hit' && q.by === 0);
        if (e) return { d: e.damage, open: !!e.open, cut: !m.f[1].mv };
      }
      return null;
    };
    const plain = hit(0), open = hit(MOVES.zanahoriazo.hits[0].to + 2), mash = hit(MOVES.zanahoriazo.hits[0].to + 2, true), early = hit(1, true);
    ok(plain && open?.open && open.d > plain.d * 1.3 && open.cut, `abierto saca más (${plain?.d.toFixed(1)} → ${open?.d.toFixed(1)})`);
    ok(mash && !mash.open && mash.d < plain.d * 0.6 && early && !early.cut, `aporreando no: saca ${mash?.d.toFixed(1)} y no le corta el ataque`);
  }

  // ── Balance: frente a una carga LENTA en alcance, el rival la corta con su ataque más rápido y no se cubre ──
  {
    const mazo = fighterFromSnapshot(JSON.parse(fs.readFileSync('src/creature/fixtures/arq/mazo.snapshot.json', 'utf8')));
    const m = createMatch([mazo, broccoliFighter(1)]);
    for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
    m.f[0].x = m.f[1].x - 0.045;
    Object.assign(m.f[0].limbs[m.f[0].arms[0]], { phase: 'windup', t: 0, charge: 30 });
    const ai = newAi(5, 1);
    let cut = false, guarded = false;
    for (let i = 0; i < 200 && !cut; i++) { const inp = aiInput(m, ai, 1); cut = inp.move === 'zanahoriazo'; guarded ||= !!inp.guard; }
    ok(cut && !guarded, `el brócoli corta la carga lenta con el zanahoriazo y no se cubre (${cut}, guardia ${guarded})`);
  }

  // ── O1: sincronía por pasos: dos lados con la red atrasada distinto simulan la MISMA pelea ──
  {
    const { Lockstep, hashMatch, packMatch, unpackMatch } = await server.ssrLoadModule('/src/creature/fight/net.ts');
    const box = () => fighterFromSnapshot(JSON.parse(fs.readFileSync('src/creature/fixtures/arq/boxeador.snapshot.json', 'utf8')));
    const wire = [[], []]; // mensajes en viaje hacia cada lado: { at, f, i }
    let now = 0;
    const side = (me, lag) => ({ me, m: createMatch([box(), box()]), ai: newAi(11 + me, 2), ls: new Lockstep(me, (f, i) => wire[1 - me].push({ at: now + lag(), f, i })), stalls: 0 });
    let r = 7;
    const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
    const S = [side(0, () => 1 + Math.floor(rnd() * 3)), side(1, () => 2 + Math.floor(rnd() * 9))];
    const hashes = [[], []];
    for (now = 0; now < 1500; now++) for (const s of S) {
      wire[s.me] = wire[s.me].filter((w) => (w.at <= now ? (s.ls.recv(w.f, w.i), false) : true));
      if (s.ls.wants()) s.ls.push(aiInput(s.m, s.ai, s.me));
      const pair = s.ls.take();
      if (!pair) { s.stalls++; continue; }
      stepMatch(s.m, pair);
      if (s.m.frame % 60 === 0) hashes[s.me].push(hashMatch(s.m));
    }
    const n = Math.min(hashes[0].length, hashes[1].length);
    ok(n >= 10 && hashes[0].slice(0, n).every((h, k) => h === hashes[1][k]), `lockstep: ${n} huellas iguales en los dos lados (esperas ${S[0].stalls} / ${S[1].stalls})`);
    ok(S[0].m.f[0].hp < 100 || S[0].m.f[1].hp < 100, 'lockstep: en la pelea sincronizada se pegan de verdad');
    // Reenvío: el estado pasado por JSON sigue la MISMA pelea (sin Infinity/undefined que se pierdan), y `since` rehace lo simulado.
    const L0 = S[0].ls, n0 = L0.next - 40;
    const redo = L0.since(n0);
    ok(redo && redo.length === 40 && !L0.since(L0.next - 700), 'lockstep: guarda los últimos pasos para rehacer (y no más de 10 s)');
    const a = createMatch([box(), box()]), feed = [];
    let q = 3;
    const rq = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 2400; k++) feed.push([{ x: rq() < 0.3 ? -1 : rq() < 0.5 ? 1 : 0, punch: rq() < 0.05, kick: rq() < 0.03, guard: rq() < 0.1 }, { x: 1, punch: rq() < 0.06, up: rq() < 0.02 }]);
    for (let k = 0; k < 900; k++) stepMatch(a, feed[k]);
    const b = createMatch([box(), box()]);
    Object.assign(b, unpackMatch(packMatch(a)));
    let same = true;
    for (let k = 900; k < 2400 && same; k++) { stepMatch(a, feed[k]); stepMatch(b, feed[k]); same = hashMatch(a) === hashMatch(b); }
    ok(same && packMatch(a) === packMatch(b), `reenvío: el estado por JSON sigue igual 1500 cuadros (fase ${a.phase}, vida ${a.f[0].hp.toFixed(1)} / ${a.f[1].hp.toFixed(1)})`);
  }

  // ── T5: ataques hechos a mano (moves.ts): cada uno pega dentro de su ventana y respeta su tipo de guardia ──
  {
    const { MOVES, RIVAL_MOVES } = await server.ssrLoadModule('/src/creature/fight/moves.ts');
    const box = fighterFromSnapshot(JSON.parse(fs.readFileSync('src/creature/fixtures/arq/boxeador.snapshot.json', 'utf8')));
    const run = (id, guard, R = broccoliFighter(1)) => {
      const m = createMatch([box, R]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      m.f[0].x = m.f[1].x - Math.min(0.05, MOVES[id].reach * 0.8);
      for (let i = 0; i < 20; i++) stepMatch(m, [{ x: 0, guard }, { x: 0 }]);
      let hit = null, at = -1, gb = false;
      for (let i = 0; i < MOVES[id].total + 5 && !hit; i++) {
        stepMatch(m, [{ x: 0, guard }, { x: 0, move: i === 0 ? id : undefined }]);
        for (const e of m.events) { if (e.type === 'hit' && e.by === 1) { hit = e; at = i; } if (e.type === 'guardBreak') gb = true; }
      }
      return { hit, at, gb };
    };
    ok(RIVAL_MOVES['EL BROCOLOCO'].length >= 4 && broccoliFighter(1).moves?.length >= 4, 'el brócoli tiene sus ataques');
    for (const id of RIVAL_MOVES['EL BROCOLOCO']) {
      const mv = MOVES[id];
      const open = run(id, false);
      const w = mv.hits[0];
      ok(open.hit && !open.hit.blocked && open.at >= w.from - 2 && open.at <= mv.hits[mv.hits.length - 1].to + 2, `${id}: pega en su ventana (cuadro ${open.at}, ventana ${w.from}–${w.to})`);
      const g = run(id, true);
      if (mv.guard === 'block') ok(g.hit?.blocked, `${id}: se bloquea`);
      if (mv.guard === 'break') ok(g.gb, `${id}: rompe la guardia`);
    }
    // HUEVO REDURO: pinchazo largo (se bloquea) y látigo bajo (no se bloquea y derriba).
    for (const id of RIVAL_MOVES['EL HUEVO REDURO']) {
      const mv = MOVES[id];
      const open = run(id, false, rivalFighter(2));
      ok(open.hit && !open.hit.blocked, `huevo ${id}: pega (cuadro ${open.at})`);
      const g = run(id, true, rivalFighter(2));
      ok(mv.guard === 'low' ? g.hit && !g.hit.blocked : g.hit?.blocked, `huevo ${id}: guardia ${mv.guard}`);
    }
    ok(rivalFighter(2).moves?.length >= 2, 'el huevo tiene sus ataques');
    for (const id of ['canon', 'mazazo']) {
      const open = run(id, false, rivalFighter(3));
      ok(open.hit && !open.hit.blocked, `quinoa ${id}: pega (cuadro ${open.at})`);
      const g = run(id, true, rivalFighter(3));
      ok(MOVES[id].guard === 'break' ? g.gb : g.hit?.blocked, `quinoa ${id}: guardia ${MOVES[id].guard}`);
    }
    {
      const m = createMatch([box, rivalFighter(3)]);
      for (let i = 0; i < FIGHT.introFrames; i++) stepMatch(m, [{ x: 0 }, { x: 0 }]);
      const x0 = m.f[1].x;
      let inv = 0;
      for (let i = 0; i < 60; i++) { stepMatch(m, [{ x: 0 }, { x: 0, move: i === 0 ? 'derrumbe' : undefined }]); if (m.f[1].inv > 0) inv++; }
      ok(inv >= 25 && Math.abs(m.f[1].x - x0) > 0.04, `quinoa derrumbe: invulnerable ${inv} cuadros y se rearma ${((Math.abs(m.f[1].x - x0)) * 100).toFixed(1)} cm más allá`);
    }
    // La IA del brócoli usa sus ataques (no las piñas del motor).
    const m = createMatch([box, broccoliFighter(1)]);
    const ai = newAi(5, 2);
    const used = new Set();
    for (let fr = 0; fr < 60 * 40; fr++) {
      const inp = aiInput(m, ai, 1);
      if (inp.move) used.add(inp.move);
      stepMatch(m, [{ x: 0 }, inp]);
    }
    ok(used.size >= 3, `la IA del brócoli usa varios ataques (${[...used]})`);
  }

  // ── Rendimiento: 40 extremidades, dos luchadores ──
  {
    const m = fight(fighterFromSnapshot(snap('F40')));
    const t0 = performance.now();
    for (let i = 0; i < 600; i++) stepMatch(m, [{ x: i % 120 < 60 ? 1 : -1, punch: i % 20 === 0 }, { x: 0 }]);
    const ms = (performance.now() - t0) / 600;
    console.log(`  F40: ${ms.toFixed(3)} ms por paso`);
    ok(ms < 2, `F40 simula rápido (${ms.toFixed(3)} ms por paso)`);
  }
} finally {
  await server.close();
}
console.log(`pelea: ${pass} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
