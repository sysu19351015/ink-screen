/**
 * Interactive 4-shade e-paper doodle & family sticky-note board.
 * Supports touch & mouse drawing, undo stack, quick stationery templates, and text stamps.
 */

export class DoodleBoard {
  constructor(canvas, { onChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.onChange = onChange || (() => {});

    this.color = '#000000';
    this.brushSize = 6;
    this.drawing = false;
    this.lastPt = null;
    this.history = [];
    this.maxHistory = 25;

    this._bindEvents();
    this.clear('blank');
  }

  resize(width, height) {
    if (this.canvas.width === width && this.canvas.height === height) return;
    const prev = document.createElement('canvas');
    prev.width = this.canvas.width;
    prev.height = this.canvas.height;
    prev.getContext('2d').drawImage(this.canvas, 0, 0);

    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, width, height);
    if (prev.width > 0 && prev.height > 0) {
      this.ctx.drawImage(prev, 0, 0, width, height);
    }
    this.history = [];
    this._saveSnapshot();
  }

  setColor(hex) {
    this.color = hex;
  }

  setBrushSize(px) {
    this.brushSize = Math.max(2, Math.min(36, Number(px) || 6));
  }

  clear(template = 'blank') {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    if (template === 'dots') {
      ctx.fillStyle = '#aaaaaa';
      const step = Math.max(20, Math.round(Math.min(w, h) / 16));
      for (let y = step; y < h - step / 2; y += step) {
        for (let x = step; x < w - step / 2; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (template === 'memo') {
      const pad = 22;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      ctx.fillStyle = '#000000';
      ctx.fillRect(pad, pad, w - pad * 2, 54);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText('📌 家庭留言板 · FAMILY MEMO', pad + 18, pad + 28);

      // Subtle ruled lines
      ctx.strokeStyle = '#cccccc';
      ctx.lineWidth = 1;
      for (let y = pad + 110; y < h - pad - 20; y += 52) {
        ctx.beginPath();
        ctx.moveTo(pad + 20, y);
        ctx.lineTo(w - pad - 20, y);
        ctx.stroke();
      }
    } else if (template === 'dnd') {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 6;
      ctx.strokeRect(24, 24, w - 48, h - 48);
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(Math.min(w, h) * 0.14)}px "PingFang SC", sans-serif`;
      ctx.fillText('请勿打扰 · 专注中', w / 2, h * 0.36);
      ctx.font = `600 ${Math.round(Math.min(w, h) * 0.055)}px "PingFang SC", sans-serif`;
      ctx.fillStyle = '#555555';
      ctx.fillText('DO NOT DISTURB — 在下方手写补充预计结束时间', w / 2, h * 0.52);
    }

    this._saveSnapshot();
    this.onChange();
  }

  stampText(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.max(22, Math.min(44, Math.floor((w * 0.78) / Math.max(6, clean.length))));
    ctx.font = `700 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(clean, w / 2, h * 0.78);
    ctx.restore();

    this._saveSnapshot();
    this.onChange();
  }

  undo() {
    if (this.history.length <= 1) return false;
    this.history.pop();
    const prev = this.history[this.history.length - 1];
    this.ctx.putImageData(prev, 0, 0);
    this.onChange();
    return true;
  }

  _saveSnapshot() {
    const snap = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    this.history.push(snap);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
  }

  _pointFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * this.canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * this.canvas.height) / rect.height
    };
  }

  _bindEvents() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      this.drawing = true;
      this.lastPt = this._pointFromEvent(e);
      // Draw initial dot
      this.ctx.fillStyle = this.color;
      this.ctx.beginPath();
      this.ctx.arc(this.lastPt.x, this.lastPt.y, this.brushSize / 2, 0, Math.PI * 2);
      this.ctx.fill();
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.drawing || !this.lastPt) return;
      e.preventDefault();
      const pt = this._pointFromEvent(e);
      this.ctx.strokeStyle = this.color;
      this.ctx.lineWidth = this.brushSize;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';
      this.ctx.beginPath();
      this.ctx.moveTo(this.lastPt.x, this.lastPt.y);
      this.ctx.lineTo(pt.x, pt.y);
      this.ctx.stroke();
      this.lastPt = pt;
    });

    const finish = () => {
      if (!this.drawing) return;
      this.drawing = false;
      this.lastPt = null;
      this._saveSnapshot();
      this.onChange();
    };

    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
  }
}
