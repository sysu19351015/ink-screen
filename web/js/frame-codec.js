/**
 * INK1 binary frame encoder, decoder, and RGBA rasterizer.
 * Used both in the browser PWA (encoding uploads & rendering simulator)
 * and in Node.js server/tests.
 */

import {
  INK1_HEADER_SIZE,
  INK1_MAGIC,
  INK1_VERSION,
  getPayloadSize,
  getRowStride
} from './protocol.js';

/**
 * Realistic e-ink reflectance palette (slightly warm off-white paper + charcoal black).
 */
export const EPAPER_PALETTE_1BIT = [
  [24, 26, 25],    // black ink
  [236, 234, 224]  // e-paper white
];

export const EPAPER_PALETTE_2BIT = [
  [24, 26, 25],    // 00: black ink
  [98, 100, 96],   // 01: dark gray
  [172, 172, 164], // 10: light gray
  [236, 234, 224]  // 11: e-paper white
];

/**
 * Encode quantized level indices (0..1 for 1-bit, 0..3 for 2-bit) into an INK1 binary frame.
 */
export function encodeINK1(levels, width, height, bpp = 2, flags = 0) {
  if (bpp !== 1 && bpp !== 2) {
    throw new Error(`Unsupported bpp: ${bpp}`);
  }
  if (levels.length !== width * height) {
    throw new Error(`Expected ${width * height} pixels, got ${levels.length}`);
  }

  const stride = getRowStride(width, bpp);
  const payloadLen = stride * height;
  const out = new Uint8Array(INK1_HEADER_SIZE + payloadLen);
  const view = new DataView(out.buffer);

  // Header
  out[0] = INK1_MAGIC[0];
  out[1] = INK1_MAGIC[1];
  out[2] = INK1_MAGIC[2];
  out[3] = INK1_MAGIC[3];
  out[4] = INK1_VERSION;
  out[5] = bpp;
  view.setUint16(6, width, true);
  view.setUint16(8, height, true);
  out[10] = flags & 0xff;
  out[11] = 0;
  view.setUint32(12, payloadLen, true);

  // Payload
  const base = INK1_HEADER_SIZE;
  if (bpp === 1) {
    for (let y = 0; y < height; y++) {
      const rowIn = y * width;
      const rowOut = base + y * stride;
      for (let x = 0; x < width; x++) {
        if (levels[rowIn + x] & 1) {
          out[rowOut + (x >> 3)] |= 0x80 >> (x & 7);
        }
      }
    }
  } else {
    for (let y = 0; y < height; y++) {
      const rowIn = y * width;
      const rowOut = base + y * stride;
      for (let x = 0; x < width; x++) {
        const val = levels[rowIn + x] & 0x03;
        const shift = 6 - ((x & 3) * 2);
        out[rowOut + (x >> 2)] |= val << shift;
      }
    }
  }

  return out;
}

/**
 * Parse and validate an INK1 header without unpacking pixels.
 */
export function parseINK1Header(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (buf.byteLength < INK1_HEADER_SIZE) {
    throw new Error('INK1 buffer too short for header');
  }
  for (let i = 0; i < 4; i++) {
    if (buf[i] !== INK1_MAGIC[i]) {
      throw new Error('Invalid INK1 magic header');
    }
  }
  const version = buf[4];
  if (version !== INK1_VERSION) {
    throw new Error(`Unsupported INK1 version: ${version}`);
  }
  const bpp = buf[5];
  if (bpp !== 1 && bpp !== 2) {
    throw new Error(`Unsupported INK1 bpp: ${bpp}`);
  }
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const width = view.getUint16(6, true);
  const height = view.getUint16(8, true);
  const flags = buf[10];
  const payloadLen = view.getUint32(12, true);
  const expectedPayload = getPayloadSize(width, height, bpp);

  if (payloadLen !== expectedPayload) {
    throw new Error(`INK1 payload length mismatch: header=${payloadLen}, expected=${expectedPayload}`);
  }
  if (buf.byteLength < INK1_HEADER_SIZE + payloadLen) {
    throw new Error('INK1 buffer truncated');
  }

  return { version, bpp, width, height, flags, payloadLen };
}

/**
 * Decode an INK1 binary frame back into header metadata + unpacked level indices.
 */
export function decodeINK1(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const header = parseINK1Header(buf);
  const { width, height, bpp } = header;
  const stride = getRowStride(width, bpp);
  const levels = new Uint8Array(width * height);
  const base = INK1_HEADER_SIZE;

  if (bpp === 1) {
    for (let y = 0; y < height; y++) {
      const rowIn = base + y * stride;
      const rowOut = y * width;
      for (let x = 0; x < width; x++) {
        levels[rowOut + x] = (buf[rowIn + (x >> 3)] >> (7 - (x & 7))) & 1;
      }
    }
  } else {
    for (let y = 0; y < height; y++) {
      const rowIn = base + y * stride;
      const rowOut = y * width;
      for (let x = 0; x < width; x++) {
        const shift = 6 - ((x & 3) * 2);
        levels[rowOut + x] = (buf[rowIn + (x >> 2)] >> shift) & 0x03;
      }
    }
  }

  return { ...header, levels };
}

/**
 * Convert quantized levels (0..1 or 0..3) into an RGBA Uint8ClampedArray for Canvas rendering.
 * @param {Uint8Array} levels
 * @param {number} bpp
 * @param {object} [options]
 * @param {boolean} [options.paperTint=true] Use realistic e-ink paper tint instead of pure #000/#fff
 */
export function levelsToRGBA(levels, bpp = 2, { paperTint = true } = {}) {
  const rgba = new Uint8ClampedArray(levels.length * 4);
  const palette = paperTint
    ? bpp === 1
      ? EPAPER_PALETTE_1BIT
      : EPAPER_PALETTE_2BIT
    : bpp === 1
      ? [
          [0, 0, 0],
          [255, 255, 255]
        ]
      : [
          [0, 0, 0],
          [85, 85, 85],
          [170, 170, 170],
          [255, 255, 255]
        ];

  for (let i = 0, p = 0; i < levels.length; i++, p += 4) {
    const rgb = palette[levels[i]] || palette[0];
    rgba[p] = rgb[0];
    rgba[p + 1] = rgb[1];
    rgba[p + 2] = rgb[2];
    rgba[p + 3] = 255;
  }
  return rgba;
}
