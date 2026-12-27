import assert from 'node:assert/strict';
import sharp from 'sharp';

// Use the official renderer. A click event alone does not prove that Studio
// selected the body, or that Ctrl moved it instead of moving the camera.
async function sample(viewer) {
  const {
    data,
    info: { width, height },
  } = await sharp(await viewer.screenshot({ scale: 'css' }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // The brass sample is the only orange object on the right of the arm.
  // Once selected, Studio draws a yellow outline around it.
  let orange = 0,
    outline = 0,
    xSum = 0,
    ySum = 0;
  for (let y = Math.floor(0.45 * height); y < 0.9 * height; y++) {
    for (let x = Math.floor(0.51 * width); x < 0.77 * width; x++) {
      const index = 3 * (y * width + x);
      const r = data[index],
        g = data[index + 1],
        b = data[index + 2];
      if (r > 145 && g > 70 && g > b * 1.5 && r > g * 1.25) {
        orange++;
        xSum += x;
        ySum += y;
      }
      if (r > 145 && g > 140 && g > b * 1.6 && Math.abs(r - g) < 30) outline++;
    }
  }
  return {
    data,
    width,
    height,
    orange,
    outline,
    x: xSum / orange,
    y: ySum / orange,
  };
}

function difference(a, b, left = 0.22, top = 0.12, right = 0.78, bottom = 0.9) {
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  let sum = 0,
    count = 0;
  for (let y = Math.floor(a.height * top); y < a.height * bottom; y++) {
    const end = 3 * (y * a.width + Math.floor(a.width * right));
    for (let i = 3 * (y * a.width + Math.floor(a.width * left)); i < end; i++) {
      sum += Math.abs(a.data[i] - b.data[i]);
      count++;
    }
  }
  return sum / count;
}

async function exercise(page, viewer, touch) {
  const frame = viewer.contentFrame();
  const canvas = frame.locator('#canvas');
  await frame
    .locator('#progress[hidden]')
    .waitFor({ state: 'attached', timeout: 90000 });
  assert.equal(await canvas.evaluate(() => self.origin), 'null');
  assert.equal(
    await frame.locator('button').count(),
    0,
    'No remapping controls over Studio',
  );
  const box = await canvas.boundingBox();
  const at = (x, y) => [box.x + x, box.y + y];
  const wait = (ms) => page.waitForTimeout(ms);
  const capture = async () => {
    await page.mouse.move(...at(box.width * 0.87, box.height * 0.85));
    await wait(320);
    return sample(viewer);
  };
  async function drag(button, x, y, dx, dy, ctrl = false) {
    await page.mouse.move(...at(x, y));
    if (ctrl) await page.keyboard.down('Control');
    await wait(100);
    await page.mouse.down({ button });
    await wait(85);
    await page.mouse.move(...at(x + dx, y + dy), { steps: 24 });
    await wait(100);
    await page.mouse.up({ button });
    if (ctrl) await page.keyboard.up('Control');
    return capture();
  }

  // Pause using the fixed-size Studio toolbar, then wait for the pose to settle.
  await page.mouse.click(...at(65, 124), { delay: 70 });
  const initial = await capture();
  const still = await capture();
  const noise = difference(initial, still);
  assert(
    noise < 1.2 && still.orange > 300 && still.outline < 30,
    'Expected an unselected stationary cube',
  );

  await canvas.evaluate((el) => {
    window.observed = [];
    for (const type of [
      'pointerdown',
      'mousedown',
      'mousemove',
      'mouseup',
      'dblclick',
      'wheel',
      'touchstart',
      'touchmove',
      'touchend',
      'contextmenu',
    ]) {
      el.addEventListener(
        type,
        (e) => {
          window.observed.push({
            type,
            trusted: e.isTrusted,
            cancelled: e.defaultPrevented,
            right: e.button === 2 || Boolean(e.buttons & 2),
            ctrl: Boolean(e.ctrlKey),
          });
        },
        true,
      );
    }
  });
  const origin = at(still.x, still.y);
  await page.mouse.move(...origin);
  await wait(120);
  await page.mouse.dblclick(...origin, { delay: 60 });
  const selected = await capture();
  assert(selected.outline > 150, 'Double-click should outline the brass cube');

  const rotated = await drag(
    'left',
    still.x,
    still.y,
    box.height * 0.167,
    -box.height * 0.075,
    true,
  );
  const moved = await drag(
    'right',
    rotated.x,
    rotated.y,
    box.height * 0.115,
    -box.height * 0.144,
    true,
  );
  const armDiff = (a, b) => difference(a, b, 0.28, 0.2, 0.51, 0.8);
  for (const pose of [rotated, moved]) {
    assert(pose.outline > 150, 'Cube should remain selected');
    assert(
      armDiff(still, pose) < noise + 1,
      'Ctrl drag moved the camera or arm',
    );
  }
  assert(
    difference(selected, rotated, 0.55, 0.65, 0.68, 0.86) > 3,
    'Ctrl+left did not rotate the sample',
  );
  assert(
    Math.hypot(rotated.x - selected.x, rotated.y - selected.y) <
      box.height * 0.04,
    'Rotation translated the sample',
  );
  assert(
    moved.x > rotated.x + box.height * 0.025 &&
      moved.y < rotated.y - box.height * 0.05,
    'Ctrl+right did not move the sample up and right',
  );

  // Releasing Ctrl restores native camera controls with the body still selected.
  const x = box.width * 0.44,
    y = box.height * 0.53;
  const pan = await drag('right', x, y, box.width * 0.1, 0);
  const orbit = await drag('left', x, y, box.width * 0.1, -box.height * 0.08);
  await page.mouse.move(...at(x, y));
  await page.mouse.wheel(0, -225);
  const zoom = await capture();
  for (const [action, before, after] of [
    ['pan', moved, pan],
    ['rotate', pan, orbit],
    ['zoom', orbit, zoom],
  ]) {
    assert(difference(before, after) > noise + 1, 'Camera did not ' + action);
  }
  if (touch) {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Emulation.setTouchEmulationEnabled', {
        enabled: true,
      });
      for (let i = 0; i <= 12; i++) {
        const [px, py] = at(x - i * 9, y + i * 3);
        await session.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: px, y: py }],
        });
      }
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      assert(
        difference(zoom, await capture()) > noise + 1,
        'Touch camera gesture',
      );
    } finally {
      await session.send('Emulation.setTouchEmulationEnabled', {
        enabled: false,
      });
      await session.detach();
    }
  }
  const events = await canvas.evaluate(() => window.observed);
  assert(
    events.every((e) => e.trusted),
    'Studio received synthetic input',
  );
  assert(
    !events.some((e) => e.type === 'pointerdown' && e.cancelled),
    'A pointer press was intercepted',
  );
  for (const type of ['pointerdown', 'mousedown', 'mousemove', 'mouseup']) {
    for (const right of [false, true])
      for (const ctrl of [false, true]) {
        assert(
          events.some(
            (e) => e.type === type && e.right === right && e.ctrl === ctrl,
          ),
          'Missing ' +
            (ctrl ? 'Ctrl+' : '') +
            (right ? 'right ' : 'left ') +
            type,
        );
      }
  }
  for (const type of [
    'dblclick',
    'wheel',
    ...(touch ? ['touchstart', 'touchmove', 'touchend'] : []),
  ])
    assert(
      events.some((e) => e.type === type),
      type + ' did not reach Studio',
    );
  const menus = events.filter((e) => e.type === 'contextmenu');
  assert(
    menus.length && menus.every((e) => e.cancelled),
    'Native context menu inside the canvas',
  );
  console.log(
    'PASS: native selection, Ctrl+left rotation, Ctrl+right translation, camera orbit/pan/zoom' +
      (touch ? ' and touch.' : '.'),
  );
}

export async function checkInput(page, viewer) {
  await page
    .locator('.viewer-window[data-live-state="ready"]')
    .waitFor({ timeout: 90000 });
  const hint = await page.locator('.viewer-foot [role=status]').innerText();
  assert.match(hint, /左键.*右键平移.*滚轮.*双击.*Ctrl \+ 左键.*Ctrl \+ 右键/);
  assert.doesNotMatch(hint, /Alt/);
  await exercise(page, viewer, true);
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
}
// Releases outside an isolated frame can belong to the parent document.
// Re-entering the viewer without pressing a button must leave the pose alone.
async function checkReleaseOutside(page) {
  const viewer = page.locator('.viewer-window iframe');
  const { x, y, width, height } = await viewer.boundingBox();
  const row = y + height * 0.48;
  await page.mouse.click(x + 65, y + 124, { delay: 70 });
  await page.waitForTimeout(360);
  await page.evaluate(() => {
    window.hostMenus = [];
    document.addEventListener('contextmenu', (e) => {
      window.hostMenus.push(e.defaultPrevented);
      e.preventDefault();
    });
  });
  for (const button of ['right', 'left']) {
    await page.mouse.move(x + width * 0.54, row);
    await page.waitForTimeout(110);
    await page.mouse.down({ button });
    await page.waitForTimeout(100);
    await page.mouse.move(x + width + 24, row, { steps: 24 });
    await page.mouse.up({ button });
    await page.waitForTimeout(320);
    const before = await sample(viewer);
    await page.mouse.move(x + width * 0.57, row);
    await page.mouse.move(x + width * 0.4, row + 40, { steps: 12 });
    await page.waitForTimeout(320);
    assert(
      difference(before, await sample(viewer)) < 1.2,
      button + ' drag continued on re-entry',
    );
  }
  assert(
    (await page.evaluate(() => window.hostMenus)).every(Boolean),
    'Menu leaked after dragging outside',
  );
  await page.mouse.click(x + width + 24, row, { button: 'right' });
  assert.equal(
    await page.evaluate(() => window.hostMenus.at(-1)),
    false,
    'Ordinary page menu blocked',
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
    await exercise(win, win.locator('iframe'), false);
  } finally {
    await win.close();
  }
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
  await checkReleaseOutside(page);
  await page.locator('[data-close]').click();
  await page.waitForFunction(() => window.frames.length === 0);
  console.log(
    'PASS: independent Live window, drag release outside, scoped menu, model failure and retry.',
  );
}
