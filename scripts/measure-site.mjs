// Measure the built site with the cache off, before interacting with the page.
// Figures depend on the host. Only resource isolation and correct selection are assertions.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export async function measure(page, base) {
  const client = await page.context().newCDPSession(page);
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await client.send('Emulation.setHardwareConcurrencyOverride', {
    hardwareConcurrency: 2,
  });
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 120,
    downloadThroughput: (1.5 * 1024 * 1024) / 8,
    uploadThroughput: (1024 * 1024) / 8,
    connectionType: 'cellular3g',
  });
  await page.addInitScript(() => {
    const metrics = (window.feedstarMeasurement = { LCP: 0, CLS: 0 });
    new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries())
        metrics.LCP = Math.round(entry.startTime);
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries())
        if (!entry.hadRecentInput) metrics.CLS += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const index = JSON.parse(
    readFileSync(new URL('../dist/search-index.json', import.meta.url), 'utf8'),
  );
  const routes = [
    '/',
    '/lab/',
    '/lab/arm-contact/',
    '/lab/differential/',
    '/journal/scanner/',
    '/journal/arm-contact/',
    '/docs/',
    ...index.filter((item) => item.kind === 'docs').map((item) => item.url),
    '/journal/',
    '/about/',
    '/search/',
  ];
  const results = [];
  console.log(
    'Local preview, cold cache, 2 reported cores, 6x CPU slowdown, 120 ms latency, 1.5 Mibit/s. FCP and LCP in ms.',
  );
  for (const [width, height, deviceScaleFactor] of [
    [1280, 800, 1],
    [390, 844, 2],
  ]) {
    await client.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile: width < 600,
    });
    for (const url of routes) {
      await page.goto(base + url, { waitUntil: 'load', timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 30000 });
      const row = await page.evaluate(() => {
        const list = [
          ...performance.getEntriesByType('navigation'),
          ...performance.getEntriesByType('resource'),
        ];
        const kib = (items) =>
          Math.round(
            items.reduce((total, item) => total + item.encodedBodySize, 0) /
              1024,
          );
        return {
          lite: document.documentElement.dataset.lite,
          files: list.map((item) => item.name),
          values: {
            KiB: kib(list),
            JS_KiB: kib(list.filter((item) => item.name.endsWith('.js'))),
            FCP: Math.round(
              performance.getEntriesByName('first-contentful-paint')[0]
                ?.startTime || 0,
            ),
            LCP: window.feedstarMeasurement.LCP,
            CLS: Number(window.feedstarMeasurement.CLS.toFixed(4)),
          },
        };
      });
      assert.equal(row.lite, 'true', url);
      assert(!page.workers().length && page.frames().length === 1, url);
      for (const file of row.files) {
        assert.equal(new URL(file).origin, base, file);
        assert(
          !/art-engine|art-renderer|vignette-worker|entry-worker|\/entries\.|exhibits\/|search-index\.json|\.wasm|\/live\//.test(
            file,
          ),
          file,
        );
      }
      if (url === '/') {
        const posters = row.files.filter((f) =>
          /\/art\/[^/]+-(?:500|960)\.webp$/.test(f),
        );
        assert.deepEqual(posters, [base + '/art/bloom-500.webp']);
      }
      results.push({ width, url, ...row.values });
    }
  }
  console.table(results);
  await client.detach();
}
