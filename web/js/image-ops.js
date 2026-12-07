/**
 * Pure image preprocessing operations for e-paper rendering.
 * Converts RGBA pixel data into adjusted perceptual luminance (0..255).
 */

/**
 * Clamp a number to [min, max].
 */
export function clamp(value, min = 0, max = 255) {
  return value < min ? min : value > max ? max : value;
}

/**
 * Convert an RGBA Uint8ClampedArray (length = width * height * 4)
 * into a Float32Array of perceptual luminance values (0..255) using Rec. 709 weights.
 * Transparent pixels are composited over white (e-paper paper background).
 */
export function rgbaToLuminance(rgba, width, height) {
  const pixelCount = width * height;
  const lum = new Float32Array(pixelCount);

  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    const r = rgba[p] * a + 255 * (1 - a);
    const g = rgba[p + 1] * a + 255 * (1 - a);
    const b = rgba[p + 2] * a + 255 * (1 - a);
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return lum;
}

/**
 * Apply brightness (-100..100), contrast (-100..100), gamma (0.3..3.0), and optional invert
 * to a luminance Float32Array, returning a new Float32Array.
 */
export function adjustLuminance(
  lum,
  { brightness = 0, contrast = 0, gamma = 1.0, invert = false } = {}
) {
  const out = new Float32Array(lum.length);
  // Standard contrast factor mapped from [-100, 100]
  const c = clamp(contrast, -100, 100);
  const contrastFactor = (259 * (c * 2.55 + 255)) / (255 * (259 - c * 2.55));
  const brightOffset = clamp(brightness, -100, 100) * 1.6;
  const invGamma = 1 / Math.max(0.2, Math.min(4.0, gamma || 1.0));

  for (let i = 0; i < lum.length; i++) {
    let v = lum[i] + brightOffset;
    v = contrastFactor * (v - 128) + 128;
    v = clamp(v, 0, 255);
    if (gamma !== 1.0) {
      v = Math.pow(v / 255, invGamma) * 255;
    }
    if (invert) {
      v = 255 - v;
    }
    out[i] = clamp(v, 0, 255);
  }
  return out;
}

/**
 * Quantize a continuous luminance value [0..255] to the nearest discrete level.
 * Returns { levelIndex, value } where levelIndex is 0..1 (1-bit) or 0..3 (2-bit).
 */
export function quantizePixel(value, bpp = 1) {
  const clamped = clamp(value, 0, 255);
  if (bpp === 1) {
    const levelIndex = clamped >= 128 ? 1 : 0;
    return { levelIndex, value: levelIndex === 1 ? 255 : 0 };
  }
  if (bpp === 2) {
    // 4 evenly spaced levels: 0, 85, 170, 255
    const levelIndex = Math.min(3, Math.max(0, Math.round((clamped / 255) * 3)));
    return { levelIndex, value: levelIndex * 85 };
  }
  throw new Error(`Unsupported bpp: ${bpp}`);
}
