// Icons can always be rebuilt. For the photographic covers pass the directory
// of original 3:2 images and a JSON map of "kind-slug" to the PNG's filename.
// With no map, filenames are expected to be of the form lab-pendulum.png.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import sharp from 'sharp';
import captions from '../src/data/captions.json' with { type: 'json' };

const [folder, index] = process.argv.slice(2);
const logo = await readFile('public/art/bloom.svg', 'utf8');
await writeFile('public/favicon.svg', logo);
for (const [target, size, mask] of [
  ['apple-touch-icon', 180, true],
  ['icons/icon-32', 32, false],
  ['icons/icon-192', 192, false],
  ['icons/icon-512', 512, false],
  ['icons/icon-maskable-512', 512, true],
]) {
  const artwork = mask
    ? logo
        .replace('-27 -27 54 54', '-32 -32 64 64')
        .replace(
          /<rect.*?\/>/,
          '<rect x="-32" y="-32" width="64" height="64" fill="#090a10" stroke="none"/>',
        )
    : logo;
  await sharp(Buffer.from(artwork), { density: 1200 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile('public/' + target + '.png');
}
if (folder) {
  const names = index ? JSON.parse(await readFile(index, 'utf8')) : {};
  for (const key of Object.keys(captions)) {
    const [, kind, id] = key.match(/^(lab|journal|docs)-([a-z0-9-]+)$/);
    const image = sharp(resolve(folder, names[key] || key + '.png'));
    const target = join('public', 'covers', kind);
    await mkdir(target, { recursive: true });
    for (const [w, q, budget] of [
      [216, 74, 8],
      [576, 80, 40],
      [960, 83, 116],
      [1536, 88, 330],
    ]) {
      const filename = id + (w === 1536 ? '' : '-' + w) + '.webp';
      const resized = image.clone().resize(w, (w * 2) / 3, { fit: 'cover' });
      let buffer;
      for (let quality = q; quality >= 50; quality -= 3) {
        buffer = await resized.clone().webp({ quality, effort: 5 }).toBuffer();
        if (buffer.length <= budget * 1024) break;
      }
      if (buffer.length > budget * 1024)
        throw new Error(filename + ' exceeds budget');
      await writeFile(join(target, filename), buffer);
    }
  }
}
