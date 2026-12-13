// ============================================================
// [FILE: custom/assets/overlays/neonPulse.js]
// Неоновая пульсация — расходящиеся кольца яркого цвета.
// ============================================================

export const EFFECT_ID = 2;
export const PLANE_SIZE = 9;

export const FRAGMENT_SHADER = /* glsl */`
  uniform float uTime;
  uniform float uProgress;
  uniform vec3  uColor;
  varying vec2 vUv;

  void main() {
    if (uProgress < 0.001) discard;

    vec2 center = vec2(0.5);
    float dist = length(vUv - center);

    // Одно большое кольцо, расходящееся от центра
    float ringPos = fract(uTime * 0.4);       // 0..1, цикл
    float ring = smoothstep(0.05, 0.0, abs(dist - ringPos * 0.7));

    // Пульсация яркости
    float pulse = 0.6 + 0.4 * sin(uTime * 6.0);

    float falloff = smoothstep(0.7, 0.0, dist);
    float alpha = ring * falloff * pulse * uProgress;

    vec3 neon = uColor * vec3(0.2, 1.0, 1.5);
    gl_FragColor = vec4(neon, alpha);
  }
`;