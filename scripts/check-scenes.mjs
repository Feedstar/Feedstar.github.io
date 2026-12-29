// Optional browser checks for WebGL 2 in a real Chromium-based browser.
// Sample the visible 2D surface independently of the renderer, including the
// mobile RGBA path and the no-worker fallback.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import traces from '../src/data/curves.json' with { type: 'json' };

// Measure the silhouette inside the canvas. Moving a flat rectangle along
// the rope or rotating its wrapper cannot produce a changing curved edge.
async function checkPaper(page) {
  const sheet = page.locator('.entry').first().locator('.exhibit[data-drawn]');
  await sheet.waitFor();
  assert(await sheet.locator('.note-print').isHidden());
  const shapes = new Set();
  for (let i = 0; i < 9; i++) {
    const edge = await sheet.locator('canvas').evaluate((canvas) => {
      const { width, height } = canvas;
      const pixels = canvas
        .getContext('2d')
        .getImageData(0, 0, width, height).data;
      const ys = Array.from({ length: 9 }, (_, k) => {
        const x = Math.round(width * (0.2 + 0.075 * k));
        let y = height - 1;
        while (y && pixels[4 * (y * width + x) + 3] < 230) y--;
        return y / height;
      });
      return ys.map((y, k) =>
        Math.round(1000 * (y - ys[0] - ((ys[8] - ys[0]) * k) / 8)),
      );
    });
    if (edge.some((y) => Math.abs(y) > 6)) shapes.add(edge.join(','));
    if (shapes.size >= 2) return;
    await page.waitForTimeout(135);
  }
  assert.fail('The pinned sheet must flex while the row travels');
}

// Two idle poses where a single invalid petal sample used to spread through
// four bloom passes. The patch takes on the background colour, not pure black.
export async function checkPetals(page) {
  const files = await readdir(new URL('../dist/_astro/', import.meta.url));
  const engine = files.find((name) => /^art-engine\..+\.js$/.test(name));
  assert(engine);
  const samples = await page.evaluate(async (url) => {
    const { createGallery } = await import(url);
    const canvas = document.createElement('canvas');
    const art = await createGallery(canvas, true);
    const gl = canvas.getContext('webgl2');
    const pixels = new Uint8Array(256 * 256 * 4);
    const patches = [];
    art.resize(1144);
    for (const t of [5.595025, 6.6199]) {
      art.draw(1, t, 0.47);
      gl.readPixels(444, 444, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() || gl.isContextLost()) throw Error('Petal readback');
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i] <= 11 && pixels[i + 1] <= 18 && pixels[i + 2] <= 22)
          count++;
      patches.push(count);
    }
    art.release();
    return patches;
  }, '/_astro/' + engine);
  assert.deepEqual(
    samples,
    [0, 0],
    'Missing light in the centre of Tidal Bloom',
  );
}

export async function checkScenes({
  page,
  visit,
  click,
  visible,
  setTheme,
  worldNames,
  lessons,
}) {
  page.setDefaultTimeout(25000);
  await page.addInitScript(() => {
    localStorage.setItem('feedstar-quality', 'full');
    const info = (window.frameReport = {
      count: 0,
      hashes: [],
      invalid: [],
      maxPressure: 0,
      bursts: 0,
    });
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = 32;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    function sample(bitmap) {
      const hero = bitmap.matches('.art-canvas');
      if (hero || bitmap.closest('.assembly, [data-scene=journal] .exhibit')) {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(bitmap, 0, 0, 32, 32);
        const pixels = ctx.getImageData(0, 0, 32, 32).data;
        let opaque = 0,
          bright = 0,
          hash = 0;
        for (let n = 0; n < pixels.length; n += 4) {
          if (pixels[n + 3] > 200) opaque++;
          if (
            pixels[n] + pixels[n + 1] + pixels[n + 2] > 90 &&
            pixels[n + 3] > 84
          )
            bright++;
          hash = Math.imul(
            hash ^
              pixels[n] ^
              (pixels[n + 1] << 8) ^
              (pixels[n + 2] << 16) ^
              (pixels[n + 3] << 24),
            16777619,
          );
        }
        const corners = [0, 31, 992, 1023].map((i) => pixels[i * 4 + 3]);
        if (
          opaque < 20 ||
          opaque > 960 ||
          bright < 9 ||
          (hero && corners.some((a) => a > 8))
        )
          info.invalid.push({ index: info.count, opaque, bright, corners });
        info.hashes.push(hash);
        info.count++;
      }
    }
    for (const method of ['drawImage', 'putImageData']) {
      const original = CanvasRenderingContext2D.prototype[method];
      CanvasRenderingContext2D.prototype[method] = function (...args) {
        const result = original.apply(this, args);
        if (this !== ctx) sample(this.canvas);
        return result;
      };
    }
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (data, ...rest) {
      if (data?.frame?.length === 10) {
        info.maxPressure = Math.max(info.maxPressure, data.frame[6]);
        if (data.frame[7] < 0.24) info.bursts++;
      }
      return send.call(this, data, ...rest);
    };
  });
  const count = () => page.evaluate(() => window.frameReport.count);
  const next = async (n) => {
    const at = await count();
    await page.waitForFunction(
      (target) => window.frameReport.count >= target,
      at + n,
    );
    const { hashes, invalid } = await page.evaluate(() => window.frameReport);
    assert.deepEqual(invalid, []);
    if (n > 2) assert(new Set(hashes.slice(at)).size > 1, 'animation froze');
  };
  const switchTo = async (world, bg) => {
    await click('.appearance-trigger');
    await click('[data-ink=' + bg + ']');
    await click('[data-world-choice=' + world + ']');
    const attrs = await page
      .locator('html')
      .evaluate((el) => [el.dataset.world, el.dataset.theme]);
    assert.deepEqual(attrs, [world, bg]);
  };
  const touch = async (selector) => {
    const box = await page.locator(selector).boundingBox();
    await page.mouse.move(box.x + box.width * 0.49, box.y + box.height * 0.49);
    await page.mouse.down();
  };
  await visit('/');
  await visible('.gallery.is-live');
  await checkPetals(page);
  for (const world of worldNames) {
    for (const bg of ['ink', 'paper']) {
      await switchTo(world, bg);
      await next(4);
      if (world !== 'resonance') await visible('.sky-field > b.star');
      const color = await page
        .locator('.gallery')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.equal(parseInt(color.split('(')[1], 10) > 200, bg === 'paper');
      await page.evaluate(() => {
        window.frameReport.maxPressure = window.frameReport.bursts = 0;
      });
      await touch('.art-canvas');
      await page.waitForFunction(() => window.frameReport.maxPressure > 0.96);
      await page.mouse.up();
      await page.waitForFunction(() => window.frameReport.bursts > 0);
      await next(5);
      await click('.enter-art');
      await page.setViewportSize({ width: 1160, height: 760 });
      await next(4);
      await touch('.art-canvas');
      await page.mouse.move(643, 314, { steps: 4 });
      await page.mouse.up();
      await next(4);
      if (bg === 'paper') {
        const pending = page.waitForEvent('download');
        await click('.art-save');
        const download = await pending;
        assert.equal(
          download.suggestedFilename(),
          'feedstar-' + world + '.png',
        );
        const shot = sharp(await readFile(await download.path()));
        const meta = await shot.metadata();
        assert(
          meta.width >= 336 && meta.height === meta.width && meta.hasAlpha,
        );
        const { channels } = await shot.stats();
        assert.equal(channels[3].min, 0);
        assert.equal(channels[3].max, 255);
        assert(channels[0].max > 120);
        await download.delete();
      }
      await page.keyboard.press('Escape');
      await page.setViewportSize({ width: 1440, height: 900 });
      await next(2);
    }
  }
  await page.evaluate((names) => {
    for (let i = 0; i < 21; i++)
      window.dispatchEvent(
        new CustomEvent('feedstar:choose', { detail: names[i % 3] }),
      );
  }, worldNames);
  await next(7);
  const homeFrames = await count();
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }),
  );
  await page.waitForSelector('.gallery[data-suspended]', { state: 'attached' });
  await page.waitForTimeout(260);
  const offscreen = await count();
  await page.waitForTimeout(250);
  assert.equal(await count(), offscreen);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await next(4);
  console.log(
    'PASS:',
    homeFrames,
    'valid hero frames, both backgrounds, holds, releases, immersion, resizing and transparent exports.',
  );
  let frames = 0;
  const snapshot = () =>
    page
      .locator('.archive .entry')
      .evaluateAll((nodes) => nodes.map((el) => el.style.transform).join('/'));
  const changed = async (before) =>
    page.waitForFunction(
      (s) =>
        [...document.querySelectorAll('.archive .entry')]
          .map((el) => el.style.transform)
          .join('/') !== s,
      before,
    );
  for (const section of ['journal', 'docs', 'lab']) {
    await visit('/' + section + '/');
    await visible('.archive[data-scene=' + section + ']');
    for (const world of worldNames) {
      for (const bg of ['ink', 'paper']) {
        await switchTo(world, bg);
        await page.mouse.move(1, 1);
        if (section !== 'docs') await next(4);
        else await changed(await snapshot());
        if (section === 'journal' && world === 'bloom' && bg === 'ink')
          await checkPaper(page);
        await click('.stage-play');
        assert.equal(
          await page.locator('.archive').getAttribute('data-paused'),
          'true',
        );
        const stop = await count(),
          positions = await snapshot();
        await page.waitForTimeout(165);
        assert.equal(await count(), stop);
        assert.equal(await snapshot(), positions, section + ' paused');
        await click('.stage-play');
        if (section !== 'docs') await next(4);
        else await changed(await snapshot());
      }
    }
    frames += await count();
  }
  await click('.appearance-trigger');
  await page.waitForSelector('.archive[data-suspended]', { state: 'attached' });
  await page.waitForTimeout(5300);
  assert(
    !page.workers().some((worker) => worker.url().includes('entry-worker')),
  );
  await page.keyboard.press('Escape');
  await next(4);
  console.log(
    'PASS:',
    frames,
    'workpiece and journal frames, 18 archive combinations, pause, resume and disposal.',
  );

  await visit('/about/');
  const gait = page.locator('.gait canvas');
  await gait.scrollIntoViewIfNeeded();
  const frame = () => gait.evaluate((c) => c.toDataURL());
  for (const world of worldNames) {
    await setTheme(world);
    await gait.scrollIntoViewIfNeeded();
    const initial = await frame();
    await page.waitForTimeout(200);
    assert(initial !== (await frame()), world + ' walking');
    await click('.gait button');
    const frozen = await frame();
    await page.waitForTimeout(140);
    assert(frozen === (await frame()), world + ' gait paused');
    await click('.gait button');
  }
  for (const id of Object.keys(lessons)) {
    const { curves, digits, unit } = traces[id];
    for (const group of ['lab', 'journal']) {
      await visit('/' + group + '/' + id + '/');
      const slider = page.locator('.measurement input');
      const values = await slider.evaluate((el) => {
        const probe = (index) => {
          el.value = String(index);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          const text = el.getAttribute('aria-valuetext');
          return [
            Number(el.value),
            ...Array.from(
              document.querySelectorAll('.measurement-legend b'),
              (b) => b.textContent,
            ),
            text,
          ];
        };
        return [0, Math.round(+el.max * 0.37), +el.max].map(probe);
      });
      for (const [i, a, b, text] of values) {
        assert.deepEqual(
          [a, b],
          curves.map((line) => (line[i] / 10 ** digits).toFixed(digits)),
          id,
        );
        assert(
          text.includes('A ' + a + ' ' + unit) &&
            text.includes('B ' + b + ' ' + unit),
        );
      }
      if (group === 'journal') {
        await slider.scrollIntoViewIfNeeded();
        await click('.measurement button');
        await page.waitForFunction(
          () =>
            document.querySelector('.measurement button.playing') &&
            +document.querySelector('.measurement input').value > 0,
        );
        await slider.press('Home');
        assert.equal(await slider.inputValue(), '0');
        assert.equal(
          await page.locator('.measurement button.playing').count(),
          0,
        );
      }
    }
  }
  console.log(
    'PASS: walking diagram, all paired readings, scrubbing and playback controls.',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const url of ['/', '/docs/', '/journal/', '/lab/']) {
    await visit(url);
    await visible(
      url === '/'
        ? '.gallery.waiting'
        : '.archive[data-scene][data-paused=true]',
    );
    assert.equal(page.workers().length, 0);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Worker', { value: undefined });
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...attrs) {
      if (type.startsWith('webgl')) return null;
      return get.call(this, type, ...attrs);
    };
  });
  for (const url of ['/', '/docs/', '/journal/', '/lab/']) {
    await visit(url);
    if (url === '/') await visible('.gallery.no-gpu');
    if (url !== '/') await visible('.archive[data-scene]');
    if (url === '/docs/') {
      await page.locator('.star i').evaluateAll((nodes) =>
        Promise.all(
          nodes.map(async (el) => {
            const img = new Image();
            img.src = getComputedStyle(el).backgroundImage.split('"')[1];
            await img.decode();
          }),
        ),
      );
    } else {
      const selector =
        url === '/'
          ? '.static-frame'
          : url === '/journal/'
            ? '.entry:not([data-out]) .exhibit .photo img'
            : '.entry[data-current] .assembly img';
      await visible(selector);
      await page
        .locator(selector)
        .first()
        .evaluate((img) => img.decode());
      if (url === '/journal/') {
        const sheet = page.locator('.entry').first().locator('.note-print');
        await sheet.waitFor();
        assert.deepEqual(
          await sheet
            .locator('polyline')
            .evaluateAll((lines) => lines.map((line) => line.points.length)),
          [53, 53],
        );
      }
    }
    if (url !== '/') {
      const at = await snapshot();
      await click('[data-track="0"] [data-step="1"]');
      await changed(at);
    }
  }
  console.log('PASS: reduced motion and missing GPU fallbacks.');
}
