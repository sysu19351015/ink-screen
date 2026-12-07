import test from 'node:test';
import assert from 'node:assert/strict';

import {
  decodeINK1,
  encodeINK1,
  levelsToRGBA,
  parseINK1Header
} from '../web/js/frame-codec.js';
import {
  DEFAULT_CONFIG,
  INK1_HEADER_SIZE,
  isInQuietHours,
  sanitizeConfig
} from '../web/js/protocol.js';

test('INK1 1-bit encode/decode round-trip with non-multiple-of-8 width', () => {
  const width = 13;
  const height = 7;
  const levels = new Uint8Array(width * height);
  for (let i = 0; i < levels.length; i++) {
    levels[i] = (i * 3 + 1) & 1;
  }

  const encoded = encodeINK1(levels, width, height, 1);
  assert.equal(encoded.byteLength, INK1_HEADER_SIZE + Math.ceil(width / 8) * height);

  const decoded = decodeINK1(encoded);
  assert.equal(decoded.width, width);
  assert.equal(decoded.height, height);
  assert.equal(decoded.bpp, 1);
  assert.deepEqual(decoded.levels, levels);
});

test('INK1 2-bit 4-grayscale encode/decode round-trip', () => {
  const width = 15;
  const height = 9;
  const levels = new Uint8Array(width * height);
  for (let i = 0; i < levels.length; i++) {
    levels[i] = i % 4;
  }

  const encoded = encodeINK1(levels, width, height, 2);
  assert.equal(encoded.byteLength, INK1_HEADER_SIZE + Math.ceil(width / 4) * height);

  const decoded = decodeINK1(encoded);
  assert.equal(decoded.bpp, 2);
  assert.deepEqual(decoded.levels, levels);

  const rgba = levelsToRGBA(decoded.levels, 2, { paperTint: false });
  assert.equal(rgba.length, width * height * 4);
  assert.equal(rgba[0], 0);
  assert.equal(rgba[4], 85);
  assert.equal(rgba[8], 170);
  assert.equal(rgba[12], 255);
});

test('parseINK1Header rejects corrupted magic and truncated payloads', () => {
  assert.throws(() => parseINK1Header(new Uint8Array([1, 2, 3])), /too short/);

  const valid = encodeINK1(new Uint8Array(16).fill(1), 4, 4, 1);
  const badMagic = new Uint8Array(valid);
  badMagic[0] = 0x00;
  assert.throws(() => parseINK1Header(badMagic), /Invalid INK1 magic/);

  const truncated = valid.slice(0, valid.byteLength - 1);
  assert.throws(() => parseINK1Header(truncated), /truncated/);
});

test('isInQuietHours handles overnight and daytime windows', () => {
  const overnight = { quietHoursEnabled: true, quietStart: '23:00', quietEnd: '07:00' };
  assert.equal(isInQuietHours(overnight, new Date('2026-01-01T23:30:00')), true);
  assert.equal(isInQuietHours(overnight, new Date('2026-01-01T06:15:00')), true);
  assert.equal(isInQuietHours(overnight, new Date('2026-01-01T14:00:00')), false);

  const disabled = { ...overnight, quietHoursEnabled: false };
  assert.equal(isInQuietHours(disabled, new Date('2026-01-01T02:00:00')), false);
});

test('sanitizeConfig clamps invalid values and resolves panel presets', () => {
  const cfg = sanitizeConfig(
    { panelPreset: '4.2-400x300', intervalMinutes: 99999, order: 'invalid', quietStart: '99:99' },
    DEFAULT_CONFIG
  );
  assert.equal(cfg.width, 400);
  assert.equal(cfg.height, 300);
  assert.equal(cfg.intervalMinutes, 1440);
  assert.equal(cfg.order, 'sequential');
  assert.equal(cfg.quietStart, DEFAULT_CONFIG.quietStart);
});
