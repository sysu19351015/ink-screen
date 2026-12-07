/**
 * E-paper dithering algorithms for 1-bit (B&W) and 2-bit (4-level grayscale).
 * Operates on luminance Float32Array (0..255) and returns quantized level indices (Uint8Array).
 */

import { clamp, quantizePixel } from './image-ops.js';

/**
 * Floyd-Steinberg error diffusion dithering.
 * Supports both 1-bit (levels 0..1) and 2-bit (levels 0..3) with serpentine scan
 * option to reduce directional artifacts on e-paper panels.
 */
export function ditherFloydSteinberg(lum, width, height, bpp = 1, { serpentine = true } = {}) {
  const buf = new Float32Array(lum);
  const levels = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const leftToRight = !serpentine || y % 2 === 0;
    const xStart = leftToRight ? 0 : width - 1;
    const xEnd = leftToRight ? width : -1;
    const xStep = leftToRight ? 1 : -1;

    for (let x = xStart; x !== xEnd; x += xStep) {
      const idx = y * width + x;
      const oldVal = clamp(buf[idx], 0, 255);
      const { levelIndex, value: newVal } = quantizePixel(oldVal, bpp);
      levels[idx] = levelIndex;
      const err = oldVal - newVal;

      if (err === 0) continue;

      const nx = x + xStep;
      const px = x - xStep;

      if (nx >= 0 && nx < width) {
        buf[idx + xStep] += (err * 7) / 16;
      }
      if (y + 1 < height) {
        const nextRow = (y + 1) * width;
        if (px >= 0 && px < width) {
          buf[nextRow + px] += (err * 3) / 16;
        }
        buf[nextRow + x] += (err * 5) / 16;
        if (nx >= 0 && nx < width) {
          buf[nextRow + nx] += (err * 1) / 16;
        }
      }
    }
  }

  return levels;
}
