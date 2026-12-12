// ============================================================
// [FILE: custom/js/content-carousel.js]
// Носитель контента: карусель. Реализует интерфейс initContent.
// Если заказчику нужна карточка/видео — создаётся другой файл
// с той же сигнатурой, и меняется одна строка импорта в app.js.
// ============================================================

const SLIDE_WIDTH = 232;

export function initContent({ overlay, config, trackGoal }) {
  const slides = config.slides || [];

  // === Строим DOM карусели ===
  const carousel = document.createElement('div');
  carousel.className = 'ar-carousel';
  carousel.id = 'arCarousel';

  const handle = document.createElement('button');
  handle.className = 'carousel-handle';
  handle.setAttribute('aria-label', 'Свернуть/развернуть карусель');
  handle.textContent = '▾';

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

  carousel.appendChild(handle);
  carousel.appendChild(track);
  carousel.appendChild(dots);
  overlay.appendChild(carousel);

  // === Состояние ===
  let current = 0;
  let collapsed = false;
  let frozenX = null;
  let frozenY = null;

  // === Свайп ===
  let startX = 0;
  let dragging = false;

  function goTo(index) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    track.style.transform = `translateX(${-current * SLIDE_WIDTH}px)`;
    [...dots.children].forEach((d, i) => {
      d.classList.toggle('active', i === current);
    });
    [...track.children].forEach((slide, i) => {
      slide.classList.toggle('active-slide', i === current);
    });
    trackGoal?.('slide_view', { number: current });
  }

  function onStart(x) {
    dragging = true;
    startX = x;
    track.style.transition = 'none';
  }
  function onMove(x) {
    if (!dragging || collapsed) return;
    track.style.transform = `translateX(${-current * SLIDE_WIDTH + (x - startX)}px)`;
  }
  function onEnd(x) {
    if (!dragging) return;
    dragging = false;
    track.style.transition = 'transform 0.25s ease';
    if (collapsed) return;
    const dx = x - startX;
    const th = SLIDE_WIDTH * 0.25;
    if (dx < -th) goTo(current + 1);
    else if (dx > th) goTo(current - 1);
    else goTo(current);
  }

  carousel.addEventListener('touchstart', e => onStart(e.touches[0].clientX), { passive: true });
  carousel.addEventListener('touchmove',  e => onMove(e.touches[0].clientX),  { passive: true });
  carousel.addEventListener('touchend',   e => onEnd(e.changedTouches[0].clientX));
  carousel.addEventListener('mousedown',  e => onStart(e.clientX));
  window.addEventListener('mousemove',    e => { if (dragging) onMove(e.clientX); });
  window.addEventListener('mouseup',      e => { if (dragging) onEnd(e.clientX); });

  [...dots.children].forEach((d, i) => {
    d.addEventListener('click', () => {
      track.style.transition = 'transform 0.25s ease';
      goTo(i);
    });
  });

  // === Перетаскивание за иконку ===
  let dragCarousel = false;
  let handleMoved = false;
  let dragStartX = 0, dragStartY = 0;
  let dragOriginX = 0, dragOriginY = 0;

  function hStart(cx, cy) {
    dragCarousel = true;
    handleMoved = false;
    dragStartX = cx; dragStartY = cy;
    dragOriginX = frozenX ?? 0;
    dragOriginY = frozenY ?? 0;
    carousel.style.transition = 'none';
  }
  function hMove(cx, cy) {
    if (!dragCarousel) return;
    const dx = cx - dragStartX;
    const dy = cy - dragStartY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) handleMoved = true;
    frozenX = dragOriginX + dx;
    frozenY = dragOriginY + dy;
    carousel.style.left = `${frozenX}px`;
    carousel.style.top = `${frozenY}px`;
  }
  function hEnd() {
    if (!dragCarousel) return;
    dragCarousel = false;
    carousel.style.transition = '';
  }

  handle.addEventListener('touchstart', e => {
    const t = e.touches[0]; hStart(t.clientX, t.clientY);
  }, { passive: true });
  handle.addEventListener('touchmove', e => {
    const t = e.touches[0]; hMove(t.clientX, t.clientY);
  }, { passive: true });
  handle.addEventListener('touchend', () => hEnd());
  handle.addEventListener('mousedown', e => { hStart(e.clientX, e.clientY); e.preventDefault(); });
  window.addEventListener('mousemove', e => { if (dragCarousel) hMove(e.clientX, e.clientY); });
  window.addEventListener('mouseup', () => hEnd());

  // === Свернуть/развернуть ===
  handle.addEventListener('click', () => {
    if (handleMoved) { handleMoved = false; return; }
    collapsed = !collapsed;
    carousel.classList.toggle('collapsed', collapsed);
    handle.textContent = collapsed ? '▸' : '▾';
    trackGoal?.('carousel_toggle', { type: collapsed ? 'collapse' : 'expand' });
  });

  // === Публичный API ===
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