export const PRESET_ID = 4;

export const FRAGMENT_SHADER = /* glsl */`
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform int uPreset;
  uniform vec2 uVideoAspect;
  uniform vec2 uScreenAspect;
  varying vec2 vUv;

  const float MOSAIC_CELLS_Y     = 36.0;
  const float MOSAIC_GROUT_WIDTH = 0.08;
  const float MOSAIC_SATURATION  = 1.3;
  const float MOSAIC_BRIGHTNESS  = 1.0;
  const vec3  MOSAIC_GROUT_COLOR = vec3(0.04, 0.04, 0.05);
  const float MOSAIC_VARIATION   = 0.08;
  const float MOSAIC_OFFSET      = 0.9;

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

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec2 hash2(vec2 p) {
    return fract(sin(vec2(
      dot(p, vec2(127.1, 311.7)),
      dot(p, vec2(269.5, 183.3))
    )) * 43758.5453123);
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

    vec2 centerGrid = bestCenter / vec2(cellsX, MOSAIC_CELLS_Y);
    vec2 centerUV = coverUV(centerGrid);
    vec3 cellColor = texture2D(uTexture, centerUV).rgb;

    float luma = dot(cellColor, vec3(0.299, 0.587, 0.114));
    cellColor = mix(vec3(luma), cellColor, MOSAIC_SATURATION);
    cellColor = clamp(cellColor * MOSAIC_BRIGHTNESS, 0.0, 1.0);

    float variation = hash(cell) * MOSAIC_VARIATION - MOSAIC_VARIATION * 0.5;
    cellColor *= (1.0 + variation);

    return mix(MOSAIC_GROUT_COLOR, cellColor, isGlass);
  }

  void main() {
    vec2 screenUv = vUv;
    vec2 uv = coverUV(screenUv);
    vec4 color = texture2D(uTexture, uv);

    if (uPreset == 0) {
      gl_FragColor = vec4(color.rgb, 1.0);
      return;
    }

    color.rgb = applyMosaic(color.rgb, screenUv);
    gl_FragColor = vec4(color.rgb, 1.0);
  }
`;