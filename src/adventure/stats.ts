import { createMatch } from '../creature/fight/engine';
import type { FighterModel } from '../creature/fight/fighter';
import { FIGHT } from '../creature/fight/tuning';

/** Cómo va a pelear LO QUE ESTÁ ARMADO: se dice mientras se arma, nunca en la pelea (Franco). Lo más importante primero, dos como mucho. */
export function buildNotes(model: FighterModel): string[] {
  const f = createMatch([model, model]).f[0];
  const w: string[] = [];
  if (!model.limbs.length) return ['Sin palitos no puede pegar'];
  if (!f.arms.length) w.push('Sin brazos no da piñas ni se cubre');
  if (!f.legs.length) w.push('Sin piernas se arrastra y no salta');
  else if (f.jump === 0) w.push('Pesa más de lo que aguantan las piernas: muy lento y salta apenas');
  else if (f.legs.length === 1) w.push('Con una sola pierna va a los saltitos');
  if (f.heavyLoad > 0.4) w.push('Va muy pesado: pega fuerte, pero lento, y si pifia da la vuelta entera');
  else if (model.limbs.some((l) => l.rigid)) w.push('Lo que lo atraviesa queda fijo: pega con el cuerpo entero');
  return w.slice(0, 2);
}

/** Lo que vale cada producto PARA PELEAR, con los números del juego (`tuning.ts`): una etiqueta pegada en su recipiente. */
const STATS = (['palito', 'escarbadientes', 'escarbadientes:espadita', 'palito-selva', 'aceituna', 'chupetin', 'papita', 'nacho'] as const).map((key) => {
  const name = key === 'escarbadientes:espadita' ? 'espadita' : key.replace('-', ' de la ').replace('chupetin', 'chupetín');
  const grams = FIGHT.massGrams[key] + (key === 'chupetin' ? FIGHT.massGrams['chupetin-caramelo'] : 0);
  const shield = (FIGHT.shieldHits as Record<string, number>)[key];
  const row = (what: string, v: number, max: number): string => `<span>${what}</span><s><i style="width:${Math.round((v / max) * 100)}%"></i></s><b>${String(Math.round(v * 10) / 10).replace('.', ',')}</b>`;
  return { key: key as string, html: `<h4>${name}</h4>${shield ? row('aguanta', shield, 6) : row('pega', Math.round(FIGHT.pieceDmg[key]), 11)}${row('pesa', grams, 5)}` };
});
const css = `
.adv-stat{position:fixed;z-index:29;pointer-events:none;transform:translate(-50%,-80%);display:grid;grid-template-columns:auto 34px auto;gap:3px 5px;align-items:center;padding:6px 8px 5px;border-radius:10px;background:#0d1024e6;color:#fff;font:700 12px/1 var(--text)}
.adv-stat h4{grid-column:1/-1;margin:0 0 1px;font:800 13px/1 var(--text);color:#ffd23f;text-transform:uppercase;white-space:nowrap}
.adv-stat s{height:6px;border-radius:3px;background:#fff3;overflow:hidden}.adv-stat i{display:block;height:100%;background:#ff7a3d}.adv-stat b{text-align:right}`;

/** Pone (o saca) las etiquetas; `at` = dónde queda en pantalla el pie de cada recipiente. */
export function pieceStats(): (at: ((key: string) => { x: number; y: number } | null) | null) => void {
  const st = document.createElement('style');
  st.textContent = css;
  document.head.append(st);
  const els = STATS.map((s) => {
    const el = document.createElement('div');
    el.className = 'adv-stat';
    el.innerHTML = s.html;
    document.body.append(el);
    return el;
  });
  return (at) => STATS.forEach((s, i) => {
    const p = at?.(s.key);
    els[i].style.display = p ? '' : 'none';
    if (p) Object.assign(els[i].style, { left: `${p.x}px`, top: `${p.y}px` });
  });
}
