import { exploreScene } from './check-scene-links.mjs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { validFrame } from '../src/lib/frame-surface.mjs';

// Look at the browser's composited output, not just the worker replies.
// Both site backgrounds have a blue channel above 7. A run of solid black
// pixels this large is not part of any of the three hero scenes.
function largestTile(bytes, width, height) {
  const row = new Uint16Array(width + 1);
  let max = 0;
  for (let y = 0, i = 0; y < height; y++) {
    let diagonal = 0;
    for (let x = 1; x <= width; x++, i += 3) {
      const old = row[x];
      row[x] =
        (bytes[i] | bytes[i + 1] | bytes[i + 2]) < 8
          ? 1 + Math.min(diagonal, old, row[x - 1])
          : 0;
      diagonal = old;
      max = Math.max(max, row[x]);
    }
  }
  return max;
}
function checks() {
  const frame = {
    width: 192,
    height: 192,
    data: new Uint8ClampedArray(192 * 192 * 4),
  };
  assert(!validFrame(frame, true));
  frame.data.fill(255);
  assert(!validFrame(frame, true));
  for (let y = 0; y < 192; y++)
    for (let x = 0; x < 192; x++) {
      if (Math.hypot(x - 96, y - 96) > 86)
        frame.data[4 * (y * 192 + x) + 3] = 0;
    }
  assert(validFrame(frame, true));
  for (let y = 53; y < 76; y++)
    for (let x = 79; x < 103; x++) {
      const i = 4 * (y * 192 + x);
      frame.data.fill(0, i, i + 3);
    }
  assert(!validFrame(frame, true));
  assert.equal(largestTile(new Uint8Array(45 * 33 * 3), 45, 33), 33);
}
async function covers({ page, visit, touch, worldNames }) {
  let count = 0;
  for (const section of ['lab', 'journal', 'docs']) {
    for (const world of worldNames) {
      await visit('/' + section + '/');
      await page.evaluate((w) => {
        document.querySelector('[data-world-choice=' + w + ']').click();
        document.querySelector('[data-layout-choice=gallery]').click();
      }, world);
      const length = await exploreScene(page, section, (key) =>
        page.waitForFunction((key) => {
          const item = document.querySelector('[data-exhibit="' + key + '"]');
          return (
            item.hasAttribute('data-visible') &&
            item.hasAttribute('data-drawn') &&
            item.querySelector('canvas').paints >= 3
          );
        }, key),
      );
      count += length;
      await page.locator('[data-layout-choice=gallery]').click();
      const transform = () =>
        page
          .locator('.archive .entry')
          .evaluateAll((nodes) =>
            nodes.map((node) => node.style.transform).join('/'),
          );
      assert.equal(
        await page
          .locator('.archive-tools')
          .evaluate((el) => getComputedStyle(el, '::before').content),
        'none',
        'Keep the layout label clear of the interaction hint',
      );
      const box = await page.locator('.scene-viewport').boundingBox();
      const x = box.x + 0.42 * box.width,
        y = box.y + (section === 'journal' ? 140 : box.height * 0.48);
      const start = await page.evaluate(() => scrollY);
      const src = page.url();
      const at = await transform();
      await touch('touchStart', x, y);
      for (let j = 1; j <= 10; j++)
        await touch('touchMove', x + box.width * 0.038 * j, y + 2);
      assert.equal(
        await page.locator('.archive[data-dragging]').count(),
        1,
        section + ' lost touch capture during drag',
      );
      await touch('touchEnd');
      await page.waitForTimeout(135);
      assert.notEqual(await transform(), at, section + ' did not move');
      assert.equal(src, page.url(), 'Horizontal drag followed the link');
      assert(
        Math.abs((await page.evaluate(() => scrollY)) - start) < 2,
        'Horizontal drag scrolled the list',
      );
      // A tap during native momentum stops the fling. Wait for the actual
      // scrollend before measuring the link and tapping to navigate.
      await page.evaluate(() => {
        window.settled = false;
        document.addEventListener(
          'scrollend',
          () => {
            window.settled = true;
          },
          { once: true },
        );
      });
      await touch('touchStart', x, y);
      for (let j = 1; j <= 10; j++) await touch('touchMove', x + 3, y - j * 13);
      await touch('touchEnd');
      await page.waitForFunction(
        (before) => window.settled && scrollY > before + 42,
        start,
      );
      assert.equal(src, page.url(), 'Vertical swipe followed the link');
      await page.waitForFunction(() => {
        const header = document.querySelector('.site-header.is-scrolled');
        if (!header) return false;
        const style = getComputedStyle(header);
        return (
          !style.backgroundColor.startsWith('rgba') &&
          style.backdropFilter === 'none'
        );
      });
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.locator('[data-layout-choice=gallery]').click();
      await page.locator('.stage-play').click();
      const first = page
        .locator(
          section === 'journal'
            ? '.archive .entry'
            : '.archive .entry[data-current]',
        )
        .first();
      const href = await first.evaluate((el) => el.pathname);
      const target = first.locator('h2');
      await target.scrollIntoViewIfNeeded();
      const tap = await target.boundingBox();
      await touch(
        'touchStart',
        tap.x + tap.width * 0.55,
        tap.y + tap.height * 0.43,
      );
      const opened = page.waitForURL('**' + href);
      await touch('touchEnd');
      await opened;
      await page.waitForSelector('[data-auto-art] [data-drawn]');
      console.log(
        'Touch',
        section,
        world,
        length,
        'loaded, dragged, scrolled, tapped',
      );
    }
  }
  console.log(
    'PASS:',
    count,
    'mobile gallery covers and native touch navigation.',
  );
}

export async function mobileArt({ page, visit, click, worldNames }) {
  checks();
  const client = await page.context().newCDPSession(page);
  const dimensions = (width, height) =>
    client.send('Emulation.setDeviceMetricsOverride', {
      mobile: true,
      width,
      height,
      deviceScaleFactor: 3,
      screenWidth: width,
      screenHeight: height,
    });
  await dimensions(390, 844);
  await client.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 5,
  });
  await page.addInitScript(() => {
    localStorage.setItem('feedstar-quality', 'full');
    window.heroFrames = 0;
    window.inputs = [];
    const put = CanvasRenderingContext2D.prototype.putImageData;
    CanvasRenderingContext2D.prototype.putImageData = function (...args) {
      const result = put.apply(this, args);
      if (this.canvas.classList.contains('art-canvas')) window.heroFrames++;
      if (this.canvas.parentElement?.classList.contains('exhibit'))
        this.canvas.paints = (this.canvas.paints || 0) + 1;
      return result;
    };
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (data, ...rest) {
      if (data.frame?.length === 10) {
        const [scene, , , x, , , pressure, burst, , paper] = data.frame;
        window.inputs.push({ scene, x, pressure, burst, paper });
      }
      return send.call(this, data, ...rest);
    };
  });
  await visit('/');
  await page.waitForSelector('.gallery.is-live');
  await page.waitForFunction(() => window.heroFrames >= 4);
  const sample = new Set(),
    blocked = [];
  let frames = 0,
    maximum = 0;
  async function inspect(encoded) {
    const { data, info } = await sharp(encoded)
      .resize({
        width: 430,
        height: 894,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const tile = largestTile(data, info.width, info.height);
    if (tile > 12) blocked.push([frames, tile]);
    maximum = Math.max(tile, maximum);
    frames++;
  }
  client.on('Page.screencastFrame', ({ sessionId, data }) => {
    void client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (sample.size > 3) return;
    const task = inspect(Buffer.from(data, 'base64')).finally(() =>
      sample.delete(task),
    );
    sample.add(task);
  });
  const touch = (type, x, y) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd' ? [] : [{ x, y, radiusX: 3, radiusY: 3 }],
    });
  const run = async (world, theme) => {
    await click('.appearance-trigger');
    await click('[data-ink=' + theme + ']');
    await click('[data-world-choice=' + world + ']');
    const n = await page.evaluate(() => window.heroFrames);
    await page.waitForFunction((n) => window.heroFrames > n + 3, n);
    const rect = await page.locator('.art-canvas').boundingBox();
    const x = rect.x + 0.46 * rect.width,
      y = rect.y + 0.5 * rect.height;
    await page.evaluate(() => (window.inputs.length = 0));
    await touch('touchStart', x, y);
    await page.waitForFunction(() =>
      window.inputs.some((f) => f.pressure > 0.96),
    );
    await touch('touchEnd');
    await page.waitForFunction(() => window.inputs.some((f) => f.burst < 0.23));
    const start = await page.evaluate(() => window.inputs.at(-1).x);
    await touch('touchStart', x, y);
    for (let i = 1; i <= 8; i++) await touch('touchMove', x + i * 12, y + 2);
    await touch('touchEnd');
    await page.waitForFunction(
      (before) => Math.abs(window.inputs.at(-1).x - before) > 0.24,
      start,
    );
    assert.equal(await page.evaluate(() => scrollY), 0);
    await inspect(await page.screenshot());
  };
  try {
    await client.send('Page.startScreencast', {
      format: 'png',
      maxWidth: 540,
      maxHeight: 960,
      everyNthFrame: 3,
    });
    for (const world of worldNames) {
      for (const theme of ['ink', 'paper']) await run(world, theme);
      await click('.enter-art');
      await dimensions(844, 390);
      await page.waitForTimeout(360);
      await inspect(await page.screenshot());
      await dimensions(390, 844);
      await page.waitForTimeout(360);
      await click('.art-exit');
    }
    // Include actual poster/live transitions and changing backing-store size.
    await click('.appearance-trigger');
    await click('[data-level=lite]');
    await page.waitForSelector('.gallery.waiting');
    await click('[data-level=full]');
    await click('.appearance-trigger');
    await page.waitForSelector('.gallery.is-live');
    await page.waitForTimeout(250);
    await client.send('Page.stopScreencast');
    await Promise.all(sample);
    assert(frames >= 36, 'Not enough captured mobile frames');
    assert.deepEqual(blocked, []);
    console.log(
      'PASS:',
      frames,
      'mobile screen frames, three themes, two backgrounds, touch, resize, immersive and quality switches. Largest black tile:',
      maximum,
      'px.',
    );
    await covers({ page, visit, touch, worldNames });
  } finally {
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await client.send('Emulation.clearDeviceMetricsOverride');
    await client.detach();
  }
}
