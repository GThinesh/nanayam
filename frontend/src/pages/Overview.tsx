import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  api,
  type AccountRecord,
  type CashFlowRow,
  type NetWorthSeries,
  type ProjectionRow,
} from "../api/client";
import { CashflowChart, type CashflowData } from "../components/CashflowChart";
import { CurrencySwitch } from "../components/CurrencySwitch";
import { EntrySlip } from "../components/EntrySlip";
import { Guilloche } from "../components/Guilloche";
import { NetWorthChart } from "../components/NetWorthChart";
import { PageHeader } from "../components/PageHeader";
import { addDaysIso, formatDayMonth, formatShortDate, todayIso } from "../lib/dates";
import { messageFor } from "../lib/errors";
import {
  accountStatusLabel,
  accountTypeLabel,
  formatCurrency,
  formatNative,
  formatNumber,
} from "../lib/money";
import { readDefaultRange } from "../lib/preferences";
import { RANGES } from "../lib/series";
import { useResource } from "../lib/useResource";
import { useAccounts } from "../state/AccountsProvider";
import { useCurrency } from "../state/CurrencyProvider";
import { useRates } from "../state/RatesProvider";
import { useUi } from "../state/UiProvider";
import type { Category, ChartRange } from "../types";

const PROJECTION_DAYS = 60;
const PROJECTION_LIMIT = 5;

function typeChipClass(account: AccountRecord): string {
  if (account.type === "FIXED_DEPOSIT") return "chip blue";
  if (account.type === "MONEY_MARKET") return "chip ochre";
  return "chip";
}

function statusChipClass(account: AccountRecord): string {
  if (account.type === "FIXED_DEPOSIT") return "chip ochre";
  if (account.status === "ACTIVE") return "chip green";
  return "chip";
}

function accountSubtitle(account: AccountRecord): string {
  const typeLabel = accountTypeLabel(account.type).toLowerCase();
  return account.organisationName ? `${account.organisationName} · ${typeLabel}` : typeLabel;
}

function signedPercent(value: number): string {
  const sign = value < 0 ? "−" : "+";
  return `${sign}${Math.abs(value).toFixed(1)}%`;
}

function projectionAmount(row: ProjectionRow): string {
  const sign = row.type === "INCOME" ? "+" : row.type === "EXPENSE" ? "−" : "";
  return `${sign}${formatNumber(row.amount, 0)} ${row.currency}`;
}

function monthLabel(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-GB", {
    month: "short",
  });
}

function aggregateCashflow(rows: CashFlowRow[]): CashflowData | null {
  if (rows.length === 0) return null;
  const byMonth = new Map<string, { income: number; expense: number }>();
  for (const row of rows) {
    const entry = byMonth.get(row.month) ?? { income: 0, expense: 0 };
    if (row.kind === "INCOME") entry.income += row.amount;
    if (row.kind === "EXPENSE") entry.expense += row.amount;
    byMonth.set(row.month, entry);
  }
  const months = [...byMonth.keys()].sort();
  return {
    months: months.map(monthLabel),
    income: months.map((month) => byMonth.get(month)?.income ?? 0),
    expense: months.map((month) => byMonth.get(month)?.expense ?? 0),
  };
}

export function Overview() {
  const { currency } = useCurrency();
  const { openSlip } = useUi();
  const {
    accounts,
    balances,
    loading: accountsLoading,
    error: accountsError,
    reload: reloadAccounts,
    accountById,
  } = useAccounts();
  const { convert, updatedLabel } = useRates();
  const [range, setRange] = useState<ChartRange>(readDefaultRange);

  const netWorth = useResource<NetWorthSeries>(
    (signal) => api.reports.netWorth({ currency, range }, signal),
    [currency, range],
  );
  const cashFlow = useResource<CashFlowRow[]>(
    (signal) => api.reports.cashFlow({ currency }, signal),
    [currency],
  );
  const categories = useResource<Category[]>(
    (signal) => api.categories.list(true, signal),
    [],
  );
  const projectionWindow = useMemo(() => {
    const from = todayIso();
    return { from, to: addDaysIso(from, PROJECTION_DAYS) };
  }, []);
  const projection = useResource<ProjectionRow[]>(
    (signal) => api.recurringTemplates.projection(projectionWindow, signal),
    [projectionWindow],
  );

  const cashflowData = useMemo(
    () => aggregateCashflow(cashFlow.data ?? []),
    [cashFlow.data],
  );

  const points = netWorth.data?.points ?? [];
  const latestNetWorth = points.length > 0 ? Number(points[points.length - 1].value) : null;
  const firstNetWorth = points.length > 0 ? Number(points[0].value) : null;
  const deltaPercent =
    latestNetWorth !== null && firstNetWorth !== null && firstNetWorth !== 0
      ? ((latestNetWorth - firstNetWorth) / firstNetWorth) * 100
      : null;
  const currencyCount = new Set(accounts.map((account) => account.currency)).size;
  const upcomingRows = (projection.data ?? []).slice(0, PROJECTION_LIMIT);

  function handleEntryCreated() {
    reloadAccounts();
    netWorth.reload();
    cashFlow.reload();
    projection.reload();
  }

  return (
    <>
      <PageHeader kicker="The ledger" title="Overview">
        <CurrencySwitch />
        <button className="btn primary" type="button" onClick={openSlip}>
          Record entry
        </button>
      </PageHeader>

      <div className="content">
        <section className="balance-band">
          <Guilloche />
          <div className="balance-label">Net worth today</div>
          <div className="balance-figure">
            <span className="balance-amount">
              {latestNetWorth === null ? "—" : formatNumber(latestNetWorth, 0)}
            </span>
            <span className="balance-cur">{currency}</span>
          </div>
          {netWorth.error ? (
            <p className="form-error" role="alert">
              {messageFor(netWorth.error)}
            </p>
          ) : null}
          <div className="balance-meta">
            <span>
              {deltaPercent !== null ? (
                <>
                  <span className={deltaPercent < 0 ? "delta neg" : "delta"}>
                    {signedPercent(deltaPercent)}
                  </span>{" "}
                  over {range}
                </>
              ) : netWorth.loading ? (
                "Loading history…"
              ) : (
                "No history yet"
              )}
            </span>
            <span>
              {accounts.length} accounts in {currencyCount}{" "}
              {currencyCount === 1 ? "currency" : "currencies"}
            </span>
            <span>Rates from {updatedLabel}</span>
          </div>
        </section>

        <div className="cols">
          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Wealth over time</h2>
                <div className="range" role="group" aria-label="Chart range">
                  {RANGES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      data-range={option}
                      aria-pressed={range === option}
                      onClick={() => setRange(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
              {netWorth.error ? (
                <p className="form-error" role="alert">
                  {messageFor(netWorth.error)}
                </p>
              ) : netWorth.data ? (
                <NetWorthChart range={range} series={netWorth.data} />
              ) : (
                <p className="panel-sub" role="status">
                  Loading net worth…
                </p>
              )}
              <p className="chart-note">
                Net worth converts each account at the rate for the day. Transfers between your
                own accounts are netted out.
              </p>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Cash flow</h2>
                <span className="panel-sub">Last six months</span>
              </div>
              {cashFlow.error ? (
                <p className="form-error" role="alert">
                  {messageFor(cashFlow.error)}
                </p>
              ) : cashflowData ? (
                <CashflowChart data={cashflowData} />
              ) : (
                <p className="panel-sub" role={cashFlow.loading ? "status" : undefined}>
                  {cashFlow.loading ? "Loading cash flow…" : "No income or expense entries yet."}
                </p>
              )}
              <p className="chart-note">
                Blue bars are income, red bars are spending. Transfers between your own accounts
                are left out.
              </p>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Accounts</h2>
                <span className="panel-sub">Balances in their own currency</span>
              </div>
              {accountsError ? (
                <p className="form-error" role="alert">
                  {messageFor(accountsError)}
                </p>
              ) : null}
              {accountsLoading && accounts.length === 0 ? (
                <p className="panel-sub" role="status">
                  Loading accounts…
                </p>
              ) : null}
              {!accountsLoading && !accountsError && accounts.length === 0 ? (
                <p className="panel-sub">No accounts yet.</p>
              ) : null}
              {accounts.length > 0 ? (
                <div className="accounts-scroll">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th className="hide-sm">Type</th>
                      <th className="num">Balance</th>
                      <th className="hide-sm">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((account) => {
                      const balance = balances[account.id] ?? 0;
                      const isDeposit = account.type === "FIXED_DEPOSIT";
                      return (
                        <tr key={account.id}>
                          <td>
                            {isDeposit ? (
                              <Link
                                className="acct-link"
                                to={`/deposit?id=${encodeURIComponent(account.id)}`}
                              >
                                <div className="acct-name">{account.name}</div>
                                <div className="acct-sub">{accountSubtitle(account)}</div>
                              </Link>
                            ) : (
                              <>
                                <div className="acct-name">{account.name}</div>
                                <div className="acct-sub">{accountSubtitle(account)}</div>
                              </>
                            )}
                          </td>
                          <td className="hide-sm">
                            <span className={typeChipClass(account)}>
                              {accountTypeLabel(account.type)}
                            </span>
                          </td>
                          <td className="num">
                            <span className="native">
                              {formatNative(balance, account.currency)}
                            </span>
                            {account.currency !== currency ? (
                              <span className="converted">
                                ≈{" "}
                                {formatCurrency(
                                  convert(balance, account.currency, currency),
                                  currency,
                                )}
                              </span>
                            ) : null}
                          </td>
                          <td className="hide-sm">
                            <span className={statusChipClass(account)}>
                              {isDeposit && account.deposit
                                ? `Matures ${formatShortDate(account.deposit.endDate)}`
                                : accountStatusLabel(account.status)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              ) : null}
            </section>
          </div>

          <div>
            <EntrySlip
              note="Goes straight into the ledger."
              defaultAmount="482.35"
              accounts={accounts}
              categories={categories.data ?? []}
              onCreated={handleEntryCreated}
              notePlaceholder="ICA Nära, lunch"
            />

            <section className="panel upcoming">
              <div className="panel-head">
                <h2 className="panel-title">Coming up</h2>
                <span className="panel-sub">Next {PROJECTION_DAYS} days</span>
              </div>
              {projection.error ? (
                <p className="form-error" role="alert">
                  {messageFor(projection.error)}
                </p>
              ) : null}
              {projection.loading && upcomingRows.length === 0 ? (
                <p className="panel-sub" role="status">
                  Loading upcoming entries…
                </p>
              ) : null}
              {!projection.loading && !projection.error && upcomingRows.length === 0 ? (
                <p className="panel-sub">No recurring entries in the next {PROJECTION_DAYS} days.</p>
              ) : null}
              {upcomingRows.length > 0 ? (
                <ul>
                  {upcomingRows.map((row) => {
                    const accountName = accountById(row.accountId)?.name ?? row.accountId;
                    const targetName = row.toAccountId
                      ? accountById(row.toAccountId)?.name
                      : undefined;
                    const detail =
                      row.type === "TRANSFER"
                        ? `Transfer${targetName ? ` · to ${targetName}` : ""}`
                        : `${row.type.toLowerCase()} · ${accountName}`;
                    const tone =
                      row.type === "INCOME" ? "pos" : row.type === "EXPENSE" ? "neg" : undefined;
                    return (
                      <li key={`${row.templateId}-${row.date}`}>
                        <time>{formatDayMonth(row.date)}</time>
                        <span>
                          {row.name}
                          <span className="item-sub">{detail}</span>
                        </span>
                        <span className={tone ? `amt ${tone}` : "amt"}>
                          {projectionAmount(row)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
