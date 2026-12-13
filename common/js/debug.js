// ============================================================
// [FILE: common/js/debug.js]
// lil-gui для отладки модели, фильтра камеры и плоскостного эффекта.
// Подключается строкой в index.html. В продакшене строка
// закомментирована — файл не загружается.
// lil-gui тянется с CDN jsdelivr.
// Горячая клавиша H — скрыть/показать панель.
// ============================================================

import GUI from 'three/addons/libs/lil-gui.module.min.js';

function waitFor(cond, cb, { ms = 100, timeout = 15000 } = {}) {
  const start = Date.now();
  const t = setInterval(() => {
    if (cond()) {
      clearInterval(t);
      cb();
    } else if (Date.now() - start > timeout) {
      clearInterval(t);
      // Ничего из ожидаемого не появилось — молча выходим.
      // Панель не нужна: отлаживать нечего.
    }
  }, ms);
}

// Ждём любой из трёх объектов: модель, фильтр, эффект.
// Модель не обязательна — у клиента её может не быть,
// но фильтр или эффект могут быть.
waitFor(
  () => window.__AR_MODEL__ || window.__AR_CAMERA_FILTER__ || window.__AR_OVERLAY_EFFECT__,
  () => {
    const gui = new GUI({ title: 'AR Debug' });

    // H — скрыть/показать панель (для скриншотов без GUI)
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'h' && e.key !== 'H') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      gui.domElement.style.display =
        gui.domElement.style.display === 'none' ? '' : 'none';
    });

    // ============================================================
    // [BLOCK: camera filter]
    // ============================================================
    if (window.__AR_CAMERA_FILTER__) {
      const filter = window.__AR_CAMERA_FILTER__;
      const filterProxy = { preset: filter.getPreset() };

      // Список пресетов — под текущий набор в custom/assets/filters/.
      // Если у заказчика другой набор — поправьте здесь вручную
      // (это debug-инструмент, не часть продакшена).
      gui.add(filterProxy, 'preset', ['none', 'sepia', 'mono', 'neonAsia', 'mosaic'])
        .name('Camera Filter')
        .onChange(v => filter.setPreset(v));

      // Кнопка ручного вкл/выкл (полезно, если триггер — метка)
      const filterToggle = {
        active: filter.getPreset() !== 'none',
        toggle() {
          if (filter.getPreset() === 'none') {
            filter.setPreset(filter.presetName || 'neonAsia');
          } else {
            filter.setPreset('none');
          }
          filterToggle.active = filter.getPreset() !== 'none';
        },
      };
      gui.add(filterToggle, 'toggle').name('Filter on/off');
    }

    // ============================================================
    // [BLOCK: overlay effect]
    // ============================================================
    if (window.__AR_OVERLAY_EFFECT__) {
      const fx = window.__AR_OVERLAY_EFFECT__;
      const fxProxy = {
        visible: fx.mesh.visible,
        toggle() {
          if (fx.mesh.visible) fx.deactivate();
          else fx.activate();
          fxProxy.visible = fx.mesh.visible;
        },
      };
      gui.add(fxProxy, 'toggle').name('Overlay FX on/off');

      // Размер плоскости — в единицах MindAR.
      // Диапазон 0.5–3.0 с шагом 0.1: от «чуть больше метки» до «на весь стол».
      const sizeProxy = {
        get value() {
          // PlaneGeometry хранит размер в parameters.width
          return fx.mesh.geometry.parameters.width;
        },
        set value(v) {
          fx.mesh.geometry.dispose();
          const newGeo = new fx.mesh.geometry.constructor(v, v);
          fx.mesh.geometry = newGeo;
        },
      };
      gui.add(sizeProxy, 'value', 0.5, 3.0, 0.1).name('FX Plane Size');

      // Цвет эффекта
      const colorProxy = {
        get value() {
          return '#' + fx.material.uniforms.uColor.value.getHexString();
        },
        set value(v) {
          fx.material.uniforms.uColor.value.set(v);
        },
      };
      gui.addColor(colorProxy, 'value').name('FX Color');
    }

    // ============================================================
    // [BLOCK: model]
    // ============================================================
    if (window.__AR_MODEL__ && window.__AR_MODEL_STATE__) {
      const model = window.__AR_MODEL__;
      const state = window.__AR_MODEL_STATE__;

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
    }
  },
  { timeout: 15000 }
);