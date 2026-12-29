// Run after astro build. --firefox uses Playwright's optional Firefox build.
import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright-core';
import { preview } from './preview-live.mjs';
import { testDrag } from './check-scene-links.mjs';
import { bodies, assignStars } from '../src/lib/archive/sky.mjs';

const moz = process.argv.includes('--firefox');
const browser = moz
  ? await firefox.launch({ headless: true })
  : await chromium.launch({
      channel:
        process.env.BROWSER_CHANNEL ||
        (process.platform === 'win32' ? 'msedge' : 'chrome'),
      headless: true,
    });
const server = await preview();
const page = await browser.newPage({
  locale: 'zh-CN',
  viewport: { width: 1440, height: 1000 },
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (res) => {
  if (res.status() >= 400) errors.push(res.status() + ' ' + res.url());
});
page.setDefaultTimeout(7000);
const visit = async (kind) => {
  await page.goto(server.base + '/' + kind + '/');
  await page.waitForSelector('.archive[data-scene=' + kind + ']');
  await page.mouse.move(1, 1);
};
const settle = () =>
  page.evaluate(() =>
    document.fonts.ready.then(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
        ),
    ),
  );
const media = async (reduce) => {
  await page.emulateMedia({
    reducedMotion: reduce ? 'reduce' : 'no-preference',
  });
  await page.waitForSelector('.archive[data-paused=' + reduce + ']');
};
const next = page.locator('[data-step="1"]').first();
const back = page.locator('[data-step="-1"]').first();
const x = (locator) =>
  locator.evaluate((el) => el.getBoundingClientRect().left);
const current = page.locator('.entry[data-current]');
// Inspect translation, not the changing angle of a note swinging in place.
const offsets = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.track-control:not([hidden])')].map(
      ({ dataset: { track } }) => {
        const el = document.querySelector('.entry[data-row="' + track + '"]');
        return new DOMMatrix(getComputedStyle(el).transform).m41;
      },
    ),
  );
async function checkTransport(kind) {
  if (kind === 'journal') {
    const card = page.locator('.entry').first();
    await card.locator('.photo img').evaluate((img) => img.decode());
    const shape = await card.evaluate((link) => {
      const box = link.querySelector('.exhibit').getBoundingClientRect();
      const caption = link.querySelector('h2').getBoundingClientRect();
      const root = link.closest('.archive');
      return {
        aspect: box.width / box.height,
        gap: caption.top - box.bottom,
        canvases: link.querySelectorAll('canvas').length,
        overlays: ['::before', '::after'].some(
          (pseudo) =>
            getComputedStyle(link.querySelector('.photo'), pseudo).content !==
            'none',
        ),
        fullSizeEffects: ['::before', '::after'].some((pseudo) => {
          const css = getComputedStyle(root, pseudo);
          return (
            css.content !== 'none' &&
            css.display !== 'none' &&
            (css.backgroundImage.includes('radial-gradient') ||
              css.maskImage !== 'none')
          );
        }),
      };
    });
    assert.equal(
      shape.fullSizeEffects,
      false,
      'Avoid repainting viewport-sized gradient layers while notes move',
    );
    assert.equal(
      shape.overlays,
      false,
      'Keep the moving native photo free of inset shadows and overlays',
    );
    assert.equal(
      shape.canvases,
      1,
      'Reuse the featured cover, without a second drawing surface',
    );
    assert(
      Math.abs(shape.aspect - 1.5) < 0.01 && shape.gap > 0,
      'Same 3:2 print and separate title as on the home page',
    );
  }
  const start = await offsets();
  await page.waitForTimeout(620);
  const moved = await offsets();
  assert.equal(start.length, kind === 'journal' ? 3 : 1);
  for (const [i, at] of start.entries())
    assert(
      (moved[i] - at) * (i === 1 ? 1 : -1) > 4,
      kind + ' track ' + i + ' should travel immediately',
    );
  const centre = page.locator('.entry').first();
  await page.mouse.move(
    ...(await centre.evaluate((a) => {
      const r = a.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    })),
  );
  await page.waitForTimeout(350);
  const resting = await offsets();
  await page.waitForTimeout(310);
  const whileReading = await offsets();
  assert(Math.abs(resting[0] - whileReading[0]) < 0.5, kind + ' hover brake');
  for (const row of [1, 2].slice(0, start.length - 1))
    assert(Math.abs(resting[row] - whileReading[row]) > 2, 'independent rows');
  await page.mouse.move(1, 1);
  await page.waitForFunction(
    (x) =>
      new DOMMatrix(
        getComputedStyle(document.querySelector('.entry')).transform,
      ).m41 <
      x - 5,
    whileReading[0],
    { timeout: 1800 },
  );
}
try {
  console.log(
    moz ? 'Firefox' : process.env.BROWSER_CHANNEL || 'Chrome',
    browser.version(),
  );
  await page.addInitScript(() =>
    localStorage.setItem('feedstar-quality', 'full'),
  );
  for (const kind of ['lab', 'journal', 'docs']) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await visit(kind);
    if (kind !== 'docs') await checkTransport(kind);
    if (kind === 'lab') {
      const first = await current.getAttribute('data-id');
      await page.waitForFunction(
        (id) =>
          document.querySelector('.entry[data-current]').dataset.id !== id,
        first,
        { timeout: 12000 },
      );
      const selected = await current.getAttribute('data-id');
      await page.locator('.stage-play').click();
      const transform = await current.getAttribute('style');
      await page.waitForTimeout(190);
      assert.equal(
        await current.getAttribute('style'),
        transform,
        'Stop midway through indexing',
      );
      const belt = await page.locator('.rail').boundingBox();
      await page.mouse.move(belt.x + belt.width * 0.47, belt.y + 15);
      const from = await page.evaluate(() => scrollY);
      for (let j = 0; j < 10; j++) await page.mouse.wheel(59, 0);
      await page.waitForFunction(
        (id) =>
          document.querySelector('.entry[data-current]').dataset.id !== id,
        selected,
      );
      await page.waitForTimeout(195);
      assert.equal(await page.evaluate(() => scrollY), from);
      assert.equal(await current.count(), 1);
      await page.locator('.stage-play').click();
    }
    await testDrag(page, kind);
    await media(true);
    await page.locator('[data-layout-choice=gallery]').click();
    const links = page.locator('.archive .entry');
    const length = await links.count();
    if (kind === 'lab') {
      await back.click();
      await page.waitForFunction(
        () =>
          document.querySelector('.entry[data-current]') ===
          document.querySelector('.entry:last-child'),
      );
      await next.click();
      await page.waitForFunction(
        () =>
          document.querySelector('.entry[data-current]') ===
          document.querySelector('.entry:first-child'),
      );
      await current.locator('.assembly img').evaluate((img) => img.decode());
    } else if (kind === 'docs') {
      await page.locator('.star i').evaluateAll((nodes) =>
        Promise.all(
          nodes.map(async (el) => {
            const img = new Image();
            img.src = getComputedStyle(el).backgroundImage.split('"')[1];
            await img.decode();
            if (img.naturalWidth !== 320) throw Error('Missing star image');
          }),
        ),
      );
      const styles = await links.evaluateAll((entries) =>
        entries.map((el) => el.dataset.star),
      );
      assert.equal(new Set(styles).size, Math.min(length, bodies.length));
      const clicked = new Set();
      for (let i = 0; i < length; i++) {
        await next.click();
        await settle();
        const item = await current.evaluate((el) => {
          const r = el.querySelector('.star i').getBoundingClientRect();
          const hit = document.elementFromPoint(
            r.left + r.width / 2,
            r.top + r.height / 2,
          );
          return hit?.closest('.entry') === el ? el.dataset.id : null;
        });
        assert(item, 'Star target is obstructed');
        clicked.add(item);
      }
      assert.equal(clicked.size, length);
    } else {
      for (const row of [0, 1, 2]) {
        const notes = page.locator('.entry[data-row="' + row + '"]');
        const left = await x(notes.first());
        await page
          .locator('[data-track="' + row + '"] [data-step="1"]')
          .click();
        await settle();
        assert.ok(Math.abs((await x(notes.first())) - left) > 75);
      }
    }
    for (const b of await page.locator('[data-group]').all()) {
      await b.click();
      const group = await b.getAttribute('data-group');
      const shown = page.locator('.entry:not([hidden])');
      assert((await shown.count()) > 0);
      if (group)
        assert(
          (
            await shown.evaluateAll((nodes) =>
              nodes.map((el) => el.dataset.belongs),
            )
          ).every((g) => g === group),
        );
      assert(
        await shown.evaluateAll((items) =>
          items.some(
            (e) =>
              !e.hasAttribute('data-out') &&
              Number(getComputedStyle(e).opacity) > 0.5,
          ),
        ),
      );
    }
    await page.locator('[data-group=""]').click();
    await page.locator('[data-layout-choice=list]').click();
    assert.equal(await page.locator('.entry:visible').count(), length);
    await page.locator('[data-layout-choice=gallery]').click();
    await media(false);
    await page.locator('.stage-play').click();
    await page.waitForSelector('.archive[data-paused=true]');
    for (const [w, h] of [
      [320, 568],
      [390, 844],
      [569, 320],
      [720, 800],
      [721, 860],
      [820, 360],
      [960, 680],
      [1120, 700],
      [1265, 712],
      [1440, 900],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await settle();
      const report = await page.evaluate((kind) => {
        const box = document
          .querySelector('.scene-viewport')
          .getBoundingClientRect();
        const failures = [];
        const entries = [...document.querySelectorAll('.entry')];
        let readable = 0;
        for (const el of entries) {
          const t = el.querySelector('h2').getBoundingClientRect();
          const ref = el.getBoundingClientRect();
          const inside = t.left > 1 && t.right < box.right;
          if (kind === 'journal' && t.bottom - ref.bottom > 1)
            failures.push([
              'overflow',
              el.dataset.id,
              Math.round(t.bottom - ref.bottom),
            ]);
          if (
            !inside ||
            +getComputedStyle(el).opacity < 0.35 ||
            +getComputedStyle(el.querySelector('.entry-info')).opacity < 0.35
          )
            continue;
          if (t.top < box.top - 1 || t.bottom > box.bottom + 1)
            failures.push([
              'cut',
              el.dataset.id,
              Math.round(t.bottom - box.bottom),
            ]);
          readable++;
        }
        if (readable < 1) failures.push('no visible entries');
        if (kind === 'docs' && entries.length <= 7 && readable < entries.length)
          failures.push(['visible', readable]);
        if (document.documentElement.scrollWidth > innerWidth)
          failures.push('horizontal overflow');
        return failures;
      }, kind);
      if (report.length) errors.push({ kind, w, h, report });
    }
    await page.emulateMedia({ media: 'print' });
    await settle();
    assert.equal(
      await page
        .locator('.entry')
        .evaluateAll(
          (entries) =>
            entries.filter(
              (el) =>
                getComputedStyle(el).position === 'static' &&
                getComputedStyle(el).opacity === '1' &&
                el.offsetHeight > 0,
            ).length,
        ),
      length,
      kind + ' printed entries',
    );
    await page.emulateMedia({ media: 'screen' });
    console.log(
      kind,
      length,
      'entries, gestures, filters, links, print and 12 layouts.',
    );
  }
  // A larger, synthetic page lives only in this browser, without changing
  // the content directory, the distribution or the search index.
  const samples = Array.from({ length: 25 }, (_, i) => 'sample-' + i);
  const stars = assignStars(samples);
  await page.route(server.base + '/docs/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const exemplar = html.match(
      /<a href="\/docs\/[^"]+\/" class="entry".*?<\/a>/,
    )[0];
    const initial = exemplar.match(/data-id="([^"]+)"/)[1];
    const texture = exemplar.match(/data-star="([a-z]+)"/)[1];
    const result = samples
      .map((slug, i) =>
        exemplar
          .replaceAll(initial, slug)
          .replace(/data-star="[a-z]+"/, 'data-star="' + stars[i] + '"')
          .replaceAll(texture + '.webp', stars[i] + '.webp'),
      )
      .join('');
    const body = html.replace(
      /<div class="archive-items">.*?<\/a><\/div>/,
      '<div class="archive-items">' + result + '</div>',
    );
    await route.fulfill({ response, body });
  });
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit('docs');
  const readGroup = () =>
    page
      .locator('.entry:not([data-out])')
      .evaluateAll((links) => links.map((a) => a.dataset.id));
  const reached = [];
  for (let i = 0; i < 4; i++) {
    reached.push(...(await readGroup()));
    await page.locator('[data-sky="1"]').click();
    await settle();
  }
  assert.deepEqual(reached, samples);
  assert.equal((await readGroup())[0], samples[0]);
  await page.locator('[data-sky="-1"]').click();
  await settle();
  assert.equal((await readGroup()).at(-1), samples.at(-1));
  console.log('PASS: 25 documents in four navigable groups.');
  assert.deepEqual(errors, []);
  console.log('PASS: interactive archives.');
} finally {
  await browser.close();
  server.close();
}
