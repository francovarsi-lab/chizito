import { chromium } from 'playwright';
const [url, out, w = 900, h = 900] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(url); await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120000 });
await p.screenshot({ path: out }); await b.close();
