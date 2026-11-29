/**
 * Ranking semanal (R3) del lado del navegador: apodo + id de dispositivo al azar (localStorage, sin login), envío de la
 * repetición a `/api/corrida` y pantalla RANKING (top 20 de la semana, tu puesto, cuánto falta para que cierre).
 * Si el servidor no está (sin base todavía, o `npm run dev`), todo sigue andando en local y no se muestra ningún error feo.
 */
import type { DuelReplay, RunReplay } from './run';
import { msToWeekEnd } from './run';

const css = `
#rk-btn{position:fixed;right:212px;bottom:78px;z-index:41;border:0;border-radius:14px;padding:11px 16px 10px;cursor:pointer;font:400 13px/1 "Bungee",Impact,sans-serif;letter-spacing:.04em;color:#0d1024;background:#ffd23f;box-shadow:0 0 0 3px #0d1024,0 5px 0 3px #0d1024;transition:transform .12s}
#rk-btn:hover{transform:translateY(-2px)}#rk-btn[hidden]{display:none}
#rk{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(8,10,28,.62);backdrop-filter:blur(3px)}
#rk.on{display:flex}
#rk .card{width:min(440px,92vw);max-height:86vh;overflow:auto;padding:22px 24px;border-radius:22px;background:#13163a;color:#fff;box-shadow:0 0 0 3px #ffd23f,0 20px 60px rgba(0,0,0,.5);font:700 15px/1.35 "Baloo 2",Nunito,sans-serif}
#rk h2{margin:0 0 2px;font:400 32px/1 "Bungee",sans-serif;color:#ffd23f;text-shadow:0 3px 0 #000}
#rk .sub{margin:0 0 12px;color:#cfd3f5}
#rk table{width:100%;border-collapse:collapse}#rk td{padding:3px 6px}#rk td:last-child{text-align:right;font:400 15px/1 "Bungee",sans-serif;color:#ffd23f}
#rk tr.me td{background:#ffd23f22}#rk tr:nth-child(-n+3) td:first-child{color:#ffd23f}
#rk h3{margin:16px 0 4px;font:400 15px/1 "Bungee",sans-serif;color:#7ee0ff}
#rk input{width:100%;box-sizing:border-box;margin:6px 0;padding:8px 10px;border:2px solid #ffd23f;border-radius:10px;background:#0d1024;color:#fff;font:700 15px/1 "Baloo 2",sans-serif}
#rk button{margin:12px 8px 0 0;border:0;border-radius:12px;padding:10px 16px 9px;cursor:pointer;font:400 13px/1 "Bungee",sans-serif;background:#ffd23f;color:#0d1024}
#rk button.alt{background:#fff}
`;

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string): void {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* sin almacenamiento */
    }
  },
};

/** Id al azar de este navegador (no identifica a nadie: sólo junta tus corridas). */
export function deviceId(): string {
  let id = store.get('chizito-dispositivo');
  if (!id || !/^[a-z0-9]{16,40}$/.test(id)) {
    const b = crypto.getRandomValues(new Uint8Array(12));
    id = [...b].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 24);
    store.set('chizito-dispositivo', id);
  }
  return id;
}
export const nickname = (): string | null => store.get('chizito-apodo');
const NICK_RE = /^[\p{L}\p{N} ._-]{3,16}$/u;

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const api = (path: string): string => `${import.meta.env.BASE_URL}api/${path}`;

/** Respuesta JSON del servidor, o null si no hay servidor (dev, o Vite devolviendo index.html). */
async function call<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; data: T } | null> {
  try {
    const r = await fetch(api(path), init);
    if (!(r.headers.get('content-type') ?? '').includes('json')) return null;
    return { ok: r.ok, data: (await r.json()) as T };
  } catch {
    return null;
  }
}

interface RunAnswer { total: number; best: boolean; weekBest: number; rank: number | null; error?: string }

/** Pide el apodo la primera vez (en el panel del ranking). Resuelve null si lo cancela. */
let askNick: (() => Promise<string | null>) | null = null;

/** Manda la corrida terminada. Devuelve una línea para mostrar (o null si no hay servidor). */
export async function submitRun(replay: RunReplay, localTotal: number): Promise<string | null> {
  if (!localTotal) return null;
  let nick = nickname();
  if (!nick && askNick) nick = await askNick();
  if (!nick) return 'Poné un apodo en RANKING para que tus corridas cuenten.';
  const res = await call<RunAnswer>('corrida', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nick, device: deviceId(), replay }) });
  if (!res) return null;
  if (!res.ok) return res.data.error ?? 'El ranking no pudo guardar la corrida.';
  if (res.data.total !== localTotal) console.warn('ranking: el servidor calculó otro puntaje', res.data.total, localTotal);
  return res.data.best ? `RANKING DE LA SEMANA: PUESTO ${res.data.rank}` : `Tu mejor de la semana sigue siendo ${res.data.weekBest} (puesto ${res.data.rank}).`;
}

interface DuelAnswer { pending?: boolean; won?: boolean; points?: number; capped?: boolean; record?: [number, number]; error?: string }

/** Manda el desafío contra un amigo (lo mandan los dos lados; cuenta cuando llegan las dos repeticiones iguales). */
export async function submitDuel(replay: DuelReplay): Promise<string | null> {
  let nick = nickname();
  if (!nick && askNick) nick = await askNick();
  if (!nick) return 'Poné un apodo en RANKING para que los desafíos cuenten.';
  const me = deviceId();
  const res = await call<DuelAnswer>('desafio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nick, device: me, replay }) });
  if (!res) return null;
  const d = res.data;
  if (!res.ok) return d.error ?? 'El ranking no pudo guardar el desafío.';
  if (d.pending) return 'DESAFÍO RANKEADO: esperando que tu amigo también lo mande…';
  const rec = d.record ? ` · contra este amigo: ${d.record[0]} a ${d.record[1]}` : '';
  return d.capped ? `Ya sumaron 5 desafíos esta semana entre ustedes${rec}` : `DESAFÍO: +${d.points} PUNTOS${rec}`;
}

interface Row { pos: number; nick: string; total: number; me: boolean }
interface Board { top: Row[]; me: { pos: number; total: number } | null; endsInMs: number; challenges?: Row[]; podio?: { week: string; top: Row[] } | null }

/** Botón RANKING (al lado de INVITAR A UN AMIGO) y su panel. */
export function mountRanking(host: HTMLElement): { btn: HTMLButtonElement } {
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const btn = document.createElement('button');
  btn.id = 'rk-btn';
  btn.textContent = 'RANKING';
  btn.title = 'Ranking de la semana: tu mejor corrida contra los 3 rivales';
  const wrap = document.createElement('div');
  wrap.id = 'rk';
  wrap.innerHTML = '<div class="card"></div>';
  host.append(btn, wrap);
  const card = wrap.querySelector('.card') as HTMLElement;
  const close = (): void => wrap.classList.remove('on');
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) close();
  });
  const left = (ms: number): string => {
    const h = Math.floor(ms / 3600e3);
    return h >= 24 ? `${Math.floor(h / 24)} días y ${h % 24} h` : `${h} h ${Math.floor((ms % 3600e3) / 60e3)} min`;
  };
  const table = (rows: Row[]): string => `<table>${rows.map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${r.pos}.</td><td>${esc(r.nick)}</td><td>${r.total}</td></tr>`).join('')}</table>`;
  const nickForm = (then: (n: string | null) => void): void => {
    card.innerHTML = `<h2>TU APODO</h2><p class="sub">Así aparecés en el ranking. De 3 a 16 letras.</p><input maxlength="16" value="${esc(nickname() ?? '')}"><div><button>LISTO</button><button class="alt">CANCELAR</button></div><p class="sub err"></p>`;
    wrap.classList.add('on');
    const input = card.querySelector('input')!;
    input.focus();
    const [ok, cancel] = card.querySelectorAll('button');
    const done = (): void => {
      const v = input.value.replace(/\s+/g, ' ').trim();
      if (!NICK_RE.test(v)) {
        (card.querySelector('.err') as HTMLElement).textContent = 'Sólo letras, números, espacio, punto o guion (3 a 16).';
        return;
      }
      store.set('chizito-apodo', v);
      then(v);
    };
    ok.onclick = done;
    input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') done();
    };
    cancel.onclick = () => {
      close();
      then(null);
    };
  };
  askNick = () => new Promise((res) => nickForm((n) => {
    close();
    res(n);
  }));
  const show = async (): Promise<void> => {
    card.innerHTML = '<h2>RANKING</h2><p class="sub">Cargando…</p>';
    wrap.classList.add('on');
    const res = await call<Board>(`ranking?device=${deviceId()}`);
    const nick = nickname();
    const head = `<h2>RANKING</h2><p class="sub">Tu MEJOR corrida de la semana contra los 3 rivales (perder uno la termina). Cierra en ${left(res?.data.endsInMs ?? msToWeekEnd())}.</p>`;
    const foot = `<div><button class="alt" data-a="nick">${nick ? `APODO: ${esc(nick)}` : 'ELEGÍ TU APODO'}</button><button data-a="close">CERRAR</button></div>`;
    if (!res || !res.ok) {
      let mine = '';
      try {
        const b = JSON.parse(store.get('chizito-mejor') ?? 'null') as { total: number } | null;
        if (b) mine = `<p class="sub">Tu mejor corrida en esta compu: <b>${b.total}</b>.</p>`;
      } catch {
        /* nada */
      }
      card.innerHTML = `${head}<p class="sub">${res ? esc((res.data as unknown as { error?: string }).error ?? 'El ranking no contesta.') : 'El ranking en línea todavía no está conectado.'}</p>${mine}${foot}`;
    } else {
      const d = res.data;
      card.innerHTML = `${head}${d.top.length ? table(d.top) : '<p class="sub">Nadie jugó todavía esta semana. ¡Sé el primero!</p>'}${d.me && !d.top.some((r) => r.me) ? `<p class="sub">Vos: puesto ${d.me.pos} con ${d.me.total}.</p>` : ''}${d.challenges?.length ? `<h3>DESAFÍOS DE LA SEMANA</h3>${table(d.challenges)}` : ''}${d.podio?.top?.length ? `<h3>PODIO DE LA SEMANA PASADA</h3>${table(d.podio.top)}` : ''}${foot}`;
    }
    card.querySelector('[data-a=close]')?.addEventListener('click', close);
    card.querySelector('[data-a=nick]')?.addEventListener('click', () => nickForm(() => void show()));
  };
  btn.addEventListener('click', () => void show());
  return { btn };
}
