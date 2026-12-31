/**
 * EL TUTORIAL (Franco: "un cartel que bloquee la vista y que diga: hacé esto"). Dos momentos por paso, sin textos sueltos por la
 * pantalla: primero un CARTEL que tapa todo con dos o tres palabras; después todo queda a oscuras menos LO QUE HAY QUE TOCAR (lo
 * demás no recibe clics), con una mano que lo señala. Qué paso toca lo decide `mount.ts` mirando la construcción.
 */
export interface Hole {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Letrero propio de este agujero (cuando hay más de una cosa para hacer). */
  label?: string;
}
export interface CoachStep {
  /** Cambia de paso cuando cambia (el cartel sale una vez por `card.id`). */
  id: string;
  /** Cartel que tapa la vista: `id` propio, para qué (`goal`), qué hacer, color y botones [acción, texto, letra chica]. Sin botones: DALE. */
  card?: { id: string; text: string; goal?: string; /** Renglones cortos debajo del título (HTML propio). */ list?: string[]; color?: string; buttons?: [string, string, string?][] };
  /** Lo único que se puede tocar, y qué hacer (una o dos palabras). */
  holes?: Hole[];
  label?: string;
  /** La mano aprieta y se queda (mantener) en vez de tocar. */
  press?: boolean;
  /** Botón al pie: [acción, texto]. */
  button?: [string, string];
}

const HAND = '<svg viewBox="0 0 64 72"><path d="M24 40V10a6 6 0 0 1 12 0v20l3-1a5 5 0 0 1 6 3 5 5 0 0 1 7 3 5 5 0 0 1 7 5v12c0 12-7 18-18 18h-4c-7 0-11-3-15-9L9 47a5 5 0 0 1 8-6z" fill="#fff" stroke="#0d1024" stroke-width="4" stroke-linejoin="round"/></svg>';
const css = `
#coach{pointer-events:none;position:fixed;inset:0;z-index:43;display:none;font:800 18px/1.2 var(--text);color:#fff}
#coach.on{display:block}
#coach .dim,#coach .card,#coach button{pointer-events:auto}
#coach .dim{position:absolute;inset:0;background:rgba(10,12,34,.66)}
#coach .ring{position:absolute;border-radius:50%;pointer-events:none;box-shadow:0 0 0 5px #ffd23f,0 0 34px 8px #ffd23f88;animation:coach-ring 1s ease-in-out infinite alternate}
@keyframes coach-ring{to{transform:scale(1.05);box-shadow:0 0 0 8px #ffd23f,0 0 60px 18px #ffd23faa}}
#coach .hand{position:absolute;width:64px;height:72px;pointer-events:none;transform-origin:45% 0;filter:drop-shadow(0 6px 0 #0d102466);animation:coach-tap .75s ease-in-out infinite alternate}
@keyframes coach-tap{from{transform:translate(14px,22px) rotate(-14deg)}to{transform:translate(0,0) rotate(-14deg) scale(.92)}}
#coach.press .hand{animation:coach-press 1.9s ease-in-out infinite}
@keyframes coach-press{0%{transform:translate(16px,24px) rotate(-14deg)}22%,82%{transform:translate(0,0) rotate(-14deg) scale(.86)}100%{transform:translate(16px,24px) rotate(-14deg)}}
#coach .label{position:absolute;pointer-events:none;transform:translate(-50%,0);white-space:nowrap;font:400 clamp(30px,3.6vw,52px)/1 var(--display);color:#ffd23f;-webkit-text-stroke:.17em #0d1024;paint-order:stroke fill;text-shadow:0 .1em 0 #0d1024}
#coach .card{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:24px;background:color-mix(in srgb,var(--c,#2f7fe0) 82%,transparent);cursor:pointer;text-align:center}
#coach.carded .card{display:flex}#coach.carded .ring,#coach.carded .hand,#coach.carded .label,#coach.carded .foot{display:none}
#coach .card p:empty{display:none}
#coach .card p{margin:0 0 -8px;padding:9px 20px 8px;border-radius:12px;background:#0d1024;font:800 clamp(18px,2vw,28px)/1 var(--text);letter-spacing:.04em;animation:coach-in .4s .03s both}
#coach .tag{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;pointer-events:none;font:400 clamp(20px,2.1vw,30px)/1 var(--display);color:#fff;-webkit-text-stroke:.2em #0d1024;paint-order:stroke fill}
#coach .card h2{margin:0;max-width:92vw;font:400 clamp(50px,8vw,124px)/.95 var(--display);color:#fff;-webkit-text-stroke:.14em #0d1024;paint-order:stroke fill;text-shadow:0 .09em 0 #0d1024;animation:coach-in .42s .06s cubic-bezier(.2,1.6,.4,1) both}
#coach .card ul{margin:0;padding:0;list-style:none;display:grid;gap:12px;animation:coach-in .4s .1s both}#coach .card ul:empty{display:none}
#coach .card li{display:flex;align-items:center;justify-content:center;gap:14px;padding:12px 24px 10px;border-radius:14px;background:#0d1024;font:800 clamp(20px,2.3vw,32px)/1.1 var(--text)}#coach .card li b{color:#ffd23f}
#coach .card.listed h2{font-size:clamp(40px,5.6vw,84px)}
@keyframes coach-in{from{opacity:0;transform:scale(1.9) rotate(-5deg)}}
#coach button{border:0;cursor:pointer;font:400 26px/1 var(--display);color:#0d1024;background:linear-gradient(#fff7a8,#ffd23f 50%,#ff9f1c);border-radius:18px;padding:15px 34px 13px;box-shadow:0 0 0 3px #fff,0 0 0 6px #0d1024,0 6px 0 6px #0d1024}
#coach button:hover{transform:translateY(-2px)}#coach button:active{transform:translateY(3px)}#coach button:focus-visible{outline:4px solid #2f9fd4;outline-offset:8px}
#coach button small{display:block;margin-top:5px;font:800 14px/1 var(--text);opacity:.8}
#coach .card .btns{display:flex;gap:28px;animation:coach-in .4s .16s both}
#coach .foot{position:absolute;left:0;right:0;bottom:34px;display:flex;justify-content:center}
#coach .skip{position:absolute;right:22px;bottom:20px;font:800 14px/1 var(--text);color:#fff;background:#0d1024aa;padding:10px 14px;border-radius:12px;box-shadow:none;z-index:2}
`;

export class Coach {
  private readonly el = document.createElement('div');
  private readonly seen = new Set<string>();
  private shown = '';
  private cardId = '';
  /** Apretaron un botón (o SALTAR: 'skip'). */
  onAction: (a: string) => void = () => undefined;
  /** Salió un cartel (para el sonido). */
  onCard: () => void = () => undefined;

  constructor() {
    const st = document.createElement('style');
    st.textContent = css;
    document.head.append(st);
    this.el.id = 'coach';
    this.el.innerHTML = `<div class="dim"></div><div class="rings"></div><div class="hand">${HAND}</div><div class="label"></div><div class="foot"></div><div class="card" role="dialog"><p></p><h2></h2><ul></ul><div class="btns"></div></div><button class="skip" data-a="skip">SALTAR</button>`;
    document.body.append(this.el);
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a) {
        if (a !== 'skip') this.seen.add(this.cardId);
        this.onAction(a);
      } else if (t.closest('.card') && !this.el.querySelector('.card .btns [data-a]:not([data-a=ok])')) this.seen.add(this.cardId); // en cualquier lado = DALE
      this.shown = '';
    });
    // El cartel también se cierra con Espacio o Enter.
    window.addEventListener('keydown', (e) => {
      if (!this.open || !this.el.classList.contains('carded') || (e.code !== 'Space' && e.code !== 'Enter')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) this.el.querySelector<HTMLElement>('.card .btns button')?.click();
    }, true);
  }

  /** Ya se leyó ese cartel. */
  read(id: string): boolean {
    return this.seen.has(id);
  }

  get open(): boolean {
    return this.el.classList.contains('on');
  }

  /** Vuelve a mostrar los carteles (misión nueva). */
  reset(): void {
    this.seen.clear();
  }

  show(s: CoachStep | null): void {
    const carded = !!s?.card && !this.seen.has(s.card.id);
    // Un paso que es sólo un cartel, ya leído: se va y deja jugar.
    if (s && !carded && !s.holes?.length && !s.button) s = null;
    this.el.classList.toggle('on', !!s);
    if (!s) return void (this.shown = '');
    const q = (k: string): HTMLElement => this.el.querySelector<HTMLElement>(k)!;
    const key = JSON.stringify([s.id, carded, s.label, s.holes?.map((h) => [h.x, h.y, h.rx, h.ry].map(Math.round)), innerWidth, innerHeight]);
    if (key === this.shown) return;
    this.shown = key;
    this.el.classList.toggle('carded', carded);
    this.el.classList.toggle('press', !!s.press);
    if (carded) {
      if (this.cardId !== s.card!.id) this.onCard();
      this.cardId = s.card!.id;
      q('.card').style.setProperty('--c', s.card!.color ?? '#2f7fe0');
      q('.card p').textContent = s.card!.goal ?? '';
      q('.card h2').textContent = s.card!.text;
      q('.card ul').innerHTML = (s.card!.list ?? []).map((l) => `<li>${l}</li>`).join('');
      q('.card').classList.toggle('listed', !!s.card!.list);
      q('.card .btns').innerHTML = (s.card!.buttons ?? [['ok', 'DALE']]).map(([a, t, sm]) => `<button data-a="${a}">${t}${sm ? `<small>${sm}</small>` : ''}</button>`).join('');
      return;
    }
    const holes = (s.holes ?? []).map((h) => ({ ...h }));
    // Dos agujeros encimados se achican hasta tocarse: donde se pisan, el recorte quedaba tapado (una lente oscura).
    holes.forEach((a, i) => holes.slice(i + 1).forEach((b) => {
      const k = Math.min(1, Math.hypot((a.x - b.x) / (a.rx + b.rx), (a.y - b.y) / (a.ry + b.ry)));
      for (const h of [a, b]) (h.rx *= k), (h.ry *= k);
    }));
    // Los agujeros se recortan de verdad: por ahí pasan los clics y por el resto no.
    q('.dim').style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${holes.map((h) => `M${h.x - h.rx} ${h.y}a${h.rx} ${h.ry} 0 1 0 ${2 * h.rx} 0a${h.rx} ${h.ry} 0 1 0 ${-2 * h.rx} 0Z`).join('')}")`;
    q('.rings').innerHTML = holes.map((h) => `<div class="ring" style="left:${h.x - h.rx}px;top:${h.y - h.ry}px;width:${2 * h.rx}px;height:${2 * h.ry}px"></div>${h.label ? `<b class="tag" style="left:${h.x}px;top:${h.y - h.ry - 12}px">${h.label}</b>` : ''}`).join('');
    // Un agujero con letrero propio es una opción más: la mano y el cartel van con lo principal.
    const main = holes.filter((x) => !x.label);
    const h = main[main.length >> 1];
    q('.hand').hidden = !h;
    if (h) {
      q('.hand').style.cssText = `left:${h.x + h.rx * 0.12}px;top:${h.y + h.ry * 0.18}px`;
      const top = Math.min(...main.map((x) => x.y - x.ry));
      const bottom = Math.max(...main.map((x) => x.y + x.ry));
      const L = q('.label');
      L.textContent = s.label ?? '';
      const half = L.offsetWidth / 2 + 20;
      const mid = main.reduce((a, x) => a + x.x, 0) / main.length;
      L.style.cssText = `left:${Math.min(innerWidth - half, Math.max(half, mid))}px;top:${top > 90 ? top - 74 : Math.min(innerHeight - 70, bottom + 24)}px`;
    } else q('.label').textContent = s.label ?? '';
    q('.foot').innerHTML = s.button ? `<button data-a="${s.button[0]}">${s.button[1]}</button>` : '';
  }
}
