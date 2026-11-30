import * as THREE from 'three';

/**
 * Mano de nene (sólo brazo y mano, nunca la cara): regordeta, uñas rosadas, una curita en el índice y una pulserita de
 * cumpleaños. Hecha con primitivas (prototipo A1). Palma hacia abajo, dedos hacia +Z (hacia la cámara: el nene está del otro
 * lado de la mesa) y el brazo sube hacia −Z. Origen = centro de la palma, abajo. `setCurl(0..1)` abre o cierra el puño.
 */
export interface HandView {
  root: THREE.Group;
  setCurl(c: number): void;
  dispose(): void;
}

export function buildHand(): HandView {
  const root = new THREE.Group();
  root.name = 'mano-nene';
  const skin = new THREE.MeshPhysicalMaterial({ color: '#f1b995', roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#ffd8c6') });
  const nail = new THREE.MeshPhysicalMaterial({ color: '#ff8fb1', roughness: 0.25, clearcoat: 0.8 });
  const band = new THREE.MeshStandardMaterial({ color: '#e9c08c', roughness: 0.8 });
  const beads = ['#ff4d6d', '#ffd23f', '#3ec1f3', '#7ae582', '#b388ff'].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.2, clearcoat: 1 }));
  const geos: THREE.BufferGeometry[] = [];
  const g = <T extends THREE.BufferGeometry>(x: T): T => (geos.push(x), x);

  // Palma regordeta.
  const palm = new THREE.Mesh(g(new THREE.SphereGeometry(1, 28, 18)), skin);
  palm.scale.set(0.036, 0.014, 0.04);
  palm.position.y = 0.014;
  root.add(palm);
  // Brazo: sube hacia el fondo y hacia arriba, fuera de cuadro.
  const armDir = new THREE.Vector3(0, 0.62, -1).normalize();
  const arm = new THREE.Mesh(g(new THREE.CylinderGeometry(0.027, 0.032, 0.9, 24, 1, true)), skin);
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), armDir);
  arm.position.set(0, 0.018, -0.032).addScaledVector(armDir, 0.45);
  root.add(arm);
  const wrist = new THREE.Mesh(g(new THREE.SphereGeometry(0.029, 20, 14)), skin);
  wrist.position.set(0, 0.02, -0.03);
  root.add(wrist);
  // Pulserita de cumpleaños: cuentas de colores alrededor de la muñeca.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const b = new THREE.Mesh(g(new THREE.SphereGeometry(0.0055, 10, 8)), beads[i % beads.length]);
    const local = new THREE.Vector3(Math.cos(a) * 0.031, 0, Math.sin(a) * 0.031);
    b.position.copy(local.applyQuaternion(arm.quaternion)).add(new THREE.Vector3(0, 0.02, -0.03).addScaledVector(armDir, 0.035));
    root.add(b);
  }

  // Dedos: tres falanges por dedo, cada una con su articulación (grupo) para cerrar el puño.
  const joints: { g: THREE.Group; k: number }[] = [];
  const seg = (len: number, r: number): THREE.Mesh => {
    const geo = g(new THREE.CapsuleGeometry(r, len, 6, 14));
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0, len / 2);
    return new THREE.Mesh(geo, skin);
  };
  const finger = (base: THREE.Vector3, yaw: number, lens: number[], r: number, tag?: 'curita', thumb = false): void => {
    let parent: THREE.Object3D = root;
    let at = base;
    lens.forEach((len, i) => {
      const jg = new THREE.Group();
      jg.position.copy(at);
      if (i === 0) jg.rotation.y = yaw;
      if (thumb && i === 0) jg.rotation.z = 0.5;
      parent.add(jg);
      const m = seg(len, r * (1 - i * 0.06));
      jg.add(m);
      joints.push({ g: jg, k: thumb ? 0.9 : 1.25 + i * 0.15 });
      if (i === lens.length - 1) {
        const n = new THREE.Mesh(g(new THREE.SphereGeometry(1, 12, 8)), nail);
        n.scale.set(r * 0.75, r * 0.3, r * 0.85);
        n.position.set(0, r * 0.78, len * 0.75);
        jg.add(n);
      }
      if (tag === 'curita' && i === 1) {
        const c = new THREE.Mesh(g(new THREE.CylinderGeometry(r * 1.12, r * 1.12, len * 0.7, 16, 1, true)), band);
        c.rotation.x = Math.PI / 2;
        c.position.z = len * 0.5;
        jg.add(c);
      }
      parent = jg;
      at = new THREE.Vector3(0, 0, len);
    });
  };
  const fy = 0.013;
  finger(new THREE.Vector3(-0.024, fy, 0.03), -0.12, [0.017, 0.012, 0.01], 0.0072);
  finger(new THREE.Vector3(-0.008, fy, 0.036), -0.04, [0.02, 0.014, 0.011], 0.0078);
  finger(new THREE.Vector3(0.009, fy, 0.036), 0.03, [0.019, 0.014, 0.011], 0.0078, 'curita');
  finger(new THREE.Vector3(0.026, fy, 0.022), 0.85, [0.014, 0.012], 0.0088, undefined, true);
  // Meñique va primero en la lista (izquierda), el pulgar a la derecha: mano DERECHA del nene que está del otro lado.

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = false;
  });
  return {
    root,
    setCurl(c) {
      // Abierta: los dedos apenas levantados y abiertos; cerrada: puño.
      for (const j of joints) j.g.rotation.x = -0.18 + c * j.k;
    },
    dispose() {
      geos.forEach((x) => x.dispose());
      [skin, nail, band, ...beads].forEach((m) => m.dispose());
      root.removeFromParent();
    },
  };
}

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

/** Sombra con FORMA DE MANO (palma, cuatro dedos y el pulgar), difusa. Dedos hacia +Z y el pulgar hacia +X, como `buildHand`. */
export function buildHandShadow(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.filter = 'blur(7px)';
  x.fillStyle = '#fff';
  x.beginPath();
  x.ellipse(128, 96, 50, 56, 0, 0, Math.PI * 2);
  x.fill();
  x.lineCap = 'round';
  // Dedos (hacia abajo del lienzo = hacia la cámara en la mesa) y el pulgar a la derecha.
  const fingers: [number, number, number, number, number][] = [
    [84, 130, 78, 196, 22],
    [110, 140, 108, 222, 24],
    [140, 140, 144, 220, 24],
    [168, 128, 176, 192, 21],
    [168, 92, 226, 126, 24],
  ];
  x.strokeStyle = '#fff';
  for (const [a, b, cc, d, w] of fingers) {
    x.lineWidth = w;
    x.beginPath();
    x.moveTo(a, b);
    x.lineTo(cc, d);
    x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#1b1030', alphaMap: tex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}
