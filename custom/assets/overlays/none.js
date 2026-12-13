// ============================================================
// [FILE: custom/assets/overlays/none.js]
// Заглушка: эффект отсутствует.
// ============================================================

export const EFFECT_ID = 0;
export const PLANE_SIZE = 1.0;

export const FRAGMENT_SHADER = /* glsl */`
  uniform float uProgress;
  varying vec2 vUv;
  void main() {
    // Ничего не рисуем
    discard;
  }
`;