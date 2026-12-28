import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { rows, draw, sample } from '../src/lib/grasp.mjs';
import works from '../src/data/works.json' with { type: 'json' };
import captions from '../src/data/captions.json' with { type: 'json' };
import art from '../design/covers/prompts.json' with { type: 'json' };
import sources from '../design/covers/sources.json' with { type: 'json' };
import lessons from '../src/data/live.json' with { type: 'json' };
import { bodies } from '../src/lib/archive/sky.mjs';
const file = (name) => new URL('../' + name, import.meta.url);
const load = (name) => readFileSync(file(name));
const arm = load('src/art/arm.svg').toString();
const ids = new Set([...arm.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
assert.equal(rows.length, 2);
for (const run of rows) {
  assert.equal(run[0][0], 0);
  assert.equal(run.at(-1)[0], 10000);
  for (const [i, row] of run.entries()) {
    assert.equal(row.length, 10);
    assert(row.every(Number.isSafeInteger));
    assert(i === 0 || row[0] > run[i - 1][0]);
  }
  for (let ms = 0; ms <= 10000; ms += 20) {
    const frame = sample(run, ms);
    assert.equal(frame[0], ms);
    assert(frame.every(Number.isFinite));
    assert(frame[9] >= 0);
    assert(frame[8] >= 1100 && frame[8] <= 6500);
    draw(frame, (id, key, val) => {
      assert(ids.has(id), id);
      assert(['transform', 'd', 'text'].includes(key));
      assert.doesNotMatch(String(val), /undefined|NaN|Infinity/);
    });
  }
}
assert.deepEqual(
  rows.map((run) => sample(run, 6100).slice(8)),
  [
    [3472, 9956],
    [1150, 0],
  ],
);
assert.deepEqual(
  rows.map((run) => Math.round(sample(run, 10000)[8] / 10)),
  [590, 115],
);
assert.deepEqual(
  works.map((w) => w.id),
  ['bloom', 'resonance', 'eclipse'],
);
assert.equal(new Set(works.map((w) => w.scene)).size, 3);
const checkWebp = async (name, width, height, maxKiB) => {
  const data = load('public/' + name + '.webp');
  assert(data.length <= maxKiB * 1024, name + ' exceeds ' + maxKiB + ' KiB');
  const meta = await sharp(data).metadata();
  assert.deepEqual(
    [meta.format, meta.width, meta.height],
    ['webp', width, height],
    name,
  );
  return createHash('sha256').update(data).digest('hex');
};
const skies = new Set();
for (const body of bodies) {
  skies.add(await checkWebp('art/sky/' + body, 320, 320, 80));
  await checkWebp('art/sky/' + body + '-80', 80, 80, 10);
}
assert.equal(skies.size, bodies.length);
await checkWebp('art/sky/dust', 1920, 960, 64);
for (const id of Object.keys(lessons))
  await checkWebp('art/parts/' + id, 648, 432, 48);
for (const work of works) {
  assert(work.name && work.alt && work.note && work.axis);
  const path = 'art/' + work.id;
  for (const suffix of ['.svg', '-score.svg'])
    assert(statSync(file('public/' + path + suffix)).size < 8192);
  for (const background of ['', '-paper']) {
    for (const section of ['workshop', 'pages'])
      await checkWebp(
        'art/stages/' + section + '-' + work.id + background,
        832,
        468,
        56,
      );
    for (const [w, k] of [
      [96, 4],
      [500, 24],
      [960, 84],
      [1152, 200],
    ]) {
      await checkWebp(path + background + (w === 1152 ? '' : '-' + w), w, w, k);
    }
  }
}
const slugs = (kind) =>
  readdirSync(file('src/content/' + kind))
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.slice(0, -3));
const catalog = {
  lab: Object.keys(lessons),
  journal: slugs('journal'),
  docs: slugs('docs'),
};
assert.deepEqual([...catalog.lab].sort(), [...catalog.journal].sort());
const photos = new Set();
for (const [kind, entries] of Object.entries(catalog)) {
  for (const id of entries) {
    const key = kind + '-' + id;
    assert(captions[key] && art.prompts[key], key);
    for (const [w, k] of [
      [216, 8],
      [576, 40],
      [960, 116],
      [1536, 330],
    ]) {
      const hash = await checkWebp(
        'covers/' + kind + '/' + id + (w === 1536 ? '' : '-' + w),
        w,
        (w * 2) / 3,
        k,
      );
      if (w === 1536) {
        assert(!photos.has(hash), 'Reused photograph ' + key);
        photos.add(hash);
      }
    }
  }
}
assert.equal(photos.size, Object.keys(captions).length);
assert.equal(photos.size, Object.keys(art.prompts).length);
assert.deepEqual(Object.keys(captions).sort(), Object.keys(sources).sort());
assert.equal(new Set(Object.values(sources)).size, photos.size);
console.log(
  'PASS: artwork, both synchronized grasp recordings, ' +
    photos.size +
    ' individual covers in four sizes.',
);
