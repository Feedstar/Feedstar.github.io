import assert from 'node:assert/strict';
import sharp from 'sharp';

export async function checkInput(page, viewer) {
  const canvas = viewer.contentFrame().locator('#canvas');
  await page.waitForFunction(
    () =>
      document.querySelector('.viewer-window')?.getAttribute('aria-busy') ===
      'false',
    null,
    { timeout: 90000 },
  );
  assert.match(
    await page.locator('.viewer-foot [role=status]').innerText(),
    /右键平移/,
  );
  assert.equal(await canvas.evaluate(() => self.origin), 'null');
  const box = await viewer.boundingBox();
  const xy = (x, y) => [box.x + x * box.width, box.y + y * box.height];
  // Pause via the official Studio control so model motion cannot mask a dead camera.
  await page.mouse.click(...xy(0.053, 0.176));
  await page.mouse.move(...xy(0.87, 0.85));
  await page.waitForTimeout(460);
  await canvas.evaluate((c) => {
    window.observed = [];
    for (const type of [
      'mousedown',
      'mousemove',
      'mouseup',
      'contextmenu',
      'wheel',
      'touchstart',
      'touchmove',
      'touchend',
    ]) {
      c.addEventListener(
        type,
        (e) => {
          window.observed.push({
            type,
            right: e.button === 2 || Boolean(e.buttons & 2),
            cancelled: e.defaultPrevented,
          });
        },
        true,
      );
    }
  });
  async function sample() {
    await page.waitForTimeout(320);
    return sharp(await viewer.screenshot())
      .resize(500, 275, { fit: 'fill' })
      .extract({ left: 112, top: 35, width: 274, height: 188 })
      .removeAlpha()
      .raw()
      .toBuffer();
  }
  const difference = (a, b) =>
    a.reduce((v, n, i) => v + Math.abs(n - b[i]), 0) / a.length;
  async function drag(button) {
    await page.mouse.move(...xy(0.44, 0.56));
    await page.mouse.down({ button });
    await page.mouse.move(...xy(0.62, 0.39), { steps: 16 });
    await page.mouse.up({ button });
    await page.mouse.move(...xy(0.87, 0.85));
    return sample();
  }
  const start = await sample(),
    still = await sample();
  const right = await drag('right');
  const left = await drag('left');
  await page.mouse.move(...xy(0.49, 0.54));
  await page.mouse.wheel(0, -225);
  const zoom = await sample();
  const noise = difference(start, still);
  assert(noise < 1.2, 'Control frame should be stationary');
  for (const [action, a, b] of [
    ['pan', still, right],
    ['rotate', right, left],
    ['zoom', left, zoom],
  ]) {
    assert(difference(a, b) > noise + 1, 'Camera did not ' + action);
  }
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    for (let i = 0; i <= 12; i++) {
      const [x, y] = xy(0.46 - i * 0.009, 0.52 + i * 0.004);
      await session.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x, y }],
      });
    }
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    assert(
      difference(zoom, await sample()) > noise + 1,
      'Touch camera gesture',
    );
  } finally {
    await session.send('Emulation.setTouchEmulationEnabled', {
      enabled: false,
    });
    await session.detach();
  }
  const events = await canvas.evaluate(() => window.observed);
  for (const type of ['contextmenu', 'mousedown', 'mousemove', 'mouseup']) {
    const subset = events.filter(
      (e) => e.type === type && (type === 'contextmenu' || e.right),
    );
    assert(
      subset.length > 0 && subset.every((e) => e.cancelled),
      'Browser default for ' +
        type +
        ' must be cancelled while preserving delivery to Live',
    );
  }
  for (const type of [
    'mousedown',
    'mousemove',
    'mouseup',
    'wheel',
    'touchstart',
    'touchmove',
    'touchend',
  ])
    assert(
      events.some((e) => e.type === type && !e.right),
      type + ' should reach Studio',
    );
  assert.equal(
    await page
      .locator('.viewer-window')
      .evaluate((el) =>
        el.dispatchEvent(
          new MouseEvent('contextmenu', {
            cancelable: true,
            bubbles: true,
            button: 2,
          }),
        ),
      ),
    false,
  );
  console.log(
    'PASS: right-drag pans in Studio, native menu cancelled, left rotation, wheel zoom and touch navigation.',
  );
}
export async function checkWindow(page) {
  const url = await page
    .locator('.bench-links .open-live')
    .getAttribute('href');
  const popup = page.waitForEvent('popup');
  await page.locator('.bench-links .open-live').click();
  const win = await popup;
  try {
    await win.waitForURL(url);
    const child = win.locator('iframe').contentFrame();
    await child.locator('#canvas').waitFor({ state: 'visible' });
    await child
      .locator('#progress')
      .waitFor({ state: 'hidden', timeout: 60000 });
    assert.equal(
      await child.locator('#canvas').evaluate(() => self.origin),
      'null',
    );
    await child.locator('#canvas').evaluate((canvas) => {
      canvas.addEventListener(
        'contextmenu',
        (e) => {
          canvas.dataset.blocked = String(e.defaultPrevented);
        },
        { once: true },
      );
    });
    await child.locator('#canvas').click({ button: 'right' });
    assert.equal(
      await child.locator('#canvas').getAttribute('data-blocked'),
      'true',
    );
  } finally {
    await win.close();
  }
  assert(
    await page
      .locator('.bench-title, #bench-title')
      .first()
      .evaluate((el) =>
        el.dispatchEvent(
          new MouseEvent('contextmenu', {
            cancelable: true,
            bubbles: true,
            button: 2,
          }),
        ),
      ),
    'Native context menu outside the Live window',
  );
  const model = new URL(url).searchParams.get('model');
  // A running WASM canvas without the requested model must not signal success.
  await page.route(model, (route) => route.abort('failed'));
  try {
    await page.locator('button.launch').click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('.viewer-foot [role=status]')
          .textContent.includes('中断'),
      null,
      { timeout: 45000 },
    );
  } finally {
    await page.unroute(model);
  }
  await page.locator('[data-restart]').click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.viewer-foot [role=status]')
        .textContent.includes('右键平移'),
    null,
    { timeout: 45000 },
  );
  await page.locator('[data-close]').click();
  await page.waitForFunction(() => window.frames.length === 0);
  console.log(
    'PASS: independent Live window, ordinary right click outside, model failure and retry.',
  );
}
