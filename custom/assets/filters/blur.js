export const PRESET_ID = 5;

export const FRAGMENT_SHADER = /* glsl */`
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform int uPreset;
  uniform vec2 uVideoAspect;
  uniform vec2 uScreenAspect;
  varying vec2 vUv;

  // ============================================================
  // ПАРАМЕТРЫ BLUR — крутите здесь
  // ============================================================
  const float BLUR_RADIUS     = 4.0;   // радиус размытия в пикселях UV (больше = сильнее)
  const float BLUR_STRENGTH   = 1.0;   // 0.0 — без размытия, 1.0 — полное
  const int   BLUR_SAMPLES    = 9;     // количество сэмплов (3, 5, 9, 13). Больше = качественнее, но дороже
  const float BLUR_VIGNETTE   = 0.0;   // 0.0 — без виньетки, 1.0 — сильная виньетка
  const float BLUR_BRIGHTNESS = 1.0;   // яркость после размытия
  const float BLUR_SATURATION = 1.0;   // насыщенность после размытия
  // ============================================================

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

  // Простое размытие: усреднение по сетке сэмплов вокруг точки.
  // Работает в UV-пространстве текстуры (после coverUV).
  vec3 blurSample(vec2 uv, vec2 texel) {
    vec3 sum = vec3(0.0);
    float total = 0.0;

    // Диагональное расположение сэмплов (крест + углы)
    // для более гладкого результата, чем чистый box.
    for (int i = 0; i < 13; i++) {
      if (i >= BLUR_SAMPLES) break;

      // Псевдослучайное, но детерминированное смещение
      float fi = float(i);
      float angle = fi * 2.399963; // золотое сечение, радианы
      float radius = sqrt((fi + 0.5) / float(BLUR_SAMPLES));

      vec2 offset = vec2(cos(angle), sin(angle)) * radius * BLUR_RADIUS * texel;

      sum += texture2D(uTexture, clamp(uv + offset, vec2(0.0), vec2(1.0))).rgb;
      total += 1.0;
    }

    return sum / max(total, 1.0);
  }

  void main() {
    vec2 screenUv = vUv;
    vec2 uv = coverUV(screenUv);
    vec4 color = texture2D(uTexture, uv);

    if (uPreset == 0) {
      gl_FragColor = vec4(color.rgb, 1.0);
      return;
    }

    // Размер текселя в UV-пространстве
    vec2 texel = vec2(1.0) / max(uVideoAspect, vec2(1.0));

    vec3 blurred = blurSample(uv, texel);
    vec3 original = color.rgb;

    // Смешиваем размытие с оригиналом по силе
    vec3 result = mix(original, blurred, BLUR_STRENGTH);

    // Яркость и насыщенность
    result *= BLUR_BRIGHTNESS;
    float luma = dot(result, vec3(0.299, 0.587, 0.114));
    result = mix(vec3(luma), result, BLUR_SATURATION);

    // Виньетка (опционально)
    if (BLUR_VIGNETTE > 0.0) {
      float dist = distance(screenUv, vec2(0.5));
      float vignette = smoothstep(0.85, 0.35, dist);
      result *= mix(1.0 - BLUR_VIGNETTE, 1.0, vignette);
    }

    gl_FragColor = vec4(clamp(result, 0.0, 1.0), 1.0);
  }
`;