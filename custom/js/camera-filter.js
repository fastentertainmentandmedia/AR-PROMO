// ============================================================
// [FILE: custom/js/camera-filter.js]
// Фильтр на видео камеры с корректным object-fit: cover.
// Не затрагивает 3D-модель и HTML-оверлей.
// ============================================================

import * as THREE from 'three';

const PRESETS = {
  none:  0,
  sepia: 1,
  mono:  2,
  warm:  3,
  cool:  4,
};

const VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */`
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform int uPreset;
  uniform vec2 uVideoAspect;   // videoWidth / videoHeight
  uniform vec2 uScreenAspect;  // canvasWidth / canvasHeight
  varying vec2 vUv;

  // UV-коррекция под object-fit: cover
  vec2 coverUV(vec2 uv) {
    float videoA = uVideoAspect.x / uVideoAspect.y;
    float screenA = uScreenAspect.x / uScreenAspect.y;
    vec2 scale = vec2(1.0);

    if (videoA > screenA) {
      // видео шире экрана — обрезаем по бокам
      scale.x = screenA / videoA;
    } else {
      // видео выше экрана — обрезаем сверху/снизу
      scale.y = videoA / screenA;
    }

    // центрируем
    return (uv - 0.5) * scale + 0.5;
  }

  void main() {
    vec2 uv = coverUV(vUv);
    vec4 color = texture2D(uTexture, uv);

    if (uPreset == 1) {
      float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      color.rgb = vec3(gray * 1.07 + 0.05, gray * 0.95, gray * 0.75);
    } else if (uPreset == 2) {
      float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      color.rgb = vec3(clamp((gray - 0.5) * 1.2 + 0.5, 0.0, 1.0));
    } else if (uPreset == 3) {
      color.rgb *= vec3(1.05, 1.0, 0.88);
      color.rgb = pow(color.rgb, vec3(1.1, 1.05, 1.0));
    } else if (uPreset == 4) {
      color.rgb *= vec3(0.92, 0.98, 1.08);
      color.rgb = pow(color.rgb, vec3(1.0, 1.05, 1.1));
    }

    if (uPreset != 0) {
      float dist = distance(vUv, vec2(0.5));
      float vignette = smoothstep(0.8, 0.4, dist);
      color.rgb *= mix(0.7, 1.0, vignette);
    }

    gl_FragColor = color;
  }
`;

export function initCameraFilter({ scene, videoTexture, video, container, preset = 'warm' }) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTexture:     { value: videoTexture },
      uTime:        { value: 0 },
      uPreset:      { value: PRESETS[preset] ?? 0 },
      uVideoAspect: { value: new THREE.Vector2(1, 1) },
      uScreenAspect:{ value: new THREE.Vector2(1, 1) },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  scene.add(mesh);

  // Обновляем аспекты: при старте, при resize, при изменении размеров видео
  function updateAspects() {
    const vw = video?.videoWidth || 1;
    const vh = video?.videoHeight || 1;
    const cw = container.clientWidth || 1;
    const ch = container.clientHeight || 1;
    material.uniforms.uVideoAspect.value.set(vw, vh);
    material.uniforms.uScreenAspect.value.set(cw, ch);
  }
  updateAspects();

  // resize контейнера
  const ro = new ResizeObserver(updateAspects);
  ro.observe(container);

  // loadedmetadata видео (когда videoWidth/videoHeight станут известны)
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