// Reuse the runtime mesh, camera and pose tracks for low-power devices.
import { chromium } from 'playwright-core';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import lessons from '../src/data/live.json' with { type: 'json' };
const art = new URL('../public/art/', import.meta.url);
await mkdir(new URL('parts/', art), { recursive: true });
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === 'win32' ? 'msedge' : 'chrome'),
  headless: true,
});
try {
  const page = await browser.newPage();
  await page.route('**/*', (route) => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'http://localhost') return route.abort();
    if (pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Workpieces</title>',
      });
    if (!/^\/(vignettes|exhibits)\/[a-z-]+\.mjs$/.test(pathname))
      return route.abort();
    return route.fulfill({
      path: 'src/lib' + pathname,
      contentType: 'application/javascript',
    });
  });
  await page.goto('http://localhost/');
  await page.evaluate(async () => {
    const { createStage } = await import('/exhibits/stage.mjs');
    const { make } = await import('/exhibits/part.mjs');
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
    const stage = await createStage(gl, 0),
      build = make(stage);
    const w = 1152,
      h = 768;
    window.drawPart = async ({ recording, phase }) => {
      const part = await build({ recording });
      const state = { time: 0, phase, x: 0, y: 0, power: 0 };
      stage.frame(w, h);
      stage.tile(0, 0, w, h, state, 0);
      part.draw(state, 0);
      if (gl.getError() !== gl.NO_ERROR)
        throw Error('Failed to draw workpiece');
      const result = canvas.toDataURL();
      part.close();
      return result.split(',')[1];
    };
  });
  for (const [i, id] of Object.keys(lessons).entries()) {
    const recording = JSON.parse(
      await readFile(new URL('exhibits/' + id + '.json', art)),
    );
    const pixels = await page.evaluate((args) => window.drawPart(args), {
      recording,
      phase: (i + 1) * 2.39996,
    });
    const data = await sharp(Buffer.from(pixels, 'base64'))
      .resize(648)
      .webp({ quality: 92, alphaQuality: 96, effort: 5 })
      .toBuffer();
    await writeFile(new URL('parts/' + id + '.webp', art), data);
  }
  console.log('Rendered', Object.keys(lessons).length, 'workpieces.');
} finally {
  await browser.close();
}
