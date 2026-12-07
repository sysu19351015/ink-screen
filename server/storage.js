/**
 * Zero-dependency file-backed photo gallery and configuration store
 * mirroring ESP32-S3 LittleFS behavior.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DEFAULT_CONFIG, sanitizeConfig } from '../web/js/protocol.js';
import { parseINK1Header } from '../web/js/frame-codec.js';
import { generateHalftoneSample, generateMountainSample } from './sample-generator.js';

export class FrameStorage {
  constructor(dataDir, { seedSamples = true } = {}) {
    this.dataDir = dataDir;
    this.photosDir = path.join(dataDir, 'photos');
    this.configPath = path.join(dataDir, 'config.json');
    this.indexPath = path.join(dataDir, 'gallery.json');

    fs.mkdirSync(this.photosDir, { recursive: true });

    this.config = this._loadJson(this.configPath, { ...DEFAULT_CONFIG });
    this.config = sanitizeConfig(this.config, DEFAULT_CONFIG);
    this.photos = this._loadJson(this.indexPath, []);

    if (seedSamples && this.photos.length === 0) {
      this._seedDefaultSamples();
    }
    this._persist();
  }

  _loadJson(filePath, fallback) {
    try {
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
      }
    } catch {
      // Fallback to default on corrupted JSON
    }
    return fallback;
  }

  _persist() {
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
    fs.writeFileSync(this.indexPath, JSON.stringify(this.photos, null, 2));
  }

  _seedDefaultSamples() {
    const sample1 = generateMountainSample(this.config.width, this.config.height);
    const meta1 = this.addPhoto(sample1, { name: '示例 · 水墨远山 (4灰阶)', displayNow: true });

    const sample2 = generateHalftoneSample(this.config.width, this.config.height);
    this.addPhoto(sample2, { name: '示例 · 复古网点 (黑白)', displayNow: false });

    this.config.currentPhotoId = meta1.id;
  }

  getConfig() {
    return { ...this.config };
  }

  updateConfig(partial) {
    this.config = sanitizeConfig(partial, this.config);
    this._persist();
    return this.getConfig();
  }

  listPhotos() {
    return this.photos.map((p) => ({ ...p }));
  }

  getPhotoMeta(id) {
    return this.photos.find((p) => p.id === id) || null;
  }

  getPhotoBinary(id) {
    const meta = this.getPhotoMeta(id);
    if (!meta) return null;
    const filePath = path.join(this.photosDir, `${meta.id}.ink1`);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  }

  addPhoto(ink1Buffer, { name = 'photo', displayNow = true } = {}) {
    const bytes = ink1Buffer instanceof Uint8Array ? ink1Buffer : new Uint8Array(ink1Buffer);
    const header = parseINK1Header(bytes);
    const id = `p_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const safeName = String(name || 'photo').trim().slice(0, 48) || id;

    const filePath = path.join(this.photosDir, `${id}.ink1`);
    fs.writeFileSync(filePath, bytes);

    const meta = {
      id,
      name: safeName,
      width: header.width,
      height: header.height,
      bpp: header.bpp,
      size: bytes.byteLength,
      createdAt: new Date().toISOString()
    };

    this.photos.push(meta);
    if (displayNow || !this.config.currentPhotoId) {
      this.config.currentPhotoId = id;
    }
    this._persist();
    return { ...meta };
  }

  displayPhoto(id) {
    const meta = this.getPhotoMeta(id);
    if (!meta) return null;
    this.config.currentPhotoId = meta.id;
    this._persist();
    return { ...meta };
  }

  deletePhoto(id) {
    const idx = this.photos.findIndex((p) => p.id === id);
    if (idx === -1) return false;

    const [removed] = this.photos.splice(idx, 1);
    const filePath = path.join(this.photosDir, `${removed.id}.ink1`);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    if (this.config.currentPhotoId === id) {
      this.config.currentPhotoId = this.photos[0]?.id || null;
    }
    this._persist();
    return true;
  }

  reorderPhotos(orderIds) {
    if (!Array.isArray(orderIds)) {
      throw new Error('order must be an array of photo IDs');
    }
    const byId = new Map(this.photos.map((p) => [p.id, p]));
    const reordered = [];
    for (const id of orderIds) {
      if (byId.has(id)) {
        reordered.push(byId.get(id));
        byId.delete(id);
      }
    }
    // Preserve any remaining photos not listed
    for (const leftover of byId.values()) {
      reordered.push(leftover);
    }
    this.photos = reordered;
    this._persist();
    return this.listPhotos();
  }

  stepSlideshow(direction = 1) {
    if (this.photos.length === 0) return null;
    if (this.photos.length === 1) {
      this.config.currentPhotoId = this.photos[0].id;
      this._persist();
      return { ...this.photos[0] };
    }

    const curIdx = this.photos.findIndex((p) => p.id === this.config.currentPhotoId);
    let nextIdx;

    if (this.config.order === 'random' && direction > 0) {
      do {
        nextIdx = Math.floor(Math.random() * this.photos.length);
      } while (nextIdx === curIdx);
    } else {
      const base = curIdx === -1 ? 0 : curIdx;
      nextIdx = (base + direction + this.photos.length) % this.photos.length;
    }

    const target = this.photos[nextIdx];
    this.config.currentPhotoId = target.id;
    this._persist();
    return { ...target };
  }
}
