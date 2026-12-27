// Offline poster regeneration, independent of both the dev server and Live.
// Use --check-bounds to sample 360 poses per scene without writing files.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import works from '../src/data/works.json' with { type: 'json' };
import { initial } from '../src/lib/vignettes/frames.mjs';

const check = process.argv.includes('--check-bounds');
const out = new URL('../public/art/', import.meta.url);
const queued = new Map();
async function encode(src, key, width, quality, budget, stage = false) {
  const image = sharp(Buffer.from(src, 'base64')).resize(width);
  for (let q = quality; q >= 42; q -= 3) {
    const buf = await image
      .clone()
      .webp({ quality: q, effort: 5, alphaQuality: stage ? 77 : 100 })
      .toBuffer();
    if (buf.length <= budget * 1024) {
      queued.set(key + '.webp', buf);
      return;
    }
  }
  throw Error(key + ' exceeds image budget');
}
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === 'win32' ? 'msedge' : 'chrome'),
  headless: true,
});
try {
  const p = await browser.newPage();
  await p.route('**/*', (route) => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'http://localhost') return route.abort();
    if (pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Feedstar</title>',
      });
    if (!/^\/(?:vignettes\/)?[a-z-]+\.mjs$/.test(pathname))
      return route.abort();
    return route.fulfill({
      path: 'src/lib' + pathname,
      contentType: 'application/javascript',
    });
  });
  await p.goto('http://localhost/');
  if (!check)
    await p.evaluate(async () => {
      const { createGallery } = await import('/art-engine.mjs');
      const c = document.createElement('canvas');
      const gallery = await createGallery(c, true);
      gallery.resize(1152);
      const bg = document.createElement('canvas');
      bg.width = bg.height = 1152;
      const ctx = bg.getContext('2d');
      window.poster = (w, paper) => {
        gallery.draw(w.scene, w.time, w.form, 0, 0, 0, 0, 1, 0, paper);
        ctx.fillStyle = (
          paper
            ? ['#f5f6fd', '#f4f8f4', '#f9f4ea']
            : ['#0c0d1c', '#080f13', '#130f0d']
        )[w.scene];
        ctx.fillRect(0, 0, 1152, 1152);
        ctx.drawImage(c, 0, 0);
        return bg.toDataURL().split(',')[1];
      };
    });
  await p.evaluate((test) => {
    const c = document.createElement('canvas');
    c.width = test ? 416 : 1248;
    c.height = (c.width * 9) / 16;
    const gl = c.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    });
    if (!gl) throw Error('WebGL 2 unavailable');
    window.render = async ({ type, world, paper, time }) => {
      const { create } = await import('/vignettes/' + type + '.mjs');
      const model = await create(gl, world, paper);
      try {
        if (!test) {
          model.draw(time, 0, 0, 0);
          if (gl.getError() !== gl.NO_ERROR || gl.isContextLost())
            throw Error('Invalid frame');
          return c.toDataURL().split(',')[1];
        }
        const { width: w, height: h } = c;
        const pixels = new Uint8Array(w * h * 4);
        for (let k = 0; k < 360; k++) {
          const x = [-1, 1, 0, 1, -1, 0, 0, -1, 1][k % 9];
          const y = [-1, 1, 0, -1, 1, -1, 1, 0, 0][k % 9];
          model.draw(k * 0.347, x, y, Math.floor(k / 9) % 2);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          if (gl.getError() !== gl.NO_ERROR || gl.isContextLost())
            throw Error('GPU readback failed');
          let visible = 0;
          for (let j = 0; j < w * h; j++) {
            if (pixels[4 * j + 3] < 218) continue;
            visible++;
            if (j < w || j >= w * (h - 1) || j % w === 0 || j % w === w - 1)
              throw Error(type + ' ' + world + ' clipped at frame ' + k);
          }
          if (visible < 300) throw Error(type + ' ' + world + ' empty frame');
        }
        return true;
      } finally {
        model.close();
      }
    };
  }, check);
  for (const [world, work] of works.entries()) {
    for (const paper of check ? [0] : [0, 1]) {
      const name = work.id + (paper ? '-paper' : '');
      if (!check) {
        const hero = await p.evaluate(
          ([w, bg]) => window.poster(w, bg),
          [work, paper],
        );
        for (const [w, quality, budget] of [
          [96, 82, 4],
          [500, 83, 24],
          [960, 89, 84],
          [1152, 93, 200],
        ])
          await encode(
            hero,
            name + (w === 1152 ? '' : '-' + w),
            w,
            quality,
            budget,
          );
      }
      for (const [type, times] of Object.entries(initial)) {
        const image = await p.evaluate((options) => window.render(options), {
          type,
          world,
          paper,
          time: times[world],
        });
        if (check) assert.equal(image, true);
        else
          await encode(image, 'stages/' + type + '-' + name, 832, 87, 54, true);
      }
      console.log('PASS:', name, check ? '360 poses per scene' : 'posters');
    }
  }
} finally {
  await browser.close();
}
if (!check) {
  await mkdir(new URL('stages/', out), { recursive: true });
  for (const [key, buffer] of queued)
    await writeFile(new URL(key, out), buffer);
  console.log('Wrote', queued.size, 'local posters.');
}
