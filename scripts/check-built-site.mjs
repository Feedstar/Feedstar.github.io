import fs from 'node:fs';
import traces from '../src/data/curves.json' with { type: 'json' };
import { paths, makeLiveModel } from '../src/lib/live-models.mjs';
import { readingFigures } from '../src/lib/reading-figures.mjs';
import assert from 'node:assert/strict';
import { searchEntries } from '../src/lib/search.mjs';
import { assignStars } from '../src/lib/archive/sky.mjs';
const root = new URL('../dist/', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');
const index = JSON.parse(read('search-index.json'));
const documents = fs
  .readdirSync(new URL('../src/content/docs/', import.meta.url))
  .filter((name) => name.endsWith('.md'));
const notes = fs
  .readdirSync(new URL('../src/content/journal/', import.meta.url))
  .filter((name) => name.endsWith('.md'));
const articles = index.filter((entry) =>
  ['docs', 'journal'].includes(entry.kind),
);
assert.equal(
  index.filter((entry) => entry.kind === 'docs').length,
  documents.length,
);
assert.equal(
  index.filter((entry) => entry.kind === 'journal').length,
  notes.length,
);
assert.equal(new Set(index.map((item) => item.id)).size, index.length);
assert.equal(index.filter((item) => item.kind === 'lab').length, notes.length);
assert.equal(paths.length, notes.length * 6);
assert.ok(
  searchEntries(index, 'SolidWorks').some(
    (entry) => entry.url === '/docs/gazebo-custom-robot/',
  ),
);
// The index, gallery and keyboard-friendly list must lead to the same articles.
// Scope to main to exclude the hand-picked links repeated by the footer.
const main = (name) => read(name).match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
const articleLinks = (html, kind) =>
  Array.from(html.matchAll(/<a\b[^>]*\bhref="(\/[^"]+)"/g), (m) => m[1]).filter(
    (href) =>
      href.startsWith('/' + kind + '/') &&
      href.split('/').length === 4 &&
      href.endsWith('/'),
  );
const byKind = (kind) => index.filter((entry) => entry.kind === kind);
const orderedDocs = byKind('docs');
const documentURLs = orderedDocs.map((entry) => entry.url);
for (const url of documentURLs) {
  const slug = url.split('/')[2];
  const html = main('docs/' + slug + '/index.html');
  const markdown = fs.readFileSync(
    new URL('../src/content/docs/' + slug + '.md', import.meta.url),
    'utf8',
  );
  readingFigures(markdown, ({ params: { file }, props: { src, size } }) => {
    const preview = 'figures/' + file + '.webp';
    assert(
      html.includes('/' + preview + ' ' + size + 'w'),
      url + ' missing inline preview ' + preview,
    );
    assert(
      html.includes('href="' + src + '"'),
      url + ' missing original link ' + src,
    );
    assert(
      fs.statSync(new URL(preview, root)).size <
        fs.statSync(new URL(src.slice(1), root)).size,
      preview + ' is not smaller than the original',
    );
  });
}
const journalURLs = byKind('journal').map((entry) => entry.url);
const published = orderedDocs.map(
  (entry) => entry.publishedDate || '9999-12-31',
);
assert.deepEqual(published, [...published].sort(), 'Document chronology');
assert.deepEqual(articleLinks(main('index.html'), 'docs'), documentURLs);
assert.deepEqual(
  articleLinks(main('index.html').split('id="writing"')[1], 'journal'),
  journalURLs.slice(-4).reverse(),
);
for (const kind of ['lab', 'docs', 'journal']) {
  const gallery = main(kind + '/index.html');
  assert.ok(gallery.includes('data-stage="' + kind + '"'));
  assert.ok(gallery.includes('class="scene-viewport"'));
  assert.equal(
    (gallery.match(/data-track="/g) || []).length,
    kind === 'journal' ? 3 : 1,
  );
  assert.doesNotMatch(gallery, /class="vignette\b|\/art\/stages\/prisms-/);
  assert.deepEqual(
    articleLinks(gallery, kind),
    byKind(kind).map((entry) => entry.url),
  );
}
const stars = Array.from(
  main('docs/index.html').matchAll(/data-star="([a-z]+)"/g),
  (m) => m[1],
);
assert.deepEqual(
  stars,
  assignStars(orderedDocs.map((doc) => doc.id.split(':')[1])),
);
for (const [i, star] of stars.entries()) {
  const image = 'art/sky/' + star + '.webp';
  assert(fs.existsSync(new URL(image, root)));
  assert(main('search/index.html').includes('/art/sky/' + star + '-80.webp'));
  assert.equal(star, orderedDocs[i].star);
  assert(
    main(orderedDocs[i].url.slice(1) + 'index.html').includes('/' + image),
  );
}
for (const lab of byKind('lab')) {
  assert(
    main('lab/index.html').includes(
      'data-exhibit="part/' + lab.id.split(':')[1] + '"',
    ),
  );
}
for (const [kind, urls] of [
  ['docs', documentURLs],
  ['journal', journalURLs],
]) {
  const archive = main(kind + '/index.html');
  assert.deepEqual(articleLinks(archive, kind), urls, kind + ' order');
  for (const mode of ['gallery', 'list'])
    assert.ok(archive.includes(`data-layout-choice="${mode}"`));
}
const experiments = byKind('lab');
assert.deepEqual(
  journalURLs,
  experiments.map((exp) => '/journal/' + exp.id.slice(4) + '/'),
);
for (const [n, url] of journalURLs.entries()) {
  const note = main(url.slice(1) + 'index.html');
  const id = experiments[n].id.slice(4);
  const csv = 'samples/' + id + '.csv';
  const { curves, start, ms, digits } = traces[id];
  const [head, ...data] = read(csv).trim().split(/\r?\n/);
  assert(head.startsWith('time_s,"A · ') && head.includes('","B · '), id);
  assert.equal(data.length, curves[0].length, id);
  for (const [i, row] of data.entries()) {
    assert.deepEqual(
      row.split(',').map(Number),
      [
        (start + ms * i) / 1000,
        ...curves.map((line) => line[i] / 10 ** digits),
      ],
      id,
    );
  }
  for (const page of [note, main(experiments[n].url.slice(1) + 'index.html')]) {
    assert.ok(page.includes('href="/' + csv + '"'), url);
    assert.equal((page.match(/class="measurement"/g) || []).length, 1, url);
    assert.equal(
      (page.match(/<polyline class="series-/g) || []).length,
      2,
      url,
    );
  }
  assert.ok(
    note.includes(`href="${experiments[n].url}"`),
    'Missing experiment link in ' + url,
  );
}

const dates = {
  'gazebo-custom-robot': '2024-07-12',
  'reinforcement-learning-new-robot': '2024-07-27',
  'mini-pi-plus-beyondmimic': '2025-10-31',
  'gvhmr-motion-reconstruction': '2025-11-13',
  mimickit: '2025-11-25',
  'urdf-export-checklist': '2025-11-04',
  'agent-simulation-rsi': '2026-11-11',
};
const rss = read('rss.xml');
assert.equal((rss.match(/<item>/g) || []).length, articles.length);
assert.equal(
  (rss.match(/<pubDate>/g) || []).length,
  articles.filter((entry) => entry.publishedDate).length,
);
assert.equal(
  new Set(
    [...rss.matchAll(/<guid[^>]*>(.*?)<\/guid>/g)].map((match) => match[1]),
  ).size,
  articles.length,
);
assert.ok(!rss.includes('lastBuildDate'));
const sitemap = read('sitemap.xml');
assert.equal(
  (sitemap.match(/<url>/g) || []).length,
  articles.length + experiments.length + 6,
);
assert.ok(!/404|\/search|\?example/.test(sitemap));
for (const [slug, date] of Object.entries(dates)) {
  const html = read(`docs/${slug}/index.html`);
  assert.ok(html.includes(`datetime="${date}"`), slug);
  assert.ok(
    html.includes(`property="article:published_time" content="${date}"`),
  );
  assert.ok(html.includes(`"datePublished":"${date}"`));
  if (!index.find((entry) => entry.id === `docs:${slug}`).updatedDate)
    assert.ok(!html.includes('article:modified_time'));
  assert.equal(
    index.find((entry) => entry.id === `docs:${slug}`).publishedDate,
    date,
  );
}
for (const note of index.filter((item) => item.kind === 'journal')) {
  const html = read(`${note.url.slice(1)}index.html`);
  assert.ok(
    !/<time\b|datePublished|dateModified|article:published_time|日期未记录/.test(
      html,
    ),
    note.id,
  );
}
assert.equal(
  (sitemap.match(/<lastmod>/g) || []).length,
  articles.filter((entry) => entry.updatedDate).length,
);
const assets = fs
  .readdirSync(root, { recursive: true })
  .map((f) => f.replaceAll('\\', '/'));
assert(
  !assets.some((f) => /\.(?:wasm|tsx|jsx)$|(?:^|\/)\w+\.worker\./.test(f)),
  'No simulation binary or old viewer worker in the site',
);
for (const f of assets.filter(
  (f) => f.startsWith('_astro/') && f.endsWith('.js'),
)) {
  assert(
    fs.statSync(new URL(f, root)).size <= 40 * 1024,
    'JavaScript chunk exceeded 40 KiB ' + f,
  );
}
const models = assets.filter(
  (f) => f.startsWith('live/') && f.endsWith('.xml'),
);
assert.equal(models.length, paths.length);
for (const {
  params: { world, variant },
  props: { id, alt },
} of paths) {
  const file = 'live/' + world + '/' + variant + '.xml';
  assert.equal(read(file), makeLiveModel(id, world, alt), file);
}
for (const item of experiments) {
  const file = item.url.slice(1) + 'index.html';
  const html = read(file);
  const scenes = JSON.parse(
    html
      .match(/data-scenes="([^"]+)"/)[1]
      .replaceAll('&quot;', '"')
      .replaceAll('&amp;', '&'),
  );
  assert.equal(new Set(scenes.map((scene) => scene.path)).size, 6, item.id);
  for (const scene of scenes) {
    const viewer = new URL(scene.href);
    assert.equal(viewer.origin + viewer.pathname, 'https://live.mujoco.org/');
    assert.equal(viewer.searchParams.get('keyframe'), 'start');
    assert.equal(
      scene.path,
      '/live/' +
        scene.world +
        '/' +
        item.id.slice(4) +
        '-' +
        scene.variant +
        '.xml',
    );
    assert(models.includes(scene.path.slice(1)));
    assert.equal(
      viewer.searchParams.get('model'),
      'https://feedstar.github.io' + scene.path,
    );
  }
  assert(main(file).includes('data-launch'));
  assert(main(file).includes('href="/journal/' + item.id.slice(4) + '/'));
  assert(
    html.includes(
      'property="og:image" content="https://feedstar.github.io/covers/lab/' +
        item.id.slice(4) +
        '.webp"',
    ),
  );
}
const files = assets.filter((file) => file.endsWith('.html'));
for (const file of files) {
  const html = read(file.replaceAll('\\', '/'));
  if (html.includes('http-equiv="refresh"')) {
    assert.ok(html.includes('name="robots" content="noindex"'));
    continue;
  }
  assert.doesNotMatch(
    html,
    /<iframe\b|<link[^>]*rel="(?:preload|prefetch|preconnect)"[^>]*live\.mujoco|<(?:script|img)\b[^>]*src="https?:\/\//i,
    file,
  );
  if (file === 'live/viewer/index.html') {
    assert.match(html, /name="robots" content="noindex"/);
    assert.ok(html.includes('data-studio="https://live.mujoco.org"'));
    assert.ok(html.includes('mujoco_studio.js'));
    assert.doesNotMatch(html, /allow-same-origin/);
    continue;
  }
  assert(
    html.includes('data-world-choice="bloom"') &&
      html.includes('data-world-choice="resonance"') &&
      html.includes('data-world-choice="eclipse"'),
    file,
  );
  for (const m of html.matchAll(/<video\b[^>]+>/g)) {
    assert.match(m[0], /preload="none"/, file);
    assert.match(m[0], /data-poster="\/document-assets\//, file);
  }
  for (const m of html.matchAll(/(?:srcset|data-pending)="([^"]+)"/g)) {
    for (const choice of m[1].split(',')) {
      const src = choice.trim().split(/\s+/)[0];
      if (src.startsWith('/'))
        assert(
          fs.existsSync(new URL(src.slice(1), root)),
          file + ' missing ' + src,
        );
    }
  }
  const social = new URL(
    html.match(/property="og:image" content="([^"]+)"/)[1],
  );
  assert(
    fs.existsSync(new URL(social.pathname.slice(1), root)),
    file + ' social image',
  );
  assert.equal((html.match(/<h1\b/g) || []).length, 1, file);
  for (const property of ['og:image', 'og:url', 'og:site_name', 'og:locale'])
    assert.ok(html.includes(`property="${property}"`), `${file}: ${property}`);
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(html.includes('rel="apple-touch-icon"'));
  assert.ok(html.includes('rel="alternate" type="application/rss+xml"'));
  const data = [
    ...html.matchAll(
      /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
    ),
  ];
  assert.equal(data.length, 1, file);
  assert.ok(JSON.parse(data[0][1])['@graph'].length >= 3);
  for (const match of html.matchAll(
    /(?:href|src|data-poster|data-photo)="(\/[^"#?]*)[^\"]*"/g,
  )) {
    const resource = match[1];
    if (resource.startsWith('//')) continue;
    const disk = new URL(
      resource.slice(1) + (resource.endsWith('/') ? 'index.html' : ''),
      root,
    );
    assert.ok(fs.existsSync(disk), `${file}: missing ${resource}`);
  }
}
assert.ok(read('about/index.html').includes('"@type":"ProfilePage"'));
assert.ok(read('index.html').includes('id="gallery"'));
assert.doesNotMatch(
  main('index.html'),
  /data-world-choice|data-signal|go-grasp|work-pick/,
);
assert.doesNotMatch(main('about/index.html'), /关于这个网站/);
assert.ok(read('search/index.html').includes('noindex, follow'));
const manifest = JSON.parse(read('site.webmanifest'));
for (const icon of [
  ...manifest.icons,
  { src: '/apple-touch-icon.png', sizes: '180x180' },
]) {
  const buffer = fs.readFileSync(new URL(icon.src.slice(1), root));
  assert.equal(buffer.subarray(1, 4).toString(), 'PNG');
  assert.equal(
    `${buffer.readUInt32BE(16)}x${buffer.readUInt32BE(20)}`,
    icon.sizes,
  );
}
console.log(
  `PASS: ${files.length} HTML pages; author-supplied dates only; ${index.length} searchable entries; ${articles.length} RSS items; ${articles.length + experiments.length + 6} sitemap routes; ${models.length} official Live links; metadata, local links and icon sizes.`,
);
