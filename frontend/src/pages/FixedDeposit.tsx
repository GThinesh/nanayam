import { useMemo, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type AccountRecord, type DepositScheduleRow } from "../api/client";
import { AccrualChart } from "../components/AccrualChart";
import { CurrencySwitch } from "../components/CurrencySwitch";
import { Guilloche } from "../components/Guilloche";
import { PageHeader } from "../components/PageHeader";
import {
  addDaysIso,
  daysBetween,
  formatLongDate,
  formatShortDate,
  monthsBetween,
  todayIso,
} from "../lib/dates";
import { messageFor } from "../lib/errors";
import {
  accountStatusLabel,
  formatCurrency,
  formatNative,
  formatNumber,
} from "../lib/money";
import { useResource } from "../lib/useResource";
import { useAccounts } from "../state/AccountsProvider";
import { useCurrency } from "../state/CurrencyProvider";
import { useRates } from "../state/RatesProvider";
import type { DepositTerms } from "../types";

interface ScheduleRow {
  date: string;
  milestone: ReactNode;
  accrued: number;
  balance: number;
}

function depositAccounts(accounts: AccountRecord[]): AccountRecord[] {
  return accounts.filter(
    (account) => account.type === "FIXED_DEPOSIT" && account.deposit !== undefined,
  );
}

function progressOn(terms: DepositTerms, date: string): number {
  const total = daysBetween(terms.startDate, terms.endDate);
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, daysBetween(terms.startDate, date) / total));
}

function scheduleFor(terms: DepositTerms, linkedName: string): ScheduleRow[] {
  const totalDays = daysBetween(terms.startDate, terms.endDate);
  return [0, 0.25, 0.5, 0.75, 1].map((fraction) => {
    const accrued = terms.netInterest * fraction;
    let milestone: ReactNode;
    if (fraction === 0) {
      milestone = "Deposit opened";
    } else if (fraction === 1) {
      milestone = (
        <>
          <span className="chip ochre">Maturity payout</span> into {linkedName}
        </>
      );
    } else {
      milestone = `${Math.round(totalDays * fraction)} days accrued`;
    }
    return {
      date: addDaysIso(terms.startDate, Math.round(totalDays * fraction)),
      milestone,
      accrued,
      balance: terms.principal + accrued,
    };
  });
}

export function FixedDeposit() {
  const { currency } = useCurrency();
  const { convert } = useRates();
  const {
    accounts,
    balances,
    loading: accountsLoading,
    error: accountsError,
    accountById,
  } = useAccounts();
  const [searchParams, setSearchParams] = useSearchParams();
  const depositsReport = useResource<DepositScheduleRow[]>(
    (signal) => api.reports.deposits({}, signal),
    [],
  );

  const deposits = useMemo(() => depositAccounts(accounts), [accounts]);
  const requestedId = searchParams.get("id");
  const deposit = deposits.find((account) => account.id === requestedId) ?? deposits[0];
  const terms = deposit?.deposit;
  const reportRow = depositsReport.data?.find((row) => row.accountId === deposit?.id);

  if (accountsError) {
    return (
      <>
        <PageHeader kicker="Fixed deposit" title="Fixed deposit">
          <CurrencySwitch />
        </PageHeader>
        <div className="content">
          <p className="form-error" role="alert">
            {messageFor(accountsError)}
          </p>
        </div>
      </>
    );
  }

  if (accountsLoading && deposits.length === 0) {
    return (
      <>
        <PageHeader kicker="Fixed deposit" title="Fixed deposit">
          <CurrencySwitch />
        </PageHeader>
        <div className="content">
          <p className="panel-sub" role="status">
            Loading fixed deposits…
          </p>
        </div>
      </>
    );
  }

  if (!deposit || !terms) {
    return (
      <>
        <PageHeader kicker="Fixed deposit" title="Fixed deposit">
          <CurrencySwitch />
        </PageHeader>
        <div className="content">
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">No fixed deposit yet</h2>
            </div>
            <p className="panel-sub">
              Create one from <Link to="/accounts">Accounts</Link> and its certificate appears
              here.
            </p>
          </section>
        </div>
      </>
    );
  }

  const progress = reportRow
    ? Number(reportRow.progress)
    : progressOn(terms, todayIso());
  const accrued = reportRow
    ? Number(reportRow.accruedNetInterest)
    : terms.netInterest * progress;
  const balance = balances[deposit.id] ?? terms.principal + accrued;
  const linked = accountById(terms.linkedAccountId);
  const linkedName = linked?.name ?? reportRow?.linkedAccountName ?? "—";
  const totalDays = daysBetween(terms.startDate, terms.endDate);
  const elapsedDays = Math.round(totalDays * progress);
  const termMonths = monthsBetween(terms.startDate, terms.endDate);
  const schedule = scheduleFor(terms, linkedName);
  const title = `${deposit.organisationName ?? deposit.name} · ${termMonths} months`;

  function handleSelect(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set("id", id);
    setSearchParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader kicker="Fixed deposit" title={title}>
        {deposits.length > 1 ? (
          <select
            className="inline-select"
            aria-label="Fixed deposit"
            value={deposit.id}
            onChange={(event) => handleSelect(event.target.value)}
          >
            {deposits.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        ) : null}
        <CurrencySwitch />
      </PageHeader>

      <div className="content">
        <section className="certificate">
          <Guilloche />
          <div className="cert-head">
            <div>
              <h2 className="cert-title">Fixed deposit certificate</h2>
              <div className="cert-no">
                FD-{terms.startDate.slice(0, 4)}-{deposit.id.slice(0, 3).toUpperCase()} · opened{" "}
                {formatLongDate(terms.startDate)}
              </div>
            </div>
            <span className={deposit.status === "ACTIVE" ? "chip green" : "chip"}>
              {accountStatusLabel(deposit.status)}
            </span>
          </div>

          <div className="cert-grid">
            <div className="cert-item">
              <div className="k">Principal</div>
              <div className="v large">{formatNative(terms.principal, deposit.currency)}</div>
              {currency !== deposit.currency ? (
                <div className="converted">
                  ≈ {formatCurrency(convert(terms.principal, deposit.currency, currency), currency)}
                </div>
              ) : null}
            </div>
            <div className="cert-item">
              <div className="k">Gross interest</div>
              <div className="v">{formatNative(terms.grossInterest, deposit.currency)}</div>
            </div>
            <div className="cert-item">
              <div className="k">Tax withheld, {formatNumber(terms.taxRate * 100, 2)}%</div>
              <div className="v">
                {deposit.currency} −{formatNumber(terms.taxAmount)}
              </div>
            </div>
            <div className="cert-item">
              <div className="k">Net interest</div>
              <div className="v">{formatNative(terms.netInterest, deposit.currency)}</div>
            </div>
            <div className="cert-item">
              <div className="k">Start date</div>
              <div className="v">{formatShortDate(terms.startDate)}</div>
            </div>
            <div className="cert-item">
              <div className="k">Maturity</div>
              <div className="v">{formatShortDate(terms.endDate)}</div>
            </div>
            <div className="cert-item">
              <div className="k">Term</div>
              <div className="v">{totalDays} days</div>
            </div>
            <div className="cert-item">
              <div className="k">Implied rate</div>
              <div className="v">{(terms.impliedAnnualRate * 100).toFixed(1)}% p.a.</div>
            </div>
            <div className="cert-item">
              <div className="k">Current balance</div>
              <div className="v">{formatNative(balance, deposit.currency)}</div>
              {currency !== deposit.currency ? (
                <div className="converted">
                  ≈ {formatCurrency(convert(balance, deposit.currency, currency), currency)}
                </div>
              ) : null}
            </div>
          </div>

          <div
            className="progress"
            aria-label={`${elapsedDays} of ${totalDays} days elapsed`}
          >
            <div className="fill" style={{ width: `${Math.min(100, progress * 100)}%` }} />
            <div className="ticks" />
          </div>
          <div className="progress-meta">
            <span>
              {elapsedDays} of {totalDays} days elapsed · {Math.round(progress * 100)}%
            </span>
            <span>Accrued net interest {formatNative(accrued, deposit.currency)}</span>
          </div>
        </section>

        <div className="cols">
          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Accrual over the term</h2>
                <span className="panel-sub">Linear daily accrual, net of tax</span>
              </div>
              {depositsReport.error ? (
                <p className="form-error" role="alert">
                  {messageFor(depositsReport.error)}
                </p>
              ) : (
                <AccrualChart
                  netInterest={terms.netInterest}
                  progress={progress}
                  startDate={terms.startDate}
                  endDate={terms.endDate}
                  currency={deposit.currency}
                />
              )}
              <p className="chart-note">
                The deposit does not post monthly coupons. Interest accrues every day and settles
                once at maturity, so the chart is a straight line until the payout.
              </p>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Schedule</h2>
                <span className="panel-sub">One settlement at maturity</span>
              </div>
              <table className="ledger-table schedule-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Milestone</th>
                    <th className="num">Accrued interest</th>
                    <th className="num hide-sm">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.map((row) => (
                    <tr key={row.date}>
                      <td>{formatShortDate(row.date)}</td>
                      <td>{row.milestone}</td>
                      <td className="num">{formatNumber(row.accrued)}</td>
                      <td className="num hide-sm">{formatNumber(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="summary-strip">
                <span>
                  Principal <b>{formatNumber(terms.principal)} {deposit.currency}</b>
                </span>
                <span>
                  Net interest <b>{formatNumber(terms.netInterest)} {deposit.currency}</b>
                </span>
                <span>
                  Tax withheld <b>{formatNumber(terms.taxAmount)} {deposit.currency}</b>
                </span>
                <span>
                  Maturity value{" "}
                  <b>
                    {formatNumber(terms.principal + terms.netInterest)} {deposit.currency}
                  </b>
                </span>
              </div>
            </section>
          </div>

          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Terms</h2>
              </div>
              <dl className="definition-list">
                <dt>Linked account</dt>
                <dd>
                  {linkedName} · {deposit.currency}
                </dd>
                <dt>Day count</dt>
                <dd>Actual / 365</dd>
                <dt>Compounding</dt>
                <dd>None</dd>
                <dt>Payout frequency</dt>
                <dd>At maturity</dd>
                <dt>Auto-renewal</dt>
                <dd>Off</dd>
                <dt>Tax rate</dt>
                <dd>{formatNumber(terms.taxRate * 100, 2)}% withheld at source</dd>
                <dt>Status</dt>
                <dd>{accountStatusLabel(deposit.status)}</dd>
              </dl>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">At maturity</h2>
              </div>
              <ul
                className="upcoming-list"
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  fontSize: "13.5px",
                  color: "var(--ink-2)",
                  display: "grid",
                  gap: 8,
                }}
              >
                <li>Principal returns to the linked savings account as a transfer.</li>
                <li>Net interest posts as income under Interest.</li>
                <li>Tax stays on the deposit record. It never touches the account balance.</li>
                <li>The deposit closes. A rollover needs a new deposit.</li>
              </ul>
              <p className="chart-note">
                Editing terms is locked once the maturity payout exists. After that, corrections
                are adjustment entries.
              </p>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
