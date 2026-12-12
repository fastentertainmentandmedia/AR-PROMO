// ============================================================
// [FILE: common/js/intro-modal.js]
// Логика интро-модалки.
// Показывает модалку при первом заходе ИЛИ если пользователь
// вернулся с privacy.html (флаг reopenIntro в sessionStorage).
// Для дебага: CAFE_CONFIG.skipIntro = true
// ============================================================

export function initIntroModal({ skip = false, onClose } = {}) {
  const backdrop = document.getElementById('introBackdrop');
  const okBtn = document.getElementById('introOkBtn');
  const privacyLink = document.getElementById('privacyLink');

  if (!backdrop || !okBtn) return;

  // Флаг «вернулись с privacy.html» — приоритетнее skip.
  // Если пользователь явно ушёл читать политику, мы обязаны
  // вернуть его на тот же экран, даже в debug-режиме.
  let reopen = false;
  try {
    reopen = sessionStorage.getItem('reopenIntro') === '1';
    if (reopen) sessionStorage.removeItem('reopenIntro');
  } catch (e) {}

  if (!reopen && skip) {
    console.log('[intro] skipIntro=true — модалка не показана');
    return;
  }

  backdrop.hidden = false;

  okBtn.addEventListener('click', () => {
    backdrop.hidden = true;
    onClose?.();
  });

  // Перед уходом на privacy.html ставим флаг, чтобы при возврате
  // модалка открылась снова. history.back() из privacy.html
  // вернёт нас сюда — а флаг переживёт навигацию.
  if (privacyLink) {
    privacyLink.addEventListener('click', () => {
      try { sessionStorage.setItem('reopenIntro', '1'); } catch (e) {}
    });
  }
}