import test from 'node:test';
import assert from 'node:assert/strict';

import { formatWifiQrPayload, generateQrMatrix } from '../web/js/studio/qr-encoder.js';
import {
  buildMonthGrid,
  computeCountdownDays,
  getYearProgress
} from '../web/js/studio/calendar-utils.js';
import { QUOTES, getDailyQuote, getRandomQuote } from '../web/js/studio/quotes-data.js';

test('generateQrMatrix produces valid finder patterns, timing strips, and dark module', () => {
  const qr = generateQrMatrix('WIFI:T:WPA;S:InkFrame;P:12345678;;');
  assert.ok(qr.version >= 1 && qr.version <= 6);
  assert.equal(qr.size, 17 + qr.version * 4);
  assert.equal(qr.modules.length, qr.size);

  // Verify top-left 7x7 finder outer ring and 3x3 center
  for (let i = 0; i < 7; i++) {
    assert.equal(qr.modules[0][i], 1);
    assert.equal(qr.modules[6][i], 1);
    assert.equal(qr.modules[i][0], 1);
    assert.equal(qr.modules[i][6], 1);
  }
  assert.equal(qr.modules[3][3], 1);
  assert.equal(qr.modules[1][1], 0);

  // Verify dark module at (size - 8, 8)
  assert.equal(qr.modules[qr.size - 8][8], 1);

  // Verify timing pattern alternation
  assert.equal(qr.modules[6][8], 1);
  assert.equal(qr.modules[6][9], 0);
  assert.equal(qr.modules[8][6], 1);
  assert.equal(qr.modules[9][6], 0);
});

test('generateQrMatrix auto-scales versions up to Version 6 and rejects oversized payloads', () => {
  const v1 = generateQrMatrix('HELLO');
  assert.equal(v1.version, 1);
  assert.equal(v1.size, 21);

  const longer = generateQrMatrix('A'.repeat(75));
  assert.equal(longer.version, 5);
  assert.equal(longer.size, 37);

  assert.throws(() => generateQrMatrix('X'.repeat(120)), /too long/);
});

test('formatWifiQrPayload escapes special characters and handles open networks', () => {
  const wpa = formatWifiQrPayload({ ssid: 'Home;WiFi', password: 'a:b\\c', auth: 'WPA' });
  assert.equal(wpa, 'WIFI:T:WPA;S:Home\\;WiFi;P:a\\:b\\\\c;;');

  const open = formatWifiQrPayload({ ssid: 'CafeFree', password: '' });
  assert.equal(open, 'WIFI:T:nopass;S:CafeFree;P:;;');
});

test('buildMonthGrid, getYearProgress, and computeCountdownDays compute accurate calendar metrics', () => {
  // 2026-12-11 is a Friday
  const ref = new Date(2026, 11, 11);
  const grid = buildMonthGrid(ref);
  assert.equal(grid.year, 2026);
  assert.equal(grid.month, 12);
  assert.equal(grid.day, 11);
  assert.equal(grid.weekdayCn, '星期五');
  assert.equal(grid.cells.length % 7, 0);
  assert.equal(grid.cells.filter((c) => c !== null).length, 31);

  const progress = getYearProgress(ref);
  assert.equal(progress.totalDays, 365);
  assert.equal(progress.dayOfYear, 345);
  assert.ok(progress.percent > 94 && progress.percent < 95);

  assert.equal(computeCountdownDays('2026-12-25', ref), 14);
  assert.equal(computeCountdownDays('2026-12-11', ref), 0);
  assert.equal(computeCountdownDays('2026-12-01', ref), -10);
  assert.equal(computeCountdownDays('invalid', ref), null);
});

test('quotes dataset returns deterministic daily quote and distinct random quotes', () => {
  assert.ok(QUOTES.length >= 10);
  const d = new Date(2026, 11, 11);
  const q1 = getDailyQuote(d);
  const q2 = getDailyQuote(d);
  assert.equal(q1.id, q2.id);

  const other = getRandomQuote(q1.id);
  assert.notEqual(other.id, q1.id);
});
