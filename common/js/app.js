// ============================================================
// [FILE: common/js/app.js]
// Точка входа. Загружает конфиг, инициализирует MindAR,
// подключает носитель контента, кнопку затвора, аналитику.
// Фильтр камеры, модели/картинки, анимации, плоскостной эффект
// и карусель — опциональные модули из custom/.
// ============================================================

import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';

import { CAFE_CONFIG } from '../../custom/js/config.js';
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
  const cameraSwitchBtn = document.getElementById('cameraSwitchBtn');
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

  // ============================================================
  // CAMERA / WEBGL DEBUG
  // Включено постоянно на время диагностики.
  // В консоли доступны window.__AR_DEBUG__.logCameraState()
  // и window.__AR_DEBUG__.logRenderState().
  // ============================================================
  let debugVideo = null;
  let activeVideo = null;
  let debugVideoTexture = null;
  let debugLastStreamId = null;
  let debugRenderFrames = 0;
  let debugLastVideoTime = -1;
  let debugLastRenderLog = 0;

  function getVideoDebugState(video = debugVideo) {
    const stream = video?.srcObject ?? null;
    const tracks = stream?.getVideoTracks?.() ?? [];

    return {
      video,
      streamId: stream?.id ?? null,
      streamActive: stream?.active ?? null,
      readyState: video?.readyState ?? null,
      videoWidth: video?.videoWidth ?? null,
      videoHeight: video?.videoHeight ?? null,
      paused: video?.paused ?? null,
      ended: video?.ended ?? null,
      currentTime: Number.isFinite(video?.currentTime)
        ? Number(video.currentTime.toFixed(3))
        : null,
      textureImageIsVideo: debugVideoTexture
        ? debugVideoTexture.image === video
        : null,
      textureVersion: debugVideoTexture?.version ?? null,
      textureImage: debugVideoTexture?.image ?? null,
      tracks: tracks.map(track => ({
        label: track.label,
        enabled: track.enabled,
        muted: track.muted,
        readyState: track.readyState,
        settings: track.getSettings?.() ?? {}
      }))
    };
  }

  function logCameraState(label) {
    console.group(`[AR DEBUG] ${label}`);
    console.log(getVideoDebugState());
    console.groupEnd();
  }

  function logRenderState(label = 'render state') {
    const gl = renderer.getContext();
    console.group(`[AR DEBUG] ${label}`);
    console.log({
      renderFrames: debugRenderFrames,
      videoCurrentTime: debugVideo?.currentTime ?? null,
      videoTimeAdvancing: debugVideo
        ? debugVideo.currentTime !== debugLastVideoTime
        : null,
      textureImageIsCurrentVideo: debugVideoTexture
        ? debugVideoTexture.image === debugVideo
        : null,
      textureVersion: debugVideoTexture?.version ?? null,
      canvasWidth: renderer.domElement.width,
      canvasHeight: renderer.domElement.height,
      canvasClientWidth: renderer.domElement.clientWidth,
      canvasClientHeight: renderer.domElement.clientHeight,
      webglContextLost: gl?.isContextLost?.() ?? null,
      sceneBackground: scene.background?.type ?? scene.background,
      filterActive: !!cameraFilter
    });
    console.groupEnd();
  }

  window.__AR_DEBUG__ = {
    logCameraState,
    logRenderState,
    getVideoDebugState
  };

  renderer.domElement.addEventListener('webglcontextlost', event => {
    console.error('[AR DEBUG] WebGL context LOST', event);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    console.warn('[AR DEBUG] WebGL context RESTORED');
  });


  const clock = new THREE.Clock();

  // === Флаги опциональных модулей ===
  const modelsConfig = Array.isArray(CAFE_CONFIG.models)
    ? CAFE_CONFIG.models
    : (CAFE_CONFIG.model ? [CAFE_CONFIG.model] : []);
  const HAS_MODELS = modelsConfig.length > 0;

  const HAS_FILTER =
    !!CAFE_CONFIG.filter &&
    !!CAFE_CONFIG.filter.preset &&
    CAFE_CONFIG.filter.preset !== 'none';
  const HAS_OVERLAY =
    !!CAFE_CONFIG.overlay &&
    !!CAFE_CONFIG.overlay.effect &&
    CAFE_CONFIG.overlay.effect !== 'none';

  const HAS_CAROUSEL = CAFE_CONFIG.carousel !== false;

  const TRANSPARENT_CANVAS = CAFE_CONFIG.renderer?.transparent === true;

  // === Инстансы моделей/картинок ===
  const modelInstances = [];

  // === Состояние фильтра ===
  let cameraFilter = null;
  let videoTexture = null;

  // === Состояние плоскостного эффекта ===
  let overlayEffect = null;

  // === Загрузка моделей / картинок (опционально, массив) ===
  if (HAS_MODELS) {
    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js'),
    ]);

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    const gltfCache = new Map();
    const textureCache = new Map();

    function loadGltf(path) {
      if (gltfCache.has(path)) return gltfCache.get(path);
      const promise = new Promise((resolve, reject) => {
        gltfLoader.load(path, resolve, undefined, reject);
      });
      gltfCache.set(path, promise);
      return promise;
    }

    function loadTexture(path) {
      if (textureCache.has(path)) return textureCache.get(path);
      const promise = new Promise((resolve, reject) => {
        new THREE.TextureLoader().load(path, resolve, undefined, reject);
      });
      textureCache.set(path, promise);
      return promise;
    }

    for (const cfg of modelsConfig) {
      const type = cfg.type === 'image' ? 'image' : 'model';
      const placement = cfg.placement === 'screen' ? 'screen' : 'anchor';
      const scale = cfg.scale ?? 1;
      const rotation = cfg.rotation ?? { x: 0, y: 0, z: 0 };
      const offset = cfg.offset ?? { x: 0, y: 0 };

      let object = null;
      let mixer = null;

      try {
        if (type === 'model') {
          const gltf = await loadGltf(cfg.path);
          const existing = modelInstances.find(
            m => m.type === 'model' && m.config.path === cfg.path
          );
          if (existing) {
            object = existing.object.clone(true);
          } else {
            object = gltf.scene;
            object.scale.setScalar(scale);
            object.rotation.set(rotation.x, rotation.y, rotation.z);
          }
          if (gltf.animations?.length > 0 && !existing) {
            mixer = new THREE.AnimationMixer(object);
            mixer.clipAction(gltf.animations[0]).play();
          }
        } else {
          // image: плоскость с текстурой
          const texture = await loadTexture(cfg.path);
          if (texture.colorSpace !== undefined) {
            texture.colorSpace = THREE.SRGBColorSpace;
          } else if ('encoding' in texture) {
            texture.encoding = THREE.sRGBEncoding; // fallback для старых версий
          }
          const img = texture.image;
          const aspect = (img?.width && img?.height) ? (img.width / img.height) : 1;
          const baseSize = 0.5; // размер по большей стороне в единицах MindAR
          const w = aspect >= 1 ? baseSize : baseSize * aspect;
          const h = aspect >= 1 ? baseSize / aspect : baseSize;
          const geo = new THREE.PlaneGeometry(w, h);
          const mat = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            side: THREE.DoubleSide,
            depthTest: true,
            depthWrite: false,
          });
          object = new THREE.Mesh(geo, mat);
          object.scale.setScalar(scale);
          object.rotation.set(rotation.x, rotation.y, rotation.z);
        }

        object.visible = placement === 'screen';

        if (placement === 'anchor') {
          anchor.group.add(object);
          const ap = cfg.anchorPos ?? { x: 0, y: 0, z: 0 };
          object.position.set(ap.x, ap.y, ap.z);
        } else {
          scene.add(object);
        }
      } catch (err) {
        console.error(`[app] ${type} "${cfg.path}" не загружен:`, err);
        continue;
      }

      const instance = {
        config: cfg,
        type,
        object,
        placement,
        mixer,
        animation: null,
        offsetX: offset.x,
        offsetY: offset.y,
      };

      // Перетаскивание — для screen-объектов (моделей и картинок)
      if (placement === 'screen') {
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        let gestureActive = false;
        let startX = 0, startY = 0, startOffsetX = 0, startOffsetY = 0;

        function hitObject(clientX, clientY) {
          if (!object.visible) return false;
          const rect = container.getBoundingClientRect();
          pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);
          return raycaster.intersectObject(object, true).length > 0;
        }

        container.addEventListener('pointerdown', (event) => {
          if (!object.visible) return;
          if (!hitObject(event.clientX, event.clientY)) return;
          gestureActive = true;
          startX = event.clientX;
          startY = event.clientY;
          startOffsetX = instance.offsetX;
          startOffsetY = instance.offsetY;
        });

        window.addEventListener('pointermove', (event) => {
          if (!gestureActive) return;
          const rect = container.getBoundingClientRect();
          instance.offsetX = startOffsetX + (event.clientX - startX) / rect.width * 2;
          instance.offsetY = startOffsetY - (event.clientY - startY) / rect.height * 2;
        });

        window.addEventListener('pointerup', () => { gestureActive = false; });
      }

      modelInstances.push(instance);
    }

    // === Анимация для моделей (только type: 'model') ===
    const hasAnyAnimation = modelInstances.some(
      inst => inst.type === 'model' &&
              inst.config.animation &&
              inst.config.animation !== 'none'
    );

    if (hasAnyAnimation) {
      const { createModelAnimation } = await import('./model-animation.js');

      for (const inst of modelInstances) {
        if (inst.type !== 'model') continue;
        const animName = inst.config.animation;
        if (!animName || animName === 'none') continue;

        let animationModule = null;
        try {
          animationModule = await import(`../../custom/assets/animations/${animName}.js`);
        } catch (err) {
          console.warn(
            `[app] анимация "${animName}" не найдена для модели "${inst.config.path}", ` +
            `модель будет статичной`, err
          );
          continue;
        }

        inst.animation = createModelAnimation({
          model: inst.object,
          animationModule,
          enabled: false,
        });
      }
    }

    window.__AR_MODELS__ = modelInstances;
  }
  // ==================================================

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

  // === Карусель (опционально) ===
  let contentActivated = false;
  let contentApi = null;

  if (HAS_CAROUSEL) {
    try {
      const { initContent } = await import('../../custom/js/content-carousel.js');
      contentApi = initContent({
        overlay,
        config: CAFE_CONFIG,
        trackGoal,
      });
    } catch (e) {
      console.error('[app] карусель не подключена:', e);
    }
  }

  if (!HAS_CAROUSEL) {
    overlay.hidden = true;
  }
  // ============================================

  const tempVec = new THREE.Vector3();
  let smoothX = null, smoothY = null;

  function updateOverlayPosition() {
    if (!HAS_CAROUSEL) return;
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

  function updateAllModelPositions() {
    for (const inst of modelInstances) {
      if (!inst.object.visible) continue;

      if (inst.placement === 'screen') {
        const sp = inst.config.screenPos ?? { x: 0, y: 0, z: -0.5 };
        const pos = new THREE.Vector3(
          sp.x + inst.offsetX,
          sp.y + inst.offsetY,
          sp.z
        );
        inst.object.position.copy(pos).unproject(camera);
        // screen: базовая позиция меняется каждый кадр (unproject)
        inst.animation?.setBasePosition(inst.object.position);
      }
      // anchor: setBasePosition НЕ вызываем — базовая позиция
      // задана один раз при создании (anchorPos) и не меняется.
      // Иначе floatOffset накапливается.
    }
  }

  anchor.onTargetFound = () => {
    if (!contentActivated) {
      contentActivated = true;
      const cx = container.clientWidth / 2;
      const cy = container.clientHeight / 2;
      contentApi?.setFixedPosition(cx, cy);
      // Обе кнопки появляются только после первого распознавания метки.
      shutterBtn.hidden = false;
      cameraSwitchBtn.hidden = false;
      cameraFilter?.activate();
      trackGoal('target_activated');
    }

    for (const inst of modelInstances) {
      if (inst.placement === 'anchor') {
        inst.object.visible = true;
        inst.animation?.activate();
      }
    }

    overlayEffect?.activate();
    if (HAS_CAROUSEL) overlay.hidden = false;
    anchor.group.visible = true;
    scanHint.hidden = true;
  };

  anchor.onTargetLost = () => {
    anchor.group.visible = false;
    overlayEffect?.deactivate();

    for (const inst of modelInstances) {
      if (inst.placement === 'anchor') {
        inst.object.visible = false;
        inst.animation?.deactivate();
      }
    }
    // cameraFilter?.deactivate();
  };

  initCameraControls({
    renderer, scene, camera, container,
    button: shutterBtn,
    switchButton: cameraSwitchBtn,
    mindarThree,
    snapshotCanvas,
    onCameraChanged: (newVideo) => {
      if (!newVideo || newVideo === activeVideo) return;

      console.info('[AR CAMERA] Rebinding rendering pipeline to new video element', {
        previousVideo: activeVideo,
        nextVideo: newVideo,
        streamId: newVideo.srcObject?.id ?? null,
      });

      // На мобильных браузерах THREE.VideoTexture привязывает механизм
      // обновления кадров к video-элементу, переданному в конструктор.
      // Поэтому после switchCamera() создаём новую текстуру, а не меняем image.
      const previousTexture = videoTexture;
      const nextTexture = new THREE.VideoTexture(newVideo);
      nextTexture.minFilter = THREE.LinearFilter;
      nextTexture.magFilter = THREE.LinearFilter;
      nextTexture.generateMipmaps = false;
      fitVideoTexture(nextTexture, newVideo, container);

      activeVideo = newVideo;
      debugVideo = newVideo;
      debugVideoTexture = nextTexture;
      videoTexture = nextTexture;

      newVideo.muted = true;
      newVideo.playsInline = true;

      // Перепривязываем тот объект, который фактически использует рендеринг.
      if (cameraFilter) {
        cameraFilter.setVideo?.(newVideo);
        cameraFilter.setVideoTexture?.(nextTexture);
      } else if (!TRANSPARENT_CANVAS) {
        scene.background = nextTexture;
      }

      // Старая текстура больше не используется ни шейдером, ни фоном.
      previousTexture?.dispose();

      logCameraState('video pipeline rebound after camera switch');
      logRenderState('new VideoTexture attached after camera switch');
    },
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
      let video = mindarThree.video;
      activeVideo = video;
      debugVideo = video;
      debugLastStreamId = video.srcObject?.id ?? null;

      [
        'play', 'playing', 'pause', 'waiting', 'stalled',
        'ended', 'loadedmetadata', 'loadeddata', 'canplay',
        'canplaythrough', 'resize', 'error', 'emptied'
      ].forEach(eventName => {
        video.addEventListener(eventName, () => {
          console.log(`[AR DEBUG] video event: ${eventName}`, getVideoDebugState(video));
        });
      });

      // Отслеживаем замену самого video-элемента и смену MediaStream.
      let observedVideo = video;
      let observedStreamId = video.srcObject?.id ?? null;

      const attachVideoDiagnostics = (element) => {
        if (!element || element.__arDebugEventsAttached) return;
        element.__arDebugEventsAttached = true;

        [
          'play', 'playing', 'pause', 'waiting', 'stalled',
          'ended', 'loadedmetadata', 'loadeddata', 'canplay',
          'canplaythrough', 'resize', 'error', 'emptied'
        ].forEach(eventName => {
          element.addEventListener(eventName, () => {
            console.log(`[AR DEBUG] video event: ${eventName}`, getVideoDebugState(element));
          });
        });
      };

      attachVideoDiagnostics(video);

      const debugStreamWatcher = window.setInterval(() => {
        const currentVideo = mindarThree.video;
        if (currentVideo && currentVideo !== observedVideo) {
          console.warn('[AR DEBUG] MindAR video element replaced', {
            previousVideo: observedVideo,
            nextVideo: currentVideo,
            nextStreamId: currentVideo.srcObject?.id ?? null
          });
          observedVideo = currentVideo;
          attachVideoDiagnostics(currentVideo);
        }

        const streamId = currentVideo?.srcObject?.id ?? null;
        if (streamId !== observedStreamId) {
          console.warn('[AR DEBUG] video MediaStream changed', {
            previousStreamId: observedStreamId,
            nextStreamId: streamId
          });
          observedStreamId = streamId;
          currentVideo?.srcObject?.getVideoTracks?.().forEach(track => {
            ['ended', 'mute', 'unmute'].forEach(eventName => {
              track.addEventListener(eventName, () => {
                console.log(`[AR DEBUG] track event: ${eventName}`, {
                  label: track.label,
                  readyState: track.readyState,
                  muted: track.muted,
                  settings: track.getSettings?.() ?? {}
                });
              });
            });
          });
          logCameraState('new MediaStream attached');
        }
      }, 200);

      window.addEventListener('pagehide', () => {
        window.clearInterval(debugStreamWatcher);
      }, { once: true });

      video.muted = true;
      video.playsInline = true;
      if (video.paused) await video.play().catch(() => {});
      if (!video.videoWidth) {
        await new Promise(r => video.addEventListener('loadedmetadata', r, { once: true }));
      }
      videoTexture = new THREE.VideoTexture(video);
      debugVideoTexture = videoTexture;
      window.__AR_DEBUG__.videoTexture = videoTexture;
      console.log('[AR DEBUG] VideoTexture created', {
        imageIsVideo: videoTexture.image === video,
        textureVersion: videoTexture.version,
        video: getVideoDebugState(video)
      });
      videoTexture.minFilter = THREE.LinearFilter;
      videoTexture.magFilter = THREE.LinearFilter;
      fitVideoTexture(videoTexture, activeVideo, container);
      logCameraState('AR started; initial video state');

      // === Фон canvas: фильтр / прозрачный / видео ===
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
            video: activeVideo,
            container,
            preset,
            filterModule,
            presetIdle: 'none',
          });
          window.__AR_CAMERA_FILTER__ = cameraFilter;
        } catch (e) {
          console.error('[app] фильтр камеры не подключён:', e);
          scene.background = videoTexture; // fallback: обычное видео
        }
      } else if (TRANSPARENT_CANVAS) {
        // Прозрачный canvas: видео видно сквозь него (отдельный <video>)
        renderer.setClearColor(0x000000, 0);
      } else {
        scene.background = videoTexture;
      }
      // ==============================================

      scanHint.hidden = CAFE_CONFIG.scanHint === false;

      setTimeout(() => {
        renderer.setSize(container.clientWidth, container.clientHeight, false);
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        fitVideoTexture(videoTexture, activeVideo, container);
      }, 300);

      window.addEventListener('resize', () => {
        fitVideoTexture(videoTexture, activeVideo, container);
      });

      renderer.setAnimationLoop(() => {
        debugRenderFrames++;
        const delta = clock.getDelta();

        // Раз в ~2 секунды выводим состояние рендеринга, не засоряя консоль.
        const now = performance.now();
        if (now - debugLastRenderLog > 2000) {
          console.log('[AR DEBUG] render heartbeat', {
            frames: debugRenderFrames,
            delta: Number(delta.toFixed(4)),
            videoTime: Number(((activeVideo?.currentTime) || 0).toFixed(3)),
            videoReadyState: activeVideo?.readyState ?? null,
            textureImageIsVideo: videoTexture.image === activeVideo,
            textureVersion: videoTexture.version,
            webglContextLost: renderer.getContext().isContextLost()
          });
          debugLastRenderLog = now;
        }
        debugLastVideoTime = activeVideo?.currentTime ?? -1;

        if (cameraFilter) cameraFilter.update(delta);
        if (overlayEffect) overlayEffect.update(delta);

        for (const inst of modelInstances) {
          if (inst.mixer) inst.mixer.update(delta);
        }

        updateAllModelPositions();

        for (const inst of modelInstances) {
          if (inst.animation) inst.animation.update(delta);
        }

        try {
          renderer.render(scene, camera);
        } catch (renderError) {
          console.error('[AR DEBUG] renderer.render() failed', renderError);
        }
        updateOverlayPosition();
      });
    } catch (e) {
      console.error(e);
      alert('Не удалось запустить камеру. Проверьте HTTPS и разрешение.');
    }
  }

  startAR();
});