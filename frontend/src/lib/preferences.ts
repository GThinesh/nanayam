import type { ChartRange } from "../types";
import { formatLongDate } from "./dates";
import { RANGES } from "./series";

const DATE_FORMAT_KEY = "nanayam-date-format";
const CHART_RANGE_KEY = "nanayam-default-chart-range";
const ACCOUNT_PICKER_LIMIT_KEY = "nanayam-account-picker-limit";

export const ACCOUNT_PICKER_LIMITS = [2, 4, 6, 8] as const;
export type AccountPickerLimit = (typeof ACCOUNT_PICKER_LIMITS)[number];
export const DEFAULT_ACCOUNT_PICKER_LIMIT: AccountPickerLimit = 4;

export type DateFormat = "iso" | "long";

export function readAccountPickerLimit(): AccountPickerLimit {
  try {
    const stored = Number(localStorage.getItem(ACCOUNT_PICKER_LIMIT_KEY));
    if ((ACCOUNT_PICKER_LIMITS as readonly number[]).includes(stored)) {
      return stored as AccountPickerLimit;
    }
  } catch {
    /* storage can be unavailable; fall back to the template default */
  }
  return DEFAULT_ACCOUNT_PICKER_LIMIT;
}

export function writeAccountPickerLimit(limit: AccountPickerLimit): void {
  try {
    localStorage.setItem(ACCOUNT_PICKER_LIMIT_KEY, String(limit));
  } catch {
    /* the choice still applies for this session */
  }
}

export function readDateFormat(): DateFormat {
  try {
    return localStorage.getItem(DATE_FORMAT_KEY) === "iso" ? "iso" : "long";
  } catch {
    return "long";
  }
}

export function writeDateFormat(format: DateFormat): void {
  try {
    localStorage.setItem(DATE_FORMAT_KEY, format);
  } catch {
    /* the choice still applies for this session */
  }
}

export function readDefaultRange(): ChartRange {
  try {
    const stored = localStorage.getItem(CHART_RANGE_KEY);
    if (stored && (RANGES as readonly string[]).includes(stored)) {
      return stored as ChartRange;
    }
  } catch {
    /* storage can be unavailable; fall back to the template default */
  }
  return "1Y";
}

export function writeDefaultRange(range: ChartRange): void {
  try {
    localStorage.setItem(CHART_RANGE_KEY, range);
  } catch {
    /* the choice still applies for this session */
  }
}

export function formatDisplayDate(iso: string, format: DateFormat): string {
  return format === "iso" ? iso : formatLongDate(iso);
}
