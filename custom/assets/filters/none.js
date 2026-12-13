// ============================================================
// [FILE: custom/assets/filters/none.js]
// Без эффекта — только coverUV, чтобы видео не растягивалось.
// ============================================================

export const PRESET_ID = 0;

export const FRAGMENT_SHADER = /* glsl */`
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform vec2 uVideoAspect;
  uniform vec2 uScreenAspect;
  varying vec2 vUv;

  vec2 coverUV(vec2 uv) {
    float videoA = uVideoAspect.x / uVideoAspect.y;
    float screenA = uScreenAspect.x / uScreenAspect.y;
    vec2 scale = vec2(1.0);
    if (videoA > screenA) {
      scale.x = screenA / videoA;
    } else {
      scale.y = videoA / screenA;
    }
    return clamp((uv - 0.5) * scale + 0.5, vec2(0.0), vec2(1.0));
  }

  void main() {
    vec2 uv = coverUV(vUv);
    vec4 color = texture2D(uTexture, uv);
    gl_FragColor = vec4(color.rgb, 1.0);
  }
`;