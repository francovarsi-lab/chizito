import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { broccoliMaterial, broccoliPile } from '../assets/procedural/broccoli';
import { paint } from '../util/merge';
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
export const CAKE = { x: ROOM.cx + 2.1, z: -3.7, r: 0.24 };

const PASTEL = ['#ffb3c7', '#9fe0c9', '#c9b6f2', '#ffe08f', '#9fd0f5', '#ffc9a3'];

export function buildParty(): Party {
  const group = new THREE.Group();
  group.name = 'fiesta';
  // Todo lo de acá está medido desde el centro de la mesa.
  group.position.x = ROOM.cx;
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
  // Los 140 banderines son UNA malla (eran 140 dibujos por cuadro); el vaivén lo hace la placa: `sway` = 1 en la punta que cuelga.
  const swayT = { value: 0 };
  const flagMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  flagMat.onBeforeCompile = (sh) => {
    sh.uniforms.swayT = swayT;
    sh.vertexShader = `uniform float swayT; attribute float sway;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += sway * 0.006 * (0.5 + 0.5 * sin(swayT * 1.4 + position.x * 5.0));');
  };
  const flags: THREE.BufferGeometry[] = [];
  const flagGeo = new THREE.BufferGeometry();
  // Banderín triangular (cuelga desde el hilo, punta abajo), con un leve pliegue al medio.
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.024, 0, 0, 0, 0, 0.004, 0, -0.058, 0, 0, 0, 0.004, 0.024, 0, 0, 0, -0.058, 0], 3));
  flagGeo.setAttribute('sway', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 1));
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
      pivot.updateMatrix();
      flags.push(paint(flagGeo.clone().applyMatrix4(pivot.matrix), PASTEL[(i + gi * 2) % PASTEL.length]));
      rnd(); // (se usaba acá: sacarlo cambiaría todo lo sorteado después)
    }
  });
  group.add(new THREE.Mesh(mergeGeometries(flags), flagMat));
  animated.push((time) => (swayT.value = time));

  // ── Globos de helio SUELTOS: contra el techo y FUERA de la mesa (en las esquinas y contra las paredes), con el hilo colgando. El único
  //    que anda por arriba es el de la vela de la torta (la historia: el helio que se prende fuego). ──
  const knotGeo = new THREE.ConeGeometry(0.006, 0.01, 10);
  const stringGeo = new THREE.CylinderGeometry(0.0009, 0.0009, 1, 4);
  stringGeo.translate(0, -0.5, 0); // cuelga desde el nudo
  const balloonGeo = new THREE.SphereGeometry(1, 32, 24);
  balloonGeo.scale(1, 1.18, 1);
  const ceil = ROOM.ceilingY;
  // [x, z, alto del centro, largo del hilo, color]
  const loose: [number, number, number, number, string][] = [
    [-3.45, -3.6, ceil - 0.075, 0.95, PASTEL[2]],
    [-3.3, -3.25, ceil - 0.08, 0.9, PASTEL[1]],
    [-3.4, -1.2, ceil - 0.075, 1.0, PASTEL[4]],
    [3.45, -4.0, ceil - 0.078, 0.85, PASTEL[0]],
    [1.75, -3.35, ceil - 0.08, 0.8, PASTEL[3]],
    [3.4, -0.9, ceil - 0.076, 0.9, PASTEL[2]],
    [-2.2, 0.95, ceil - 0.08, 0.62, PASTEL[3]],
    [1.6, 1.1, ceil - 0.076, 0.55, PASTEL[1]],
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
      if (holder.userData.at) return void holder.position.copy(holder.userData.at).setX(holder.userData.at.x - ROOM.cx);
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
  cake.position.set(CAKE.x - ROOM.cx, 0, CAKE.z);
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
    // El yogur chorrea por el costado: lenguas chatas, anchas y angostas, con la gota abajo.
    const n = Math.round(r * 100);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.2;
      const len = 0.01 + rnd() ** 2 * 0.034;
      drips.push(new THREE.Matrix4().compose(new THREE.Vector3(ox + Math.cos(a) * r, top - layerH + 0.004, oz + Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a), new THREE.Vector3(0.75, len, 0.9 + rnd() * 1.1)));
    }
    // Frutas en el borde del piso, pocas y grandes: mitades de frutilla, arándanos con menta, rodajas de banana (arriba de todo, seis).
    const m = Math.max(6, Math.round(r * 44));
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + k;
      const kind = k % 3 === 0 ? 0 : k % 3 === 1 ? (i % 3 === 2 ? 3 : 1) : 2;
      // Lo que mira para afuera no se entierra en el piso de arriba.
      const rr = r - (kind === 2 ? (k === TIERS - 1 ? 0.012 : 0.004) : kind === 0 ? 0.003 : 0.008);
      fruitAt.push({ p: new THREE.Vector3(ox + Math.cos(a) * rr, top, oz + Math.sin(a) * rr), kind, yaw: -a });
    }
    tiers.push({ x: CAKE.x + ox, z: CAKE.z + oz, r: r + 0.004, y0, top });
    y0 = top;
  }
  cake.userData.tiers = tiers;
  // Frutas: 0 media frutilla parada con el corte para afuera (y su coronita), 1 arándano, 2 rodaja de banana parada, 3 hojita de menta.
  const tint = (geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new THREE.Color(hex);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  /** Una cara plana con forma (mirando a −Z), a `d` del corte. */
  const slab = (pts: [number, number][], k: number, cy: number, d: number, hex: string): THREE.BufferGeometry => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * k, cy + (y - cy) * k))));
    g.rotateY(Math.PI);
    g.translate(0, 0, -d);
    return tint(g, hex);
  };
  const prof = Array.from({ length: 12 }, (_, i): [number, number] => {
    const t = i / 11;
    return [Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.0165 * (1 - t * 0.35) + 0.0002, 0.044 - t * 0.044];
  });
  const outline: [number, number][] = [...prof, ...prof.slice().reverse().map(([x, y]): [number, number] => [-x, y])];
  const strawGeo = mergeGeometries([
    tint(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 14, -Math.PI / 2, Math.PI), '#d3152a'),
    slab(outline, 1, 0.02, 0.0001, '#e8323f'),
    slab(outline, 0.78, 0.021, 0.0004, '#ff9a92'),
    slab(outline, 0.36, 0.024, 0.0007, '#fff3e6'),
  ])!;
  const crownGeo = new THREE.ConeGeometry(0.013, 0.006, 7);
  const berryGeo = new THREE.SphereGeometry(0.0105, 16, 12);
  const disc = (r: number, x: number, y: number, z: number, hex: string): THREE.BufferGeometry => tint(new THREE.CylinderGeometry(r, r, z, 24).rotateX(Math.PI / 2).translate(x, y, 0), hex);
  const bananaGeo = mergeGeometries([disc(0.021, 0, 0, 0.008, '#e9c96a'), disc(0.0195, 0, 0, 0.0086, '#fbeebb'), disc(0.0085, 0, 0, 0.009, '#efd994'), ...[0, 1, 2].map((i) => disc(0.0016, Math.cos(i * 2.1) * 0.0042, Math.sin(i * 2.1) * 0.0042, 0.0094, '#7a5a2a'))])!;
  const leafGeo = new THREE.SphereGeometry(1, 10, 6);
  leafGeo.scale(0.017, 0.0028, 0.0095);
  const fruitDefs: [THREE.BufferGeometry, THREE.Material, (o: THREE.Object3D) => void][] = [
    [strawGeo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.5 }), () => undefined],
    [berryGeo, new THREE.MeshPhysicalMaterial({ color: '#2f3a7a', roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color('#9aa6d8') }), (o) => (o.position.y += 0.0095)],
    [bananaGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), (o) => (o.position.y += 0.0185)],
    [leafGeo, new THREE.MeshStandardMaterial({ color: '#3f9b45', roughness: 0.6 }), (o) => (o.position.y += 0.003)],
  ];
  const dummy = new THREE.Object3D();
  fruitDefs.forEach(([geo, mat, lift], kind) => {
    const list = fruitAt.filter((f) => f.kind === kind);
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((f, i) => {
      dummy.position.copy(f.p);
      // Lo que tiene cara (corte de frutilla, rodaja) mira para afuera, con un poco de desorden.
      dummy.rotation.set(0, f.yaw + (kind === 3 ? rnd() * 2 : kind === 1 ? 0 : -Math.PI / 2 + (rnd() - 0.5) * 0.3), kind === 0 ? (rnd() - 0.5) * 0.3 : 0);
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
        crown.setMatrixAt(i, dummy.matrix.multiply(new THREE.Matrix4().makeTranslation(0, 0.045, 0)));
      }
      crown.userData.adv = 'skip';
      cake.add(crown);
    }
  });
  const dripGeo = new THREE.LatheGeometry([[0.0002, -1.06], [0.0036, -1], [0.0048, -0.86], [0.0042, -0.68], [0.0034, -0.45], [0.0044, -0.14], [0.0075, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  const dripMesh = new THREE.InstancedMesh(dripGeo, yogurt, drips.length);
  drips.forEach((mt, i) => dripMesh.setMatrixAt(i, mt));
  dripMesh.userData.adv = 'skip';
  cake.add(dripMesh);
  // Arriba: UNA vela de cera de abejas (LA vela, 'vela') entre frutillas.
  const flameMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  // La llama: una gota con la punta fina, blanca en la panza, naranja arriba y azul en el pie.
  const drop = new THREE.SphereGeometry(0.006, 16, 16);
  const dp = drop.attributes.position;
  const dc = new Float32Array(dp.count * 3);
  const dk = new THREE.Color();
  for (let i = 0; i < dp.count; i++) {
    const h = dp.getY(i) / 0.006; // −1 pie … 1 punta
    const w = h > -0.3 ? 1 - 0.55 * ((h + 0.3) / 1.3) ** 1.2 : 1;
    dp.setXYZ(i, dp.getX(i) * w, h > 0 ? dp.getY(i) * 1.45 : dp.getY(i), dp.getZ(i) * w);
    if (h < -0.45) dk.set('#5a86ff').lerp(new THREE.Color('#fff3c4'), (h + 1) / 0.55);
    else dk.set('#fff3c4').lerp(new THREE.Color('#ff8a1e'), Math.max(0, (h + 0.1) / 1.1) ** 1.3);
    dk.toArray(dc, i * 3);
  }
  drop.setAttribute('color', new THREE.BufferAttribute(dc, 3));
  const vela = new THREE.Group();
  vela.name = 'vela';
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 16), new THREE.MeshStandardMaterial({ color: '#e8b04a', roughness: 0.7 }));
  candle.position.set(ox, y0 + 0.035, oz);
  const flame = new THREE.Mesh(drop, flameMat);
  flame.position.set(ox, y0 + 0.08, oz);
  vela.add(candle, flame);
  vela.traverse((o) => (o.userData.adv = 'skip'));
  cake.add(vela);
  animated.push((time) => {
    const k = 1 + 0.12 * Math.sin(time * 17) + 0.08 * Math.sin(time * 29 + 2);
    // `userData.k`: la bajada achica la llama con cada choque.
    const f = (flame.userData.k as number | undefined) ?? 1;
    flame.scale.set(f / Math.sqrt(k), 1.8 * k * f, f / Math.sqrt(k));
  });
  group.add(cake);

  // ── La mesa GIGANTE llena de cosas de la fiesta, repartidas al azar (semilla fija: siempre la misma mesa) lejos de donde se
  //    arma el chizito y de la torta: vasos (algunos dados vuelta), pilas de servilletas y platos (se suben de un salto),
  //    cajitas de jugo, torres de vasos y CHARCOS de jugo (pegajosos). En la aventura son el mapa. ──
  const t2 = ROOM.table;
  const printed = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }); // lo de cotillón: el color va en la malla
  const stripes = ['#e8323c', '#2f9fd4', '#7ae582', '#b388ff', '#ffd23f'];
  const cupGeo = new THREE.CylinderGeometry(0.036, 0.026, 0.09, 28, 1, true);
  const cupDown = new THREE.CylinderGeometry(0.026, 0.036, 0.09, 28);
  const stripeGeo = new THREE.CylinderGeometry(0.0345, 0.0305, 0.03, 28, 1, true);
  const stripeDown = new THREE.CylinderGeometry(0.0305, 0.0345, 0.03, 28, 1, true);
  const cups = [false, true].map((up) => stripes.map((c) => mergeGeometries([paint((up ? cupDown : cupGeo).clone(), '#fdfdfd'), paint((up ? stripeDown : stripeGeo).clone(), c)]).translate(0, 0.045, 0)));
  const cup = (x: number, z: number, upside: boolean, y = 0): void => {
    const g = new THREE.Mesh(cups[Number(upside)][Math.floor(rnd() * stripes.length)], printed);
    g.position.set(x, y, z);
    g.userData.adv = upside ? 'whole' : y > 0 ? '' : 'push';
    group.add(g);
  };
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
  const juice = (x: number, z: number, color: string): void => {
    const g = new THREE.Mesh(
      mergeGeometries([
        paint(new THREE.BoxGeometry(0.04, 0.1, 0.06).translate(0, 0.05, 0), color),
        paint(new THREE.BoxGeometry(0.0405, 0.04, 0.045).translate(0, 0.055, 0), '#fff6d8'),
        paint(new THREE.CylinderGeometry(0.0022, 0.0022, 0.045, 10).rotateZ(-0.25).translate(0.008, 0.12, 0.012), '#ffffff'),
      ]),
      printed,
    );
    g.userData.adv = 'push';
    g.position.set(x, 0, z);
    g.rotation.y = rnd() * Math.PI;
    group.add(g);
  };
  const plateGeo = new THREE.CylinderGeometry(0.09, 0.075, 0.008, 40);
  const plateMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.5 });
  const juiceMat = new THREE.MeshPhysicalMaterial({ color: '#f08a1c', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.82 });
  const placed: [number, number, number][] = [];
  const free = (x: number, z: number, r: number): boolean =>
    // Lejos del constructor (adelante al centro), de la torta y de lo ya puesto; adentro de la mesa.
    !(Math.abs(x + ROOM.cx) < 0.75 && z > -1.1) && Math.hypot(x + ROOM.cx - CAKE.x, z - CAKE.z) > CAKE.r + 0.25 && Math.abs(x) < t2.halfW - 0.12 && z > t2.zBack + 0.12 && z < t2.zFront - 0.1 && placed.every(([px, pz, pr]) => Math.hypot(x - px, z - pz) > r + pr + 0.12);
  // PLATOS DE BRÓCOLI a lo largo de la mesa: los mismos que se pelean después, acá tirados y sin alma. Sólidos (tapan de la vista).
  const vegMat = broccoliMaterial();
  const piles = [1, 2, 3].map((s) => broccoliPile(s, 0.085, 2));
  const spots: [number, number][] = [[-1.25, -0.42], [-2.35, -1.75], [-0.75, -1.5], [0.15, -0.6], [0.4, -2.35], [-1.35, -2.75], [1.3, -1.35], [-0.35, -3.6], [1.35, -2.75], [2.45, -1.2], [-2.4, -3.4]];
  spots.forEach(([x, z], i) => {
    const g = new THREE.Group();
    const dish = new THREE.Mesh(plateGeo, plateMat);
    dish.position.y = 0.004;
    dish.scale.set(1.15, 1, 1.15);
    const veg = new THREE.Mesh(piles[i % 3], vegMat);
    veg.position.y = 0.008;
    veg.castShadow = veg.receiveShadow = true;
    g.add(dish, veg);
    g.position.set(x, 0, z);
    g.rotation.y = i * 2.1;
    g.userData.adv = 'whole';
    group.add(g);
    placed.push([x, z, 0.12]);
  });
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
      // Charco de jugo derramado: plano, brillante y pegajoso.
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.06 + rnd() * 0.05, 32), juiceMat);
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
    m.position.set(x - ROOM.cx, 0, z);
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
