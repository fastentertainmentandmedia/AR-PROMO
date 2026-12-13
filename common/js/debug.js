// ============================================================
// [FILE: common/js/debug.js]
// lil-gui для отладки моделей, фильтра камеры и плоскостного эффекта.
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
    }
  }, ms);
}

// Ждём любой из объектов: модели, фильтр, эффект.
// Модели не обязательны — у клиента их может не быть.
waitFor(
  () =>
    (window.__AR_MODELS__ && window.__AR_MODELS__.length > 0) ||
    window.__AR_CAMERA_FILTER__ ||
    window.__AR_OVERLAY_EFFECT__,
  () => {
    const gui = new GUI({ title: 'AR Debug' });

    // H — скрыть/показать панель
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

      gui.add(filterProxy, 'preset', ['none', 'sepia', 'mono', 'neonAsia', 'mosaic'])
        .name('Camera Filter')
        .onChange(v => filter.setPreset(v));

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

      const sizeProxy = {
        get value() {
          return fx.mesh.geometry.parameters.width;
        },
        set value(v) {
          fx.mesh.geometry.dispose();
          const newGeo = new fx.mesh.geometry.constructor(v, v);
          fx.mesh.geometry = newGeo;
        },
      };
      gui.add(sizeProxy, 'value', 0.5, 3.0, 0.1).name('FX Plane Size');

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
    // [BLOCK: models]
    // Показываем GUI для первой модели. Если моделей несколько —
    // переключение через селектор «Model #».
    // ============================================================
    if (window.__AR_MODELS__ && window.__AR_MODELS__.length > 0) {
      const instances = window.__AR_MODELS__;

      let currentIndex = 0;
      const modelSelector = { index: 0 };

      // Папка для первой модели (и переключатель, если их несколько)
      const folder = gui.addFolder('Model');

      if (instances.length > 1) {
        folder.add(modelSelector, 'index', 
          Object.fromEntries(instances.map((inst, i) => [
            `#${i} ${inst.placement} ${inst.config.path.split('/').pop()}`,
            i,
          ]))
        )
          .name('Select')
          .onChange((i) => {
            currentIndex = Number(i);
            rebuildModelControls();
          });
      }

      // Контейнер для контролов текущей модели
      const modelFolder = folder.addFolder('Controls');
      let modelControls = [];

      function clearModelControls() {
        for (const c of modelControls) c.destroy();
        modelControls = [];
      }

      function rebuildModelControls() {
        clearModelControls();
        const inst = instances[currentIndex];
        const model = inst.object;

        modelControls.push(
          modelFolder.add(model, 'visible').name('Visible')
        );

        modelControls.push(
          modelFolder.add(model.scale, 'x', 0.1, 5, 0.05)
            .name('Scale')
            .onChange(v => model.scale.setScalar(v))
        );

        modelControls.push(
          modelFolder.add(model.rotation, 'x', -Math.PI, Math.PI, 0.05).name('Rot X')
        );
        modelControls.push(
          modelFolder.add(model.rotation, 'y', -Math.PI, Math.PI, 0.05).name('Rot Y')
        );
        modelControls.push(
          modelFolder.add(model.rotation, 'z', -Math.PI, Math.PI, 0.05).name('Rot Z')
        );

        // Для screen — screenPos (экранная позиция)
        if (inst.placement === 'screen') {
          if (!inst.config.screenPos) inst.config.screenPos = { x: 0, y: 0, z: -0.5 };
          modelControls.push(
            modelFolder.add(inst.config.screenPos, 'x', -1, 1, 0.05).name('Screen X')
          );
          modelControls.push(
            modelFolder.add(inst.config.screenPos, 'y', -1, 1, 0.05).name('Screen Y')
          );
          modelControls.push(
            modelFolder.add(inst.config.screenPos, 'z', -2, -0.1, 0.05).name('Screen Z')
          );
        }

        // Для anchor — anchorPos (локальная позиция от метки)
        if (inst.placement === 'anchor') {
          if (!inst.config.anchorPos) inst.config.anchorPos = { x: 0, y: 0, z: 0 };
          modelControls.push(
            modelFolder.add(inst.config.anchorPos, 'x', -1, 1, 0.01)
              .name('Anchor X')
              .onChange(v => { inst.object.position.x = v; })
          );
          modelControls.push(
            modelFolder.add(inst.config.anchorPos, 'y', -1, 1, 0.01)
              .name('Anchor Y')
              .onChange(v => { inst.object.position.y = v; })
          );
          modelControls.push(
            modelFolder.add(inst.config.anchorPos, 'z', -1, 1, 0.01)
              .name('Anchor Z')
              .onChange(v => { inst.object.position.z = v; })
          );
        }

        // Offset (смещение перетаскиванием) — для screen
        if (inst.placement === 'screen') {
          const offsetProxy = {
            get x() { return inst.offsetX; },
            set x(v) { inst.offsetX = v; },
            get y() { return inst.offsetY; },
            set y(v) { inst.offsetY = v; },
          };
          modelControls.push(
            modelFolder.add(offsetProxy, 'x', -1, 1, 0.05).name('Offset X')
          );
          modelControls.push(
            modelFolder.add(offsetProxy, 'y', -1, 1, 0.05).name('Offset Y')
          );
        }

        // Copy settings — копирует массив models целиком
        const copyProxy = {
          copySettings() {
            const lines = instances.map((it) => {
              const o = it.object;
              const s = o.scale.x;
              const rx = o.rotation.x.toFixed(2);
              const ry = o.rotation.y.toFixed(2);
              const rz = o.rotation.z.toFixed(2);
              const base = {
                path: it.config.path,
                placement: it.placement,
                scale: +s.toFixed(2),
                rotation: { x: +rx, y: +ry, z: +rz },
                animation: it.config.animation || 'none',
              };
              if (it.placement === 'anchor') {
                const ap = it.config.anchorPos || { x: 0, y: 0, z: 0 };
                base.anchorPos = {
                  x: +ap.x.toFixed(2),
                  y: +ap.y.toFixed(2),
                  z: +ap.z.toFixed(2),
                };
              } else {
                const sp = it.config.screenPos || { x: 0, y: 0, z: -0.5 };
                base.screenPos = {
                  x: +sp.x.toFixed(2),
                  y: +sp.y.toFixed(2),
                  z: +sp.z.toFixed(2),
                };
                base.offset = {
                  x: +it.offsetX.toFixed(2),
                  y: +it.offsetY.toFixed(2),
                };
              }
              return '  ' + JSON.stringify(base, null, 2).replace(/\n/g, '\n  ');
            });
            const code = `models: [\n${lines.join(',\n')}\n],`;
            navigator.clipboard.writeText(code)
              .then(() => {
                console.log('[debug] Скопировано:\n' + code);
                copyProxy._btn.name('✓ Copied!');
                setTimeout(() => copyProxy._btn.name('Copy models'), 1500);
              })
              .catch(err => console.error('[debug] Не удалось скопировать:', err));
          }
        };
        copyProxy._btn = modelFolder.add(copyProxy, 'copySettings').name('Copy models');
        modelControls.push(copyProxy._btn);
      }

      rebuildModelControls();
    }
  },
  { timeout: 15000 }
);