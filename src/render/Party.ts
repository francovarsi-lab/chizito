import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../util/noise';
import { ROOM } from './Room';

/**
 * Decoración de cumpleaños para el plano general de la intro (y que se intuya de fondo): guirnaldas de
 * banderines, globos de helio sueltos contra el techo, una torta con velitas y serpentinas sobre el mantel. Todo
 * pastel, con movimiento suave (los banderines se mecen, los globos flotan, las llamitas titilan).
 */
export interface Party {
  group: THREE.Group;
  update(dt: number): void;
}

/** La torta: dónde está y el radio del piso de abajo (la aventura la usa de meta). */
export const CAKE = { x: 2.1, z: -3.7, r: 0.24 };

const PASTEL = ['#ffb3c7', '#9fe0c9', '#c9b6f2', '#ffe08f', '#9fd0f5', '#ffc9a3'];

export function buildParty(): Party {
  const group = new THREE.Group();
  group.name = 'fiesta';
  const animated: ((t: number) => void)[] = [];
  const rnd = mulberry32(2024);

  // ── Guirnaldas de banderines: clavadas con chinches en la pared del fondo, cuelgan en catenaria
  //    pegadas a la pared (unos centímetros delante). ──
  const wz = ROOM.backZ + 0.02;
  const garlands: [THREE.Vector3, THREE.Vector3, number][] = [
    [new THREE.Vector3(-2.9, 0.98, wz), new THREE.Vector3(-0.1, 0.94, wz), 0.32],
    [new THREE.Vector3(0.1, 0.96, wz), new THREE.Vector3(2.9, 0.98, wz), 0.32],
    [new THREE.Vector3(-2.2, 0.72, wz + 0.01), new THREE.Vector3(2.3, 0.76, wz + 0.01), 0.3],
  ];
  const pinMat = new THREE.MeshPhysicalMaterial({ color: '#e8476a', roughness: 0.3, clearcoat: 0.8 });
  const pinGeo = new THREE.SphereGeometry(0.009, 16, 12);
  const stringMat = new THREE.MeshStandardMaterial({ color: '#f4ede4', roughness: 0.8 });
  const flagMats = PASTEL.map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.6, sheen: 0.4, side: THREE.DoubleSide }));
  const flagGeo = new THREE.BufferGeometry();
  // Banderín triangular (cuelga desde el hilo, punta abajo), con un leve pliegue al medio.
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.024, 0, 0, 0, 0, 0.004, 0, -0.058, 0, 0, 0, 0.004, 0.024, 0, 0, 0, -0.058, 0], 3));
  flagGeo.computeVertexNormals();
  garlands.forEach(([a, b, sag], gi) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.0018, 6), stringMat));
    // Chinches en la pared, donde está atado el hilo.
    for (const end of [a, b]) {
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.scale.set(1, 1, 0.55);
      pin.position.set(end.x, end.y, ROOM.backZ + 0.005);
      group.add(pin);
    }
    const n = Math.round(curve.getLength() / 0.075);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const pivot = new THREE.Group();
      pivot.position.copy(p);
      pivot.rotation.y = Math.atan2(-tan.z, tan.x);
      pivot.rotation.z = Math.atan2(tan.y, Math.hypot(tan.x, tan.z));
      const flag = new THREE.Mesh(flagGeo, flagMats[(i + gi * 2) % flagMats.length]);
      pivot.add(flag);
      group.add(pivot);
      const ph = rnd() * 6;
      animated.push((time) => {
        // Se mece apenas y sólo hacia adelante (atrás está la pared).
        flag.rotation.x = -(0.5 + 0.5 * Math.sin(time * 1.4 + ph + i * 0.35)) * 0.1;
      });
    }
  });

  // ── Globos de helio SUELTOS: flotan contra el techo con el hilo colgando (antes estaban atados a la mesa, sin sentido). Dos ya
  //    medio desinflados flotan más abajo. Derivan despacio; el hilo cuelga recto con un leve vaivén. Uno anda cerca de la vela
  //    de la torta (la historia: el helio que se prende fuego). ──
  const knotGeo = new THREE.ConeGeometry(0.006, 0.01, 10);
  const stringGeo = new THREE.CylinderGeometry(0.0009, 0.0009, 1, 4);
  stringGeo.translate(0, -0.5, 0); // cuelga desde el nudo
  const balloonGeo = new THREE.SphereGeometry(1, 32, 24);
  balloonGeo.scale(1, 1.18, 1);
  const ceil = ROOM.ceilingY;
  // [x, z, alto del centro, largo del hilo, color]
  const loose: [number, number, number, number, string][] = [
    [-2.4, -3.6, ceil - 0.075, 0.95, PASTEL[2]],
    [-2.25, -3.75, ceil - 0.08, 0.9, PASTEL[1]],
    [-0.6, -2.4, ceil - 0.075, 1.0, PASTEL[4]],
    [0.9, -3.9, ceil - 0.078, 0.85, PASTEL[0]],
    [1.75, -3.35, ceil - 0.08, 0.8, PASTEL[3]],
    [2.6, -1.2, ceil - 0.076, 0.9, PASTEL[2]],
    [-1.8, -1.0, 1.05, 0.62, PASTEL[3]],
    [1.3, -1.9, 0.92, 0.55, PASTEL[1]],
  ];
  loose.forEach(([x, z, y, len, color]) => {
    const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.1, sheen: 0.3 });
    const r = 0.058 + rnd() * 0.006;
    const holder = new THREE.Group();
    const balloon = new THREE.Mesh(balloonGeo, mat);
    balloon.scale.setScalar(r);
    const knot = new THREE.Mesh(knotGeo, mat);
    knot.rotation.x = Math.PI;
    knot.position.y = -r * 1.18 - 0.004;
    const string = new THREE.Mesh(stringGeo, stringMat);
    string.position.y = -r * 1.18 - 0.008;
    string.scale.y = len;
    holder.add(balloon, knot, string);
    // El de al lado de la vela lo mueve la cima de la escalada (`climbMode.ts`: userData.at = posición fija, o null).
    if (x === 1.75) holder.name = 'globo-vela';
    group.add(holder);
    const ph = rnd() * 6;
    const top = Math.min(y, ceil - r * 1.18 - 0.004);
    animated.push((time) => {
      if (holder.userData.at) return void holder.position.copy(holder.userData.at);
      holder.position.set(x + Math.sin(time * 0.11 + ph) * 0.05, top - Math.abs(Math.sin(time * 0.7 + ph)) * 0.004, z + Math.sin(time * 0.08 + ph * 2) * 0.04);
      holder.rotation.z = Math.sin(time * 0.5 + ph) * 0.05;
      holder.rotation.x = Math.sin(time * 0.43 + ph) * 0.04;
      string.rotation.z = Math.sin(time * 0.9 + ph) * 0.06;
    });
  });

  // ── LA TORTA: la meta de la aventura. TORTA DE AVENA PROTEICA (cumpleañitos del hijo de unos padres jipis: sin azúcar):
  //    bizcochuelo de avena con copos y semillas, capas de yogur griego, frutillas, arándanos, rodajas de banana y menta; una sola
  //    vela de cera de abejas. EXAGERADAMENTE ALTA (≈ 1,5 m con la vela): quince pisos que se angostan y se tuercen apenas, como
  //    hecha en casa. Es la ESCALADA (misión 2). Cada piso choca entero (`cake.userData.tiers`). Las frutas y las gotas de yogur
  //    son mallas instanciadas (una llamada de dibujo por tipo). ──
  const cake = new THREE.Group();
  cake.name = 'torta';
  cake.position.set(CAKE.x, 0, CAKE.z);
  const crumbC = document.createElement('canvas');
  crumbC.width = 256;
  crumbC.height = 64;
  const cx2 = crumbC.getContext('2d')!;
  cx2.fillStyle = '#c69a5e';
  cx2.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 700; i++) {
    // Miga de avena: poros tostados, COPOS de avena claros (ovalados) y semillas de chía.
    const k = rnd();
    cx2.fillStyle = k < 0.4 ? '#8d6534' : k < 0.88 ? '#ecd6a4' : '#3a2c22';
    cx2.beginPath();
    const w = k < 0.4 ? 0.8 + rnd() * 1.6 : k < 0.88 ? 2 + rnd() * 2.5 : 0.7;
    cx2.ellipse(rnd() * 256, rnd() * 64, w, k < 0.4 || k >= 0.88 ? w : w * 0.55, rnd() * Math.PI, 0, Math.PI * 2);
    cx2.fill();
  }
  const crumbTex = new THREE.CanvasTexture(crumbC);
  crumbTex.colorSpace = THREE.SRGBColorSpace;
  crumbTex.wrapS = THREE.RepeatWrapping;
  crumbTex.repeat.set(3, 1);
  const sponge = new THREE.MeshStandardMaterial({ map: crumbTex, roughness: 0.85 });
  const yogurt = new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: 0.45, clearcoat: 0.25 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(CAKE.r + 0.05, CAKE.r + 0.045, 0.006, 64), new THREE.MeshPhysicalMaterial({ color: '#e9dcc6', roughness: 0.6 }));
  plate.position.y = 0.003;
  cake.add(plate);
  const TIERS = 15;
  const tierH = 0.084;
  const layerH = 0.012;
  const fruitAt: { p: THREE.Vector3; kind: number; yaw: number }[] = [];
  const drips: THREE.Matrix4[] = [];
  let y0 = 0.006;
  let ox = 0;
  let oz = 0;
  const bodyGeo = new THREE.CylinderGeometry(1, 1, 1, 48);
  const tiers: { x: number; z: number; r: number; y0: number; top: number }[] = [];
  // ESCALADA: gotas grandes (resbalan) y EL ALERO (piso 10, ~75 % del recorrido) con su grieta. Ángulo a: dirección (cos a, sin a).
  const EAVE = { tier: 10, crack: 2.4, gap: 0.22 };
  const climbDrips: { tier: number; a: number }[] = [];
  const bigDrips: THREE.Matrix4[] = [];
  for (let k = 0; k < TIERS; k++) {
    const r = CAKE.r - k * 0.0098;
    // Cada piso se corre un poquito (torcida, casera); el de abajo queda centrado: es el que choca en la aventura.
    if (k > 0) {
      ox += (rnd() - 0.5) * 0.008;
      oz += (rnd() - 0.5) * 0.008;
    }
    const body = new THREE.Mesh(bodyGeo, sponge);
    body.scale.set(r, tierH, r);
    body.position.set(ox, y0 + tierH / 2, oz);
    body.rotation.y = rnd() * Math.PI;
    // La aventura no lo mide de su caja (girada, la caja crece y el piso de abajo quedaba afuera: la torta se atravesaba).
    body.userData.adv = 'skip';
    const lid = new THREE.Mesh(bodyGeo, yogurt);
    lid.scale.set(r + 0.003, layerH, r + 0.003);
    lid.position.set(ox, y0 + tierH + layerH / 2 - 0.002, oz);
    lid.userData.adv = 'skip';
    cake.add(body, lid);
    const top = y0 + tierH + layerH - 0.002;
    // Gotas de yogur que chorrean por el costado.
    const n = Math.round(r * 120);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.2;
      const len = 0.008 + rnd() * 0.02;
      drips.push(new THREE.Matrix4().compose(new THREE.Vector3(ox + Math.cos(a) * (r + 0.002), top - layerH - len / 2 + 0.004, oz + Math.sin(a) * (r + 0.002)), new THREE.Quaternion(), new THREE.Vector3(1, len / 0.02, 1)));
    }
    // Frutas en el borde del piso (la ronda va alternando: frutillas, arándanos con menta, rodajas de banana).
    const m = Math.round(r * 60);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + k;
      const kind = k % 3 === 0 ? 0 : k % 3 === 1 ? (i % 3 === 2 ? 3 : 1) : 2;
      const rr = r - (kind === 2 ? 0.012 : 0.009);
      fruitAt.push({ p: new THREE.Vector3(ox + Math.cos(a) * rr, top, oz + Math.sin(a) * rr), kind, yaw: -a });
    }
    tiers.push({ x: CAKE.x + ox, z: CAKE.z + oz, r: r + 0.004, y0, top });
    // Dos chorreadas largas por piso (desde el 2): media pared de yogur que resbala.
    if (k >= 2)
      for (let j = 0; j < 2; j++) {
        const a = rnd() * Math.PI * 2;
        climbDrips.push({ tier: k, a });
        const len = tierH * 0.55;
        bigDrips.push(new THREE.Matrix4().compose(new THREE.Vector3(ox + Math.cos(a) * (r + 0.003), top - layerH - len / 2 + 0.006, oz + Math.sin(a) * (r + 0.003)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a), new THREE.Vector3(1.9, len / 0.02, 0.8)));
      }
    if (k === EAVE.tier) {
      // EL ALERO: la tapa se derritió y sobresale 3 cm, con cortina de gotas; abierto sólo en la grieta (frutilla colgando).
      const prof = [[r - 0.01, 0.006], [r + 0.022, 0.004], [r + 0.032, -0.004], [r + 0.03, -0.012], [r + 0.018, -0.01], [r - 0.01, -0.006]].map(([x, y]) => new THREE.Vector2(x, y));
      prof.push(prof[0].clone());
      const eave = new THREE.Mesh(new THREE.LatheGeometry(prof, 72, Math.PI / 2 - EAVE.crack + EAVE.gap / 2, Math.PI * 2 - EAVE.gap), yogurt);
      eave.position.set(ox, top, oz);
      eave.userData.adv = 'skip';
      cake.add(eave);
      const nE = 46;
      for (let i = 0; i < nE; i++) {
        const a = EAVE.crack + EAVE.gap / 2 + 0.03 + (i / (nE - 1)) * (Math.PI * 2 - EAVE.gap - 0.06);
        const len = 0.01 + rnd() * 0.035;
        drips.push(new THREE.Matrix4().compose(new THREE.Vector3(ox + Math.cos(a) * (r + 0.028), top - 0.012 - len / 2 + 0.004, oz + Math.sin(a) * (r + 0.028)), new THREE.Quaternion(), new THREE.Vector3(1, len / 0.02, 1)));
      }
      fruitAt.push({ p: new THREE.Vector3(ox + Math.cos(EAVE.crack) * (r + 0.012), top + 0.004, oz + Math.sin(EAVE.crack) * (r + 0.012)), kind: 0, yaw: -EAVE.crack });
      const hang = new THREE.Mesh(new THREE.SphereGeometry(0.008, 14, 10), new THREE.MeshPhysicalMaterial({ color: '#d81e2c', roughness: 0.3, clearcoat: 0.6 }));
      hang.scale.set(1, 1.35, 1);
      hang.position.set(ox + Math.cos(EAVE.crack + EAVE.gap / 2 + 0.05) * (r + 0.03), top - 0.03, oz + Math.sin(EAVE.crack + EAVE.gap / 2 + 0.05) * (r + 0.03));
      hang.userData.adv = 'skip';
      cake.add(hang);
    }
    y0 = top;
  }
  cake.userData.tiers = tiers;
  cake.userData.drips = climbDrips;
  cake.userData.eave = EAVE;
  // Frutas: 0 frutilla (con su coronita), 1 arándano, 2 rodaja de banana parada, 3 hojita de menta.
  const strawGeo = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return new THREE.Vector2(Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.0105 * (1 - t * 0.35) + 0.0002, t * 0.028);
  }), 16);
  strawGeo.rotateX(Math.PI); // punta para arriba
  strawGeo.translate(0, 0.028, 0);
  const crownGeo = new THREE.ConeGeometry(0.009, 0.004, 7);
  const berryGeo = new THREE.SphereGeometry(0.0065, 14, 10);
  const kiwiGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.006, 24);
  kiwiGeo.rotateX(Math.PI / 2);
  const leafGeo = new THREE.SphereGeometry(1, 10, 6);
  leafGeo.scale(0.011, 0.002, 0.006);
  const fruitDefs: [THREE.BufferGeometry, THREE.Material, (o: THREE.Object3D) => void][] = [
    [strawGeo, new THREE.MeshPhysicalMaterial({ color: '#d81e2c', roughness: 0.3, clearcoat: 0.6 }), () => undefined],
    [berryGeo, new THREE.MeshPhysicalMaterial({ color: '#2f3a7a', roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color('#9aa6d8') }), (o) => (o.position.y += 0.006)],
    [kiwiGeo, new THREE.MeshStandardMaterial({ color: '#f3e3a8', roughness: 0.55 }), (o) => (o.position.y += 0.014)],
    [leafGeo, new THREE.MeshStandardMaterial({ color: '#3f9b45', roughness: 0.6 }), (o) => (o.position.y += 0.003)],
  ];
  const dummy = new THREE.Object3D();
  fruitDefs.forEach(([geo, mat, lift], kind) => {
    const list = fruitAt.filter((f) => f.kind === kind);
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((f, i) => {
      dummy.position.copy(f.p);
      dummy.rotation.set(kind === 0 ? (rnd() - 0.5) * 0.4 : 0, f.yaw + (kind === 3 ? rnd() * 2 : 0), kind === 0 ? (rnd() - 0.5) * 0.4 : 0);
      dummy.scale.setScalar(0.85 + rnd() * 0.3);
      lift(dummy);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.userData.adv = 'skip';
    cake.add(im);
    if (kind === 0) {
      // Coronita verde arriba de cada frutilla (misma ubicación, un poco más arriba).
      const crown = new THREE.InstancedMesh(crownGeo, fruitDefs[3][1], list.length);
      for (let i = 0; i < list.length; i++) {
        im.getMatrixAt(i, dummy.matrix);
        crown.setMatrixAt(i, dummy.matrix.multiply(new THREE.Matrix4().makeTranslation(0, 0.029, 0)));
      }
      crown.userData.adv = 'skip';
      cake.add(crown);
    }
  });
  const dripMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0045, 0.02, 3, 8), yogurt, drips.length);
  drips.forEach((mt, i) => dripMesh.setMatrixAt(i, mt));
  dripMesh.userData.adv = 'skip';
  cake.add(dripMesh);
  const bigMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0045, 0.02, 3, 8), new THREE.MeshPhysicalMaterial({ color: '#fffdf6', roughness: 0.12, clearcoat: 1 }), bigDrips.length);
  bigDrips.forEach((mt, i) => bigMesh.setMatrixAt(i, mt));
  bigMesh.userData.adv = 'skip';
  cake.add(bigMesh);
  // Arriba: UNA vela de cera de abejas (LA vela, 'vela') entre frutillas.
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false });
  const vela = new THREE.Group();
  vela.name = 'vela';
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 16), new THREE.MeshStandardMaterial({ color: '#e8b04a', roughness: 0.7 }));
  candle.position.set(ox, y0 + 0.035, oz);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), flameMat);
  flame.position.set(ox, y0 + 0.08, oz);
  vela.add(candle, flame);
  vela.traverse((o) => (o.userData.adv = 'skip'));
  cake.add(vela);
  animated.push((time) => {
    const k = 1 + 0.12 * Math.sin(time * 17) + 0.08 * Math.sin(time * 29 + 2);
    flame.scale.set(1 / Math.sqrt(k), 1.8 * k, 1 / Math.sqrt(k));
  });
  group.add(cake);

  // ── La mesa GIGANTE llena de cosas de la fiesta, repartidas al azar (semilla fija: siempre la misma mesa) lejos de donde se
  //    arma el chizito y de la torta: vasos (algunos dados vuelta), pilas de servilletas y platos (se suben de un salto),
  //    cajitas de jugo, torres de vasos y CHARCOS de gaseosa (pegajosos). En la aventura son el mapa. ──
  const t2 = ROOM.table;
  const cupMat = new THREE.MeshPhysicalMaterial({ color: '#fdfdfd', roughness: 0.35, clearcoat: 0.4 });
  const stripeMats = ['#e8323c', '#2f9fd4', '#7ae582', '#b388ff', '#ffd23f'].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.4 }));
  const cupGeo = new THREE.CylinderGeometry(0.036, 0.026, 0.09, 28, 1, true);
  const cupDown = new THREE.CylinderGeometry(0.026, 0.036, 0.09, 28);
  const stripeGeo = new THREE.CylinderGeometry(0.0345, 0.0305, 0.03, 28, 1, true);
  const stripeDown = new THREE.CylinderGeometry(0.0305, 0.0345, 0.03, 28, 1, true);
  const cup = (x: number, z: number, upside: boolean, y = 0): void => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(upside ? cupDown : cupGeo, cupMat);
    body.position.y = 0.045;
    const stripe = new THREE.Mesh(upside ? stripeDown : stripeGeo, stripeMats[Math.floor(rnd() * stripeMats.length)]);
    stripe.position.y = 0.045;
    g.add(body, stripe);
    g.position.set(x, y, z);
    g.userData.adv = upside ? 'shelter' : y > 0 ? '' : 'push';
    group.add(g);
  };
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  // Servilletas de cumpleaños: pila de cuadrados finitos, cada uno un poco girado, con borde de color y confeti impreso.
  const napC = document.createElement('canvas');
  napC.width = napC.height = 128;
  const nx = napC.getContext('2d')!;
  nx.fillStyle = '#ffffff';
  nx.fillRect(0, 0, 128, 128);
  nx.strokeStyle = '#ff4d8d';
  nx.lineWidth = 10;
  nx.strokeRect(9, 9, 110, 110);
  for (let i = 0; i < 40; i++) {
    nx.fillStyle = ['#ffd23f', '#3ec1f3', '#7ae582', '#ff8a3d', '#b388ff'][i % 5];
    nx.beginPath();
    nx.arc(20 + rnd() * 88, 20 + rnd() * 88, 2 + rnd() * 3, 0, Math.PI * 2);
    nx.fill();
  }
  const napTex = new THREE.CanvasTexture(napC);
  napTex.colorSpace = THREE.SRGBColorSpace;
  // Una pila = UNA malla con un solo material (antes: 5–10 hojas × 6 caras con materiales distintos ≈ 800 llamadas de dibujo).
  const napMat = new THREE.MeshStandardMaterial({ map: napTex, roughness: 0.95 });
  const napGeo = new THREE.BoxGeometry(0.068, 0.0022, 0.068);
  const napkins = (x: number, z: number): void => {
    const n = 5 + Math.floor(rnd() * 6);
    const sheets: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const g = napGeo.clone();
      g.rotateY((rnd() - 0.5) * 0.18);
      g.translate((rnd() - 0.5) * 0.004, 0.0011 + i * 0.0022, (rnd() - 0.5) * 0.004);
      sheets.push(g);
    }
    const m = new THREE.Mesh(mergeGeometries(sheets), napMat);
    sheets.forEach((g) => g.dispose());
    m.position.set(x, 0, z);
    m.rotation.y = rnd() * Math.PI;
    group.add(m);
  };
  // Cajita de jugo con su sorbete doblado (si no, eran prismas de colores que no se entendían).
  const strawMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const juice = (x: number, z: number, color: string): void => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(boxGeo, new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3 }));
    b.scale.set(0.04, 0.1, 0.06);
    b.position.y = 0.05;
    const label = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: '#fff6d8', roughness: 0.6 }));
    label.scale.set(0.0405, 0.04, 0.045);
    label.position.y = 0.055;
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.045, 10), strawMat);
    straw.position.set(0.008, 0.12, 0.012);
    straw.rotation.z = -0.25;
    g.add(b, label, straw);
    g.userData.adv = 'push';
    g.position.set(x, 0, z);
    g.rotation.y = rnd() * Math.PI;
    group.add(g);
  };
  const plateGeo = new THREE.CylinderGeometry(0.09, 0.075, 0.008, 40);
  const plateMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.5 });
  const sodaMat = new THREE.MeshPhysicalMaterial({ color: '#4a1f0e', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.82 });
  const placed: [number, number, number][] = [];
  const free = (x: number, z: number, r: number): boolean =>
    // Lejos del constructor (adelante al centro), de la torta y de lo ya puesto; adentro de la mesa.
    !(Math.abs(x) < 0.5 && z > -0.7) && Math.hypot(x - CAKE.x, z - CAKE.z) > CAKE.r + 0.25 && !(x < -2.4 && z > -0.3) && Math.abs(x) < t2.halfW - 0.12 && z > t2.zBack + 0.12 && z < t2.zFront - 0.1 && placed.every(([px, pz, pr]) => Math.hypot(x - px, z - pz) > r + pr + 0.12);
  const kinds = ['cup', 'cup', 'down', 'napkins', 'napkins', 'plate', 'juice', 'tower', 'soda', 'soda'] as const;
  for (let tries = 0, n = 0; n < 85 && tries < 3000; tries++) {
    const x = (rnd() * 2 - 1) * t2.halfW;
    const z = t2.zBack + rnd() * (t2.zFront - t2.zBack);
    const kind = kinds[Math.floor(rnd() * kinds.length)];
    const r = kind === 'soda' ? 0.12 : kind === 'plate' ? 0.09 : 0.05;
    if (!free(x, z, r)) continue;
    placed.push([x, z, r]);
    n++;
    if (kind === 'cup') cup(x, z, false);
    else if (kind === 'down') cup(x, z, true);
    else if (kind === 'napkins') napkins(x, z);
    else if (kind === 'juice') juice(x, z, ['#ff7a1a', '#3ec1f3', '#7ae582'][Math.floor(rnd() * 3)]);
    else if (kind === 'plate') {
      const m = new THREE.Mesh(plateGeo, plateMat);
      m.position.set(x, 0.004, z);
      group.add(m);
    } else if (kind === 'tower') {
      // Torre de vasos dados vuelta (no se sube).
      cup(x - 0.04, z, true);
      cup(x + 0.04, z, true);
      cup(x, z, true, 0.09);
    } else {
      // Charco de gaseosa derramada: plano, brillante y pegajoso.
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.06 + rnd() * 0.05, 32), sodaMat);
      m.rotation.x = -Math.PI / 2;
      m.scale.set(1, 0.6 + rnd() * 0.5, 1);
      m.position.set(x, 0.0009, z);
      m.userData.adv = 'puddle';
      group.add(m);
    }
  }

  // ── Serpentinas sobre el mantel ──
  const curls: [number, number, number, string][] = [
    [-0.36, -0.42, 0.4, PASTEL[0]],
    [0.4, -0.36, -0.6, PASTEL[2]],
    [-0.08, -0.62, 1.4, PASTEL[3]],
    [0.62, -0.62, 2.2, PASTEL[1]],
  ];
  for (const [x, z, yaw, color] of curls) {
    const pts: THREE.Vector3[] = [];
    const turns = 3.5;
    for (let i = 0; i <= 120; i++) {
      const t = i / 120;
      const a = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(t * 0.16, 0.006 + 0.005 * Math.sin(a), 0.006 * Math.cos(a)));
    }
    const m = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.0012, 5),
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, sheen: 0.5 }),
    );
    m.position.set(x, 0, z);
    m.rotation.y = yaw;
    group.add(m);
  }

  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.userData.noPick = true;
    }
  });

  let time = 0;
  return {
    group,
    update(dt: number) {
      time += dt;
      for (const f of animated) f(time);
    },
  };
}
