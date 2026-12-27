// Only local development and local static previews use this server. Serve the
// unchanged official Studio assets from a different loopback origin. This lets
// Live read unpublished local XML without forwarding the URL or model anywhere.
import http from 'node:http';
import { once } from 'node:events';

const host = '127.0.0.1';
const official = 'https://live.mujoco.org';

export async function serveLocal(port, handler) {
  let origin;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      if (
        url.origin !== origin ||
        req.headers.host !== url.host ||
        !['GET', 'HEAD'].includes(req.method)
      ) {
        res.writeHead(403).end();
        return;
      }
      res.setHeader('Referrer-Policy', 'no-referrer');
      await handler(decodeURIComponent(url.pathname), req, res);
    } catch (e) {
      if (!res.headersSent)
        res.writeHead(e.code === 'ENOENT' ? 404 : 502, {
          'Content-Type': 'text/plain; charset=utf-8',
        });
      res.end('Resource unavailable');
      if (e.code !== 'ENOENT') console.error(e.message);
    }
  });
  server.listen(port, host);
  await once(server, 'listening');
  origin = 'http://' + host + ':' + server.address().port;
  return { origin, close: () => server.close() };
}

async function officialFile(path) {
  const response = await fetch(official + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok)
    throw Error('Live asset ' + path + ' failed: ' + response.status);
  return {
    type: response.headers.get('Content-Type'),
    body: Buffer.from(await response.arrayBuffer()),
  };
}
export async function serveStudio(port = 0) {
  const cache = new Map();
  return serveLocal(port, async (path, req, res) => {
    // No general-purpose proxy. No client headers, URLs, model paths or queries are
    // sent upstream. Keep the official program in memory only while previewing.
    if (
      !/^\/(?:live\.(?:css|js)|bin\/(?:ios\/)?(?:mujoco_studio\.(?:js|wasm)|assets\/[\w.\[\]-]+))?$/.test(
        path,
      )
    ) {
      res.writeHead(404).end();
      return;
    }
    if (!cache.has(path))
      cache.set(
        path,
        officialFile(path).catch((e) => {
          cache.delete(path);
          throw e;
        }),
      );
    const { type, body } = await cache.get(path);
    res.writeHead(200, {
      'Content-Type': type || 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600',
      'Access-Control-Allow-Origin': '*',
      'Content-Length': body.length,
    });
    res.end(body);
  });
}

export function liveDevelopment() {
  let studio;
  return {
    name: 'feedstar-live-preview',
    hooks: {
      async 'astro:server:setup'() {
        studio = await serveStudio();
        process.env.FEEDSTAR_LOCAL_LIVE = studio.origin;
      },
      'astro:server:done'() {
        studio?.close();
        delete process.env.FEEDSTAR_LOCAL_LIVE;
      },
    },
  };
}
