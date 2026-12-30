import * as THREE from 'three';

/** Lo que se usa del runtime oficial de Effekseer (v1.70, MIT; `public/assets/effekseer/`). */
interface EfkContext {
  init(gl: WebGLRenderingContext | WebGL2RenderingContext, settings?: object): void;
  update(frames: number): void;
  draw(): void;
  setProjectionMatrix(m: ArrayLike<number>): void;
  setCameraMatrix(m: ArrayLike<number>): void;
  loadEffect(path: string, scale: number, onload: () => void, onerror: (why: string, path: string) => void): object;
  play(effect: object, x: number, y: number, z: number): { setFrame(n: number): void; setScale(x: number, y: number, z: number): void } | null;
}
declare global {
  interface Window {
    effekseer?: { initRuntime(wasm: string, ok: () => void, bad: () => void): void; createContext(): EfkContext };
  }
}

const DIR = `${import.meta.env.BASE_URL}assets/effekseer/`;
/** Segundos que vive el golpe más largo: después no se dibuja nada (guardar y devolver el estado de WebGL cuesta). */
const LIFE = 1.2;
/** El original junta luz 13 cuadros antes de estallar: acá el golpe ya pegó, arranca en el estallido. */
const SKIP = 13;

/**
 * EFFEKSEER: el estallido dibujado del golpe que vale (`ToonHit`, muestra oficial CC-0). Se dibuja adentro de la escena, al final de
 * todo lo transparente, así pasa por la profundidad, el foco y el color de la pelea. Si no baja, la pelea sigue sin él.
 */
export class Efk {
  private left = 0;
  private hook: THREE.Mesh;
  private constructor(private ctx: EfkContext, private hit: object, private camera: THREE.Camera) {
    this.hook = new THREE.Mesh(new THREE.PlaneGeometry(1e-6, 1e-6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    this.hook.frustumCulled = false;
    this.hook.renderOrder = 1e6;
    this.hook.onAfterRender = (r, _s, cam) => {
      if (this.left <= 0 || cam !== this.camera) return;
      this.ctx.setProjectionMatrix(cam.projectionMatrix.elements);
      this.ctx.setCameraMatrix(cam.matrixWorldInverse.elements);
      this.ctx.draw();
      (r as THREE.WebGLRenderer).resetState(); // Effekseer deja la mezcla, el programa y la profundidad cambiados
    };
  }
  static async load(renderer: THREE.WebGLRenderer, camera: THREE.Camera): Promise<Efk> {
    await new Promise<void>((ok, bad) => {
      const s = document.createElement('script');
      s.src = `${DIR}effekseer.js`;
      s.onload = () => ok();
      s.onerror = () => bad(new Error('no bajó effekseer.js'));
      document.head.appendChild(s);
    });
    const e = window.effekseer!;
    await new Promise<void>((ok, bad) => e.initRuntime(`${DIR}effekseer.wasm`, ok, () => bad(new Error('no arrancó effekseer.wasm'))));
    const ctx = e.createContext();
    ctx.init(renderer.getContext(), { instanceMaxCount: 400, squareMaxCount: 1200 });
    let hit!: object;
    await new Promise<void>((ok, bad) => (hit = ctx.loadEffect(`${DIR}ToonHit.efkefc`, 1, ok, (why, path) => bad(new Error(`${path}: ${why}`)))));
    return new Efk(ctx, hit, camera);
  }
  /** Golpe en `at` (mundo), `size` en metros. */
  play(scene: THREE.Scene, at: THREE.Vector3, size: number): void {
    if (this.hook.parent !== scene) scene.add(this.hook);
    const h = this.ctx.play(this.hit, at.x, at.y, at.z);
    h?.setScale(size, size, size);
    h?.setFrame(SKIP);
    this.left = LIFE;
  }
  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    this.ctx.update(dt * 60);
  }
}
