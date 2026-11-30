import * as THREE from 'three';
import { mulberry32 } from '../util/noise';
import { ROOM } from './Room';

/**
 * Decoración de cumpleaños para el plano general de la intro (y que se intuya de fondo): guirnaldas de
 * banderines, globos atados a la mesa, una torta con velitas y serpentinas sobre el mantel. Todo
 * pastel, con movimiento suave (los banderines se mecen, los globos flotan, las llamitas titilan).
 */
export interface Party {
  group: THREE.Group;
  update(dt: number): void;
}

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

  // ── Globos atados a la mesa ──
  const knotGeo = new THREE.ConeGeometry(0.006, 0.01, 10);
  const balloonGeo = new THREE.SphereGeometry(1, 32, 24);
  balloonGeo.scale(1, 1.18, 1);
  // Dos racimos atados a las esquinas del fondo de la mesa, con los globos separados entre sí (la
  // distancia entre centros siempre supera la suma de los radios, aun cuando flotan).
  // Atados cerca de las esquinas del fondo (se calculan de la mesa: si la mesa cambia, los globos la siguen).
  const t = ROOM.table;
  const corner = (sx: number, tops: [number, number, number][]): { base: THREE.Vector3; tops: [number, number, number][] } => {
    const base = new THREE.Vector3(sx * (t.halfW - 0.17), 0, t.zBack + 0.16);
    return { base, tops: tops.map(([x, y, z]) => [base.x + x, y, base.z + z]) };
  };
  const clusters = [
    corner(-1, [[-0.15, 0.42, 0], [-0.01, 0.55, -0.04], [0.13, 0.41, 0.04]]),
    corner(1, [[-0.14, 0.43, 0.02], [0, 0.56, -0.03], [0.14, 0.42, 0.05]]),
  ];
  const colorsLeft = [PASTEL[2], PASTEL[1], PASTEL[0]];
  const colorsRight = [PASTEL[4], PASTEL[3], PASTEL[0]];
  clusters.forEach(({ base: knotAt, tops }, ci) => {
    tops.forEach((tp, i) => {
      const color = (ci === 0 ? colorsLeft : colorsRight)[i];
      const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.1, sheen: 0.3 });
      const r = 0.058 + rnd() * 0.006;
      const base = knotAt.clone().add(new THREE.Vector3((i - 1) * 0.01, 0, 0));
      const top = new THREE.Vector3(...tp);
      const balloon = new THREE.Mesh(balloonGeo, mat);
      balloon.scale.setScalar(r);
      const knot = new THREE.Mesh(knotGeo, mat);
      knot.rotation.x = Math.PI;
      knot.position.y = -r * 1.18 - 0.004;
      const holder = new THREE.Group();
      holder.add(balloon, knot);
      group.add(holder);
      const string = new THREE.Mesh(new THREE.BufferGeometry(), stringMat);
      group.add(string);
      const ph = rnd() * 6;
      const p = new THREE.Vector3();
      animated.push((time) => {
        p.copy(top).add(new THREE.Vector3(Math.sin(time * 0.6 + ph) * 0.006, Math.sin(time * 0.9 + ph) * 0.006, 0));
        holder.position.copy(p);
        holder.rotation.z = Math.sin(time * 0.7 + ph) * 0.05;
        // Hilo desde la mesa hasta el nudo, con una leve curva.
        const end = p.clone().add(new THREE.Vector3(0, -r * 1.18 - 0.008, 0));
        const mid = base.clone().lerp(end, 0.5).add(new THREE.Vector3(0.01 * Math.sin(time + ph), 0, 0));
        string.geometry.dispose();
        string.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(base, mid, end), 16, 0.0009, 4);
      });
    });
  });

  // ── Torta de TRES PISOS, alta (21 cm: cuatro chizitos): al fondo a la derecha, lejos de donde se arma. En la AVENTURA se
  //    trepa por la crema (`userData.adv = 'climb'`) y en la cima está LA VELA que hay que robar (la del medio, 'vela'). ──
  const cake = new THREE.Group();
  cake.name = 'torta';
  cake.position.set(2.1, 0, -3.7);
  const sponge = new THREE.MeshPhysicalMaterial({ color: '#ffd1dc', roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color('#fff0f4') });
  const cream = new THREE.MeshPhysicalMaterial({ color: '#fffaf3', roughness: 0.4, clearcoat: 0.3 });
  const choco = new THREE.MeshPhysicalMaterial({ color: '#7a4630', roughness: 0.35, clearcoat: 0.6 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.165, 0.006, 64), cream);
  plate.position.y = 0.003;
  plate.userData.adv = 'plate';
  cake.add(plate);
  const tiers: [number, number, THREE.Material][] = [[0.13, 0.085, sponge], [0.095, 0.07, choco], [0.062, 0.055, sponge]];
  let y0 = 0.006;
  for (const [r, h, mat] of tiers) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64), mat);
    body.position.y = y0 + h / 2;
    body.userData.adv = 'climb';
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.002, r + 0.002, 0.008, 64), cream);
    lid.position.y = y0 + h + 0.002;
    lid.userData.adv = 'climb';
    cake.add(body, lid);
    // Gotitas de crema por el borde (sirven de agarre para trepar).
    const n = Math.round(r * 220);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.01 + rnd() * 0.016, 4, 8), cream);
      drip.position.set(Math.cos(a) * r, y0 + h - 0.008 - rnd() * 0.006, Math.sin(a) * r);
      drip.userData.adv = 'skip';
      cake.add(drip);
    }
    y0 += h + 0.006;
  }
  // Granitos de colores en el borde de cada piso.
  const sprinkleGeo = new THREE.CapsuleGeometry(0.0012, 0.004, 2, 4);
  let ty = 0.006;
  tiers.forEach(([r, h], k) => {
    ty += h + 0.006;
    const inner = k < tiers.length - 1 ? tiers[k + 1][0] : 0;
    for (let i = 0; i < 90; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = inner + 0.006 + Math.sqrt(rnd()) * (r - inner - 0.01);
      const s = new THREE.Mesh(sprinkleGeo, flagMats[i % flagMats.length]);
      s.position.set(Math.cos(a) * rr, ty + 0.0002, Math.sin(a) * rr);
      s.rotation.set(Math.PI / 2, 0, rnd() * Math.PI);
      s.userData.adv = 'skip';
      cake.add(s);
    }
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false });
  const topY = y0;
  for (let i = 0; i < 6; i++) {
    const center = i === 5;
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const [cx, cz, h, rad] = center ? [0, 0, 0.05, 0.0045] : [Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.04, 0.0035];
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 12), flagMats[i % flagMats.length]);
    candle.position.set(cx, topY + h / 2, cz);
    candle.userData.adv = 'skip';
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 12, 8), flameMat);
    flame.scale.set(1, 1.8, 1);
    flame.position.set(cx, topY + h + 0.007, cz);
    flame.userData.adv = 'skip';
    if (center) {
      // LA vela (la de la aventura): se puede esconder cuando el chizito se la lleva.
      const g = new THREE.Group();
      g.name = 'vela';
      g.add(candle, flame);
      cake.add(g);
    } else cake.add(candle, flame);
    const ph = rnd() * 6;
    animated.push((time) => {
      const k = 1 + 0.12 * Math.sin(time * 17 + ph) + 0.08 * Math.sin(time * 29 + ph * 2);
      flame.scale.set(1 / Math.sqrt(k), 1.8 * k, 1 / Math.sqrt(k));
    });
  }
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
  const napTop = new THREE.MeshStandardMaterial({ map: napTex, roughness: 0.95 });
  const napSide = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.95 });
  const napGeo = new THREE.BoxGeometry(0.068, 0.0022, 0.068);
  const napkins = (x: number, z: number): void => {
    const g = new THREE.Group();
    const n = 5 + Math.floor(rnd() * 6);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(napGeo, [napSide, napSide, napTop, napSide, napSide, napSide]);
      m.position.set((rnd() - 0.5) * 0.004, 0.0011 + i * 0.0022, (rnd() - 0.5) * 0.004);
      m.rotation.y = (rnd() - 0.5) * 0.18;
      g.add(m);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rnd() * Math.PI;
    group.add(g);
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
    !(Math.abs(x) < 0.5 && z > -0.7) && Math.hypot(x - 2.1, z + 3.7) > 0.4 && !(x < -2.4 && z > -0.3) && Math.abs(x) < t2.halfW - 0.12 && z > t2.zBack + 0.12 && z < t2.zFront - 0.1 && placed.every(([px, pz, pr]) => Math.hypot(x - px, z - pz) > r + pr + 0.12);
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
  flameMat.userData.noShadow = true;

  let time = 0;
  return {
    group,
    update(dt: number) {
      time += dt;
      for (const f of animated) f(time);
    },
  };
}
