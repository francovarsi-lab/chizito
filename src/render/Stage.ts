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
  /** Regulador de calidad: si no llega a ~50 fps baja un escalón (nunca vuelve a subir). La pelea lo apaga y usa el suyo. */
  autoQuality = !new URLSearchParams(location.search).has('capture');
  /** Capturas: avanzar cuadros sin dibujarlos (sólo se dibuja el último). */
  dry = false;
  /** Escalón actual (0 = todo; `?calidad=N` lo fija de entrada). */
  quality = 0;
  private ao: { enabled: boolean } | null = null;
  private gov = { acc: 0, n: 0, warm: 2.5, frame: 0, last: 0 };

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: new URLSearchParams(location.search).has('capture'),
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.pixelRatioMax));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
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
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.radius = 7;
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
    this.composer.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: SMAAPreset.HIGH }), grain));

    window.addEventListener('resize', () => this.resize());
    this.resize();
    const q0 = Number(new URLSearchParams(location.search).get('calidad') ?? 0);
    for (let i = 1; i <= q0; i++) this.setQuality(i);
  }

  /** Escalones: 1 resolución 1 · 2 sin AO · 3 sombra 1024 y cada dos cuadros · 4 sin desenfoque · 5 resolución 0,75. */
  setQuality(q: number): void {
    this.quality = q;
    const pr = window.devicePixelRatio;
    if (q === 1) this.renderer.setPixelRatio(Math.min(1, pr, CONFIG.pixelRatioMax));
    if (q === 2 && this.ao) this.ao.enabled = false;
    if (q === 3) {
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as { map: unknown }).map = null;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (q === 4) this.dof.enabled = false;
    if (q === 5) this.renderer.setPixelRatio(0.75);
    this.resize();
  }

  private govern(): void {
    const g = this.gov;
    // Reloj propio: el dt del bucle viene recortado a 1/20 y no sirve para medir.
    const now = performance.now();
    const dt = g.last ? (now - g.last) / 1000 : 0;
    g.last = now;
    // Desde el escalón 3 la sombra se rehace cada dos cuadros.
    if (this.quality >= 3) this.renderer.shadowMap.needsUpdate = (++g.frame & 1) === 0;
    if (!this.autoQuality || this.quality >= 5) return;
    // Un tirón suelto (carga, compilación) no cuenta: espera un rato antes de medir otra vez.
    if (dt > 0.25) {
      g.warm = Math.max(g.warm, 1);
      return;
    }
    if ((g.warm -= dt) > 0) return;
    g.acc += dt;
    g.n++;
    if (g.acc < 1.2) return;
    const fps = g.n / g.acc;
    g.acc = g.n = 0;
    if (fps < 50) {
      this.setQuality(this.quality + 1);
      g.warm = 1.5;
    }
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
    this.composer.render(dt);
    this.govern();
  }
}
