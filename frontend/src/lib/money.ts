import type { AccountStatus, AccountType, Currency } from "../types";

/**
 * Sample today's rates, expressed as units per 1 USD. Cross rates derive
 * through USD so the rest of the app never stores a derived pair.
 */
export const RATES_PER_USD: Record<string, number> = {
  USD: 1,
  SEK: 10.35,
  LKR: 332.9,
};

export const SEK_LKR = RATES_PER_USD.LKR / RATES_PER_USD.SEK;

export function convert(amount: number, from: Currency, to: Currency): number {
  if (from === to) return amount;
  const fromRate = RATES_PER_USD[from];
  const toRate = RATES_PER_USD[to];
  if (!fromRate || !toRate) return amount;
  return (amount / fromRate) * toRate;
}

export function sekTo(amountSek: number, currency: Currency): number {
  return convert(amountSek, "SEK", currency);
}

export function toSek(amount: number, currency: Currency): number {
  return convert(amount, currency, "SEK");
}

const formatters = new Map<number, Intl.NumberFormat>();

function formatterFor(decimals: number): Intl.NumberFormat {
  const cached = formatters.get(decimals);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  formatters.set(decimals, formatter);
  return formatter;
}

export function formatNumber(amount: number, decimals = 2): string {
  return formatterFor(decimals).format(amount);
}

/** "181,962 kr", "$17,581.35", "LKR 5,852,674.00" */
export function formatCurrency(amount: number, currency: Currency, decimals = 2): string {
  const value = formatNumber(amount, decimals);
  if (currency === "SEK") return `${value} kr`;
  if (currency === "USD") return `$${value}`;
  return `${currency} ${value}`;
}

/** "SEK 84,320.00" as used by the accounts table and certificate. */
export function formatNative(amount: number, currency: Currency, decimals = 2): string {
  return `${currency} ${formatNumber(amount, decimals)}`;
}

/** "−482.35 SEK", "+42,500.00 SEK" as used by the ledger. */
export function formatSigned(amount: number, currency: Currency, decimals = 2): string {
  const sign = amount < 0 ? "−" : "+";
  return `${sign}${formatNumber(Math.abs(amount), decimals)} ${currency}`;
}

export function formatShort(amount: number): string {
  const absolute = Math.abs(amount);
  if (absolute >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M`;
  if (absolute >= 1_000) return `${Math.round(amount / 1_000)}k`;
  return String(Math.round(amount));
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  SAVINGS: "Savings",
  CHECKING: "Checking",
  MONEY_MARKET: "Money market",
  FIXED_DEPOSIT: "Fixed deposit",
};

const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  ACTIVE: "Active",
  CLOSED: "Closed",
  ARCHIVED: "Archived",
};

export function accountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPE_LABELS[type];
}

export function accountStatusLabel(status: AccountStatus): string {
  return ACCOUNT_STATUS_LABELS[status];
}
