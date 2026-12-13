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
  // true  — карусель подключается (slides ниже).
  carousel: false,

  // true — показывать рамку-подсказку (визуально ограничивает зону)
  // false — скрыть рамку (пользователь наводит метку в любое место экрана)
  scanHint: false,

  // === Прозрачный canvas ===
  // true — видео камеры видно сквозь canvas, 3D-объекты поверх.
  // false или поле отсутствует — видео рисуется в canvas (как сейчас).
  // Несовместимо с filter.preset !== 'none': фильтр рисует видео-плоскость.
  renderer: {
    transparent: false,
  },

  // === Модели / картинки ===
  // type: 'model' — GLB через GLTFLoader (по умолчанию)
  // type: 'image' — PNG/JPG как плоскость с текстурой
  // placement: 'anchor' — на метке, 'screen' — в экране (перетаскивается)
  /*model: {
    type: 'model',
    path: './custom/assets/models/dragon.glb',
    placement: 'screen',
    scale: 15.0,
    rotation: { x: 0, y: 0, z: 0 },
    anchorPos: { x: 0, y: 0, z: 0 },
    animation: 'giftBox',
    screenPos: { x: 0, y: -0.35, z: -0.50 },
    offset: { x: 0, y: 0 },
  },
*/
  slides: [
    { title: 'Эспрессо',  text: 'Крепкий, 30 мл. Основной.',     color: '#6f4e37' },
    { title: 'Капучино',  text: 'Эспрессо + молоко + пена.',     color: '#b08968' },
    { title: 'Латте',     text: 'Мягкий, с молочной пенкой.',    color: '#c9a27e' },
    { title: 'Флэт уайт', text: 'Двойной эспрессо + микропена.', color: '#8b5e3c' },
  ],

  // Пресеты: 'none' | 'sepia' | 'mono' | 'neonAsia' | 'mosaic' retrowave
  filter: { preset: 'retrowave' },

  overlay: {
    effect: 'none', // waterRipples
    color: '#6d27df',
  },
};