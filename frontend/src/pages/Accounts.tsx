import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  api,
  type AccountInput,
  type AccountRecord,
} from "../api/client";
import { PageHeader } from "../components/PageHeader";
import { OrganisationPicker } from "../components/OrganisationPicker";
import {
  accountStatusLabel,
  accountTypeLabel,
  formatNative,
  formatNumber,
} from "../lib/money";
import { useAccounts } from "../state/AccountsProvider";
import { useCurrency } from "../state/CurrencyProvider";
import type { AccountStatus, AccountType, Currency } from "../types";

const ACCOUNT_TYPES: readonly AccountType[] = [
  "SAVINGS",
  "CHECKING",
  "MONEY_MARKET",
  "FIXED_DEPOSIT",
];

const ACCOUNT_STATUSES: readonly AccountStatus[] = ["ACTIVE", "CLOSED", "ARCHIVED"];

interface AccountFormState {
  name: string;
  organisationId: string;
  organisationName: string;
  type: AccountType;
  currency: Currency;
  status: AccountStatus;
  openingBalance: string;
  openingDate: string;
  notes: string;
  startDate: string;
  endDate: string;
  grossInterest: string;
  annualRatePercent: string;
  taxRatePercent: string;
  linkedAccountId: string;
  rolloverFromId: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyForm(defaultCurrency: Currency = "SEK"): AccountFormState {
  return {
    name: "",
    organisationId: "",
    organisationName: "",
    type: "SAVINGS",
    currency: defaultCurrency,
    status: "ACTIVE",
    openingBalance: "0",
    openingDate: todayIso(),
    notes: "",
    startDate: todayIso(),
    endDate: "",
    grossInterest: "",
    annualRatePercent: "",
    taxRatePercent: "",
    linkedAccountId: "",
    rolloverFromId: "",
  };
}

/** A rate fraction as the percent string the form inputs expect. */
function percentString(fraction: number): string {
  return String(Number((fraction * 100).toFixed(4)));
}

function toFormState(account: AccountRecord): AccountFormState {
  const deposit = account.deposit;
  const interest = account.interest;
  return {
    name: account.name,
    organisationId: account.organisationId ?? "",
    organisationName: account.organisationName ?? "",
    type: account.type,
    currency: account.currency,
    status: account.status,
    openingBalance: String(account.openingBalance),
    openingDate: account.openingDate,
    notes: account.notes ?? "",
    startDate: deposit?.startDate ?? interest?.startDate ?? todayIso(),
    endDate: deposit?.endDate ?? "",
    grossInterest: deposit ? String(deposit.grossInterest) : "",
    annualRatePercent: interest ? percentString(interest.annualRate) : "",
    taxRatePercent: deposit
      ? percentString(deposit.taxRate)
      : interest
        ? percentString(interest.taxRate)
        : "",
    linkedAccountId: deposit?.linkedAccountId ?? "",
    rolloverFromId: deposit?.rolloverFromId ?? "",
  };
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Could not reach the server. Try again.";
}

function buildAccountInput(form: AccountFormState): AccountInput {
  const input: AccountInput = {
    name: form.name.trim(),
    organisationId: form.organisationId || undefined,
    type: form.type,
    currency: form.currency,
    status: form.status,
    openingBalance: Number(form.openingBalance),
    openingDate: form.openingDate,
    notes: form.notes.trim() || undefined,
  };

  if (form.type === "MONEY_MARKET") {
    input.interest = {
      startDate: form.startDate,
      annualRate: Number(form.annualRatePercent) / 100,
      taxRate: Number(form.taxRatePercent) / 100,
    };
  }

  if (form.type === "FIXED_DEPOSIT") {
    input.deposit = {
      startDate: form.startDate,
      endDate: form.endDate,
      grossInterest: Number(form.grossInterest),
      taxRate: Number(form.taxRatePercent) / 100,
      linkedAccountId: form.linkedAccountId,
      rolloverFromId: form.rolloverFromId || undefined,
    };
  }

  return input;
}

function toAccountInput(account: AccountRecord, status: AccountStatus): AccountInput {
  const input: AccountInput = {
    name: account.name,
    organisationId: account.organisationId,
    type: account.type,
    currency: account.currency,
    openingBalance: account.openingBalance,
    openingDate: account.openingDate,
    status,
    notes: account.notes,
  };

  if (account.deposit) {
    input.deposit = {
      startDate: account.deposit.startDate,
      endDate: account.deposit.endDate,
      grossInterest: account.deposit.grossInterest,
      taxRate: account.deposit.taxRate,
      linkedAccountId: account.deposit.linkedAccountId,
      rolloverFromId: account.deposit.rolloverFromId,
    };
  }

  if (account.interest) {
    input.interest = {
      startDate: account.interest.startDate,
      annualRate: account.interest.annualRate,
      taxRate: account.interest.taxRate,
    };
  }

  return input;
}

function typeChipClass(type: AccountType): string {
  if (type === "FIXED_DEPOSIT") return "chip blue";
  if (type === "MONEY_MARKET") return "chip ochre";
  return "chip";
}

function statusChipClass(status: AccountStatus): string {
  return status === "ACTIVE" ? "chip green" : "chip";
}

export function Accounts() {
  const ids = useId();
  const { currencies, defaultCurrency } = useCurrency();
  const {
    accounts,
    balances,
    loading,
    error: loadError,
    reload,
  } = useAccounts();
  const [actionError, setActionError] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AccountFormState>(() => emptyForm(defaultCurrency));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const formSectionRef = useRef<HTMLElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const eligibleLinkedAccounts = useMemo(
    () =>
      accounts.filter(
        (account) =>
          account.id !== editingId &&
          account.status === "ACTIVE" &&
          (account.type === "SAVINGS" || account.type === "CHECKING") &&
          account.currency === form.currency,
      ),
    [accounts, form.currency, editingId],
  );

  useEffect(() => {
    if (form.type !== "FIXED_DEPOSIT" || form.linkedAccountId === "") return;
    if (eligibleLinkedAccounts.some((account) => account.id === form.linkedAccountId)) return;
    setForm((current) => ({ ...current, linkedAccountId: "" }));
  }, [form.type, form.linkedAccountId, eligibleLinkedAccounts]);

  const totals = useMemo(() => {
    const sums = new Map<Currency, number>();
    for (const account of accounts) {
      const value = balances[account.id] ?? 0;
      sums.set(account.currency, (sums.get(account.currency) ?? 0) + value);
    }
    return [...sums.entries()];
  }, [accounts, balances]);

  const isFixedDeposit = form.type === "FIXED_DEPOSIT";
  const isMoneyMarket = form.type === "MONEY_MARKET";
  const canSubmit = !saving && (!isFixedDeposit || eligibleLinkedAccounts.length > 0);

  function focusNewAccount() {
    setEditingId(null);
    setForm(emptyForm(defaultCurrency));
    setFormError(null);
    formSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    nameInputRef.current?.focus({ preventScroll: true });
  }

  function startEdit(account: AccountRecord) {
    setEditingId(account.id);
    setForm(toFormState(account));
    setFormError(null);
    formSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    nameInputRef.current?.focus({ preventScroll: true });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm(defaultCurrency));
    setFormError(null);
  }

  function updateField<K extends keyof AccountFormState>(key: K, value: AccountFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const input = buildAccountInput(form);
      if (editingId) {
        await api.accounts.update(editingId, input);
      } else {
        await api.accounts.create(input);
      }
      setEditingId(null);
      setForm(emptyForm(defaultCurrency));
      reload();
    } catch (error) {
      setFormError(messageFor(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(account: AccountRecord) {
    setActionError(null);
    setArchivingId(account.id);
    try {
      await api.accounts.update(account.id, toAccountInput(account, "ARCHIVED"));
      if (editingId === account.id) {
        cancelEdit();
      }
      reload();
    } catch (error) {
      setActionError(messageFor(error));
    } finally {
      setArchivingId(null);
    }
  }

  return (
    <>
      <PageHeader kicker="The ledger" title="Accounts">
        <span className="panel-sub">Balances in their own currency</span>
        <button className="btn primary" type="button" onClick={focusNewAccount}>
          New account
        </button>
      </PageHeader>

      <div className="content">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">All accounts</h2>
            <span className="panel-sub">{accounts.length} in total</span>
          </div>

          {loading && accounts.length === 0 ? (
            <p className="panel-sub" role="status">
              Loading accounts…
            </p>
          ) : null}

          {loadError ? (
            <p className="form-error" role="alert">
              {loadError.message}
            </p>
          ) : null}

          {!loading && !loadError && accounts.length === 0 ? (
            <p className="panel-sub">No accounts yet. Create one below.</p>
          ) : null}

          {accounts.length > 0 ? (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th className="hide-sm">Type</th>
                  <th className="num">Balance</th>
                  <th className="hide-sm">Status</th>
                  <th className="hide-sm">Currency</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.id}>
                    <td className="acct-cell">
                      <div className="acct-name">{account.name}</div>
                      <div className="acct-sub">{account.organisationName ?? "—"}</div>
                    </td>
                    <td className="hide-sm">
                      <span className={typeChipClass(account.type)}>
                        {accountTypeLabel(account.type)}
                      </span>
                    </td>
                    <td className="num balance-cell">
                      <span className="native">
                        {formatNative(balances[account.id] ?? 0, account.currency)}
                      </span>
                    </td>
                    <td className="hide-sm">
                      <span className={statusChipClass(account.status)}>
                        {accountStatusLabel(account.status)}
                      </span>
                    </td>
                    <td className="hide-sm">{account.currency}</td>
                    <td className="num actions-cell">
                      <button
                        className="btn small ghost"
                        type="button"
                        disabled={archivingId === account.id}
                        onClick={() => startEdit(account)}
                      >
                        Edit
                      </button>
                      <button
                        className="btn small ghost"
                        type="button"
                        disabled={account.status === "ARCHIVED" || archivingId === account.id}
                        onClick={() => handleArchive(account)}
                      >
                        {archivingId === account.id ? "Archiving…" : "Archive"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}

          {totals.length > 0 ? (
            <div className="summary-strip">
              {totals.map(([currency, total]) => (
                <span key={currency}>
                  {currency} total <b>{formatNumber(total)}</b>
                </span>
              ))}
            </div>
          ) : null}

          {actionError ? (
            <p className="form-error" role="alert">
              {actionError}
            </p>
          ) : null}
        </section>

        <section className="panel" ref={formSectionRef} id="new-account">
          <div className="panel-head">
            <h2 className="panel-title">{editingId ? "Edit account" : "New account"}</h2>
            <span className="panel-sub">
              {editingId ? "All fields, saved to the ledger" : "Saved to the ledger"}
            </span>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={`${ids}-name`}>Name</label>
                <input
                  id={`${ids}-name`}
                  ref={nameInputRef}
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor={`${ids}-institution`}>Organisation</label>
                <OrganisationPicker
                  id={`${ids}-institution`}
                  value={form.organisationId}
                  valueName={form.organisationName}
                  onChange={(organisationId, organisationName) =>
                    setForm((current) => ({ ...current, organisationId, organisationName }))
                  }
                />
                <span className="field-hint">Pick an existing organisation or type a new name.</span>
              </div>

              <div className="field">
                <label htmlFor={`${ids}-type`}>Type</label>
                <select
                  id={`${ids}-type`}
                  value={form.type}
                  onChange={(event) => updateField("type", event.target.value as AccountType)}
                >
                  {ACCOUNT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {accountTypeLabel(type)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={`${ids}-currency`}>Currency</label>
                <select
                  id={`${ids}-currency`}
                  value={form.currency}
                  onChange={(event) => updateField("currency", event.target.value as Currency)}
                >
                  {currencies.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
              </div>

              {editingId ? (
                <div className="field">
                  <label htmlFor={`${ids}-status`}>Status</label>
                  <select
                    id={`${ids}-status`}
                    value={form.status}
                    onChange={(event) =>
                      updateField("status", event.target.value as AccountStatus)
                    }
                  >
                    {ACCOUNT_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {accountStatusLabel(status)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="field">
                <label htmlFor={`${ids}-opening-balance`}>Opening balance</label>
                <input
                  id={`${ids}-opening-balance`}
                  inputMode="decimal"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.openingBalance}
                  onChange={(event) => updateField("openingBalance", event.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor={`${ids}-opening-date`}>Opening date</label>
                <input
                  id={`${ids}-opening-date`}
                  type="date"
                  value={form.openingDate}
                  onChange={(event) => updateField("openingDate", event.target.value)}
                  required
                />
              </div>

              {isMoneyMarket ? (
                <>
                  <div className="field">
                    <label htmlFor={`${ids}-start-date`}>Interest start date</label>
                    <input
                      id={`${ids}-start-date`}
                      type="date"
                      value={form.startDate}
                      min={form.openingDate || undefined}
                      onChange={(event) => updateField("startDate", event.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-annual-rate`}>Annual rate, percent</label>
                    <input
                      id={`${ids}-annual-rate`}
                      inputMode="decimal"
                      type="number"
                      step="0.0001"
                      min="0"
                      max="99.9999"
                      value={form.annualRatePercent}
                      onChange={(event) => updateField("annualRatePercent", event.target.value)}
                      required
                    />
                    <span className="field-hint">9 means 9% per year.</span>
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-tax-rate`}>Tax rate, percent</label>
                    <input
                      id={`${ids}-tax-rate`}
                      inputMode="decimal"
                      type="number"
                      step="0.01"
                      min="0"
                      max="99.99"
                      value={form.taxRatePercent}
                      onChange={(event) => updateField("taxRatePercent", event.target.value)}
                      required
                    />
                    <span className="field-hint">30 means 30% withheld.</span>
                  </div>
                </>
              ) : null}

              {isFixedDeposit ? (
                <>
                  <div className="field">
                    <label htmlFor={`${ids}-deposit-start`}>Deposit start date</label>
                    <input
                      id={`${ids}-deposit-start`}
                      type="date"
                      value={form.startDate}
                      min={form.openingDate || undefined}
                      onChange={(event) => updateField("startDate", event.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-deposit-end`}>Maturity date</label>
                    <input
                      id={`${ids}-deposit-end`}
                      type="date"
                      value={form.endDate}
                      min={form.startDate || undefined}
                      onChange={(event) => updateField("endDate", event.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-gross-interest`}>Gross interest</label>
                    <input
                      id={`${ids}-gross-interest`}
                      inputMode="decimal"
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.grossInterest}
                      onChange={(event) => updateField("grossInterest", event.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-deposit-tax-rate`}>Tax rate, percent</label>
                    <input
                      id={`${ids}-deposit-tax-rate`}
                      inputMode="decimal"
                      type="number"
                      step="0.01"
                      min="0"
                      max="99.99"
                      value={form.taxRatePercent}
                      onChange={(event) => updateField("taxRatePercent", event.target.value)}
                      required
                    />
                    <span className="field-hint">30 means 30% withheld.</span>
                  </div>

                  <div className="field span-2">
                    <label htmlFor={`${ids}-linked-account`}>Linked account</label>
                    <select
                      id={`${ids}-linked-account`}
                      value={form.linkedAccountId}
                      onChange={(event) => updateField("linkedAccountId", event.target.value)}
                      required
                    >
                      <option value="" disabled>
                        Select an active savings or checking account
                      </option>
                      {eligibleLinkedAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name} · {account.currency}
                        </option>
                      ))}
                    </select>
                    <span className="field-hint">
                      {eligibleLinkedAccounts.length === 0
                        ? `No active ${form.currency} savings or checking account exists yet.`
                        : "Maturity returns principal to this account."}
                    </span>
                  </div>
                </>
              ) : null}

              <div className="field span-2">
                <label htmlFor={`${ids}-notes`}>Notes</label>
                <textarea
                  id={`${ids}-notes`}
                  value={form.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                />
              </div>
            </div>

            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}

            <div className="form-actions">
              {editingId ? (
                <button className="btn ghost" type="button" onClick={cancelEdit}>
                  Cancel
                </button>
              ) : null}
              <button className="btn primary" type="submit" disabled={!canSubmit}>
                {saving ? "Saving…" : editingId ? "Save changes" : "Create account"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
