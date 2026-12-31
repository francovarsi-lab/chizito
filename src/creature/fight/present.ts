/**
 * PRESENTACIÓN DE CADA RIVAL, CANTADA: los planos van clavados al tiempo de SU canción (`SONG_CUES`; tiempos medidos en
 * docs/audio/letras-tiempos.md). Hasta que la canción dice su nombre no se lo ve: tu chizito solo con una vela, pasos de gigante,
 * los pies que entran al charco de luz, la silueta a contraluz… y recién ahí se prenden los focos. Un plano = un dato en `takes`.
 * El reloj es la canción (`AudioManager.songTime`); sin audio, el del juego. Cualquier tecla la saltea (mount.ts).
 */
import * as THREE from 'three';
import type { AudioManager, SoundId } from '../../audio/AudioManager';
import type { Stage } from '../../render/Stage';
import type { FightEvent, Match } from './engine';
import type { FightFx } from './fx';
import type { FightHud } from './hud';
import { qFromTo, type Q } from './quat';
import type { FighterView, RenderPose } from './render';
import { GROUND, type FightSet } from './stage';

/** vela · pies · silueta: a oscuras. revela · canta · poder · fuerza: el rival. mira · pantalones · pinas: tu chizito. vs: los dos. */
type Shot = 'vela' | 'pies' | 'silueta' | 'revela' | 'canta' | 'poder' | 'fuerza' | 'mira' | 'pantalones' | 'pinas' | 'vs';
interface Take { at: number; shot: Shot; /** Lo que se canta (subtítulo). */ text?: string }
interface Cues { name: string; tag: string; song: SoundId; color: number; /** Lo que dice a oscuras. */ dark: string; voice: SoundId; takes: Take[]; end: number; /** Entre rounds: [s, 0 tu chizito | 1 el rival, lo que dice]. */ chat?: [number, 0 | 1, string][][] }

/** Segundos de la canción. `revela` cae en el instante en que canta quién es; `end`, donde arranca el estribillo o la estrofa. */
export const SONG_CUES: Record<number, Cues> = {
  1: {
    name: 'EL BROCOLOCO', tag: 'el vegetal más malo de la mesa', song: 'musica-brocoloco', color: 0x7bdc4f,
    dark: 'Mmm… huelo a frito.', voice: 'brocoloco-frase1', end: 22.06,
    takes: [
      { at: 0, shot: 'vela' },
      { at: 1.7, shot: 'pies' },
      { at: 3.45, shot: 'silueta', text: 'Yo soy…' },
      { at: 4.38, shot: 'revela', text: '¡Brocoloco!' },
      { at: 7.3, shot: 'canta', text: 'Yo soy Brocoloco' },
      { at: 9.8, shot: 'poder', text: 'Yo soy Brocoloco: vegetal, poderoso' },
      { at: 12, shot: 'mira', text: 'Vos sos un chizito amarillo y grasoso' },
      { at: 14.5, shot: 'fuerza', text: 'Yo tengo vitaminas, minerales a montones' },
      { at: 16.98, shot: 'pantalones', text: 'y vos sos un minion pero sin pantalones' },
      { at: 19.2, shot: 'pinas' },
      { at: 20.8, shot: 'vs' },
    ],
  },
  2: {
    name: 'EL HUEVO REDURO', tag: 'doce minutos de hervor, cero piedad', song: 'musica-huevo', color: 0xffe9b0,
    dark: 'A él lo hierven cinco minutos. A mí, doce.', voice: 'huevo-frase1', end: 12.24,
    chat: [
      [[0.7, 1, '¿Qué vas a saber vos? ¡Sos un chizito!'], [2.6, 0, 'Y vos sos puro cascarón.']],
      [[0.7, 1, 'Con las mujeres vos no podés. Es sólo lástima, bro.']],
    ],
    takes: [
      { at: 0, shot: 'vela' },
      { at: 1.2, shot: 'pies' },
      { at: 2.5, shot: 'silueta' },
      { at: 3.14, shot: 'revela', text: '¡El huevo duro, bebé!' },
      { at: 5, shot: 'canta', text: "Bendiciones pa' mi mami, la gallina" },
      { at: 6.9, shot: 'poder', text: "Bendiciones pa' mi mami, la gallina" },
      { at: 8.2, shot: 'mira' },
      { at: 9.5, shot: 'pinas' },
      { at: 11.18, shot: 'vs' },
    ],
  },
  3: {
    name: 'EL MONSTRUO DE QUINOA', tag: 'diez mil granos · se reagrupa y te tira un tsunami', song: 'musica-quinoa', color: 0xf0dfb0,
    dark: 'Somos un montón.', voice: 'quinoa-frase1', end: 17,
    takes: [
      { at: 0, shot: 'vela' },
      { at: 2, shot: 'silueta' },
      { at: 4.68, shot: 'revela', text: 'Desde los cerros vengo bajando' },
      { at: 7.26, shot: 'canta', text: 'entonando esta canción' },
      { at: 9.4, shot: 'poder' },
      { at: 11, shot: 'mira', text: 'Y que se corra ese chizito' },
      { at: 13.38, shot: 'pinas', text: 'o se va para el corralón' },
      { at: 15.6, shot: 'vs' },
    ],
  },
};

/** s desde que empieza el plano `pinas`: cada piña a la lente, y la pose de héroe. */
const PUNCHES = [0.2, 0.52, 0.84];
const HERO = 1.12;
/** s desde que empieza el plano `pies`: cada paso que da el rival al entrar. */
const STEPS = [0.25, 0.75, 1.2];
/** En las capturas los cuadros no van en tiempo real: ahí manda el reloj del juego. */
const CAPTURE = new URLSearchParams(location.search).has('capture');
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (x: number): number => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/** Vela de cumpleaños sobre la tabla: la única luz al principio. */
export const makeCandle = (): THREE.Group => {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.024, 12), new THREE.MeshStandardMaterial({ color: '#f7b6c8', roughness: 0.5 }));
  stick.position.y = 0.012;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.45), toneMapped: false }));
  flame.name = 'llama';
  flame.position.y = 0.0275;
  flame.scale.set(0.0013, 0.0032, 0.0013);
  g.add(stick, flame);
  return g;
};

export interface PresentCtx {
  stage: Stage;
  hud: FightHud;
  audio: AudioManager;
  set: FightSet;
  views: [FighterView, FighterView];
  m: Match;
  z0: number;
  fx: FightFx;
  /** La capa negra del apagón. */
  black: HTMLElement;
}

export class Presentation {
  /** Segundos de la canción. */
  t = 0;
  private waited = 0;
  private fired = new Set<string>();
  private shake = 0;
  private candle = makeCandle();
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private readonly cues: Cues;

  constructor(private readonly c: PresentCtx, level: number, /** Los carteles del round esperan a que termine. */ readonly pending: FightEvent[]) {
    this.cues = SONG_CUES[level];
    c.stage.scene.add(this.candle);
    c.hud.present(1);
    c.audio.musicOn(this.cues.song, () => this.t);
  }

  private get take(): Take {
    let k = this.cues.takes[0];
    for (const q of this.cues.takes) if (this.t >= q.at) k = q;
    return k;
  }
  private start(shot: Shot): number {
    return this.cues.takes.find((q) => q.shot === shot)?.at ?? Infinity;
  }
  /** Lo que dura un plano (s). */
  private dur(q: Take): number {
    return (this.cues.takes[this.cues.takes.indexOf(q) + 1]?.at ?? this.cues.end) - q.at;
  }
  private once(key: string, at: number, fn: () => void): void {
    if (this.t < at || this.fired.has(key)) return;
    this.fired.add(key);
    fn();
  }
  /** Punto del cuerpo principal, de abajo (0) a arriba (1), en el mundo. */
  private along(i: 0 | 1, k: number): THREE.Vector3 {
    const f = this.c.m.f[i];
    const b = f.model.body[0];
    const lo = Math.min(b.a[1], b.b[1]) - b.r;
    const hi = Math.max(b.a[1], b.b[1]) + b.r;
    return new THREE.Vector3(f.x, f.y + GROUND + lo + (hi - lo) * k, this.c.z0);
  }
  private front(i: 0 | 1): THREE.Vector3 {
    const f = this.c.m.f[i];
    return new THREE.Vector3(f.facing * Math.cos(f.yaw), 0, Math.sin(f.yaw));
  }

  /** Avanza; `true` = terminó. */
  step(dt: number): boolean {
    const { hud, audio, set, views, m, fx, black } = this.c;
    // La canción manda. Mientras se baja se espera a oscuras (hasta 5 s); sin audio, corre el reloj del juego.
    const s = CAPTURE ? null : audio.songTime();
    if (s !== null) this.t = Math.max(this.t, s);
    else if (!CAPTURE && audio.running && this.waited < 5) this.waited += dt;
    else this.t += dt;
    const t = this.t;
    const cue = this.cues;
    const take = this.take;
    const u = t - take.at;
    const reveal = this.start('revela');
    const dark = this.start('silueta');
    // La quinoa entra ENTERA, sólo la sombra (sin plano de los pies): los pasos y la voz van con la silueta.
    const whole = this.start('pies') === Infinity;
    const feet = Math.min(this.start('pies'), dark);
    this.shake *= Math.exp(-dt * 9);
    black.style.opacity = String(1 - smooth((t - 0.1) / 0.5));

    // ── Luz: la vela (que tiembla con cada paso y se apaga de un soplido), el contraluz y los focos de golpe. ──
    const lit = t >= reveal;
    const i = take.shot === 'pies' ? 1 : 0;
    const n = this.front(i);
    const side = new THREE.Vector3(-n.z, 0, n.x);
    this.candle.position.set(m.f[i].x, GROUND, this.c.z0).addScaledVector(n, i ? 0.026 : 0.03 + m.f[0].model.body[0].r).addScaledVector(side, i ? -0.022 : -0.014);
    const on = t > 0.1 && t < dark;
    this.candle.visible = on;
    const flick = 0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.3 + 1) - Math.min(0.5, this.shake * 90);
    const flame = this.candle.getObjectByName('llama')!;
    flame.scale.set(0.0013, 0.0032 * flick, 0.0013);
    this.candle.updateMatrixWorld(true);
    set.lights(lit ? 1 : 0);
    if (!lit && t >= dark) set.rim(smooth((t - dark) * 4) * 0.8);
    set.candle(flame.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, i ? 0.006 : 0.016, 0).addScaledVector(n, 0.012)), on ? (i ? 0.06 : 0.045) * flick : 0);

    views[1].shadow?.(whole && take.shot === 'silueta');

    // ── Carteles y letra ──
    if (take.shot === 'revela' && u > 0.25) hud.present(1, cue.name, cue.tag);
    else if (take.shot === 'pinas' && u > HERO) {
      const f = m.f[0];
      const plural = (k: number, w: string): string => `${k} ${w}${k === 1 ? '' : 's'}`;
      hud.present(0, 'TU CHIZITO', `${plural(f.arms.length, 'brazo')} · ${plural(f.legs.length, 'pierna')} · ${(f.model.mass * 1000).toFixed(1).replace('.', ',')} g`);
    } else if (take.shot === 'vs') hud.present(2, 'VS', `TU CHIZITO · ${cue.name}`);
    else hud.present(1);
    if (take.text) hud.sub(lit ? cue.name : '¿ ? ?', take.text);
    else if (take.shot === 'vela' && u > 0.5) hud.sub('TU CHIZITO', '¿Quién anda ahí?');
    else if (t < reveal && t >= feet + 0.3 && (whole || take.shot === 'pies')) hud.sub('¿ ? ?', cue.dark);
    else hud.sub(null);

    // ── Golpes, pasos y sonidos ──
    this.once('vela', 0.1, () => audio.play('vela', 0.8));
    this.once('quien', 0.5, () => audio.play('chizito-voz', 0.8));
    [0.45, 0.85].forEach((k, j) => this.once(`lejos${j}`, feet * k, () => { this.shake = 0.0012; audio.play('pisada', 0.5); }));
    this.once('voz', feet + 0.3, () => audio.play(cue.voice, 1));
    STEPS.filter((at) => feet + at < (whole ? reveal : dark)).forEach((at, j) => this.once(`paso${j}`, feet + at, () => {
      this.shake = 0.0035;
      audio.play('pisada', 1);
      fx.puff(new THREE.Vector3(m.f[1].x, GROUND + 0.002, this.c.z0), 5, 0x6a5a48, 0.004, 0.02, 0.006);
    }));
    this.once('soplo', dark, () => audio.play('apaga', 1));
    this.once('focos', reveal, () => {
      this.shake = 0.007;
      views[1].bump(1);
      hud.flash(0.7);
      audio.play('golpe-pesado', 1);
      audio.play('hinchada-uh', 1);
      const c = this.along(1, 0.5);
      fx.ring(c, 0.06, cue.color);
      fx.puff(new THREE.Vector3(m.f[1].x, GROUND + 0.003, this.c.z0), 16, 0xd9c7a8, 0.007, 0.05, 0.02);
      set.cheer(1);
    });
    this.once('poder', this.start('poder'), () => { this.shake = 0.003; audio.play('zumbido', 0.8); });
    // «amarillo» y «grasoso»: le duele (en las otras canciones el plano es más corto).
    const ofMira = this.dur(this.cues.takes.find((q) => q.shot === 'mira')!) / 2.5;
    [1.24, 2.02].forEach((at, j) => this.once(`ofensa${j}`, this.start('mira') + at * ofMira, () => { views[0].bump(0.5); views[0].hurt(0, 0.0014); audio.play('chizito-voz', 0.5); }));
    this.once('pantalones', this.start('pantalones') + 1.3, () => { audio.play('boing', 1); views[0].bump(-0.6); });
    const pin = this.start('pinas');
    PUNCHES.forEach((at, j) => this.once(`pina${j}`, pin + at + 0.08, () => {
      this.shake = 0.0035;
      if (j === 2) hud.flash(0.3);
      audio.play(j === 2 ? 'golpe-pesado' : 'golpe', 0.8);
    }));
    this.once('heroe', pin + HERO, () => { views[0].bump(-0.8); audio.play('hinchada-eh', 0.9); set.cheer(1); });
    this.once('vs', this.start('vs'), () => { audio.play('round', 1); hud.flash(0.35); this.shake = 0.004; });

    // La boca del rival canta con la letra; sin letra, sonrisa torva.
    const sing = lit && take.text ? 0.25 + 0.6 * Math.abs(Math.sin(t * 9.5)) * (0.6 + 0.4 * Math.sin(t * 3.1)) : 0;
    views[1].face?.(take.shot === 'revela' && u < 0.9 ? 1 : 0.06 + sing, take.shot === 'revela' ? -1 : -0.6);
    return t >= cue.end;
  }

  /** La pose del motor (quieto) con el gesto de cada plano encima. */
  pose(i: 0 | 1, base: RenderPose): RenderPose {
    const { m, stage } = this.c;
    const { shot, at } = this.take;
    const u = this.t - at;
    const t = this.t;
    const f = m.f[i];
    const L = f.model.limbs;
    const psi = f.facing > 0 ? -f.yaw : -Math.PI + f.yaw;
    const toLocal = (v: THREE.Vector3): [number, number, number] => {
      const d = v.clone().normalize().applyAxisAngle(UP, -psi);
      return [d.x, d.y, d.z];
    };
    const qs = base.qs.map((q) => [...q] as Q);
    const blend = (k: number, target: Q, a: number): void => {
      const r = new THREE.Quaternion(...base.qs[k]).slerp(new THREE.Quaternion(...target), Math.max(0, Math.min(1, a)));
      qs[k] = [r.x, r.y, r.z, r.w];
    };
    const raise = (k: number, a: number, wiggle: number): void => {
      const d = L[k].dir;
      const l = Math.hypot(d[0] * 0.35, 1, d[2] * 0.35);
      blend(k, qFromTo(d, [(d[0] * 0.35) / l, 1 / l, (d[2] * 0.35) / l]), a * (0.8 + 0.2 * Math.sin(t * 16 + k * 2) * wiggle));
    };
    const arms = f.arms.filter((k) => !L[k].rigid);
    const at3 = new THREE.Vector3(f.x, f.y + GROUND, this.c.z0);
    if (i === 0) {
      if (shot === 'vela') {
        // Solo y a oscuras: tirita y mira para los dos lados.
        return { ...base, tilt: base.tilt + 0.018 * Math.sin(t * 47), yaw: base.yaw + 0.3 * Math.sin(t * 2.6) };
      }
      if (shot === 'mira') return { ...base, tilt: base.tilt - 0.1 * smooth(u) + 0.03 * Math.sin(t * 40) * smooth((u - 1.2) * 2) };
      if (shot === 'pantalones') {
        // Se mira… y se tapa con los brazos.
        const a = smooth((u - 1.35) * 5);
        arms.forEach((k) => blend(k, qFromTo(L[k].dir, toLocal(this.front(0).multiplyScalar(0.55).add(new THREE.Vector3(0, -0.85, 0)))), a));
        return { ...base, qs, tilt: base.tilt + 0.16 * a + 0.03 * Math.sin(t * 30) * a };
      }
      if (shot !== 'pinas') return base;
      PUNCHES.forEach((p, n) => {
        if (!arms.length) return;
        const v = u - p;
        if (v < 0 || v > 0.3) return;
        const k = arms[n % arms.length];
        blend(k, qFromTo(L[k].dir, toLocal(stage.camera.position.clone().sub(at3))), v < 0.08 ? 1 - (1 - v / 0.08) ** 3 : v < 0.16 ? 1 : 1 - (v - 0.16) / 0.14);
      });
      if (u > HERO) arms.forEach((k) => raise(k, smooth((u - HERO) * 5), 0.4));
      return { ...base, qs, tilt: base.tilt + 0.05 * Math.sin(u * 9) };
    }
    if (shot === 'pies' || (shot === 'silueta' && this.start('pies') === Infinity)) {
      // Entra a pasos de gigante: avanza de a saltos cortos y se balancea con cada uno.
      const done = STEPS.reduce((s, p) => s + smooth((u - p + 0.22) / 0.22), 0) / STEPS.length;
      const air = Math.max(...STEPS.map((p) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (u - p + 0.22) / 0.22))))));
      return { ...base, x: base.x - f.facing * 0.05 * (1 - done), y: base.y + 0.004 * air, tilt: base.tilt + 0.07 * Math.sin(done * STEPS.length * Math.PI) };
    }
    if (shot === 'silueta') return { ...base, tilt: base.tilt + 0.03 * Math.sin(t * 3) };
    if (shot === 'revela' || shot === 'poder') arms.forEach((k) => raise(k, smooth(u * 6), 1));
    // «Vitaminas, minerales»: saca músculo, un brazo por vez.
    if (shot === 'fuerza') arms.forEach((k, n) => raise(k, smooth(0.5 + 1.2 * Math.sin(t * 5.2 + n * Math.PI)), 0.3));
    const groove = shot === 'canta' ? 0.09 * Math.sin(t * 6.5) : shot === 'fuerza' ? 0.07 * Math.sin(t * 5.2) : 0;
    return { ...base, qs, tilt: base.tilt + groove };
  }

  camera(dt: number): void {
    const { m, stage, z0 } = this.c;
    const cam = stage.camera;
    const take = this.take;
    const { shot, at } = take;
    const u = this.t - at;
    /** 0..1 a lo largo del plano. */
    const k = Math.min(1, u / this.dur(take));
    const him = shot === 'pies' || shot === 'silueta' || shot === 'revela' || shot === 'canta' || shot === 'poder' || shot === 'fuerza';
    const i = him ? 1 : 0;
    const n = this.front(i);
    const side = new THREE.Vector3(-n.z, 0, n.x);
    const r = m.f[i].model.body[0].r;
    const from = (p: THREE.Vector3, dist: number, lateral = 0, up = 0): THREE.Vector3 => p.clone().addScaledVector(n, dist).addScaledVector(side, lateral).add(new THREE.Vector3(0, up, 0));
    const face = this.along(0, 0.62);
    let pos: THREE.Vector3;
    let look: THREE.Vector3;
    let focal = 45;
    let roll = 0;
    let rate = 9;
    let pan = 0;
    switch (shot) {
      case 'vela':
        pos = from(face, 0.13 - 0.03 * smooth(k), 0.02, -0.012);
        look = from(face, 0, -0.004, -0.006);
        break;
      case 'pies': {
        // A ras de la tabla: sólo los pies que entran en la luz.
        const foot = new THREE.Vector3(m.f[1].x, GROUND, z0);
        pos = from(foot, 0.07 + r, -0.004, 0.0075);
        look = from(foot, 0, -0.002, 0.0055);
        focal = 45;
        break;
      }
      case 'silueta':
        pos = from(this.along(1, 0.5), 0.17 + r * 2 - 0.03 * k, 0.03, -0.018);
        look = this.along(1, 0.55);
        if (this.start('pies') === Infinity) {
          // Entera, de los pies a la cabeza, y cada vez más cerca.
          pos = from(this.along(1, 0.5), 0.3 + r * 2 - 0.07 * k, 0.03, -0.012);
          look = this.along(1, 0.2);
        }
        focal = 40;
        rate = 5;
        break;
      case 'revela': {
        // Zoom de golpe (con un rebote) y torcido; después sigue acercándose despacio.
        const e = 1 - Math.exp(-u * 11) * Math.cos(u * 17);
        pos = from(this.along(1, 0.5), 0.14 + r * 2 - 0.028 * e - 0.012 * k, 0.03, -0.018);
        look = this.along(1, 0.55);
        focal = 34 + 7 * e;
        roll = 0.09 * e;
        rate = 40;
        pan = (0.012 + r * 0.6) * smooth((u - 0.2) * 4); // se corre: a la derecha entra el cartel con el nombre
        break;
      }
      case 'canta': {
        const fa = m.f[1].model.faceAt ?? { mouth: 0.44, eyes: 0.63 };
        const mid = from(this.along(1, (fa.mouth + fa.eyes) / 2), r);
        pos = from(mid, 0.05 + 2.4 * r - 0.006 * Math.abs(Math.sin(this.t * 6.5)), 0.012 - 0.024 * k, -0.003);
        look = mid.clone().add(new THREE.Vector3(0, -0.0025, 0)); // la boca, arriba del subtítulo
        focal = 50;
        roll = -0.06 + 0.12 * k;
        break;
      }
      case 'poder':
        // Desde el piso y con gran angular: se lo ve enorme.
        pos = from(new THREE.Vector3(m.f[1].x, GROUND, z0), 0.085 + r * 2 - 0.012 * k, 0.018, 0.006);
        look = this.along(1, 0.62);
        focal = 27;
        roll = 0.05 - 0.1 * k;
        break;
      case 'fuerza': {
        const a = -0.55 + 1.1 * smooth(k);
        pos = this.along(1, 0.5).addScaledVector(n.clone().applyAxisAngle(UP, a), 0.125 + r * 2).add(new THREE.Vector3(0, -0.012, 0));
        look = this.along(1, 0.56);
        focal = 40;
        break;
      }
      case 'mira':
        pos = from(face, 0.12 - 0.05 * smooth(k), 0.03 * (1 - k), -0.024 + 0.012 * k);
        look = from(face, 0, 0, 0.002);
        roll = -0.07 * k;
        break;
      case 'pantalones': {
        // De la cara, latigazo para abajo: es cierto, no tiene.
        const d = smooth((u - 1.2) * 6);
        const p = face.clone().lerp(this.along(0, 0.02), d);
        pos = from(p, 0.085 - 0.012 * k, 0.006, 0.002);
        look = p;
        rate = 25;
        break;
      }
      case 'pinas': {
        const h = smooth((u - HERO) / 0.35);
        pos = from(face, 0.085 + 0.07 * h, -0.03 * h, -0.01 - 0.014 * h);
        look = face.clone().lerp(this.along(0, 0.55), h);
        focal = 34;
        roll = -0.09 * h;
        rate = 14;
        break;
      }
      case 'vs': {
        const mid = this.along(0, 0.4).lerp(this.along(1, 0.4), 0.5);
        const gap = Math.abs(m.f[1].x - m.f[0].x);
        pos = mid.clone().add(new THREE.Vector3(0, 0.004, 0.15 + gap * 0.9 - 0.03 * smooth(k)));
        look = mid;
        focal = 40;
        break;
      }
    }
    const right = look.clone().sub(pos).cross(UP).normalize().multiplyScalar(pan);
    pos.add(right);
    look.add(right);
    // Corte seco al empezar cada plano; adentro de cada uno, la cámara se mueve suave.
    const cut = !this.fired.has(`toma-${at}`);
    this.fired.add(`toma-${at}`);
    const e = cut ? 1 : 1 - Math.exp(-dt * rate);
    this.camPos.lerp(pos, e);
    this.camLook.lerp(look, e);
    cam.setFocalLength(focal);
    cam.position.copy(this.camPos);
    if (this.shake > 1e-5) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, 0));
    cam.lookAt(this.camLook);
    if (roll) cam.rotateZ(roll);
    cam.updateMatrixWorld();
    stage.focusTarget.copy(this.camLook);
  }

  /** Terminó o la saltearon: deja las luces a pleno y nada de la escena de la vela. */
  dispose(): void {
    const { hud, set, views, black } = this.c;
    hud.present(null);
    hud.sub(null);
    black.style.opacity = '0';
    set.lights(1);
    set.candle(null, 0);
    this.candle.removeFromParent();
    views[1].face?.(0, 0);
    views[1].shadow?.(false);
  }
}
