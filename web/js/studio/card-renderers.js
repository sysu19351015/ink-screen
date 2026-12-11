/**
 * High-contrast print-grade Canvas renderers for InkFrame Creative Studio modes.
 * Every renderer adapts cleanly to any e-paper resolution (800x480, 400x300, 480x800, etc.).
 */

import { buildMonthGrid, computeCountdownDays, getYearProgress } from './calendar-utils.js';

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
