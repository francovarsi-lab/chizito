/**
 * Pantalla de título de la intro: "CUMPLEAÑITO" es la GUIRNALDA del cumpleaños. Once banderines de papel colgados de un hilo, una letra
 * en cada uno, todas iguales (misma tipografía, mismo tamaño, sin contornos). El estilo está en index.html (`#title`).
 */
const PAPER = ['#ff5a4e', '#ff9d1f', '#13a89a', '#7a5af0', '#2b8fe6'];

export class Title {
  private readonly el = document.createElement('div');

  constructor(text: string) {
    this.el.id = 'title';
    const n = text.length;
    // El hilo: una parábola (en vw), y cada banderín cuelga derecho de su punto.
    const SAG = 5.4;
    const y = (u: number): number => SAG * 4 * u * (1 - u);
    const letters = [...text].map((ch, i) => {
      const u = (i + 0.5) / n;
      const rot = (Math.atan2(SAG * 4 * (1 - 2 * u), 100) * 180) / Math.PI;
      return `<span style="left:${(3 + 94 * u).toFixed(2)}vw;top:${y(0.03 + 0.94 * u).toFixed(2)}vw;--r:${rot.toFixed(1)}deg;--c:${PAPER[i % PAPER.length]};--i:${i}"><b>${ch}</b></span>`;
    });
    const confetti = Array.from({ length: 36 }, (_, i) => `<i style="left:${(Math.random() * 100).toFixed(1)}%;background:${PAPER[i % PAPER.length]};animation-delay:${(-Math.random() * 6).toFixed(2)}s;animation-duration:${(4.5 + Math.random() * 3).toFixed(2)}s;--r:${Math.round(Math.random() * 360)}deg"></i>`);
    this.el.innerHTML = `<div class="confetti">${confetti.join('')}</div><h1 class="logo" aria-label="${text}"><svg viewBox="0 0 100 ${SAG + 1}" aria-hidden="true"><path d="M0 0Q50 ${SAG * 2} 100 0"/></svg>${letters.join('')}</h1><div class="start">tocá para empezar</div>`;
    document.body.appendChild(this.el);
  }

  /** Se suelta el hilo y los banderines caen; resuelve al terminar. */
  hide(): Promise<void> {
    this.el.classList.add('leaving');
    return new Promise((res) =>
      window.setTimeout(() => {
        this.el.remove();
        res();
      }, 1100),
    );
  }
}
