export function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** "9 December 2026" for ledger day headings. */
export function formatLongDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** "9 Dec 2026" for compact schedule and certificate dates. */
export function formatShortDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "9 Dec" for the coming-up list. */
export function formatDayMonth(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function toIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysIso(iso: string, days: number): string {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

export function addMonthsIso(iso: string, months: number): string {
  const date = parseIsoDate(iso);
  date.setMonth(date.getMonth() + months);
  return toIso(date);
}

export function daysBetween(startIso: string, endIso: string): number {
  const millis = parseIsoDate(endIso).getTime() - parseIsoDate(startIso).getTime();
  return Math.round(millis / 86_400_000);
}

/** Whole months between two ISO dates, used for the certificate term. */
export function monthsBetween(startIso: string, endIso: string): number {
  return Math.max(1, Math.round(daysBetween(startIso, endIso) / 30.4375));
}
