// One GPU surface in the worker. Publish only finished, transparent frames.
import { createGallery } from '../lib/art-engine.mjs';
let canvas, gallery;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'release') {
      gallery.release();
      return;
    }
    if (data.type === 'init') {
      canvas = new OffscreenCanvas(1, 1);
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
      const bitmap = canvas.transferToImageBitmap();
      self.postMessage({ bitmap, version: data.version }, [bitmap]);
    }
  } catch {
    self.postMessage('lost');
  }
};
