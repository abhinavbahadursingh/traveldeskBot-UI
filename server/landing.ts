// Serves the Wayvik landing page (../landing, a separate Vite site) at "/" from the app's
// dev and preview servers. The app itself lives at /trips (My Trips; /dashboard redirects there), /book, /plan, /gst, /admin.
//   /                 → landing/dist/index.html
//   /landing/x        → landing/dist/x (the landing build uses base "/landing/")
//   /destinations/s   → landing/dist/destinations/s/index.html (pilgrimage destination pages)
//   /?booking=<id>    → 302 to /trips?view=bookings&booking=<id> (links already posted in Slack)
import fs from 'node:fs';
import path from 'node:path';
import type { Connect } from 'vite';

const DIST = path.resolve('landing/dist');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
};

function send(res: Parameters<Connect.NextHandleFunction>[1], file: string, cache: string) {
  res.statusCode = 200;
  res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
  res.setHeader('Cache-Control', cache);
  fs.createReadStream(file).pipe(res);
}

export const landingPage: Connect.NextHandleFunction = (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const url = new URL(req.url ?? '/', 'http://x');

  if (url.pathname === '/' || url.pathname === '/index.html') {
    const booking = url.searchParams.get('booking');
    if (booking) {
      res.statusCode = 302;
      res.setHeader('Location', '/trips?view=bookings&booking=' + encodeURIComponent(booking));
      return res.end();
    }
    const index = path.join(DIST, 'index.html');
    if (!fs.existsSync(index)) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.end('The landing page is not built yet. Run: npm run landing:build\nThe app is at /trips.');
    }
    return send(res, index, 'no-cache');
  }

  // /destinations/<slug>: the static destination pages (landing/destinations/, built with the landing site).
  const dest = /^\/destinations\/([a-z0-9-]+)\/?$/.exec(url.pathname);
  if (dest) {
    const page = path.join(DIST, 'destinations', dest[1], 'index.html');
    if (!fs.existsSync(page)) {
      res.statusCode = 404;
      return res.end();
    }
    return send(res, page, 'no-cache');
  }

  if (url.pathname.startsWith('/landing/')) {
    // Resolve inside landing/dist only; anything that escapes it is not ours.
    const file = path.resolve(DIST, '.' + decodeURIComponent(url.pathname.slice('/landing'.length)));
    if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.statusCode = 404;
      return res.end();
    }
    // Hashed build files never change; everything else revalidates.
    const hashed = file.includes(path.sep + 'assets' + path.sep);
    return send(res, file, hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
  }

  next();
};
