import assert from 'node:assert/strict';
import sharp from 'sharp';

export async function checkInput(page, viewer) {
  const canvas = viewer.contentFrame().locator('#canvas');
  await page
    .locator('.viewer-window[data-live-state="ready"]')
    .waitFor({ timeout: 90000 });
  assert.match(
    await page.locator('.viewer-foot [role=status]').innerText(),
    /Alt.*左键.*平移/,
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
      'pointerdown',
      'pointermove',
      'pointerup',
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
            trusted: e.isTrusted,
            right: e.button === 2 || Boolean(e.buttons & 2),
            cancelled: e.defaultPrevented,
          });
        },
        !type.startsWith('pointer'),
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
  const pan = viewer.contentFrame().getByRole('button', { name: '左键平移' });
  // A straight stroke to the right is the browser's Forward gesture.
  async function drag(
    button,
    { reverse = false, alt = false, steps = 16 } = {},
  ) {
    const from = xy(0.43, 0.55);
    const to = xy(0.59, 0.55);
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.move(...(reverse ? to : from));
    // Start pans immediately after moving in from elsewhere on the screen.
    await page.mouse.down({ button });
    // The button mapping stays fixed even if Alt is released first.
    if (alt && reverse) await page.keyboard.up('Alt');
    await page.mouse.move(...(reverse ? from : to), { steps });
    if (alt && !reverse) await page.keyboard.up('Alt');
    await page.mouse.up({ button });
    await page.mouse.move(...xy(0.87, 0.85));
    return sample();
  }
  const start = await sample(),
    still = await sample();
  const noise = difference(start, still);
  assert(noise < 1.2, 'Control frame should be stationary');
  await pan.click();
  assert.equal(await pan.getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await pan.getAttribute('aria-pressed'), 'false');

  // These drags use only the primary physical button. A browser gesture can
  // run outside the DOM, so checking contextmenu.defaultPrevented alone is
  // insufficient. Verify both the input source and the resulting camera.
  await pan.click();
  const buttonPan = await drag('left', { steps: 1 });
  assert.equal(await pan.getAttribute('aria-pressed'), 'false');
  const returned = await drag('left', { reverse: true, alt: true });
  const shortcutPan = await drag('left', { alt: true });
  const primary = await canvas.evaluate(() => window.observed);
  assert.equal(
    primary.filter((e) => e.type === 'pointerdown' && e.trusted && !e.right)
      .length,
    3,
  );
  assert(
    !primary.some((e) => e.trusted && (e.right || e.type === 'contextmenu')),
  );
  for (const type of ['mousedown', 'mouseup'])
    assert.equal(
      primary.filter((e) => e.type === type && e.right && !e.trusted).length,
      3,
    );
  await drag('right', { reverse: true });
  const right = await drag('right');
  for (const [action, a, b] of [
    ['button', buttonPan, right],
    ['Alt', shortcutPan, right],
    ['reverse', returned, still],
  ]) {
    const diff = difference(a, b);
    assert(diff < noise + 0.8, action + ' pan mismatch: ' + diff.toFixed(3));
  }
  const left = await drag('left');
  await page.mouse.move(...xy(0.49, 0.54));
  await page.mouse.wheel(0, -225);
  const zoom = await sample();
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
  assert(
    !events.some((e) => e.trusted && e.right && e.type === 'mousedown'),
    'Pointer input should not generate a second, native mouse stream',
  );
  for (const type of [
    'pointerdown',
    'pointermove',
    'pointerup',
    'contextmenu',
    'mousedown',
    'mousemove',
    'mouseup',
  ]) {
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
    await page.locator('.viewer-window').evaluate((el) =>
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
    'PASS: button and Alt+left match right pan without native secondary input, scoped context menu, rotation, zoom and touch.',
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
    const pan = child.getByRole('button', { name: '左键平移' });
    await pan.click();
    assert.equal(await pan.getAttribute('aria-pressed'), 'true');
    await child.locator('#canvas').evaluate((canvas) => {
      canvas.addEventListener(
        'mousedown',
        (e) => {
          canvas.dataset.panned = String(!e.isTrusted && e.button === 2);
        },
        { once: true },
      );
    });
    const { x, y, width, height } = await child
      .locator('#canvas')
      .boundingBox();
    await win.mouse.move(x + width * 0.42, y + height / 2);
    await win.mouse.down();
    await win.mouse.move(x + width * 0.58, y + height / 2, { steps: 10 });
    await win.mouse.up();
    await child.locator('#canvas[data-panned]').waitFor();
    assert.equal(
      await child.locator('#canvas').getAttribute('data-panned'),
      'true',
    );
    assert.equal(await pan.getAttribute('aria-pressed'), 'false');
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
    await page
      .locator('.viewer-window[data-live-state="error"]')
      .waitFor({ timeout: 45000 });
    assert.match(
      await page.locator('.viewer-foot [role=status]').innerText(),
      /中断/,
    );
  } finally {
    await page.unroute(model);
  }
  await page.locator('[data-restart]').click();
  await page
    .locator('.viewer-window[data-live-state="ready"]')
    .waitFor({ timeout: 45000 });
  await page.locator('[data-close]').click();
  await page.waitForFunction(() => window.frames.length === 0);
  console.log(
    'PASS: independent Live window, ordinary right click outside, model failure and retry.',
  );
}
