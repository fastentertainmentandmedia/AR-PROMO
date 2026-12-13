// ============================================================
// [FILE: custom/js/config.js]
// Конфиг заказчика. Меняется при копировании под нового клиента.
// ============================================================

export const CAFE_CONFIG = {
  name: 'Кафе «Зёрна»',

  // Для отладки/демонстрации: true — интро-модалка не показывается.
  // В продакшене должно быть false.
  skipIntro: true,

  // Метка MindAR
  targetSrc: './custom/assets/targets/targets.mind',

    // === Карусель ===
  // false — карусель не подключается: content-carousel.js не импортируется,
  //         DOM не создаётся, ноль трафика.
  // true  — карусель подключается (slides ниже).
  carousel: false,

  // true — показывать рамку-подсказку (визуально ограничивает зону)
// false — скрыть рамку (пользователь наводит метку в любое место экрана)
  scanHint: false,

  //model: null,
 
  // 3D-модель
  model: {
    path: './custom/assets/models/dragon.glb',
    placement: 'anchor', // screen, anchor
    scale: 5.0,
    rotation: { x: Math.PI / 2, y: 0, z: 0 },
    anchorPos: { x: 0, y: 0, z: 0 },
    animation: 'none', //none giftBox
    screenPos: { x: 0, y: -0.35, z: -0.50 },
    offset: { x: 0, y: 0 },

},

  // Слайды карусели (носитель контента)
  slides: [
    { title: 'Эспрессо',  text: 'Крепкий, 30 мл. Основной.',     color: '#6f4e37' },
    { title: 'Капучино',  text: 'Эспрессо + молоко + пена.',     color: '#b08968' },
    { title: 'Латте',     text: 'Мягкий, с молочной пенкой.',    color: '#c9a27e' },
    { title: 'Флэт уайт', text: 'Двойной эспрессо + микропена.', color: '#8b5e3c' },
  ],

  // === Фильтр камеры ===
  // Если поле отсутствует или null — фильтров нет, видео рендерится
  // через scene.background (как раньше), camera-filter.js не скачивается.
  // Если поле есть — подключается custom/js/camera-filter.js,
  // видео рендерится плоскостью с шейдером.
  // Пресеты: 'none' | 'sepia' | 'mono' | neonAsia mosaic blur
  filter: { preset: 'none' },

  overlay: {
    effect: 'waterRipples', // waterRipples neonPulse
    color: '#1ec926',      // базовый цвет (передаётся в uColor)
  },
};