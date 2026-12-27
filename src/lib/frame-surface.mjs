// A stable 2D backing store for transparent art. On touch devices keep GPU
// mailboxes out of the compositor. Copy only a finished frame into RGBA,
// in a worker where supported or on a detached canvas on older WebKit.
export function needsPixels() {
  return (
    navigator.maxTouchPoints > 0 ||
    matchMedia('(pointer: coarse), (max-width: 740px)').matches
  );
}

export function surface(canvas, pixels) {
  const ctx = canvas.getContext('2d', {
    alpha: true,
    willReadFrequently: pixels,
  });
  if (!ctx) throw Error('Canvas unavailable');
  return (image, x = 0, y = 0, width = image.width, height = image.height) => {
    // Never resize the visible element in anticipation of a future frame.
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (image.data) {
      ctx.putImageData(image, -x, -y, x, y, width, height);
    } else {
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
    }
  };
}

// Reject empty or corrupt transparent surfaces without blanking the front.
// The 3x3 samples detect opaque zero-filled tiles as well as a black frame.
export function validFrame({ width, height, data }, hero = false) {
  if (hero) {
    const center = ((height >> 1) * width + (width >> 1)) * 4 + 3;
    if (
      data[center] < 240 ||
      data[3] > 5 ||
      data[width * 4 - 1] > 5 ||
      data[data.length - 1] > 5 ||
      data[data.length - width * 4 + 3] > 5
    )
      return false;
  }
  let count = 0;
  const stride = Math.max(4, Math.floor(Math.min(width, height) / 60));
  const dark = (i) =>
    data[i + 3] === 255 && (data[i] | data[i + 1] | data[i + 2]) < 4;
  for (let y = stride; y < height - stride; y += stride) {
    for (let x = stride; x < width - stride; x += stride) {
      const i = (y * width + x) * 4;
      if (data[i + 3] > 95) count++;
      if (dark(i)) {
        let block = true;
        for (let row = -1; row <= 1 && block; row++)
          for (let col = -1; col <= 1; col++)
            if (!dark(i + 4 * stride * (row * width + col))) {
              block = false;
              break;
            }
        if (block) return false;
      }
    }
  }
  return count > 8;
}

export function capture(pixels, hero = false) {
  if (!pixels) return (canvas) => canvas.transferToImageBitmap?.() ?? canvas;
  const copy =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(1, 1)
      : document.createElement('canvas');
  const blit = surface(copy, true);
  const ctx = copy.getContext('2d');
  let skipped = 0;
  return (canvas) => {
    blit(canvas);
    const image = ctx.getImageData(0, 0, copy.width, copy.height);
    if (!validFrame(image, hero)) {
      if (++skipped >= 3) throw Error('Invalid surface');
      return null;
    }
    skipped = 0;
    return image;
  };
}

export function publish(image, fields = {}) {
  postMessage({ ...fields, image }, image ? [image.data?.buffer ?? image] : []);
}
