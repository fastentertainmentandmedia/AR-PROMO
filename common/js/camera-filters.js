// ============================================================
// [FILE: common/js/camera-filters.js]
// Универсальная фабрика фильтра камеры.
// Создаёт плоскость с ShaderMaterial поверх videoTexture.
// Конкретный визуальный эффект приходит из custom/assets/filters/*.js:
// каждый файл экспортирует { PRESET_ID, FRAGMENT_SHADER }.
//
// Возвращает API: { setPreset, getPreset, activate, deactivate, update, dispose }.
// ============================================================

import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

// Универсальный «шаблон» фрагментного шейдера — используется как fallback,
// если custom-фильтр не смог загрузиться. Даёт чистое видео без эффектов,
// но с корректным coverUV.
const FALLBACK_FRAGMENT = /* glsl */`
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

export function createCameraFilter({
  scene, videoTexture, video, container,
  preset,            // имя пресета из config, напр. 'neonAsia'
  filterModule,      // модуль из custom/assets/filters/*.js: { PRESET_ID, FRAGMENT_SHADER }
  presetIdle = 'none',
}) {
  const fragmentShader = filterModule?.FRAGMENT_SHADER || FALLBACK_FRAGMENT;
  const presetActiveId = filterModule?.PRESET_ID ?? 1;
  const presetIdleId = presetIdle === 'none' ? 0 : presetActiveId;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTexture:     { value: videoTexture },
      uTime:        { value: 0 },
      uPreset:      { value: presetIdleId },
      uVideoAspect: { value: new THREE.Vector2(1, 1) },
      uScreenAspect:{ value: new THREE.Vector2(1, 1) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  scene.add(mesh);

  function updateAspects() {
    const vw = video?.videoWidth || 1;
    const vh = video?.videoHeight || 1;
    const cw = container?.clientWidth || window.innerWidth || 1;
    const ch = container?.clientHeight || window.innerHeight || 1;
    material.uniforms.uVideoAspect.value.set(vw, vh);
    material.uniforms.uScreenAspect.value.set(cw, ch);
  }
  updateAspects();

  const ro = new ResizeObserver(updateAspects);
  if (container) ro.observe(container);
  if (video) video.addEventListener('loadedmetadata', updateAspects);

  return {
    mesh,
    material,
    presetName: preset,
    setPresetActive() {
      material.uniforms.uPreset.value = presetActiveId;
    },
    setPresetIdle() {
      material.uniforms.uPreset.value = presetIdleId;
    },
    getPreset() {
      return material.uniforms.uPreset.value === presetActiveId ? preset : presetIdle;
    },
    activate() {
      material.uniforms.uPreset.value = presetActiveId;
    },
    deactivate() {
      material.uniforms.uPreset.value = presetIdleId;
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