
export const PRESET_ID = 5;

export const FRAGMENT_SHADER = /* glsl */`
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform int uPreset;
  uniform vec2 uVideoAspect;
  uniform vec2 uScreenAspect;
  varying vec2 vUv;

  // ============================================================
  // RETROWAVE — PIXEL ART / CRT
  // ============================================================

  const float PIXEL_SIZE = 3.0;
  const float COLOR_LEVELS = 6.0;

  const float SATURATION = 1.25;
  const float CONTRAST = 1.12;
  const float BRIGHTNESS = 1.03;

  const float DITHER_STRENGTH = 0.045;
  const float SCANLINE_STRENGTH = 0.07;

  const float PIXEL_BLEND = 1.0;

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

    return clamp(
      (uv - 0.5) * scale + 0.5,
      vec2(0.0),
      vec2(1.0)
    );
  }

  // Ordered 4x4 Bayer dithering
  float bayer4(vec2 p) {
    float x = mod(p.x, 4.0);
    float y = mod(p.y, 4.0);

    float value = 0.0;

    if (y < 1.0) {
      if (x < 1.0) value = 0.0;
      else if (x < 2.0) value = 8.0;
      else if (x < 3.0) value = 2.0;
      else value = 10.0;
    }
    else if (y < 2.0) {
      if (x < 1.0) value = 12.0;
      else if (x < 2.0) value = 4.0;
      else if (x < 3.0) value = 14.0;
      else value = 6.0;
    }
    else if (y < 3.0) {
      if (x < 1.0) value = 3.0;
      else if (x < 2.0) value = 11.0;
      else if (x < 3.0) value = 1.0;
      else value = 9.0;
    }
    else {
      if (x < 1.0) value = 15.0;
      else if (x < 2.0) value = 7.0;
      else if (x < 3.0) value = 13.0;
      else value = 5.0;
    }

    return value / 16.0 - 0.5;
  }

  // Pixel color quantization with dithering
  vec3 pixelArtColor(vec3 color, vec2 pixelCoord) {

    float dither = bayer4(pixelCoord) * DITHER_STRENGTH;

    color += dither;

    color = clamp(color, 0.0, 1.0);

    return floor(color * COLOR_LEVELS + 0.5)
           / COLOR_LEVELS;
  }

  void main() {

    vec2 screenUv = vUv;
    vec2 uv = coverUV(screenUv);

    if (uPreset == 0) {
      gl_FragColor = texture2D(uTexture, uv);
      return;
    }

    // Pixel grid
    vec2 grid = uVideoAspect / PIXEL_SIZE;

    vec2 pixelCoord = floor(uv * grid);

    // Center of pixel
    vec2 pixelUV = (pixelCoord + 0.5) / grid;

    pixelUV = clamp(
      pixelUV,
      vec2(0.0),
      vec2(1.0)
    );

    // Sample image
    vec3 color = texture2D(uTexture, pixelUV).rgb;

    // Contrast
    color = (color - 0.5) * CONTRAST + 0.5;

    // Saturation
    float luma = dot(
      color,
      vec3(0.299, 0.587, 0.114)
    );

    color = mix(
      vec3(luma),
      color,
      SATURATION
    );

    // Brightness
    color *= BRIGHTNESS;

    // Pixel art palette
    color = pixelArtColor(color, pixelCoord);

    // CRT scanlines
    float scanline = mod(floor(pixelCoord.y), 2.0);

    float scanlineEffect = mix(
      1.0,
      1.0 - SCANLINE_STRENGTH,
      scanline
    );

    color *= scanlineEffect;

    // Original image blend
    vec3 original = texture2D(uTexture, uv).rgb;

    vec3 result = mix(
      original,
      color,
      PIXEL_BLEND
    );

    gl_FragColor = vec4(
      clamp(result, 0.0, 1.0),
      1.0
    );
  }
`;
