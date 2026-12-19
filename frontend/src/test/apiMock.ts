import { vi } from "vitest";
import type {
  AccountInput,
  AccountRecord,
  AttributionQuery,
  AuditEventRecord,
  AuthStatus,
  BalanceResponse,
  CashFlowQuery,
  CashFlowRow,
  CategoryInput,
  DepositQuery,
  DepositScheduleRow,
  GenerationResult,
  IncomeProjection,
  IncomeQuery,
  LoginResult,  Me,
  MessageResult,
  NetWorthQuery,
  NetWorthSeries,
  NetWorthAttribution,
  OrganisationInput,
  ProjectionQuery,
  ProjectionRow,
  RecurringTemplateInput,
  RecurringTemplateRecord,
  SettingsInput,
  SettingsRecord,
  TransactionInput,
  TransactionQuery,
} from "../api/client";
import type {
  AccountStatus,
  AccountType,
  Category,
  Currency,
  ExchangeRate,
  Organisation,
  Transaction,
} from "../types";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const onUnauthorized = vi.fn<(handler: (() => void) | null) => void>();

const defaultMe: Me = { setupComplete: true, defaultDisplayCurrency: "SEK" };

const DEFAULT_ORGANISATIONS: Organisation[] = [
  { id: "swedbank-org", name: "Swedbank", country: "SE", archived: false },
  { id: "commercial-org", name: "Commercial Bank", country: "LK", archived: false },
  { id: "wise-org", name: "Wise", country: "GB", archived: false },
  { id: "wallet-org", name: "Wallet", archived: false },
];

function organisationName(id?: string): string | undefined {
  return DEFAULT_ORGANISATIONS.find((organisation) => organisation.id === id)?.name;
}

const DEFAULT_ACCOUNTS: AccountRecord[] = [
  {
    id: "swedbank",
    name: "Swedbank Everyday",
    organisationId: "swedbank-org",
    organisationName: "Swedbank",
    type: "SAVINGS",
    currency: "SEK",
    openingBalance: 30000,
    openingDate: "2024-01-01",
    status: "ACTIVE",
    notes: "Day-to-day account.",
  },
  {
    id: "commercial",
    name: "Commercial Bank Savings",
    organisationId: "commercial-org",
    organisationName: "Commercial Bank",
    type: "SAVINGS",
    currency: "LKR",
    openingBalance: 150000,
    openingDate: "2024-03-15",
    status: "ACTIVE",
    notes: "Linked to the fixed deposit.",
  },
  {
    id: "commercial-fd",
    name: "Commercial Bank Fixed Deposit",
    organisationId: "commercial-org",
    organisationName: "Commercial Bank",
    type: "FIXED_DEPOSIT",
    currency: "LKR",
    openingBalance: 1250000,
    openingDate: "2026-01-01",
    status: "ACTIVE",
    deposit: {
      principal: 1250000,
      startDate: "2026-01-01",
      endDate: "2027-01-01",
      grossInterest: 71875,
      taxRate: 0.05,
      taxAmount: 3593.75,
      netInterest: 68281.25,
      impliedAnnualRate: 0.115,
      linkedAccountId: "commercial",
    },
  },
  {
    id: "wise",
    name: "Wise USD",
    organisationId: "wise-org",
    organisationName: "Wise",
    type: "SAVINGS",
    currency: "USD",
    openingBalance: 800,
    openingDate: "2025-02-10",
    status: "ACTIVE",
    notes: "USD savings.",
  },
  {
    id: "cash",
    name: "Cash",
    organisationId: "wallet-org",
    organisationName: "Wallet",
    type: "CHECKING",
    currency: "SEK",
    openingBalance: 0,
    openingDate: "2024-01-01",
    status: "ACTIVE",
    notes: "Physical cash.",
  },
];

const DEFAULT_BALANCES: Record<string, number> = {
  swedbank: 84320,
  commercial: 412000,
  "commercial-fd": 1286983.16,
  wise: 4210.55,
  cash: 1240,
};

const DEFAULT_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-001",
    date: "2026-12-08",
    type: "INCOME",
    source: "RECURRING",
    accountId: "swedbank",
    amount: 42500,
    currency: "SEK",
    categoryId: "salary",
    description: "Salary",
    tags: [],
  },
  {
    id: "tx-002",
    date: "2026-12-05",
    type: "TRANSFER",
    source: "MANUAL",
    accountId: "swedbank",
    amount: 5000,
    currency: "SEK",
    toAccountId: "commercial",
    toAmount: 165000,
    toCurrency: "LKR",
    impliedRate: 33,
    description: "Transfer to Commercial Bank Savings",
    tags: [],
  },
  {
    id: "tx-003",
    date: "2026-12-03",
    type: "EXPENSE",
    source: "MANUAL",
    accountId: "swedbank",
    amount: 482.35,
    currency: "SEK",
    categoryId: "groceries",
    description: "ICA Nära",
    tags: ["weekly"],
  },
];

const DEFAULT_CATEGORIES: Category[] = [
  {
    id: "housing",
    name: "Housing",
    kind: "EXPENSE",
    archived: false,
    sortOrder: 10,
  },
  {
    id: "groceries",
    name: "Groceries",
    kind: "EXPENSE",
    archived: false,
    sortOrder: 20,
  },
  {
    id: "transport",
    name: "Transport",
    kind: "EXPENSE",
    archived: false,
    sortOrder: 30,
  },
  {
    id: "salary",
    name: "Salary",
    kind: "INCOME",
    archived: false,
    sortOrder: 40,
  },
  {
    id: "transfers",
    name: "Transfers",
    kind: "TRANSFER",
    archived: false,
    sortOrder: 50,
  },
  {
    id: "crypto",
    name: "Crypto",
    kind: "EXPENSE",
    archived: true,
    sortOrder: 60,
  },
];

const DEFAULT_RATES: ExchangeRate[] = [
  {
    id: "2026-12-09",
    date: "2026-12-09",
    base: "USD",
    rates: { SEK: 10.35, LKR: 332.9 },
    source: "FRANKFURTER",
    fetchedAt: "2026-12-09T07:00:00Z",
  },
  {
    id: "2026-12-10",
    date: "2026-12-10",
    base: "USD",
    rates: { SEK: 10.35, LKR: 332.9 },
    source: "FRANKFURTER",
    fetchedAt: "2026-12-10T07:00:00Z",
  },
];

const DEFAULT_CASHFLOW: CashFlowRow[] = [
  { month: "2026-07", categoryId: "salary", categoryName: "Salary", kind: "INCOME", amount: 42500 },
  { month: "2026-07", categoryId: "housing", categoryName: "Housing", kind: "EXPENSE", amount: 21450 },
  { month: "2026-08", categoryId: "salary", categoryName: "Salary", kind: "INCOME", amount: 42500 },
  { month: "2026-08", categoryId: "housing", categoryName: "Housing", kind: "EXPENSE", amount: 19830 },
  { month: "2026-09", categoryId: "salary", categoryName: "Salary", kind: "INCOME", amount: 42500 },
  { month: "2026-09", categoryId: "housing", categoryName: "Housing", kind: "EXPENSE", amount: 17600 },
  { month: "2026-10", categoryId: "salary", categoryName: "Salary", kind: "INCOME", amount: 42500 },
  { month: "2026-10", categoryId: "housing", categoryName: "Housing", kind: "EXPENSE", amount: 22140 },
  { month: "2026-11", categoryId: "salary", categoryName: "Salary", kind: "INCOME", amount: 42500 },
  { month: "2026-11", categoryId: "housing", categoryName: "Housing", kind: "EXPENSE", amount: 18290 },
  { month: "2026-12", categoryId: "salary", categoryName: "Salary", kind: "INCOME", amount: 42500 },
  { month: "2026-12", categoryId: "housing", categoryName: "Housing", kind: "EXPENSE", amount: 14327 },
];

const DEFAULT_PROJECTION: ProjectionRow[] = [
  {
    date: "2026-12-25",
    templateId: "tpl-salary",
    name: "Salary",
    type: "INCOME",
    amount: 42500,
    currency: "SEK",
    accountId: "swedbank",
    categoryId: "salary",
    toAccountId: null,
  },
  {
    date: "2026-12-31",
    templateId: "tpl-rent",
    name: "Rent",
    type: "EXPENSE",
    amount: 9850,
    currency: "SEK",
    accountId: "swedbank",
    categoryId: "housing",
    toAccountId: null,
  },
  {
    date: "2027-01-15",
    templateId: "tpl-wise",
    name: "Transfer to Wise",
    type: "TRANSFER",
    amount: 3000,
    currency: "SEK",
    accountId: "swedbank",
    categoryId: null,
    toAccountId: "wise",
  },
  {
    date: "2027-03-01",
    templateId: "tpl-deposit",
    name: "Deposit matures",
    type: "TRANSFER",
    amount: 1318281,
    currency: "LKR",
    accountId: "commercial-fd",
    categoryId: null,
    toAccountId: "commercial",
  },
];

const DEFAULT_RECURRING_TEMPLATES: RecurringTemplateRecord[] = [
  {
    id: "tpl-salary",
    name: "Salary",
    type: "INCOME",
    accountId: "swedbank",
    amount: 42500,
    categoryId: "salary",
    cadence: "MONTHLY",
    intervalMonths: 1,
    startDate: "2026-01-25",
    dayOfMonth: 25,
    active: true,
  },
  {
    id: "tpl-rent",
    name: "Rent",
    type: "EXPENSE",
    accountId: "swedbank",
    amount: 9850,
    categoryId: "housing",
    cadence: "MONTHLY",
    intervalMonths: 1,
    startDate: "2026-01-01",
    endDate: "2027-12-31",
    dayOfMonth: 1,
    active: true,
  },
  {
    id: "tpl-cash",
    name: "Cash top-up",
    type: "TRANSFER",
    accountId: "swedbank",
    toAccountId: "cash",
    amount: 3000,
    cadence: "EVERY_N_MONTHS",
    intervalMonths: 2,
    startDate: "2026-01-15",
    dayOfMonth: 15,
    active: false,
  },
];

function intervalFor(
  cadence: RecurringTemplateInput["cadence"],
  intervalMonths?: number,
): number {
  if (cadence === "MONTHLY") return 1;
  if (cadence === "QUARTERLY") return 3;
  if (cadence === "YEARLY") return 12;
  return intervalMonths ?? 1;
}

function templateRecord(
  id: string,
  input: RecurringTemplateInput,
): RecurringTemplateRecord {
  return {
    id,
    name: input.name,
    type: input.type,
    accountId: input.accountId,
    toAccountId: input.toAccountId,
    amount: input.amount,
    categoryId: input.categoryId,
    cadence: input.cadence,
    intervalMonths: intervalFor(input.cadence, input.intervalMonths),
    startDate: input.startDate,
    endDate: input.endDate,
    dayOfMonth:
      input.dayOfMonth ?? Number(input.startDate.slice(8, 10)),
    active: input.active ?? true,
  };
}

const DEFAULT_DEPOSITS: DepositScheduleRow[] = [
  {
    accountId: "commercial-fd",
    accountName: "Commercial Bank Fixed Deposit",
    currency: "LKR",
    principal: 1250000,
    grossInterest: 71875,
    taxAmount: 3593.75,
    netInterest: 68281.25,
    impliedAnnualRate: 0.115,
    startDate: "2026-01-01",
    endDate: "2027-01-01",
    progress: 0.94,
    accruedNetInterest: 64184.38,
    balance: 1314184.38,
    status: "ACTIVE",
    linkedAccountId: "commercial",
    linkedAccountName: "Commercial Bank Savings",
    matured: false,
  },
];

const DEFAULT_INCOME = (
  currency: Currency,
  from: string,
  to: string,
): IncomeProjection => ({
  currency,
  from,
  to,
  events: [
    {
      date: "2027-01-25",
      source: "RECURRING_INCOME",
      sourceId: "tpl-salary",
      label: "Salary",
      certainty: "SCHEDULED",
      nativeCurrency: "SEK",
      nativeAmount: 42500,
      amount: 42500,
    },
    {
      date: "2027-02-15",
      source: "FD_INTEREST",
      sourceId: "commercial-fd",
      label: "Commercial Bank Fixed Deposit",
      certainty: "CONTRACTED",
      nativeCurrency: "LKR",
      nativeAmount: 68281.25,
      amount: 2050,
    },
  ],
  cashIn: [
    { month: "2026-12", fdInterest: 0, moneyMarketInterest: 0, recurringIncome: 0 },
    { month: "2027-01", fdInterest: 0, moneyMarketInterest: 0, recurringIncome: 42500 },
    { month: "2027-02", fdInterest: 2050, moneyMarketInterest: 0, recurringIncome: 0 },
  ],
  accrual: [
    { month: "2026-12", fdInterest: 500, moneyMarketInterest: 120, recurringIncome: 0 },
    { month: "2027-01", fdInterest: 600, moneyMarketInterest: 130, recurringIncome: 0 },
    { month: "2027-02", fdInterest: 700, moneyMarketInterest: 140, recurringIncome: 0 },
  ],
});

const DEFAULT_ATTRIBUTION = (
  currency: Currency,
  from: string,
  to: string,
): NetWorthAttribution => ({
  currency,
  from,
  to,
  opening: 180000,
  closing: 196000,
  components: [
    { key: "opening", label: "Opening net worth", amount: 180000, kind: "total" },
    { key: "income", label: "Income", amount: 42500, kind: "positive" },
    { key: "interest", label: "Interest", amount: 2050, kind: "positive" },
    { key: "expenses", label: "Expenses", amount: -22000, kind: "negative" },
    { key: "moneyMarket", label: "Money-market accrual", amount: 0, kind: "positive" },
    { key: "adjustments", label: "Adjustments", amount: 0, kind: "signed" },
    { key: "newAccounts", label: "New accounts", amount: 0, kind: "positive" },
    { key: "fx", label: "FX and other", amount: -6550, kind: "signed" },
    { key: "closing", label: "Closing net worth", amount: 196000, kind: "total" },
  ],
});

function cashflowForCurrency(currency: Currency): CashFlowRow[] {
  const factor = currency === "USD" ? 1 / 10.35 : currency === "LKR" ? 332.9 / 10.35 : 1;
  return DEFAULT_CASHFLOW.map((row) => ({
    ...row,
    amount: Math.round(row.amount * factor),
  }));
}

export const api = {
  auth: {
    status: vi.fn<() => Promise<AuthStatus>>(async () => ({ setupComplete: true })),
    setup: vi.fn<(password: string) => Promise<LoginResult>>(async () => ({
      expiresAt: "2027-01-01T00:00:00Z",
    })),
    login: vi.fn<(password: string) => Promise<LoginResult>>(async () => ({
      expiresAt: "2027-01-01T00:00:00Z",
    })),
    logout: vi.fn<() => Promise<MessageResult>>(async () => ({ message: "Logged out" })),
    me: vi.fn<() => Promise<Me>>(async () => defaultMe),
    changePassword: vi.fn<(currentPassword: string, newPassword: string) => Promise<MessageResult>>(
      async () => ({ message: "Password changed" }),
    ),
  },

  accounts: {
    list: vi.fn<
      (
        status?: AccountStatus,
        type?: AccountType,
        currency?: Currency,
        signal?: AbortSignal,
      ) => Promise<AccountRecord[]>
    >(async () => DEFAULT_ACCOUNTS),
    get: vi.fn<(id: string) => Promise<AccountRecord>>(async (id) => {
      const account = DEFAULT_ACCOUNTS.find((entry) => entry.id === id);
      if (!account) throw new ApiError(404, "Account not found");
      return account;
    }),
    create: vi.fn<(input: AccountInput) => Promise<AccountRecord>>(async (input) => ({
      id: "account-new",
      name: input.name,
      organisationId: input.organisationId,
      organisationName: organisationName(input.organisationId),
      type: input.type,
      currency: input.currency,
      openingBalance: input.openingBalance,
      openingDate: input.openingDate,
      status: input.status ?? "ACTIVE",
      notes: input.notes,
    })),
    update: vi.fn<(id: string, input: AccountInput) => Promise<AccountRecord>>(
      async (id, input) => ({
        id,
        name: input.name,
        organisationId: input.organisationId,
        organisationName: organisationName(input.organisationId),
        type: input.type,
        currency: input.currency,
        openingBalance: input.openingBalance,
        openingDate: input.openingDate,
        status: input.status ?? "ACTIVE",
        notes: input.notes,
      }),
    ),
    remove: vi.fn<(id: string) => Promise<void>>(async () => undefined),
    balance: vi.fn<(id: string, asOf?: string) => Promise<BalanceResponse>>(async (id) => {
      const account = DEFAULT_ACCOUNTS.find((entry) => entry.id === id);
      return {
        accountId: id,
        asOf: "2026-12-10",
        currency: account?.currency ?? "SEK",
        balance: DEFAULT_BALANCES[id] ?? 0,
        negative: false,
      };
    }),
  },

  transactions: {
    list: vi.fn<(params?: TransactionQuery, signal?: AbortSignal) => Promise<Transaction[]>>(
      async (params = {}) => {
        const needle = params.q?.toLowerCase() ?? "";
        let rows = [...DEFAULT_TRANSACTIONS];
        if (params.accountId) {
          rows = rows.filter(
            (row) => row.accountId === params.accountId || row.toAccountId === params.accountId,
          );
        }
        if (params.type) rows = rows.filter((row) => row.type === params.type);
        if (needle) {
          rows = rows.filter((row) => (row.description ?? "").toLowerCase().includes(needle));
        }
        return rows.slice(0, params.limit ?? 500);
      },
    ),
    get: vi.fn<(id: string) => Promise<Transaction>>(async (id) => {
      const transaction = DEFAULT_TRANSACTIONS.find((entry) => entry.id === id);
      if (!transaction) throw new ApiError(404, "Transaction not found");
      return transaction;
    }),
    create: vi.fn<(input: TransactionInput) => Promise<Transaction>>(async (input) => {
      const account = DEFAULT_ACCOUNTS.find((entry) => entry.id === input.accountId);
      return {
        id: "tx-new",
        date: input.date,
        type: input.type,
        source: "MANUAL",
        accountId: input.accountId,
        amount: input.amount,
        currency: account?.currency ?? "SEK",
        toAccountId: input.toAccountId,
        toAmount: input.toAmount,
        categoryId: input.categoryId,
        description: input.description ?? "",
        tags: input.tags,
      };
    }),
    update: vi.fn<(id: string, input: TransactionInput) => Promise<Transaction>>(
      async (id) => {
        const transaction = DEFAULT_TRANSACTIONS.find((entry) => entry.id === id);
        if (!transaction) throw new ApiError(404, "Transaction not found");
        return transaction;
      },
    ),
    remove: vi.fn<(id: string) => Promise<void>>(async () => undefined),
  },

  categories: {
    list: vi.fn<
      (includeArchived?: boolean, signal?: AbortSignal) => Promise<Category[]>
    >(async (includeArchived = false) =>
      includeArchived
        ? DEFAULT_CATEGORIES
        : DEFAULT_CATEGORIES.filter((category) => !category.archived),
    ),
    create: vi.fn<(input: CategoryInput) => Promise<Category>>(async (input) => ({
      id: "category-new",
      name: input.name,
      kind: input.kind,
      parentId: input.parentId,
      archived: input.archived ?? false,
      sortOrder: input.sortOrder ?? 999,
    })),
    update: vi.fn<(id: string, input: CategoryInput) => Promise<Category>>(
      async (id, input) => ({
        id,
        name: input.name,
        kind: input.kind,
        parentId: input.parentId,
        archived: input.archived ?? false,
        sortOrder: input.sortOrder ?? 999,
      }),
    ),
    remove: vi.fn<(id: string) => Promise<void>>(async () => undefined),
  },

  organisations: {
    list: vi.fn<
      (includeArchived?: boolean, signal?: AbortSignal) => Promise<Organisation[]>
    >(async (includeArchived = false) =>
      includeArchived
        ? DEFAULT_ORGANISATIONS
        : DEFAULT_ORGANISATIONS.filter((organisation) => !organisation.archived),
    ),
    create: vi.fn<(input: OrganisationInput) => Promise<Organisation>>(async (input) => ({
      id: "organisation-new",
      name: input.name.trim(),
      country: input.country?.toUpperCase(),
      archived: false,
    })),
    update: vi.fn<(id: string, input: OrganisationInput) => Promise<Organisation>>(
      async (id, input) => ({
        id,
        name: input.name.trim(),
        country: input.country?.toUpperCase(),
        archived: input.archived ?? false,
      }),
    ),
    remove: vi.fn<(id: string) => Promise<void>>(async () => undefined),
  },

  recurringTemplates: {
    list: vi.fn<(signal?: AbortSignal) => Promise<RecurringTemplateRecord[]>>(
      async () => DEFAULT_RECURRING_TEMPLATES,
    ),
    create: vi.fn<
      (input: RecurringTemplateInput) => Promise<RecurringTemplateRecord>
    >(async (input) => templateRecord("tpl-new", input)),
    update: vi.fn<
      (id: string, input: RecurringTemplateInput) => Promise<RecurringTemplateRecord>
    >(async (id, input) => templateRecord(id, input)),
    remove: vi.fn<(id: string) => Promise<void>>(async () => undefined),
    generate: vi.fn<(asOf?: string) => Promise<GenerationResult>>(async () => ({ generated: 0 })),
    projection: vi.fn<
      (params?: ProjectionQuery, signal?: AbortSignal) => Promise<ProjectionRow[]>
    >(async () => DEFAULT_PROJECTION),
  },

  exchangeRates: {
    list: vi.fn<(params?: { from?: string; to?: string }, signal?: AbortSignal) => Promise<ExchangeRate[]>>(
      async () => DEFAULT_RATES,
    ),
    at: vi.fn<(date: string) => Promise<ExchangeRate>>(async (date) => {
      const rate = DEFAULT_RATES.find((entry) => entry.date === date);
      if (!rate) throw new ApiError(404, "No exchange rate for this date");
      return rate;
    }),
    set: vi.fn<(date: string, body: { rates: Record<string, number> }) => Promise<ExchangeRate>>(
      async (date, body) => ({
        id: date,
        date,
        base: "USD",
        rates: body.rates,
        source: "MANUAL",
      }),
    ),
    refresh: vi.fn<() => Promise<GenerationResult>>(async () => ({ generated: 1 })),
    backfill: vi.fn<(params?: { from?: string; to?: string }) => Promise<GenerationResult>>(
      async () => ({ generated: 10 }),
    ),
    convert: vi.fn<
      (from: Currency, to: Currency, amount: number, date?: string) => Promise<{
        amount: number;
        from: Currency;
        to: Currency;
        date: string;
        converted: number;
      }>
    >(async (from, to, amount, date) => ({
      amount,
      from,
      to,
      date: date ?? "2026-12-10",
      converted: amount,
    })),
  },

  reports: {
    netWorth: vi.fn<(params?: NetWorthQuery, signal?: AbortSignal) => Promise<NetWorthSeries>>(
      async (params = {}) => {
        const currency = params.currency ?? "SEK";
        const end =
          currency === "USD" ? 17581 : currency === "LKR" ? 5852674 : 181962;
        return {
          currency,
          range: params.range ?? "1Y",
          points: [
            { date: "2026-11-01", value: Math.round(end * 0.93) },
            { date: "2026-12-10", value: end },
          ],
        };
      },
    ),
    cashFlow: vi.fn<(params?: CashFlowQuery, signal?: AbortSignal) => Promise<CashFlowRow[]>>(
      async (params = {}) => cashflowForCurrency(params.currency ?? "SEK"),
    ),
    deposits: vi.fn<(params?: DepositQuery, signal?: AbortSignal) => Promise<DepositScheduleRow[]>>(
      async () => DEFAULT_DEPOSITS,
    ),
    income: vi.fn<(params?: IncomeQuery, signal?: AbortSignal) => Promise<IncomeProjection>>(
      async (params = {}) =>
        DEFAULT_INCOME(
          params.currency ?? "SEK",
          params.from ?? "2026-12-11",
          params.to ?? "2027-12-11",
        ),
    ),
    attribution: vi.fn<
      (params?: AttributionQuery, signal?: AbortSignal) => Promise<NetWorthAttribution>
    >(async (params = {}) =>
      DEFAULT_ATTRIBUTION(
        params.currency ?? "SEK",
        params.from ?? "2026-01-01",
        params.to ?? "2026-12-31",
      ),
    ),
  },

  settings: (() => {
    let state: SettingsRecord = {
      defaultDisplayCurrency: "SEK",
      displayCurrency: "SEK",
      currencies: ["SEK", "LKR", "USD"],
    };
    const snapshot = (): SettingsRecord => ({
      ...state,
      currencies: [...state.currencies],
    });
    return {
      get: vi.fn<() => Promise<SettingsRecord>>(async () => snapshot()),
      update: vi.fn<(input: SettingsInput) => Promise<SettingsRecord>>(async (input) => {
        if (input.defaultDisplayCurrency !== undefined) {
          state = { ...state, defaultDisplayCurrency: input.defaultDisplayCurrency };
        }
        if (input.displayCurrency !== undefined) {
          state = { ...state, displayCurrency: input.displayCurrency };
        }
        return snapshot();
      }),
      addCurrency: vi.fn<(currency: string) => Promise<SettingsRecord>>(async (currency) => {
        const code = currency.trim().toUpperCase();
        if (!state.currencies.includes(code)) {
          state = { ...state, currencies: [...state.currencies, code] };
        }
        return snapshot();
      }),
      removeCurrency: vi.fn<(currency: string) => Promise<SettingsRecord>>(async (currency) => {
        state = {
          ...state,
          currencies: state.currencies.filter((code) => code !== currency),
          displayCurrency:
            state.displayCurrency === currency
              ? state.defaultDisplayCurrency
              : state.displayCurrency,
        };
        return snapshot();
      }),
    };
  })(),

  auditEvents: {
    list: vi.fn<(limit?: number, signal?: AbortSignal) => Promise<AuditEventRecord[]>>(
      async () => [],
    ),
  },

  export: {
    jsonUrl: () => "/api/export/json",
    transactionsCsvUrl: () => "/api/export/transactions.csv",
  },

  health: vi.fn<() => Promise<{ status: string }>>(async () => ({ status: "UP" })),
};
