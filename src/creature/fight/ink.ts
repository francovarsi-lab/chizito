import { Uniform, Vector2 } from 'three';
import { Effect, EffectAttribute } from 'postprocessing';

/**
 * EL K.O. EN HISTORIETA, EN MOVIMIENTO: la imagen del juego pasada a tinta en blanco y negro (planos de negro y blanco, trama de puntos en los
 * medios tonos, contorno negro) con líneas de velocidad que apuntan al golpe. Va en la placa, sobre cada cuadro: la cámara lenta entera es cómic,
 * sin pausas ni viñetas quietas. Es el ÚNICO lugar del juego con este estilo (Franco).
 */
export class InkEffect extends Effect {
  constructor() {
    super(
      'InkEffect',
      /* glsl */ `
      uniform float k, seed;
      uniform vec2 at;
      vec3 look(const in vec2 p) { return pow(clamp(texture2D(inputBuffer, p).rgb, 0.0, 1.0), vec3(1.0 / 2.2)); }
      float gray(const in vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
      float rnd(const in float n) { return fract(sin(n * 12.9898 + seed * 78.233) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float s = resolution.y / 720.0; // medidas en píxeles de una pantalla de 720: se ve igual a cualquier resolución
        vec2 px = texelSize * s;
        // Apenas borroso: sin esto cada miga y cada grano de sal son un manchón. De los mismos cuatro puntos sale el contorno, que
        // mira el COLOR (la cara de ketchup sobre el amarillo).
        vec3 l = look(uv - vec2(1.3, 0.0) * px), r = look(uv + vec2(1.3, 0.0) * px);
        vec3 d = look(uv - vec2(0.0, 1.3) * px), u = look(uv + vec2(0.0, 1.3) * px);
        float lum = gray((l + r + d + u) * 0.2 + look(uv) * 0.2);
        vec3 g = abs(r - l) + abs(u - d);
        // Promedio de alrededor: en lo muy iluminado también se tienen que leer la cara y el volumen.
        float near = 0.0;
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 2.4;
          near += gray(look(uv + vec2(cos(a), sin(a)) * (10.0 + 4.0 * float(i)) * px));
        }
        near /= 12.0;
        // La pelea es de noche: se estira desde lo oscuro, si no saldría todo negro.
        float v = 0.6 * pow(clamp((lum - 0.09) / 0.62, 0.0, 1.0), 0.8) + 0.4 * clamp(0.5 + (lum - near) * 2.3, 0.0, 1.0);
        // Trama a 45°: puntos negros que crecen con la sombra.
        vec2 q = uv * resolution / s;
        vec2 cell = vec2(q.x + q.y, q.y - q.x) / 7.6;
        float dots = length(cell - floor(cell + 0.5)) * 1.42;
        float t = v > 0.58 ? 1.0 : v < 0.2 ? 0.0 : smoothstep(-0.12, 0.12, dots - (0.62 - v) * 1.9);
        t *= 1.0 - smoothstep(0.15, 0.22, max(g.r, max(g.g, g.b)));
        // Líneas de velocidad: cuñas blancas con borde negro, del marco hacia el golpe.
        vec2 w = (uv - at) * vec2(resolution.x / resolution.y, 1.0);
        float rad = length(w);
        float an = (atan(w.y, w.x) / 6.2831853 + 0.5) * 84.0;
        float id = floor(an);
        float from = 0.52 + 0.3 * rnd(id);
        float side = (0.08 + 0.3 * rnd(id + 200.0)) * smoothstep(from, from + 0.3, rad) - abs(fract(an) - 0.5);
        float edge = 1.6 * s / resolution.y * 84.0 / (6.2831853 * max(rad, 0.05));
        if (rnd(id + 400.0) < 0.7 && side > -edge && rad > from) t = side > 0.0 ? 1.0 : 0.0;
        outputColor = vec4(mix(inputColor.rgb, vec3(t), k), inputColor.a);
      }
    `,
      {
        attributes: EffectAttribute.CONVOLUTION,
        uniforms: new Map<string, Uniform<number | Vector2>>([
          ['k', new Uniform(0)],
          ['seed', new Uniform(0)],
          ['at', new Uniform(new Vector2(0.5, 0.5))],
        ]),
      },
    );
  }
}
