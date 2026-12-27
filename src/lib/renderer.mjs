// Keep one submitted frame, one replaceable motion sample and no frame queue.
// The on-screen canvas never holds a WebGL drawing buffer. We present an
// entire image at once, so clearing, reallocating or losing the GPU surface
// cannot expose a black rectangle, even when the poster is no longer visible.
export async function renderer(canvas, full, lost, painted) {
  let size = 0,
    frame,
    busy = false,
    queued = false,
    start,
    worker,
    local,
    task;
  let save,
    timeout,
    disposed = false,
    version = 0;
  let front;
  const fallback = async () => {
    const { createGallery } = await import('./art-engine.mjs');
    const surface = document.createElement('canvas');
    surface.width = surface.height = 1;
    local = await createGallery(surface, full);
    surface.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      fail();
    });
    front = canvas.getContext('2d', { alpha: true });
    if (!front) throw Error('Canvas unavailable');
    return {
      resize(n) {
        size = n;
      },
      draw(...args) {
        if (disposed) return;
        try {
          local.resize(size);
          local.draw(...args);
          if (canvas.width !== size) {
            canvas.width = size;
            canvas.height = size;
          }
          front.globalCompositeOperation = 'copy';
          front.drawImage(surface, 0, 0);
          painted(0);
        } catch {
          fail();
        }
      },
      release() {
        local.release();
      },
      snapshot() {
        return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      },
    };
  };
  function finish(blob) {
    clearTimeout(timeout);
    save?.(blob);
    save = undefined;
  }
  function fail() {
    if (disposed) return;
    disposed = true;
    worker?.terminate();
    finish(null);
    lost();
  }
  if (
    !window.Worker ||
    !window.OffscreenCanvas ||
    !OffscreenCanvas.prototype.transferToImageBitmap ||
    !window.ImageBitmapRenderingContext
  )
    return fallback();
  try {
    worker = new Worker(
      new URL('../scripts/art-renderer.mjs', import.meta.url),
      { type: 'module' },
    );
    await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(Error('Worker timeout')), 12000);
      const end = (ok) => {
        clearTimeout(deadline);
        if (ok) resolve();
        else reject(Error('Worker unavailable'));
      };
      worker.onmessage = ({ data }) => end(data === 'ready');
      worker.onerror = (e) => {
        e.preventDefault();
        end(false);
      };
      worker.onmessageerror = () => end(false);
      worker.postMessage({ type: 'init', full });
    });
    front = canvas.getContext('bitmaprenderer', { alpha: true });
    if (!front) throw Error('Bitmap renderer unavailable');
  } catch {
    worker?.terminate();
    return fallback();
  }
  function submit() {
    busy = true;
    queued = false;
    start = performance.now();
    worker.postMessage({ frame, size, version });
  }
  worker.onerror = (e) => {
    e.preventDefault();
    fail();
  };
  worker.onmessageerror = fail;
  worker.onmessage = ({ data }) => {
    if (data === 'lost') {
      fail();
      return;
    }
    if (data.type === 'save') {
      finish(data.blob);
      return;
    }
    busy = false;
    const bitmap = data.bitmap;
    // Drop frames superseded by theme changes and off-screen suspension.
    if (disposed || data.version !== version) bitmap.close();
    else {
      try {
        if (canvas.width !== bitmap.width) {
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
        }
        front.transferFromImageBitmap(bitmap);
        painted(performance.now() - start);
      } catch {
        bitmap.close();
        fail();
        return;
      }
    }
    if (queued && !disposed) submit();
  };
  return {
    resize(n) {
      size = n;
    },
    release() {
      version++;
      queued = false;
      if (!disposed) worker.postMessage({ type: 'release' });
    },
    draw(...next) {
      if (disposed) return;
      if (frame && (next[0] !== frame[0] || next[9] !== frame[9])) version++;
      frame = next;
      if (busy) queued = true;
      else submit();
    },
    snapshot() {
      if (save || disposed) return Promise.resolve(null);
      return new Promise((resolve) => {
        save = resolve;
        timeout = setTimeout(() => finish(null), 8000);
        worker.postMessage({ type: 'save', frame, size });
      });
    },
  };
}
