import type {
  BrandProcessConfig,
  OperatingCalendarType,
  PublicHoliday,
  Weekday,
} from "@/types/roster";

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  weekday: Weekday;
  isSunday: boolean;
  isWeekend: boolean; // Sat or Sun
  holiday: PublicHoliday | null;
  weekIndex: number; // 0-based Monday–Sunday week bucket within the month
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function getWeekdayName(weekday: Weekday): string {
  return WEEKDAY_NAMES[weekday];
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function parseMonthString(month: string): { year: number; monthNum: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error(`Invalid month format "${month}". Expected YYYY-MM.`);
  }
  const year = Number(match[1]);
  const monthNum = Number(match[2]);
  if (monthNum < 1 || monthNum > 12) {
    throw new Error(`Invalid month number "${monthNum}" in "${month}".`);
  }
  return { year, monthNum };
}

export function getDaysInMonth(month: string): number {
  const { year, monthNum } = parseMonthString(month);
  return new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
}

export function getWeekdayUTC(dateStr: string): Weekday {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as Weekday;
}

export function buildMonthCalendar(
  month: string,
  holidays: PublicHoliday[]
): CalendarDay[] {
  const { year, monthNum } = parseMonthString(month);
  const totalDays = getDaysInMonth(month);
  const holidayMap = new Map<string, PublicHoliday>();
  for (const h of holidays) {
    holidayMap.set(h.date, h);
  }

  const days: CalendarDay[] = [];
  const firstDayWeekday = new Date(Date.UTC(year, monthNum - 1, 1)).getUTCDay();
  const daysBeforeFirstMonday = (firstDayWeekday + 6) % 7;
  for (let day = 1; day <= totalDays; day++) {
    const date = `${year}-${pad2(monthNum)}-${pad2(day)}`;
    const weekday = getWeekdayUTC(date);
    days.push({
      date,
      dayOfMonth: day,
      weekday,
      isSunday: weekday === 0,
      isWeekend: weekday === 0 || weekday === 6,
      holiday: holidayMap.get(date) ?? null,
      weekIndex: Math.floor((day - 1 + daysBeforeFirstMonday) / 7),
    });
  }
  return days;
}

export function isOperatingDay(
  calendarType: OperatingCalendarType,
  day: CalendarDay
): boolean {
  switch (calendarType) {
    case "365_DAYS":
      return true;
    case "EXCEPT_HOLIDAYS":
      return day.holiday === null;
    case "EXCEPT_SUNDAYS_AND_HOLIDAYS":
      return !day.isSunday && day.holiday === null;
    case "WEEKDAYS_ONLY":
      return !day.isWeekend && day.holiday === null;
  }
}

export function getRequiredStaffForDay(
  config: BrandProcessConfig,
  day: CalendarDay
): number {
  if (!config.active) return 0;
  if (!isOperatingDay(config.calendarType, day)) return 0;
  if (day.isSunday && config.sundayMinStaff !== null && config.sundayMinStaff >= 0) {
    return config.sundayMinStaff;
  }
  return config.minStaffRequired;
}

export function formatCalendarTypeLabel(type: OperatingCalendarType): string {
  switch (type) {
    case "365_DAYS":
      return "365 Days (Incl. Sun & Holidays)";
    case "EXCEPT_HOLIDAYS":
      return "Daily (Public Holidays Off)";
    case "EXCEPT_SUNDAYS_AND_HOLIDAYS":
      return "Mon–Sat (Sun & Holidays Off)";
    case "WEEKDAYS_ONLY":
      return "Mon–Fri (Weekends & Holidays Off)";
  }
}
