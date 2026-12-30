// Nivel de cada sonido del juego, tal como sale (sintetizado o archivo): pico y RMS de los 200 ms más fuertes, en dB, y cuándo pega.
// Uso: node scripts/audio-probe.mjs [--write]   (con `npm run dev` corriendo). Con --write corrige `src/audio/levels.json` para que cada
// sonido llegue a su nivel (la música siempre por encima de los efectos). Correrlo al agregar o cambiar un sonido.
import { chromium } from 'playwright';
import fs from 'node:fs';
const LEVELS = new URL('../src/audio/levels.json', import.meta.url);
// La música manda: su meta es el PROMEDIO (−14 dB); los efectos, sus 200 ms más fuertes, siempre por debajo de ese promedio.
const target = (id) =>
  id.startsWith('musica-') ? -14 : /^(golpe-pesado|ko|guardia-rota|poder-avalancha|rompe|globo-fuego|round|remate)$/.test(id) ? -18 : /^(golpe|bloqueo|atajada|escudo|barrida|tuki|ahi|pimba|soplamoco|japish|combo|poder|rugido|risa|pelea|caida|apagon|nene|logro|.*frase|vela-levanta|derrite|agarrate|madre-grito|tabla|retumbe)/.test(id) ? -21 : /^(hinchada|quejido|grunido)/.test(id) ? -24 : /^(paso|crunch|drop|pasito)$/.test(id) ? -32 : -25;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
await page.goto('http://localhost:5173/?capture&seed=3&calidad=5');
await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120000 });
const rows = await page.evaluate(async () => {
  const { IDS } = await import('/src/audio/AudioManager.ts');
  const real = window.__chizito.audio;
  const AM = real.constructor;
  const RATE = 44100;
  const db = (v) => +(20 * Math.log10(Math.max(v, 1e-6))).toFixed(1);
  const out = [];
  for (const id of IDS) {
    const song = id.startsWith('musica-');
    const off = new OfflineAudioContext(1, RATE * (song ? 40 : 4), RATE);
    Object.defineProperty(off, 'state', { value: 'running' });
    const am = new AM();
    am.graph(off);
    await am.loadFile(id);
    if (song) { if (!am.files.has(id)) continue; am.startMusic({ song: id }); } else am.play(id, 1);
    const d = (await off.startRendering()).getChannelData(0);
    let peak = 0, best = 0, at = 0, sum = 0, low = 0;
    const w = RATE / 5;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i + w < d.length; i += w / 4) { let e = 0; for (let k = 0; k < w; k++) e += d[i + k] ** 2; best = Math.max(best, Math.sqrt(e / w)); }
    // Canciones: promedio desde el segundo 1 y el segundo más bajo (que ninguna entrada quede muda).
    if (song) {
      best = 0;
      low = 1;
      for (let s = 1; s < 40; s++) { let e = 0; for (let k = 0; k < RATE; k++) e += d[s * RATE + k] ** 2; sum += e / RATE / 39; low = Math.min(low, Math.sqrt(e / RATE)); }
      best = Math.sqrt(sum);
    }
    while (at < d.length && Math.abs(d[at]) < peak * 0.5) at++;
    out.push({ id, archivo: am.files.has(id), pico: db(peak), fuerte: db(best), pega_ms: Math.round((at / RATE) * 1000), ...(song && { minimo: db(low) }) });
  }
  return out;
});
if (process.argv.includes('--write')) {
  const levels = JSON.parse(fs.readFileSync(LEVELS, 'utf8'));
  for (const r of rows) if (r.fuerte > -100) levels[r.id] = +Math.max(-24, Math.min(24, (levels[r.id] ?? 0) + target(r.id) - r.fuerte)).toFixed(1);
  fs.writeFileSync(LEVELS, JSON.stringify(levels, null, 1) + '\n');
}
console.log(rows.map((r) => `${r.id.padEnd(20)} ${r.archivo ? 'archivo' : 'sint.  '} pico ${String(r.pico).padStart(6)}  fuerte ${String(r.fuerte).padStart(6)}  (meta ${target(r.id)})  pega ${r.pega_ms} ms${r.minimo ? `  segundo más bajo ${r.minimo}` : ''}`).join('\n'));
await browser.close();
