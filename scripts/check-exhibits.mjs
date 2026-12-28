import { exploreScene, testDrag } from './check-scene-links.mjs';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import lessons from '../src/data/live.json' with { type: 'json' };

// Visit the complete collection, not just each section's leading illustration.
// Watch the actual visible canvas, independently of frame submission.
export async function checkExhibits({ page, visit, click, worldNames }) {
  page.setDefaultTimeout(14000);
  await page.addInitScript(() => {
    localStorage.setItem('feedstar-quality', 'full');
    const proto = CanvasRenderingContext2D.prototype;
    for (const method of ['drawImage', 'putImageData']) {
      const original = proto[method];
      proto[method] = function (...args) {
        const result = original.apply(this, args);
        if (this.canvas.parentElement?.classList.contains('exhibit'))
          this.canvas.painted = (this.canvas.painted || 0) + 1;
        return result;
      };
    }
  });
  const inspect = async (selector) => {
    await page.waitForFunction((selector) => {
      const node = document.querySelector(selector);
      return (
        node?.hasAttribute('data-drawn') &&
        node.querySelector('canvas').painted > 2
      );
    }, selector);
    return page.locator(selector).evaluate((node) => {
      const buffer = document.createElement('canvas');
      buffer.width = 60;
      buffer.height = 40;
      const ctx = buffer.getContext('2d');
      ctx.drawImage(node.querySelector('canvas'), 0, 0, 60, 40);
      const data = ctx.getImageData(0, 0, 60, 40).data;
      let pixels = 0,
        hash = 0,
        lit = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 140) pixels++;
        if (data[i] + data[i + 1] + data[i + 2] > 180 && data[i + 3] > 120)
          lit++;
        hash = Math.imul(
          hash ^
            data[i] ^
            (data[i + 1] << 8) ^
            (data[i + 2] << 16) ^
            (data[i + 3] << 24),
          16777619,
        );
      }
      return { hash, pixels, lit };
    });
  };
  const checkMotion = async (key) => {
    const selector = '[data-exhibit="' + key + '"]';
    const a = await inspect(selector);
    assert(
      a.pixels > 100 && a.pixels < 2250 && a.lit > 40,
      key + ' invalid composition ' + JSON.stringify(a),
    );
    await page.waitForTimeout(185);
    const b = await inspect(selector);
    assert.notEqual(a.hash, b.hash, key + ' motion');
  };

  const models = new Set();
  page.on('response', (res) => {
    if (res.ok() && res.url().includes('/art/exhibits/'))
      models.add(new URL(res.url()).pathname);
  });
  let count = 0;
  for (const kind of ['lab', 'journal', 'docs']) {
    await page.setViewportSize({ width: 1440, height: 1150 });
    await visit('/' + kind + '/');
    assert.equal(
      await page.locator('.archive').getAttribute('data-scene'),
      kind,
    );
    const keys = await page
      .locator('[data-exhibit]:not(.assembly)')
      .evaluateAll((slots) => slots.map((el) => el.dataset.exhibit));
    assert.equal(
      keys.length,
      kind === 'docs'
        ? readdirSync('src/content/docs').filter((name) => name.endsWith('.md'))
            .length
        : Object.keys(lessons).length,
    );
    assert.equal(new Set(keys).size, keys.length);
    for (const world of worldNames) {
      for (const layout of ['gallery', 'list']) {
        await page.evaluate(
          ({ world, layout }) => {
            document
              .querySelector(
                '[data-ink=' + (layout === 'list' ? 'paper' : 'ink') + ']',
              )
              .click();
            document.querySelector('[data-world-choice=' + world + ']').click();
            document
              .querySelector('[data-layout-choice=' + layout + ']')
              .click();
          },
          { world, layout },
        );
        if (layout === 'gallery') {
          const covered = await exploreScene(page, kind, checkMotion);
          assert.equal(covered, keys.length);
          console.log(kind, world, layout, covered, 'accessible and visible');
          count += covered;
          continue;
        }
        const seen = new Set();
        for (let i = 0; i < keys.length; i++) {
          if (seen.has(keys[i])) continue;
          const indices = await page.evaluate((i) => {
            const a = [
              ...document.querySelectorAll('[data-exhibit]:not(.assembly)'),
            ];
            scrollBy({
              top: a[i].getBoundingClientRect().top - 104,
              behavior: 'instant',
            });
            return a
              .filter((el) => {
                const b = el.getBoundingClientRect();
                return b.top > 74 && b.bottom < innerHeight;
              })
              .map((s) => s.dataset.exhibit);
          }, i);
          assert(indices.includes(keys[i]), kind + ' item ' + keys[i]);
          await page.waitForFunction(
            (ids) =>
              ids.every((key) => {
                const el = document.querySelector(
                  '[data-exhibit="' + key + '"]',
                );
                return (
                  el?.hasAttribute('data-drawn') &&
                  el.querySelector('canvas').painted >= 3
                );
              }),
            indices,
          );
          await Promise.all(
            indices.filter((id) => !seen.has(id)).map(checkMotion),
          );
          for (const id of indices) seen.add(id);
          const workers = page
            .workers()
            .filter((w) => w.url().includes('entry-worker'));
          assert.equal(workers.length, 1, 'one entry renderer for ' + kind);
        }
        count += seen.size;
        assert.equal(seen.size, keys.length);
        console.log(kind, world, layout, seen.size, 'visible and painted');
      }
    }
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await click('[data-layout-choice=gallery]');
    await testDrag(page, kind);
    await page.locator('[data-group]').nth(1).click();
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.entry[hidden]')].every(
        (e) =>
          e.getBoundingClientRect().width === 0 &&
          !e.querySelector('[data-visible]'),
      ),
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForSelector('.archive[data-paused=true]');
    await click('[data-track="0"] [data-step="1"]');
    const current = page
      .locator(
        kind === 'journal' ? '.entry:not([hidden])' : '.entry[data-current]',
      )
      .first();
    const href = await current.evaluate((el) => el.pathname);
    await current.locator('h2').click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForURL('**' + href);
    await page.waitForSelector('[data-auto-art] [data-drawn]');
    if (kind !== 'lab') {
      await click('.reading-cover');
      await page.waitForSelector('.reading-lightbox[open]');
      await page.keyboard.press('Escape');
    }
  }
  assert.equal(
    models.size,
    Object.keys(lessons).length,
    'every experiment has a recorded preview',
  );
  await visit('/search/?q=单摆');
  await page.waitForSelector('.search-results [data-drawn]');
  await visit('/');
  for (const section of ['lab', 'journal', 'docs']) {
    await page
      .locator('.archive-' + section + ' .entry')
      .first()
      .evaluate((el) =>
        el.scrollIntoView({ block: 'center', behavior: 'instant' }),
      );
    await page.waitForSelector('.archive-' + section + ' [data-drawn]');
  }
  console.log(
    'PASS:',
    count,
    'animated entry views, all recordings, filter, pause, drag, detail, search and featured links.',
  );
}
