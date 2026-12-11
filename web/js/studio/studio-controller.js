/**
 * Creative Studio controller: coordinates all 5 community-inspired e-paper modes
 * (Doodle Board, Calendar/Countdown, Literary Quotes, TRMNL Desk Dashboard, Wi-Fi QR Card)
 * and pushes rendered canvases directly as INK1 frames.
 */

import { ditherRGBA } from '../dither.js';
import { encodeINK1 } from '../frame-codec.js';
import { DoodleBoard } from './doodle-board.js';
import {
  renderCalendarCard,
  renderDashboardCard,
  renderQuoteCard,
  renderWifiQrCard
} from './card-renderers.js';
import { getDailyQuote, getRandomQuote } from './quotes-data.js';

function parseTodosText(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const done = /^\[(x|X|✓|✔)\]/.test(line);
      const clean = line.replace(/^\[[ xX✓✔]?\]\s*/, '');
      return { text: clean, done };
    });
}

export class StudioController {
  constructor({ apiClient, onPushed, onToast }) {
    this.apiClient = apiClient;
    this.onPushed = onPushed || (() => {});
    this.onToast = onToast || (() => {});

    this.canvas = document.getElementById('studioCanvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.mode = 'doodle';
    this.width = 800;
    this.height = 480;
    this.currentQuoteId = null;

    this.weatherState = {
      city: '广州',
      temperature: 22,
      humidity: 58,
      windSpeed: 11,
      condition: '晴转多云',
      weatherIcon: 'partly-cloudy'
    };

    // Dedicated offscreen canvas so switching modes never loses doodle artwork
    this.doodleBackup = document.createElement('canvas');
    this.doodleBackup.width = this.width;
    this.doodleBackup.height = this.height;
    this.doodleBoard = new DoodleBoard(this.canvas, {
      onChange: () => {
        if (this.mode === 'doodle') {
          this._snapshotDoodle();
        }
      }
    });
    this.doodleBoard.clear('memo');
    this._snapshotDoodle();

    this._initDefaults();
    this._bindEvents();
    this.setMode('doodle');
  }

  _initDefaults() {
    const nextYear = new Date().getFullYear() + 1;
    const calDate = document.getElementById('calDateInput');
    if (calDate && !calDate.value) {
      calDate.value = `${nextYear}-01-01`;
    }
    this._applyQuote(getDailyQuote());
  }

  setTargetSize(width, height) {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;

    const prevDoodle = document.createElement('canvas');
    prevDoodle.width = this.doodleBackup.width;
    prevDoodle.height = this.doodleBackup.height;
    prevDoodle.getContext('2d').drawImage(this.doodleBackup, 0, 0);

    this.doodleBackup.width = width;
    this.doodleBackup.height = height;
    const bctx = this.doodleBackup.getContext('2d');
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(0, 0, width, height);
    bctx.drawImage(prevDoodle, 0, 0, width, height);

    this.canvas.width = width;
    this.canvas.height = height;
    this.renderCurrentMode();
  }

  setMode(nextMode) {
    if (this.mode === 'doodle') {
      this._snapshotDoodle();
    }
    this.mode = nextMode;

    document.querySelectorAll('#studioModeBar .mode-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === nextMode);
    });
    document.querySelectorAll('[data-studio-panel]').forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.studioPanel !== nextMode);
    });

    this.canvas.style.cursor = nextMode === 'doodle' ? 'crosshair' : 'default';
    this.canvas.style.pointerEvents = nextMode === 'doodle' ? 'auto' : 'none';

    // Default Wi-Fi QR card to razor-sharp 1-bit; others to 2-bit 4-grayscale
    const bppSelect = document.getElementById('studioBppSelect');
    if (nextMode === 'wifi') {
      bppSelect.value = '1';
    }

    this.renderCurrentMode();
  }

  _snapshotDoodle() {
    this.doodleBackup.width = this.canvas.width;
    this.doodleBackup.height = this.canvas.height;
    this.doodleBackup.getContext('2d').drawImage(this.canvas, 0, 0);
  }

  _restoreDoodle() {
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx.drawImage(this.doodleBackup, 0, 0, this.width, this.height);
  }

  _applyQuote(quote) {
    if (!quote) return;
    this.currentQuoteId = quote.id;
    document.getElementById('quoteTextInput').value = quote.lines.join('\n');
    document.getElementById('quoteAuthorInput').value = quote.author || '';
    document.getElementById('quoteSourceInput').value = quote.source || '';
    document.getElementById('quoteSealInput').value = quote.seal || '墨韵';
  }

  renderCurrentMode() {
    if (this.mode === 'doodle') {
      this._restoreDoodle();
      return;
    }

    this.canvas.width = this.width;
    this.canvas.height = this.height;

    if (this.mode === 'calendar') {
      renderCalendarCard(this.canvas, {
        countdownTitle: document.getElementById('calTitleInput').value,
        countdownDate: document.getElementById('calDateInput').value,
        motto: document.getElementById('calMottoInput').value
      });
    } else if (this.mode === 'quote') {
      renderQuoteCard(this.canvas, {
        text: document.getElementById('quoteTextInput').value,
        author: document.getElementById('quoteAuthorInput').value,
        source: document.getElementById('quoteSourceInput').value,
        seal: document.getElementById('quoteSealInput').value,
        vertical: document.getElementById('quoteVerticalCheck').checked
      });
    } else if (this.mode === 'dashboard') {
      renderDashboardCard(this.canvas, {
        ...this.weatherState,
        city: document.getElementById('dashCityInput').value.trim() || this.weatherState.city,
        deskStatus: document.getElementById('dashStatusInput').value,
        todos: parseTodosText(document.getElementById('dashTodosInput').value)
      });
    } else if (this.mode === 'wifi') {
      try {
        renderWifiQrCard(this.canvas, {
          title: document.getElementById('wifiTitleInput').value,
          ssid: document.getElementById('wifiSsidInput').value,
          password: document.getElementById('wifiPassInput').value,
          showPassword: document.getElementById('wifiShowPassCheck').checked
        });
      } catch (err) {
        this.onToast(err.message);
      }
    }
  }

  async _fetchWeather() {
    const city = document.getElementById('dashCityInput').value.trim() || '广州';
    const metaEl = document.getElementById('dashWeatherMeta');
    metaEl.textContent = `正在获取「${city}」实时天气...`;
    try {
      const data = await this.apiClient.getWeather(city);
      this.weatherState = data;
      metaEl.textContent =
        data.source === 'open-meteo'
          ? `已同步实时天气：${data.city} ${data.temperature}°C · ${data.condition}`
          : `离线模式演示数据：${data.city} ${data.temperature}°C`;
      this.renderCurrentMode();
    } catch (err) {
      metaEl.textContent = `获取失败（已保留当前数据）: ${err.message}`;
    }
  }

  async _pushToScreen() {
    const btn = document.getElementById('studioPushBtn');
    btn.disabled = true;
    try {
      const bpp = Number(document.getElementById('studioBppSelect').value) || 2;
      const imgData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
      const algorithm = this.mode === 'wifi' ? 'threshold' : 'floyd-steinberg';
      const levels = ditherRGBA(imgData.data, imgData.width, imgData.height, {
        bpp,
        algorithm
      });
      const frame = encodeINK1(levels, imgData.width, imgData.height, bpp);

      const modeLabels = {
        doodle: '手绘留言板',
        calendar: '日历倒计时',
        quote: '每日诗词',
        dashboard: '桌面仪表盘',
        wifi: '访客Wi-Fi码'
      };
      const stamp = new Date().toTimeString().slice(0, 5);
      await this.apiClient.uploadPhoto(frame, {
        name: `${modeLabels[this.mode] || '创意卡片'} ${stamp}`,
        displayNow: true
      });
      this.onToast(`「${modeLabels[this.mode]}」已推送到墨水屏！`);
      await this.onPushed();
    } catch (err) {
      this.onToast(`推送失败: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  }

  _bindEvents() {
    // Mode switcher
    document.querySelectorAll('#studioModeBar .mode-chip').forEach((btn) => {
      btn.addEventListener('click', () => this.setMode(btn.dataset.mode));
    });

    // Doodle controls
    document.querySelectorAll('#inkPalette .ink-swatch').forEach((swatch) => {
      swatch.addEventListener('click', () => {
        document.querySelectorAll('#inkPalette .ink-swatch').forEach((s) => s.classList.remove('active'));
        swatch.classList.add('active');
        this.doodleBoard.setColor(swatch.dataset.color);
      });
    });

    const brushRange = document.getElementById('brushSizeRange');
    brushRange.addEventListener('input', () => {
      document.getElementById('brushSizeVal').textContent = `${brushRange.value}px`;
      this.doodleBoard.setBrushSize(brushRange.value);
    });

    document.getElementById('doodleUndoBtn').addEventListener('click', () => this.doodleBoard.undo());
    document.querySelectorAll('[data-template]').forEach((btn) => {
      btn.addEventListener('click', () => this.doodleBoard.clear(btn.dataset.template));
    });
    document.getElementById('doodleStampBtn').addEventListener('click', () => {
      const input = document.getElementById('doodleStampInput');
      this.doodleBoard.stampText(input.value);
      input.value = '';
    });

    // Quote buttons
    document.getElementById('quoteDailyBtn').addEventListener('click', () => {
      this._applyQuote(getDailyQuote());
      this.renderCurrentMode();
    });
    document.getElementById('quoteRandomBtn').addEventListener('click', () => {
      this._applyQuote(getRandomQuote(this.currentQuoteId));
      this.renderCurrentMode();
    });

    // Weather fetch button
    document.getElementById('dashFetchWeatherBtn').addEventListener('click', () => this._fetchWeather());

    // Live re-render on any non-doodle input change
    const liveInputs = [
      'calTitleInput', 'calDateInput', 'calMottoInput',
      'quoteTextInput', 'quoteAuthorInput', 'quoteSourceInput', 'quoteSealInput', 'quoteVerticalCheck',
      'dashCityInput', 'dashStatusInput', 'dashTodosInput',
      'wifiTitleInput', 'wifiSsidInput', 'wifiPassInput', 'wifiShowPassCheck'
    ];
    for (const id of liveInputs) {
      const el = document.getElementById(id);
      if (!el) continue;
      const evt = el.type === 'checkbox' || el.type === 'date' ? 'change' : 'input';
      el.addEventListener(evt, () => this.renderCurrentMode());
    }

    // Push button
    document.getElementById('studioPushBtn').addEventListener('click', () => this._pushToScreen());
  }
}
