import { probeFile } from '../assets/probe';
import levels from './levels.json';

/**
 * Sonidos del juego. Para cada id busca public/assets/sounds/<id>.(ogg|mp3|wav); si no existe, usa un
 * placeholder sintetizado con Web Audio. Todo muy suave: es feedback, no protagonismo.
 *
 *  pick   — agarrar un snack (toque seco y suave)
 *  drop   — devolverlo (todavía más leve)
 *  crack  — primer contacto de la punta con el chizito (crack seco)
 *  crunch — crujido mínimo mientras entra (granos de ruido esporádicos)
 *  out    — la pieza sale del todo
 *
 * Pelea (para reemplazar por grabaciones propias con el mismo nombre de archivo):
 *  golpe, golpe-pesado, bloqueo, zumbido (algo pesado que corta el aire), pifio, escudo (se rompe),
 *  ko, round (cartel ROUND), pelea (¡A PELEAR!), combo (sale una combinación: UNO-DOS, RÁFAGA…), japish (el grito ¡JAPISH!), pimba (¡PIMBA!, patada que entra), soplamoco (¡SOPLAMOCO!, piña a la cara), risa (EL BROCOLOCO se ríe en su presentación),
 *  musica-cumple / musica-mesa / musica-torta (las del resto del juego, `scripts/make-music.py`), musica-pelea (música de la pelea, en loop; si no está, suena una base sintetizada), apagon (se cortan las luces), vela
 *  (se enciende la vela), rugido (EL BROCOLOCO ruge), brocoloco-frase1, huevo-frase1,
 *  quinoa-frase1 (lo que dice cada rival a oscuras, antes de mostrarse: `dark` en fight/present.ts),
 *  poder-carga (carga un poder), poder-queso, poder-rodada, poder-metralla
 *  Aventura: paso, salto, mano (se clava en la torta), aro, papel, avion, caja, logro, apaga (la vela), latido…
 *  hinchada-uh / hinchada-eh (los chizitos del bowl se asustan / festejan), quejido (le duele a tu chizito), grunido (le duele al
 *  rival), aire (cualquier golpe que sale), retumbe (el grave de los golpes de verdad), remate (el golpe que noquea)
 *
 * Aventura: caida (suena justo cuando el chizito se cae de la mesa, en cámara súper lenta; si el archivo existe, la cámara lenta
 *  dura lo mismo que el audio, entre 3 y 14 s); nene-hmm (el nene levanta la cabeza o sospecha), nene-asco (¡IUUU! te vio), nene-tira
 *  (te revolea al piso).
 */
export const IDS = ['pick', 'drop', 'crack', 'crunch', 'out', 'golpe', 'golpe-pesado', 'bloqueo', 'zumbido', 'pifio', 'escudo', 'ko', 'round', 'pelea', 'combo', 'japish', 'ahi-tene', 'tuki', 'pimba', 'soplamoco', 'risa', 'musica-pelea', 'apagon', 'vela', 'rugido', 'brocoloco-frase1', 'huevo-frase1', 'quinoa-frase1', 'poder-carga', 'poder-queso', 'poder-rodada', 'poder-metralla', 'atajada', 'guardia-rota', 'barrida', 'pasito', 'poder-nube', 'poder-trompo', 'poder-carozo', 'poder-acupuntura', 'poder-muralla', 'poder-olor', 'poder-arbolitos', 'poder-raices', 'poder-cascaras', 'poder-avalancha', 'poder-rearme', 'musica-brocoloco', 'musica-huevo', 'musica-quinoa', 'musica-cumple', 'musica-mesa', 'musica-torta', 'caida', 'nene-hmm', 'nene-asco', 'nene-tira', 'escalada-agarre', 'escalada-resbala', 'arandano', 'duda', 'vela-levanta', 'globo-fuego', 'derrite', 'esqui', 'viento', 'mano', 'agarrate', 'rompe', 'miedo', 'latido', 'paso', 'salto', 'logro', 'aro', 'papel', 'avion', 'caja', 'apaga', 'chizito-voz', 'madre-voz', 'padre-voz', 'tio-voz', 'madre-grito', 'nene-grito', 'nene-llora', 'tabla', 'pisada', 'roce', 'boing', 'cuchillo', 'tueste', 'cajita', 'hinchada-uh', 'hinchada-eh', 'quejido', 'grunido', 'aire', 'retumbe', 'remate'] as const;
export type SoundId = (typeof IDS)[number];

const EXTENSIONS: [string, number[]][] = [
  ['ogg', [0x4f, 0x67, 0x67, 0x53]], // OggS
  ['mp3', [0x49, 0x44, 0x33]], // ID3 (mp3 con etiqueta)
  ['wav', [0x52, 0x49, 0x46, 0x46]], // RIFF
];

/** La música va casi a la par de los efectos (Franco: "los efectos se escuchan mucho más que la música, no tiene que ser así"). */
const MUSIC = 0.8;
const SFX_GAIN = 1;
/** Los que corren la música al sonar. */
const LOUD = /^(golpe|bloqueo|escudo|guardia|barrida|ko|round|pelea|combo|remate|retumbe|hinchada|japish|tuki|pimba|soplamoco|risa|rugido|poder|.*frase|nene|caida|globo|derrite|rompe|logro|madre|padre|tio|tabla)/;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  /** Filtro de la música (KO: suena como debajo del agua) y oído para seguirle el bajo. */
  private muffler: BiquadFilterNode | null = null;
  private ear: AnalyserNode | null = null;
  private readonly bins = new Uint8Array(512);
  private bassAvg = 0.4;
  private files = new Map<SoundId, AudioBuffer>();
  private noise: AudioBuffer | null = null;
  private lastCrunch = 0;
  private music: { stop: () => void; out: GainNode; t0?: number } | null = null;
  /** Censura: la música queda en silencio (sigue corriendo, así vuelve donde iba). */
  private musicHush = false;
  volume = 1;

  constructor() {
    // Los navegadores sólo dejan arrancar el audio tras un gesto del usuario.
    const unlock = () => {
      const ctx = this.ensure();
      // La canción pedida antes del primer gesto arranca acá (el navegador no la deja sonar antes).
      void ctx.resume().then(() => this.want && !this.music && this.request());
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      this.graph(new AudioContext());
      void this.loadFiles();
    }
    return this.ctx!;
  }

  /**
   * Dos canales APARTE: efectos y música. Antes compartían el compresor y la canción aplastaba todo lo demás. Los efectos pasan por un
   * cuartito (eco corto: un golpe seco de sintetizador suena a juguete; con sala suena a algo que está ahí) y la música baja un
   * instante con cada golpe fuerte (`duck`).
   */
  private graph(ctx: AudioContext): void {
    this.ctx = ctx;
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, len);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 3;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * SFX_GAIN;
    this.master.connect(limiter);
    const room = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.round(len * 0.32), len);
    for (let c = 0; c < 2; c++) {
      const r = ir.getChannelData(c);
      for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / r.length);
    }
    room.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    this.master.connect(room).connect(wet).connect(limiter);
    this.musicBus = ctx.createGain();
    this.muffler = ctx.createBiquadFilter();
    this.muffler.type = 'lowpass';
    this.muffler.frequency.value = 20000;
    this.musicBus.connect(this.muffler).connect(limiter);
    this.ear = ctx.createAnalyser();
    this.ear.fftSize = 1024;
    this.ear.smoothingTimeConstant = 0.5;
    this.musicBus.connect(this.ear);
  }

  /** La música se corre un instante para que el golpe se escuche. */
  private duck(k: number): void {
    const g = this.musicBus?.gain;
    if (!g || !this.music) return;
    const t = this.ctx!.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(this.lift * (1 - 0.22 * k), t + 0.02);
    g.linearRampToValueAtTime(this.lift, t + 0.35);
  }
  private lift = 1;
  /** La canción al frente: la presentación de cada rival ES la canción. */
  swell(on: boolean): void {
    this.lift = on ? 1.45 : 1;
    if (this.ctx) this.musicBus?.gain.setTargetAtTime(this.lift, this.ctx.currentTime, 0.15);
  }

  /** Los efectos se cargan al primer gesto; las CANCIONES no (decodificadas ocupan ~50 MB cada una): ver `loadSong`. */
  private async loadFiles(): Promise<void> {
    await Promise.all(IDS.filter((id) => !id.startsWith('musica-')).map((id) => this.loadFile(id)));
  }

  private async loadFile(id: SoundId): Promise<void> {
    for (const [ext, magic] of EXTENSIONS) {
      const buf = await probeFile(`${import.meta.env.BASE_URL}assets/sounds/${id}.${ext}`, magic);
      if (!buf) continue;
      try {
        this.files.set(id, await this.ctx!.decodeAudioData(buf));
        return;
      } catch {
        /* formato no soportado: probar el siguiente */
      }
    }
  }

  private songs = new Map<SoundId, Promise<void>>();
  /** Baja y decodifica UNA canción (y la de respaldo `musica-pelea`) recién cuando hace falta; suelta las otras. */
  private loadSong(song: SoundId): Promise<void> {
    for (const id of [...this.files.keys()]) if (id.startsWith('musica-') && id !== song && id !== 'musica-pelea') {
      this.files.delete(id);
      this.songs.delete(id);
    }
    const one = (id: SoundId): Promise<void> => {
      if (!this.songs.has(id)) this.songs.set(id, this.loadFile(id));
      return this.songs.get(id)!;
    };
    return one(song).then(() => (this.files.has(song) ? undefined : one('musica-pelea')));
  }
  private musicReq = 0;

  /** Duración (s) del archivo propio de un sonido, o null si no hay archivo (suena el sintetizado). */
  duration(id: SoundId): number | null {
    return this.files.get(id)?.duration ?? null;
  }

  /** `intensity` 0..1 modula volumen y brillo del sonido (p. ej. profundidad o velocidad). */
  /** Botón CENSURAR de la pelea: tapa la voz del villano y pausa la música. */
  get censor(): boolean {
    return this.musicHush;
  }
  set censor(on: boolean) {
    this.musicHush = on;
    const m = this.music;
    if (!m || !this.ctx) return;
    const t = this.ctx.currentTime;
    m.out.gain.cancelScheduledValues(t);
    m.out.gain.setValueAtTime(m.out.gain.value, t);
    m.out.gain.linearRampToValueAtTime(on ? 0 : MUSIC, t + 0.35);
  }

  /** Cada sonido sale por su perilla (`levels.json`, medido con `scripts/audio-probe.mjs --write`): ninguno queda mudo ni tapa al resto. */
  private knobs = new Map<SoundId, GainNode>();
  private level(id: SoundId): GainNode {
    let g = this.knobs.get(id);
    if (!g) {
      g = this.ctx!.createGain();
      g.gain.value = 10 ** (((levels as Record<string, number>)[id] ?? 0) / 20);
      g.connect(this.master!);
      this.knobs.set(id, g);
    }
    return g;
  }
  /** Por dónde salen los sintetizados que se están armando (la perilla del sonido en curso). */
  private bus: GainNode | null = null;

  play(id: SoundId, intensity = 1): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.bus = this.level(id);
    const file = this.files.get(id);
    // CENSURADO: la voz del villano se tapa con el pitido de la tele.
    if (this.censor && /-frase\d$|^risa$|^rugido$/.test(id)) {
      this.tone({ f0: 1000, f1: 1000, dur: Math.min(2.6, file?.duration ?? 1.1), gain: 0.16, type: 'sine', attack: 0.01 });
      return;
    }
    if (LOUD.test(id)) this.duck(intensity);
    if (file) {
      const src = this.ctx.createBufferSource();
      src.buffer = file;
      if (!/frase|^caida/.test(id)) src.playbackRate.value = id === 'chizito-voz' ? 0.8 + Math.random() * 0.5 : 0.94 + Math.random() * 0.12; // el mismo golpe dos veces nunca suena igual
      const g = this.ctx.createGain();
      g.gain.value = 0.4 + 0.6 * intensity;
      src.connect(g).connect(this.level(id));
      src.start();
      return;
    }
    // Sin archivo propio: los que son lo MISMO comparten sonido; lo demás tiene el suyo abajo.
    const alias: Partial<Record<SoundId, SoundId>> = { atajada: 'bloqueo', 'guardia-rota': 'escudo', 'poder-nube': 'poder-queso', 'poder-olor': 'poder-queso', 'escalada-agarre': 'mano' };
    if (alias[id]) return this.play(alias[id]!, intensity);
    switch (id) {
      case 'crack':
        this.burst({ freq: 2600, q: 1.4, dur: 0.05, gain: 0.5 * intensity, lowFreq: 180 });
        this.burst({ freq: 5200, q: 2, dur: 0.02, gain: 0.25 * intensity, delay: 0.004 });
        break;
      case 'crunch': {
        // Crujido muy leve: granos esporádicos, no más de ~25 por segundo.
        const now = this.ctx.currentTime;
        if (now - this.lastCrunch < 0.04) return;
        this.lastCrunch = now;
        this.burst({ freq: 1800 + Math.random() * 2400, q: 2.5, dur: 0.012 + Math.random() * 0.012, gain: 0.07 * intensity });
        break;
      }
      case 'pick':
        this.burst({ freq: 900, q: 0.9, dur: 0.06, gain: 0.18, lowFreq: 140 });
        break;
      case 'drop':
        this.burst({ freq: 700, q: 0.8, dur: 0.05, gain: 0.1, lowFreq: 110 });
        break;
      case 'out':
        this.burst({ freq: 1400, q: 1.2, dur: 0.04, gain: 0.16 });
        break;
      // ── Pelea: sintetizados (con cuerpo) hasta que estén las grabaciones ──
      case 'golpe':
        // Piña: golpe sordo (cuerpo) + chasquido + crujido de chizito.
        this.tone({ f0: 190, f1: 55, dur: 0.13, gain: 0.75 * intensity });
        this.burst({ freq: 2400, q: 1.1, dur: 0.05, gain: 0.5 * intensity });
        this.crackle(4, 0.06, 0.22 * intensity);
        break;
      case 'golpe-pesado':
        this.tone({ f0: 130, f1: 38, dur: 0.28, gain: 1 * intensity });
        this.burst({ freq: 900, q: 0.8, dur: 0.12, gain: 0.6 * intensity, type: 'lowpass' });
        this.burst({ freq: 3000, q: 1.4, dur: 0.06, gain: 0.45 * intensity, delay: 0.008 });
        this.crackle(8, 0.12, 0.3 * intensity);
        break;
      case 'bloqueo':
        // Toc de madera (palito contra palito).
        this.tone({ f0: 520, f1: 380, dur: 0.07, gain: 0.5 * intensity, type: 'triangle' });
        this.tone({ f0: 1270, f1: 1100, dur: 0.04, gain: 0.25 * intensity, type: 'triangle' });
        this.burst({ freq: 1800, q: 3, dur: 0.03, gain: 0.3 * intensity });
        break;
      case 'zumbido':
        // Algo pesado que corta el aire: ¡fuuum!
        this.burst({ freq: 300, sweep: 1500, q: 2, dur: 0.3, gain: 0.45 * intensity, attack: 0.12 });
        break;
      case 'pifio':
        // Golpe al aire: ¡fiuuu! y un "boing" de dibujito.
        this.burst({ freq: 1800, sweep: 350, q: 2.5, dur: 0.28, gain: 0.4 * intensity, attack: 0.05 });
        this.tone({ f0: 620, f1: 180, dur: 0.35, gain: 0.25 * intensity, delay: 0.12, vibrato: 18 });
        break;
      case 'escudo':
        for (let k = 0; k < 7; k++) this.burst({ freq: 2000 + Math.random() * 3000, q: 2.5, dur: 0.04, gain: 0.42 * intensity, delay: k * 0.022 });
        this.tone({ f0: 300, f1: 90, dur: 0.2, gain: 0.5 * intensity });
        break;
      case 'ko':
        this.tone({ f0: 110, f1: 30, dur: 0.7, gain: 1 });
        this.burst({ freq: 600, q: 0.6, dur: 0.5, gain: 0.7, type: 'lowpass' });
        // Silbato que cae: el que pierde se desploma.
        this.tone({ f0: 1700, f1: 300, dur: 0.9, gain: 0.22, delay: 0.25, type: 'triangle', vibrato: 7 });
        break;
      case 'risa':
        this.voice(['ja', 'ja', 'ja', 'ja'], 0.9, 0, 0.16);
        break;
      case 'japish':
        this.voice(['ja'], 1.1, 0, 0.12);
        this.burst({ freq: 5200, q: 1.2, dur: 0.22, gain: 0.4 * intensity, delay: 0.12, attack: 0.03 });
        break;
      case 'pimba':
        this.voice(['pi', 'ba'], 1.25, 0, 0.12);
        this.tone({ f0: 160, f1: 50, dur: 0.15, gain: 0.5 * intensity, delay: 0.12 });
        break;
      case 'soplamoco':
        this.burst({ freq: 2600, q: 0.7, dur: 0.3, gain: 0.35 * intensity, attack: 0.1 });
        this.voice(['so', 'pla', 'mo', 'co'], 1.1, 0.12, 0.1);
        break;
      case 'apagon':
        this.burst({ freq: 3000, q: 3, dur: 0.04, gain: 0.7 });
        this.tone({ f0: 120, f1: 40, dur: 0.9, gain: 0.45, type: 'sawtooth', lp: 400, delay: 0.02 });
        break;
      case 'vela':
        this.burst({ freq: 4200, q: 0.8, dur: 0.15, gain: 0.4 });
        this.burst({ freq: 700, q: 0.5, dur: 0.6, gain: 0.25, delay: 0.1, type: 'lowpass', attack: 0.08 });
        break;
      case 'rugido':
        for (let k = 0; k < 4; k++) this.tone({ f0: 95 + k * 23, f1: 70 + k * 15, dur: 1.1, gain: 0.3 * intensity, type: 'sawtooth', lp: 700, vibrato: 9 + k, attack: 0.08 });
        this.burst({ freq: 500, q: 0.7, dur: 1.1, gain: 0.5 * intensity, type: 'lowpass', attack: 0.1 });
        break;
      case 'brocoloco-frase1':
      case 'huevo-frase1':
      case 'quinoa-frase1': {
        // Voz de dibujito (formantes) hasta que esté la grabación: el huevo más agudo, la quinoa más grave.
        const pitch = id.startsWith('huevo') ? 1.45 : id.startsWith('quinoa') ? 0.62 : 0.95;
        const syl = ['ma', 'mo', 'te', 'vo', 'la', 'chi', 'ja', 'po', 'ro'];
        this.voice(Array.from({ length: 7 }, (_, k) => syl[(k * 5 + id.length) % syl.length]), pitch, 0, 0.13, false);
        break;
      }
      case 'combo':
        this.tone({ f0: 660, f1: 660, dur: 0.1, gain: 0.3 * intensity, type: 'square', lp: 2500 });
        this.tone({ f0: 990, f1: 990, dur: 0.18, gain: 0.3 * intensity, type: 'square', lp: 2500, delay: 0.09 });
        break;
      case 'round':
        // Campana del ring.
        for (const [f, gn] of [[880, 0.45], [1760, 0.2], [2640, 0.1], [1320, 0.12]] as const) this.tone({ f0: f, f1: f, dur: 1.4, gain: gn, attack: 0.002 });
        break;
      case 'pelea':
        // ¡Ta-dáaa! de bronces.
        for (const f of [261.6, 329.6, 392]) this.tone({ f0: f, f1: f, dur: 0.12, gain: 0.18, type: 'sawtooth', lp: 1800 });
        for (const f of [349.2, 440, 523.3]) this.tone({ f0: f, f1: f, dur: 0.6, gain: 0.2, type: 'sawtooth', lp: 2200, delay: 0.14, vibrato: 5 });
        break;
      case 'poder-carga':
        this.tone({ f0: 180, f1: 1100, dur: 0.4, gain: 0.3, type: 'sawtooth', lp: 2500, vibrato: 22 });
        break;
      case 'poder-queso':
        // ¡Puf! de polvito y unos brillitos.
        this.burst({ freq: 800, q: 0.5, dur: 0.5, gain: 0.7, type: 'lowpass', attack: 0.02 });
        for (let k = 0; k < 5; k++) this.tone({ f0: 2000 + k * 380, f1: 2400 + k * 380, dur: 0.12, gain: 0.08, delay: 0.1 + k * 0.05 });
        break;
      case 'poder-raices':
        // Raíces: la madera cruje y se agrieta (chasquidos secos) sobre un retumbo grave que sube.
        this.tone({ f0: 45, f1: 80, dur: 1.0, gain: 0.5, type: 'triangle', lp: 300 });
        for (let k = 0; k < 7; k++) this.burst({ freq: 900 + k * 250, q: 3, dur: 0.03, gain: 0.35, delay: 0.1 + k * 0.09 + Math.random() * 0.03 });
        break;
      case 'poder-rodada':
        for (let k = 0; k < 6; k++) this.tone({ f0: 70, f1: 55, dur: 0.18, gain: 0.45, delay: k * 0.12, type: 'triangle' });
        this.burst({ freq: 300, q: 0.7, dur: 0.8, gain: 0.4, type: 'lowpass', attack: 0.1 });
        break;
      // ── Aventura: cada acción con SU sonido (madera, bizcochuelo, papel, cartón, fruta) ──
      case 'paso':
        // Punta de palito sobre el mantel.
        this.tone({ f0: 760 + Math.random() * 160, f1: 420, dur: 0.022, gain: 0.2 * intensity, type: 'triangle' });
        this.burst({ freq: 420, q: 0.7, dur: 0.03, gain: 0.3 * intensity, type: 'lowpass' });
        break;
      case 'pasito':
        for (const d of [0, 0.07]) this.tone({ f0: 620, f1: 340, dur: 0.03, gain: 0.3 * intensity, type: 'triangle', delay: d });
        break;
      case 'salto':
        this.tone({ f0: 230, f1: 560, dur: 0.13, gain: 0.3 * intensity, type: 'triangle' });
        break;
      case 'mano':
        // Palito que se clava en el bizcochuelo: toc blando y miguitas.
        this.tone({ f0: 340, f1: 170, dur: 0.06, gain: 0.42 * intensity, type: 'triangle' });
        this.burst({ freq: 520, q: 0.7, dur: 0.07, gain: 0.45 * intensity, type: 'lowpass' });
        this.crackle(3, 0.08, 0.1 * intensity);
        break;
      case 'agarrate':
        // Se agarra de golpe: dos tocs secos y el bizcochuelo que cede.
        this.tone({ f0: 480, f1: 210, dur: 0.07, gain: 0.55 * intensity, type: 'triangle' });
        this.tone({ f0: 420, f1: 180, dur: 0.08, gain: 0.5 * intensity, type: 'triangle', delay: 0.07 });
        this.burst({ freq: 600, q: 0.6, dur: 0.14, gain: 0.5 * intensity, type: 'lowpass', delay: 0.02 });
        this.crackle(7, 0.2, 0.16 * intensity);
        break;
      case 'escalada-resbala':
        // Rasguña la pared para abajo: raspones cada vez más graves.
        for (let k = 0; k < 9; k++) this.burst({ freq: 2100 - k * 150, q: 3.5, dur: 0.05, gain: 0.32 * intensity, delay: k * 0.05 + Math.random() * 0.015 });
        this.tone({ f0: 760, f1: 230, dur: 0.5, gain: 0.1 * intensity, type: 'triangle', vibrato: 16 });
        break;
      case 'miedo':
        // Aspira y se le escapa un gritito finito.
        this.burst({ freq: 1300, sweep: 2800, q: 1.4, dur: 0.2, gain: 0.2 * intensity, attack: 0.14 });
        this.voice(['a'], 2.5, 0.2, 0.2, true);
        break;
      case 'latido':
        this.tone({ f0: 74, f1: 42, dur: 0.16, gain: 1 * intensity });
        this.tone({ f0: 66, f1: 38, dur: 0.18, gain: 0.7 * intensity, delay: 0.2 });
        break;
      case 'duda':
        this.tone({ f0: 392, f1: 388, dur: 0.35, gain: 0.16 * intensity, type: 'triangle' });
        this.tone({ f0: 311, f1: 305, dur: 0.6, gain: 0.16 * intensity, type: 'triangle', delay: 0.3, vibrato: 5 });
        break;
      case 'caida':
        // Silbato que baja y el aire que se levanta alrededor.
        this.tone({ f0: 1250, f1: 170, dur: 3.2, gain: 0.13 * intensity, type: 'triangle', vibrato: 5, attack: 0.05 });
        this.burst({ freq: 260, sweep: 1500, q: 0.8, dur: 3.4, gain: 0.3 * intensity, attack: 1.8 });
        break;
      case 'rompe':
        // Chizito que se hace pedazos.
        this.burst({ freq: 1900, q: 0.9, dur: 0.07, gain: 0.7 * intensity });
        this.tone({ f0: 210, f1: 60, dur: 0.12, gain: 0.5 * intensity });
        this.crackle(22, 0.45, 0.35 * intensity);
        break;
      case 'arandano':
        // Fruta blanda que pega: ¡plop!
        this.tone({ f0: 190, f1: 430, dur: 0.07, gain: 0.5 * intensity });
        this.burst({ freq: 700, q: 0.8, dur: 0.06, gain: 0.35 * intensity, type: 'lowpass' });
        break;
      case 'nene-hmm':
        // «¿Mmm?» con la boca llena.
        this.tone({ f0: 165, f1: 235, dur: 0.45, gain: 0.4 * intensity, type: 'sawtooth', lp: 420, vibrato: 6, attack: 0.06 });
        break;
      case 'nene-asco':
        this.voice(['i', 'u', 'u', 'u'], 1.55, 0, 0.2, true);
        break;
      case 'nene-tira':
        this.voice(['a'], 1.3, 0, 0.18, true);
        this.burst({ freq: 260, sweep: 1700, q: 1.6, dur: 0.4, gain: 0.5 * intensity, attack: 0.16, delay: 0.08 });
        break;
      case 'vela-levanta':
        this.tone({ f0: 262, f1: 523, dur: 0.7, gain: 0.2 * intensity, type: 'triangle', attack: 0.1 });
        this.burst({ freq: 900, q: 0.5, dur: 0.7, gain: 0.2 * intensity, type: 'lowpass', attack: 0.2 });
        break;
      case 'globo-fuego':
        this.burst({ freq: 3400, q: 0.6, dur: 0.06, gain: 0.9 * intensity });
        this.burst({ freq: 900, sweep: 180, q: 0.5, dur: 1.1, gain: 0.8 * intensity, type: 'lowpass', attack: 0.04, delay: 0.04 });
        this.tone({ f0: 90, f1: 34, dur: 0.6, gain: 0.8 * intensity });
        break;
      case 'derrite':
        // Yogur espeso: glup, glup.
        for (let k = 0; k < 7; k++) this.tone({ f0: 110 + Math.random() * 70, f1: 230 + Math.random() * 110, dur: 0.12, gain: 0.34 * intensity, delay: k * 0.17 + Math.random() * 0.06 });
        break;
      case 'esqui':
        this.burst({ freq: 700, sweep: 1500, q: 0.7, dur: 0.9, gain: 0.4 * intensity, attack: 0.25 });
        break;
      case 'viento':
      case 'avion':
        // Papel que corta el aire.
        this.burst({ freq: 420, sweep: 1500, q: 1, dur: 0.75, gain: 0.45 * intensity, attack: 0.3 });
        for (let k = 0; k < 5; k++) this.burst({ freq: 2600, q: 1.2, dur: 0.03, gain: 0.1 * intensity, delay: 0.1 + k * 0.06 });
        break;
      case 'papel':
        for (let k = 0; k < 6; k++) this.burst({ freq: 3000 + Math.random() * 3200, q: 1.1, dur: 0.03 + Math.random() * 0.03, gain: 0.26 * intensity, delay: Math.random() * 0.16 });
        break;
      case 'caja':
        // Tapa de cartón (o de tupper): golpe hueco.
        this.tone({ f0: 165, f1: 88, dur: 0.13, gain: 0.6 * intensity, type: 'triangle' });
        this.burst({ freq: 750, q: 0.6, dur: 0.1, gain: 0.6 * intensity, type: 'lowpass' });
        break;
      case 'aro':
        // Mordisco al aro y dos campanitas.
        this.crackle(9, 0.12, 0.3 * intensity);
        this.tone({ f0: 784, f1: 784, dur: 0.16, gain: 0.2 * intensity, type: 'triangle', delay: 0.03 });
        this.tone({ f0: 1175, f1: 1175, dur: 0.28, gain: 0.2 * intensity, type: 'triangle', delay: 0.1 });
        break;
      case 'logro':
        [523, 659, 784, 1047].forEach((f, k) => this.tone({ f0: f, f1: f, dur: k === 3 ? 0.7 : 0.22, gain: 0.24 * intensity, type: 'triangle', delay: k * 0.1 }));
        break;
      case 'apaga':
        // Llama que se apaga: pssst.
        this.burst({ freq: 5200, sweep: 2200, q: 0.6, dur: 0.5, gain: 0.35 * intensity, attack: 0.01 });
        break;
      // ── Poderes y gestos de la pelea que antes sonaban a otra cosa ──
      case 'tuki':
        this.voice(['tu', 'ki'], 1.35, 0, 0.1);
        this.tone({ f0: 180, f1: 60, dur: 0.12, gain: 0.45 * intensity, delay: 0.1 });
        break;
      case 'barrida':
        this.burst({ freq: 350, sweep: 1200, q: 1.4, dur: 0.22, gain: 0.45 * intensity, attack: 0.08 });
        this.tone({ f0: 150, f1: 48, dur: 0.2, gain: 0.7 * intensity, delay: 0.18 });
        break;
      case 'poder-trompo':
        for (let k = 0; k < 3; k++) this.burst({ freq: 320, sweep: 1700, q: 1.8, dur: 0.3, gain: 0.5 * intensity, attack: 0.14, delay: k * 0.28 });
        break;
      case 'poder-carozo':
        this.tone({ f0: 320, f1: 900, dur: 0.05, gain: 0.6 * intensity });
        this.burst({ freq: 1600, sweep: 700, q: 2.5, dur: 0.25, gain: 0.35 * intensity, delay: 0.04 });
        break;
      case 'poder-acupuntura':
        for (let k = 0; k < 5; k++) this.burst({ freq: 5200, q: 5, dur: 0.02, gain: 0.6 * intensity, delay: k * 0.08, lowFreq: 300 });
        break;
      case 'poder-muralla':
        for (let k = 0; k < 3; k++) this.tone({ f0: 150 - k * 22, f1: 70, dur: 0.14, gain: 0.6 * intensity, type: 'triangle', delay: k * 0.11 });
        this.crackle(8, 0.3, 0.2 * intensity);
        break;
      case 'poder-arbolitos':
        // Hojas que se sacuden y caen.
        for (let k = 0; k < 16; k++) this.burst({ freq: 3600 + Math.random() * 2600, q: 0.9, dur: 0.05, gain: 0.16 * intensity, delay: k * 0.07 + Math.random() * 0.04, attack: 0.012 });
        break;
      case 'poder-cascaras':
        for (let k = 0; k < 9; k++) this.burst({ freq: 3800 + Math.random() * 1800, q: 5, dur: 0.018, gain: 0.45 * intensity, delay: k * 0.05 + Math.random() * 0.03 });
        break;
      case 'poder-avalancha':
      case 'poder-rearme': {
        // Miles de granitos corriendo: la ola crece y rompe; al rearmarse, sube.
        const up = id === 'poder-rearme';
        this.burst({ freq: up ? 900 : 500, sweep: up ? 3200 : 1400, q: 0.6, dur: 1.3, gain: 0.45 * intensity, attack: 0.7 });
        for (let k = 0; k < 30; k++) this.burst({ freq: 2400 + Math.random() * 3200, q: 4, dur: 0.012, gain: 0.16 * intensity, delay: Math.random() * 1.2 });
        if (!up) this.tone({ f0: 80, f1: 36, dur: 0.6, gain: 0.7 * intensity, delay: 0.8 });
        break;
      }
      case 'poder-metralla':
        // Ráfaga de granitos: muchos tic-tic.
        for (let k = 0; k < 18; k++) this.burst({ freq: 2500 + Math.random() * 3500, q: 4, dur: 0.015, gain: 0.3, delay: k * 0.018 + Math.random() * 0.01 });
        this.burst({ freq: 600, sweep: 2400, q: 1.5, dur: 0.25, gain: 0.35, attack: 0.02 });
        break;
    }
  }

  /** Oscilador con caída de tono (cuerpo de un golpe, campana, voz): de `f0` a `f1` Hz en `dur` s. */
  private tone(o: { f0: number; f1: number; dur: number; gain: number; delay?: number; type?: OscillatorType; attack?: number; vibrato?: number; lp?: number }): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = o.vibrato;
      lg.gain.value = o.f0 * 0.03;
      lfo.connect(lg).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + o.dur + 0.05);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let node: AudioNode = osc;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      node = node.connect(f);
    }
    node.connect(g).connect(this.bus!);
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  /** Crujido de chizito: `n` granitos de ruido agudo repartidos en `span` s. */
  private crackle(n: number, span: number, gain: number): void {
    for (let k = 0; k < n; k++) this.burst({ freq: 2500 + Math.random() * 4000, q: 3, dur: 0.008 + Math.random() * 0.012, gain: gain * (0.5 + Math.random() * 0.5), delay: Math.random() * span });
  }

  /**
   * Voz de dibujito: cada sílaba es una consonante de ruido + una vocal con sus formantes (filtros) sobre un diente de sierra,
   * con la entonación que sube y baja. `shout` = gritado (más fuerte y más agudo al final).
   */
  private voice(syllables: string[], pitch: number, delay: number, len: number, shout = false): void {
    const ctx = this.ctx!;
    const F: Record<string, [number, number]> = { a: [800, 1200], e: [500, 1900], i: [300, 2300], o: [500, 900], u: [330, 800] };
    syllables.forEach((sy, k) => {
      const t = ctx.currentTime + delay + k * len * 1.15;
      const vowel = sy[sy.length - 1];
      const [f1, f2] = F[vowel] ?? F.a;
      const base = 150 * pitch * (1 + 0.12 * Math.sin(k * 1.7) + (shout ? k * 0.06 : 0));
      if ('pjtcsch'.includes(sy[0])) this.burst({ freq: sy[0] === 's' || sy[0] === 'c' ? 5000 : 2500, q: 1, dur: 0.035, gain: shout ? 0.3 : 0.18, at: t });
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.linearRampToValueAtTime(base * (shout ? 1.15 : 0.92), t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.02);
      g.gain.exponentialRampToValueAtTime(shout ? 0.5 : 0.32, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      for (const [f, q, gn] of [[f1, 8, 1], [f2, 10, 0.6]] as const) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f * (pitch > 1.2 ? 1.15 : pitch < 0.8 ? 0.85 : 1);
        bp.Q.value = q;
        const fg = ctx.createGain();
        fg.gain.value = gn * 2.2;
        osc.connect(bp).connect(fg).connect(g);
      }
      g.connect(this.bus!);
      osc.start(t + 0.02);
      osc.stop(t + len + 0.05);
    });
  }

  /**
   * Música de la pelea: `assets/sounds/musica-pelea.(ogg|mp3|wav)` en loop si está; si no, una base sintetizada (bombo, caja,
   * platillo y un bajo en menor a 132 BPM) hasta que esté la de verdad. Entra y sale con fundido; pedir la que ya suena no hace nada. `from` = desde qué segundo
   * (se pregunta al arrancar, que puede tardar lo que tarde la bajada); con `from` entra de una, sin fundido.
   */
  musicOn(on: boolean, song: SoundId = 'musica-pelea', from?: () => number): void {
    if (on && this.want?.song === song) return;
    this.want = on ? { song, from } : null;
    this.request();
  }
  /** Lo que tiene que estar sonando (si todavía no hubo un gesto, arranca con el primero). */
  private want: { song: SoundId; from?: () => number } | null = null;
  private request(): void {
    const req = ++this.musicReq;
    this.music?.stop();
    this.music = null;
    const { want } = this;
    if (!want || this.ctx?.state !== 'running') return;
    // La canción se baja recién ahora (unos cientos de ms); si mientras tanto se apagó o se pidió otra, no arranca.
    void this.loadSong(want.song).then(() => {
      if (req === this.musicReq) this.startMusic(want.song, want.from);
    });
  }
  /** Baja la canción de antemano (así arranca en el momento). */
  prepare(song: SoundId): Promise<void> {
    return this.ctx ? this.loadSong(song) : Promise.resolve();
  }
  /** La música se tapa (KO en cámara lenta) o vuelve a sonar abierta. */
  muffle(on: boolean): void {
    if (this.ctx) this.muffler?.frequency.setTargetAtTime(on ? 320 : 20000, this.ctx.currentTime, on ? 0.05 : 0.35);
  }
  /** Golpe del bajo de la canción que suena, 0..1 (cuánto se despega de su propio promedio): las luces laten con esto. */
  beat(): number {
    if (!this.ear || !this.music) return 0;
    this.ear.getByteFrequencyData(this.bins);
    const bass = (this.bins[1] + this.bins[2] + this.bins[3]) / 765; // 43–150 Hz
    this.bassAvg += (bass - this.bassAvg) * 0.02;
    return Math.max(0, Math.min(1, (bass - this.bassAvg) * 5));
  }
  /** ¿Suena? (los navegadores no dejan hasta el primer gesto). */
  get running(): boolean {
    return this.ctx?.state === 'running';
  }
  /** Por qué segundo va la canción (lo que se ESCUCHA: descuenta la demora de la salida), o null si no suena ninguna. */
  songTime(): number | null {
    return this.music?.t0 === undefined ? null : this.ctx!.currentTime - this.music.t0 - (this.ctx!.outputLatency || 0);
  }

  private startMusic(song: SoundId, from?: () => number): void {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(this.musicHush ? 0 : MUSIC, ctx.currentTime + (from ? 0.15 : 1.2));
    const trim = ctx.createGain(); // las canciones no vienen todas igual de fuertes
    trim.gain.value = 10 ** (((levels as Record<string, number>)[song] ?? 0) / 20);
    out.connect(trim).connect(this.musicBus!);
    const fadeOut = (): number => {
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
      out.gain.linearRampToValueAtTime(0, ctx.currentTime + 2.2); // fundido cruzado con la canción que entra
      return ctx.currentTime + 2.3;
    };
    // Una canción por villano (`musica-brocoloco`, …); si no está, la de la pelea; si tampoco, la base sintetizada.
    const file = this.files.get(song) ?? this.files.get('musica-pelea');
    if (file) {
      const src = ctx.createBufferSource();
      src.buffer = file;
      src.loop = true;
      src.connect(out);
      const at = from?.() ?? 0;
      src.start(0, at);
      this.music = { stop: () => src.stop(fadeOut()), out, t0: ctx.currentTime - at };
      return;
    }
    const eighth = 60 / 132 / 2;
    const BASS = [0, 0, 12, 0, 3, 0, 10, 7, 0, 0, 12, 0, 5, 3, 0, -2]; // semitonos sobre La 1
    let next = ctx.currentTime + 0.1;
    let i = 0;
    const note = (t: number, semis: number): void => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 55 * Math.pow(2, semis / 12);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(220, t + eighth);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + eighth * 0.95);
      o.connect(lp).connect(g).connect(out);
      o.start(t);
      o.stop(t + eighth);
    };
    const kick = (t: number): void => {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.22);
    };
    const timer = window.setInterval(() => {
      while (next < ctx.currentTime + 0.25) {
        const b = i % 16;
        if (b % 4 === 0) kick(next);
        if (b % 8 === 4) this.burst({ freq: 1800, q: 0.7, dur: 0.14, gain: 0.35, lowFreq: 190, at: next, out });
        if (b % 2 === 1) this.burst({ freq: 8000, q: 1.5, dur: 0.035, gain: 0.12, at: next, out });
        note(next, BASS[b]);
        next += eighth;
        i++;
      }
    }, 60);
    this.music = {
      stop: () => {
        window.clearInterval(timer);
        fadeOut();
      },
      out,
    };
  }

  /** Ráfaga de ruido filtrado con envolvente percusiva (+ un "golpe" grave opcional). */
  private burst(o: { freq: number; q: number; dur: number; gain: number; delay?: number; lowFreq?: number; at?: number; out?: AudioNode; type?: BiquadFilterType; sweep?: number; attack?: number }): void {
    const ctx = this.ctx!;
    const t = o.at ?? ctx.currentTime + (o.delay ?? 0);
    const dest = o.out ?? this.bus!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = o.type ?? 'bandpass';
    bp.frequency.setValueAtTime(o.freq, t);
    if (o.sweep) bp.frequency.exponentialRampToValueAtTime(o.sweep, t + o.dur);
    bp.Q.value = o.q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain, t + (o.attack ?? 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(bp).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5, o.dur + 0.02);
    if (o.lowFreq) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(o.lowFreq, t);
      osc.frequency.exponentialRampToValueAtTime(o.lowFreq * 0.6, t + o.dur);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(o.gain * 0.5, t + 0.003);
      og.gain.exponentialRampToValueAtTime(0.0001, t + o.dur * 1.2);
      osc.connect(og).connect(dest);
      osc.start(t);
      osc.stop(t + o.dur * 1.3);
    }
  }
}
