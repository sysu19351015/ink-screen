/**
 * Pure date, monthly calendar matrix, year progress, and countdown helpers
 * for e-paper calendar & desk dashboard cards.
 */

export const WEEKDAYS_CN = ['日', '一', '二', '三', '四', '五', '六'];
export const MONTHS_EN = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
];

/**
 * Return { year, month (1..12), day, weekdayCn, monthEn, cells }
 * where cells is an array of 35 or 42 day numbers (null for leading/trailing blanks),
 * starting on Monday.
 */
export function buildMonthGrid(date = new Date()) {
  const year = date.getFullYear();
  const monthIdx = date.getMonth();
  const today = date.getDate();

  const firstDayJs = new Date(year, monthIdx, 1).getDay(); // 0=Sun..6=Sat
  const leadingBlanks = (firstDayJs + 6) % 7; // Convert to Monday=0..Sunday=6
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return {
    year,
    month: monthIdx + 1,
    day: today,
    weekdayCn: `星期${WEEKDAYS_CN[date.getDay()]}`,
    monthEn: MONTHS_EN[monthIdx],
    cells
  };
}

/**
 * Calculate day of year and year completion percentage (0..100).
 */
export function getYearProgress(date = new Date()) {
  const year = date.getFullYear();
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);
  const totalDays = Math.round((end - start) / 86_400_000);
  const currentStart = new Date(year, date.getMonth(), date.getDate());
  const dayOfYear = Math.round((currentStart - start) / 86_400_000) + 1;
  const percent = Number(((dayOfYear / totalDays) * 100).toFixed(1));
  return { year, dayOfYear, totalDays, percent };
}

/**
 * Compute day delta from reference date to target YYYY-MM-DD string.
 * Positive => days remaining ("还有 N 天"), 0 => today, negative => days elapsed ("已过 N 天").
 */
export function computeCountdownDays(targetIso, now = new Date()) {
  if (!targetIso || !/^\d{4}-\d{2}-\d{2}$/.test(targetIso)) return null;
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((targetUtc - nowUtc) / 86_400_000);
}
