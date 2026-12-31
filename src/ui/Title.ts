/** Pantalla de título: el nombre en letras gordas de caramelo sobre la mesa de la fiesta, con confeti. El estilo está en index.html (`#title`). */
const CANDY = ['#ff3d5a', '#ffb000', '#12b886', '#7b3ff2', '#1d8cf8', '#ff6a2b'];

export class Title {
  private readonly el = document.createElement('div');

  constructor(text: string) {
    this.el.id = 'title';
    const confetti = Array.from({ length: 30 }, (_, i) => `<i style="left:${Math.random() * 100}%;--c:${CANDY[i % 6]};--r:${Math.random() * 360}deg;animation-delay:${-Math.random() * 6}s;animation-duration:${4.5 + Math.random() * 3}s"></i>`);
    const letters = [...text].map((ch, i) => `<span style="--c:${CANDY[i % 6]};--i:${i}">${ch}</span>`);
    this.el.innerHTML = `${confetti.join('')}<h1 aria-label="${text}">${letters.join('')}</h1><div class="start">tocá para empezar</div>`;
    document.body.appendChild(this.el);
  }

  /** Las letras saltan y se van; resuelve al terminar. */
  hide(): Promise<void> {
    this.el.classList.add('leaving');
    return new Promise((res) =>
      window.setTimeout(() => {
        this.el.remove();
        res();
      }, 750),
    );
  }
}
