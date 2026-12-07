/**
 * Real-time e-paper preview engine.
 * Combines ImageCropper output with dithering options and encodes INK1 frames.
 */

import { ditherRGBA } from './dither.js';
import { encodeINK1, levelsToRGBA } from './frame-codec.js';
import { INK1_HEADER_SIZE, getPayloadSize } from './protocol.js';

export class PreviewEngine {
  constructor(canvas, cropper, { onMetrics } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cropper = cropper;
    this.onMetrics = onMetrics || (() => {});

    this.options = {
      bpp: 2,
      algorithm: 'floyd-steinberg',
      brightness: 0,
      contrast: 10,
      gamma: 1.0,
      invert: false,
      paperTint: true
    };

    this._rafId = null;
    this._lastLevels = null;
  }

  setTargetSize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.cropper.setTargetSize(width, height);
    this.scheduleRender();
  }

  updateOptions(partial) {
    Object.assign(this.options, partial);
    this.scheduleRender();
  }

  scheduleRender() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = requestAnimationFrame(() => {
      this._rafId = null;
      this.renderNow();
    });
  }

  renderNow() {
    const imgData = this.cropper.extractTargetImageData();
    if (!imgData) return null;

    const { width, height } = imgData;
    const levels = ditherRGBA(imgData.data, width, height, this.options);
    this._lastLevels = levels;

    const rgba = levelsToRGBA(levels, this.options.bpp, {
      paperTint: this.options.paperTint
    });
    const outImageData = new ImageData(rgba, width, height);
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx.putImageData(outImageData, 0, 0);

    const byteSize = INK1_HEADER_SIZE + getPayloadSize(width, height, this.options.bpp);
    this.onMetrics({ width, height, bpp: this.options.bpp, byteSize });
    return levels;
  }

  /**
   * Build an INK1 Uint8Array for the current cropped image (or another Image in batch mode).
   */
  encodeFrame(imageOverride = null) {
    const imgData = this.cropper.extractTargetImageData(imageOverride);
    if (!imgData) {
      throw new Error('No image loaded to encode');
    }
    const { width, height } = imgData;
    const levels = ditherRGBA(imgData.data, width, height, this.options);
    return encodeINK1(levels, width, height, this.options.bpp);
  }
}
