/**
 * High-contrast print-grade Canvas renderers for InkFrame Creative Studio modes.
 * Every renderer adapts cleanly to any e-paper resolution (800x480, 400x300, 480x800, etc.).
 */

import { buildMonthGrid, computeCountdownDays, getYearProgress } from './calendar-utils.js';
import { formatWifiQrPayload, generateQrMatrix } from './qr-encoder.js';

const FONT_SANS = '"PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_SERIF = '"Songti SC", "STSong", "SimSun", Georgia, serif';

function drawPaperFrame(ctx, w, h) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  const pad = Math.round(Math.min(w, h) * 0.04);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.006));
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  return pad;
}

/**
 * 1. Minimalist Calendar, Year Progress & Milestone Countdown Card
 */
export function renderCalendarCard(
  canvas,
  {
    date = new Date(),
    countdownTitle = '新年倒计时',
    countdownDate = `${new Date().getFullYear() + 1}-01-01`,
    motto = '保持专注，日拱一卒'
  } = {}
) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = drawPaperFrame(ctx, w, h);

  const grid = buildMonthGrid(date);
  const progress = getYearProgress(date);
  const delta = computeCountdownDays(countdownDate, date);

  const innerX = pad + 20;
  const innerY = pad + 18;
  const innerW = w - (pad + 20) * 2;
  const innerH = h - (pad + 18) * 2;
  const isPortrait = h > w;

  if (isPortrait) {
    // Stacked layout for vertical frames
    const topH = innerH * 0.42;
    drawDateHero(ctx, innerX, innerY, innerW, topH, grid, progress, countdownTitle, delta, motto);
    ctx.beginPath();
    ctx.moveTo(innerX, innerY + topH + 8);
    ctx.lineTo(innerX + innerW, innerY + topH + 8);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawMonthCalendar(ctx, innerX, innerY + topH + 22, innerW, innerH - topH - 22, grid);
  } else {
    // Classic newspaper split layout: Left hero + countdown | Right monthly calendar
    const leftW = innerW * 0.43;
    const rightX = innerX + leftW + 24;
    const rightW = innerW - leftW - 24;

    drawDateHero(ctx, innerX, innerY, leftW, innerH, grid, progress, countdownTitle, delta, motto);

    // Vertical divider
    ctx.beginPath();
    ctx.moveTo(innerX + leftW + 10, innerY + 6);
    ctx.lineTo(innerX + leftW + 10, innerY + innerH - 6);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawMonthCalendar(ctx, rightX, innerY, rightW, innerH, grid);
  }
}

function drawDateHero(ctx, x, y, w, h, grid, progress, countdownTitle, delta, motto) {
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const scale = Math.min(w / 300, h / 380);
  const labelSize = Math.max(13, Math.round(16 * scale));
  ctx.font = `700 ${labelSize}px ${FONT_SANS}`;
  ctx.fillText(`${grid.year} · ${grid.monthEn}`, x, y + 4);

  // Giant day number
  const daySize = Math.max(54, Math.round(112 * scale));
  ctx.font = `800 ${daySize}px ${FONT_SANS}`;
  ctx.fillText(String(grid.day).padStart(2, '0'), x - 4, y + labelSize + 10);

  // Month & weekday badge
  const subY = y + labelSize + daySize + 14;
  ctx.font = `600 ${Math.max(15, Math.round(20 * scale))}px ${FONT_SANS}`;
  ctx.fillText(`${grid.month}月${grid.day}日 · ${grid.weekdayCn}`, x, subY);

  // Countdown box
  const boxY = subY + Math.round(36 * scale);
  const boxH = Math.round(68 * scale);
  ctx.fillStyle = '#000000';
  ctx.fillRect(x, boxY, w, boxH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.max(12, Math.round(14 * scale))}px ${FONT_SANS}`;
  ctx.fillText(countdownTitle || '重要日倒计时', x + 12, boxY + 10);

  let deltaText = '未设置日期';
  if (delta !== null) {
    if (delta > 0) deltaText = `还有 ${delta} 天`;
    else if (delta === 0) deltaText = '就是今天！';
    else deltaText = `已过去 ${Math.abs(delta)} 天`;
  }
  ctx.font = `800 ${Math.max(18, Math.round(24 * scale))}px ${FONT_SANS}`;
  ctx.fillText(deltaText, x + 12, boxY + Math.round(30 * scale));

  // Year progress bar at bottom
  const barY = y + h - Math.round(52 * scale);
  ctx.fillStyle = '#000000';
  ctx.font = `600 ${Math.max(11, Math.round(13 * scale))}px ${FONT_SANS}`;
  ctx.fillText(
    `${progress.year} 年度进度 ${progress.percent}% (第 ${progress.dayOfYear}/${progress.totalDays} 天)`,
    x,
    barY
  );

  const trackY = barY + Math.round(20 * scale);
  const trackH = Math.max(8, Math.round(11 * scale));
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, trackY, w, trackH);
  ctx.fillRect(x, trackY, Math.round((w * progress.percent) / 100), trackH);

  if (motto) {
    ctx.fillStyle = '#555555';
    ctx.font = `500 ${Math.max(11, Math.round(13 * scale))}px ${FONT_SERIF}`;
    ctx.fillText(motto.slice(0, 26), x, trackY + trackH + 8);
  }
}

function drawMonthCalendar(ctx, x, y, w, h, grid) {
  const headers = ['一', '二', '三', '四', '五', '六', '日'];
  const rows = grid.cells.length / 7;
  const colW = w / 7;
  const headerH = Math.max(24, h * 0.12);
  const rowH = (h - headerH - 12) / rows;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Weekday header strip
  ctx.fillStyle = '#000000';
  ctx.font = `700 ${Math.max(13, Math.round(colW * 0.32))}px ${FONT_SANS}`;
  headers.forEach((label, col) => {
    ctx.fillText(label, x + colW * (col + 0.5), y + headerH * 0.5);
  });

  ctx.beginPath();
  ctx.moveTo(x, y + headerH);
  ctx.lineTo(x + w, y + headerH);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Day cells
  const dayFont = Math.max(13, Math.round(Math.min(colW, rowH) * 0.42));
  grid.cells.forEach((dayNum, idx) => {
    if (!dayNum) return;
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const cx = x + colW * (col + 0.5);
    const cy = y + headerH + 8 + rowH * (row + 0.5);

    if (dayNum === grid.day) {
      const r = Math.min(colW, rowH) * 0.38;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${dayFont}px ${FONT_SANS}`;
      ctx.fillText(String(dayNum), cx, cy + 1);
    } else {
      ctx.fillStyle = col >= 5 ? '#555555' : '#000000';
      ctx.font = `500 ${dayFont}px ${FONT_SANS}`;
      ctx.fillText(String(dayNum), cx, cy + 1);
    }
  });
}

/**
 * 2. Literary Quote & Daily Poetry Card (horizontal or traditional vertical calligraphy style)
 */
export function renderQuoteCard(
  canvas,
  {
    text = '行到水穷处，\n坐看云起时。',
    author = '王维',
    source = '终南别业',
    seal = '清欢',
    vertical = false,
    date = new Date()
  } = {}
) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = drawPaperFrame(ctx, w, h);

  // Subtle decorative inner double border
  ctx.strokeStyle = '#999999';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2);

  // Faint ink-wash mountain silhouette along bottom edge (looks gorgeous in 4-grayscale!)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pad + 9, h - pad - 9);
  for (let x = pad + 9; x <= w - pad - 9; x += 6) {
    const nx = (x - pad) / (w - pad * 2);
    const ridge =
      h - pad - 18 - Math.max(0, Math.sin(nx * Math.PI) * (h * 0.14) + Math.sin(nx * 11) * (h * 0.03));
    ctx.lineTo(x, ridge);
  }
  ctx.lineTo(w - pad - 9, h - pad - 9);
  ctx.closePath();
  ctx.fillStyle = '#d4d4d4';
  ctx.fill();
  ctx.restore();

  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const safeLines = lines.length ? lines : ['人间有味是清欢。'];

  // Top-left date header
  const dateStr = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(
    date.getDate()
  ).padStart(2, '0')}`;
  ctx.fillStyle = '#555555';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${Math.max(12, Math.round(Math.min(w, h) * 0.032))}px ${FONT_SANS}`;
  ctx.fillText(`DAILY POETRY · ${dateStr}`, pad + 26, pad + 22);

  if (vertical) {
    // Traditional right-to-left vertical columns
    const maxChars = Math.max(...safeLines.map((l) => l.length), 6);
    const availH = h - pad * 2 - 110;
    const charSize = Math.max(20, Math.min(46, Math.floor(availH / (maxChars + 1))));
    const colGap = Math.round(charSize * 1.55);
    const totalColsW = (safeLines.length - 1) * colGap;
    const startX = w / 2 + totalColsW / 2;
    const startY = pad + 68;

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${charSize}px ${FONT_SERIF}`;

    safeLines.forEach((line, colIdx) => {
      const cx = startX - colIdx * colGap;
      for (let i = 0; i < line.length; i++) {
        ctx.fillText(line[i], cx, startY + i * (charSize * 1.15));
      }
    });

    // Attribution column on left
    const attrX = startX - safeLines.length * colGap - 14;
    const attrText = `${author || ''}${source ? ` · ${source}` : ''}`;
    const attrSize = Math.max(14, Math.round(charSize * 0.52));
    ctx.fillStyle = '#444444';
    ctx.font = `500 ${attrSize}px ${FONT_SERIF}`;
    for (let i = 0; i < Math.min(attrText.length, 14); i++) {
      ctx.fillText(attrText[i], Math.max(pad + 34, attrX), startY + 24 + i * (attrSize * 1.15));
    }
  } else {
    // Centered editorial horizontal typography
    const longest = Math.max(...safeLines.map((l) => l.length), 8);
    const baseSize = Math.min(
      Math.round(h * 0.105),
      Math.floor(((w - pad * 2 - 90) / longest) * 1.05)
    );
    const fontSize = Math.max(20, Math.min(52, baseSize));
    const lineHeight = fontSize * 1.55;
    const blockH = safeLines.length * lineHeight;
    const startY = (h - blockH) / 2 - 14;

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fontSize}px ${FONT_SERIF}`;

    safeLines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, startY + idx * lineHeight + lineHeight / 2);
    });

    // Attribution line
    const attr = [author, source ? `《${source}》` : ''].filter(Boolean).join(' · ');
    if (attr) {
      ctx.fillStyle = '#444444';
      ctx.font = `500 ${Math.max(15, Math.round(fontSize * 0.48))}px ${FONT_SERIF}`;
      ctx.fillText(`—— ${attr}`, w / 2, startY + blockH + 26);
    }
  }

  // Traditional carved square seal stamp in bottom-right corner
  const stampText = String(seal || '墨韵').slice(0, 2);
  const stampSize = Math.max(36, Math.round(Math.min(w, h) * 0.1));
  const sx = w - pad - stampSize - 24;
  const sy = h - pad - stampSize - 22;
  ctx.fillStyle = '#000000';
  ctx.fillRect(sx, sy, stampSize, stampSize);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx + 3, sy + 3, stampSize - 6, stampSize - 6);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(stampSize * 0.42)}px ${FONT_SERIF}`;
  if (stampText.length === 2) {
    ctx.fillText(stampText[0], sx + stampSize / 2, sy + stampSize * 0.31);
    ctx.fillText(stampText[1], sx + stampSize / 2, sy + stampSize * 0.71);
  } else {
    ctx.fillText(stampText, sx + stampSize / 2, sy + stampSize / 2);
  }
}

/**
 * 3. Guest Wi-Fi Scannable QR Code Card (100% pure JS QR, crisp 1-bit pixel alignment)
 */
export function renderWifiQrCard(
  canvas,
  {
    ssid = 'MyHomeWiFi',
    password = '',
    auth = 'WPA',
    title = '欢迎光临 · 扫码连 Wi-Fi',
    subtitle = '使用手机相机或微信扫描右侧二维码即可一键联网',
    showPassword = true
  } = {}
) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = drawPaperFrame(ctx, w, h);

  const payload = formatWifiQrPayload({ ssid: ssid || 'InkFrame-Guest', password, auth });
  const qr = generateQrMatrix(payload);
  const quiet = 3; // Quiet zone modules around QR code
  const totalMods = qr.size + quiet * 2;
  const isPortrait = h > w;

  let qrBoxSize;
  let qrX;
  let qrY;

  if (isPortrait) {
    qrBoxSize = Math.floor((Math.min(w - pad * 2 - 48, h * 0.48)) / totalMods) * totalMods;
    qrX = Math.round((w - qrBoxSize) / 2);
    qrY = Math.round(h - pad - qrBoxSize - 28);
  } else {
    qrBoxSize = Math.floor((Math.min(h - pad * 2 - 44, w * 0.44)) / totalMods) * totalMods;
    qrX = Math.round(w - pad - qrBoxSize - 28);
    qrY = Math.round((h - qrBoxSize) / 2);
  }

  const cell = qrBoxSize / totalMods;

  // Draw QR border & crisp pixel-aligned modules
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX, qrY, qrBoxSize, qrBoxSize);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeRect(qrX, qrY, qrBoxSize, qrBoxSize);

  ctx.fillStyle = '#000000';
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect(
          Math.round(qrX + (c + quiet) * cell),
          Math.round(qrY + (r + quiet) * cell),
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }

  // Draw Wi-Fi metadata column
  const textX = pad + 28;
  const textW = isPortrait ? w - pad * 2 - 56 : qrX - textX - 24;
  const scale = Math.min(textW / 340, h / 420);

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Badge pill
  const badgeH = Math.max(24, Math.round(30 * scale));
  ctx.fillRect(textX, pad + 24, Math.round(132 * scale), badgeH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(12, Math.round(14 * scale))}px ${FONT_SANS}`;
  ctx.fillText('GUEST WI-FI', textX + 12, pad + 24 + Math.round(badgeH * 0.24));

  // Title
  ctx.fillStyle = '#000000';
  const titleY = pad + 24 + badgeH + Math.round(18 * scale);
  const titleSize = Math.max(20, Math.round(30 * scale));
  ctx.font = `800 ${titleSize}px ${FONT_SANS}`;
  ctx.fillText((title || '欢迎光临').slice(0, 16), textX, titleY);

  // Subtitle
  const subY = titleY + titleSize + Math.round(14 * scale);
  ctx.fillStyle = '#444444';
  const subSize = Math.max(12, Math.round(15 * scale));
  ctx.font = `500 ${subSize}px ${FONT_SANS}`;
  wrapText(ctx, subtitle, textX, subY, textW, subSize * 1.45, 2);

  // SSID & Password card
  const infoY = subY + Math.round(subSize * 3.5);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(textX, infoY);
  ctx.lineTo(textX + textW, infoY);
  ctx.stroke();

  const labelFont = `600 ${Math.max(11, Math.round(13 * scale))}px ${FONT_SANS}`;
  const valueFont = `700 ${Math.max(16, Math.round(22 * scale))}px monospace`;

  ctx.fillStyle = '#555555';
  ctx.font = labelFont;
  ctx.fillText('网络名称 (SSID)', textX, infoY + 14);
  ctx.fillStyle = '#000000';
  ctx.font = valueFont;
  ctx.fillText((ssid || 'InkFrame-Guest').slice(0, 22), textX, infoY + 34);

  const passY = infoY + Math.round(74 * scale);
  ctx.fillStyle = '#555555';
  ctx.font = labelFont;
  ctx.fillText('无线密码 (PASSWORD)', textX, passY);
  ctx.fillStyle = '#000000';
  ctx.font = valueFont;
  const passText = !password
    ? '开放网络（免密）'
    : showPassword
      ? password.slice(0, 22)
      : '••••••••（扫码直连）';
  ctx.fillText(passText, textX, passY + 20);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const chars = Array.from(String(text || ''));
  let line = '';
  let lineNum = 0;
  for (let i = 0; i < chars.length; i++) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, y + lineNum * lineHeight);
      line = chars[i];
      lineNum++;
      if (lineNum >= maxLines - 1) {
        const rest = line + chars.slice(i + 1).join('');
        ctx.fillText(rest.slice(0, Math.max(1, line.length + 14)), x, y + lineNum * lineHeight);
        return;
      }
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y + lineNum * lineHeight);
}

/**
 * 4. TRMNL-Style Desk Dashboard: Live Weather + Desk Status + Editable To-Do List
 */
export function renderDashboardCard(
  canvas,
  {
    city = '广州',
    temperature = 22,
    condition = '晴转多云',
    weatherIcon = 'partly-cloudy', // 'sun' | 'partly-cloudy' | 'cloud' | 'rain' | 'snow' | 'storm'
    humidity = 58,
    windSpeed = 11,
    deskStatus = '深度专注中 · 请勿打扰',
    todos = [
      { text: '完成 ESP32-S3 墨水屏相框调试', done: true },
      { text: '整理周末旅行摄影照片并推送上屏', done: false },
      { text: '阅读 30 分钟技术书籍', done: false },
      { text: '晚上 8 点健身房慢跑 5 公里', done: false }
    ],
    date = new Date()
  } = {}
) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = drawPaperFrame(ctx, w, h);

  const innerX = pad + 18;
  const innerY = pad + 14;
  const innerW = w - (pad + 18) * 2;
  const innerH = h - (pad + 14) * 2;
  const grid = buildMonthGrid(date);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');

  // Top newspaper masthead bar
  const headerH = Math.max(36, Math.round(innerH * 0.13));
  ctx.fillStyle = '#000000';
  ctx.fillRect(innerX, innerY, innerW, headerH);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.max(14, Math.round(headerH * 0.48))}px ${FONT_SANS}`;
  ctx.fillText(`INKFRAME DESK · ${grid.year}/${grid.month}/${grid.day} ${grid.weekdayCn}`, innerX + 14, innerY + headerH / 2);

  ctx.textAlign = 'right';
  ctx.font = `700 ${Math.max(14, Math.round(headerH * 0.5))}px monospace`;
  ctx.fillText(`UPDATED ${hh}:${mm}`, innerX + innerW - 14, innerY + headerH / 2);

  const bodyY = innerY + headerH + 16;
  const bodyH = innerH - headerH - 16;
  const isPortrait = h > w;

  if (isPortrait) {
    const weatherH = bodyH * 0.36;
    drawWeatherPanel(ctx, innerX, bodyY, innerW, weatherH, {
      city, temperature, condition, weatherIcon, humidity, windSpeed, deskStatus
    });
    ctx.beginPath();
    ctx.moveTo(innerX, bodyY + weatherH + 8);
    ctx.lineTo(innerX + innerW, bodyY + weatherH + 8);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawTodoPanel(ctx, innerX, bodyY + weatherH + 20, innerW, bodyH - weatherH - 20, todos);
  } else {
    const leftW = Math.round(innerW * 0.42);
    const rightX = innerX + leftW + 22;
    const rightW = innerW - leftW - 22;

    drawWeatherPanel(ctx, innerX, bodyY, leftW, bodyH, {
      city, temperature, condition, weatherIcon, humidity, windSpeed, deskStatus
    });

    ctx.beginPath();
    ctx.moveTo(innerX + leftW + 10, bodyY + 4);
    ctx.lineTo(innerX + leftW + 10, bodyY + bodyH - 4);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawTodoPanel(ctx, rightX, bodyY, rightW, bodyH, todos);
  }
}

function drawWeatherPanel(ctx, x, y, w, h, info) {
  const scale = Math.min(w / 300, h / 310);

  // City header
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${Math.max(14, Math.round(20 * scale))}px ${FONT_SANS}`;
  ctx.fillText(`📍 ${info.city}`, x, y);

  // Vector weather icon + big temperature
  const iconSize = Math.max(46, Math.round(76 * scale));
  drawVectorWeatherIcon(ctx, x + iconSize / 2 + 4, y + Math.round(74 * scale), iconSize * 0.46, info.weatherIcon);

  const tempSize = Math.max(36, Math.round(64 * scale));
  ctx.fillStyle = '#000000';
  ctx.font = `800 ${tempSize}px ${FONT_SANS}`;
  ctx.fillText(`${Math.round(info.temperature)}°`, x + iconSize + 18, y + Math.round(36 * scale));

  ctx.fillStyle = '#444444';
  ctx.font = `600 ${Math.max(13, Math.round(18 * scale))}px ${FONT_SANS}`;
  ctx.fillText(info.condition, x + iconSize + 20, y + Math.round(38 * scale) + tempSize);

  // Humidity & wind strip
  const statsY = y + Math.round(148 * scale);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, statsY, w, Math.round(44 * scale));
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.max(12, Math.round(15 * scale))}px ${FONT_SANS}`;
  ctx.fillText(
    `湿度 ${info.humidity}%   ·   风速 ${info.windSpeed} km/h`,
    x + 12,
    statsY + Math.round(22 * scale)
  );

  // Desk status pill at bottom
  const statusY = Math.max(statsY + Math.round(60 * scale), y + h - Math.round(76 * scale));
  const statusH = Math.min(Math.round(68 * scale), y + h - statusY);
  if (statusH >= 32) {
    ctx.fillStyle = '#e2e2e2';
    ctx.fillRect(x, statusY, w, statusH);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, statusY, w, statusH);
    ctx.fillStyle = '#000000';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${Math.max(11, Math.round(13 * scale))}px ${FONT_SANS}`;
    ctx.fillText('DESK STATUS', x + 10, statusY + 8);
    ctx.font = `700 ${Math.max(13, Math.round(17 * scale))}px ${FONT_SANS}`;
    ctx.fillText((info.deskStatus || '在线').slice(0, 18), x + 10, statusY + Math.round(28 * scale));
  }
}

function drawVectorWeatherIcon(ctx, cx, cy, r, kind) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineWidth = Math.max(2, Math.round(r * 0.1));
  ctx.lineCap = 'round';

  const drawSun = (sx, sy, sr) => {
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 0.55, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * sr * 0.72, sy + Math.sin(a) * sr * 0.72);
      ctx.lineTo(sx + Math.cos(a) * sr, sy + Math.sin(a) * sr);
      ctx.stroke();
    }
  };

  const drawCloud = (kx, ky, kr, fill = '#ffffff') => {
    ctx.beginPath();
    ctx.arc(kx - kr * 0.42, ky + kr * 0.12, kr * 0.36, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(kx - kr * 0.08, ky - kr * 0.18, kr * 0.44, Math.PI, Math.PI * 2);
    ctx.arc(kx + kr * 0.42, ky + kr * 0.1, kr * 0.34, Math.PI * 1.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };

  if (kind === 'sun') {
    drawSun(cx, cy, r);
  } else if (kind === 'partly-cloudy') {
    drawSun(cx - r * 0.25, cy - r * 0.28, r * 0.65);
    drawCloud(cx + r * 0.12, cy + r * 0.14, r * 0.85, '#ffffff');
  } else if (kind === 'rain' || kind === 'storm') {
    drawCloud(cx, cy - r * 0.16, r * 0.85, '#d4d4d4');
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * r * 0.34, cy + r * 0.36);
      ctx.lineTo(cx + i * r * 0.34 - r * 0.12, cy + r * 0.78);
      ctx.stroke();
    }
  } else if (kind === 'snow') {
    drawCloud(cx, cy - r * 0.16, r * 0.85, '#ffffff');
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(cx + i * r * 0.34, cy + r * 0.58, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawCloud(cx, cy, r * 0.9, '#e0e0e0');
  }

  ctx.restore();
}

function drawTodoPanel(ctx, x, y, w, h, todos) {
  const list = Array.isArray(todos) ? todos.slice(0, 7) : [];
  const scale = Math.min(w / 380, h / 310);

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${Math.max(14, Math.round(20 * scale))}px ${FONT_SANS}`;
  const doneCount = list.filter((t) => t.done).length;
  ctx.fillText(`TODAY'S TO-DO (${doneCount}/${list.length})`, x, y);

  const startY = y + Math.round(34 * scale);
  const rowH = Math.min(Math.round(44 * scale), Math.floor((h - 38) / Math.max(1, list.length)));
  const fontSize = Math.max(13, Math.round(17 * scale));
  const boxSize = Math.max(14, Math.round(18 * scale));

  list.forEach((item, idx) => {
    const ry = startY + idx * rowH;
    // Checkbox
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, ry + 3, boxSize, boxSize);
    if (item.done) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(x + 3, ry + 6, boxSize - 6, boxSize - 6);
    }

    // Label
    ctx.fillStyle = item.done ? '#777777' : '#000000';
    ctx.font = `${item.done ? '500' : '600'} ${fontSize}px ${FONT_SANS}`;
    const label = String(item.text || '').slice(0, 24);
    ctx.fillText(label, x + boxSize + 12, ry + 2);

    if (item.done) {
      const tw = Math.min(ctx.measureText(label).width, w - boxSize - 16);
      ctx.beginPath();
      ctx.moveTo(x + boxSize + 12, ry + 2 + fontSize * 0.55);
      ctx.lineTo(x + boxSize + 12 + tw, ry + 2 + fontSize * 0.55);
      ctx.strokeStyle = '#777777';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  });
}
