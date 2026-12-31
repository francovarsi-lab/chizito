import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { CONFIG } from '../config';
import { BokehDofPass } from './BokehDofPass';
import { LookEffect } from './LookEffect';

const QUALITY_KEY = 'chz-calidad';
const CAPTURE = new URLSearchParams(location.search).has('capture');

/**
 * Renderer, cámara fija (50 mm), luz de ventana con sombras suaves y postprocesado:
 * AO (N8AO) → profundidad de campo bokeh → tone mapping AgX → viñeta → grano → SMAA.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  readonly composer: EffectComposer;
  readonly dof: BokehDofPass;
  /** Aberración cromática: en 0 no hace nada; la pelea la sacude en los golpes pesados y los poderes. */
  readonly aberration = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.2 });
  /** Ajuste de color y viñeta finales (la pelea los sube un poco). */
  readonly look: LookEffect;
  readonly vignette: VignetteEffect;
  /** Punto que la profundidad de campo mantiene en foco (el chizito o la pieza en la mano). */
  readonly focusTarget = new THREE.Vector3();
  private focusDistance = 0.2;
  /** Regulador de calidad: si no llega a ~50 fps baja un escalón (vuelve a probar uno más arriba al abrir de nuevo). La pelea lo apaga y usa el suyo. */
  autoQuality = !CAPTURE;
  /** Capturas: avanzar cuadros sin dibujarlos (sólo se dibuja el último). */
  dry = false;
  /** Escalón actual (0 = todo; `?calidad=N` lo fija de entrada). */
  quality = 0;
  private ao: { enabled: boolean } | null = null;
  private gov = { acc: 0, n: 0, warm: 1.5, frame: 0, last: 0, stalls: 0 };
  /** Cada cuántos cuadros se rehace la sombra del sol: armando casi nada se mueve (3); la aventura y la pelea la piden siempre (1). */
  shadowEvery = 3;
  /** Cuadros por segundo medidos en la última ventana (`?fps` los muestra). */
  fps = 0;
  private readonly readout = new URLSearchParams(location.search).has('fps') ? document.body.appendChild(document.createElement('div')) : null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: CAPTURE,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.pixelRatioMax));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false; // la pide `render`, según `shadowEvery`
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const cam = CONFIG.camera;
    this.camera = new THREE.PerspectiveCamera(30, 1, cam.near, cam.far);
    this.camera.filmGauge = 36;
    this.camera.setFocalLength(cam.focalLength);
    this.camera.position.copy(cam.position);
    this.camera.lookAt(cam.target);
    this.focusTarget.copy(CONFIG.chizitoCenter);

    // Luz de ventana de tarde: cálida, suave, con sombras de borde difuso.
    const L = CONFIG.light;
    this.sun = new THREE.DirectionalLight(L.color, L.intensity);
    this.sun.position.copy(CONFIG.chizitoCenter).addScaledVector(L.direction, 1.5);
    this.sun.target.position.set(0, 0, -0.2);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -0.6;
    sc.right = 0.6;
    sc.top = 0.6;
    sc.bottom = -0.6;
    sc.near = 0.5;
    sc.far = 3;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 3.5;
    this.sun.shadow.blurSamples = 16;
    this.sun.shadow.bias = -0.00004;
    this.sun.shadow.normalBias = 0.0004;
    this.scene.add(this.sun, this.sun.target);

    // Postprocesado
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    const ao = new N8AOPostPass(this.scene, this.camera, 1, 1);
    ao.configuration.aoRadius = CONFIG.ao.radius;
    ao.configuration.distanceFalloff = CONFIG.ao.distanceFalloff;
    ao.configuration.intensity = CONFIG.ao.intensity;
    ao.configuration.aoSamples = 16;
    ao.configuration.denoiseSamples = 8;
    ao.configuration.denoiseRadius = 8;
    ao.configuration.halfRes = true;
    ao.configuration.depthAwareUpsampling = true;
    ao.configuration.gammaCorrection = false;
    ao.configuration.color = new THREE.Color(0.08, 0.04, 0.02);
    if (!new URLSearchParams(location.search).has('noao')) {
      this.composer.addPass(ao);
      this.ao = ao;
    }

    this.dof = new BokehDofPass(this.camera);
    this.dof.focusBand = CONFIG.dof.focusBand;
    this.dof.blurRamp = CONFIG.dof.blurRamp;
    this.dof.maxBlur = CONFIG.dof.maxBlur;
    this.composer.addPass(this.dof);
    const tone = new ToneMappingEffect({
      mode:
        CONFIG.toneMapping === 'agx'
          ? ToneMappingMode.AGX
          : CONFIG.toneMapping === 'aces'
            ? ToneMappingMode.ACES_FILMIC
            : ToneMappingMode.NEUTRAL,
    });
    // Viñeta marcada: encierra la mesa como un escenario (en la pelea se oscurece más).
    const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.42 });
    this.vignette = vignette;
    // Look alegre y apetitoso: un poco más de color y de brillo.
    const look = new LookEffect(CONFIG.look);
    this.look = look;
    const bloom = new BloomEffect({
      intensity: CONFIG.bloom.intensity,
      luminanceThreshold: CONFIG.bloom.threshold,
      luminanceSmoothing: CONFIG.bloom.smoothing,
      mipmapBlur: true,
      radius: CONFIG.bloom.radius,
    });
    const grain = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: false });
    grain.blendMode.opacity.value = 0.035;
    this.composer.addPass(new EffectPass(this.camera, this.aberration, bloom, tone, look, vignette));
    this.finish = new EffectPass(this.camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM }), grain);
    this.composer.addPass(this.finish);

    window.addEventListener('resize', () => this.resize());
    this.resize();
    if (this.readout) this.readout.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;background:#000c;color:#fff;font:13px/1.4 monospace;padding:4px 8px;pointer-events:none';
    // Arranca donde quedó la última vez, menos uno (si aquella vez fue un tirón suelto, se recupera solo).
    const asked = new URLSearchParams(location.search).get('calidad');
    this.setQuality(Number(asked ?? (this.autoQuality ? Number(localStorage.getItem(QUALITY_KEY) ?? 0) - 1 : 0)));
  }

  private readonly finish: EffectPass;
  /** Pasada opcional sobre la imagen terminada (la tinta del K.O.); apagada no cuesta nada. */
  setOverlay(pass: EffectPass, on: boolean): void {
    if (!this.composer.passes.includes(pass)) this.composer.addPass(pass);
    pass.enabled = on;
    pass.renderToScreen = on;
    this.finish.renderToScreen = !on;
  }

  /**
   * Compila los shaders de lo que hay en escena TAL COMO se va a dibujar: el destino (el buffer del posprocesado, no la pantalla) y las
   * luces cambian la variante, y compilar la otra no sirve de nada.
   */
  compile(): Promise<unknown> {
    const was = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.inputBuffer);
    const done = this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
    this.renderer.setRenderTarget(was);
    return done;
  }

  /** Compilando lo que sigue: el juego espera quieto detrás de un telón (sin esto, cada shader nuevo trababa un cuadro). */
  holding = false;
  /** Al entrar a una etapa: telón, compilar todo junto en paralelo y recién ahí seguir. Con tope, por si la placa nunca avisa. */
  settle(first?: Promise<unknown>, max = 6000): Promise<void> {
    if (CAPTURE) return Promise.resolve();
    this.holding = true;
    document.body.classList.add('settling');
    return Promise.race([Promise.resolve(first).then(() => this.compile()), new Promise((r) => window.setTimeout(r, max))]).then(() => {
      this.holding = false;
      this.gov.warm = 0.8;
      this.gov.last = 0;
      // El primer cuadro (sube texturas y geometrías) también va detrás del telón.
      requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('settling')));
    });
  }

  /** ¿Dibuja sin placa de video? (aceleración apagada en el navegador: nada puede andar fluido así). */
  get gpu(): string {
    const gl = this.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  /**
   * Armando (cámara quieta, todo cerca) la imagen va SIEMPRE a la resolución de la pantalla: se ve cada píxel y no hay apuro. La
   * resolución sólo se achica jugando (aventura, pelea), donde manda la fluidez.
   */
  private sharp = false;
  setSharp(on: boolean): void {
    if (on === this.sharp) return;
    this.sharp = on;
    this.gov.warm = 0.8;
    this.applyRatio();
  }
  private applyRatio(): void {
    const q = this.quality;
    const top = Math.min(window.devicePixelRatio, CONFIG.pixelRatioMax);
    const k = q >= 5 ? 0.6 : q >= 4 ? 0.75 : q >= 2 ? 1 : 9;
    const ratio = this.sharp ? Math.max(Math.min(1, window.devicePixelRatio), q >= 5 ? Math.min(top, 1) : top) : Math.min(top, k);
    if (ratio === this.renderer.getPixelRatio()) return;
    this.renderer.setPixelRatio(ratio);
    this.resize();
  }

  /** Escalones (se suman): 1 sin AO · 2 resolución 1 y sombra 1024 · 3 sin desenfoque · 4 resolución 0,75 · 5 resolución 0,6 (ver `setSharp`). */
  setQuality(q: number): void {
    q = THREE.MathUtils.clamp(q || 0, 0, 5);
    if (q === this.quality) return;
    this.quality = q;
    if (q >= 1 && this.ao) this.ao.enabled = false;
    if (q >= 2 && this.sun.shadow.mapSize.x > 1024) {
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as { map: unknown }).map = null;
    }
    if (q >= 3) this.dof.enabled = false;
    this.applyRatio();
  }

  /** Mide y baja la calidad en menos de un segundo; si va MUY lento, varios escalones juntos (antes tardaba 13 s, de a uno). */
  private govern(): void {
    const g = this.gov;
    // Reloj propio: el dt del bucle viene recortado y no sirve para medir.
    const now = performance.now();
    const dt = g.last ? (now - g.last) / 1000 : 0;
    g.last = now;
    // Un tirón suelto (carga, compilación, volver de otra pestaña) no cuenta; tres seguidos no son un tirón: es que no da.
    if (dt > 0.25 && ++g.stalls < 3) {
      g.warm = Math.max(g.warm, 0.6);
      return;
    }
    if (dt <= 0.25) g.stalls = 0;
    if (g.stalls === 0 && (g.warm -= dt) > 0) return;
    g.acc += dt;
    g.n++;
    if (g.acc < 0.7) return;
    this.fps = g.n / g.acc;
    g.acc = g.n = 0;
    if (this.readout) this.readout.textContent = `${this.fps.toFixed(0)} fps · calidad ${this.quality} · ${this.gpu}`;
    const top = this.sharp ? 3 : 5; // armando, los escalones de resolución no aplican: que no arrastren a la aventura
    if (!this.autoQuality || this.quality >= top || this.fps >= 50) return;
    this.setQuality(Math.min(top, this.quality + (this.fps < 18 ? 3 : this.fps < 33 ? 2 : 1)));
    localStorage.setItem(QUALITY_KEY, String(this.quality));
    g.warm = 0.8;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    // filmGauge = 36 mm sobre el lado mayor: el encuadre horizontal de un 50 mm se mantiene.
    this.camera.setFocalLength(CONFIG.camera.focalLength);
    this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);
  }

  render(dt: number): void {
    // Enfoque suave hacia el objetivo (como un autofoco lento de cámara real).
    const d = this.camera.position.distanceTo(this.focusTarget);
    this.focusDistance += (d - this.focusDistance) * Math.min(1, dt * 6);
    this.dof.focusDistance = this.focusDistance;
    if (this.dry) return;
    const every = CAPTURE ? 1 : this.quality >= 2 ? Math.max(2, this.shadowEvery) : this.shadowEvery;
    if (this.gov.frame++ % every === 0) this.renderer.shadowMap.needsUpdate = true;
    this.composer.render(dt);
    this.govern();
  }
}
