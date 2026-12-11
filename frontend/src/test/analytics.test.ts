import { describe, expect, it } from "vitest";
import {
  buildDepositRows,
  buildForecastRows,
  buildPivotRows,
  buildWealthRows,
  pivotCsv,
  pivotCsvFilename,
  type PivotRow,
} from "../lib/analytics";
import type {
  AccountRecord,
  CashFlowRow,
  DepositScheduleRow,
  IncomeProjection,
} from "../api/client";
import type { Currency } from "../types";

const CASH_ROWS: CashFlowRow[] = [
  { month: "2026-01", categoryId: "cat-1", categoryName: "Groceries", kind: "EXPENSE", amount: 412.5 },
  { month: "2026-01", categoryId: "cat-2", categoryName: "Salary", kind: "INCOME", amount: 5200 },
  { month: "2026-02", categoryId: "cat-1", categoryName: "Groceries", kind: "EXPENSE", amount: 388 },
];

describe("buildPivotRows", () => {
  it("maps report rows onto the pivot schema", () => {
    expect(buildPivotRows(CASH_ROWS)).toEqual([
      {
        month: "2026-01",
        year: "2026",
        category: "Groceries",
        categoryId: "cat-1",
        kind: "EXPENSE",
        amount: 412.5,
      },
      {
        month: "2026-01",
        year: "2026",
        category: "Salary",
        categoryId: "cat-2",
        kind: "INCOME",
        amount: 5200,
      },
      {
        month: "2026-02",
        year: "2026",
        category: "Groceries",
        categoryId: "cat-1",
        kind: "EXPENSE",
        amount: 388,
      },
    ]);
  });

  it("preserves the server's order and returns an empty list for no rows", () => {
    expect(buildPivotRows([])).toEqual([]);
  });

  it("does not mutate its input", () => {
    const input = [...CASH_ROWS];
    const snapshot = JSON.parse(JSON.stringify(input));
    buildPivotRows(input);
    expect(input).toEqual(snapshot);
  });
});

describe("pivotCsv", () => {
  const rows = buildPivotRows(CASH_ROWS);

  it("writes a header even when there are no rows", () => {
    expect(pivotCsv([])).toBe("month,year,category,kind,amount");
  });

  it("serialises every row", () => {
    const lines = pivotCsv(rows).split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe("month,year,category,kind,amount");
    expect(lines[1]).toBe("2026-01,2026,Groceries,EXPENSE,412.5");
    expect(lines[2]).toBe("2026-01,2026,Salary,INCOME,5200");
  });

  it("quotes cells that contain commas or quotes", () => {
    const awkward: PivotRow = {
      month: "2026-03",
      year: "2026",
      category: 'Cafe, "corner"',
      categoryId: "cat-3",
      kind: "EXPENSE",
      amount: 12,
    };
    expect(pivotCsv([awkward]).split("\r\n")[1]).toBe(
      '2026-03,2026,"Cafe, ""corner""",EXPENSE,12',
    );
  });
});

describe("pivotCsvFilename", () => {
  it("names the export after the dataset, currency and date", () => {
    expect(pivotCsvFilename("cash", "SEK", "2026-12-11")).toBe(
      "nanayam-cash-pivot-SEK-2026-12-11.csv",
    );
    expect(pivotCsvFilename("wealth", "USD", "2026-12-11")).toBe(
      "nanayam-wealth-pivot-USD-2026-12-11.csv",
    );
  });
});

const CONVERT = (amount: number, from: Currency, to: Currency) =>
  from === to ? amount : amount * 2;

describe("buildForecastRows", () => {
  it("maps projection events onto pivoted months", () => {
    const projection: IncomeProjection = {
      currency: "SEK",
      from: "2026-01-01",
      to: "2026-12-31",
      events: [
        {
          date: "2026-03-15",
          source: "FD_INTEREST",
          sourceId: "fd-1",
          label: "Deposit maturity",
          certainty: "CONTRACTED",
          nativeCurrency: "SEK",
          nativeAmount: 1200,
          amount: 1200,
        },
      ],
      cashIn: [],
      accrual: [],
    };

    expect(buildForecastRows(projection)).toEqual([
      {
        month: "2026-03",
        year: "2026",
        source: "FD interest",
        label: "Deposit maturity",
        certainty: "contracted",
        amount: 1200,
      },
    ]);
  });

  it("returns no rows without a projection", () => {
    expect(buildForecastRows(undefined)).toEqual([]);
  });
});

describe("buildDepositRows", () => {
  it("converts principal, net interest and balance to the display currency", () => {
    const deposit: DepositScheduleRow = {
      accountId: "dep-1",
      accountName: "1Y fixed",
      currency: "SEK",
      principal: 1000,
      grossInterest: 30,
      taxAmount: 9,
      netInterest: 21,
      impliedAnnualRate: 3,
      startDate: "2026-01-01",
      endDate: "2027-01-01",
      progress: 0.5,
      accruedNetInterest: 10,
      balance: 1010,
      status: "ACTIVE",
      linkedAccountId: "acc-1",
      linkedAccountName: "Savings",
      matured: false,
    };

    expect(buildDepositRows([deposit], CONVERT, "USD")).toEqual([
      {
        account: "1Y fixed",
        status: "Active",
        nativeCurrency: "SEK",
        principal: 2000,
        netInterest: 42,
        balance: 2020,
      },
    ]);
  });
});

describe("buildWealthRows", () => {
  it("labels account types and converts balances", () => {
    const account = {
      id: "acc-1",
      name: "Everyday",
      type: "CHECKING",
      currency: "SEK",
      openingBalance: 0,
      openingDate: "2026-01-01",
      status: "ACTIVE",
    } as AccountRecord;

    expect(buildWealthRows([account], { "acc-1": 500 }, CONVERT, "USD")).toEqual([
      { account: "Everyday", type: "Checking", nativeCurrency: "SEK", balance: 1000 },
    ]);
  });
});
