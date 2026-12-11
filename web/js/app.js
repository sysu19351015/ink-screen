/**
 * InkFrame PWA main application entry point.
 */

import { ApiClient } from './api.js';
import { ImageCropper } from './cropper.js';
import { GalleryView } from './gallery.js';
import { PreviewEngine } from './preview.js';
import { isInQuietHours } from './protocol.js';
import { SettingsForm } from './settings.js';
import { EPaperSimulator } from './simulator.js';
import { StudioController } from './studio/studio-controller.js';
import { UploadQueue } from './uploader.js';

const api = new ApiClient();

// Toast helper
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// Theme toggle
const savedTheme = localStorage.getItem('inkframe-theme');
if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
document.getElementById('themeToggle').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('inkframe-theme', next);
});

// Register PWA service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// Navigation tabs
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab').forEach((t) => {
      const active = t.dataset.tab === target;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${target}`);
    });
  });
});

// Instantiate simulator, cropper, preview
const simulator = new EPaperSimulator({
  canvas: document.getElementById('simulatorCanvas'),
  flashEl: document.getElementById('flashOverlay'),
  ledEl: document.getElementById('simLed'),
  statusEl: document.getElementById('simStatusText'),
  metaEl: document.getElementById('simMeta')
});

const zoomRange = document.getElementById('zoomRange');
const zoomVal = document.getElementById('zoomVal');

const cropper = new ImageCropper(document.getElementById('cropCanvas'), {
  onChange(state) {
    zoomRange.value = String(state.zoom);
    zoomVal.textContent = `${Math.round(state.zoom * 100)}%`;
    preview.scheduleRender();
  }
});

const frameSizeInfo = document.getElementById('frameSizeInfo');
const preview = new PreviewEngine(document.getElementById('previewCanvas'), cropper, {
  onMetrics({ width, height, bpp, byteSize }) {
    const kb = (byteSize / 1024).toFixed(1);
    frameSizeInfo.textContent = `${width}×${height} · ${bpp}-bit · ${kb} KB`;
  }
});

// Bind cropper controls
zoomRange.addEventListener('input', () => cropper.setZoom(zoomRange.value));
document.getElementById('rotateLeftBtn').addEventListener('click', () => cropper.rotate(-90));
document.getElementById('rotateRightBtn').addEventListener('click', () => cropper.rotate(90));
document.getElementById('resetCropBtn').addEventListener('click', () => cropper.reset());

// Bind dither controls
const bindOption = (id, key, transform = (v) => v, displayId = null) => {
  const el = document.getElementById(id);
  const eventName = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
  el.addEventListener(eventName, () => {
    const raw = el.type === 'checkbox' ? el.checked : el.value;
    const val = transform(raw);
    if (displayId) document.getElementById(displayId).textContent = String(val);
    preview.updateOptions({ [key]: val });
  });
};

bindOption('bppSelect', 'bpp', Number);
bindOption('algoSelect', 'algorithm');
bindOption('brightnessRange', 'brightness', Number, 'brightnessVal');
bindOption('contrastRange', 'contrast', Number, 'contrastVal');
bindOption('gammaRange', 'gamma', Number, 'gammaVal');
bindOption('invertCheck', 'invert', Boolean);
bindOption('paperTintCheck', 'paperTint', Boolean);

// Upload queue & dropzone
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const queueStrip = document.getElementById('queueStrip');
const queueTitle = document.getElementById('queueTitle');
const queueList = document.getElementById('queueList');
const editorGrid = document.getElementById('editorGrid');
const uploadAllBtn = document.getElementById('uploadAllBtn');
const uploadCurrentBtn = document.getElementById('uploadCurrentBtn');
const progressWrap = document.getElementById('uploadProgressWrap');
const progressFill = document.getElementById('uploadProgressFill');
const progressText = document.getElementById('uploadProgressText');

const queue = new UploadQueue({
  onQueueChange(items, activeIndex) {
    queueStrip.classList.toggle('hidden', items.length === 0);
    editorGrid.classList.toggle('hidden', items.length === 0);
    uploadAllBtn.classList.toggle('hidden', items.length <= 1);
    queueTitle.textContent = `待处理队列 (${items.length})`;
    uploadAllBtn.textContent = `批量上传全部 (${items.length} 张)`;

    queueList.innerHTML = '';
    items.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = `queue-item${idx === activeIndex ? ' active' : ''}`;
      card.innerHTML = `<img src="${item.url}" alt="" /><span>${item.name}</span>`;
      card.addEventListener('click', () => queue.select(idx));
      queueList.append(card);
    });
  },
  onSelect(item) {
    if (item) {
      cropper.setImage(item.img);
      preview.scheduleRender();
    }
  },
  onProgress({ percent, message }) {
    progressWrap.classList.remove('hidden');
    progressFill.style.width = `${percent}%`;
    progressText.textContent = message;
  }
});

document.getElementById('pickFilesBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  fileInput.click();
});
document.getElementById('addMoreBtn').addEventListener('click', () => fileInput.click());
document.getElementById('clearQueueBtn').addEventListener('click', () => {
  queue.clear();
  progressWrap.classList.add('hidden');
});

dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  const n = await queue.addFiles(e.dataTransfer.files);
  if (n > 0) showToast(`已载入 ${n} 张照片`);
});
fileInput.addEventListener('change', async () => {
  const n = await queue.addFiles(fileInput.files);
  fileInput.value = '';
  if (n > 0) showToast(`已载入 ${n} 张照片`);
});

async function runUpload(mode) {
  uploadCurrentBtn.disabled = true;
  uploadAllBtn.disabled = true;
  try {
    const results = await queue.upload({ mode, previewEngine: preview, apiClient: api });
    showToast(`成功上传 ${results.length} 张照片并已上屏！`);
    await refreshAll({ animateSimulator: true });
  } catch (err) {
    showToast(`上传出错: ${err.message}`);
  } finally {
    uploadCurrentBtn.disabled = false;
    uploadAllBtn.disabled = false;
  }
}

uploadCurrentBtn.addEventListener('click', () => runUpload('single'));
uploadAllBtn.addEventListener('click', () => runUpload('all'));

// Gallery & Settings
let currentConfig = null;

const gallery = new GalleryView({
  gridEl: document.getElementById('galleryGrid'),
  emptyEl: document.getElementById('galleryEmpty'),
  countEl: document.getElementById('galleryCount'),
  apiClient: api,
  onDisplay: async () => {
    showToast('已切换当前墨水屏画面');
    await refreshAll({ animateSimulator: true });
  },
  onChanged: async (msg) => {
    showToast(msg);
    await refreshAll({ animateSimulator: false });
  },
  onError: (msg) => showToast(`操作失败: ${msg}`)
});

const settingsForm = new SettingsForm({
  formEl: document.getElementById('settingsForm'),
  apiClient: api,
  onSaved: async (updated) => {
    currentConfig = updated;
    preview.setTargetSize(updated.width, updated.height);
    studio.setTargetSize(updated.width, updated.height);
    showToast('设置已保存');
    await refreshAll({ animateSimulator: false });
  },
  onError: (msg) => showToast(`保存失败: ${msg}`)
});

const studio = new StudioController({
  apiClient: api,
  onPushed: () => refreshAll({ animateSimulator: true }),
  onToast: showToast
});

document.getElementById('refreshGalleryBtn').addEventListener('click', () => refreshAll());
document.getElementById('simRefreshBtn').addEventListener('click', () => simulator.triggerRefreshFlash());
document.getElementById('simNextBtn').addEventListener('click', async () => {
  try {
    await api.slideshowNext();
    await refreshAll({ animateSimulator: true });
  } catch (err) {
    showToast(err.message);
  }
});
document.getElementById('simPrevBtn').addEventListener('click', async () => {
  try {
    await api.slideshowPrev();
    await refreshAll({ animateSimulator: true });
  } catch (err) {
    showToast(err.message);
  }
});

// Sync state from backend (Node demo server or ESP32-S3)
async function refreshAll({ animateSimulator = false } = {}) {
  try {
    const [status, config, photosRes] = await Promise.all([
      api.getStatus(),
      api.getConfig(),
      api.listPhotos()
    ]);

    currentConfig = config;
    document.getElementById('deviceTitle').textContent = config.deviceName || 'InkFrame';
    document.getElementById('modeBadge').textContent =
      status.platform === 'esp32-s3' ? 'ESP32-S3 实体' : '本地演示模式';

    const quiet = isInQuietHours(config);
    const quietTag = quiet ? ' · 夜间免打扰中' : '';
    document.getElementById('statusLine').textContent =
      `${status.ip || location.host} · ${photosRes.photos.length} 张照片${quietTag}`;

    if (typeof status.batteryPercent === 'number') {
      document.getElementById('simBattery').textContent = `🔋 ${status.batteryPercent}%`;
    }

    settingsForm.populate(config);
    preview.setTargetSize(config.width, config.height);
    studio.setTargetSize(config.width, config.height);
    gallery.render(photosRes.photos, config.currentPhotoId);

    const activePhoto = photosRes.photos.find((p) => p.id === config.currentPhotoId) || photosRes.photos[0];
    if (activePhoto) {
      const bin = await api.fetchPhotoBinary(activePhoto.id);
      await simulator.renderINK1(bin, {
        animate: animateSimulator,
        label: activePhoto.name
      });
    } else {
      simulator.renderWelcome(config.width, config.height);
    }
  } catch (err) {
    document.getElementById('statusLine').textContent = '连接中断，请检查服务器或 Wi-Fi';
    console.error(err);
  }
}

refreshAll({ animateSimulator: false });
