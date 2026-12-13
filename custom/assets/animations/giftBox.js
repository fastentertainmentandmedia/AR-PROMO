// ============================================================
// [FILE: custom/assets/animations/giftBox.js]
// Подарочная коробка: вращается вокруг Y и парит по Y (ease-in/out).
// ============================================================

export function createAnimation({ model, baseRotation }) {
  // Параметры — можно вынести в config, но для простоты хардкод.
  const SPIN_SPEED = 1.5;       // радиан/сек (полный оборот ≈ 4.2 сек)
  const FLOAT_AMPLITUDE = 0.05; // единицы MindAR
  const FLOAT_SPEED = 2.0;      // радиан/сек

  let spinAngle = 0;

  return {
    update(delta, animTime) {
      // Вращение: накапливаем угол отдельно, чтобы не зависеть
      // от того, что фабрика восстанавливает baseRotation каждый кадр
      spinAngle += SPIN_SPEED * delta;
      model.rotation.y = (baseRotation?.y ?? 0) + spinAngle;

      // Парение: фабрика восстановила basePosition перед update,
      // поэтому += добавляет к базовой позиции, а не к предыдущему кадру.
      // Синус даёт ease-in/ease-out.
      const floatOffset = Math.sin(animTime * FLOAT_SPEED) * FLOAT_AMPLITUDE;
      model.position.y += floatOffset;
    },
    reset() {
      spinAngle = 0;
    },
  };
}