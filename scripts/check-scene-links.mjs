import assert from 'node:assert/strict';

// Native keyboard traversal must also reach entries outside a faded edge,
// behind a nearer star, and on a different track. Use the reduced-motion
// path to complete the selection instantly, then inspect the real artwork.
export async function exploreScene(page, kind, checkMotion) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForSelector(
    '.archive[data-scene=' + kind + '][data-paused=true]',
  );
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.locator('.stage-play').click();
  await page.mouse.move(1, 1);
  const entries = page.locator('.archive .entry:not([hidden])');
  const size = await entries.count();
  const seen = new Set();
  if (kind === 'journal')
    assert.equal(await page.locator('.strings path:visible').count(), 3);
  if (kind === 'docs') {
    const stars = await entries.evaluateAll((nodes) =>
      nodes.map((el) => el.dataset.star),
    );
    assert.equal(new Set(stars).size, Math.min(7, size));
  }
  await page.locator('.track-control:not([hidden]) button').last().focus();
  for (let i = 0; i < size; i++) {
    await page.keyboard.press('Tab');
    const entry = entries.nth(i);
    assert(
      await entry.evaluate((el) => el === document.activeElement),
      kind + ' Tab ' + i,
    );
    await page.waitForFunction(
      ({ kind, i }) => {
        const el = document.querySelectorAll('.archive .entry:not([hidden])')[
          i
        ];
        const r = el.getBoundingClientRect();
        return (
          !el.hasAttribute('data-out') &&
          Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.14 &&
          +getComputedStyle(el).opacity > 0.7 &&
          (kind === 'journal' || el.hasAttribute('data-current'))
        );
      },
      { kind, i },
    );
    await entry.locator('h2').scrollIntoViewIfNeeded();
    const id = await entry.getAttribute('data-id');
    if (kind === 'lab') {
      await checkMotion('part/' + id);
      await entry.locator('.assembly img').evaluate((img) => img.decode());
    } else if (kind === 'journal') {
      await page.waitForFunction(
        () =>
          document.activeElement.querySelector('.photo img')?.naturalWidth > 0,
      );
      const sheet = entry.locator('.exhibit');
      assert.match(
        await sheet.getAttribute('data-trace'),
        /^[0-9a-z]{53}\/[0-9a-z]{53}$/,
      );
      assert(await sheet.getAttribute('data-print'));
      await checkMotion('journal/' + id);
      assert(await sheet.locator('canvas').isVisible());
    } else {
      await entry.locator('.star i').evaluate(async (icon) => {
        const star = new Image();
        star.src = getComputedStyle(icon).backgroundImage.split('"')[1];
        await star.decode();
        if (star.naturalWidth < 300) throw Error('Missing star');
      });
    }
    seen.add(id);
  }
  assert.equal(seen.size, size);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  return size;
}

export async function testDrag(page, kind) {
  const button = page.locator('.stage-play');
  await button.click();
  const entries = page.locator('.archive .entry:not([hidden])');
  const snapshot = () =>
    entries.evaluateAll((links) =>
      links.map((el) => {
        const matrix = new DOMMatrix(getComputedStyle(el).transform);
        return [el.dataset.row, matrix.m41, matrix.m42];
      }),
    );
  const viewport = await page.locator('.scene-viewport').boundingBox();
  const index = kind === 'journal' ? 1 : 0;
  const track = page.locator('[data-track="' + index + '"]');
  const y =
    kind === 'journal'
      ? (await track.boundingBox()).y + 20
      : viewport.y + viewport.height * 0.48;
  const x = viewport.x + viewport.width * 0.56;
  const source = page.url();
  await page.mouse.move(x, y);
  const before = await snapshot();
  await page.mouse.down();
  await page.mouse.move(x - 266, y + (kind === 'docs' ? 62 : 4), { steps: 12 });
  await page.waitForSelector('.archive[data-dragging]');
  const moved = await snapshot();
  await page.mouse.up();
  await page.waitForTimeout(125);
  const after = await snapshot();
  assert.equal(page.url(), source, 'Dragging must not open an entry');
  assert.notDeepEqual(before, moved, kind + ' drag did not move');
  assert.notDeepEqual(moved, after, kind + ' coast did not move');
  if (kind === 'journal') {
    for (const [i, p] of before.entries()) {
      if (p[0] !== String(index))
        assert.deepEqual(p, after[i], 'other strings moved');
    }
  }
  await button.click();
}
