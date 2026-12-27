// Panel "ESTRUCTURA DETECTADA" en el juego real: carga A–E y vegetal, cambia el frente, resalta, clava y deshace.
// Uso: node scripts/creature-ui-test.mjs [outDir]   (con `npm run dev` corriendo)
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] ?? 'docs/creature/capturas';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:5173/?capture&dev');
await page.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 300000 });

let offFailed = false;
// Con el flag apagado la app es la de siempre: ni panel ni controlador ni el módulo del intérprete.
{
  const off = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const loaded = [];
  off.on('request', (r) => loaded.push(r.url()));
  await off.goto('http://localhost:5173/?capture');
  await off.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 300000 });
  await off.waitForTimeout(1500);
  const st = await off.evaluate(() => ({ panel: !!document.getElementById('cs-panel'), ctl: !!window.__creature, err: document.body.dataset.error ?? null }));
  const offOk = !st.panel && !st.ctl && !st.err && !loaded.some((u) => /creature\/(install|ui)/.test(u));
  console.log(`${offOk ? 'OK ' : 'FALLA'} sin ?dev: sin panel, sin controlador y sin cargar el intérprete`);
  if (!offOk) offFailed = true;
  await off.close();
}
let bad = 0;
const ok = (c, msg) => { if (!c) bad++; console.log(`${c ? 'OK ' : 'FALLA'} ${msg}`); };

await page.waitForFunction(() => !!window.__creature, null, { timeout: 120000 });
await page.evaluate(() => { window.__panel = window.__creature; });
const snap = async (name) => {
  const data = await page.evaluate(() => window.__chizito.renderFrames(6));
  await page.screenshot({ path: `${out}/panel-${name}.png` });
  return data;
};
const txt = () => page.evaluate(() => document.getElementById('cs-panel').innerText);

let t = await txt();
ok(/ESTRUCTURA DETECTADA/.test(t), 'el panel aparece con el chizito solo');

for (const id of ['A', 'B', 'C', 'D', 'E', 'veg']) {
  const r = await page.evaluate(async (id) => {
    const p = window.__panel;
    await p.loadCreature(id);
    const s = p.state();
    return { limbs: s.analysis.limbs.length, deco: s.analysis.decorative.length, ms: s.ms, text: document.getElementById('cs-panel').innerText };
  }, id);
  ok(r.limbs >= 0 && /sobresale/.test(r.text) === (r.limbs > 0 || /vara/.test(r.text)), `${id}: ${r.limbs} extremidades, ${r.deco} decorativas, panel ${r.ms.toFixed(0)} ms`);
  ok(r.ms < 1500, `${id}: recalcula en < 1,5 s`);
  await page.evaluate(() => window.__chizito.renderFrames(8));
  await snap(id);
}

// Rol final de cada extremidad (batería de golpes): qué hace cada una o por qué no.
for (const [id, want] of [['S2', ['fuera del arco (160°)', 'ejecuta: estocada']], ['S4', [/pierde contra palito 4 \(0,3\d vs 0,4\d\)/, 'ejecuta: estocada']], ['S5', ['ejecuta: barrida', /pierde contra palito 2 \(0,3\d vs 0,3\d\)/]], ['S6', ['apiñada: comparte con 3 vecinas', /capacidad bajo el mínimo \(0,2\d de 0,30\)/, 'ejecuta: golpe alto']]]) {
  const t2 = await page.evaluate(async (id) => { await window.__panel.loadCreature(id); window.__chizito.renderFrames(4); return document.getElementById('cs-panel').innerText; }, id);
  ok(want.every((w) => (typeof w === 'string' ? t2.includes(w) : w.test(t2))), `${id}: el panel muestra ${want.map(String).join(' y ')}`);
  await page.evaluate(() => { document.querySelector('.cs-body').scrollTo(0, 0); document.getElementById('cs-panel').scrollTo(0, 0); });
  await snap(id);
}

// El giro de 180° cambia el DATO (Construction.front = creature.front): S2 deja el brazo trasero al frente, igual que si el frente viene del archivo.
{
  const read = () => page.evaluate(() => {
    const st = window.__panel.state();
    return { front: window.__chizito.construction.front.toArray().map((v) => Math.round(v)), texts: st.model.limbs.map((l) => l.strike.text), angles: st.analysis.limbs.map((l) => Math.round(l.profile.angleDeg)), facing: st.analysis.profile2D.facing, saved: JSON.parse(window.__chizito.persistence.toJSON()).creature.front.direction.map((v) => Math.round(v)) };
  });
  await page.evaluate(() => window.__panel.loadCreature('S2'));
  const before = await read();
  await page.click('button[data-facing="-1"]');
  const after = await read();
  ok(before.front.join() === '0,-1,0' && after.front.join() === '0,1,0' && after.saved.join() === '0,1,0', `el giro cambia el frente del dato: Construction.front ${before.front} → ${after.front} y el archivo guarda ${after.saved}`);
  ok(before.angles[0] > 140 && /^fuera del arco/.test(before.texts[0]) && before.texts[1] === 'ejecuta: estocada' && before.facing === 1, `S2 antes: brazo 1 a ${before.angles[0]}° ("${before.texts[0]}"), brazo 2 "${before.texts[1]}"`);
  ok(after.angles[0] < 40 && after.texts[0] === 'ejecuta: estocada' && after.angles[1] > 140 && /^fuera del arco/.test(after.texts[1]) && after.facing === -1, `S2 tras el giro: brazo 1 a ${after.angles[0]}° con "${after.texts[0]}", brazo 2 "${after.texts[1]}"`);
  // Igual que cuando el frente viene del archivo (creature.front = +Y).
  const fromFile = await page.evaluate(async () => {
    const t = JSON.parse(await (await fetch('/assets/creatures/S2.json')).text());
    t.creature.front.direction = [0, 1, 0];
    window.__panel.loadCreature('A');
    return JSON.stringify(t);
  });
  await page.waitForTimeout(300);
  await page.evaluate((txt) => { window.__chizito.persistence.loadText(txt, false); window.__panel.refresh(true); }, fromFile);
  const file = await read();
  ok(JSON.stringify({ ...file, saved: 0 }) === JSON.stringify({ ...after, saved: 0 }), `con el frente +Y venido del archivo el panel da lo mismo que tras el giro (${file.texts.join(' | ')})`);
  await page.evaluate(() => window.__panel.loadCreature('S2'));
  await page.click('button[data-facing="-1"]');
  await page.click('button[data-facing="1"]');
  const back = await read();
  ok(back.front.join() === '0,-1,0' && back.facing === 1 && back.texts[1] === 'ejecuta: estocada', 'volver al frente de fábrica deja el dato y el análisis como al principio');
  await page.evaluate(() => window.__panel.loadCreature('A'));
}

// El giro de 180° entra al historial: Ctrl+Z lo revierte (el frente del dato y el panel), Ctrl+Y y Ctrl+Shift+Z lo rehacen.
{
  const read = () => page.evaluate(() => { const st = window.__panel.state(); return { front: window.__chizito.construction.front.toArray().map((v) => Math.round(v)), facing: st.analysis.profile2D.facing, texts: st.model.limbs.map((l) => l.strike.text), pieces: st.snapshot.pieces.length, hasPanelBtn: document.querySelector('button[data-facing="-1"]').classList.contains('on') }; });
  const settle = () => page.waitForTimeout(600);
  await page.evaluate(() => window.__panel.loadCreature('S2'));
  const s0 = await read();
  await page.click('button[data-facing="-1"]');
  const s1 = await read();
  await page.keyboard.press('Control+z');
  await settle();
  const s2 = await read();
  await page.keyboard.press('Control+y');
  await settle();
  const s3 = await read();
  await page.keyboard.press('Control+z');
  await settle();
  const s4 = await read();
  await page.keyboard.press('Control+Shift+z');
  await settle();
  const s5 = await read();
  ok(s0.front.join() === '0,-1,0' && s1.front.join() === '0,1,0' && s1.facing === -1, `girar: el frente del dato pasa de ${s0.front} a ${s1.front}`);
  ok(s2.front.join() === '0,-1,0' && s2.facing === 1 && s2.pieces === s0.pieces && JSON.stringify(s2.texts) === JSON.stringify(s0.texts) && s2.hasPanelBtn === s0.hasPanelBtn, `Ctrl+Z revierte el giro: frente ${s2.front}, el panel vuelve a "${s2.texts.join(' | ')}" y la criatura sigue cargada`);
  ok(s3.front.join() === '0,1,0' && s3.facing === -1 && JSON.stringify(s3.texts) === JSON.stringify(s1.texts), `Ctrl+Y rehace el giro: frente ${s3.front}, panel "${s3.texts.join(' | ')}"`);
  ok(s4.front.join() === '0,-1,0' && s5.front.join() === '0,1,0' && s5.facing === -1 && JSON.stringify(s5.texts) === JSON.stringify(s1.texts), `Ctrl+Z y Ctrl+Shift+Z también deshacen y rehacen el giro (frente ${s4.front} → ${s5.front})`);
  // Apretar el botón que ya está activo no deja un paso vacío en el historial.
  await page.click('button[data-facing="-1"]');
  await page.keyboard.press('Control+z');
  await settle();
  const s6 = await read();
  ok(s6.front.join() === '0,-1,0' && s6.pieces === s0.pieces, 'apretar el giro cuando ya está girado no agrega un paso vacío: un Ctrl+Z revierte el giro real');
  await page.evaluate(() => window.__panel.loadCreature('A'));
}

// Regresión del panel (botones, selector, tooltips, scroll) tras los cambios de CSS (contain, will-change, sin backdrop-filter).
{
  const R = await page.evaluate(() => { const b = document.querySelector('.cs-min'); return { title: b?.getAttribute('title') ?? '', collapsedBefore: document.getElementById('cs-panel').classList.contains('cs-min-collapsed') }; });
  ok(R.title.length > 0 && !R.collapsedBefore, `el botón de plegar tiene tooltip ("${R.title}")`);
  await page.click('.cs-min');
  ok(await page.evaluate(() => document.getElementById('cs-panel').classList.contains('cs-min-collapsed')), 'botón plegar: pliega el panel');
  await page.click('.cs-min');
  ok(await page.evaluate(() => !document.getElementById('cs-panel').classList.contains('cs-min-collapsed')), 'botón plegar: lo vuelve a desplegar');
  await page.selectOption('.cs-select', 'B');
  await page.waitForFunction(() => window.__panel.state().snapshot.pieces.length === 5 && window.__panel.state().analysis.limbs.length === 4, null, { timeout: 60000 });
  ok(true, 'el selector del panel carga una criatura (B)');
  await page.evaluate(() => window.__panel.loadCreature('D'));
  const box = await page.evaluate(() => { const r = document.getElementById('cs-panel').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, scrollable: document.getElementById('cs-panel').scrollHeight > document.getElementById('cs-panel').clientHeight }; });
  await page.mouse.move(box.x, box.y);
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(250);
  const sc = await page.evaluate(() => { const p = document.getElementById('cs-panel'); const head = document.querySelector('.cs-head').getBoundingClientRect(); return { top: p.scrollTop, headTop: head.top, panelTop: p.getBoundingClientRect().top + p.clientTop }; });
  ok(box.scrollable && sc.top > 0, `scroll del panel con la rueda (scrollTop ${sc.top})`);
  ok(Math.abs(sc.headTop - sc.panelTop) < 1.5, 'el encabezado sigue pegado arriba mientras se desplaza');
  await page.evaluate(() => { document.getElementById('cs-panel').scrollTo(0, 0); });
}
// Frente: giro de 180° cambia el cartel y la locomoción/acciones se espejan.
await page.evaluate(() => window.__panel.loadCreature('A'));
const f1 = await page.evaluate(() => window.__panel.state().analysis.profile2D.facing);
await page.click('button[data-facing="-1"]');
const f2 = await page.evaluate(() => window.__panel.state().analysis.profile2D.facing);
ok(f1 === 1 && f2 === -1, 'el selector de frente cambia el frente (1 → −1)');
ok(/FRENTE ←/.test(await page.evaluate(() => document.querySelector('.cs-profilebox').innerHTML)), 'cartel "FRENTE ←" tras el giro');
await snap('A-giro180');
await page.click('button[data-facing="1"]');

// Resaltado por hover sobre una fila.
const hl = await page.evaluate(() => {
  const row = document.querySelector('.cs-row[data-id]');
  row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  return { hover: window.__panel.state().hover, id: row.dataset.id };
});
ok(hl.hover === hl.id, 'pasar el mouse por una fila resalta esa extremidad');
await snap('A-resaltado');

// Clavar → deshacer → rehacer actualizan el panel.
await page.evaluate(async () => { await window.__panel.loadCreature('C'); await window.__panel.loadCreature('A'); });
const n0 = await page.evaluate(() => window.__panel.state().snapshot.pieces.length);
await page.evaluate(() => window.__chizito.interaction.undo());
await page.waitForTimeout(600);
const n1 = await page.evaluate(() => window.__panel.state().snapshot.pieces.length);
await page.evaluate(() => window.__chizito.interaction.redo());
await page.waitForTimeout(600);
const n2 = await page.evaluate(() => window.__panel.state().snapshot.pieces.length);
ok(n1 !== n0 || n0 <= 1, `deshacer actualiza el panel (${n0} → ${n1})`);
ok(n2 === n0, `rehacer lo restituye (${n2})`);

// Avisos: E (chizito montado con palitos) y vegetal.
await page.evaluate(() => window.__panel.loadCreature('E'));
t = await txt();
ok(/2\.º nivel|segundo nivel|deuda/i.test(t) || /vara pasante/.test(t), 'E muestra aviso/deuda o vara pasante');
await snap('E-avisos');

console.log(errors.length ? 'errores de página: ' + [...new Set(errors)].slice(0, 5).join(' | ') : 'sin errores de página');
await browser.close();
process.exit(bad || offFailed ? 1 : 0);
