// 小工具：日期、數字、時間的格式處理，集中放這裡，各畫面共用

const pad = (n: number) => String(n).padStart(2, '0');

// 今天的日期（手機當地時區），格式 YYYY-MM-DD
export function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 檢查 YYYY-MM-DD 是否是真的存在的日期（2026-02-31 會被擋下）
export function isValidDateString(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
}

// 空字串 → null（沒填）；不是數字 → NaN（呼叫端要檢查）；其他 → 數字
export function parseOptionalNumber(s: string): number | null {
  const t = s.trim();
  if (t === '') return null;
  return Number(t);
}

// 資料庫存的是 UTC 時間（'2026-12-08 08:30:00'），顯示時轉成手機當地時間
export function formatTime(utc: string) {
  const d = new Date(utc.replace(' ', 'T') + 'Z');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 數字顯示：整數不帶小數點，其他最多 1 位（225 → "225"、15.25 → "15.3"）
export function formatNumber(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function formatStars(n: number) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

export const ROAST_LEVELS = ['淺焙', '中淺焙', '中焙', '中深焙', '深焙'];
