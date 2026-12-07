/**
 * Procedural sample INK1 frame generator for first-boot demo experience.
 * Creates crisp 4-grayscale landscape & geometric test patterns with zero external assets.
 */

import { ditherFloydSteinberg, ditherBayer } from '../web/js/dither.js';
import { encodeINK1 } from '../web/js/frame-codec.js';

/**
 * Generate a minimalist mountain & sun landscape (2-bit 4-grayscale).
 */
export function generateMountainSample(width = 800, height = 480) {
  const lum = new Float32Array(width * height);
  const sunX = width * 0.72;
  const sunY = height * 0.28;
  const sunR = Math.min(width, height) * 0.13;

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      // Soft sky gradient
      let val = 245 - ny * 75;

      // Sun disc
      const dist = Math.hypot(x - sunX, y - sunY);
      if (dist < sunR) {
        val = 252;
      } else if (dist < sunR * 1.35) {
        val = Math.min(255, val + 20);
      }

      // Far mountain ridge
      const farRidge = 0.56 + 0.08 * Math.sin(nx * 6.5 + 0.6) + 0.04 * Math.cos(nx * 14);
      if (ny > farRidge) {
        val = 155 - (ny - farRidge) * 90;
      }

      // Mid mountain ridge
      const midRidge = 0.68 + 0.09 * Math.sin(nx * 5.2 + 2.4) + 0.03 * Math.sin(nx * 17);
      if (ny > midRidge) {
        val = 95 - (ny - midRidge) * 80;
      }

      // Foreground silhouette
      const nearRidge = 0.82 + 0.05 * Math.cos(nx * 8.0 + 1.1);
      if (ny > nearRidge) {
        val = 28;
      }

      // Decorative matte border
      if (x < 16 || x >= width - 16 || y < 16 || y >= height - 16) {
        val = 250;
      } else if (x < 20 || x >= width - 20 || y < 20 || y >= height - 20) {
        val = 30;
      }

      lum[y * width + x] = Math.max(0, Math.min(255, val));
    }
  }

  const levels = ditherFloydSteinberg(lum, width, height, 2);
  return encodeINK1(levels, width, height, 2);
}

/**
 * Generate a 1-bit Bayer halftone geometric calibration card.
 */
export function generateHalftoneSample(width = 800, height = 480) {
  const lum = new Float32Array(width * height);
  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.hypot(cx, cy);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r = Math.hypot(x - cx, y - cy) / maxR;
      const wave = 0.5 + 0.5 * Math.sin(r * Math.PI * 10);
      const grad = (x / width) * 0.5 + wave * 0.5;
      lum[y * width + x] = grad * 255;
    }
  }

  const levels = ditherBayer(lum, width, height, 1);
  return encodeINK1(levels, width, height, 1);
}
