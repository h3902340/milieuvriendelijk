import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { DIST_DIR } from './lib.mjs';

const PORT = Number(process.env.PORT || 4321);
const distPath = DIST_DIR.pathname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

function safeJoin(root, urlPath) {
  const p = normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
  return join(root, p);
}

async function tryFile(filePath) {
  try {
    const s = await stat(filePath);
    if (!s.isFile()) return null;
    return await readFile(filePath);
  } catch {
    return null;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';

    // Support pretty URLs: /posts/x -> /posts/x/index.html
    const candidates = pathname.endsWith('/')
      ? [`${pathname}index.html`]
      : [pathname, `${pathname}/index.html`];

    let body = null;
    let servedPath = null;
    for (const c of candidates) {
      const filePath = safeJoin(distPath, c);
      body = await tryFile(filePath);
      if (body) {
        servedPath = c;
        break;
      }
    }

    if (!body) {
      const notFound = await tryFile(safeJoin(distPath, '/404.html'));
      res.statusCode = 404;
      res.setHeader('content-type', MIME['.html']);
      res.end(notFound || 'Not found');
      return;
    }

    const ext = extname(servedPath || '').toLowerCase();
    res.statusCode = 200;
    res.setHeader('content-type', MIME[ext] || 'application/octet-stream');
    res.end(body);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.end(`Server error: ${e?.message || e}`);
  }
});

server.listen(PORT, () => {
  // Intentionally concise (dev server logs).
  console.log(`Serving dist on http://localhost:${PORT}`);
});

