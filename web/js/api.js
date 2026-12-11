/**
 * HTTP REST API client shared between Node.js local demo server and ESP32-S3 firmware.
 */

export class ApiClient {
  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  async _json(path, options = {}) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(text || `HTTP ${res.status}`);
    }
    return res.json();
  }

  getStatus() {
    return this._json('/api/status');
  }

  getConfig() {
    return this._json('/api/config');
  }

  updateConfig(config) {
    return this._json('/api/config', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  }

  listPhotos() {
    return this._json('/api/photos');
  }

  async uploadPhoto(ink1Bytes, { name = 'photo', displayNow = true } = {}) {
    const qs = new URLSearchParams({
      name: name.slice(0, 48),
      display: displayNow ? '1' : '0'
    });
    const res = await fetch(`${this.baseUrl}/api/photos?${qs.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: ink1Bytes
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(text || `上传失败 (${res.status})`);
    }
    return res.json();
  }

  async fetchPhotoBinary(id) {
    const res = await fetch(`${this.baseUrl}/api/photos/${encodeURIComponent(id)}/bin`);
    if (!res.ok) {
      throw new Error(`无法获取图像帧 (${res.status})`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  displayPhoto(id) {
    return this._json(`/api/photos/${encodeURIComponent(id)}/display`, {
      method: 'POST'
    });
  }

  deletePhoto(id) {
    return this._json(`/api/photos/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  }

  reorderPhotos(order) {
    return this._json('/api/photos/reorder', {
      method: 'POST',
      body: JSON.stringify({ order })
    });
  }

  slideshowNext() {
    return this._json('/api/slideshow/next', { method: 'POST' });
  }

  slideshowPrev() {
    return this._json('/api/slideshow/prev', { method: 'POST' });
  }

  getWeather(city = '广州') {
    const qs = new URLSearchParams({ city });
    return this._json(`/api/weather?${qs.toString()}`);
  }
}
