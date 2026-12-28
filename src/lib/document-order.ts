import type { CollectionEntry } from 'astro:content';
import { assignStars } from './archive/sky.mjs';

// Undated documents stay at the end; never infer dates from their manual order.
export function compareDocumentDates(
  a: CollectionEntry<'docs'>,
  b: CollectionEntry<'docs'>,
) {
  return (
    (a.data.publishedDate || '9999-12-31').localeCompare(
      b.data.publishedDate || '9999-12-31',
    ) ||
    a.data.order - b.data.order ||
    a.id.localeCompare(b.id)
  );
}

// Callers use this same chronological order to display the collection.
export function documentStars(ordered: CollectionEntry<'docs'>[]) {
  const stars = assignStars(ordered.map((post) => post.id));
  return new Map<string, string>(ordered.map((post, i) => [post.id, stars[i]]));
}
