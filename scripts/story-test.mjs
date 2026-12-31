// La historia de corrido, en el navegador, por partes a la vez: (D) caminar → la torta → volver caminando → armado; (A) trepar → la cima →
// bajada → vuelo → emboscada → constructor; (C) que se te apague la vela; (B) PELEA (3 rivales) → constructor (avión) → vuelo → constructor (ruedas) → carrera.
// Uso: node scripts/story-test.mjs   (con `npm run dev` corriendo). Los golpes se simulan bajándole la vida al rival.
import { chromium } from 'playwright';
const URL = process.env.URL ?? 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ok = 0, bad = 0;
const check = (name, v) => { v ? ok++ : bad++; console.log(v ? 'OK   ' : 'FALLA', name); };
const boot = async (stage) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const ev = (f, a) => page.evaluate(f, a);
  /** Avanza el juego de a `n` cuadros hasta que `f` dé verdadero. */
  const until = async (f, n = 30, max = 60) => { for (let i = 0; i < max; i++) { if (await ev(f)) return true; await ev((n) => void window.__chizito.renderFrames(n), n); } return ev(f); };
  await page.goto(`${URL}?capture&seed=3&calidad=5&mision=${stage}`);
  await page.waitForFunction(() => document.body.dataset.ready && window.__adv && window.__fight, null, { timeout: 120000 });
  await ev(async () => { window.__chizito.persistence.loadText(await (await fetch('/assets/creatures/criatura-20261011-1623.json')).text()); });
  // Sin el velo del tutorial (tiene su prueba: coach-test.mjs) y con el botón de la etapa.
  await page.addStyleTag({ content: '#coach{visibility:hidden!important}' });
  await page.waitForTimeout(400);
  const btn = () => ev(() => window.__adv.btn.textContent);
  /** Una papita en cada pierna, como la deja el mouse (coach-test.mjs): de esquí o de rueda. */
  const shoe = (at) => ev((at) => {
    const P = window.__chizito.persistence, b = JSON.parse(P.toJSON());
    const legs = b.pieces.filter((p) => p.type !== 'ketchup' && p.parentId === b.pieces[0].parentId && p.attach.entryPoint[0] < -0.01);
    b.pieces.push(...legs.map((l, i) => ({ id: 'PIE' + i, type: 'papita', parentId: l.id, seed: 9 + i, attach: { mode: 'tail', spin: 0, ...at } })));
    P.loadText(JSON.stringify(b));
  }, at);
  return { shoe, page, ev, until, btn, press: () => ev(() => window.__adv.btn.click()), errs, // (La cámara vuelve volando a la zona de armado: 2 s.)
    builder: () => until(() => !document.body.classList.contains('adv') && !window.__fight.isOpen() && !window.__chizito.rig.inIntro, 40) };
};

/** Etapa 1: llega a la torta, no tiene brazos y VUELVE CAMINANDO al armado. */
const walk = async () => {
  const { page, ev, until, btn, press, errs, builder } = await boot(1);
  check('etapa 1: ¡A CORRER!', (await btn()) === '¡A CORRER!');
  await press();
  check('sale a caminar', await until(() => window.__adv.mission()?.id !== 'vuelta' && !!window.__adv.state(), 5, 20));
  const goal = () => ev(() => { const o = window.__adv.mission().steps.at(-1); Object.assign(window.__adv.state(), { x: o.x, z: o.z }); });
  await ev(() => void window.__chizito.renderFrames(30));
  await goal();
  check('en la torta se da cuenta: necesita brazos', await until(() => /sin brazos/.test(document.querySelector('#adv .sub').textContent), 10, 40));
  check('y vuelve CAMINANDO (no aparece en el armado)', await until(() => window.__adv.mission()?.id === 'vuelta', 10, 60) && await ev(() => document.body.classList.contains('adv')));
  await ev(() => void window.__chizito.renderFrames(30));
  await goal();
  check('al llegar, el armado', await builder());
  await page.waitForTimeout(400);
  check('etapa 2: ¡A TREPAR!', (await btn()) === '¡A TREPAR!' && await ev(() => /AHORA PONELE BRAZOS PARA TREPAR/.test(document.querySelector('#adv-mission').textContent)));
  check('caminar sin errores' + (errs.length ? ': ' + errs[0] : ''), errs.length === 0);
};

const first = async () => {
  const { page, ev, until, btn, press, errs, builder } = await boot(2);
  const cheat = (what) => ev((w) => { window.__chizito.renderFrames(4); window.__adv.climb().cheat(w); }, what);
  await press();
  check('con brazos también se camina hasta la torta', await until(() => !!window.__adv.state() && !window.__adv.climb(), 4, 20));
  await ev(() => { window.__chizito.renderFrames(20); const o = window.__adv.mission().steps.at(-1); Object.assign(window.__adv.state(), { x: o.x, z: o.z }); });
  check('al llegar, trepa', await until(() => !!window.__adv.climb(), 4));
  await cheat('slip');
  check('al 75 % resbala', await until(() => window.__adv.climb().debug().mode === 'slip', 2, 30));
  await page.keyboard.press('Space');
  await ev(() => void window.__chizito.renderFrames(20));
  check('y la escena no se saltea', await ev(() => window.__adv.climb().debug().mode === 'slip'));
  check('se agarra justo y sigue subiendo', await until(() => { const d = window.__adv.climb().debug(); return d.mode === 'climb' && d.climb.on >= 0; }, 30, 60));
  await cheat('summit');
  // Arriba está todo: la vela, el globo y la torta que se derrite, y la almendra con la que baja. No pasa por el constructor.
  check('de la cima baja solo, sin volver a armarse', await until(() => window.__adv.climb()?.debug().mode === 'run', 60, 60));
  await cheat('end');
  check('la última rampa lo tira a la mesa', await until(() => window.__adv.climb()?.debug().mode === 'fly', 5, 40));
  check('y cae en la emboscada', await until(() => window.__adv.climb()?.debug().mode === 'ambush', 30, 60));
  check('de la emboscada vuelve al constructor a armarse', await builder());
  await page.waitForTimeout(400);
  check('etapa 4: ¡A PELEAR!', (await btn()) === '¡A PELEAR!');
  check('mitad A sin errores' + (errs.length ? ': ' + errs[0] : ''), errs.length === 0);
};

/** Perder en la bajada: se le apaga la vela y vuelve a largar. */
const losing = async () => {
  const { ev, until, press, errs } = await boot(3);
  const cheat = (what) => ev((w) => { window.__chizito.renderFrames(2); window.__adv.climb().cheat(w); }, what);
  await press();
  await until(() => window.__adv.climb()?.debug().mode === 'top', 2, 40);
  await cheat('go');
  await cheat('late');
  check('a la última caída se apaga la vela', await until(() => window.__adv.climb().debug().mode === 'out', 5, 20));
  check('y vuelve a largar', await until(() => window.__adv.climb().debug().mode === 'run' && window.__adv.climb().debug().tries === 1, 30, 20));
  check('perder sin errores' + (errs.length ? ': ' + errs[0] : ''), errs.length === 0);
};

const second = async () => {
  const { shoe, page, ev, until, btn, press, errs, builder } = await boot(4);
  await press();
  check('empieza la pelea', await until(() => window.__fight.isOpen() && !!window.__fight.match()));
  for (let lvl = 1; lvl <= 3; lvl++) {
    await until(() => window.__fight.match()?.phase === 'fight');
    await ev(() => { const m = window.__fight.match(); m.wins[0] = 1; m.f[1].hp = 0.01; m.f[1].bleed = m.f[1].bleed ?? 0; });
    const over = await until(() => { const m = window.__fight.match(); if (m?.phase === 'fight') m.f[1].hp = 0; return m?.phase === 'over'; }, 60, 40);
    check(`gana contra el rival ${lvl}`, over);
    await page.waitForSelector('#cfh .menu.on button', { timeout: 8000 }).catch(() => {});
    const label = await ev(() => document.querySelector('#cfh .menu.on button')?.textContent ?? '');
    check(`el botón que sigue es "${label}"`, lvl < 3 ? label.startsWith(`Nivel ${lvl + 1}`) : label.startsWith('Seguir'));
    await ev(() => document.querySelector('#cfh .menu.on button')?.click());
  }
  check('vuelve al constructor', await builder());
  await ev(() => void window.__chizito.renderFrames(5));
  await page.waitForTimeout(600);
  check('etapa 5: ¡A VOLAR!, con los dos papeles para elegir', (await btn()) === '¡A VOLAR!' && await ev(() => document.querySelectorAll('#coach .card .btns button').length === 2));
  await press();
  check('sale a volar', await until(() => document.querySelector('#adv')?.classList.contains('flying'), 5, 20));
  const cheat = (what) => ev((w) => window.__adv.climb().cheat(w), what);
  await cheat('finish');
  check('de la caja del kiosco vuelve al constructor', await builder());
  await page.waitForTimeout(400);
  check('etapa 6: ¡AL HORNO! y todavía no se puede (faltan las ruedas)', (await btn()) === '¡AL HORNO!' && await ev(() => { window.__adv.btn.click(); return !window.__adv.state() && !window.__adv.btn.classList.contains('ready'); }));
  await shoe({ entryPoint: [0, 0, 0], direction: [0, 1, 0], depth: 0.022 });
  await page.waitForFunction(() => window.__adv.btn.classList.contains('ready'), null, { timeout: 15000 });
  await press();
  check('larga la carrera', await until(() => window.__adv.climb()?.debug().ready, 2) && await ev(() => { window.__adv.climb().cheat('go'); window.__chizito.renderFrames(3); return window.__adv.climb().debug().phase === 'race'; }));
  await cheat('lose');
  check('si llega otro primero, le cierran la puerta y larga de nuevo', await until(() => window.__adv.climb().debug().mode === 'lose', 5) && await until(() => window.__adv.climb().debug().tries === 1, 20));
  await cheat('go');
  await ev(() => void window.__chizito.renderFrames(3));
  await cheat('last');
  check('si llega primero, termina la historia', await until(() => document.querySelector('#adv .end.on, #adv .over.on') || /HORNO/.test(document.querySelector('#adv')?.textContent ?? ''), 20) && await until(() => window.__adv.climb()?.debug().mode === 'done', 20));
  check('mitad B sin errores' + (errs.length ? ': ' + errs[0] : ''), errs.length === 0);
};

const part = process.argv[2]; // `A`, `B`, `C` o `D`: sólo esa parte
const done = await Promise.allSettled(Object.entries({ A: first, B: second, C: losing, D: walk }).filter(([k]) => !part || k === part).map(([, f]) => f()));
for (const d of done) if (d.status === 'rejected') check(String(d.reason).slice(0, 300), false);
console.log(`historia: ${ok} OK, ${bad} fallas`);
await browser.close();
process.exit(bad ? 1 : 0);
