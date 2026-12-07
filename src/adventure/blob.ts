import * as THREE from 'three';

/** Sombra suave (aviso) en el mantel: un disco con borde difuso. */
export function buildBlob(color = '#1b1030'): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color, alphaMap: tex, transparent: true, depthWrite: false, opacity: 0 }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}
