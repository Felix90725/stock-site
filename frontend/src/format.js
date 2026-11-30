// 數字與日期的顯示格式，整個網站共用

const TW = 'zh-TW';

/** 千分位，例如 39308.08 → "39,308.08"；沒有值時顯示 "—" */
export function fmtNumber(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toLocaleString(TW, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 漲跌幅的絕對值，例如 -5.53 → "5.53%"（方向由 ▲▼ 表示） */
export function fmtPct(value) {
  if (value === null || value === undefined) return '—';
  return `${fmtNumber(Math.abs(value), 2)}%`;
}

/** 金額換成「億」，例如 694660790531 → "6,947 億" */
export function fmtYi(value) {
  if (value === null || value === undefined) return '—';
  return `${fmtNumber(Math.round(value / 1e8))} 億`;
}

/** 張數，例如 142216 → "142,216 張" */
export function fmtLots(value) {
  if (value === null || value === undefined) return '—';
  return `${fmtNumber(value)} 張`;
}

/** 漲跌方向：'up'、'down'、'flat'，沒有值是 null */
export function direction(value) {
  if (value === null || value === undefined) return null;
  if (value > 0) return 'up';
  if (value < 0) return 'down';
  return 'flat';
}

// 資料庫存的時間是世界標準時間（UTC），顯示時一律換成台灣時間
const taipeiParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Taipei',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function partsOf(isoTime) {
  const parts = Object.fromEntries(
    taipeiParts.formatToParts(new Date(isoTime)).map((p) => [p.type, p.value]),
  );
  return parts;
}

/** 台灣時間的月/日，例如 "11/27" */
export function fmtMonthDay(isoTime) {
  if (!isoTime) return '';
  const p = partsOf(isoTime);
  return `${p.month}/${p.day}`;
}

/** 台灣時間的年-月-日，例如 "2026-11-27" */
export function fmtDate(isoTime) {
  if (!isoTime) return '';
  const p = partsOf(isoTime);
  return `${p.year}-${p.month}-${p.day}`;
}
