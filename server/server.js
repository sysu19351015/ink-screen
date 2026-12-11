/**
 * Zero-dependency Node.js local demo server for InkFrame.
 * Serves the mobile PWA static files and implements the exact same REST API
 * as the ESP32-S3 firmware.
 */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FrameStorage } from './storage.js';
import { fetchCityWeather } from './weather.js';
import { isInQuietHours } from '../web/js/protocol.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
};

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        return info.address;
      }
    }
  }
  return '127.0.0.1';
}

function readBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

export function createInkFrameServer({
  dataDir = path.join(ROOT_DIR, '.server-data'),
  webDir = path.join(ROOT_DIR, 'web'),
  seedSamples = true
} = {}) {
  const storage = new FrameStorage(dataDir, { seedSamples });
  const startedAt = Date.now();
  let lastSlideshowTick = Date.now();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);
      const method = req.method || 'GET';

      // --- REST API ---
      if (pathname === '/api/status' && method === 'GET') {
        const cfg = storage.getConfig();
        return sendJson(res, 200, {
          platform: 'node-demo',
          deviceName: cfg.deviceName,
          ip: getLanIp(),
          uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
          photoCount: storage.listPhotos().length,
          currentPhotoId: cfg.currentPhotoId,
          quietHoursActive: isInQuietHours(cfg),
          batteryPercent: 94
        });
      }

      if (pathname === '/api/weather' && method === 'GET') {
        const city = url.searchParams.get('city') || '广州';
        const weather = await fetchCityWeather(city);
        return sendJson(res, 200, weather);
      }

      if (pathname === '/api/config' && method === 'GET') {
        return sendJson(res, 200, storage.getConfig());
      }

      if (pathname === '/api/config' && method === 'PUT') {
        const raw = await readBody(req, 64 * 1024);
        const parsed = JSON.parse(raw.toString('utf8') || '{}');
        const updated = storage.updateConfig(parsed);
        return sendJson(res, 200, updated);
      }

      if (pathname === '/api/photos' && method === 'GET') {
        return sendJson(res, 200, {
          currentPhotoId: storage.getConfig().currentPhotoId,
          photos: storage.listPhotos()
        });
      }

      if (pathname === '/api/photos' && method === 'POST') {
        const buf = await readBody(req, 2 * 1024 * 1024);
        const name = url.searchParams.get('name') || 'photo';
        const displayNow = url.searchParams.get('display') !== '0';
        const meta = storage.addPhoto(buf, { name, displayNow });
        return sendJson(res, 201, meta);
      }

      if (pathname === '/api/photos/reorder' && method === 'POST') {
        const raw = await readBody(req, 64 * 1024);
        const parsed = JSON.parse(raw.toString('utf8') || '{}');
        const photos = storage.reorderPhotos(parsed.order);
        return sendJson(res, 200, { photos });
      }

      if (pathname === '/api/slideshow/next' && method === 'POST') {
        const next = storage.stepSlideshow(1);
        if (!next) return sendError(res, 404, '相册为空');
        return sendJson(res, 200, { currentPhoto: next });
      }

      if (pathname === '/api/slideshow/prev' && method === 'POST') {
        const prev = storage.stepSlideshow(-1);
        if (!prev) return sendError(res, 404, '相册为空');
        return sendJson(res, 200, { currentPhoto: prev });
      }

      // Photo item routes: /api/photos/:id[/bin|/display]
      const photoMatch = pathname.match(/^\/api\/photos\/([^/]+)(?:\/(bin|display))?$/);
      if (photoMatch) {
        const [, id, action] = photoMatch;

        if (!action && method === 'DELETE') {
          const ok = storage.deletePhoto(id);
          if (!ok) return sendError(res, 404, '照片不存在');
          return sendJson(res, 200, { deleted: id, currentPhotoId: storage.getConfig().currentPhotoId });
        }

        if (action === 'bin' && method === 'GET') {
          const bin = storage.getPhotoBinary(id);
          if (!bin) return sendError(res, 404, '图像帧不存在');
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Length': bin.byteLength,
            'Cache-Control': 'public, max-age=3600'
          });
          res.end(bin);
          return;
        }

        if (action === 'display' && method === 'POST') {
          const meta = storage.displayPhoto(id);
          if (!meta) return sendError(res, 404, '照片不存在');
          return sendJson(res, 200, { currentPhoto: meta });
        }
      }

      if (pathname.startsWith('/api/')) {
        return sendError(res, 404, 'Unknown API endpoint');
      }

      // --- Static PWA files ---
      const relPath = pathname === '/' ? '/index.html' : pathname;
      const safePath = path.normalize(path.join(webDir, relPath));
      if (!safePath.startsWith(path.resolve(webDir))) {
        return sendError(res, 403, 'Forbidden');
      }
      if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
        return sendError(res, 404, 'Not Found');
      }

      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
      });
      fs.createReadStream(safePath).pipe(res);
    } catch (err) {
      sendError(res, 400, err.message || 'Bad Request');
    }
  });

  // Background slideshow ticker (checks every 30s)
  const ticker = setInterval(() => {
    const cfg = storage.getConfig();
    if (!cfg.slideshowEnabled || isInQuietHours(cfg)) return;
    const elapsedMs = Date.now() - lastSlideshowTick;
    if (elapsedMs >= cfg.intervalMinutes * 60 * 1000) {
      storage.stepSlideshow(1);
      lastSlideshowTick = Date.now();
    }
  }, 30_000);
  ticker.unref();

  server.on('close', () => clearInterval(ticker));
  return { server, storage };
}

// Direct CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createInkFrameServer();
  server.listen(port, host, () => {
    const lanIp = getLanIp();
    console.log('');
    console.log('  InkFrame 本地演示服务器已启动（零依赖 Node.js）');
    console.log(`  本机访问:   http://localhost:${port}`);
    console.log(`  手机局域网: http://${lanIp}:${port}`);
    console.log('');
  });
}
