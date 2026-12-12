// ============================================================
// [FILE: custom/js/content-carousel.js]
// Носитель контента: обычная карусель.
// ============================================================

export function initContent({ overlay, config, trackGoal }) {
  const slides = config.slides || [];

  const carousel = document.createElement('div');
  carousel.className = 'ar-carousel';
  carousel.id = 'arCarousel';

  const track = document.createElement('div');
  track.className = 'ar-carousel-track';
  track.id = 'arTrack';

  const dots = document.createElement('div');
  dots.className = 'ar-dots';
  dots.id = 'arDots';

  slides.forEach((s) => {
    const slide = document.createElement('div');
    slide.className = 'ar-slide';
    slide.innerHTML = `
      <div class="ar-slide-img" style="background:${s.color}"></div>
      <div class="ar-slide-body">
        <h3>${s.title}</h3>
        <p>${s.text}</p>
      </div>
    `;
    track.appendChild(slide);
  });

  slides.forEach((_, i) => {
    const d = document.createElement('span');
    d.className = 'ar-dot' + (i === 0 ? ' active' : '');
    dots.appendChild(d);
  });

  track.children[0]?.classList.add('active-slide');

  carousel.appendChild(track);
  carousel.appendChild(dots);
  overlay.appendChild(carousel);

  let current = 0;
  let frozenX = null;
  let frozenY = null;
  let SLIDE_WIDTH = 0;

  function measureSlideWidth() {
    const first = track.children[0];
    if (!first) return 0;
    const cs = getComputedStyle(first);
    const w = first.getBoundingClientRect().width;
    const ml = parseFloat(cs.marginLeft) || 0;
    const mr = parseFloat(cs.marginRight) || 0;
    SLIDE_WIDTH = w + ml + mr;
    return SLIDE_WIDTH;
  }

  // Меряем после отрисовки; если 0 — пробуем ещё раз
  function ensureWidth() {
    if (SLIDE_WIDTH > 0) return;
    measureSlideWidth();
  }
  requestAnimationFrame(() => {
    measureSlideWidth();
    goTo(current); // выставим позицию, когда ширина известна
  });

  function goTo(index) {
    // страховка: если ширина ещё не измерена — меряем сейчас
    if (SLIDE_WIDTH <= 0) measureSlideWidth();
    // и если всё ещё 0 (элемент скрыт) — не двигаем, но обновим состояние
    current = Math.max(0, Math.min(slides.length - 1, index));
    const offset = -current * SLIDE_WIDTH;
    track.style.transform = `translateX(${offset}px)`;
    [...dots.children].forEach((d, i) => {
      d.classList.toggle('active', i === current);
    });
    [...track.children].forEach((slide, i) => {
      slide.classList.toggle('active-slide', i === current);
    });
    trackGoal?.('slide_view', { number: current });
  }

  // === Свайп ===
  let startX = 0;
  let dragging = false;

  function onStart(x) {
    ensureWidth();
    dragging = true;
    startX = x;
    track.style.transition = 'none';
  }
  function onMove(x) {
    if (!dragging) return;
    track.style.transform = `translateX(${-current * SLIDE_WIDTH + (x - startX)}px)`;
  }
  function onEnd(x) {
    if (!dragging) return;
    dragging = false;
    track.style.transition = 'transform 0.25s ease';
    const dx = x - startX;
    const th = SLIDE_WIDTH * 0.25;
    if (dx < -th) goTo(current + 1);
    else if (dx > th) goTo(current - 1);
    else goTo(current);
  }

  carousel.addEventListener('touchstart', e => onStart(e.touches[0].clientX), { passive: true });
  carousel.addEventListener('touchmove', e => {
    if (dragging && e.cancelable) e.preventDefault();
    onMove(e.touches[0].clientX);
  }, { passive: false });
  carousel.addEventListener('touchend', e => onEnd(e.changedTouches[0].clientX));
  carousel.addEventListener('mousedown', e => onStart(e.clientX));
  window.addEventListener('mousemove', e => { if (dragging) onMove(e.clientX); });
  window.addEventListener('mouseup', e => { if (dragging) onEnd(e.clientX); });

  // === Точки ===
  [...dots.children].forEach((d, i) => {
    d.addEventListener('click', () => {
      track.style.transition = 'transform 0.25s ease';
      goTo(i);
    });
  });

  // === Resize ===
  window.addEventListener('resize', () => {
    measureSlideWidth();
    goTo(current);
  });

  return {
    setScreenPosition(x, y) {
      if (frozenX !== null) return;
      carousel.style.left = `${x}px`;
      carousel.style.top = `${y}px`;
    },
    setFixedPosition(x, y) {
      frozenX = x;
      frozenY = y;
      carousel.style.left = `${x}px`;
      carousel.style.top = `${y}px`;
    },
    reposition() {
      if (frozenX !== null) {
        carousel.style.left = `${frozenX}px`;
        carousel.style.top = `${frozenY}px`;
      }
    },
  };
}