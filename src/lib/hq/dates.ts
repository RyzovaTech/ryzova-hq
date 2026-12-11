import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
} from "date-fns";
import type { ChartGrouping, DateRange, DateRangePreset, ISODate } from "./types";

export function todayISO(): ISODate {
  return new Date().toISOString().slice(0, 10);
}

export function toISO(d: Date): ISODate {
  return format(d, "yyyy-MM-dd");
}

export function parse(d: ISODate): Date {
  return parseISO(d);
}

export const RANGE_LABELS: Record<DateRangePreset, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  ytd: "Year to date",
  "12m": "Last 12 months",
  all: "All time",
  custom: "Custom range",
};

export function resolveRange(preset: DateRangePreset, today: ISODate = todayISO()): DateRange {
  const t = parse(today);
  switch (preset) {
    case "7d":
      return { preset, from: toISO(subDays(t, 6)), to: today };
    case "30d":
      return { preset, from: toISO(subDays(t, 29)), to: today };
    case "90d":
      return { preset, from: toISO(subDays(t, 89)), to: today };
    case "ytd":
      return { preset, from: toISO(startOfYear(t)), to: today };
    case "12m":
      return { preset, from: toISO(startOfMonth(subMonths(t, 11))), to: today };
    case "all":
      return { preset, from: "2020-01-01", to: today };
    default:
      return { preset: "custom", from: toISO(subDays(t, 29)), to: today };
  }
}

/** Equal-length period immediately before the given range. */
export function previousRange(range: DateRange): DateRange {
  const from = parse(range.from);
  const to = parse(range.to);
  const len = differenceInCalendarDays(to, from) + 1;
  return { preset: "custom", from: toISO(subDays(from, len)), to: toISO(subDays(from, 1)) };
}

export function inRange(date: ISODate, range: { from: ISODate; to: ISODate }): boolean {
  return date >= range.from && date <= range.to;
}

export function bucketKey(date: ISODate, grouping: ChartGrouping): string {
  const d = parse(date);
  switch (grouping) {
    case "day":
      return date;
    case "week":
      return toISO(startOfWeek(d, { weekStartsOn: 1 }));
    case "month":
      return date.slice(0, 7);
    case "quarter":
      return toISO(startOfQuarter(d)).slice(0, 7);
    case "year":
      return date.slice(0, 4);
  }
}

export function bucketLabel(key: string, grouping: ChartGrouping): string {
  switch (grouping) {
    case "day":
      return format(parse(key), "d MMM");
    case "week":
      return format(parse(key), "d MMM");
    case "month":
      return format(parse(key + "-01"), "MMM yy");
    case "quarter": {
      const d = parse(key + "-01");
      return `Q${Math.floor(d.getMonth() / 3) + 1} ${format(d, "yy")}`;
    }
    case "year":
      return key;
  }
}

/** Ordered list of bucket keys covering a range. */
export function bucketKeys(range: { from: ISODate; to: ISODate }, grouping: ChartGrouping): string[] {
  const keys: string[] = [];
  let d = parse(range.from);
  const end = parse(range.to);
  let guard = 0;
  while (d <= end && guard < 2000) {
    const k = bucketKey(toISO(d), grouping);
    if (keys[keys.length - 1] !== k) keys.push(k);
    d = grouping === "week" ? addDays(startOfWeek(d, { weekStartsOn: 1 }), 7) : addDays(d, 1);
    if (grouping !== "day" && grouping !== "week") {
      // jump to next month quickly
      d = addDays(endOfMonth(d), 1);
    }
    guard++;
  }
  return keys;
}

export function suggestGrouping(range: { from: ISODate; to: ISODate }): ChartGrouping {
  const days = differenceInCalendarDays(parse(range.to), parse(range.from)) + 1;
  if (days <= 31) return "day";
  if (days <= 120) return "week";
  if (days <= 800) return "month";
  return "year";
}

export function fmtDate(d: ISODate | undefined, pattern = "d MMM yyyy"): string {
  if (!d) return "—";
  try {
    return format(parse(d), pattern);
  } catch {
    return d;
  }
}

export function fmtDateTime(d: string): string {
  try {
    return format(new Date(d), "d MMM yyyy, HH:mm");
  } catch {
    return d;
  }
}

export function daysUntil(d: ISODate, today: ISODate = todayISO()): number {
  return differenceInCalendarDays(parse(d), parse(today));
}
