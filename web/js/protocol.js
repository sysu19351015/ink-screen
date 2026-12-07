/**
 * InkFrame INK1 binary protocol constants, panel presets, and default device config.
 * Shared across browser PWA and Node.js server/tests (pure ES module).
 */

export const INK1_MAGIC = [0x49, 0x4e, 0x4b, 0x31]; // "INK1"
export const INK1_VERSION = 1;
export const INK1_HEADER_SIZE = 16;

export const GRAYSCALE_LEVELS_1BIT = [0, 255];
export const GRAYSCALE_LEVELS_2BIT = [0, 85, 170, 255];

/**
 * Supported e-paper panel presets for beginner-friendly selection.
 */
export const PANEL_PRESETS = [
  { id: '7.5-800x480', name: '7.5" 横屏 (800×480)', width: 800, height: 480 },
  { id: '5.83-648x480', name: '5.83" 横屏 (648×480)', width: 648, height: 480 },
  { id: '4.2-400x300', name: '4.2" 横屏 (400×300)', width: 400, height: 300 },
  { id: '7.5-480x800', name: '7.5" 竖屏 (480×800)', width: 480, height: 800 }
];

export const DEFAULT_CONFIG = Object.freeze({
  deviceName: 'InkFrame',
  panelPreset: '7.5-800x480',
  width: 800,
  height: 480,
  defaultBpp: 2,
  slideshowEnabled: true,
  intervalMinutes: 30,
  order: 'sequential', // 'sequential' | 'random'
  quietHoursEnabled: true,
  quietStart: '23:00',
  quietEnd: '07:00',
  deepSleepEnabled: true,
  currentPhotoId: null
});

/**
 * Compute row stride in bytes for given width and bpp (1 or 2).
 */
export function getRowStride(width, bpp) {
  if (bpp === 1) return Math.ceil(width / 8);
  if (bpp === 2) return Math.ceil(width / 4);
  throw new Error(`Unsupported bpp: ${bpp}. Expected 1 or 2.`);
}

/**
 * Compute expected payload size in bytes.
 */
export function getPayloadSize(width, height, bpp) {
  return getRowStride(width, bpp) * height;
}

/**
 * Validate and sanitize a partial device configuration object.
 */
export function sanitizeConfig(input, base = DEFAULT_CONFIG) {
  const next = { ...base };
  if (!input || typeof input !== 'object') return next;

  if (typeof input.deviceName === 'string' && input.deviceName.trim()) {
    next.deviceName = input.deviceName.trim().slice(0, 32);
  }
  if (typeof input.panelPreset === 'string') {
    const preset = PANEL_PRESETS.find((p) => p.id === input.panelPreset);
    if (preset) {
      next.panelPreset = preset.id;
      next.width = preset.width;
      next.height = preset.height;
    }
  }
  if (Number.isInteger(input.width) && input.width >= 64 && input.width <= 1600) {
    next.width = input.width;
  }
  if (Number.isInteger(input.height) && input.height >= 64 && input.height <= 1600) {
    next.height = input.height;
  }
  if (input.defaultBpp === 1 || input.defaultBpp === 2) {
    next.defaultBpp = input.defaultBpp;
  }
  if (typeof input.slideshowEnabled === 'boolean') {
    next.slideshowEnabled = input.slideshowEnabled;
  }
  if (Number.isFinite(Number(input.intervalMinutes))) {
    const mins = Math.round(Number(input.intervalMinutes));
    next.intervalMinutes = Math.max(1, Math.min(1440, mins));
  }
  if (input.order === 'sequential' || input.order === 'random') {
    next.order = input.order;
  }
  if (typeof input.quietHoursEnabled === 'boolean') {
    next.quietHoursEnabled = input.quietHoursEnabled;
  }
  const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (typeof input.quietStart === 'string' && timeRe.test(input.quietStart)) {
    next.quietStart = input.quietStart;
  }
  if (typeof input.quietEnd === 'string' && timeRe.test(input.quietEnd)) {
    next.quietEnd = input.quietEnd;
  }
  if (typeof input.deepSleepEnabled === 'boolean') {
    next.deepSleepEnabled = input.deepSleepEnabled;
  }
  if (input.currentPhotoId === null || typeof input.currentPhotoId === 'string') {
    next.currentPhotoId = input.currentPhotoId;
  }
  return next;
}

/**
 * Check whether a given HH:MM time (or Date) falls inside quiet hours.
 * Supports overnight ranges such as 23:00 -> 07:00.
 */
export function isInQuietHours(config, date = new Date()) {
  if (!config || !config.quietHoursEnabled) return false;
  const parseMinutes = (hhmm) => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return h * 60 + m;
  };
  const start = parseMinutes(config.quietStart || '23:00');
  const end = parseMinutes(config.quietEnd || '07:00');
  const now = date.getHours() * 60 + date.getMinutes();

  if (start === end) return false;
  if (start < end) {
    return now >= start && now < end;
  }
  // Overnight wrap (e.g. 23:00 -> 07:00)
  return now >= start || now < end;
}
