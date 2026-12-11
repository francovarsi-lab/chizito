import * as THREE from 'three';

/**
 * EL NENE: el hijo gordito de los padres jipis, parado al lado de la mesa (pies en el piso, la panza contra el borde). Hecho POR
 * PARTES en código (como el huevo y la quinoa): cabeza que gira y cabecea, ojos con pupilas que miran, párpados y cejas, boca que
 * mastica, cachetes; brazos con IK de dos huesos y manos que se cierran; remera teñida (tie-dye) que le queda corta y deja ver la
 * panza, short de corderoy con parche, medias rayadas con sandalias, flequillo largo y vincha con una margarita.
 * Marco local: origen en el piso entre los pies, mirando a +Z, y arriba +Y (1,28 m de alto).
 */
export type KidMood = 'eat' | 'look' | 'sus' | 'disgust';

export interface KidPose {
  /** Punto (mundo) que mira. */
  look: THREE.Vector3;
  mood: KidMood;
  /** Mano derecha: punto (mundo) adonde va, o null = comiendo (la maneja `eat`). Si no llega, el brazo SE ESTIRA (de goma). */
  reach: THREE.Vector3 | null;
  /** Qué tan rápido va la mano hacia `reach` (1/s; por defecto 9). Alto = la mano va exacta (el que la mueve ya la suaviza). */
  reachRate?: number;
  /** Puño de la derecha (0 abierta … 1 cerrada). */
  curl: number;
  /** Ciclo de comer (0…1): mano al plato, agarra, a la boca, mastica. −1 = no come. */
  eat: number;
  /** Cuánto se inclina sobre la mesa (0…1). */
  lean: number;
}

export interface KidView {
  root: THREE.Group;
  /** El plato con verduritas (va en la mesa, en coordenadas de mundo). */
  plate: THREE.Group;
  update(dt: number, p: KidPose): void;
  /** Palma derecha (mundo): de ahí sale lo que tira. */
  palm(out: THREE.Vector3): THREE.Vector3;
  /** Muñeca (mundo): el punto que sigue `reach`. */
  wrist(out: THREE.Vector3): THREE.Vector3;
  /** Centro de la cabeza (mundo). */
  head(out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UPV = V(0, 1, 0);

function tieDye(): THREE.CanvasTexture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d')!;
  const img = x.createImageData(n, n);
  const col = new THREE.Color();
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n - 0.5;
      const v = j / n - 0.5;
      const r = Math.hypot(u, v);
      const a = Math.atan2(v, u);
      // Espiral de colores con vetas blancas, como teñida a mano.
      const h = ((a / (Math.PI * 2) + r * 3.2) % 1 + 1) % 1;
      const vein = Math.pow(Math.abs(Math.sin((a * 3 + r * 26) * 1.0)), 18);
      col.setHSL(h, 0.85, 0.56 + vein * 0.34);
      const k = (j * n + i) * 4;
      img.data[k] = col.r * 255;
      img.data[k + 1] = col.g * 255;
      img.data[k + 2] = col.b * 255;
      img.data[k + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}

function stripes(colors: string[], vertical = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const w = 64 / colors.length;
  colors.forEach((cl, i) => {
    x.fillStyle = cl;
    if (vertical) x.fillRect(i * w, 0, w, 64);
    else x.fillRect(0, i * w, 64, w);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildKid(): KidView {
  const root = new THREE.Group();
  root.name = 'nene';
  root.userData.adv = 'skip';
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const G = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const M = <T extends THREE.Material>(m: T): T => (mats.push(m), m);
  const skin = M(new THREE.MeshPhysicalMaterial({ color: '#f1b995', roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#ffd8c6') }));
  const blush = M(new THREE.MeshStandardMaterial({ color: '#ff8f8a', roughness: 0.6 }));
  const dye = tieDye();
  texs.push(dye);
  const shirt = M(new THREE.MeshStandardMaterial({ map: dye, roughness: 0.9 }));
  const cord = stripes(['#c98a2e', '#b9781f', '#c98a2e', '#d39a3e'], true);
  cord.repeat.set(26, 1);
  texs.push(cord);
  const shorts = M(new THREE.MeshStandardMaterial({ map: cord, roughness: 0.95 }));
  const patch = M(new THREE.MeshStandardMaterial({ color: '#4a7bd1', roughness: 0.9 }));
  const sockT = stripes(['#ff5a5f', '#ffd23f', '#5ac8fa', '#7ae582'], false);
  sockT.repeat.set(1, 3);
  texs.push(sockT);
  const sock = M(new THREE.MeshStandardMaterial({ map: sockT, roughness: 0.95 }));
  const leather = M(new THREE.MeshStandardMaterial({ color: '#7b4a26', roughness: 0.7 }));
  const hair = M(new THREE.MeshStandardMaterial({ color: '#6a3c1c', roughness: 0.75 }));
  const band = M(new THREE.MeshStandardMaterial({ color: '#ff5a3c', roughness: 0.6 }));
  const white = M(new THREE.MeshPhysicalMaterial({ color: '#fbfbf6', roughness: 0.2, clearcoat: 0.6 }));
  const yolk = M(new THREE.MeshStandardMaterial({ color: '#ffcc2e', roughness: 0.5 }));
  const pupilM = M(new THREE.MeshPhysicalMaterial({ color: '#2b1a10', roughness: 0.25, clearcoat: 1 }));
  const brow = M(new THREE.MeshStandardMaterial({ color: '#4d2a12', roughness: 0.8 }));
  const mouthM = M(new THREE.MeshStandardMaterial({ color: '#5a1a1e', roughness: 0.6 }));
  const tongueM = M(new THREE.MeshPhysicalMaterial({ color: '#ff6f86', roughness: 0.35, clearcoat: 0.5 }));
  const sphere = G(new THREE.SphereGeometry(1, 32, 22));
  const lowS = G(new THREE.SphereGeometry(1, 16, 12));
  const cyl = G(new THREE.CylinderGeometry(1, 1, 1, 24, 1));
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, pos: THREE.Vector3, sc: THREE.Vector3 | number = 1): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.position.copy(pos);
    if (typeof sc === 'number') o.scale.setScalar(sc);
    else o.scale.copy(sc);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };

  // ── Piernas, medias rayadas y sandalias. ──
  for (const sx of [-1, 1]) {
    const x = sx * 0.078;
    // Pierna con forma (tobillo, pantorrilla, rodilla, muslo), no un tubo.
    const legP = [[0, 0.07], [0.038, 0.09], [0.05, 0.13], [0.059, 0.18], [0.054, 0.23], [0.05, 0.26], [0.058, 0.3], [0.066, 0.36], [0.068, 0.42], [0.0, 0.43]].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(G(new THREE.LatheGeometry(legP, 24)), skin, root, V(x, 0, 0));
    mesh(cyl, sock, root, V(x, 0.075, 0), V(0.059, 0.11, 0.059));
    mesh(G(new THREE.BoxGeometry(0.085, 0.022, 0.17)), leather, root, V(x + sx * 0.004, 0.011, 0.035));
    mesh(lowS, sock, root, V(x + sx * 0.004, 0.035, 0.07), V(0.042, 0.03, 0.07));
    for (const z of [0.02, 0.085]) mesh(cyl, leather, root, V(x + sx * 0.004, 0.04, z), V(0.046, 0.012, 0.046));
  }
  // ── Short de corderoy (con un parche) y la panza que asoma debajo de la remera. ──
  mesh(G(new THREE.CylinderGeometry(0.2, 0.17, 0.15, 32, 1)), shorts, root, V(0, 0.43, 0.01)).scale.set(1, 1, 0.9);
  for (const sx of [-1, 1]) mesh(G(new THREE.CylinderGeometry(0.078, 0.08, 0.1, 20, 1)), shorts, root, V(sx * 0.08, 0.32, 0.01));
  mesh(G(new THREE.BoxGeometry(0.06, 0.05, 0.01)), patch, root, V(0.13, 0.4, 0.2)).rotation.set(0, 0.5, 0.15);
  const torso = new THREE.Group();
  torso.position.set(0, 0.5, 0);
  root.add(torso);
  mesh(sphere, skin, torso, V(0, 0.03, 0.025), V(0.225, 0.11, 0.235));
  mesh(lowS, M(new THREE.MeshStandardMaterial({ color: '#c98a6e', roughness: 0.7 })), torso, V(0, 0.015, 0.256), V(0.008, 0.01, 0.004));
  // ── Remera teñida: barril que se ensancha en la panza y se cierra en los hombros. ──
  const prof = [
    [0.21, 0.05],
    [0.245, 0.12],
    [0.255, 0.2],
    [0.245, 0.29],
    [0.215, 0.36],
    [0.16, 0.42],
    [0.075, 0.455],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  mesh(G(new THREE.LatheGeometry(prof, 40)), shirt, torso, V(0, 0, 0.012), V(1, 1, 1.08));
  // ── Cabeza: cachetes, papada, orejas, nariz, ojos con pupilas y párpados, cejas, boca que mastica, pelo largo y vincha. ──
  const neck = new THREE.Group();
  neck.position.set(0, 0.95, 0.015);
  root.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.15, 0.01);
  neck.add(head);
  const R = 0.152;
  mesh(sphere, skin, head, V(0, 0, 0), V(R, R * 0.97, R * 0.96));
  mesh(sphere, skin, head, V(0, -0.105, 0.05), V(0.105, 0.06, 0.095)); // papada
  for (const sx of [-1, 1]) {
    mesh(sphere, skin, head, V(sx * 0.088, -0.05, 0.075), V(0.056, 0.047, 0.052)); // cachetes
    mesh(lowS, blush, head, V(sx * 0.098, -0.044, 0.118), V(0.024, 0.015, 0.008));
    mesh(sphere, skin, head, V(sx * 0.15, -0.005, -0.005), V(0.022, 0.034, 0.018)); // orejas
  }
  const nose = mesh(sphere, skin, head, V(0, -0.014, 0.148), V(0.019, 0.016, 0.017));
  const eyes: { ball: THREE.Mesh; pupil: THREE.Mesh; glint: THREE.Mesh; lid: THREE.Mesh; low: THREE.Mesh; brow: THREE.Mesh; home: THREE.Vector3; side: number }[] = [];
  for (const sx of [-1, 1]) {
    // Ojo casi esférico (los párpados giran sobre él sin despegarse), asomado 1,6 cm de la cara.
    const home = V(sx * 0.054, 0.025, 0.12);
    const ball = mesh(sphere, white, head, home, V(0.033, 0.035, 0.03));
    const pupil = mesh(sphere, pupilM, head, home.clone().add(V(0, 0, 0.026)), V(0.016, 0.018, 0.007));
    const glint = mesh(lowS, white, head, home.clone().add(V(0.006, 0.008, 0.032)), 0.0045);
    glint.castShadow = false;
    // Párpados: media esfera de piel que baja sobre el ojo (arriba) y otra que sube (abajo).
    const lid = mesh(G(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), skin, head, home, V(0.0355, 0.0355, 0.0335));
    const low = mesh(G(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), skin, head, home, V(0.0355, 0.0355, 0.0335));
    const b = mesh(G(new THREE.CapsuleGeometry(0.008, 0.04, 4, 10)), brow, head, home.clone().add(V(0, 0.042, 0.012)));
    b.rotation.z = Math.PI / 2;
    eyes.push({ ball, pupil, glint, lid, low, brow: b, home, side: sx });
  }
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.068, 0.137);
  head.add(mouth);
  const lips = mesh(sphere, mouthM, mouth, V(0, 0, 0), V(0.032, 0.008, 0.012));
  const teeth = mesh(lowS, white, mouth, V(0, 0.004, 0.004), V(0.022, 0.004, 0.008));
  const tongue = mesh(sphere, tongueM, mouth, V(0, -0.012, 0.01), V(0.017, 0.02, 0.012));
  // Pelo: casco arriba, melena atrás hasta la nuca y un flequillo largo despeinado. Vincha con una margarita.
  mesh(G(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, 1.12)), hair, head, V(0, 0.012, -0.006), V(R * 1.06, R * 1.04, R * 1.05));
  mesh(G(new THREE.SphereGeometry(1, 28, 16, Math.PI, Math.PI, 0, 2.15)), hair, head, V(0, 0.005, -0.012), V(R * 1.09, R * 1.1, R * 1.06));
  // Flequillo dentado: mechones que bajan sobre la frente hasta arriba de las cejas.
  for (let i = 0; i < 6; i++) {
    const ph = Math.PI / 2 - 1.05 + i * 0.35;
    mesh(G(new THREE.SphereGeometry(1, 8, 6, ph, 0.4, 0.8, i % 2 ? 0.24 : 0.3)), hair, head, V(0, 0.004, 0.002), V(R * 1.07, R * 1.05, R * 1.07));
  }
  // Vincha: rodea la cabeza arriba del flequillo.
  const hb = mesh(G(new THREE.TorusGeometry(R * 0.83, 0.011, 8, 48)), band, head, V(0, 0.097, -0.004));
  hb.rotation.x = Math.PI / 2;
  const daisy = new THREE.Group();
  daisy.position.set(0.105, 0.1, 0.06);
  daisy.rotation.set(0.1, 1.0, 0);
  head.add(daisy);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    mesh(lowS, white, daisy, V(Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0), V(0.012, 0.006, 0.004)).rotation.z = a;
  }
  mesh(lowS, yolk, daisy, V(0, 0, 0.004), 0.008);

  // ── Brazos: UNA piel continua por brazo (hombro redondo, bíceps regordete, codo, antebrazo que se afina en la muñeca) que se
  //    dobla con dos huesos (`SkinnedMesh`: en el codo la piel se reparte entre los dos, no hay "píldoras" sueltas). La manga corta
  //    teñida es otra piel sobre los mismos huesos. Mano de verdad: palma redondeada, cuatro dedos de tres falanges con uñas y un
  //    pulgar opuesto sobre su colchoncito; los dedos se cierran de a falange. ──
  const L1 = 0.215;
  const L2 = 0.2;
  interface Arm { side: number; upB: THREE.Bone; foreB: THREE.Bone; hand: THREE.Group; joints: THREE.Group[][]; shoulder: THREE.Vector3 }
  // Radio de la piel según la distancia al hombro (s), en el brazo de un nene gordito.
  const ARM_R: [number, number][] = [[0, 0.057], [0.03, 0.06], [0.09, 0.055], [0.15, 0.051], [0.195, 0.045], [L1, 0.041], [0.245, 0.044], [0.29, 0.045], [0.35, 0.038], [0.395, 0.032], [L1 + L2, 0.03]];
  const armR = (s: number): number => {
    if (s <= 0) return ARM_R[0][1];
    for (let i = 1; i < ARM_R.length; i++) {
      const [s1, r1] = ARM_R[i];
      const [s0, r0] = ARM_R[i - 1];
      if (s <= s1) return r0 + (r1 - r0) * THREE.MathUtils.smoothstep(s, s0, s1);
    }
    return ARM_R[ARM_R.length - 1][1];
  };
  /** Tubo pesado a dos huesos (0 = brazo, 1 = antebrazo), armado en la pose de unión: brazo recto hacia +Y desde el hombro. */
  const skinTube = (S0: THREE.Vector3, s0: number, s1: number, rad: (s: number) => number, rings: number, capTop: boolean, capBot: boolean): THREE.BufferGeometry => {
    const seg = 24;
    const pos: number[] = [];
    const idx: number[] = [];
    const si: number[] = [];
    const sw: number[] = [];
    const uv: number[] = [];
    const ringS: number[] = [];
    // Tapa de arriba: domo (el hombro redondo).
    const cap = 0.05;
    if (capTop) for (let i = 0; i < 6; i++) ringS.push(s0 - cap * Math.cos((i / 6) * Math.PI / 2));
    for (let i = 0; i <= rings; i++) ringS.push(s0 + (s1 - s0) * (i / rings));
    if (capBot) for (let i = 1; i <= 4; i++) ringS.push(s1 + 0.012 * Math.sin((i / 4) * Math.PI / 2));
    const fore = (s: number): number => THREE.MathUtils.smoothstep(s, L1 - 0.035, L1 + 0.035);
    for (const s of ringS) {
      let r = rad(Math.min(Math.max(s, s0), s1));
      if (s < s0) r *= Math.sqrt(Math.max(0, 1 - ((s0 - s) / cap) ** 2));
      if (s > s1) r *= Math.cos(((s - s1) / 0.012) * Math.PI / 2) * 0.9 + 0.1;
      // Antebrazo apenas más chato (de canto) que el brazo.
      const flat = 1 - 0.1 * fore(s);
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        pos.push(S0.x + Math.cos(a) * r, S0.y + s, S0.z + Math.sin(a) * r * flat);
        uv.push(j / seg, 0.3 + s * 0.8);
        const w = fore(s);
        si.push(0, 1, 0, 0);
        sw.push(1 - w, w, 0, 0);
      }
    }
    const n = ringS.length;
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j;
        const b = i * seg + ((j + 1) % seg);
        const c = a + seg;
        const d = b + seg;
        idx.push(a, c, b, b, c, d);
      }
    const g = G(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // Palma: caja de bordes redondeados (más ancha arriba, en los nudillos), la palma apenas ahuecada.
  const palmG = G(new THREE.BoxGeometry(1, 1, 1, 8, 8, 4));
  {
    const pa = palmG.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    const inner = new THREE.Vector3(0.3, 0.3, 0.12);
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i);
      const c = v.clone().clamp(inner.clone().negate(), inner);
      const d = v.clone().sub(c);
      v.copy(c).add(d.setLength(d.length() > 0 ? 0.2 * Math.min(1, d.length() / 0.2) + 0.0 : 0));
      const y = v.y + 0.5;
      v.x *= 0.058 * (0.86 + 0.18 * y);
      v.y = y * 0.066;
      v.z = v.z * 0.03 - (v.z > 0 ? 0.004 * Math.sin(Math.PI * y) : 0);
      pa.setXYZ(i, v.x, v.y, v.z);
    }
    palmG.computeVertexNormals();
  }
  const nailM = M(new THREE.MeshPhysicalMaterial({ color: '#f6c9bd', roughness: 0.3, clearcoat: 0.6 }));
  const nailG = G(new THREE.SphereGeometry(1, 10, 6));
  const shirtDS = M((shirt as THREE.MeshStandardMaterial).clone());
  shirtDS.side = THREE.DoubleSide;
  const arms: Arm[] = [-1, 1].map((side) => {
    const S0 = V(side * 0.235, 0.89, 0.01);
    const upB = new THREE.Bone();
    upB.position.copy(S0);
    const foreB = new THREE.Bone();
    foreB.position.copy(S0).add(V(0, L1, 0));
    root.add(upB, foreB);
    root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton([upB, foreB]);
    const skinMesh = new THREE.SkinnedMesh(skinTube(S0, 0, L1 + L2, armR, 40, true, true), skin);
    const sleeve = new THREE.SkinnedMesh(skinTube(S0, -0.02, 0.1, (s) => armR(s) + 0.012 + 0.012 * THREE.MathUtils.smoothstep(s, 0.03, 0.1), 8, true, false), shirtDS);
    for (const m of [skinMesh, sleeve]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      root.add(m);
      m.bind(skel);
    }
    const hand = new THREE.Group();
    root.add(hand);
    mesh(palmG, skin, hand, V(0, 0, 0));
    // Colchoncito del pulgar (la palma, del lado del pulgar).
    mesh(sphere, skin, hand, V(-side * 0.019, 0.02, 0.006), V(0.017, 0.024, 0.012));
    const joints: THREE.Group[][] = [];
    const FING: [number, number[]][] = [[0.0085, [0.022, 0.014, 0.012]], [0.0088, [0.024, 0.015, 0.013]], [0.0083, [0.022, 0.014, 0.012]], [0.0075, [0.017, 0.011, 0.01]]];
    const finger = (parent: THREE.Object3D, base: THREE.Vector3, r: number, lens: number[]): THREE.Group[] => {
      const out: THREE.Group[] = [];
      let par = parent;
      let at = base;
      lens.forEach((len, k) => {
        const jg = new THREE.Group();
        jg.position.copy(at);
        par.add(jg);
        const rr = r * (1 - k * 0.08);
        const ph = mesh(sphere, skin, jg, V(0, len / 2, 0), V(rr, len / 2 + rr * 0.9, rr * 0.92));
        ph.castShadow = true;
        if (k === lens.length - 1) mesh(nailG, nailM, jg, V(0, len * 0.6, -rr * 0.72), V(rr * 0.75, len * 0.42, rr * 0.25));
        out.push(jg);
        par = jg;
        at = V(0, len, 0);
      });
      return out;
    };
    // Dedos: índice del lado del pulgar.
    FING.forEach(([r, lens], i) => joints.push(finger(hand, V((-side * (1.5 - i)) * 0.0152, 0.062 - Math.abs(i - 1.3) * 0.002, 0.001), r, lens)));
    const th = new THREE.Group();
    th.position.set(-side * 0.027, 0.016, 0.012);
    th.rotation.set(0.5, 0, side * 0.85);
    hand.add(th);
    joints.push(finger(th, V(0, 0, 0), 0.0098, [0.02, 0.017]));
    return { side, upB, foreB, hand, joints, shoulder: S0.clone().sub(V(0, 0.5, 0)) };
  });
  // Hombros de la remera (la manga se une al torso sin hueco aunque el brazo suba).
  for (const a of arms) mesh(sphere, shirt, torso, a.shoulder.clone().add(V(-a.side * 0.012, -0.006, 0)), V(0.068, 0.062, 0.07));

  // ── El plato con verduritas (en la mesa: lo agrega quien lo usa). Bastoncitos de zanahoria, rodajas de pepino y tomatitos. ──
  const plate = new THREE.Group();
  plate.name = 'plato-nene';
  const ceramic = M(new THREE.MeshPhysicalMaterial({ color: '#f7f1e6', roughness: 0.2, clearcoat: 0.7 }));
  mesh(G(new THREE.CylinderGeometry(0.1, 0.085, 0.012, 40)), ceramic, plate, V(0, 0.006, 0));
  const carrotM = M(new THREE.MeshStandardMaterial({ color: '#f07c1e', roughness: 0.55 }));
  const cucM = M(new THREE.MeshStandardMaterial({ color: '#d8ecb0', roughness: 0.45 }));
  const cucSkin = M(new THREE.MeshStandardMaterial({ color: '#3f7d2c', roughness: 0.5 }));
  const tomM = M(new THREE.MeshPhysicalMaterial({ color: '#e5232b', roughness: 0.25, clearcoat: 0.8 }));
  const stick = G(new THREE.BoxGeometry(0.009, 0.009, 0.07));
  for (let i = 0; i < 6; i++) {
    const s = mesh(stick, carrotM, plate, V(-0.03 + i * 0.008, 0.017, -0.02 + (i % 2) * 0.01));
    s.rotation.set(0.12 * (i % 3), 0.4 + i * 0.15, 0.2);
  }
  for (let i = 0; i < 4; i++) {
    const a = 1.8 + i * 0.5;
    mesh(cyl, cucSkin, plate, V(Math.cos(a) * 0.055, 0.015, Math.sin(a) * 0.055), V(0.017, 0.006, 0.017)).rotation.x = 0.2;
    mesh(cyl, cucM, plate, V(Math.cos(a) * 0.055, 0.0185, Math.sin(a) * 0.055), V(0.0145, 0.002, 0.0145)).rotation.x = 0.2;
  }
  for (let i = 0; i < 3; i++) mesh(sphere, tomM, plate, V(0.045 + i * 0.012, 0.022, 0.03 - i * 0.02), 0.011);
  // Lo que se lleva a la boca: un bastoncito de zanahoria en la mano.
  const bite = mesh(stick, carrotM, arms[0].hand, V(0, 0.07, 0.02));
  bite.rotation.x = Math.PI / 2;

  // ── Animación ──
  let t = 0;
  let blink = 0;
  let yaw = 0;
  let pitch = 0;
  let disgust = 0;
  let sus = 0;
  let leanS = 0;
  let twist = 0;
  let bend = 0;
  let reaching = false;
  const handPos = arms.map((a) => a.shoulder.clone().add(V(0, 0.1, 0.05)));
  const tmp = V(0, 0, 0);
  const inv = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const toLocal = (w: THREE.Vector3): THREE.Vector3 => w.clone().applyMatrix4(inv);
  /**
   * Dos huesos: codo hacia afuera y abajo (la articulación se dobla hacia adentro). Si el punto queda más lejos que el brazo, el
   * brazo SE ESTIRA como de goma (más largo y más finito, con el codo apenas doblado hacia arriba: hace un arco sobre la mesa).
   */
  const solve = (a: Arm, target: THREE.Vector3): void => {
    // El hombro va con el torso (se inclina y gira con él).
    const S = a.shoulder.clone().applyMatrix4(torso.matrix);
    const d = target.clone().sub(S);
    const k = Math.max(1, d.length() / ((L1 + L2) * 0.96));
    const l1 = L1 * k;
    const l2 = L2 * k;
    const dist = THREE.MathUtils.clamp(d.length(), 0.08, l1 + l2 - 0.002);
    d.setLength(dist);
    const T = S.clone().add(d);
    const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const A = Math.acos(THREE.MathUtils.clamp(cosA, -1, 1));
    const dir = d.clone().normalize();
    const pole = V(a.side * 0.8, -1, -0.4).normalize().lerp(UPV, THREE.MathUtils.clamp((k - 1) * 3, 0, 1)).normalize();
    const side = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const E = S.clone().add(dir.clone().multiplyScalar(Math.cos(A) * l1)).add(side.multiplyScalar(Math.sin(A) * l1));
    const th = Math.max(0.8, Math.pow(k, -0.25));
    const ud = E.clone().sub(S).normalize();
    const fd = T.clone().sub(E).normalize();
    a.upB.position.copy(S);
    a.upB.quaternion.setFromUnitVectors(UPV, ud);
    a.upB.scale.set(th, k, th);
    a.foreB.position.copy(E);
    // El antebrazo no gira sobre su eje distinto que el brazo (si no, la piel del codo se retuerce): mismo giro, más el doblez.
    a.foreB.quaternion.setFromUnitVectors(ud, fd).multiply(a.upB.quaternion);
    a.foreB.scale.set(th, k, th);
    a.hand.position.copy(T);
    // La mano sigue al antebrazo, con la palma hacia abajo (girada hacia adentro).
    a.hand.quaternion.setFromUnitVectors(UPV, fd);
    q.setFromAxisAngle(fd, a.side * 0.6 + Math.PI);
    a.hand.quaternion.premultiply(q);
    a.hand.scale.setScalar(Math.max(0.85, th));
  };
  const curlHand = (a: Arm, c: number): void => {
    a.joints.forEach((js, i) => js.forEach((j, k) => (j.rotation.x = c * (i === 4 ? [0.5, 0.9][k] : [1.05, 1.3, 0.9][k]) + 0.12)));
  };

  return {
    root,
    plate,
    update(dt, p) {
      t += dt;
      root.updateMatrixWorld(true);
      inv.copy(root.matrixWorld).invert();
      const disg = p.mood === 'disgust' ? 1 : 0;
      disgust += (disg - disgust) * Math.min(1, dt * 10);
      sus += ((p.mood === 'sus' ? 1 : 0) - sus) * Math.min(1, dt * 6);
      leanS += (p.lean - leanS) * Math.min(1, dt * 4);
      // Torso: respira y se inclina sobre la mesa; con asco se echa para atrás.
      torso.scale.set(1 + Math.sin(t * 2.2) * 0.012, 1, 1 + Math.sin(t * 2.2) * 0.016);
      // Con la mano lejos, el cuerpo la acompaña: se inclina sobre la mesa y gira hacia donde va el brazo (y al revolear, el
      // torso se va atrás con el envión y adelante con el tiro).
      const hl = handPos[0];
      const far = THREE.MathUtils.clamp((Math.hypot(hl.x, hl.z) - 0.3) / 0.6, 0, 1);
      const wantTwist = reaching ? THREE.MathUtils.clamp(Math.atan2(hl.x + 0.1, Math.max(0.05, hl.z) + (hl.z < 0 ? -0.3 : 0)) * 0.45, -0.65, 0.65) : 0;
      twist += (wantTwist - twist) * Math.min(1, dt * 6);
      bend += ((reaching ? Math.max(leanS, far * 0.8) : leanS) - bend) * Math.min(1, dt * 5);
      torso.rotation.set(bend * 0.6 - disgust * 0.12, yaw * 0.25 + twist, -twist * 0.12, 'YXZ');
      torso.updateMatrix();
      neck.position.set(0, 0.45, 0.015).applyMatrix4(torso.matrix);
      // Cabeza: gira (tope 75°) y cabecea hacia lo que mira; los ojos completan el resto.
      const L = toLocal(p.look);
      const hp = V(0, 1.1, 0.03);
      const dx = L.x - hp.x;
      const dz = L.z - hp.z;
      const wantYaw = Math.atan2(dx, dz);
      const wantPitch = -Math.atan2(hp.y - L.y, Math.hypot(dx, dz));
      const hy = THREE.MathUtils.clamp(wantYaw, -1.3, 1.3);
      yaw += (hy - yaw) * Math.min(1, dt * 7);
      pitch += (THREE.MathUtils.clamp(wantPitch, -0.85, 0.5) * 0.85 - pitch) * Math.min(1, dt * 7);
      head.rotation.set(-pitch - disgust * 0.15, yaw, sus * 0.18 - disgust * 0.05, 'YXZ');
      // Ojos: las pupilas apuntan hacia lo que mira (más allá de lo que gira la cabeza).
      const ey = THREE.MathUtils.clamp(wantYaw - yaw, -0.5, 0.5);
      const ep = THREE.MathUtils.clamp(-wantPitch * 0.15 + (pitch - wantPitch) * 0.6, -0.5, 0.5);
      blink -= dt;
      if (blink < -3.2) blink = 0.12;
      const closed = blink > 0 ? 1 : 0;
      for (const e of eyes) {
        const off = V(ey * 0.016, -ep * 0.02 - 0.002, 0.026 - Math.abs(ey) * 0.008);
        e.pupil.position.copy(e.home).add(off);
        e.glint.position.copy(e.home).add(off).add(V(0.006, 0.008, 0.006));
        // Párpado de arriba: comiendo, medio cerrado; sospechando, entrecerrado; con asco, apretado.
        const top = Math.max(closed, p.mood === 'eat' ? 0.4 : 0.05, sus * 0.55, disgust * 0.55);
        // Media esfera: girada hacia atrás queda adentro de la cabeza (abierto); hacia adelante tapa el ojo.
        e.lid.rotation.x = -1.5 + top * 3;
        e.low.rotation.x = 1.5 - disgust * 0.75;
        e.pupil.visible = top < 0.92;
        e.glint.visible = top < 0.45;
        // Cejas: asco = juntas y abajo; sospecha = una arriba.
        const browY = 0.042 - disgust * 0.01 + (sus > 0.3 && e.side > 0 ? 0.008 * sus : 0);
        e.brow.position.copy(e.home).add(V(-e.side * disgust * 0.008, browY, 0.012));
        e.brow.rotation.z = Math.PI / 2 + e.side * (disgust * 0.5 - (sus > 0.3 && e.side > 0 ? 0.2 : 0));
      }
      // Boca: mastica comiendo; con asco, abierta en mueca y la lengua afuera ("¡puaj!").
      const chewing = p.eat > 0.72 ? Math.abs(Math.sin(t * 11)) : 0;
      lips.scale.set(0.032 + disgust * 0.012, 0.008 + chewing * 0.012 + disgust * 0.02, 0.012);
      teeth.visible = disgust > 0.3;
      tongue.visible = disgust > 0.4;
      tongue.position.y = -0.012 - disgust * 0.01;
      tongue.position.z = 0.01 + disgust * 0.012;
      mouth.rotation.z = Math.sin(t * 1.5) * 0.02;
      nose.position.y = -0.012 + disgust * 0.006;
      // Mano derecha (la de comer): al plato, agarra, a la boca, mastica. O adonde se le pida.
      const plateW = plate.getWorldPosition(tmp.set(0, 0, 0)).add(V(0, 0.03, 0));
      const plateL = toLocal(plateW);
      const mouthL = V(-0.05, 1.0 - leanS * 0.02, 0.21 + leanS * 0.07);
      let target: THREE.Vector3;
      let curl = p.curl;
      reaching = !!p.reach;
      if (p.reach) target = toLocal(p.reach);
      else if (p.eat >= 0) {
        const e = p.eat;
        if (e < 0.35) target = mouthL.clone().lerp(plateL, THREE.MathUtils.smoothstep(e, 0, 0.35));
        else if (e < 0.5) target = plateL.clone().add(V(0, -0.01 * Math.sin(((e - 0.35) / 0.15) * Math.PI), 0));
        else if (e < 0.72) target = plateL.clone().lerp(mouthL, THREE.MathUtils.smoothstep(e, 0.5, 0.72));
        else target = V(-0.13, 0.86, 0.24); // mastica con la mano abajo (se le ve la cara)
        curl = e > 0.42 && e < 0.72 ? 0.7 : 0.15;
        bite.visible = e > 0.42 && e < 0.72;
      } else target = V(-0.2, 0.62, 0.22);
      if (!(p.eat >= 0)) bite.visible = false;
      handPos[0].lerp(target, Math.min(1, dt * (p.reach ? p.reachRate ?? 9 : 7)));
      solve(arms[0], handPos[0]);
      curlHand(arms[0], curl);
      // Mano izquierda: apoyada en el borde de la mesa.
      const left = V(0.2, 0.765, 0.33 + leanS * 0.05);
      handPos[1].lerp(left, Math.min(1, dt * 6));
      solve(arms[1], handPos[1]);
      curlHand(arms[1], 0.2);
    },
    palm(out) {
      return arms[0].hand.localToWorld(out.set(0, 0.05, 0.012));
    },
    wrist(out) {
      return arms[0].hand.getWorldPosition(out);
    },
    head(out) {
      return head.getWorldPosition(out);
    },
    dispose() {
      root.removeFromParent();
      plate.removeFromParent();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((x) => x.dispose());
    },
  };
}
