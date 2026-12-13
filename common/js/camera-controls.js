// ============================================================
// [FILE: common/js/camera-controls.js]
// Кнопка затвора + переключение основной / фронтальной камеры.
// ============================================================

export function initCameraControls({
  renderer, scene, camera, container,
  button, switchButton, mindarThree,
  snapshotCanvas,
  onSnapshot,
}) {
  // ----------------------------------------------------------
  // Переключение камеры MindAR.
  // Кнопка показывается из app.js после первого распознавания
  // метки — здесь управляем только самим переключением.
  // ----------------------------------------------------------
  if (switchButton && mindarThree) {
    let switching = false;

    switchButton.addEventListener('click', async () => {
      if (switching) return;
      switching = true;
      switchButton.disabled = true;
      switchButton.setAttribute('aria-busy', 'true');
      if (button) button.disabled = true;

      try {
        if (typeof mindarThree.switchCamera !== 'function') {
          throw new Error('MindARThree.switchCamera() недоступен в этой сборке');
        }

        // В MindAR 1.2.5 switchCamera() предусмотрен и для Image Tracking.
        // await безопасен и для синхронного, и для Promise-возвращающего API.
        await mindarThree.switchCamera();
        console.log('[camera] Переключение камеры выполнено');
      } catch (err) {
        console.error('[camera] Не удалось переключить камеру:', err);
      } finally {
        switching = false;
        switchButton.disabled = false;
        switchButton.removeAttribute('aria-busy');
        if (button) button.disabled = false;
      }
    });
  }

  // ----------------------------------------------------------
  // Фотографирование — исходная логика, без изменения поведения.
  // ----------------------------------------------------------
  if (!button) return;

  button.addEventListener('click', () => {
    if (button.disabled) return;

    renderer.render(scene, camera);

    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;

    snapshotCanvas.width = w;
    snapshotCanvas.height = h;
    const ctx = snapshotCanvas.getContext('2d');

    // 1. Сначала видео камеры (фон снимка).
    const video = container.querySelector('video');
    if (video && video.videoWidth && video.videoHeight) {
      // object-fit: cover — как в CSS.
      const va = video.videoWidth / video.videoHeight;
      const sa = w / h;
      let dw, dh, dx, dy;

      if (va > sa) {
        dh = h;
        dw = h * va;
        dx = (w - dw) / 2;
        dy = 0;
      } else {
        dw = w;
        dh = w / va;
        dx = 0;
        dy = (h - dh) / 2;
      }

      ctx.drawImage(video, dx, dy, dw, dh);
    }

    // 2. Потом 3D-объекты (прозрачный canvas поверх видео).
    ctx.drawImage(renderer.domElement, 0, 0, w, h);

    snapshotCanvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'ar-photo.png', { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: document.title });
        } catch (err) {
          console.log('[camera] Шеринг отменён:', err);
        }
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = 'ar-photo.png';
        link.href = url;
        link.click();
        URL.revokeObjectURL(url);
      }

      onSnapshot?.();
    }, 'image/png');
  });
}
