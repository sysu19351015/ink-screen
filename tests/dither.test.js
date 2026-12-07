import test from 'node:test';
import assert from 'node:assert/strict';

import { adjustLuminance, quantizePixel, rgbaToLuminance } from '../web/js/image-ops.js';
import {
  ditherAtkinson,
  ditherBayer,
  ditherFloydSteinberg,
  ditherRGBA
} from '../web/js/dither.js';

test('rgbaToLuminance computes Rec.709 luminance and composites alpha over white', () => {
  // 3 pixels: pure black, pure white, transparent black (becomes white over paper)
  const rgba = new Uint8ClampedArray([
    0, 0, 0, 255,
    255, 255, 255, 255,
    0, 0, 0, 0
  ]);
  const lum = rgbaToLuminance(rgba, 3, 1);
  assert.equal(Math.round(lum[0]), 0);
  assert.equal(Math.round(lum[1]), 255);
  assert.equal(Math.round(lum[2]), 255);
});

test('adjustLuminance handles brightness, contrast, and invert', () => {
  const input = new Float32Array([0, 128, 255]);
  const inverted = adjustLuminance(input, { invert: true });
  assert.equal(Math.round(inverted[0]), 255);
  assert.equal(Math.round(inverted[2]), 0);

  const brighter = adjustLuminance(new Float32Array([100]), { brightness: 20 });
  assert.ok(brighter[0] > 100);
});

test('quantizePixel maps to 2 levels (1-bit) and 4 levels (2-bit)', () => {
  assert.deepEqual(quantizePixel(10, 1), { levelIndex: 0, value: 0 });
  assert.deepEqual(quantizePixel(200, 1), { levelIndex: 1, value: 255 });

  assert.deepEqual(quantizePixel(0, 2), { levelIndex: 0, value: 0 });
  assert.deepEqual(quantizePixel(85, 2), { levelIndex: 1, value: 85 });
  assert.deepEqual(quantizePixel(170, 2), { levelIndex: 2, value: 170 });
  assert.deepEqual(quantizePixel(255, 2), { levelIndex: 3, value: 255 });
});

test('Floyd-Steinberg preserves average tone on mid-gray gradient (1-bit & 2-bit)', () => {
  const w = 64;
  const h = 64;
  const midGray = new Float32Array(w * h).fill(127.5);

  const levels1 = ditherFloydSteinberg(midGray, w, h, 1);
  assert.equal(levels1.length, w * h);
  let sum1 = 0;
  for (const v of levels1) {
    assert.ok(v === 0 || v === 1);
    sum1 += v;
  }
  const avg1 = sum1 / levels1.length;
  assert.ok(avg1 > 0.42 && avg1 < 0.58, `Expected ~0.5 white ratio, got ${avg1}`);

  const levels2 = ditherFloydSteinberg(midGray, w, h, 2);
  let sum2 = 0;
  for (const v of levels2) {
    assert.ok(v >= 0 && v <= 3);
    sum2 += v / 3;
  }
  const avg2 = sum2 / levels2.length;
  assert.ok(avg2 > 0.45 && avg2 < 0.55, `Expected ~0.5 average gray, got ${avg2}`);
});

test('Atkinson and Bayer 4x4 produce valid level ranges for both 1-bit and 2-bit', () => {
  const w = 32;
  const h = 32;
  const grad = new Float32Array(w * h);
  for (let i = 0; i < grad.length; i++) grad[i] = (i % w) * (255 / (w - 1));

  for (const fn of [ditherAtkinson, ditherBayer]) {
    const l1 = fn(grad, w, h, 1);
    assert.equal(l1.length, w * h);
    assert.ok(l1.every((v) => v === 0 || v === 1));

    const l2 = fn(grad, w, h, 2);
    assert.equal(l2.length, w * h);
    assert.ok(l2.every((v) => v >= 0 && v <= 3));
  }
});

test('ditherRGBA dispatches all algorithms end-to-end', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = (i * 7) % 256;
    rgba[i * 4 + 1] = (i * 11) % 256;
    rgba[i * 4 + 2] = (i * 13) % 256;
    rgba[i * 4 + 3] = 255;
  }
  for (const algorithm of ['floyd-steinberg', 'atkinson', 'bayer', 'threshold']) {
    const out = ditherRGBA(rgba, w, h, { bpp: 2, algorithm });
    assert.equal(out.length, w * h);
  }
});
