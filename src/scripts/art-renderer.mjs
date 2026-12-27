// One GPU surface in the worker. Publish only finished, transparent frames.
import { createGallery } from '../lib/art-engine.mjs';
import { capture, publish } from '../lib/frame-surface.mjs';
let canvas, gallery, take;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'release') {
      gallery.release();
      return;
    }
    if (data.type === 'init') {
      canvas = new OffscreenCanvas(1, 1);
      take = capture(data.pixels, true);
      canvas.addEventListener('webglcontextlost', () =>
        self.postMessage('lost'),
      );
      gallery = await createGallery(canvas, data.full);
      self.postMessage('ready');
      return;
    }
    gallery.resize(data.size);
    gallery.draw(...data.frame);
    if (data.type === 'save') {
      let blob;
      try {
        blob = await canvas.convertToBlob({ type: 'image/png' });
      } catch {
        blob = null;
      }
      self.postMessage({ type: 'save', blob });
    } else {
      publish(take(canvas), { version: data.version });
    }
  } catch {
    self.postMessage('lost');
  }
};
