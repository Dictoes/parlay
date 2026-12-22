import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nbaDataHandler from './api/nba-data.js';
import playerGamelogHandler from './api/player-gamelog.js';
import cronRefreshHandler from './api/cron-refresh.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function attachVercelResHelpers(res) {
  let statusCode = 200;
  res.status = (code) => {
    statusCode = code;
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    if (!res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.statusCode = statusCode;
    res.end(JSON.stringify(payload));
    return res;
  };
  res.send = (body) => {
    res.statusCode = statusCode;
    res.end(body);
    return res;
  };
  return res;
}

const API_ROUTES = {
  '/api/nba-data': nbaDataHandler,
  '/api/player-gamelog': playerGamelogHandler,
  '/api/cron-refresh': cronRefreshHandler
};

const server = http.createServer(async (req, res) => {
  const host = req.headers.host || `localhost:${PORT}`;
  const parsedUrl = new URL(req.url || '/', `http://${host}`);
  const pathname = parsedUrl.pathname;

  if (API_ROUTES[pathname]) {
    const query = {};
    for (const [k, v] of parsedUrl.searchParams.entries()) {
      query[k] = v;
    }
    req.query = query;
    attachVercelResHelpers(res);
    try {
      await API_ROUTES[pathname](req, res);
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ error: err.message || 'Internal Server Error' });
      }
    }
    return;
  }

  let filePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.normalize(path.join(PUBLIC_DIR, filePath));

  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  try {
    const data = await readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.statusCode = 200;
    res.end(data);
  } catch {
    if (!path.extname(filePath)) {
      try {
        const indexHtml = await readFile(path.join(PUBLIC_DIR, 'index.html'));
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.statusCode = 200;
        res.end(indexHtml);
        return;
      } catch {
        // fall through to 404
      }
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.statusCode = 404;
    res.end('Not found');
  }
});

server.listen(PORT, () => {
  console.log(`parlayPALDO live server running at http://localhost:${PORT}`);
});
