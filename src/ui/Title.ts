/**
 * Pantalla de título: la guirnalda de la fiesta SOLA contra la pared amarilla (Franco: "que esté solo, no con la mesa detrás"). Letras de
 * cartulina recortada (Chango), colgadas de dos hilos con broches de madera, y el sol de la ventana. El estilo está en index.html (`#title`).
 */
const CARD = [['#e2231a', '#a3130c'], ['#1479d6', '#0b4f92'], ['#fff6e6', '#d9b98a'], ['#0c9a83', '#056453'], ['#7a35e0', '#4d1b99']];

export class Title {
  private readonly el = document.createElement('div');

  /** `rows`: una guirnalda por renglón; `widths` = ancho de cada letra respecto del tamaño (para que no quede aire desparejo). */
  constructor(rows: string[]) {
    this.el.id = 'title';
    const W: Record<string, number> = { M: 1.13, Ñ: 1.02, A: 1.06, O: 1, C: 0.86, I: 0.52, T: 0.84, U: 0.93, P: 0.84, L: 0.8, E: 0.8 };
    let k = 0;
    const html = rows.map((text, row) => {
      const SAG = 3.6;
      const drop = (x: number): number => (SAG * 4 * x * (100 - x)) / 1e4; // el hilo (em)
      const total = [...text].reduce((a, c) => a + W[c], 0) * 15.4;
      let x = (100 - total) / 2;
      const letters = [...text].map((ch) => {
        const w = W[ch] * 15.4;
        const at = x + w / 2;
        x += w;
        const rot = (Math.atan2(SAG * 4 * (1 - at / 50), 100) * 180) / Math.PI;
        const [c, d] = CARD[k % CARD.length];
        return `<span style="left:${at.toFixed(2)}em;top:${drop(at).toFixed(2)}em;--r:${rot.toFixed(1)}deg;--c:${c};--d:${d};--i:${k++}"><u></u><b${ch === 'Ñ' ? ' class="ñ"' : ''}>${ch}</b></span>`;
      });
      const curve = (dx: number, dy: number, color: string): string => `<path stroke="${color}" d="M${-60 + dx} ${drop(-60) + dy}Q${50 + dx} ${2 * drop(50) - drop(-60) + dy} ${160 + dx} ${drop(-60) + dy}"/>`;
      return `<div class="row" style="--y:${row ? 1.7 : -19.2}em"><svg viewBox="0 0 100 8" aria-hidden="true">${curve(1.5, 1.9, '#8a3d0040')}${curve(0, 0, '#fffaf0')}</svg>${letters.join('')}</div>`;
    });
    this.el.innerHTML = `<div class="sun"></div><h1 style="margin:0" aria-label="${rows.join('')}">${html.join('')}</h1><div class="start">tocá para empezar</div>`;
    document.body.appendChild(this.el);
  }

  /** Se sueltan los broches y las letras caen; resuelve al terminar. */
  hide(): Promise<void> {
    this.el.classList.add('leaving');
    return new Promise((res) =>
      window.setTimeout(() => {
        this.el.remove();
        res();
      }, 1300),
    );
  }
}
