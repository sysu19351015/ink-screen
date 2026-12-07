/**
 * Interactive pointer/touch/wheel image cropper matching the target e-paper aspect ratio.
 */

export class ImageCropper {
  constructor(canvas, { onChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = onChange || (() => {});

    this.image = null;
    this.targetWidth = 800;
    this.targetHeight = 480;

    // Transform state (pan in canvas pixels, zoom >= 1, rotation in degrees)
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.rotation = 0;

    // Pointer tracking
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.pointers = new Map();
    this.lastPinchDist = null;

    this._bindEvents();
    this.setTargetSize(800, 480);
  }

  setTargetSize(width, height) {
    this.targetWidth = width;
    this.targetHeight = height;
    // Preview canvas keeps aspect ratio at comfortable interactive resolution
    const maxW = 600;
    const scale = Math.min(1, maxW / width);
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);
    this.render();
  }

  setImage(img) {
    this.image = img;
    this.reset();
  }

  reset() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.rotation = 0;
    this.render();
    this.onChange(this.getState());
  }

  rotate(deltaDeg) {
    this.rotation = (this.rotation + deltaDeg + 360) % 360;
    this.panX = 0;
    this.panY = 0;
    this.render();
    this.onChange(this.getState());
  }

  setZoom(zoom) {
    this.zoom = Math.max(1, Math.min(3.5, Number(zoom) || 1));
    this._clampPan();
    this.render();
    this.onChange(this.getState());
  }

  getState() {
    return {
      zoom: this.zoom,
      panX: this.panX,
      panY: this.panY,
      rotation: this.rotation
    };
  }

  _getRotatedDims() {
    if (!this.image) return { w: 1, h: 1 };
    const swapped = this.rotation === 90 || this.rotation === 270;
    return {
      w: swapped ? this.image.naturalHeight || this.image.height : this.image.naturalWidth || this.image.width,
      h: swapped ? this.image.naturalWidth || this.image.width : this.image.naturalHeight || this.image.height
    };
  }

  _getDrawScale(cw, ch) {
    const { w, h } = this._getRotatedDims();
    const coverScale = Math.max(cw / w, ch / h);
    return coverScale * this.zoom;
  }

  _clampPan() {
    if (!this.image) return;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const { w, h } = this._getRotatedDims();
    const scale = this._getDrawScale(cw, ch);
    const maxPanX = Math.max(0, (w * scale - cw) / 2);
    const maxPanY = Math.max(0, (h * scale - ch) / 2);
    this.panX = Math.max(-maxPanX, Math.min(maxPanX, this.panX));
    this.panY = Math.max(-maxPanY, Math.min(maxPanY, this.panY));
  }

  render() {
    const { ctx, canvas } = this;
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#1b1d1c';
    ctx.fillRect(0, 0, cw, ch);

    if (!this.image) return;

    this._clampPan();
    const scale = this._getDrawScale(cw, ch);
    ctx.save();
    ctx.translate(cw / 2 + this.panX, ch / 2 + this.panY);
    ctx.rotate((this.rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(this.image, -this.image.width / 2, -this.image.height / 2);
    ctx.restore();

    // Subtle rule-of-thirds composition grid
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo((cw * i) / 3, 0);
      ctx.lineTo((cw * i) / 3, ch);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, (ch * i) / 3);
      ctx.lineTo(cw, (ch * i) / 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Render the cropped image at exact target e-paper resolution and return ImageData.
   */
  extractTargetImageData(imageOverride = null) {
    const img = imageOverride || this.image;
    if (!img) return null;

    const out = document.createElement('canvas');
    out.width = this.targetWidth;
    out.height = this.targetHeight;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);

    const useCustomTransform = !imageOverride || imageOverride === this.image;
    const rot = useCustomTransform ? this.rotation : 0;
    const zoom = useCustomTransform ? this.zoom : 1;
    const ratioX = out.width / this.canvas.width;
    const ratioY = out.height / this.canvas.height;
    const panX = useCustomTransform ? this.panX * ratioX : 0;
    const panY = useCustomTransform ? this.panY * ratioY : 0;

    const swapped = rot === 90 || rot === 270;
    const rw = swapped ? img.height : img.width;
    const rh = swapped ? img.width : img.height;
    const scale = Math.max(out.width / rw, out.height / rh) * zoom;

    octx.save();
    octx.translate(out.width / 2 + panX, out.height / 2 + panY);
    octx.rotate((rot * Math.PI) / 180);
    octx.scale(scale, scale);
    octx.drawImage(img, -img.width / 2, -img.height / 2);
    octx.restore();

    return octx.getImageData(0, 0, out.width, out.height);
  }

  _bindEvents() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.dragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      } else if (this.pointers.size === 2) {
        this.dragging = false;
        this.lastPinchDist = this._pinchDistance();
      }
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 2) {
        const dist = this._pinchDistance();
        if (this.lastPinchDist && dist > 0) {
          const factor = dist / this.lastPinchDist;
          this.setZoom(this.zoom * factor);
        }
        this.lastPinchDist = dist;
        return;
      }

      if (!this.dragging || !this.image) return;
      const rect = el.getBoundingClientRect();
      const scaleX = el.width / rect.width;
      const scaleY = el.height / rect.height;
      this.panX += (e.clientX - this.lastX) * scaleX;
      this.panY += (e.clientY - this.lastY) * scaleY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.render();
      this.onChange(this.getState());
    });

    const endPointer = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.lastPinchDist = null;
      if (this.pointers.size === 0) this.dragging = false;
    };

    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);

    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.image) return;
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        this.setZoom(this.zoom + delta);
      },
      { passive: false }
    );
  }

  _pinchDistance() {
    const pts = Array.from(this.pointers.values());
    if (pts.length < 2) return 0;
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return Math.hypot(dx, dy);
  }
}
