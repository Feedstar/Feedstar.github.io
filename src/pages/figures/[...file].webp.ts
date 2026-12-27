import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { readingFigures, type Figure } from '../../lib/reading-figures.mjs';

export async function getStaticPaths() {
  const files = new Map<string, Figure>();
  for (const post of await getCollection('docs')) {
    readingFigures(post.body || '', (item) =>
      files.set(item.params.file, item),
    );
  }
  return Array.from(files.values());
}
export const GET: APIRoute = async ({ props }) => {
  const image = await sharp('public' + props.src)
    .resize({ width: props.size, withoutEnlargement: true })
    .webp({ quality: 86, smartSubsample: true })
    .toBuffer();
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': 'image/webp' },
  });
};
