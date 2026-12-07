/**
 * Browser-embedded E-Paper hardware simulator.
 * Decodes INK1 frames, simulates realistic e-ink full-refresh flash cycles,
 * and visualizes low-power standby / quiet-hours status.
 */

import { decodeINK1, levelsToRGBA } from './frame-codec.js';

export class EPaperSimulator {
  constructor({ canvas, flashEl, ledEl, statusEl, metaEl }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.flashEl = flashEl;
    this.ledEl = ledEl;
    this.statusEl = statusEl;
    this.metaEl = metaEl;
    this._busy = false;
  }

  /**
   * Render an INK1 binary buffer onto the simulated e-paper panel with optional full-refresh flash.
   */
  async renderINK1(bytes, { animate = true, label = '' } = {}) {
    const decoded = decodeINK1(bytes);
    const { width, height, bpp, levels } = decoded;

    if (animate) {
      await this._playRefreshAnimation();
    }

    this.canvas.width = width;
    this.canvas.height = height;
    const rgba = levelsToRGBA(levels, bpp, { paperTint: true });
    this.ctx.putImageData(new ImageData(rgba, width, height), 0, 0);

    const modeText = bpp === 1 ? '黑白 2 色 (1-bit)' : '4 灰阶 (2-bit)';
    this.metaEl.textContent = `${width}×${height} · ${modeText}${label ? ` · ${label}` : ''}`;
    this.statusEl.textContent = '待机 · 零功耗保持画面';
  }

  /**
   * Render a clean placeholder welcome frame when the gallery is empty.
   */
  renderWelcome(width = 800, height = 480) {
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.ctx;
    ctx.fillStyle = '#eceae0';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#181a19';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    ctx.fillStyle = '#181a19';
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('InkFrame E-Paper', width / 2, height / 2 - 18);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#626460';
    ctx.fillText('在下方上传你的第一张照片即可实时呈现在此', width / 2, height / 2 + 28);

    this.metaEl.textContent = `${width}×${height} · 等待上传`;
  }

  async triggerRefreshFlash() {
    await this._playRefreshAnimation();
    this.statusEl.textContent = '全刷完成 · 零功耗保持画面';
  }

  _playRefreshAnimation() {
    if (this._busy) return Promise.resolve();
    this._busy = true;
    this.ledEl.classList.add('busy');
    this.statusEl.textContent = '正在执行 e-ink 全屏刷新...';

    return new Promise((resolve) => {
      this.flashEl.classList.remove('flashing');
      // Force reflow so animation restarts cleanly
      void this.flashEl.offsetWidth;
      this.flashEl.classList.add('flashing');

      setTimeout(() => {
        this.flashEl.classList.remove('flashing');
        this.ledEl.classList.remove('busy');
        this._busy = false;
        resolve();
      }, 1180);
    });
  }
}
