// Local QA for unpublished MJCF. The public site always links to live.mujoco.org.
// Serve the exact official application from a second loopback origin so it can
// fetch local model URLs without uploading anything or asking for LAN access.
import { serveLocal, serveStudio } from './loopback-live.mjs';
import { readFile, stat, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep, extname } from 'node:path';
import { createReadStream } from 'node:fs';

const dist = await realpath(
  fileURLToPath(new URL('../dist/', import.meta.url)),
);
const official = 'https://live.mujoco.org';
const types = {
  '.xml': 'application/xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.ico': 'image/x-icon',
  '.zip': 'application/zip',
  '.py': 'text/plain; charset=utf-8',
};
export async function preview(port = 0) {
  const app = await serveStudio(port === 0 ? 0 : port + 1);
  const studio = app.origin;
  const site = await serveLocal(port, async (path, req, res) => {
    if (
      path.includes('\\') ||
      path.includes(':') ||
      path.split('/').includes('..')
    ) {
      res.writeHead(403).end();
      return;
    }
    const target = await realpath(
      resolve(dist, '.' + path + (path.endsWith('/') ? 'index.html' : '')),
    );
    if (!target.startsWith(dist + sep)) {
      res.writeHead(403).end();
      return;
    }
    const file = await stat(target);
    if (file.isDirectory()) {
      res
        .writeHead(301, { Location: new URL(req.url, base).pathname + '/' })
        .end();
      return;
    }
    const ext = extname(target);
    res.setHeader('Content-Type', types[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    if (path.startsWith('/live/') && ext === '.xml')
      res.setHeader('Access-Control-Allow-Origin', '*');
    if (path === '/live/viewer/') {
      const html = await readFile(target, 'utf8');
      res.end(
        html.replace(
          'data-studio="' + official + '"',
          'data-studio="' + studio + '"',
        ),
      );
      return;
    }
    if (ext === '.html' && path.startsWith('/lab/')) {
      const text = await readFile(target, 'utf8');
      const publicUrl =
        official +
        '/?model=' +
        encodeURIComponent('https://feedstar.github.io/live/');
      const previewUrl =
        studio + '/?model=' + encodeURIComponent(base + '/live/');
      res.end(text.replaceAll(publicUrl, previewUrl));
      return;
    }
    const partial = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (partial && ext === '.mp4') {
      const start = +partial[1],
        end = Math.min(Number(partial[2] || file.size - 1), file.size - 1);
      if (start > end) {
        res.writeHead(416).end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': 'bytes ' + start + '-' + end + '/' + file.size,
        'Content-Length': end - start + 1,
        'Accept-Ranges': 'bytes',
      });
      createReadStream(target, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': file.size,
        'Accept-Ranges': 'bytes',
      });
      createReadStream(target).pipe(res);
    }
  }).catch((e) => {
    app.close();
    throw e;
  });
  const base = site.origin;
  return {
    base,
    studio,
    close: () => {
      site.close();
      app.close();
    },
  };
}
if (import.meta.main) {
  const { base } = await preview(Number(process.env.PORT || 4329));
  console.log('Feedstar preview ' + base + '/');
}
