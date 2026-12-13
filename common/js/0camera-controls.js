// ============================================================
// [FILE: common/js/camera-controls.js]
// Кнопка затвора + Web Share API. Универсально для любого проекта.
// ============================================================

export function initCameraControls({
  renderer, scene, camera, container,
  button, snapshotCanvas,
  onSnapshot,
}) {
  if (!button) return;

  button.addEventListener('click', () => {
    renderer.render(scene, camera);

    const w = container.clientWidth;
    const h = container.clientHeight;
    snapshotCanvas.width = w;
    snapshotCanvas.height = h;
    const ctx = snapshotCanvas.getContext('2d');

    // 1. Сначала видео камеры (фон снимка)
    const video = container.querySelector('video');
    if (video && video.videoWidth && video.videoHeight) {
      // object-fit: cover — как в CSS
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

    // 2. Потом 3D-объекты (прозрачный canvas поверх видео)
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