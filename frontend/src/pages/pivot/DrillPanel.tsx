import { useMemo } from "react";
import { api } from "../../api/client";
import { addDaysIso, addMonthsIso, formatShortDate } from "../../lib/dates";
import { messageFor } from "../../lib/errors";
import { useResource } from "../../lib/useResource";
import type { PivotKind, PivotRow } from "../../lib/analytics";
import type { Currency, Transaction } from "../../types";

export interface DrillTarget {
  category?: string;
  month?: string;
  kind: PivotKind;
}

interface DrillPanelProps {
  target: DrillTarget;
  rows: readonly PivotRow[];
  from: string;
  to: string;
  currency: Currency;
  onClose: () => void;
}

function boundsFor(target: DrillTarget, from: string, to: string): { from: string; to: string } {
  if (!target.month) return { from, to };
  const start = `${target.month}-01`;
  return { from: start, to: addDaysIso(addMonthsIso(start, 1), -1) };
}

/**
 * The transactions behind a clicked pivot cell. The pivot amounts are
 * FX-converted server-side, so the list is the raw ledger and its total can
 * differ slightly when accounts hold different currencies.
 */
export function DrillPanel({ target, rows, from, to, currency, onClose }: DrillPanelProps) {
  const categoryId = useMemo(() => {
    if (!target.category) return undefined;
    return rows.find((row) => row.category === target.category && row.categoryId)?.categoryId;
  }, [rows, target.category]);

  const bounds = useMemo(() => boundsFor(target, from, to), [target, from, to]);

  const transactions = useResource<Transaction[]>(
    (signal) =>
      api.transactions.list(
        {
          type: target.kind,
          categoryId,
          from: bounds.from,
          to: bounds.to,
          limit: 100,
        },
        signal,
      ),
    [target.kind, categoryId, bounds.from, bounds.to],
  );

  const label = [target.category, target.month].filter(Boolean).join(" · ");

  return (
    <section className="panel pivot-drill" aria-label="Pivot drill-down">
      <div className="panel-head">
        <h2 className="panel-title">{label || "Underlying transactions"}</h2>
        <button type="button" className="pivot-close" onClick={onClose}>
          Close
        </button>
      </div>

      {transactions.error ? (
        <p className="form-error" role="alert">
          {messageFor(transactions.error)}
        </p>
      ) : null}
      {transactions.loading ? (
        <p className="panel-sub" role="status">
          Loading transactions…
        </p>
      ) : null}
      {!transactions.loading && !transactions.error && (transactions.data?.length ?? 0) === 0 ? (
        <p className="panel-sub">No transactions match this cell.</p>
      ) : null}

      {(transactions.data?.length ?? 0) > 0 ? (
        <div className="table-wrap">
          <table className="income-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Amount ({currency})</th>
              </tr>
            </thead>
            <tbody>
              {transactions.data?.map((transaction) => (
                <tr key={transaction.id}>
                  <td>{formatShortDate(transaction.date)}</td>
                  <td>{transaction.description || "—"}</td>
                  <td className="total">{Math.round(transaction.amount).toLocaleString("en-GB")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="analytics-note">
        Newest first, up to 100 rows. Pivot totals are converted to {currency}; the ledger
        amounts above are as booked.
      </p>
    </section>
  );
}
