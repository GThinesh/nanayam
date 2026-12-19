export const DEFAULT_CURRENCIES = ["SEK", "LKR", "USD"] as const;

/** Uppercase ISO 4217 code; the supported set is stored in app settings. */
export type Currency = string;

export type AccountType = "SAVINGS" | "CHECKING" | "MONEY_MARKET" | "FIXED_DEPOSIT";
export type AccountStatus = "ACTIVE" | "CLOSED" | "ARCHIVED";

export type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER" | "ADJUSTMENT";
export type TransactionSource = "MANUAL" | "RECURRING" | "FD_MATURITY";

export type CategoryKind = "INCOME" | "EXPENSE" | "TRANSFER";
export type CategoryFilter = "all" | Lowercase<CategoryKind>;
export type TransactionTypeFilter = "all" | Lowercase<TransactionType>;

export type ChartRange = "1M" | "6M" | "1Y" | "5Y" | "All";

export interface DepositTerms {
  principal: number;
  startDate: string;
  endDate: string;
  grossInterest: number;
  taxRate: number;
  taxAmount: number;
  netInterest: number;
  impliedAnnualRate: number;
  linkedAccountId: string;
  maturityTransactionId?: string;
  rolloverFromId?: string;
}

export interface InterestTerms {
  startDate: string;
  annualRate: number;
  taxRate: number;
}

export interface Account {
  id: string;
  name: string;
  organisationId?: string;
  organisationName?: string;
  type: AccountType;
  currency: Currency;
  openingBalance: number;
  openingDate: string;
  status: AccountStatus;
  deposit?: DepositTerms;
  interest?: InterestTerms;
  notes?: string;
  balance: number;
  shortName?: string;
  subtitle?: string;
  typeLabel?: string;
  statusLabel?: string;
  maturityLabel?: string;
}

export interface Organisation {
  id: string;
  name: string;
  country?: string;
  archived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Transaction {
  id: string;
  date: string;
  type: TransactionType;
  source: TransactionSource;
  accountId: string;
  amount: number;
  currency: Currency;
  toAccountId?: string;
  toAmount?: number;
  toCurrency?: Currency;
  impliedRate?: number;
  categoryId?: string;
  description: string;
  meta?: string;
  originalAmount?: number;
  originalCurrency?: Currency;
  originalRate?: number;
  recurringTemplateId?: string;
  periodKey?: string;
  fdAccountId?: string;
  notes?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId?: string;
  archived: boolean;
  sortOrder: number;
  color?: string;
  entryCount?: number;
  amountSek?: number | null;
  description?: string;
  archivedLabel?: string;
}

export interface RecurringTemplate {
  id: string;
  name: string;
  type: Exclude<TransactionType, "ADJUSTMENT">;
  accountId: string;
  toAccountId?: string;
  amount: number;
  currency: Currency;
  categoryId?: string;
  cadence: "MONTHLY" | "QUARTERLY" | "YEARLY" | "EVERY_N_MONTHS";
  intervalMonths: number;
  startDate: string;
  endDate?: string;
  dayOfMonth: number;
  active: boolean;
}

export interface ExchangeRate {
  id: string;
  date: string;
  base: "USD";
  rates: Record<string, number>;
  sources?: Record<string, string>;
  source?: string;
  fetchedAt?: string;
}

export interface AppSettings {
  defaultDisplayCurrency: Currency;
  categoriesSeeded: boolean;
  requirePasswordOnDevice?: boolean;
  dateFormat?: "iso" | "long";
  defaultChartRange?: ChartRange;
}

export interface AuditEvent {
  id: string;
  at: string;
  entityType: "ACCOUNT" | "TRANSACTION" | "CATEGORY" | "TEMPLATE";
  entityId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "MATURE";
  changes?: Array<{ field: string; before: unknown; after: unknown }>;
}

export interface UpcomingItem {
  id: string;
  when: string;
  title: string;
  detail: string;
  amount: string;
  tone?: "pos" | "neg";
}
