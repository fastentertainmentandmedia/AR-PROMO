// ============================================================
// [FILE: custom/assets/overlays/waterRipples.js]
// Круги на воде, расходящиеся от центра метки.
// Волны идут постоянно, пока эффект активен.
// ============================================================

export const EFFECT_ID = 1;
export const PLANE_SIZE = 4; // в единицах MindAR — примерно размер стола вокруг метки

export const FRAGMENT_SHADER = /* glsl */`
  uniform float uTime;
  uniform float uProgress;
  uniform vec3  uColor;
  varying vec2 vUv;

  void main() {
    // Не рисуем, пока эффект не активирован
    if (uProgress < 0.001) discard;

    // Центр плоскости — UV (0.5, 0.5)
    vec2 center = vec2(0.5);
    vec2 p = vUv - center;

    // Расстояние от центра — основа для кругов
    float dist = length(p);

    // Радиальные волны: бегущие кольца
    float freq = 8.0;
    float speed = 1.2;

    // Несколько слоёв волн для объёма
    float w1 = sin(dist * 22.0 - uTime * 4.0) * 0.5 + 0.5;
    float w2 = sin(dist * 14.0 - uTime * 2.5 + 1.3) * 0.5 + 0.5;
    float ripple = pow(w1 * w2, 4.0);

    // Постоянная яркость — без затухания
    float alpha = ripple;

    // Цвет — слегка голубоватый, как вода
    vec3 waterColor = uColor * vec3(0.6, 0.85, 1.0);
    gl_FragColor = vec4(waterColor, alpha);
  }
`;