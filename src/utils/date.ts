export type Language = 'ar' | 'en';
export type HabitFrequency = 'daily' | 'weekdays' | 'custom';

export function getLocalDateStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return getLocalDateStr(d);
}

export function isValidDateStr(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const d = parseLocalDate(value);
  return getLocalDateStr(d) === value;
}

export function isValidTimeStr(value: unknown): value is string {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(value)) {
    return false;
  }
  return true;
}

export function timeToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || !isValidTimeStr(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function getDurationMinutes(
  startTime: string | null | undefined,
  endTime: string | null | undefined
): number | null {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start === null || end === null || end <= start) return null;
  return end - start;
}

export function hasTimeOverlap(
  aStart: string | null | undefined,
  aEnd: string | null | undefined,
  bStart: string | null | undefined,
  bEnd: string | null | undefined
): boolean {
  const s1 = timeToMinutes(aStart);
  const s2 = timeToMinutes(bStart);
  if (s1 === null || s2 === null) return false;
  const e1 = timeToMinutes(aEnd) ?? s1 + 30;
  const e2 = timeToMinutes(bEnd) ?? s2 + 30;
  return s1 < e2 && s2 < e1;
}

export function formatTimeDisplay(hhmm: string | null | undefined, lang: Language): string {
  if (!hhmm || !isValidTimeStr(hhmm)) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(2026, 0, 1, h, m, 0);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

export function formatDisplayDate(
  dateStr: string,
  lang: Language,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }
): string {
  const d = parseLocalDate(dateStr);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', options).format(d);
}

export function formatMonthYear(year: number, monthIndex: number, lang: Language): string {
  const d = new Date(year, monthIndex, 1, 12, 0, 0);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function getShortWeekdayNames(lang: Language): string[] {
  // Sunday (0) through Saturday (6)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(2026, 1, 1 + i, 12, 0, 0); // 2026-02-01 is Sunday
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
      weekday: 'short',
    }).format(d);
  });
}

export function getWeekDates(anchorDateStr: string): string[] {
  const anchor = parseLocalDate(anchorDateStr);
  const dayOfWeek = anchor.getDay(); // 0 = Sunday
  const sunday = addDays(anchorDateStr, -dayOfWeek);
  return Array.from({ length: 7 }, (_, idx) => addDays(sunday, idx));
}

export function getMonthGrid(year: number, monthIndex: number): Array<{ date: string; inMonth: boolean }> {
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const startDay = firstOfMonth.getDay(); // 0 = Sun
  const firstStr = getLocalDateStr(firstOfMonth);
  const gridStart = addDays(firstStr, -startDay);

  return Array.from({ length: 42 }, (_, idx) => {
    const date = addDays(gridStart, idx);
    const parsed = parseLocalDate(date);
    return {
      date,
      inMonth: parsed.getMonth() === monthIndex,
    };
  });
}

export function isAfterShutdownTime(shutdownTime: string): boolean {
  const targetMin = timeToMinutes(shutdownTime);
  if (targetMin === null) return false;
  const now = new Date();
  const currentMin = now.getHours() * 60 + now.getMinutes();
  return currentMin >= targetMin;
}

export function isHabitScheduledOn(
  frequency: HabitFrequency,
  dateStr: string,
  customDays?: number[]
): boolean {
  const day = parseLocalDate(dateStr).getDay(); // 0 = Sun .. 6 = Sat
  if (frequency === 'daily') return true;
  if (frequency === 'weekdays') {
    // Sunday..Thursday (common MENA/Egypt workweek) or Mon..Fri; handle Mon-Fri standard weekdays
    return day >= 1 && day <= 5;
  }
  if (frequency === 'custom') {
    if (!customDays || customDays.length === 0) return true;
    return customDays.includes(day);
  }
  return true;
}

export function formatMinutesAsHours(totalMinutes: number, lang: Language): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (lang === 'ar') {
    if (hrs === 0) return `${mins} د`;
    if (mins === 0) return `${hrs} س`;
    return `${hrs} س ${mins} د`;
  }
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}
