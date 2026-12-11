import type {
  AccountRecord,
  CashFlowRow,
  DepositScheduleRow,
  IncomeProjection,
} from "../api/client";
import type { CategoryKind, Currency } from "../types";

/** A flat row any Perspective pivot can ingest. */
export interface DatasetRow {
  [column: string]: string | number;
}

/** One row of the cash-flow source: a month's total for one category. */
export interface PivotRow extends DatasetRow {
  month: string;
  year: string;
  category: string;
  categoryId: string;
  kind: CategoryKind;
  amount: number;
}

export type PivotDataset = "cash" | "forecast" | "deposits" | "wealth";

export const PIVOT_DATASETS: readonly { value: PivotDataset; label: string }[] = [
  { value: "cash", label: "Cash flow" },
  { value: "forecast", label: "Expected income" },
  { value: "deposits", label: "Deposits" },
  { value: "wealth", label: "Wealth" },
];

export type PivotConverter = (amount: number, from: Currency, to: Currency) => number;

const SOURCE_LABELS: Record<string, string> = {
  FD_INTEREST: "FD interest",
  RECURRING_INCOME: "Recurring income",
};

const TYPE_LABELS: Record<string, string> = {
  SAVINGS: "Savings",
  CHECKING: "Checking",
  MONEY_MARKET: "Money market",
  FIXED_DEPOSIT: "Fixed deposit",
};

/**
 * Flattens the server-side cash-flow report into pivot rows. Pure and
 * immutable; the input order is preserved.
 */
export function buildPivotRows(rows: readonly CashFlowRow[]): PivotRow[] {
  return rows.map((row) => ({
    month: row.month,
    year: row.month.slice(0, 4),
    category: row.categoryName,
    categoryId: row.categoryId,
    kind: row.kind,
    amount: row.amount,
  }));
}

/** Expected income events, already converted to the display currency. */
export function buildForecastRows(projection: IncomeProjection | undefined): DatasetRow[] {
  if (!projection) return [];
  return projection.events.map((event) => ({
    month: event.date.slice(0, 7),
    year: event.date.slice(0, 4),
    source: SOURCE_LABELS[event.source] ?? event.source,
    label: event.label,
    certainty: event.certainty.toLowerCase(),
    amount: event.amount,
  }));
}

/** One row per deposit, amounts converted to the display currency. */
export function buildDepositRows(
  deposits: readonly DepositScheduleRow[],
  convert: PivotConverter,
  currency: Currency,
): DatasetRow[] {
  return deposits.map((deposit) => ({
    account: deposit.accountName,
    status: deposit.matured ? "Matured" : "Active",
    nativeCurrency: deposit.currency,
    principal: convert(deposit.principal, deposit.currency, currency),
    netInterest: convert(deposit.netInterest, deposit.currency, currency),
    balance: convert(deposit.balance, deposit.currency, currency),
  }));
}

/** One row per account balance, converted to the display currency. */
export function buildWealthRows(
  accounts: readonly AccountRecord[],
  balances: Readonly<Record<string, number>>,
  convert: PivotConverter,
  currency: Currency,
): DatasetRow[] {
  return accounts.map((account) => ({
    account: account.name,
    type: TYPE_LABELS[account.type] ?? account.type,
    nativeCurrency: account.currency,
    balance: convert(balances[account.id] ?? 0, account.currency, currency),
  }));
}

export const PIVOT_AGGREGATES = { amount: "sum" } as const;

/** The default layout: categories down the side, months across the top. */
export const DEFAULT_PIVOT_GROUPS = ["category"] as const;
export const DEFAULT_PIVOT_SPLITS = ["month"] as const;

export type PivotPlugin = "Datagrid" | "Y Bar" | "Y Line" | "Sunburst";

export const PIVOT_PLUGINS: readonly { value: PivotPlugin; label: string }[] = [
  { value: "Datagrid", label: "Table" },
  { value: "Y Bar", label: "Columns" },
  { value: "Y Line", label: "Lines" },
  { value: "Sunburst", label: "Pie" },
];

export type PivotKind = "EXPENSE" | "INCOME";

export const PIVOT_COLUMNS: Record<PivotDataset, readonly string[]> = {
  cash: ["month", "year", "category", "kind", "amount"],
  forecast: ["month", "year", "source", "label", "certainty", "amount"],
  deposits: ["account", "status", "nativeCurrency", "principal", "netInterest", "balance"],
  wealth: ["account", "type", "nativeCurrency", "balance"],
};

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Serialises pivot rows to a spreadsheet-friendly CSV document. Columns
 * default to the cash-flow schema.
 */
export function pivotCsv(
  rows: readonly DatasetRow[],
  columns: readonly string[] = PIVOT_COLUMNS.cash,
): string {
  const header = columns.join(",");
  const lines = rows.map((row) => columns.map((column) => csvCell(row[column] ?? "")).join(","));
  return [header, ...lines].join("\r\n");
}

export function pivotCsvFilename(
  dataset: PivotDataset,
  currency: string,
  today: string,
): string {
  return `nanayam-${dataset}-pivot-${currency}-${today}.csv`;
}
