// Run after astro build. The default pass is offline. Add --live to also
// exercise the actual MuJoCo Live program with all locally built files.
import assert from 'node:assert/strict';
import { readdirSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from './preview-live.mjs';
import works from '../src/data/works.json' with { type: 'json' };
import lessons from '../src/data/live.json' with { type: 'json' };

const inputOnly = process.argv.includes('--live-input');
const checkLive = inputOnly || process.argv.includes('--live');
const browser = await chromium.launchPersistentContext('', {
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === 'win32' ? 'msedge' : 'chrome'),
  locale: 'zh-CN',
  headless: true,
  viewport: { width: 1440, height: 900 },
});
const server = await preview();
const { base, studio } = server;
const page = browser.pages()[0] || (await browser.newPage());
const log = [],
  failures = [];
const visit = async (url) => {
  log.length = 0;
  await page.goto(base + url, { waitUntil: 'load' });
  await page.waitForFunction(() =>
    document.documentElement.hasAttribute('data-nav-ready'),
  );
};
const click = (selector) => page.locator(selector).click();
const visible = (selector) =>
  page.locator(selector).first().waitFor({ state: 'visible' });
const setTheme = async (id) => {
  await click('.appearance-trigger');
  await click('[data-world-choice="' + id + '"]');
  assert.equal(await page.locator('html').getAttribute('data-world'), id);
};
const worldNames = works.map((w) => w.id);
const windows = [
  [320, 568],
  [360, 640],
  [390, 844],
  [568, 320],
  [720, 800],
  [721, 860],
  [768, 1024],
  [820, 360],
  [980, 740],
  [1280, 700],
  [1440, 900],
  [1920, 1080],
];
page.setDefaultTimeout(9000);
page.on('pageerror', (error) => failures.push(error.message));
page.on('request', (r) => log.push(r.url()));
page.on('response', (r) => {
  if (r.url().startsWith(base + '/') && r.status() >= 400)
    failures.push(r.status() + ' ' + r.url());
});

async function coldStart() {
  // Hold the interaction bundle to examine the initial HTML and saved edition.
  for (const work of works) {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const pattern = '**/*Gallery*.js';
    await page.route(pattern, async (r) => {
      await gate;
      await r.continue();
    });
    try {
      // Use a distinct request for each test so hash navigation cannot reuse the document.
      await page.goto(base + '/?cold=' + work.id + '#art-' + work.id, {
        waitUntil: 'commit',
      });
      await page.waitForFunction(
        () =>
          document.querySelector('footer') &&
          document.querySelector('.static-frame')?.naturalWidth > 0,
      );
      assert.equal(await page.locator('[data-art-ready]').count(), 0);
      assert.equal(
        await page.locator('#work-name').getAttribute('aria-label'),
        'Feedstar',
      );
      assert.equal(
        await page.locator('html').getAttribute('data-world'),
        work.id,
      );
      assert.match(
        await page.locator('.static-frame').getAttribute('src'),
        new RegExp('/art/' + work.id + '-'),
      );
    } finally {
      release();
      await page.unrouteAll({ behavior: 'wait' });
    }
    await visible('[data-art-ready]');
    assert.equal(
      await page.locator('#gallery').getAttribute('data-scene'),
      work.id,
    );
  }
  await page.route('**/*.js', (r) => r.abort());
  try {
    await page.goto(base + '/', { waitUntil: 'load' });
    assert.equal(await page.locator('.enter-art').isVisible(), false);
    await visible('.lab-link');
    await visible('#site-nav a');
    await page.goto(base + '/lab/arm-contact/', { waitUntil: 'load' });
    assert.equal(await page.locator('.bench-direct a:visible').count(), 2);
    assert.equal(await page.locator('[data-launch]:visible').count(), 0);
    for (const [i, variant] of ['a', 'b'].entries()) {
      const viewer = new URL(
        await page.locator('.bench-direct a').nth(i).getAttribute('href'),
      );
      assert.equal(viewer.origin, studio);
      assert(
        viewer.searchParams
          .get('model')
          .endsWith('/arm-contact-' + variant + '.xml'),
      );
    }
  } finally {
    await page.unroute('**/*.js');
  }
  console.log(
    'PASS: first render of all three editions and navigation without module downloads.',
  );
}
async function galleries() {
  await visit('/');
  assert.equal(await page.locator('#gallery [data-world-choice]').count(), 0);
  await click('.appearance-trigger');
  await click('[data-level=lite]');
  for (const background of ['paper', 'ink']) {
    await click('[data-ink=' + background + ']');
    for (const id of worldNames) {
      await click('[data-world-choice=' + id + ']');
      assert.equal(
        await page.locator('#gallery').getAttribute('data-scene'),
        id,
      );
      assert.equal(
        await page.locator('.static-frame').getAttribute('src'),
        '/art/' + id + (background === 'paper' ? '-paper' : '') + '-500.webp',
      );
      await click('.appearance-trigger');
    }
  }
  await click('[data-level=full]');
  await click('[data-world-choice=bloom]');
  await page
    .locator('.gallery.is-live,.gallery.no-gpu')
    .waitFor({ timeout: 22000 });
  await click('.enter-art');
  await visible('.gallery.immersive');
  if (await page.locator('.gallery.is-live').count()) {
    await visible('#shape');
    await page.locator('#shape').press('End');
    assert.equal(await page.locator('.shape-readout').textContent(), '100%');
    await click('.art-wave');
    await click('.art-reset');
    assert.equal(
      await page.locator('#shape').inputValue(),
      String(works[0].form * 100),
    );
    await page.locator('.art-canvas').press('ArrowRight');
    await page.locator('.art-canvas').press('Enter', { delay: 400 });
    await click('.switch-play');
    await visible('.gallery.is-paused');
    await click('.switch-play');
  } else console.log('No GPU. Verified static editions.');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.gallery.immersive').count(), 0);
  await page.keyboard.press('Control+k');
  await visible('.quick-search[open]');
  await page.locator('.quick-search input').fill('弦光');
  await click('.quick-options a[href="/#art-resonance"]');
  await page.waitForFunction(
    () => document.documentElement.dataset.world === 'resonance',
  );
  await visit('/journal/arm-contact/');
  assert.equal(
    await page.locator('html').getAttribute('data-world'),
    'resonance',
  );
  await page.locator('#time').evaluate((el) => {
    el.value = '6100';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('#height').textContent(), '347.2');
  await click('[data-mu="1"]');
  assert.equal(await page.locator('#height').textContent(), '115');
  assert.equal(
    await page.locator('[data-grasp-live]').getAttribute('href'),
    '/lab/arm-contact/?case=b#experiment',
  );
  await click('[data-mu="0"]');
  assert.equal(
    await page.locator('[data-grasp-live]').getAttribute('href'),
    '/lab/arm-contact/#experiment',
  );
  assert.equal(await page.locator('#height').textContent(), '347.2');
  await click('.reading-cover');
  await visible('.reading-lightbox[open] img');
  await page.keyboard.press('Escape');
  await click('.appearance-trigger');
  await click('[data-ink=paper]');
  await click('[data-level=auto]');
  await click('[data-world-choice=eclipse]');
  await visit('/lab/');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'paper');
  await page.locator('[data-group]').nth(1).click();
  assert.equal(await page.locator('.entry:visible').count(), 3);
  await click('[data-layout-choice=list]');
  await visit('/lab/');
  assert.equal(
    await page.locator('[data-archive]').getAttribute('data-layout'),
    'list',
  );
  await click('[data-layout-choice=gallery]');
  await page.evaluate(() => localStorage.setItem('feedstar-theme', 'ink'));
  await page.goto(base + '/#bloom-07', { waitUntil: 'commit' });
  await page.waitForURL('**/journal/arm-contact/#grasp');
  await visible('#time');
  console.log(
    'PASS: gallery, appearance, keyboard, journal playback, redirects and archive filters.',
  );
}
async function searchAndDownload() {
  const pattern = '**/search-index.json';
  await page.route(pattern, (route) => route.abort());
  try {
    await visit('/search/');
    assert(!log.some((req) => req.endsWith('/search-index.json')));
    await page.locator('#search-query').fill('测距');
    await visible('[data-search-retry]');
    await visible('li[data-search-id="journal:range-array"]:visible');
    await page.locator('[name=type]').selectOption('lab');
    assert.equal(
      await page
        .locator('.search-results li:not([data-kind=lab]):visible')
        .count(),
      0,
    );
  } finally {
    await page.unroute(pattern);
  }
  await click('[data-search-retry]');
  await page.waitForFunction(
    () =>
      !document
        .querySelector('[data-search-status]')
        .textContent.includes('加载'),
  );
  assert.equal(await page.locator('[data-search-error]').isVisible(), false);
  await visit('/search/?q=发射点&type=journal');
  await visible('li[data-search-id="journal:range-array"]:visible');
  await click('li[data-search-id="journal:range-array"] a');
  const pending = page.waitForEvent('download');
  await click('.measurement-foot a');
  const file = await pending;
  assert.equal(file.suggestedFilename(), 'feedstar-range-array.csv');
  assert.equal(await file.failure(), null);
  await file.delete();
  console.log(
    'PASS: on-demand full-text search, offline filtering, recovery and CSV download.',
  );
}

async function figures() {
  const doc = '/docs/gazebo-custom-robot/';
  const figure = page
    .locator('.prose .document-image-link img[srcset]')
    .first();
  const original = '/document-assets/gazebo-custom-robot/media-01.webp';
  await visit(doc);
  await figure.scrollIntoViewIfNeeded();
  await figure.evaluate((img) => img.decode());
  assert.match(
    await figure.evaluate((img) => img.currentSrc),
    /\/figures\/gazebo-custom-robot\/media-01-840\.webp$/,
  );
  await figure.click();
  await visible('.reading-lightbox[open] img');
  assert.equal(
    await page.locator('.reading-lightbox img').getAttribute('src'),
    base + original,
  );
  await page.keyboard.press('Escape');
  const pattern = '**/figures/gazebo-custom-robot/media-01-*.webp';
  await page.route(pattern, (r) => r.abort());
  try {
    await visit(doc);
    await page
      .locator('.document-image-link img')
      .first()
      .scrollIntoViewIfNeeded();
    await page.waitForFunction((path) => {
      const image = document.querySelector('.document-image-link img');
      return image?.currentSrc.endsWith(path) && image.naturalWidth > 0;
    }, original);
  } finally {
    await page.unroute(pattern);
  }
  console.log(
    'PASS: responsive illustrations, full-size lightbox and missing preview recovery.',
  );
}
async function layout() {
  const cdp = await browser.newCDPSession(page);
  await cdp.send('Emulation.setHardwareConcurrencyOverride', {
    hardwareConcurrency: 2,
  });
  await visit('/');
  assert.equal(await page.locator('html').getAttribute('data-lite'), 'true');
  assert.equal(page.workers().length, 0);
  assert(!log.some((url) => /art-engine|art-renderer|\.wasm/.test(url)));
  const pages = readdirSync('dist', { recursive: true })
    .filter((s) => s.endsWith('.html'))
    .map((s) => '/' + s.replaceAll('\\', '/').replace(/index\.html$/, ''))
    .filter((s) => s !== '/projects/');
  let count = 0;
  for (const url of pages) {
    if (url === '/live/viewer/') {
      log.length = 0;
      await page.goto(base + url, { waitUntil: 'load' });
      assert.match(await page.locator('#progress').innerText(), /选择模型/);
      assert.equal(page.frames().length, 1);
      assert(!log.some((r) => r.startsWith(studio + '/')));
      continue;
    }
    await visit(url);
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(page.workers().length, 0, url);
    assert(
      !log.some((req) =>
        /art-engine|art-renderer|vignette-worker|entry-worker|exhibits\/|\.wasm/.test(
          req,
        ),
      ),
      url,
    );
    assert.equal(
      await page.locator('[data-static]').count(),
      0,
      url + ' missing interaction module',
    );
    for (const [width, height] of windows) {
      await page.setViewportSize({ width, height });
      const errors = await page.evaluate((names) => {
        const issues = [];
        for (const world of names) {
          window.dispatchEvent(
            new CustomEvent('feedstar:choose', { detail: world }),
          );
          if (document.documentElement.dataset.world !== world)
            issues.push(world + ' theme');
          if (document.documentElement.scrollWidth > innerWidth + 1)
            issues.push(world + ' document width');
          for (const el of document.querySelectorAll(
            'h1,.site-header,.archive-tools,.entry-info,.conditions,.art-foot,.bench-links,.reading-actions,.grasp-desk,.search-form,.measurement,.measurement-legend,.archive-heading > div:first-child,.featured .archive-heading,.sample-scale,.bench-lead,.reading-meta',
          )) {
            if (el.offsetWidth && el.scrollWidth > el.clientWidth + 3)
              issues.push(world + ' ' + el.className);
          }
        }
        const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
        if (new Set(ids).size !== ids.length) issues.push('duplicate id');
        return issues;
      }, worldNames);
      assert.deepEqual(errors, [], url + ' @ ' + width);
      count += worldNames.length;
    }
    assert(
      !log.some(
        (req) =>
          req.startsWith(studio + '/') ||
          (/^https?:/.test(req) && !req.startsWith(base + '/')),
      ),
      url + ' external request before launch',
    );
  }
  console.log(
    'PASS: ' +
      count +
      ' responsive layout checks, lightweight mode and on-demand resources.',
  );
  await cdp.detach();
}

async function live() {
  const shots = process.argv.includes('--screenshots');
  if (shots) mkdirSync('work/live-check', { recursive: true });
  await page.setViewportSize({ width: 1440, height: 940 });
  // The arm scene includes a free body that can both rotate and translate.
  const models = inputOnly ? ['arm-model'] : Object.keys(lessons);
  let count = 0;
  for (const world of worldNames) {
    for (const id of models) {
      await visit('/lab/' + id + '/');
      await setTheme(world);
      assert.equal(page.frames().length, 1);
      assert(!log.some((url) => url.startsWith(studio + '/')));
      for (const variant of ['a', 'b']) {
        const key = world + '/' + id + '-' + variant;
        const path = '/live/' + key + '.xml';
        const model = page.waitForResponse((r) => r.url() === base + path, {
          timeout: 75000,
        });
        await click(variant === 'a' ? 'button.launch' : '[data-alternate]');
        const res = await model;
        assert(res.ok(), path);
        const viewer = page.locator('iframe');
        const src = new URL(await viewer.getAttribute('src'));
        assert.equal(src.origin, base);
        assert.equal(src.pathname, '/live/viewer/');
        assert.equal(src.searchParams.get('model'), base + path);
        assert(
          !String(await viewer.getAttribute('sandbox')).includes(
            'allow-same-origin',
          ),
        );
        assert.equal(src.searchParams.get('keyframe'), 'start');
        assert.equal(
          await page.locator('[data-xml]').getAttribute('href'),
          path,
        );
        assert.equal(page.frames().length, 2);
        await viewer
          .contentFrame()
          .locator('canvas')
          .first()
          .waitFor({ state: 'visible' });
        await page
          .locator('.viewer-window[data-live-state="ready"]')
          .waitFor({ timeout: 45000 });
        if (id === 'arm-model' && variant === 'a' && world === worldNames[0]) {
          const { checkInput, checkWindow } =
            await import('./check-live-input.mjs');
          await checkInput(page, viewer);
          if (inputOnly) {
            await click('[data-close]');
            await page.waitForFunction(() => window.frames.length === 0);
            await checkWindow(page);
            return;
          }
        }
        if (shots) {
          // Allow the transient to settle for the visual comparison.
          await page.waitForTimeout(1820);
          await page.screenshot({
            path: 'work/live-check/' + key.replace('/', '-') + '.png',
          });
        }
        if (id === 'arm-contact' && variant === 'a') {
          await page.setViewportSize({ width: 390, height: 844 });
          for (const [i, side] of ['left', 'center', 'right'].entries()) {
            await click('[data-side=' + side + ']');
            const [x, max] = await page
              .locator('.viewer-window')
              .evaluate((el) => [
                el.scrollLeft,
                el.scrollWidth - el.clientWidth,
              ]);
            assert(
              max > 0 && Math.abs(x - (max * i) / 2) < 2,
              key + ' ' + side,
            );
          }
          await page.setViewportSize({ width: 1440, height: 940 });
        }
        count++;
      }
      await click('[data-close]');
      await page.waitForFunction(() => window.frames.length === 0);
      assert.equal(await page.locator('iframe').count(), 0);
      console.log(world, id, 'A+B');
    }
  }
  console.log(
    'PASS: ' +
      count +
      ' model requests from the official application, one viewer at a time.',
  );
}
try {
  if (checkLive) await live();
  else if (process.argv.includes('--exhibits')) {
    const { checkExhibits } = await import('./check-exhibits.mjs');
    await checkExhibits({ page, visit, click, worldNames });
  } else if (process.argv.includes('--mobile-art')) {
    const { mobileArt } = await import('./check-mobile-art.mjs');
    await mobileArt({ page, visit, click, worldNames });
  } else if (process.argv.includes('--scenes')) {
    const { checkScenes } = await import('./check-scenes.mjs');
    await checkScenes({
      page,
      visit,
      click,
      visible,
      setTheme,
      worldNames,
      lessons,
    });
  } else if (process.argv.includes('--measure')) {
    const { measure } = await import('./measure-site.mjs');
    await measure(page, base);
  } else {
    await coldStart();
    await galleries();
    await figures();
    await searchAndDownload();
    await layout();
  }
  assert.deepEqual(failures, []);
} catch (error) {
  if (failures.length) console.error(failures);
  throw error;
} finally {
  await browser.close();
  server.close();
}
