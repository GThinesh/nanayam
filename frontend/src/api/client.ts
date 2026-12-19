import type {
  Account,
  AccountStatus,
  AccountType,
  Category,
  CategoryKind,
  Currency,
  ExchangeRate,
  Organisation,
  RecurringTemplate,
  Transaction,
  TransactionType,
} from "../types";

export const API_BASE_URL = (import.meta.env.VITE_API_BASE ?? "").replace(
  /\/+$/,
  "",
);

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/** AuthProvider registers here so an expired session drops it to anonymous. */
export function onUnauthorized(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions {
  method?: string;
  headers?: HeadersInit;
  signal?: AbortSignal;
  body?: unknown;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has("Accept")) requestHeaders.set("Accept", "application/json");
  if (body !== undefined && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    ...rest,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    if (response.status === 401) unauthorizedHandler?.();
    let message = `Request failed with status ${response.status}`;
    try {
      const payload = (await response.json()) as { message?: string; error?: string };
      message = payload.message ?? payload.error ?? message;
    } catch {
      /* the body was not JSON; keep the status message */
    }
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

type QueryValue = string | number | boolean | undefined;

function queryString(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

export interface AuthStatus {
  setupComplete: boolean;
}

export interface Me {
  setupComplete: boolean;
  defaultDisplayCurrency: Currency;
}

export interface LoginResult {
  expiresAt: string;
}

export interface MessageResult {
  message: string;
}

export interface BalanceResponse {
  accountId: string;
  asOf: string;
  currency: Currency;
  balance: number;
  negative: boolean;
}

/** The account document the backend returns; UI-only fields are absent. */
export type AccountRecord = Omit<
  Account,
  "balance" | "shortName" | "subtitle" | "typeLabel" | "statusLabel" | "maturityLabel"
>;

export interface DepositInput {
  startDate: string;
  endDate: string;
  grossInterest: number;
  taxRate: number;
  linkedAccountId: string;
  rolloverFromId?: string;
}

export interface InterestInput {
  startDate: string;
  annualRate: number;
  taxRate: number;
}

export interface AccountInput {
  name: string;
  organisationId?: string;
  type: AccountType;
  currency: Currency;
  openingBalance: number;
  openingDate: string;
  status?: AccountStatus;
  deposit?: DepositInput;
  interest?: InterestInput;
  notes?: string;
}

export interface TransactionQuery {
  accountId?: string;
  categoryId?: string;
  type?: TransactionType;
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
}

export interface TransactionInput {
  date: string;
  type: TransactionType;
  accountId: string;
  amount: number;
  toAccountId?: string;
  toAmount?: number;
  categoryId?: string;
  originalAmount?: number;
  originalCurrency?: Currency;
  originalRate?: number;
  description?: string;
  tags?: string[];
}

export interface CategoryInput {
  name: string;
  kind: CategoryKind;
  parentId?: string;
  archived?: boolean;
  sortOrder?: number;
}

export interface OrganisationInput {
  name: string;
  country?: string;
  archived?: boolean;
}

export interface RecurringTemplateInput {
  name: string;
  type: Exclude<TransactionType, "ADJUSTMENT">;
  accountId: string;
  toAccountId?: string;
  amount: number;
  categoryId?: string;
  cadence: RecurringTemplate["cadence"];
  intervalMonths?: number;
  startDate: string;
  endDate?: string;
  dayOfMonth?: number;
  active?: boolean;
}

/** The recurring template document the backend returns; it carries no currency. */
export type RecurringTemplateRecord = Omit<RecurringTemplate, "id" | "currency"> & {
  id: string;
};

export interface ExchangeRateQuery {
  from?: string;
  to?: string;
}

export interface ManualRateInput {
  sek: number;
  lkr: number;
}

export interface NetWorthPoint {
  date: string;
  value: number;
}

export interface NetWorthSeries {
  currency: Currency;
  range: string;
  points: NetWorthPoint[];
}

export interface NetWorthQuery {
  currency?: Currency;
  range?: string;
  asOf?: string;
}

export interface CashFlowQuery {
  currency?: Currency;
  from?: string;
  to?: string;
}

export interface CashFlowRow {
  month: string;
  categoryId: string;
  categoryName: string;
  kind: CategoryKind;
  amount: number;
}

export interface DepositQuery {
  asOf?: string;
}

export interface DepositScheduleRow {
  accountId: string;
  accountName: string;
  currency: Currency;
  principal: number;
  grossInterest: number;
  taxAmount: number;
  netInterest: number;
  impliedAnnualRate: number;
  startDate: string;
  endDate: string;
  progress: number;
  accruedNetInterest: number;
  balance: number;
  status: string;
  linkedAccountId: string;
  linkedAccountName: string;
  matured: boolean;
}

export interface ProjectionQuery {
  from?: string;
  to?: string;
}

export interface ProjectionRow {
  date: string;
  templateId: string;
  name: string;
  type: TransactionType;
  amount: number;
  currency: Currency;
  accountId: string;
  categoryId: string | null;
  toAccountId: string | null;
}

export interface IncomeEvent {
  date: string;
  source: "FD_INTEREST" | "RECURRING_INCOME";
  sourceId: string;
  label: string;
  certainty: "CONTRACTED" | "SCHEDULED" | "ESTIMATED";
  nativeCurrency: Currency;
  nativeAmount: number;
  amount: number;
}

export interface IncomeMonth {
  month: string;
  fdInterest: number;
  moneyMarketInterest: number;
  recurringIncome: number;
}

export interface IncomeProjection {
  currency: Currency;
  from: string;
  to: string;
  events: IncomeEvent[];
  cashIn: IncomeMonth[];
  accrual: IncomeMonth[];
}

export interface IncomeQuery {
  currency?: Currency;
  from?: string;
  to?: string;
}

export interface AttributionComponent {
  key: string;
  label: string;
  amount: number;
  kind: "total" | "positive" | "negative" | "signed";
}

export interface NetWorthAttribution {
  currency: Currency;
  from: string;
  to: string;
  opening: number;
  closing: number;
  components: AttributionComponent[];
}

export interface AttributionQuery {
  currency?: Currency;
  from?: string;
  to?: string;
}

export interface GenerationResult {
  generated: number;
}

export interface ConvertResult {
  amount: number;
  from: Currency;
  to: Currency;
  date: string;
  converted: number;
}

export interface SettingsRecord {
  defaultDisplayCurrency: Currency;
  displayCurrency: Currency;
  currencies: Currency[];
}

export interface SettingsInput {
  defaultDisplayCurrency?: Currency;
  displayCurrency?: Currency;
}

export interface AuditEventRecord {
  id: string;
  at: string;
  entityType: "ACCOUNT" | "TRANSACTION" | "CATEGORY" | "TEMPLATE";
  entityId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "MATURE";
  changes?: Array<Record<string, unknown>>;
}

export const api = {
  health: (signal?: AbortSignal) => request<{ status: string }>("/api/health", { signal }),

  auth: {
    status: (signal?: AbortSignal) =>
      request<AuthStatus>("/api/auth/status", { signal }),
    setup: (password: string) =>
      request<LoginResult>("/api/auth/setup", { method: "POST", body: { password } }),
    login: (password: string) =>
      request<LoginResult>("/api/auth/login", { method: "POST", body: { password } }),
    logout: () => request<MessageResult>("/api/auth/logout", { method: "POST" }),
    me: (signal?: AbortSignal) => request<Me>("/api/auth/me", { signal }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<MessageResult>("/api/auth/change-password", {
        method: "POST",
        body: { currentPassword, newPassword },
      }),
  },

  accounts: {
    list: (
      status?: AccountStatus,
      type?: AccountType,
      currency?: Currency,
      signal?: AbortSignal,
    ) =>
      request<AccountRecord[]>(
        `/api/accounts${queryString({ status, type, currency })}`,
        { signal },
      ),
    get: (id: string, signal?: AbortSignal) =>
      request<AccountRecord>(`/api/accounts/${encodeURIComponent(id)}`, { signal }),
    create: (input: AccountInput) =>
      request<AccountRecord>("/api/accounts", { method: "POST", body: input }),
    update: (id: string, input: AccountInput) =>
      request<AccountRecord>(`/api/accounts/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: input,
      }),
    remove: (id: string) =>
      request<void>(`/api/accounts/${encodeURIComponent(id)}`, { method: "DELETE" }),
    balance: (id: string, asOf?: string, signal?: AbortSignal) =>
      request<BalanceResponse>(
        `/api/accounts/${encodeURIComponent(id)}/balance${queryString({ asOf })}`,
        { signal },
      ),
  },

  transactions: {
    list: (params: TransactionQuery = {}, signal?: AbortSignal) =>
      request<Transaction[]>(`/api/transactions${queryString({ ...params })}`, { signal }),
    get: (id: string, signal?: AbortSignal) =>
      request<Transaction>(`/api/transactions/${encodeURIComponent(id)}`, { signal }),
    create: (input: TransactionInput) =>
      request<Transaction>("/api/transactions", { method: "POST", body: input }),
    update: (id: string, input: TransactionInput) =>
      request<Transaction>(`/api/transactions/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: input,
      }),
    remove: (id: string) =>
      request<void>(`/api/transactions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },

  categories: {
    list: (includeArchived = false, signal?: AbortSignal) =>
      request<Category[]>(
        `/api/categories${queryString({
          includeArchived: includeArchived ? true : undefined,
        })}`,
        { signal },
      ),
    create: (input: CategoryInput) =>
      request<Category>("/api/categories", { method: "POST", body: input }),
    update: (id: string, input: CategoryInput) =>
      request<Category>(`/api/categories/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: input,
      }),
    remove: (id: string) =>
      request<void>(`/api/categories/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },

  organisations: {
    list: (includeArchived = false, signal?: AbortSignal) =>
      request<Organisation[]>(
        `/api/organisations${queryString({
          includeArchived: includeArchived ? true : undefined,
        })}`,
        { signal },
      ),
    create: (input: OrganisationInput) =>
      request<Organisation>("/api/organisations", { method: "POST", body: input }),
    update: (id: string, input: OrganisationInput) =>
      request<Organisation>(`/api/organisations/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: input,
      }),
    remove: (id: string) =>
      request<void>(`/api/organisations/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },

  recurringTemplates: {
    list: (signal?: AbortSignal) =>
      request<RecurringTemplateRecord[]>("/api/recurring-templates", { signal }),
    create: (input: RecurringTemplateInput) =>
      request<RecurringTemplateRecord>("/api/recurring-templates", {
        method: "POST",
        body: input,
      }),
    update: (id: string, input: RecurringTemplateInput) =>
      request<RecurringTemplateRecord>(
        `/api/recurring-templates/${encodeURIComponent(id)}`,
        { method: "PUT", body: input },
      ),
    remove: (id: string) =>
      request<void>(`/api/recurring-templates/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    generate: (asOf?: string) =>
      request<GenerationResult>(
        `/api/recurring-templates/generate${queryString({ asOf })}`,
        { method: "POST" },
      ),
    projection: (params: ProjectionQuery = {}, signal?: AbortSignal) =>
      request<ProjectionRow[]>(
        `/api/recurring-templates/projection${queryString({ ...params })}`,
        { signal },
      ),
  },

  exchangeRates: {
    list: (params: ExchangeRateQuery = {}, signal?: AbortSignal) =>
      request<ExchangeRate[]>(`/api/exchange-rates${queryString({ ...params })}`, { signal }),
    at: (date: string, signal?: AbortSignal) =>
      request<ExchangeRate>(`/api/exchange-rates/${encodeURIComponent(date)}`, { signal }),
    set: (date: string, body: ManualRateInput) =>
      request<ExchangeRate>(`/api/exchange-rates/${encodeURIComponent(date)}`, {
        method: "PUT",
        body,
      }),
    refresh: () =>
      request<GenerationResult>("/api/exchange-rates/refresh", { method: "POST" }),
    backfill: (params: ExchangeRateQuery = {}) =>
      request<GenerationResult>(
        `/api/exchange-rates/backfill${queryString({ ...params })}`,
        { method: "POST" },
      ),
    convert: (from: Currency, to: Currency, amount: number, date?: string) =>
      request<ConvertResult>(
        `/api/exchange-rates/convert${queryString({ amount, from, to, date })}`,
      ),
  },

  reports: {
    netWorth: (params: NetWorthQuery = {}, signal?: AbortSignal) =>
      request<NetWorthSeries>(`/api/reports/net-worth${queryString({ ...params })}`, {
        signal,
      }),
    cashFlow: (params: CashFlowQuery = {}, signal?: AbortSignal) =>
      request<CashFlowRow[]>(`/api/reports/cash-flow${queryString({ ...params })}`, {
        signal,
      }),
    deposits: (params: DepositQuery = {}, signal?: AbortSignal) =>
      request<DepositScheduleRow[]>(`/api/reports/deposits${queryString({ ...params })}`, {
        signal,
      }),
    income: (params: IncomeQuery = {}, signal?: AbortSignal) =>
      request<IncomeProjection>(`/api/reports/income${queryString({ ...params })}`, {
        signal,
      }),
    attribution: (params: AttributionQuery = {}, signal?: AbortSignal) =>
      request<NetWorthAttribution>(`/api/reports/attribution${queryString({ ...params })}`, {
        signal,
      }),
  },

  settings: {
    get: (signal?: AbortSignal) => request<SettingsRecord>("/api/settings", { signal }),
    update: (input: SettingsInput) =>
      request<SettingsRecord>("/api/settings", { method: "PUT", body: input }),
    addCurrency: (currency: string) =>
      request<SettingsRecord>("/api/settings/currencies", {
        method: "POST",
        body: { currency },
      }),
    removeCurrency: (currency: string) =>
      request<SettingsRecord>(`/api/settings/currencies/${encodeURIComponent(currency)}`, {
        method: "DELETE",
      }),
  },

  auditEvents: {
    list: (limit = 100, signal?: AbortSignal) =>
      request<AuditEventRecord[]>(`/api/audit-events${queryString({ limit })}`, { signal }),
  },

  export: {
    jsonUrl: () => `${API_BASE_URL}/api/export/json`,
    transactionsCsvUrl: () => `${API_BASE_URL}/api/export/transactions.csv`,
  },
};
