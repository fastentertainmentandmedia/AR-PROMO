// ============================================================
// [FILE: common/js/debug.js]
// lil-gui для отладки модели и фильтра камеры.
// Подключается строкой в index.html. В продакшене строка
// закомментирована — файл не загружается.
// lil-gui тянется с CDN jsdelivr.
// Горячая клавиша H — скрыть/показать панель.
// ============================================================

import GUI from 'three/addons/libs/lil-gui.module.min.js';

function waitFor(cond, cb, ms = 100) {
  const t = setInterval(() => {
    if (cond()) { clearInterval(t); cb(); }
  }, ms);
}

// Ждём модель и (опционально) фильтр. Модель обязательна,
// фильтр может отсутствовать — тогда GUI без переключателя фильтра.
waitFor(() => window.__AR_MODEL__ && window.__AR_MODEL_STATE__, () => {
  const model = window.__AR_MODEL__;
  const state = window.__AR_MODEL_STATE__;

  const gui = new GUI({ title: 'Model Debug' });

  // H — скрыть/показать панель (для скриншотов без GUI)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'h' && e.key !== 'H') return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    gui.domElement.style.display =
      gui.domElement.style.display === 'none' ? '' : 'none';
  });

  // === Фильтр камеры (если подключён) ===
  if (window.__AR_CAMERA_FILTER__) {
    const filter = window.__AR_CAMERA_FILTER__;
    const filterProxy = { preset: filter.getPreset() };
    gui.add(filterProxy, 'preset', ['none', 'sepia', 'mono', 'warm', 'cool'])
      .name('Camera Filter')
      .onChange(v => filter.setPreset(v));
  }
  // ======================================

  gui.add(model, 'visible').name('Visible');

  gui.add(model.scale, 'x', 0.1, 5, 0.05)
    .name('Scale')
    .onChange(v => model.scale.setScalar(v));

  gui.add(model.rotation, 'x', -Math.PI, Math.PI, 0.05).name('Rot X');
  gui.add(model.rotation, 'y', -Math.PI, Math.PI, 0.05).name('Rot Y');
  gui.add(model.rotation, 'z', -Math.PI, Math.PI, 0.05).name('Rot Z');

  gui.add(state.screenPos, 'x', -1, 1, 0.05).name('Screen X');
  gui.add(state.screenPos, 'y', -1, 1, 0.05).name('Screen Y');
  gui.add(state.screenPos, 'z', -2, -0.1, 0.05).name('Screen Z');

  const offsetProxy = {
    get x() { return state.offsetX; },
    set x(v) { state.offsetX = v; state.applyOffsets(v, state.offsetY); },
    get y() { return state.offsetY; },
    set y(v) { state.offsetY = v; state.applyOffsets(state.offsetX, v); },
  };
  gui.add(offsetProxy, 'x', -1, 1, 0.05).name('Offset X');
  gui.add(offsetProxy, 'y', -1, 1, 0.05).name('Offset Y');

  const copyProxy = {
    copySettings() {
      const s = model.scale.x;
      const rx = model.rotation.x, ry = model.rotation.y, rz = model.rotation.z;
      const px = state.screenPos.x, py = state.screenPos.y, pz = state.screenPos.z;
      const ox = state.offsetX, oy = state.offsetY;

      const code =
`// Модель: скопировано из debug GUI
model: {
  path: './custom/assets/models/duck.glb',
  scale: ${s.toFixed(2)},
  rotation: { x: ${rx.toFixed(2)}, y: ${ry.toFixed(2)}, z: ${rz.toFixed(2)} },
  screenPos: { x: ${px.toFixed(2)}, y: ${py.toFixed(2)}, z: ${pz.toFixed(2)} },
  offset: { x: ${ox.toFixed(2)}, y: ${oy.toFixed(2)} },
},`;

      navigator.clipboard.writeText(code)
        .then(() => {
          console.log('[debug] Скопировано:\n' + code);
          copyProxy._btn.name('✓ Copied!');
          setTimeout(() => copyProxy._btn.name('Copy settings'), 1500);
        })
        .catch(err => console.error('[debug] Не удалось скопировать:', err));
    }
  };
  copyProxy._btn = gui.add(copyProxy, 'copySettings').name('Copy settings');
});