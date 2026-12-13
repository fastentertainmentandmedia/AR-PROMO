// ============================================================
// [FILE: common/js/camera-controls.js]
// Фото + переключение камеры.
// После switchCamera() MindAR может заменить video-элемент целиком.
// Ожидаем новый элемент/поток и кадры, затем уведомляем app.js.
// ============================================================

export function initCameraControls({
  renderer,
  scene,
  camera,
  container,
  button,
  switchButton,
  mindarThree,
  snapshotCanvas,
  onCameraChanged,
  onSnapshot
}) {
  const log = (...args) => console.log('[camera]', ...args);
  const warn = (...args) => console.warn('[camera]', ...args);
  const error = (...args) => console.error('[camera]', ...args);

  function getCurrentVideo() {
    return mindarThree?.video ?? null;
  }

  function getState(label) {
    const video = getCurrentVideo();
    const stream = video?.srcObject;
    const tracks = stream?.getVideoTracks?.() ?? [];

    const state = {
      label,
      videoElement: video,
      streamId: stream?.id ?? null,
      streamActive: stream?.active ?? null,
      readyState: video?.readyState ?? null,
      videoWidth: video?.videoWidth ?? null,
      videoHeight: video?.videoHeight ?? null,
      paused: video?.paused ?? null,
      ended: video?.ended ?? null,
      currentTime: video?.currentTime ?? null,
      tracks: tracks.map(track => ({
        label: track.label,
        enabled: track.enabled,
        muted: track.muted,
        readyState: track.readyState,
        settings: track.getSettings?.() ?? {}
      })),
      rendererCanvas: {
        width: renderer?.domElement?.width,
        height: renderer?.domElement?.height,
        clientWidth: renderer?.domElement?.clientWidth,
        clientHeight: renderer?.domElement?.clientHeight
      },
      webglContextLost: renderer?.getContext?.().isContextLost?.() ?? null
    };

    log(label, state);
    window.__AR_DEBUG__?.logCameraState?.(label);
    return state;
  }

  function waitForCameraAndFrames(previousVideo, previousStreamId, timeoutMs = 10000) {
    return new Promise(resolve => {
      const startedAt = performance.now();
      let candidate = null;
      let candidateStreamId = null;
      let lastTime = null;
      let advancingFrames = 0;
      let settled = false;

      const finish = (ok, reason) => {
        if (settled) return;
        settled = true;
        clearInterval(pollId);
        resolve({
          ok,
          reason,
          video: candidate,
          elementChanged: !!candidate && candidate !== previousVideo,
          previousStreamId,
          currentStreamId: candidate?.srcObject?.id ?? null,
          advancingFrames,
          elapsedMs: Math.round(performance.now() - startedAt),
          currentTime: candidate?.currentTime ?? null
        });
      };

      const pollId = setInterval(() => {
        const current = getCurrentVideo();
        if (!current) {
          if (performance.now() - startedAt >= timeoutMs) {
            finish(false, 'MindAR video element is unavailable');
          }
          return;
        }

        const streamId = current.srcObject?.id ?? null;
        const changed = current !== previousVideo || streamId !== previousStreamId;

        if (!changed) {
          if (performance.now() - startedAt >= timeoutMs) {
            finish(false, 'MindAR did not expose a new video element or MediaStream');
          }
          return;
        }

        if (candidate !== current || candidateStreamId !== streamId) {
          candidate = current;
          candidateStreamId = streamId;
          lastTime = current.currentTime;
          advancingFrames = 0;
          log('Detected new camera source', {
            elementChanged: current !== previousVideo,
            streamId,
            readyState: current.readyState,
            videoWidth: current.videoWidth,
            videoHeight: current.videoHeight
          });
        } else if (current.currentTime > lastTime + 0.01) {
          advancingFrames++;
          lastTime = current.currentTime;
        }

        if (current.readyState >= 2 &&
            current.videoWidth > 0 &&
            current.videoHeight > 0 &&
            advancingFrames >= 3) {
          finish(true, 'new camera source is producing frames');
          return;
        }

        if (performance.now() - startedAt >= timeoutMs) {
          finish(false, 'new camera source detected, but video frames did not advance');
        }
      }, 100);
    });
  }

  // -------------------------
  // Переключение камеры
  // -------------------------
  if (switchButton && mindarThree) {
    let switching = false;

    switchButton.addEventListener('click', async () => {
      if (switching) return;

      switching = true;
      switchButton.disabled = true;
      switchButton.setAttribute('aria-busy', 'true');
      if (button) button.disabled = true;

      const previousVideo = getCurrentVideo();
      const previousStreamId = previousVideo?.srcObject?.id ?? null;
      getState('BEFORE switch');

      try {
        if (typeof mindarThree.switchCamera !== 'function') {
          throw new Error('mindarThree.switchCamera is not available');
        }

        // В MindAR 1.2.5 switchCamera() может вернуть undefined.
        // Поэтому завершение определяем по фактической смене источника и кадрам.
        const result = mindarThree.switchCamera();
        log('switchCamera() return value:', result);

        if (result && typeof result.then === 'function') {
          await result;
        }

        const switchResult = await waitForCameraAndFrames(previousVideo, previousStreamId, 10000);

        if (!switchResult.ok) {
          getState('SWITCH FAILED');
          error('Camera switch did not complete:', switchResult);
          return;
        }

        // Перепривязка должна завершиться до разблокировки кнопки.
        await onCameraChanged?.(switchResult.video);

        getState('AFTER successful switch');
        log('Camera switch completed', {
          previousStreamId,
          currentStreamId: switchResult.currentStreamId,
          elementChanged: switchResult.elementChanged,
          advancingFrames: switchResult.advancingFrames,
          elapsedMs: switchResult.elapsedMs
        });

        window.__AR_DEBUG__?.logRenderState?.('after camera pipeline rebind');
      } catch (err) {
        error('Не удалось переключить камеру:', err);
        getState('SWITCH ERROR');
      } finally {
        switching = false;
        switchButton.disabled = false;
        switchButton.removeAttribute('aria-busy');
        if (button) button.disabled = false;
      }
    });
  }

  // -------------------------
  // Снимок экрана
  // -------------------------
  if (button && snapshotCanvas && renderer && container) {
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;

      try {
        const video = getCurrentVideo();
        if (!video || !video.videoWidth || !video.videoHeight) {
          throw new Error('Видео ещё не готово для снимка');
        }

        renderer.render(scene, camera);

        const width = container.clientWidth;
        const height = container.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        snapshotCanvas.width = Math.round(width * dpr);
        snapshotCanvas.height = Math.round(height * dpr);

        const ctx = snapshotCanvas.getContext('2d');
        if (!ctx) throw new Error('Не удалось получить 2D context');

        const videoAspect = video.videoWidth / video.videoHeight;
        const canvasAspect = snapshotCanvas.width / snapshotCanvas.height;

        let sx = 0;
        let sy = 0;
        let sw = video.videoWidth;
        let sh = video.videoHeight;

        if (videoAspect > canvasAspect) {
          sw = video.videoHeight * canvasAspect;
          sx = (video.videoWidth - sw) / 2;
        } else {
          sh = video.videoWidth / canvasAspect;
          sy = (video.videoHeight - sh) / 2;
        }

        ctx.drawImage(
          video,
          sx, sy, sw, sh,
          0, 0, snapshotCanvas.width, snapshotCanvas.height
        );

        ctx.drawImage(
          renderer.domElement,
          0, 0,
          snapshotCanvas.width,
          snapshotCanvas.height
        );

        const blob = await new Promise(resolve => {
          snapshotCanvas.toBlob(resolve, 'image/png');
        });

        if (!blob) throw new Error('Не удалось сформировать PNG');

        const file = new File([blob], 'ar-photo.png', { type: 'image/png' });

        if (navigator.canShare?.({ files: [file] }) && navigator.share) {
          try {
            await navigator.share({ files: [file], title: 'AR photo' });
          } catch (shareError) {
            if (shareError?.name !== 'AbortError') throw shareError;
          }
        } else {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'ar-photo.png';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        onSnapshot?.();
      } catch (err) {
        error('Ошибка создания снимка:', err);
      } finally {
        button.disabled = false;
      }
    });
  }

  return {
    getCameraState: () => getState('manual state')
  };
}
