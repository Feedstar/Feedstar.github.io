// The article keeps an ordinary link to the original file. Only the inline
// screenshot has a responsive size. Derive both HTML and static paths here.
import { statSync } from 'node:fs';

/**
 * @typedef {{params:{file:string},props:{src:string,size:number}}} Figure
 * @param {string} html
 * @param {(image:Figure) => void} [register]
 */
export function readingFigures(html, register) {
  return html.replace(/<img\b[^>]*>/g, (tag) => {
    const match = tag.match(
      /\bsrc="(\/document-assets\/([\w-]+)\/([\w-]+)\.webp)"/,
    );
    if (!match || tag.includes('srcset=')) return tag;
    const [attribute, src, folder, name] = match;
    const width = Number(tag.match(/\bwidth="(\d+)"/)?.[1]);
    const sizes = [840, 1440].filter((w) => w < width);
    if (!sizes.length || statSync('public' + src).size <= 110 * 1024)
      return tag;
    const set = sizes.map((size) => {
      const file = folder + '/' + name + '-' + size;
      register?.({ params: { file }, props: { src, size } });
      return '/figures/' + file + '.webp';
    });
    const list = set.map((url, i) => url + ' ' + sizes[i] + 'w').join(', ');
    return tag.replace(
      attribute,
      'src="' +
        set[0] +
        '" srcset="' +
        list +
        '" sizes="(max-width: 860px) 88vw, 760px"',
    );
  });
}
