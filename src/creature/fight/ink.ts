const W = 1280;

/**
 * EL K.O. EN HISTORIETA: el cuadro del juego pasado a tinta en blanco y negro (planos de negro y blanco, trama de puntos en los medios
 * tonos, contorno negro) con líneas de velocidad que apuntan al golpe. Es el ÚNICO lugar del juego con este estilo (Franco).
 * `at` = dónde fue el golpe, 0..1 desde arriba a la izquierda.
 */
export function inkFrame(src: HTMLCanvasElement, at: [number, number]): HTMLCanvasElement {
  const H = Math.round((W * src.height) / src.width);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.filter = 'blur(1.4px)'; // sin esto cada miga y cada grano de sal son un manchón
  g.drawImage(src, 0, 0, W, H);
  g.filter = 'none';
  const img = g.getImageData(0, 0, W, H);
  const px = img.data;
  const n = W * H;
  const lum = new Float32Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2];
    lum[i] = v;
    hist[v | 0]++;
  }
  // La pelea es de noche: se estira del 10 % más oscuro al 3 % más claro, si no saldría todo negro.
  const at100 = (k: number): number => {
    let s = 0;
    for (let v = 0; v < 256; v++) if ((s += hist[v]) >= n * k) return v;
    return 255;
  };
  const lo = at100(0.1);
  const span = Math.max(30, at100(0.97) - lo);
  const out = new Uint8ClampedArray(n).fill(255);
  // Promedio de alrededor (la foto achicada): en lo muy iluminado también se tienen que leer la cara y el volumen.
  const sw = 32;
  const sh = 18;
  const small = document.createElement('canvas');
  small.width = sw;
  small.height = sh;
  const sg = small.getContext('2d')!;
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(src, 0, 0, sw, sh);
  g.filter = 'blur(24px)';
  g.drawImage(small, 0, 0, W, H);
  g.filter = 'none';
  const around = g.getImageData(0, 0, W, H).data;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const near = 0.3 * around[i * 4] + 0.59 * around[i * 4 + 1] + 0.11 * around[i * 4 + 2];
      const v = 0.6 * Math.pow(Math.max(0, Math.min(1, (lum[i] - lo) / span)), 0.8) + 0.4 * Math.max(0, Math.min(1, 0.5 + (lum[i] - near) / 110));
      // Trama a 45°: puntos negros que crecen con la sombra.
      const a = (x + y) / 9.9;
      const b = (y - x) / 9.9;
      const cell = Math.hypot(a - Math.round(a), b - Math.round(b)) * 1.42;
      let t = v > 0.58 ? 255 : v < 0.2 ? 0 : cell < (0.62 - v) * 1.9 ? 0 : 255;
      // Contorno: los bordes de COLOR también cuentan (la cara de ketchup sobre el amarillo).
      let e = 0;
      for (let k = 0; k < 3; k++) e = Math.max(e, Math.abs(px[(i + 1) * 4 + k] - px[(i - 1) * 4 + k]) + Math.abs(px[(i + W) * 4 + k] - px[(i - W) * 4 + k]));
      if (e > 46) t = 0;
      out[i] = t;
    }
  }
  for (let i = 0; i < n; i++) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = out[i];
  g.putImageData(img, 0, 0);
  // Líneas de velocidad: cuñas blancas con borde negro, del marco hacia el golpe.
  const [cx, cy] = [at[0] * W, at[1] * H];
  g.fillStyle = '#fff';
  g.strokeStyle = '#000';
  g.lineWidth = 2;
  for (let a = 0; a < Math.PI * 2; a += 0.05 + Math.random() * 0.11) {
    const w = 0.006 + Math.random() * 0.02;
    const r = H * (0.5 + Math.random() * 0.28);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.lineTo(cx + Math.cos(a - w) * W * 1.5, cy + Math.sin(a - w) * W * 1.5);
    g.lineTo(cx + Math.cos(a + w) * W * 1.5, cy + Math.sin(a + w) * W * 1.5);
    g.closePath();
    g.fill();
    g.stroke();
  }
  return c;
}
