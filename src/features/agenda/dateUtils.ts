export const TR_MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const;

export const TR_MONTHS_SHORT = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
] as const;

export const TR_DAYS_FULL = [
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
  "Pazar",
] as const;

export const TR_DAYS_SHORT = [
  "Pzt",
  "Sal",
  "Çar",
  "Per",
  "Cum",
  "Cmt",
  "Paz",
] as const;

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function makeLocalNoon(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function formatDateKey(
  year: number,
  month: number,
  day: number,
): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  return formatDateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function parseDateKey(dateKey: string): {
  year: number;
  month: number;
  day: number;
} {
  const parts = dateKey.split("-");
  return {
    year: Number(parts[0]),
    month: Number(parts[1]),
    day: Number(parts[2]),
  };
}

export function addDays(dateKey: string, delta: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const d = makeLocalNoon(year, month, day + delta);
  return formatDateKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function addMonths(dateKey: string, delta: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const targetFirst = makeLocalNoon(year, month + delta, 1);
  const targetYear = targetFirst.getFullYear();
  const targetMonth = targetFirst.getMonth() + 1;
  const daysInTargetMonth = new Date(
    targetYear,
    targetMonth,
    0,
    12,
    0,
    0,
    0,
  ).getDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return formatDateKey(targetYear, targetMonth, clampedDay);
}

/**
 * Returns 0 for Monday (Pzt) through 6 for Sunday (Paz).
 */
export function getMondayWeekdayIndex(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  const d = makeLocalNoon(year, month, day);
  return (d.getDay() + 6) % 7;
}

export function getWeekDates(dateKey: string): string[] {
  const weekdayIdx = getMondayWeekdayIndex(dateKey);
  const monday = addDays(dateKey, -weekdayIdx);
  return Array.from({ length: 7 }, (_, idx) => addDays(monday, idx));
}

export interface MonthGridCell {
  date: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function getMonthGridCells(dateKey: string): MonthGridCell[] {
  const { year, month } = parseDateKey(dateKey);
  const firstOfMonth = formatDateKey(year, month, 1);
  const leadingCount = getMondayWeekdayIndex(firstOfMonth);
  const daysInMonth = new Date(year, month, 0, 12, 0, 0, 0).getDate();
  const totalNeeded = leadingCount + daysInMonth;
  const rowCount = Math.ceil(totalNeeded / 7);
  const totalCells = rowCount * 7;

  const gridStart = addDays(firstOfMonth, -leadingCount);
  const cells: MonthGridCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const cellDate = addDays(gridStart, i);
    const parsed = parseDateKey(cellDate);
    cells.push({
      date: cellDate,
      dayNumber: parsed.day,
      inCurrentMonth: parsed.year === year && parsed.month === month,
    });
  }

  return cells;
}

export function getIsoWeekNumber(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  const target = new Date(Date.UTC(year, month - 1, day));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatTurkishFullDate(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const weekday = TR_DAYS_FULL[getMondayWeekdayIndex(dateKey)];
  return `${day} ${TR_MONTHS[month - 1]} ${year}, ${weekday}`;
}

export function formatTurkishShortDate(dateKey: string): string {
  const { month, day } = parseDateKey(dateKey);
  const weekday = TR_DAYS_SHORT[getMondayWeekdayIndex(dateKey)];
  return `${day} ${TR_MONTHS_SHORT[month - 1]}, ${weekday}`;
}

export function formatTurkishDayMonth(dateKey: string): string {
  const { month, day } = parseDateKey(dateKey);
  return `${day} ${TR_MONTHS[month - 1]}`;
}

export function formatTurkishWeekRange(weekDates: string[]): string {
  if (weekDates.length === 0) {
    return "";
  }
  const start = parseDateKey(weekDates[0]);
  const end = parseDateKey(weekDates[weekDates.length - 1]);

  if (start.year === end.year && start.month === end.month) {
    return `${start.day} – ${end.day} ${TR_MONTHS[end.month - 1]} ${end.year}`;
  }
  if (start.year === end.year) {
    return `${start.day} ${TR_MONTHS[start.month - 1]} – ${end.day} ${TR_MONTHS[end.month - 1]} ${end.year}`;
  }
  return `${start.day} ${TR_MONTHS[start.month - 1]} ${start.year} – ${end.day} ${TR_MONTHS[end.month - 1]} ${end.year}`;
}

export function formatTurkishMonthYear(dateKey: string): string {
  const { year, month } = parseDateKey(dateKey);
  return `${TR_MONTHS[month - 1]} ${year}`;
}

export function formatTurkishNumericDate(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  return `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}`;
}

export function formatTurkishMonthNumeric(dateKey: string): string {
  const { year, month } = parseDateKey(dateKey);
  return `${String(month).padStart(2, "0")}.${year}`;
}

export function formatTurkishDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isValidCalendarParts(year: number, month: number, day: number): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() + 1 === month &&
    d.getUTCDate() === day
  );
}

/**
 * Parses either YYYY-MM-DD or DD.MM.YYYY / D.M.YYYY into canonical YYYY-MM-DD.
 */
export function parseTurkishOrIsoDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return isValidCalendarParts(year, month, day)
      ? formatDateKey(year, month, day)
      : null;
  }

  const trMatch = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(trimmed);
  if (trMatch) {
    const day = Number(trMatch[1]);
    const month = Number(trMatch[2]);
    const year = Number(trMatch[3]);
    return isValidCalendarParts(year, month, day)
      ? formatDateKey(year, month, day)
      : null;
  }

  return null;
}

export function normalizeTimeInput(raw: string): string | null {
  const trimmed = raw.trim();
  return TIME_PATTERN.test(trimmed) ? trimmed : null;
}
