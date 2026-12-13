// ============================================================
// [FILE: common/js/app.js]
// Точка входа. Загружает конфиг, инициализирует MindAR,
// подключает носитель контента, кнопку затвора, аналитику.
// Фильтр камеры, 3D-модель, анимация модели и плоскостной эффект —
// опциональные модули из custom/.
// ============================================================

import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';

import { CAFE_CONFIG } from '../../custom/js/config.js';
import { initContent } from '../../custom/js/content-carousel.js';
import { initCameraControls } from './camera-controls.js';
import { initIntroModal } from './intro-modal.js';
import { setCounterId, setClient, getClient, trackGoal } from './analytics.js';

const LERP_FACTOR = 0.08;

async function loadAppConfig() {
  try {
    const res = await fetch('./config.json', { cache: 'no-store' });
    return await res.json();
  } catch (e) {
    console.warn('[app] config.json не загружен', e);
    return {};
  }
}

function syncGoatCounterEndpoint(appCfg) {
  if (!appCfg.goatcounterUrl) return;

  const tag = document.querySelector('script[data-goatcounter]');
  const tagEndpoint = tag?.dataset.goatcounter;

  if (!tagEndpoint) {
    console.warn('[app] на теге count.js нет data-goatcounter — использую config.json');
    window.goatcounter = window.goatcounter || {};
    window.goatcounter.endpoint = appCfg.goatcounterUrl;
    return;
  }

  if (tagEndpoint !== appCfg.goatcounterUrl) {
    console.warn(
      '[app] endpoint GoatCounter рассинхронизирован:\n' +
      '  data-goatcounter: ' + tagEndpoint + '\n' +
      '  config.json:      ' + appCfg.goatcounterUrl
    );
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const appCfg = await loadAppConfig();

  if (appCfg.yandexMetrikaId) setCounterId(appCfg.yandexMetrikaId);
  syncGoatCounterEndpoint(appCfg);
  const client = getClient();
  if (client !== 'direct') setClient(client);

  initIntroModal({
    skip: CAFE_CONFIG.skipIntro === true,
    onClose: () => trackGoal('intro_close'),
  });

  const container = document.getElementById('ar-container');
  const overlay = document.getElementById('ar-overlay');
  const scanHint = document.getElementById('scanHint');
  const shutterBtn = document.getElementById('shutterBtn');
  const snapshotCanvas = document.getElementById('snapshotCanvas');

  const mindarThree = new MindARThree({
    container,
    imageTargetSrc: CAFE_CONFIG.targetSrc,
    filterMinCF: 0.0001,
    filterBeta: 0.01,
    uiScanning: 'no',
    uiLoading: 'no',
    uiError: 'no',
  });

  const { renderer, scene, camera } = mindarThree;
  const anchor = mindarThree.addAnchor(0);

  const clock = new THREE.Clock();

  // === Флаги опциональных модулей ===
  const HAS_MODEL   = !!CAFE_CONFIG.model;
  const HAS_MODEL_ANIM =
    HAS_MODEL &&
    !!CAFE_CONFIG.model.animation &&
    CAFE_CONFIG.model.animation !== 'none';
  const HAS_FILTER  =
    !!CAFE_CONFIG.filter &&
    !!CAFE_CONFIG.filter.preset &&
    CAFE_CONFIG.filter.preset !== 'none';
  const HAS_OVERLAY =
    !!CAFE_CONFIG.overlay &&
    !!CAFE_CONFIG.overlay.effect &&
    CAFE_CONFIG.overlay.effect !== 'none';

  // === Состояние модели ===
  let mixer = null;
  let model = null;
  let bounce = 0;
  let offsetX = HAS_MODEL ? CAFE_CONFIG.model.offset.x : 0;
  let offsetY = HAS_MODEL ? CAFE_CONFIG.model.offset.y : 0;

  // === Состояние анимации модели ===
  let modelAnimation = null;

  // === Состояние фильтра ===
  let cameraFilter = null;

  // === Состояние плоскостного эффекта ===
  let overlayEffect = null;

  // === Загрузка модели (опционально) ===
  if (HAS_MODEL) {
    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js'),
    ]);

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    let gestureActive = false;
    let startX = 0, startY = 0, startOffsetX = 0, startOffsetY = 0;

    function hitModel(clientX, clientY) {
      if (!model || !model.visible) return false;
      const rect = container.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObject(model, true).length > 0;
    }

    container.addEventListener('pointerdown', (event) => {
      if (!model || !model.visible) return;
      if (!hitModel(event.clientX, event.clientY)) return;
      gestureActive = true;
      startX = event.clientX;
      startY = event.clientY;
      startOffsetX = offsetX;
      startOffsetY = offsetY;
    });

    window.addEventListener('pointermove', (event) => {
      if (!gestureActive) return;
      const rect = container.getBoundingClientRect();
      offsetX = startOffsetX + (event.clientX - startX) / rect.width * 2;
      offsetY = startOffsetY - (event.clientY - startY) / rect.height * 2;
    });

    window.addEventListener('pointerup', () => { gestureActive = false; });

    loader.load(
      CAFE_CONFIG.model.path,
      (gltf) => {
        model = gltf.scene;
        model.scale.setScalar(CAFE_CONFIG.model.scale);
        model.rotation.set(
          CAFE_CONFIG.model.rotation.x,
          CAFE_CONFIG.model.rotation.y,
          CAFE_CONFIG.model.rotation.z
        );
        model.visible = false;
        scene.add(model);

        if (gltf.animations?.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(gltf.animations[0]).play();
        }

        window.__AR_MODEL__ = model;
        window.__AR_MODEL_STATE__ = {
          offsetX, offsetY,
          screenPos: CAFE_CONFIG.model.screenPos,
          applyOffsets: (x, y) => { offsetX = x; offsetY = y; },
        };
      },
      undefined,
      (err) => console.error('[app] модель не загружена:', err)
    );
  }

  // === Анимация модели (опционально) ===
  if (HAS_MODEL_ANIM) {
    try {
      const { createModelAnimation } = await import('./model-animation.js');
      const animName = CAFE_CONFIG.model.animation;

      let animationModule = null;
      try {
        animationModule = await import(`../../custom/assets/animations/${animName}.js`);
      } catch (err) {
        console.warn(
          `[app] анимация "${animName}" не найдена в custom/assets/animations/, ` +
          `модель будет статичной`, err
        );
      }

      // Модель может ещё не загрузиться — ждём window.__AR_MODEL__
      const waitModel = () => new Promise((resolve) => {
        if (window.__AR_MODEL__) return resolve(window.__AR_MODEL__);
        const t = setInterval(() => {
          if (window.__AR_MODEL__) {
            clearInterval(t);
            resolve(window.__AR_MODEL__);
          }
        }, 50);
      });

      const readyModel = await waitModel();

      modelAnimation = createModelAnimation({
        model: readyModel,
        animationModule,
        enabled: false,   // активируется в onTargetFound
      });

      window.__AR_MODEL_ANIMATION__ = modelAnimation;
    } catch (e) {
      console.error('[app] анимация модели не подключена:', e);
    }
  }
  // ==================================

  // === Плоскостной эффект от метки (опционально) ===
  if (HAS_OVERLAY) {
    try {
      const { createOverlayEffect } = await import('./overlay-effects.js');
      const effectName = CAFE_CONFIG.overlay.effect;

      let effectModule = null;
      try {
        effectModule = await import(`../../custom/assets/overlays/${effectName}.js`);
      } catch (err) {
        console.warn(
          `[app] эффект "${effectName}" не найден в custom/assets/overlays/, ` +
          `использую fallback (ничего не рисуется)`, err
        );
      }

      overlayEffect = createOverlayEffect({
        parent: anchor.group,
        effectModule,
        startVisible: false,
      });

      if (CAFE_CONFIG.overlay.color) {
        overlayEffect.material.uniforms.uColor.value.set(CAFE_CONFIG.overlay.color);
      }

      window.__AR_OVERLAY_EFFECT__ = overlayEffect;
    } catch (e) {
      console.error('[app] плоскостной эффект не подключён:', e);
    }
  }
  // ============================================

  let contentActivated = false;
  let contentApi = null;

  const tempVec = new THREE.Vector3();
  let smoothX = null, smoothY = null;

  function updateOverlayPosition() {
    if (!contentApi) return;
    if (contentActivated) {
      overlay.hidden = false;
      contentApi.reposition?.();
      return;
    }
    if (!anchor.group.visible) {
      overlay.hidden = true;
      smoothX = null;
      smoothY = null;
      return;
    }
    overlay.hidden = false;
    anchor.group.getWorldPosition(tempVec);
    tempVec.project(camera);
    const w = container.clientWidth;
    const h = container.clientHeight;
    const targetX = (tempVec.x * 0.5 + 0.5) * w;
    const targetY = (-tempVec.y * 0.5 + 0.5) * h;
    if (smoothX === null) { smoothX = targetX; smoothY = targetY; }
    else {
      smoothX += (targetX - smoothX) * LERP_FACTOR;
      smoothY += (targetY - smoothY) * LERP_FACTOR;
    }
    contentApi.setScreenPosition(smoothX, smoothY);
  }

  function updateModelPosition() {
    if (!model || !model.visible) return;
    const pos = new THREE.Vector3(
      CAFE_CONFIG.model.screenPos.x + offsetX,
      CAFE_CONFIG.model.screenPos.y + offsetY,
      CAFE_CONFIG.model.screenPos.z
    );
    model.position.copy(pos).unproject(camera);
    if (bounce > 0) {
      bounce = Math.max(0, bounce - 0.03);
      model.position.y += Math.sin(bounce * Math.PI) * 0.15;
    }
    // Сообщаем фабрике анимации актуальную базовую позицию
    modelAnimation?.setBasePosition(model.position);
  }

  anchor.onTargetFound = () => {
    if (!contentActivated) {
      contentActivated = true;
      const cx = container.clientWidth / 2;
      const cy = container.clientHeight / 2;
      contentApi?.setFixedPosition(cx, cy);
      if (model) model.visible = true;
      shutterBtn.hidden = false;
      cameraFilter?.activate();
      modelAnimation?.activate();
      trackGoal('target_activated');
    }
    overlayEffect?.activate();
    overlay.hidden = false;
    anchor.group.visible = true;
    scanHint.hidden = true;
  };

  anchor.onTargetLost = () => {
    anchor.group.visible = false;
    overlayEffect?.deactivate();
    // modelAnimation?.deactivate(); // раскомментировать, если нужно останавливать анимацию при потере метки
    // cameraFilter?.deactivate();
  };

  contentApi = initContent({
    overlay,
    config: CAFE_CONFIG,
    trackGoal,
  });

  initCameraControls({
    renderer, scene, camera, container,
    button: shutterBtn,
    snapshotCanvas,
    onSnapshot: () => trackGoal('photo_taken'),
  });

  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const dir = new THREE.DirectionalLight(0xffffff, 1.5);
  dir.position.set(1, 2, 1);
  scene.add(dir);
  const back = new THREE.DirectionalLight(0xffffff, 0.6);
  back.position.set(-1, 1, -1);
  scene.add(back);

  function fitVideoTexture(texture, video, el) {
    if (!video.videoWidth || !video.videoHeight) return;
    const va = video.videoWidth / video.videoHeight;
    const sa = el.clientWidth / el.clientHeight;
    if (va > sa) {
      const s = sa / va;
      texture.repeat.set(s, 1);
      texture.offset.set((1 - s) / 2, 0);
    } else {
      const s = va / sa;
      texture.repeat.set(1, s);
      texture.offset.set(0, (1 - s) / 2);
    }
    texture.needsUpdate = true;
  }

  async function startAR() {
    try {
      await mindarThree.start();
      const video = mindarThree.video;
      video.muted = true;
      video.playsInline = true;
      if (video.paused) await video.play().catch(() => {});
      if (!video.videoWidth) {
        await new Promise(r => video.addEventListener('loadedmetadata', r, { once: true }));
      }
      const videoTexture = new THREE.VideoTexture(video);
      videoTexture.minFilter = THREE.LinearFilter;
      videoTexture.magFilter = THREE.LinearFilter;
      fitVideoTexture(videoTexture, video, container);

      // === Фильтр камеры (опционально) ===
      if (HAS_FILTER) {
        try {
          const { createCameraFilter } = await import('./camera-filters.js');

          let filterModule = null;
          const preset = CAFE_CONFIG.filter.preset;
          try {
            filterModule = await import(`../../custom/assets/filters/${preset}.js`);
          } catch (err) {
            console.warn(
              `[app] фильтр "${preset}" не найден в custom/assets/filters/, ` +
              `использую fallback (чистое видео с coverUV)`, err
            );
          }

          cameraFilter = createCameraFilter({
            scene,
            videoTexture,
            video,
            container,
            preset,
            filterModule,
            presetIdle: 'none',
          });
          window.__AR_CAMERA_FILTER__ = cameraFilter;
        } catch (e) {
          console.error('[app] фильтр камеры не подключён:', e);
          scene.background = videoTexture;
        }
      } else {
        scene.background = videoTexture;
      }
      // ====================================

      scanHint.hidden = false;

      setTimeout(() => {
        renderer.setSize(container.clientWidth, container.clientHeight, false);
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        fitVideoTexture(videoTexture, video, container);
      }, 300);

      window.addEventListener('resize', () => {
        fitVideoTexture(videoTexture, video, container);
      });

      renderer.setAnimationLoop(() => {
        const delta = clock.getDelta();
        if (cameraFilter) cameraFilter.update(delta);
        if (overlayEffect) overlayEffect.update(delta);
        if (mixer) mixer.update(delta);
        updateModelPosition();
        if (modelAnimation) modelAnimation.update(delta);
        renderer.render(scene, camera);
        updateOverlayPosition();
      });
    } catch (e) {
      console.error(e);
      alert('Не удалось запустить камеру. Проверьте HTTPS и разрешение.');
    }
  }

  startAR();
});