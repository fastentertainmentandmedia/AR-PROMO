// ============================================================
// [FILE: common/js/intro-modal.js]
// Логика интро-модалки. Показ/скрытие, обработка «ОК».
// Для дебага: config.json → "skipIntro": true
// ============================================================

export function initIntroModal({ skip = false, onClose } = {}) {
  const backdrop = document.getElementById('introBackdrop');
  const okBtn = document.getElementById('introOkBtn');
  if (!backdrop || !okBtn) return;

  // Для дебага: модалка остаётся в DOM, но не показывается
  if (skip) {
    console.log('[intro] skipIntro=true — модалка не показана');
    return;
  }

  backdrop.hidden = false;

  okBtn.addEventListener('click', () => {
    backdrop.hidden = true;
    onClose?.();
  });
}