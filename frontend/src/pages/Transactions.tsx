import { useMemo, useState } from "react";
import { api } from "../api/client";
import { CurrencySwitch } from "../components/CurrencySwitch";
import { EntrySlip } from "../components/EntrySlip";
import { PageHeader } from "../components/PageHeader";
import { Segmented, type SegmentedOption } from "../components/Segmented";
import { categoryColor } from "../lib/categories";
import { formatDisplayDate, readDateFormat } from "../lib/preferences";
import { messageFor } from "../lib/errors";
import { formatCurrency, formatNumber, formatSigned } from "../lib/money";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import { useResource } from "../lib/useResource";
import { useAccounts } from "../state/AccountsProvider";
import { useCurrency } from "../state/CurrencyProvider";
import { useRates } from "../state/RatesProvider";
import { useUi } from "../state/UiProvider";
import type {
  Category,
  Transaction,
  TransactionType,
  TransactionTypeFilter,
} from "../types";

const TYPE_FILTERS: readonly SegmentedOption<TransactionTypeFilter>[] = [
  { value: "all", label: "All" },
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
  { value: "adjustment", label: "Adjust" },
];

const TYPE_QUERY: Record<Exclude<TransactionTypeFilter, "all">, TransactionType> = {
  expense: "EXPENSE",
  income: "INCOME",
  transfer: "TRANSFER",
  adjustment: "ADJUSTMENT",
};

const TYPE_LABELS: Record<TransactionType, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
  ADJUSTMENT: "Adjustment",
};

interface DayGroup {
  date: string;
  total: number;
  rows: Transaction[];
}

function rowToneClass(transaction: Transaction): string {
  if (transaction.type === "INCOME") return "tx-amount pos";
  if (transaction.type === "EXPENSE") return "tx-amount neg";
  if (transaction.type === "ADJUSTMENT") {
    return transaction.amount < 0 ? "tx-amount neg" : "tx-amount pos";
  }
  return "tx-amount";
}

function rowAmountText(transaction: Transaction): string {
  const negative =
    transaction.type === "EXPENSE" ||
    transaction.type === "TRANSFER" ||
    (transaction.type === "ADJUSTMENT" && transaction.amount < 0);
  return `${negative ? "−" : "+"}${formatNumber(Math.abs(transaction.amount))} ${
    transaction.currency
  }`;
}

export function Transactions() {
  const { currency } = useCurrency();
  const { convert } = useRates();
  const { accounts, reload: reloadAccounts, accountById } = useAccounts();
  const { showToast, openSlip } = useUi();
  const [dateFormat] = useState(readDateFormat);
  const [search, setSearch] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>("all");
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const debounced = useDebouncedValue(search, 250);
  const typeQuery = typeFilter === "all" ? undefined : TYPE_QUERY[typeFilter];

  const transactions = useResource<Transaction[]>(
    (signal) =>
      api.transactions.list(
        {
          accountId: accountFilter === "all" ? undefined : accountFilter,
          type: typeQuery,
          q: debounced.trim() || undefined,
          limit: 200,
        },
        signal,
      ),
    [accountFilter, typeQuery, debounced],
  );

  const categories = useResource<Category[]>(
    (signal) => api.categories.list(true, signal),
    [],
  );

  const categoryById = useMemo(
    () => new Map((categories.data ?? []).map((category) => [category.id, category])),
    [categories.data],
  );

  const groups = useMemo<DayGroup[]>(() => {
    const order: string[] = [];
    const byDate = new Map<string, DayGroup>();
    for (const transaction of transactions.data ?? []) {
      const value = convert(transaction.amount, transaction.currency, currency);
      const signed =
        transaction.type === "EXPENSE" || transaction.type === "TRANSFER"
          ? -Math.abs(value)
          : value;
      let group = byDate.get(transaction.date);
      if (!group) {
        group = { date: transaction.date, total: 0, rows: [] };
        byDate.set(transaction.date, group);
        order.push(transaction.date);
      }
      group.total += signed;
      group.rows.push(transaction);
    }
    return order.map((date) => byDate.get(date) as DayGroup);
  }, [transactions.data, currency, convert]);

  const summary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    for (const transaction of transactions.data ?? []) {
      const value = convert(transaction.amount, transaction.currency, currency);
      if (transaction.type === "INCOME") income += value;
      if (transaction.type === "EXPENSE") expenses += Math.abs(value);
    }
    return { income, expenses, net: income - expenses };
  }, [transactions.data, currency, convert]);

  function accountName(id: string | undefined): string {
    return id ? accountById(id)?.name ?? id : "—";
  }

  function categoryFor(transaction: Transaction): Category | undefined {
    return transaction.categoryId ? categoryById.get(transaction.categoryId) : undefined;
  }

  function metaText(transaction: Transaction): string {
    const parts: string[] = [];
    const category = categoryFor(transaction);
    if (category) parts.push(category.name);
    if (transaction.type === "TRANSFER" && transaction.toAccountId) {
      parts.push(`to ${accountName(transaction.toAccountId)}`);
    }
    if (!category && transaction.type !== "TRANSFER") {
      parts.push(TYPE_LABELS[transaction.type]);
    }
    if (transaction.tags && transaction.tags.length > 0) {
      parts.push(transaction.tags.join(", "));
    }
    return parts.join(" · ");
  }

  function subline(
    transaction: Transaction,
  ): { text: string; converted: boolean } | null {
    if (transaction.originalAmount !== undefined && transaction.originalCurrency) {
      return {
        text: `${transaction.originalCurrency} ${formatNumber(
          transaction.originalAmount,
        )} at ${formatNumber(transaction.originalRate ?? 0)}`,
        converted: false,
      };
    }
    if (
      transaction.type === "TRANSFER" &&
      transaction.toAmount !== undefined &&
      transaction.toCurrency
    ) {
      return {
        text: `+${formatNumber(transaction.toAmount)} ${transaction.toCurrency}`,
        converted: false,
      };
    }
    if (transaction.currency !== currency) {
      return {
        text: `≈ ${formatCurrency(
          convert(transaction.amount, transaction.currency, currency),
          currency,
        )}`,
        converted: true,
      };
    }
    return null;
  }

  async function handleDelete(transaction: Transaction) {
    const label = transaction.description || "this entry";
    if (!window.confirm(`Delete ${label}?`)) return;
    setActionError(null);
    try {
      await api.transactions.remove(transaction.id);
      if (editing?.id === transaction.id) setEditing(null);
      showToast("Entry deleted");
      transactions.reload();
      reloadAccounts();
    } catch (caught) {
      setActionError(messageFor(caught));
    }
  }

  function startEditing(transaction: Transaction) {
    setActionError(null);
    setEditing(transaction);
    openSlip();
  }

  function handleSaved() {
    transactions.reload();
    reloadAccounts();
  }

  return (
    <>
      <PageHeader kicker="Moves" title="Transactions">
        <CurrencySwitch />
        <a className="btn ghost" href={api.export.transactionsCsvUrl()} download>
          Export
        </a>
      </PageHeader>

      <div className="content">
        <div className="filters">
          <div className="field grow">
            <label htmlFor="tx-search">Search</label>
            <input
              id="tx-search"
              type="search"
              placeholder="Description, note, tag"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="tx-account">Account</label>
            <select
              id="tx-account"
              value={accountFilter}
              onChange={(event) => setAccountFilter(event.target.value)}
            >
              <option value="all">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Type</label>
            <Segmented
              className="type-chips"
              options={TYPE_FILTERS}
              value={typeFilter}
              onChange={setTypeFilter}
              ariaLabel="Filter by type"
            />
          </div>
        </div>

        {transactions.error ? (
          <p className="form-error" role="alert">
            {messageFor(transactions.error)}
          </p>
        ) : null}
        {actionError ? (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        ) : null}

        <div className="cols">
          <div className="ledger-margin">
            {transactions.loading && groups.length === 0 ? (
              <p className="panel-sub" role="status">
                Loading entries…
              </p>
            ) : null}

            {groups.map((group) => (
              <section className="tx-group" key={group.date}>
                <div className="tx-date">
                  <span>{formatDisplayDate(group.date, dateFormat)}</span>
                  <span className="day-total">{formatSigned(group.total, currency)}</span>
                </div>

                {group.rows.map((transaction) => {
                  const sub = subline(transaction);
                  return (
                    <div
                      className="tx-row"
                      key={transaction.id}
                      data-type={transaction.type.toLowerCase()}
                      data-account={transaction.accountId}
                    >
                      <span
                        className="tx-dot"
                        style={{ background: categoryColor(categoryFor(transaction)) }}
                      />
                      <div>
                        <div className="tx-desc">{transaction.description || "—"}</div>
                        <div className="tx-meta">{metaText(transaction)}</div>
                      </div>
                      <div className="tx-account">{accountName(transaction.accountId)}</div>
                      <div className={rowToneClass(transaction)}>
                        {rowAmountText(transaction)}
                        {sub ? (
                          <span className={sub.converted ? "sub converted" : "sub"}>
                            {sub.text}
                          </span>
                        ) : null}
                        {transaction.source === "MANUAL" ? (
                          <div className="tx-actions">
                            <button
                              className="tx-edit"
                              type="button"
                              onClick={() => startEditing(transaction)}
                            >
                              Edit
                            </button>
                            <button
                              className="tx-delete"
                              type="button"
                              onClick={() => handleDelete(transaction)}
                            >
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}

            {!transactions.loading && !transactions.error && groups.length === 0 ? (
              <p className="chart-note">No entries match these filters.</p>
            ) : null}

            <div className="summary-strip">
              <span>
                Income <b>{formatSigned(summary.income, currency)}</b>
              </span>
              <span>
                Expenses <b>{formatSigned(-summary.expenses, currency)}</b>
              </span>
              <span>
                Net <b>{formatSigned(summary.net, currency)}</b>
              </span>
              <span>Transfers excluded</span>
            </div>
          </div>

          <div>
            <EntrySlip
              note="Back-date it if it belongs in the past."
              accounts={accounts}
              categories={categories.data ?? []}
              editing={editing}
              onCancelEdit={() => setEditing(null)}
              onCreated={handleSaved}
            />
          </div>
        </div>
      </div>
    </>
  );
}
