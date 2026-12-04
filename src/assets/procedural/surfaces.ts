import * as THREE from 'three';
import { mulberry32 } from '../../util/noise';
import { HeightField, Profiles } from './HeightField';

/** Texturas de superficies del set: mantel de cumpleaños, cartón/papel. */

/**
 * Mantel de cumpleaños de plástico CELESTE con confeti impreso y arrugas suaves (el celeste hace resaltar
 * el amarillo del chizito; antes el rosado pastel lo empastaba). El tile cubre 25 cm × 25 cm.
 */
export function tableclothMaterial(): THREE.MeshPhysicalMaterial {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2f9fd4'; // azul piscina intenso (el chizito amarillo resalta)
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(2024);
  const colors = ['#ffffff', '#ffffff', '#ff5d8f', '#ffe14d', '#7bf1a8', '#b18cff', '#ff9f1c'];
  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) fn(ox, oy);
  };
  // Confeti más chico y espaciado: con la cámara alta se ve mucho mantel y el confeti grande competía con los recipientes.
  for (let i = 0; i < 42; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const color = colors[Math.floor(rnd() * colors.length)];
    const kind = rnd();
    const r = 5 + rnd() * 6;
    const rot = rnd() * Math.PI;
    drawWrapped((ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.8;
      if (kind < 0.45) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind < 0.75) {
        ctx.fillRect(-r * 1.4, -r * 0.35, r * 2.8, r * 0.7);
      } else {
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const rr = k % 2 ? r * 0.5 : r * 1.3;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    });
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const hf = new HeightField(512);
  hf.addPeriodicNoise(3, 1, 77, 3);
  const rnd2 = mulberry32(5);
  // Pliegues largos de mantel recién desplegado.
  for (let i = 0; i < 14; i++) hf.stamp(rnd2() * 512, rnd2() * 512, 30 + rnd2() * 40, 0.4, Profiles.blister, 6 + rnd2() * 6);
  hf.normalize();
  const normalMap = hf.toNormalMap(2.2);
  const roughnessMap = hf.toGrayTexture((h) => 0.42 + h * 0.12);

  const mat = new THREE.MeshPhysicalMaterial({
    name: 'tablecloth',
    map,
    normalMap,
    roughnessMap,
    roughness: 1,
    sheen: 0.2,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#ffffff'),
  });
  return mat;
}

/** Tile de papel liso con fibras finas (servilletas, gorrito). */
export function paperNormal(): THREE.Texture {
  const hf = new HeightField(256);
  hf.addPeriodicNoise(16, 1, 9, 3);
  return hf.normalize().toNormalMap(1.2);
}

/** Textura de rayas para el gorrito de cumpleaños. */
export function stripesTexture(a: string, b: string, n = 8): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < n * 2; i++) {
    ctx.fillStyle = i % 2 ? a : b;
    ctx.fillRect((i * 256) / (n * 2), 0, 256 / (n * 2) + 1, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
