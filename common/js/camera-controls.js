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