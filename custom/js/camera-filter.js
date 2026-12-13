// ============================================================
// [FILE: custom/js/camera-filter.js]
// Данные фильтра камеры: пресеты + GLSL-шейдеры.
// Материал и меш создаёт app.js (createCameraFilter).
// Экспорты: PRESETS, VERTEX_SHADER, FRAGMENT_SHADER.
// initCameraFilter оставлен для обратной совместимости.
// ============================================================

import * as THREE from 'three';

export const PRESETS = {
  none:     0,
  sepia:    1,
  mono:     2,
  neonAsia: 3,
  mosaic:   4,   // витраж: кусочки разной формы, полупрозрачные
};

export const VERTEX_SHADER = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

export const FRAGMENT_SHADER = /* glsl */`
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform int uPreset;
  uniform vec2 uVideoAspect;
  uniform vec2 uScreenAspect;
  varying vec2 vUv;

  // ============================================================
  // ПАРАМЕТРЫ MOSAIC — крутите здесь
  // ============================================================
const float MOSAIC_CELLS_Y     = 36.0;   // плотность по вертикали
const float MOSAIC_GROUT_WIDTH = 0.08;   // толщина шва
const float MOSAIC_SATURATION  = 1.3;    // сильная насыщенность — стекло «цветное»
const float MOSAIC_BRIGHTNESS  = 1.0;    // чуть темнее оригинала — плотнее
const vec3  MOSAIC_GROUT_COLOR = vec3(0.04, 0.04, 0.05); // почти чёрный шов
const float MOSAIC_VARIATION   = 0.08;   // заметный разброс между кусочками
const float MOSAIC_OFFSET      = 0.9;    // рваная форма кусочков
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

    vec2 out_uv = (uv - 0.5) * scale + 0.5;
    return clamp(out_uv, vec2(0.0), vec2(1.0));
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec2 hash2(vec2 p) {
    return fract(sin(vec2(
      dot(p, vec2(127.1, 311.7)),
      dot(p, vec2(269.5, 183.3))
    )) * 43758.5453123);
  }

  vec3 applyNeonAsia(vec3 color, vec2 uv, float time) {
    vec3 shadows    = vec3(0.05, 0.25, 0.95);
    vec3 highlights = vec3(0.65, 0.15, 0.95);
    float luma = dot(color, vec3(0.299, 0.587, 0.114));

    vec3 toned = mix(shadows, highlights, smoothstep(0.15, 0.85, luma));
    color = mix(color, toned, 0.45);

    float gray = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(gray), color, 1.5);
    color = clamp((color - 0.5) * 1.2 + 0.5, 0.0, 1.0);

    float pulse = 0.5 + 0.5 * sin(time * 2.5);
    vec3 glow = max(color - 0.55, 0.0) * (1.5 + pulse * 0.8);
    color += glow * vec3(0.3, 0.6, 1.0);

    float wave1 = sin(uv.y * 12.0 + time * 1.8) * 0.5 + 0.5;
    float wave2 = sin(uv.x * 9.0 - time * 1.3) * 0.5 + 0.5;
    float waves = pow(wave1 * wave2, 6.0);
    vec3 waveColor = mix(vec3(0.1, 0.6, 1.0), vec3(0.8, 0.2, 1.0), wave1);
    color += waves * waveColor * (0.25 + 0.25 * pulse);

    float dist = distance(uv, vec2(0.5));
    float vignette = smoothstep(0.85, 0.35, dist);
    color *= mix(0.78, 1.0, vignette);

    return clamp(color, 0.0, 1.0);
  }

vec3 applyMosaic(vec3 originalColor, vec2 screenUv) {
  float screenA = uScreenAspect.x / uScreenAspect.y;
  float cellsX = MOSAIC_CELLS_Y * screenA;

  vec2 grid = screenUv * vec2(cellsX, MOSAIC_CELLS_Y);
  vec2 cell = floor(grid);

  float d1 = 8.0;
  float d2 = 8.0;
  vec2 bestCenter = vec2(0.0);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 neighbor = cell + vec2(float(x), float(y));
      vec2 offset = hash2(neighbor) * MOSAIC_OFFSET + (1.0 - MOSAIC_OFFSET) * 0.5;
      vec2 center = neighbor + offset;
      float d = length(grid - center);

      if (d < d1) {
        d2 = d1;
        d1 = d;
        bestCenter = center;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }

  float border = d2 - d1;
  float isGlass = smoothstep(0.0, MOSAIC_GROUT_WIDTH, border);

  // Цвет стекла — из ЦЕНТРА ячейки в исходном изображении.
  // Возвращаем центр обратно в UV-пространство через coverUV.
  vec2 centerGrid = bestCenter / vec2(cellsX, MOSAIC_CELLS_Y);
  vec2 centerUV = coverUV(centerGrid);
  vec3 cellColor = texture2D(uTexture, centerUV).rgb;

  // Насыщенность и яркость
  float luma = dot(cellColor, vec3(0.299, 0.587, 0.114));
  cellColor = mix(vec3(luma), cellColor, MOSAIC_SATURATION);
  cellColor = clamp(cellColor * MOSAIC_BRIGHTNESS, 0.0, 1.0);

  // Вариация яркости между кусочками
  float variation = hash(cell) * MOSAIC_VARIATION - MOSAIC_VARIATION * 0.5;
  cellColor *= (1.0 + variation);

  vec3 result = mix(MOSAIC_GROUT_COLOR, cellColor, isGlass);
  return result;
}

  void main() {
    vec2 screenUv = vUv;
    vec2 uv = coverUV(screenUv);
    vec4 color = texture2D(uTexture, uv);
    vec3 original = color.rgb;

    if (uPreset == 1) {
      float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      color.rgb = vec3(gray * 1.07 + 0.05, gray * 0.95, gray * 0.75);
    } else if (uPreset == 2) {
      float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      color.rgb = vec3(clamp((gray - 0.5) * 1.2 + 0.5, 0.0, 1.0));
    } else if (uPreset == 3) {
      color.rgb = applyNeonAsia(color.rgb, screenUv, uTime);
    } else if (uPreset == 4) {
      color.rgb = applyMosaic(original, screenUv);
    }

    if (uPreset == 1 || uPreset == 2) {
      float dist = distance(screenUv, vec2(0.5));
      float vignette = smoothstep(0.8, 0.4, dist);
      color.rgb *= mix(0.7, 1.0, vignette);
    }

    gl_FragColor = vec4(color.rgb, 1.0);
  }
`;

// ============================================================
// Обратная совместимость: старый initCameraFilter.
// app.js его больше не использует, но если где-то остался
// вызов — он продолжит работать.
// ============================================================
export function initCameraFilter({ scene, videoTexture, video, container, preset = 'none' }) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTexture:     { value: videoTexture },
      uTime:        { value: 0 },
      uPreset:      { value: PRESETS[preset] ?? 0 },
      uVideoAspect: { value: new THREE.Vector2(1, 1) },
      uScreenAspect:{ value: new THREE.Vector2(1, 1) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  scene.add(mesh);

  function updateAspects() {
    const vw = video?.videoWidth || 1;
    const vh = video?.videoHeight || 1;
    const cw = container.clientWidth || 1;
    const ch = container.clientHeight || 1;
    material.uniforms.uVideoAspect.value.set(vw, vh);
    material.uniforms.uScreenAspect.value.set(cw, ch);
  }
  updateAspects();

  const ro = new ResizeObserver(updateAspects);
  ro.observe(container);

  if (video) {
    video.addEventListener('loadedmetadata', updateAspects);
  }

  return {
    mesh,
    material,
    setPreset(name) {
      material.uniforms.uPreset.value = PRESETS[name] ?? 0;
    },
    getPreset() {
      const v = material.uniforms.uPreset.value;
      return Object.keys(PRESETS).find(k => PRESETS[k] === v) ?? 'none';
    },
    update(delta) {
      material.uniforms.uTime.value += delta;
    },
    dispose() {
      ro.disconnect();
      if (video) video.removeEventListener('loadedmetadata', updateAspects);
      scene.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}