/**
 * Slideshow, quiet-hours, and device settings form controller.
 */

import { PANEL_PRESETS } from './protocol.js';

export class SettingsForm {
  constructor({ formEl, apiClient, onSaved, onError }) {
    this.formEl = formEl;
    this.apiClient = apiClient;
    this.onSaved = onSaved || (() => {});
    this.onError = onError || (() => {});

    this.els = {
      deviceName: formEl.querySelector('#deviceNameInput'),
      panelPreset: formEl.querySelector('#panelPresetSelect'),
      slideshowEnabled: formEl.querySelector('#slideshowEnabledCheck'),
      intervalMinutes: formEl.querySelector('#intervalInput'),
      order: formEl.querySelector('#orderSelect'),
      quietHoursEnabled: formEl.querySelector('#quietHoursCheck'),
      quietStart: formEl.querySelector('#quietStartInput'),
      quietEnd: formEl.querySelector('#quietEndInput'),
      deepSleepEnabled: formEl.querySelector('#deepSleepCheck')
    };

    this._populatePresets();
    this.formEl.addEventListener('submit', (e) => this._handleSubmit(e));
  }

  _populatePresets() {
    this.els.panelPreset.innerHTML = '';
    for (const preset of PANEL_PRESETS) {
      const opt = document.createElement('option');
      opt.value = preset.id;
      opt.textContent = preset.name;
      this.els.panelPreset.append(opt);
    }
  }

  populate(config) {
    if (!config) return;
    this.els.deviceName.value = config.deviceName || 'InkFrame';
    this.els.panelPreset.value = config.panelPreset || PANEL_PRESETS[0].id;
    this.els.slideshowEnabled.checked = Boolean(config.slideshowEnabled);
    this.els.intervalMinutes.value = config.intervalMinutes || 30;
    this.els.order.value = config.order || 'sequential';
    this.els.quietHoursEnabled.checked = Boolean(config.quietHoursEnabled);
    this.els.quietStart.value = config.quietStart || '23:00';
    this.els.quietEnd.value = config.quietEnd || '07:00';
    this.els.deepSleepEnabled.checked = Boolean(config.deepSleepEnabled);
  }

  readValues() {
    return {
      deviceName: this.els.deviceName.value.trim() || 'InkFrame',
      panelPreset: this.els.panelPreset.value,
      slideshowEnabled: this.els.slideshowEnabled.checked,
      intervalMinutes: Math.max(1, Math.min(1440, Number(this.els.intervalMinutes.value) || 30)),
      order: this.els.order.value,
      quietHoursEnabled: this.els.quietHoursEnabled.checked,
      quietStart: this.els.quietStart.value || '23:00',
      quietEnd: this.els.quietEnd.value || '07:00',
      deepSleepEnabled: this.els.deepSleepEnabled.checked
    };
  }

  async _handleSubmit(e) {
    e.preventDefault();
    try {
      const updated = await this.apiClient.updateConfig(this.readValues());
      this.onSaved(updated);
    } catch (err) {
      this.onError(err.message);
    }
  }
}
