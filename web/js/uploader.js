/**
 * Single & batch photo upload queue manager.
 * Loads File objects into Image elements and coordinates sequential INK1 uploads.
 */

export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`无法解析图片: ${file.name}`));
    };
    img.src = url;
  });
}

export class UploadQueue {
  constructor({ onQueueChange, onSelect, onProgress } = {}) {
    this.items = [];
    this.activeIndex = -1;
    this.onQueueChange = onQueueChange || (() => {});
    this.onSelect = onSelect || (() => {});
    this.onProgress = onProgress || (() => {});
  }

  async addFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return 0;

    let added = 0;
    for (const file of files) {
      try {
        const { img, url } = await loadImageFile(file);
        this.items.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name.replace(/\.[^.]+$/, '') || 'photo',
          file,
          img,
          url
        });
        added++;
      } catch (err) {
        console.warn(err);
      }
    }

    if (this.activeIndex === -1 && this.items.length > 0) {
      this.select(0);
    } else {
      this.onQueueChange(this.items, this.activeIndex);
    }
    return added;
  }

  select(index) {
    if (index < 0 || index >= this.items.length) return;
    this.activeIndex = index;
    this.onSelect(this.items[index], index);
    this.onQueueChange(this.items, this.activeIndex);
  }

  getActive() {
    if (this.activeIndex < 0 || this.activeIndex >= this.items.length) return null;
    return this.items[this.activeIndex];
  }

  clear() {
    for (const item of this.items) {
      URL.revokeObjectURL(item.url);
    }
    this.items = [];
    this.activeIndex = -1;
    this.onSelect(null, -1);
    this.onQueueChange(this.items, this.activeIndex);
  }

  /**
   * Upload either the currently selected photo or all queued photos.
   */
  async upload({ mode = 'single', previewEngine, apiClient }) {
    const targets =
      mode === 'all' ? this.items : this.getActive() ? [this.getActive()] : [];
    if (!targets.length) return [];

    const results = [];
    for (let i = 0; i < targets.length; i++) {
      const item = targets[i];
      this.onProgress({
        current: i + 1,
        total: targets.length,
        percent: Math.round(((i + 0.25) / targets.length) * 100),
        message: `正在转换并上传 (${i + 1}/${targets.length}): ${item.name}`
      });

      const isCurrent = item === this.getActive();
      const frame = previewEngine.encodeFrame(isCurrent ? null : item.img);
      const displayNow = i === targets.length - 1;
      const res = await apiClient.uploadPhoto(frame, {
        name: item.name,
        displayNow
      });
      results.push(res);

      this.onProgress({
        current: i + 1,
        total: targets.length,
        percent: Math.round(((i + 1) / targets.length) * 100),
        message: `已完成 (${i + 1}/${targets.length}): ${item.name}`
      });
    }
    return results;
  }
}
