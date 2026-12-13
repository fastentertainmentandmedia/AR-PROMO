export const PRESET_ID = 1;

export const FRAGMENT_SHADER = /* glsl */`
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform int uPreset;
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

    // uPreset == 0 → фильтр не активен, чистое видео
    if (uPreset == 0) {
      gl_FragColor = vec4(color.rgb, 1.0);
      return;
    }

    float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    color.rgb = vec3(gray * 1.07 + 0.05, gray * 0.95, gray * 0.75);

    float dist = distance(vUv, vec2(0.5));
    float vignette = smoothstep(0.8, 0.4, dist);
    color.rgb *= mix(0.7, 1.0, vignette);

    gl_FragColor = vec4(color.rgb, 1.0);
  }
`;