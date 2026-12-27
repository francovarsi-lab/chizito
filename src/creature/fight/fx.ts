/**
 * Efectos de golpe en 3D (G3): partículas blandas con textura de humo procedural (4 variantes), chispas y destello en estrella
 * aditivos, y onda sobre la tabla. Todo en dos `Points` con su shader (una sola llamada de dibujo por tipo), con un tope de
 * partículas vivas: si se llena, las nuevas reemplazan a las más viejas.
 */
import * as THREE from 'three';

const MAX = 300;

/** Atlas 2×2 de 256 px: 4 manchas de humo con ruido (para que ninguna bocanada sea igual). `body`: bultos con borde marcado y sombra propia (fuego). */
export function smokeAtlas(body = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const img = g.createImageData(256, 256);
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Ruido de valor en una grilla chica, suavizado (alcanza para el borde irregular del humo).
  const grid = Array.from({ length: 4 }, () => Array.from({ length: 17 * 17 }, rnd));
  const vn = (v: number, x: number, y: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (i: number, j: number): number => grid[v][((j % 16) * 17 + (i % 16))];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy;
  };
  for (let v = 0; v < 4; v++) {
    const ox = (v % 2) * 128, oy = Math.floor(v / 2) * 128;
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const dx = x / 64 - 1, dy = y / 64 - 1;
      const r = Math.hypot(dx, dy);
      const n = 0.55 * vn(v, x / 16, y / 16) + 0.3 * vn(v, x / 8 + 3, y / 8) + 0.15 * vn(v, x / 4, y / 4 + 5);
      const a = Math.max(0, 1 - r / (0.55 + 0.45 * n)) ** 1.6;
      const i = ((oy + y) * 256 + ox + x) * 4;
      // Fuego: lo hundido se pone más rojo, no más negro (amarillo oscuro se lee verde).
      const lit = body ? Math.min(1, Math.max(0, (n - 0.32) * 2.4)) * Math.min(1, 0.3 + a * 2) : 1;
      img.data[i] = 235 + 20 * lit;
      img.data[i + 1] = 135 + 120 * lit;
      img.data[i + 2] = 60 + 195 * lit;
      img.data[i + 3] = Math.round(255 * (body ? Math.min(1, a * 5) : a * (0.6 + 0.4 * n)));
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Atlas 2×2: estrella irregular de impacto, chispa (raya), anillo (onda) y punto blando. */
function glowAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const cell = (i: number, draw: (cx: number, cy: number) => void): void => draw((i % 2) * 128 + 64, Math.floor(i / 2) * 128 + 64);
  cell(0, (cx, cy) => {
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 60);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,240,200,0.8)');
    grad.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = grad;
    g.beginPath();
    const spikes = 9;
    for (let k = 0; k <= spikes * 2; k++) {
      const a = (k / (spikes * 2)) * Math.PI * 2;
      const r = k % 2 ? 10 + 6 * Math.sin(k * 3.1) : 44 + 16 * Math.sin(k * 1.7);
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.fill();
  });
  cell(1, (cx, cy) => {
    // Raya: cabeza gruesa a la derecha y cola fina (se orienta con la velocidad).
    g.save();
    g.translate(cx + 40, cy);
    for (const [len, w, a] of [[100, 9, 0.35], [84, 5, 0.6], [56, 2.6, 1]] as const) {
      const grad = g.createLinearGradient(-len, 0, w, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `rgba(255,255,255,${a})`);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(-len, 0);
      g.quadraticCurveTo(-len * 0.3, -w, 0, -w);
      g.arc(0, 0, w, -Math.PI / 2, Math.PI / 2);
      g.quadraticCurveTo(-len * 0.3, w, -len, 0);
      g.fill();
    }
    g.restore();
  });
  cell(2, (cx, cy) => {
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 7;
    g.shadowColor = 'white';
    g.shadowBlur = 10;
    g.beginPath();
    g.arc(cx, cy, 50, 0, Math.PI * 2);
    g.stroke();
    g.shadowBlur = 0;
  });
  cell(3, (cx, cy) => {
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 60);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(cx - 64, cy - 64, 128, 128);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface P {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  grow: number;
  alpha: number;
  color: THREE.Color;
  cell: number;
  rot: number;
  spin: number;
  drag: number;
  gravity: number;
  /** Color al que llega (se enfría); sin esto, no cambia. */
  end?: THREE.Color;
}

const VERT = /* glsl */ `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor; attribute float aCell; attribute float aRot;
uniform float uScale; uniform float uGround;
varying float vAlpha; varying vec3 vColor; varying float vCell; varying float vRot; varying float vH; varying float vS;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vH = (modelMatrix * vec4(position, 1.0)).y - uGround;
  vS = aSize;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(0.001, -mv.z);
  vAlpha = aAlpha; vColor = aColor; vCell = aCell; vRot = aRot;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uUpY;
varying float vAlpha; varying vec3 vColor; varying float vCell; varying float vRot; varying float vH; varying float vS;
void main() {
  // Se funde con la tabla: altura de este punto del cuadradito (mira a la cámara) sobre la tabla; antes la tabla lo cortaba en seco.
  float h = vH + (0.5 - gl_PointCoord.y) * vS * uUpY;
  float soft = smoothstep(0.0, 0.3 * vS + 0.0005, h);
  vec2 uv = gl_PointCoord - 0.5;
  float c = cos(vRot), s = sin(vRot);
  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  vec2 cell = vec2(mod(vCell, 2.0), 1.0 - floor(vCell / 2.0)); // la textura se sube dada vuelta: la fila 0 queda arriba
  vec4 t = texture2D(uMap, (cell + vec2(uv.x, 1.0 - uv.y)) * 0.5);
  gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha * soft);
  if (gl_FragColor.a < 0.004) discard;
}`;

class Pool {
  readonly points: THREE.Points;
  private list: P[] = [];
  private geo = new THREE.BufferGeometry();
  private a = {
    pos: new Float32Array(MAX * 3),
    size: new Float32Array(MAX),
    alpha: new Float32Array(MAX),
    color: new Float32Array(MAX * 3),
    cell: new Float32Array(MAX),
    rot: new Float32Array(MAX),
  };
  readonly mat: THREE.ShaderMaterial;
  private streaks: boolean;
  private tint = new THREE.Color();
  constructor(map: THREE.Texture, additive: boolean) {
    this.streaks = additive;
    const A = this.a;
    this.geo.setAttribute('position', new THREE.BufferAttribute(A.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(A.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(A.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(A.color, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aCell', new THREE.BufferAttribute(A.cell, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aRot', new THREE.BufferAttribute(A.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uScale: { value: 400 }, uGround: { value: 0 }, uUpY: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: !additive,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 11;
  }
  add(p: P): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push(p);
  }
  /** `right` / `up`: los ejes de la pantalla (las chispas son rayas y apuntan hacia donde van). */
  update(dt: number, ground: number, right: THREE.Vector3, up: THREE.Vector3): void {
    const A = this.a;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const q = this.list[i];
      q.life -= dt;
      if (q.life <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      q.v.y -= q.gravity * dt;
      q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
      q.p.addScaledVector(q.v, dt);
      // Lo que cae queda APOYADO (el borde de abajo se funde con la tabla en el shader).
      const rest = ground + q.size * 0.22;
      if (q.gravity > 0 && q.p.y < rest) {
        q.p.y = rest;
        q.v.set(q.v.x * 0.4, Math.abs(q.v.y) * 0.25, q.v.z * 0.4);
      }
      if (this.streaks && q.cell === 1) q.rot = Math.atan2(q.v.dot(up), q.v.dot(right));
      else q.rot += q.spin * dt;
    }
    for (const q of this.list) {
      const t = 1 - q.life / q.max;
      A.pos.set([q.p.x, q.p.y, q.p.z], n * 3);
      A.size[n] = q.size * (1 + q.grow * t);
      // Entra rápido y se apaga suave.
      A.alpha[n] = q.alpha * Math.min(1, t * 8) * (1 - t) ** 1.3;
      const c = q.end ? this.tint.copy(q.color).lerp(q.end, Math.min(1, t * 1.4)) : q.color;
      A.color.set([c.r, c.g, c.b], n * 3);
      A.cell[n] = q.cell;
      A.rot[n] = q.rot;
      n++;
    }
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'aSize', 'aAlpha', 'aColor', 'aCell', 'aRot']) (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
  }
  clear(): void {
    this.list.length = 0;
    this.geo.setDrawRange(0, 0);
  }
}

export class FightFx {
  private smoke: Pool;
  private glow: Pool;
  private rnd = Math.random;
  constructor(scene: THREE.Scene, private ground: number) {
    this.smoke = new Pool(smokeAtlas(), false);
    this.glow = new Pool(glowAtlas(), true);
    scene.add(this.smoke.points, this.glow.points);
  }
  /** Humo / polvo / vapor: bocanadas blandas que se inflan, suben y se desvanecen. `dir` empuja hacia un lado. */
  puff(at: THREE.Vector3, n: number, color: number, size: number, spread: number, rise: number, dir = 0): void {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const r = this.rnd;
      const max = 0.7 + r() * 0.7;
      this.smoke.add({
        p: at.clone().add(new THREE.Vector3((r() - 0.5) * spread, (r() - 0.3) * spread * 0.6, (r() - 0.5) * spread * 0.6)),
        v: new THREE.Vector3((r() - 0.5) * 0.06 + dir * (0.05 + r() * 0.08), rise * (0.5 + r()), (r() - 0.5) * 0.03),
        life: max, max, size: size * 2.6 * (0.6 + r() * 0.8), grow: 1.4, alpha: 0.5 + r() * 0.3, color: c, cell: Math.floor(r() * 4), rot: r() * 6.3, spin: (r() - 0.5) * 1.2, drag: 1.5, gravity: 0,
      });
    }
  }
  /**
   * Impacto, en capas y en orden: mancha OSCURA + corazón blanco en el mismo cuadro (el contraste es el golpe), un estallido de color
   * que dura un poco más, chispas en rayas que salen disparadas HACIA DONDE VA EL GOLPE (`dir` ±1; 0 = para todos lados) y frenan,
   * enfriándose, y polvo que queda. Bloqueado: frío, y las chispas REBOTAN contra el que pegó.
   */
  impact(at: THREE.Vector3, power: number, blocked: boolean, dir = 0): void {
    const r = this.rnd;
    const still = { v: new THREE.Vector3(), spin: 0, drag: 0, gravity: 0 };
    this.smoke.add({ ...still, p: at.clone().add(new THREE.Vector3(0, 0, -0.004)), life: 0.09, max: 0.09, size: 0.06 * (0.6 + power * 0.5), grow: 0.5, alpha: 0.9, color: new THREE.Color(blocked ? 0x06121f : 0x140603), cell: Math.floor(r() * 4), rot: r() * 6.3 });
    this.glow.add({ ...still, p: at.clone(), life: 0.11, max: 0.11, size: 0.036 * (0.6 + power * 0.6), grow: 0.9, alpha: 0.9, color: new THREE.Color(blocked ? 0x2f8fff : 0xff8a1e), end: new THREE.Color(blocked ? 0x08306a : 0x8a1c04), cell: 0, rot: r() * 6.3 });
    this.glow.add({ p: at.clone(), v: new THREE.Vector3(), life: 0.05, max: 0.05, size: 0.019 * (0.6 + power * 0.6), grow: 0.6, alpha: 1, color: new THREE.Color(blocked ? 0xe6f6ff : 0xfff6dc), cell: 0, rot: r() * 6.3, spin: 0, drag: 0, gravity: 0 });
    const n = Math.round((blocked ? 8 : 16) * Math.min(2, power));
    const go = blocked ? -dir : dir;
    const [hot, cold] = blocked ? [0xd8f0ff, 0x1a5fc0] : [0xfff2c0, 0xc23a06];
    for (let i = 0; i < n; i++) {
      // Cinco de cada seis van en abanico con el golpe; el resto se escapa para cualquier lado.
      const loose = !go || i % 6 === 5;
      const a = loose ? r() * Math.PI * 2 : (go > 0 ? 0 : Math.PI) + go * 0.18 + (r() - 0.5) * 1.3;
      const sp = (0.45 + r() * 0.75) * (loose ? 0.55 : 1) * Math.min(1.7, power);
      const max = 0.18 + r() * 0.3;
      this.glow.add({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * sp, Math.sin(a) * sp + 0.05, (r() - 0.5) * 0.25), life: max, max, size: 0.012 + r() * 0.012, grow: -0.65, alpha: 1, color: new THREE.Color(hot), end: new THREE.Color(cold), cell: 1, rot: 0, spin: 0, drag: 6.5, gravity: 0.7 });
    }
    if (!blocked) this.puff(at, 4, 0xb9a27e, 0.007, 0.012, 0.014, go * 1.3);
  }
  /** Cañón de confeti (el que gana): papelitos de colores que saltan y caen. */
  confetti(at: THREE.Vector3, n = 70): void {
    const r = this.rnd;
    const cols = [0xff4d6d, 0xffd23f, 0x3ec1ff, 0x7cff6b, 0xb36bff, 0xffffff];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 1.4;
      const sp = 0.4 + r() * 0.5;
      const max = 1.4 + r();
      this.glow.add({ p: at.clone(), v: new THREE.Vector3(Math.sin(a) * sp * 0.6, -Math.cos(a) * sp, (r() - 0.5) * 0.25), life: max, max, size: 0.004 + r() * 0.003, grow: 0, alpha: 0.9, color: new THREE.Color(cols[i % cols.length]).multiplyScalar(0.7), cell: 3, rot: r() * 6, spin: (r() - 0.5) * 12, drag: 1.2, gravity: 0.35 });
    }
  }
  /** Chispas de luz de un color (poderes): salen de golpe en todas direcciones, con un empujón para arriba, y frenan. */
  sparks(at: THREE.Vector3, n: number, color: number, speed: number, up = 0.05, size = 0.004): void {
    const r = this.rnd;
    const c = new THREE.Color(color);
    const cold = c.clone().multiplyScalar(0.3);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const sp = speed * 2 * (0.4 + r() * 0.8);
      const max = 0.35 + r() * 0.45;
      this.glow.add({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * sp, Math.sin(a) * sp * 0.7 + up, (r() - 0.5) * sp * 0.6), life: max, max, size: size * 2.6 * (0.6 + r() * 0.8), grow: -0.6, alpha: 1, color: i % 4 ? c : new THREE.Color(0xffffff), end: cold, cell: 1, rot: 0, spin: 0, drag: 5, gravity: 0.25 });
    }
  }
  /** Onda: aro que crece (de frente a la cámara) — para bloqueos y poderes. */
  ring(at: THREE.Vector3, size: number, color: number): void {
    this.glow.add({ p: at.clone(), v: new THREE.Vector3(), life: 0.22, max: 0.22, size: size * 2.2, grow: 1.6, alpha: 0.8, color: new THREE.Color(color), cell: 2, rot: 0, spin: 0, drag: 0, gravity: 0 });
  }
  update(dt: number, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer): void {
    // Tamaño en píxeles: alto del buffer / 2 / tan(fov/2).
    const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    const k = h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    // "Arriba" de la pantalla en el mundo (cuánto sube un punto del cuadradito al subir en la imagen).
    const upY = camera.matrixWorld.elements[5];
    for (const pool of [this.smoke, this.glow]) {
      const u = pool.mat.uniforms;
      u.uScale.value = k;
      u.uGround.value = this.ground;
      u.uUpY.value = upY;
    }
    const [right, up] = [0, 1].map((k) => new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, k));
    this.smoke.update(dt, this.ground, right, up);
    this.glow.update(dt, this.ground, right, up);
  }
  clear(): void {
    this.smoke.clear();
    this.glow.clear();
  }
  dispose(): void {
    this.smoke.points.removeFromParent();
    this.glow.points.removeFromParent();
  }
}
