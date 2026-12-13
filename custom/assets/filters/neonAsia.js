export const PRESET_ID = 3;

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

  void main() {
    vec2 uv = coverUV(vUv);
    vec4 color = texture2D(uTexture, uv);

    if (uPreset == 0) {
      gl_FragColor = vec4(color.rgb, 1.0);
      return;
    }

    color.rgb = applyNeonAsia(color.rgb, vUv, uTime);
    gl_FragColor = vec4(color.rgb, 1.0);
  }
`;