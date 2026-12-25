import * as THREE from 'three';
import { tableclothMaterial } from '../assets/procedural/surfaces';
import { mulberry32 } from '../util/noise';

/**
 * Habitación simple y lógica para la fiesta: una mesa de cumpleaños con patas y el mantel cayendo por los
 * costados, piso de madera, cuatro paredes LISAS (cerrada: ningún fondo pintado se ve desde ningún lado) con zócalo blanco y techo. Las
 * guirnaldas se clavan en la pared del fondo (ver `Party`). Medidas reales (1 u = 1 m); la mesa está en y = 0.
 *
 *   x: −3,8 ……… pared izq.            mesa GIGANTE 6 × 4,7 m (x ±3, z −4,4 … +0,3), con el borde de atrás contra la pared           pared der. ……… +3,8
 *   y: −0,75 piso · 0 mesa · 2,3 techo                 z: −4,43 pared del fondo, pegada a la mesa
 *   (2026-11-30, pedido de Franco: mesa gigante para el trayecto de la AVENTURA. 2026-12-25: el armado quedó en la ESQUINA de adelante a
 *   la izquierda, opuesta a la torta: la habitación entera está corrida `cx` a la derecha y el constructor sigue en el origen.)
 */
export const ROOM = {
  /** Centro de la mesa y de la habitación en x (el armado y la pelea están siempre en x = 0). */
  cx: 2.25,
  table: { halfW: 3, zBack: -4.4, zFront: 0.3, legInset: 0.08 },
  floorY: -0.75,
  ceilingY: 2.3, // con la torta de 1,5 m, a 1,6 el techo partía el globo de la cima al medio
  backZ: -4.43, // la pared del fondo está pegada a la mesa (queda 3 cm: el mantel apenas la toca)
  sideX: 3.8,
  frontZ: 1.6,
  clothDrop: 0.3,
};

export interface Room {
  /** Tapa de la mesa con su mantel (sigue visible con una foto de fondo). */
  table: THREE.Group;
  /** Lo demás: patas, faldones, piso, paredes, zócalo y techo (se oculta con una foto de fondo). */
  shell: THREE.Group;
  /** Superficies de la mesa (tapa y mantel): se funden con la foto de fondo si existe. */
  tableSurfaces: THREE.Mesh[];
}

export function buildRoom(): Room {
  const g = new THREE.Group();
  g.name = 'habitacion';
  const tableGroup = new THREE.Group();
  tableGroup.name = 'mesa';
  const { table: t, floorY, ceilingY, backZ, sideX, frontZ } = ROOM;
  const tw = t.halfW * 2;
  const td = t.zFront - t.zBack;
  const tcz = (t.zFront + t.zBack) / 2;

  // Mesa: tapa de madera y cuatro patas.
  // La tapa queda tapada por el mantel y las patas se ven de lejos: color liso (la veta procedural costaba ~370 ms al abrir).
  const wood = new THREE.MeshStandardMaterial({ name: 'madera', color: '#d9b98f', roughness: 0.55 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.03, td), wood);
  top.position.set(0, -0.015, tcz);
  top.receiveShadow = true;
  tableGroup.add(top);
  const legGeo = new THREE.BoxGeometry(0.05, -floorY - 0.03, 0.05);
  for (const sx of [-1, 1]) {
    for (const z of [t.zBack + t.legInset, t.zFront - t.legInset]) {
      const leg = new THREE.Mesh(legGeo, wood);
      leg.position.set(sx * (t.halfW - t.legInset), (floorY - 0.03) / 2, z);
      leg.castShadow = true;
      leg.receiveShadow = true;
      g.add(leg);
    }
  }

  // Mantel: la tapa y los cuatro faldones que caen con pliegues suaves (UV en metros: 25 cm por tile).
  const cloth = tableclothMaterial();
  const m = 0.012; // sobra del mantel más allá del borde
  const clothTop = new THREE.Mesh(planeXZ(tw + 2 * m, td + 2 * m, 0.25), cloth);
  clothTop.position.set(0, 0.0006, tcz);
  clothTop.receiveShadow = true;
  tableGroup.add(clothTop);
  const skirts: [number, number, number, number][] = [
    // ancho, x, z, giro (alrededor de Y)
    [tw + 2 * m, 0, t.zFront + m, 0],
    [tw + 2 * m, 0, t.zBack - m, Math.PI],
    [td + 2 * m, t.halfW + m, tcz, Math.PI / 2],
    [td + 2 * m, -t.halfW - m, tcz, -Math.PI / 2],
  ];
  for (const [w, x, z, ry] of skirts) {
    const skirt = new THREE.Mesh(skirtGeometry(w, ROOM.clothDrop, 0.25), cloth);
    skirt.position.set(x, 0.0016, z); // apenas por encima de la tapa: no asoma la madera en el borde
    skirt.rotation.y = ry;
    skirt.receiveShadow = true;
    skirt.castShadow = true;
    g.add(skirt);
  }

  // Piso de tablas de madera clara: da la escala y, en la caída de la aventura, se lo ve acercarse.
  const planks = floorTexture();
  planks.repeat.set((sideX * 2) / 0.48, (frontZ - backZ) / 0.96);
  const floorMat = new THREE.MeshStandardMaterial({ name: 'piso', map: planks, roughness: 0.62 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(sideX * 2, frontZ - backZ), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, floorY, (frontZ + backZ) / 2);
  floor.receiveShadow = true;
  g.add(floor);

  // Paredes lisas (color cálido claro, para que el mantel celeste y el chizito amarillo resalten) y techo.
  const wallMat = new THREE.MeshStandardMaterial({ name: 'pared', color: '#f7dcd2', roughness: 0.92 });
  const h = ceilingY - floorY;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(sideX * 2, h), wallMat);
  back.position.set(0, floorY + h / 2, backZ);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(frontZ - backZ, h), wallMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(-sideX, floorY + h / 2, (frontZ + backZ) / 2);
  const right = left.clone();
  right.rotation.y = -Math.PI / 2;
  right.position.x = sideX;
  // Pared de ADELANTE (detrás de la cámara del constructor): la habitación queda cerrada. Sin ella, al mirar hacia atrás en la
  // aventura se veía el fondo (un living pintado "al infinito") deslizarse con la cámara.
  const front = back.clone();
  front.rotation.y = Math.PI;
  front.position.z = frontZ;
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(sideX * 2, frontZ - backZ), new THREE.MeshStandardMaterial({ color: '#fbf1ea', roughness: 0.95 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ceilingY, (frontZ + backZ) / 2);
  for (const w of [back, front, left, right, ceiling]) {
    w.receiveShadow = true;
    g.add(w);
  }
  // Zócalo blanco: marca dónde termina el piso y da la profundidad de la habitación.
  const trim = new THREE.MeshStandardMaterial({ name: 'zocalo', color: '#fdfaf6', roughness: 0.5 });
  const zb = 0.09;
  const bBack = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2, zb, 0.015), trim);
  bBack.position.set(0, floorY + zb / 2, backZ + 0.0075);
  const bLeft = new THREE.Mesh(new THREE.BoxGeometry(0.015, zb, frontZ - backZ), trim);
  bLeft.position.set(-sideX + 0.0075, floorY + zb / 2, (frontZ + backZ) / 2);
  const bRight = bLeft.clone();
  bRight.position.x = sideX - 0.0075;
  for (const b of [bBack, bLeft, bRight]) {
    b.receiveShadow = true;
    g.add(b);
  }

  for (const grp of [g, tableGroup]) {
    grp.position.x = ROOM.cx;
    grp.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.noPick = true;
    });
  }
  return { table: tableGroup, shell: g, tableSurfaces: [top, clothTop] };
}

/** Plano horizontal con UV en metros / `tile`. */
/** Cuatro tablas de 12 cm × 96 cm (canvas, barato), con la junta corrida y vetas finas. */
function floorTexture(): THREE.CanvasTexture {
  const W = 512, H = 1024, N = 4, pw = W / N;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const x = cv.getContext('2d')!;
  const rnd = mulberry32(11);
  for (let i = 0; i < N; i++) {
    const x0 = i * pw;
    const j = H * (0.15 + 0.7 * rnd());
    for (const [y0, y1] of [[0, j], [j, H]]) {
      x.fillStyle = `hsl(${30 + rnd() * 6}, ${38 + rnd() * 10}%, ${70 + rnd() * 8}%)`;
      x.fillRect(x0, y0, pw, y1 - y0);
      for (let k = 0; k < 16; k++) {
        const gx = x0 + 4 + rnd() * (pw - 8);
        x.strokeStyle = `rgba(120, 72, 30, ${0.06 + rnd() * 0.1})`;
        x.lineWidth = 0.6 + rnd() * 1.4;
        x.beginPath();
        for (let y = y0; y <= y1; y += 16) x.lineTo(gx + Math.sin(y * 0.01 + k) * 3, y);
        x.stroke();
      }
      x.fillStyle = 'rgba(90, 52, 20, 0.55)';
      x.fillRect(x0, y0, pw, 2); // junta entre tablas a lo largo
    }
    x.fillRect(x0, 0, 2, H); // ranura entre columnas
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function planeXZ(w: number, d: number, tile: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, d, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  return geo;
}

/** Faldón del mantel: cuelga desde el borde (y = 0) hacia abajo, con pliegues que se abren hacia el ruedo. */
function skirtGeometry(w: number, drop: number, tile: number): THREE.BufferGeometry {
  const sx = Math.max(8, Math.round(w / 0.03));
  const geo = new THREE.PlaneGeometry(w, drop, sx, 6);
  geo.translate(0, -drop / 2, 0);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const k = -y / drop; // 0 arriba → 1 en el ruedo
    pos.setZ(i, 0.0005 + k * 0.004 + k * k * 0.012 * (0.6 + 0.4 * Math.sin(x * 23)) * Math.sin(x * 41 + 0.7));
    uv.setXY(i, (x + w / 2) / tile, y / tile);
  }
  geo.computeVertexNormals();
  return geo;
}
