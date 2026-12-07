/**
 * E-paper dithering algorithms for 1-bit (B&W) and 2-bit (4-level grayscale).
 * Operates on luminance Float32Array (0..255) and returns quantized level indices (Uint8Array).
 */

import { adjustLuminance, clamp, quantizePixel, rgbaToLuminance } from './image-ops.js';

export const DITHER_ALGORITHMS = [
  { id: 'floyd-steinberg', name: 'Floyd-Steinberg（经典自然）' },
  { id: 'atkinson', name: 'Atkinson（高对比清晰）' },
  { id: 'bayer', name: 'Bayer 4×4（复古网点）' },
  { id: 'threshold', name: '无抖动（纯阈值）' }
];

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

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

/**
 * Atkinson error diffusion dithering (originally developed for classic Macintosh).
 * Diffuses 6/8 of the quantization error to 6 neighbors, preserving crisp highlights
 * and shadows that look great on monochrome e-paper displays.
 */
export function ditherAtkinson(lum, width, height, bpp = 1) {
  const buf = new Float32Array(lum);
  const levels = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const oldVal = clamp(buf[idx], 0, 255);
      const { levelIndex, value: newVal } = quantizePixel(oldVal, bpp);
      levels[idx] = levelIndex;
      const share = (oldVal - newVal) / 8;

      if (share === 0) continue;

      if (x + 1 < width) buf[idx + 1] += share;
      if (x + 2 < width) buf[idx + 2] += share;
      if (y + 1 < height) {
        const row1 = (y + 1) * width;
        if (x - 1 >= 0) buf[row1 + x - 1] += share;
        buf[row1 + x] += share;
        if (x + 1 < width) buf[row1 + x + 1] += share;
      }
      if (y + 2 < height) {
        buf[(y + 2) * width + x] += share;
      }
    }
  }

  return levels;
}

/**
 * 4x4 Bayer ordered dithering.
 * Produces clean, regular halftone patterns ideal for illustrations, comics, and text.
 */
export function ditherBayer(lum, width, height, bpp = 1) {
  const levels = new Uint8Array(width * height);
  const stepSize = bpp === 1 ? 255 : 85;

  for (let y = 0; y < height; y++) {
    const bayerRow = BAYER_4X4[y & 3];
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const threshold = (bayerRow[x & 3] + 0.5) / 16 - 0.5;
      const biased = clamp(lum[idx] + threshold * stepSize, 0, 255);
      levels[idx] = quantizePixel(biased, bpp).levelIndex;
    }
  }

  return levels;
}

/**
 * Direct nearest-level quantization without dithering.
 */
export function ditherThreshold(lum, width, height, bpp = 1) {
  const levels = new Uint8Array(width * height);
  for (let i = 0; i < lum.length; i++) {
    levels[i] = quantizePixel(lum[i], bpp).levelIndex;
  }
  return levels;
}

/**
 * High-level helper: RGBA -> luminance -> adjustments -> selected dithering algorithm.
 */
export function ditherRGBA(rgba, width, height, options = {}) {
  const {
    bpp = 2,
    algorithm = 'floyd-steinberg',
    brightness = 0,
    contrast = 0,
    gamma = 1.0,
    invert = false
  } = options;

  const rawLum = rgbaToLuminance(rgba, width, height);
  const adjusted = adjustLuminance(rawLum, { brightness, contrast, gamma, invert });

  switch (algorithm) {
    case 'atkinson':
      return ditherAtkinson(adjusted, width, height, bpp);
    case 'bayer':
      return ditherBayer(adjusted, width, height, bpp);
    case 'threshold':
      return ditherThreshold(adjusted, width, height, bpp);
    case 'floyd-steinberg':
    default:
      return ditherFloydSteinberg(adjusted, width, height, bpp);
  }
}
