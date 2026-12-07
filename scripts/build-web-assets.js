/**
 * Copies the PWA frontend (web/) into firmware/data/web/ for PlatformIO LittleFS upload,
 * reporting total flash footprint so beginners know how much LittleFS space is used.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'web');
const DEST_DIR = path.join(ROOT, 'firmware', 'data', 'web');

const GZIP_EXTS = new Set(['.html', '.css', '.js', '.json', '.svg']);

function walk(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.join(base, entry.name);
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, rel));
    } else {
      out.push({ rel, full });
    }
  }
  return out;
}

export function buildWebAssets({ gzip = false } = {}) {
  fs.rmSync(DEST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DEST_DIR, { recursive: true });

  const files = walk(SRC_DIR);
  let totalRaw = 0;
  let totalOut = 0;

  for (const { rel, full } of files) {
    const raw = fs.readFileSync(full);
    totalRaw += raw.byteLength;

    const ext = path.extname(rel).toLowerCase();
    const shouldGzip = gzip && GZIP_EXTS.has(ext);
    const targetPath = path.join(DEST_DIR, shouldGzip ? `${rel}.gz` : rel);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });

    const payload = shouldGzip ? zlib.gzipSync(raw, { level: 9 }) : raw;
    fs.writeFileSync(targetPath, payload);
    totalOut += payload.byteLength;
  }

  return { fileCount: files.length, totalRaw, totalOut, destDir: DEST_DIR };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const gzip = process.argv.includes('--gzip');
  const stats = buildWebAssets({ gzip });
  console.log(
    `[build-web-assets] Synced ${stats.fileCount} files to ${path.relative(ROOT, stats.destDir)} ` +
      `(${(stats.totalRaw / 1024).toFixed(1)} KB raw -> ${(stats.totalOut / 1024).toFixed(1)} KB output)`
  );
}
