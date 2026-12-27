/**
 * LA HISTORIETA (antes de la película; Franco: "hagamos un storytelling antes… diálogos, viñetas"): para qué nace un chizito y qué le pasa si
 * nadie lo come. Primera página, cinco viñetas y ¡CRUNCH!; se da vuelta la hoja y queda una sola, oscura: el tacho.
 * Fotos de los modelos del juego con tinta y trama (`scripts/comic-shots.mjs` + `comic-ink.py`). Clic = siguiente; ESPACIO saltea.
 */
const IMG = (n: number): string => `${import.meta.env.BASE_URL}assets/comic/${n}.jpg`;

/** `at`: segundo en que aparece. `cap`: la voz que cuenta (cartel amarillo). `say`: globo. */
interface Panel {
  at: number;
  n: number;
  cap?: string;
  say?: string;
  boom?: string;
  snd: string;
  cls?: string;
}
const PANELS: Panel[] = [
  { at: 0.9, n: 1, cap: 'Todo CHIZITO nace para una sola cosa…', snd: 'papel' },
  { at: 3.3, n: 2, cap: '…un CUMPLEAÑOS.', snd: 'papel' },
  { at: 5.3, n: 3, say: '¡A mí! ¡A mí!', snd: 'chizito-voz' },
  { at: 6.9, n: 4, say: '¡Uh, CHIZITOS!', snd: 'tio-voz', cls: 'up' },
  { at: 8.4, n: 5, boom: '¡CRUNCH!', snd: 'crunch' },
  // Se da vuelta la hoja.
  { at: 10.8, n: 6, cap: 'Pero si NADIE los come…', snd: 'latido', cls: 'full' },
  { at: 13, n: 0, cap: '…van a la BASURA.', snd: 'tabla', cls: 'end' },
];
const END = 15.6;

const CSS = `#comic{position:fixed;inset:0;z-index:70;background:#fff6e3;cursor:pointer;transform:translateY(103%);transition:transform .45s cubic-bezier(.2,.9,.3,1)}#comic.on{transform:none}#comic.off{transform:translateX(-103%) rotate(-2deg);transition:transform .5s cubic-bezier(.6,0,.8,.3)}
#comic .page{position:absolute;inset:2.4vh 2.4vh 6vh;display:grid;gap:1.6vh;grid-template:1.12fr 1fr/repeat(12,1fr)}
#comic figure{position:relative;margin:0;overflow:hidden;border:.55vh solid #17101c;background:#17101c center/cover;opacity:0;transform:scale(1.12) rotate(1.5deg)}#comic figure.on{opacity:1;transform:none;transition:opacity .12s,transform .28s cubic-bezier(.2,1.5,.4,1)}
#comic figure:nth-child(1){grid-column:span 5}#comic figure:nth-child(2){grid-column:span 7;background-position:30% 60%}#comic figure:nth-child(3){grid-column:span 5;background-position:45% 50%}#comic figure:nth-child(4){grid-column:span 3;background-position:26% 50%}#comic figure:nth-child(5){grid-column:span 4;background-position:50% 50%}
#comic .full{position:absolute;inset:0;border:0;background-position:30% 50%}#comic.dark{background:#17101c}#comic.dark .page{display:none}
#comic p,#comic q{position:absolute;margin:0;color:#17101c;font:800 clamp(17px,2.7vh,30px)/1.12 var(--text)}
#comic p{left:0;top:0;padding:.55em .8em .45em;background:#ffd84a;border:solid #17101c;border-width:0 .45vh .45vh 0;max-width:80%}#comic .full p{left:6vh;top:6vh;border-width:.45vh;font-size:clamp(24px,4.6vh,50px)}
#comic p.end{left:auto!important;right:6vh;top:auto!important;bottom:12vh;background:#e2231a;color:#fff;font:400 clamp(34px,8vh,86px)/1 var(--display)!important;opacity:0;transform:scale(1.5)}#comic p.end.on{opacity:1;transform:rotate(-2deg);transition:.25s cubic-bezier(.2,1.5,.4,1)}
#comic q{quotes:none;right:6%;top:7%;padding:.5em .9em .4em;background:#fff;border:.45vh solid #17101c;border-radius:1.4em;white-space:nowrap}#comic q::after{content:"";position:absolute;left:28%;bottom:-.72em;width:.8em;height:.8em;background:#fff;border:solid #17101c;border-width:0 .45vh .45vh 0;transform:skewX(28deg) rotate(45deg) scale(.8)}#comic .up q{left:5%;right:auto;top:auto;bottom:5%}#comic .up q::after{bottom:auto;top:-.72em;border-width:.45vh 0 0 .45vh}
#comic b.boom{position:absolute;left:50%;bottom:6%;transform:translateX(-50%) rotate(-6deg);font:400 clamp(40px,10.5vh,110px)/1 var(--display);color:#e2231a;-webkit-text-stroke:.16em #17101c;paint-order:stroke fill;white-space:nowrap}
#comic .hint{position:absolute;right:2.4vh;bottom:0;height:6vh;display:flex;align-items:center;gap:8px;border:0;background:none;color:#17101c;font:800 14px/1 var(--text);cursor:pointer}#comic.dark .hint{color:#fff}#comic .hint kbd{padding:5px 8px 4px;border-radius:7px;background:#17101c;color:#fff6e3;font:800 12px/1 var(--text)}#comic.dark .hint kbd{background:#fff;color:#17101c}
@media (prefers-reduced-motion:reduce){#comic,#comic *{transition:none!important}}`;

/** Las imágenes se bajan con el título en pantalla. */
export const preloadComic = (): void => PANELS.forEach((p) => p.n && (new Image().src = IMG(p.n)));

export interface Comic {
  /** Ya tapa todo: la escena de atrás no hace falta dibujarla. */
  readonly covers: boolean;
  update(dt: number): void;
  next(): void;
  skip(): void;
}

export function startComic(play: (id: string) => void, done: () => void): Comic {
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = CSS;
  const el = document.body.appendChild(document.createElement('div'));
  el.id = 'comic';
  const inner = (p: Panel): string => (p.cap ? `<p>${p.cap}</p>` : '') + (p.say ? `<q>${p.say}</q>` : '') + (p.boom ? `<b class="boom">${p.boom}</b>` : '');
  const fig = (p: Panel): string => `<figure class="${p.cls ?? ''}" style="background-image:url(${IMG(p.n)})">${inner(p)}</figure>`;
  el.innerHTML = `<div class="page">${PANELS.slice(0, 5).map(fig).join('')}</div>${fig(PANELS[5])}<p class="end">${PANELS[6].cap}</p><button class="hint"><kbd>ESPACIO</kbd>SALTAR</button>`;
  const items = [...el.querySelectorAll<HTMLElement>('figure'), el.querySelector<HTMLElement>('.end')!];
  let t = 0;
  let shown = 0;
  let over = false;
  const finish = (): void => {
    if (over) return;
    over = true;
    el.classList.add('off');
    window.setTimeout(() => (el.remove(), style.remove()), 600);
    done();
  };
  const next = (): void => {
    if (t < 0.6) return; // el mismo clic que abrió el juego
    t = shown < PANELS.length ? PANELS[shown].at : END;
  };
  el.addEventListener('click', (e) => ((e.target as HTMLElement).closest('.hint') ? finish() : next()));
  return {
    get covers() {
      return t > 1.1;
    },
    update(dt) {
      if (over) return;
      t += dt;
      if (t > 0.35) el.classList.add('on');
      while (shown < PANELS.length && t >= PANELS[shown].at) {
        const p = PANELS[shown];
        if (p.cls === 'full') el.classList.add('dark');
        items[shown++].classList.add('on');
        play(p.snd);
      }
      if (t >= END) finish();
    },
    next,
    skip: finish,
  };
}
