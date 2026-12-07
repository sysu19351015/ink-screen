/**
 * Gallery manager UI component.
 * Renders INK1 thumbnails directly onto <canvas>, supports reorder, delete, and display-now.
 */

import { decodeINK1, levelsToRGBA } from './frame-codec.js';

export class GalleryView {
  constructor({ gridEl, emptyEl, countEl, apiClient, onDisplay, onChanged, onError }) {
    this.gridEl = gridEl;
    this.emptyEl = emptyEl;
    this.countEl = countEl;
    this.apiClient = apiClient;
    this.onDisplay = onDisplay || (() => {});
    this.onChanged = onChanged || (() => {});
    this.onError = onError || (() => {});
    this.photos = [];
    this.currentPhotoId = null;
  }

  render(photos, currentPhotoId) {
    this.photos = Array.isArray(photos) ? photos : [];
    this.currentPhotoId = currentPhotoId;
    this.countEl.textContent = String(this.photos.length);
    this.gridEl.innerHTML = '';

    if (this.photos.length === 0) {
      this.emptyEl.classList.remove('hidden');
      return;
    }
    this.emptyEl.classList.add('hidden');

    this.photos.forEach((photo, idx) => {
      const card = document.createElement('article');
      card.className = `gallery-card${photo.id === currentPhotoId ? ' current' : ''}`;

      const thumb = document.createElement('canvas');
      thumb.className = 'gallery-thumb';
      thumb.width = photo.width || 400;
      thumb.height = photo.height || 240;
      this._loadThumbnail(photo.id, thumb);

      const info = document.createElement('div');
      info.className = 'gallery-info';

      const title = document.createElement('div');
      title.className = 'gallery-title';
      title.textContent = photo.name || photo.id;

      const meta = document.createElement('div');
      meta.className = 'gallery-meta';
      const bppLabel = photo.bpp === 1 ? '黑白 1-bit' : '4 灰阶 2-bit';
      const sizeKb = photo.size ? `${Math.round(photo.size / 1024)} KB` : '';
      meta.innerHTML = `<span>${photo.width}×${photo.height} · ${bppLabel}</span><span>${sizeKb}</span>`;

      const actions = document.createElement('div');
      actions.className = 'gallery-actions';

      const displayBtn = document.createElement('button');
      displayBtn.className = 'btn btn-sm btn-primary';
      displayBtn.type = 'button';
      displayBtn.textContent = photo.id === currentPhotoId ? '当前显示' : '立即上屏';
      displayBtn.addEventListener('click', () => this._handleDisplay(photo.id));

      const upBtn = document.createElement('button');
      upBtn.className = 'btn btn-sm';
      upBtn.type = 'button';
      upBtn.textContent = '◀';
      upBtn.title = '前移';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => this._handleMove(idx, idx - 1));

      const downBtn = document.createElement('button');
      downBtn.className = 'btn btn-sm';
      downBtn.type = 'button';
      downBtn.textContent = '▶';
      downBtn.title = '后移';
      downBtn.disabled = idx === this.photos.length - 1;
      downBtn.addEventListener('click', () => this._handleMove(idx, idx + 1));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-sm btn-danger';
      delBtn.type = 'button';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', () => this._handleDelete(photo.id, photo.name));

      actions.append(displayBtn, upBtn, downBtn, delBtn);
      info.append(title, meta, actions);
      card.append(thumb, info);
      this.gridEl.append(card);
    });
  }

  async _loadThumbnail(photoId, canvas) {
    try {
      const bytes = await this.apiClient.fetchPhotoBinary(photoId);
      const decoded = decodeINK1(bytes);
      canvas.width = decoded.width;
      canvas.height = decoded.height;
      const rgba = levelsToRGBA(decoded.levels, decoded.bpp, { paperTint: true });
      const ctx = canvas.getContext('2d');
      ctx.putImageData(new ImageData(rgba, decoded.width, decoded.height), 0, 0);
    } catch (err) {
      console.warn('Thumbnail load failed:', photoId, err);
    }
  }

  async _handleDisplay(photoId) {
    try {
      await this.apiClient.displayPhoto(photoId);
      this.onDisplay(photoId);
    } catch (err) {
      this.onError(err.message);
    }
  }

  async _handleMove(fromIdx, toIdx) {
    if (toIdx < 0 || toIdx >= this.photos.length) return;
    const ids = this.photos.map((p) => p.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    try {
      await this.apiClient.reorderPhotos(ids);
      this.onChanged('相册顺序已更新');
    } catch (err) {
      this.onError(err.message);
    }
  }

  async _handleDelete(photoId, name) {
    try {
      await this.apiClient.deletePhoto(photoId);
      this.onChanged(`已删除「${name || photoId}」`);
    } catch (err) {
      this.onError(err.message);
    }
  }
}
