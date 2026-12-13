// ============================================================
// [FILE: custom/assets/animations/giftBox.js]
// Подарочная коробка: вращается вокруг Y и парит по Y (ease-in/out).
// ============================================================

export function createAnimation({ model, basePosition }) {
  // Параметры — можно вынести в config, но для простоты хардкод.
  const SPIN_SPEED = 1.5;      // радиан/сек (полный оборот ≈ 4.2 сек)
  const FLOAT_AMPLITUDE = 0.05; // единицы MindAR
  const FLOAT_SPEED = 2.0;      // радиан/сек

  let spinAngle = 0;

  return {
    update(delta, animTime) {
      // Вращение: накапливаем угол, чтобы не зависеть от baseRotation
      spinAngle += SPIN_SPEED * delta;
      model.rotation.y = basePosition ? model.rotation.y + spinAngle : spinAngle;

      // Парение: синусоида уже даёт ease-in/ease-out
      const floatOffset = Math.sin(animTime * FLOAT_SPEED) * FLOAT_AMPLITUDE;
      model.position.y += floatOffset;
    },
    reset() {
      spinAngle = 0;
    },
  };
}