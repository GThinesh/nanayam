import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { api, type AccountRecord, type TransactionInput } from "../api/client";
import { todayIso } from "../lib/dates";
import { messageFor } from "../lib/errors";
import { readAccountPickerLimit } from "../lib/preferences";
import {
  mergeRecentAccountIds,
  readRecentAccountIds,
  rememberAccountUse,
} from "../lib/recentAccounts";
import { useResource } from "../lib/useResource";
import { useUi } from "../state/UiProvider";
import type { Category, Transaction, TransactionType } from "../types";
import { AccountCombobox } from "./AccountCombobox";
import { Segmented, type SegmentedOption } from "./Segmented";

type EntryType = "Expense" | "Income" | "Transfer" | "Adjustment";

const ENTRY_TYPES: readonly SegmentedOption<EntryType>[] = [
  { value: "Expense", label: "Expense" },
  { value: "Income", label: "Income" },
  { value: "Transfer", label: "Transfer" },
  { value: "Adjustment", label: "Adjust" },
];

const TYPE_TO_API: Record<EntryType, TransactionType> = {
  Expense: "EXPENSE",
  Income: "INCOME",
  Transfer: "TRANSFER",
  Adjustment: "ADJUSTMENT",
};

const API_TO_TYPE: Record<TransactionType, EntryType> = {
  EXPENSE: "Expense",
  INCOME: "Income",
  TRANSFER: "Transfer",
  ADJUSTMENT: "Adjustment",
};

function transactableAccounts(accounts: AccountRecord[]): AccountRecord[] {
  return accounts.filter(
    (account) =>
      account.status === "ACTIVE" &&
      account.type !== "FIXED_DEPOSIT" &&
      account.type !== "MONEY_MARKET",
  );
}

function categoryKindFor(entryType: EntryType): "INCOME" | "EXPENSE" | null {
  if (entryType === "Income") return "INCOME";
  if (entryType === "Expense") return "EXPENSE";
  return null;
}

interface EntrySlipProps {
  note: string;
  accounts: AccountRecord[];
  categories: Category[];
  onCreated: () => void;
  defaultAmount?: string;
  notePlaceholder?: string;
  editing?: Transaction | null;
  onCancelEdit?: () => void;
}

export function EntrySlip({
  note,
  accounts,
  categories,
  onCreated,
  defaultAmount = "",
  notePlaceholder = "Optional",
  editing = null,
  onCancelEdit,
}: EntrySlipProps) {
  const { slipOpen, showToast } = useUi();
  const ids = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const wasEditing = useRef(false);
  const skipNextToAmountReset = useRef(false);
  const [entryType, setEntryType] = useState<EntryType>("Expense");
  const [date, setDate] = useState(todayIso);
  const [amount, setAmount] = useState(defaultAmount);
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [toAmount, setToAmount] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [accountLimit] = useState(readAccountPickerLimit);
  const [recentVersion, setRecentVersion] = useState(0);
  const recentLedger = useResource<Transaction[]>(
    (signal) => api.transactions.list({ limit: 50 }, signal),
    [],
  );
  const recentAccountIds = useMemo(
    () =>
      mergeRecentAccountIds(
        readRecentAccountIds(),
        (recentLedger.data ?? []).flatMap((transaction) => [
          transaction.accountId,
          ...(transaction.toAccountId ? [transaction.toAccountId] : []),
        ]),
      ),
    // recentVersion re-reads the localStorage order after a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recentLedger.data, recentVersion],
  );

  const availableAccounts = transactableAccounts(accounts);
  const selectedAccount = availableAccounts.find((account) => account.id === accountId);
  const counterAccounts = availableAccounts.filter((account) => account.id !== accountId);
  const targetAccount = counterAccounts.find((account) => account.id === toAccountId);
  const categoryKind = categoryKindFor(entryType);
  const categoryOptions = categories.filter(
    (category) => !category.archived && category.kind === categoryKind,
  );
  const crossCurrency =
    selectedAccount !== undefined &&
    targetAccount !== undefined &&
    selectedAccount.currency !== targetAccount.currency;

  useEffect(() => {
    if (availableAccounts.length === 0) return;
    if (!availableAccounts.some((account) => account.id === accountId)) {
      setAccountId(availableAccounts[0].id);
    }
  }, [availableAccounts, accountId]);

  useEffect(() => {
    if (categoryKind === null) {
      if (categoryId !== "") setCategoryId("");
      return;
    }
    if (!categoryOptions.some((category) => category.id === categoryId)) {
      setCategoryId(categoryOptions[0]?.id ?? "");
    }
  }, [categoryKind, categoryOptions, categoryId]);

  useEffect(() => {
    if (entryType !== "Transfer") {
      if (toAccountId !== "") setToAccountId("");
      return;
    }
    if (!counterAccounts.some((account) => account.id === toAccountId)) {
      setToAccountId(counterAccounts[0]?.id ?? "");
    }
  }, [entryType, counterAccounts, toAccountId]);

  useEffect(() => {
    if (skipNextToAmountReset.current) {
      skipNextToAmountReset.current = false;
      return;
    }
    setToAmount("");
  }, [accountId, toAccountId]);

  useEffect(() => {
    if (editing) {
      wasEditing.current = true;
      skipNextToAmountReset.current = true;
      setEntryType(API_TO_TYPE[editing.type]);
      setDate(editing.date);
      setAmount(String(editing.amount));
      setAccountId(editing.accountId);
      setCategoryId(editing.categoryId ?? "");
      setToAccountId(editing.toAccountId ?? "");
      setToAmount(editing.toAmount !== undefined ? String(editing.toAmount) : "");
      setDescription(editing.description ?? "");
      setTags((editing.tags ?? []).join(", "));
      setError(null);
      return;
    }
    if (!wasEditing.current) return;
    wasEditing.current = false;
    setEntryType("Expense");
    setDate(todayIso());
    setAmount(defaultAmount);
    setAccountId("");
    setCategoryId("");
    setToAccountId("");
    setToAmount("");
    setDescription("");
    setTags("");
    setError(null);
  }, [editing, defaultAmount]);

  useEffect(() => {
    if (!slipOpen) return;
    const firstField = formRef.current?.querySelector<HTMLElement>("input, select, button");
    firstField?.focus();
  }, [slipOpen]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (availableAccounts.length === 0) {
      setError("Create an account before recording an entry.");
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount === 0) {
      setError("Enter a non-zero amount.");
      return;
    }
    if (entryType !== "Adjustment" && numericAmount <= 0) {
      setError("Amount must be greater than zero.");
      return;
    }
    if (entryType === "Adjustment" && description.trim() === "") {
      setError("Adjustments require a description.");
      return;
    }
    if (categoryKind !== null && categoryId === "") {
      setError("Choose a category.");
      return;
    }
    if (entryType === "Transfer" && toAccountId === "") {
      setError("Choose a counter account.");
      return;
    }
    if (crossCurrency && !(Number(toAmount) > 0)) {
      setError("Enter the amount received in the counter account currency.");
      return;
    }

    const input: TransactionInput = {
      date,
      type: TYPE_TO_API[entryType],
      accountId,
      amount: numericAmount,
    };
    if (categoryKind !== null) input.categoryId = categoryId;
    if (entryType === "Transfer") {
      input.toAccountId = toAccountId;
      if (crossCurrency) input.toAmount = Number(toAmount);
    }
    const trimmedDescription = description.trim();
    if (trimmedDescription !== "") input.description = trimmedDescription;
    const tagList = tags
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag !== "");
    if (tagList.length > 0) input.tags = tagList;
    if (editing && editing.originalAmount !== undefined && editing.originalCurrency) {
      input.originalAmount = editing.originalAmount;
      input.originalCurrency = editing.originalCurrency;
      if (editing.originalRate !== undefined) input.originalRate = editing.originalRate;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.transactions.update(editing.id, input);
        rememberAccountUse([
          accountId,
          ...(entryType === "Transfer" && toAccountId !== "" ? [toAccountId] : []),
        ]);
        setRecentVersion((version) => version + 1);
        recentLedger.reload();
        showToast("Entry updated");
        onCreated();
        onCancelEdit?.();
      } else {
        await api.transactions.create(input);
        rememberAccountUse([
          accountId,
          ...(entryType === "Transfer" && toAccountId !== "" ? [toAccountId] : []),
        ]);
        setRecentVersion((version) => version + 1);
        recentLedger.reload();
        setAmount("");
        setDescription("");
        setTags("");
        setToAmount("");
        showToast("Entry recorded");
        onCreated();
      }
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside
      className={slipOpen ? "slip open" : "slip"}
      id="quick-add"
      aria-label={editing ? "Edit entry" : "New entry"}
    >
      <div className="slip-head">
        <h2 className="slip-title">{editing ? "Edit entry" : "New entry"}</h2>
        <p className="slip-note">{editing ? "Saving updates this entry in the ledger." : note}</p>
      </div>
      <form ref={formRef} className="slip-body" onSubmit={handleSubmit}>
        <Segmented
          options={ENTRY_TYPES}
          value={entryType}
          onChange={setEntryType}
          ariaLabel="Entry type"
        />

        <div className="field">
          <label htmlFor={`${ids}-date`}>Date</label>
          <input
            id={`${ids}-date`}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor={`${ids}-amount`}>Amount</label>
          <div className="amount-input">
            <input
              id={`${ids}-amount`}
              inputMode="decimal"
              type="number"
              step="0.01"
              min={entryType === "Adjustment" ? undefined : "0.01"}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
            <span className="cur">{selectedAccount?.currency ?? "—"}</span>
          </div>
          {entryType === "Adjustment" ? (
            <span className="field-hint">Use a negative amount to correct a surplus.</span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor={`${ids}-account`}>Account</label>
          {availableAccounts.length === 0 ? (
            <p className="field-hint">No accounts available</p>
          ) : (
            <AccountCombobox
              id={`${ids}-account`}
              accounts={availableAccounts}
              value={accountId}
              recentIds={recentAccountIds}
              limit={accountLimit}
              onChange={setAccountId}
            />
          )}
        </div>

        {categoryKind !== null ? (
          <div className="field">
            <label htmlFor={`${ids}-category`}>Category</label>
            <select
              id={`${ids}-category`}
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              required
            >
              {categoryOptions.length === 0 ? <option value="">No categories available</option> : null}
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {entryType === "Transfer" ? (
          <>
            <div className="field">
              <label htmlFor={`${ids}-counter`}>Counter account</label>
              <select
                id={`${ids}-counter`}
                value={toAccountId}
                onChange={(event) => setToAccountId(event.target.value)}
                required
              >
                {counterAccounts.length === 0 ? (
                  <option value="">No other accounts</option>
                ) : null}
                {counterAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} · {account.currency}
                  </option>
                ))}
              </select>
            </div>

            {crossCurrency ? (
              <div className="field">
                <label htmlFor={`${ids}-to-amount`}>
                  Amount received{targetAccount ? ` (${targetAccount.currency})` : ""}
                </label>
                <input
                  id={`${ids}-to-amount`}
                  inputMode="decimal"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={toAmount}
                  onChange={(event) => setToAmount(event.target.value)}
                  required
                />
              </div>
            ) : null}
          </>
        ) : null}

        <div className="field">
          <label htmlFor={`${ids}-description`}>Description</label>
          <input
            id={`${ids}-description`}
            placeholder={notePlaceholder}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor={`${ids}-tags`}>Tags</label>
          <input
            id={`${ids}-tags`}
            placeholder="Comma separated"
            value={tags}
            onChange={(event) => setTags(event.target.value)}
          />
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <button
          className="btn primary"
          type="submit"
          disabled={saving || availableAccounts.length === 0}
        >
          {saving
            ? editing
              ? "Saving…"
              : "Recording…"
            : editing
              ? "Save changes"
              : "Record entry"}
        </button>
        {editing ? (
          <button
            className="btn ghost"
            type="button"
            disabled={saving}
            onClick={() => onCancelEdit?.()}
          >
            Cancel
          </button>
        ) : null}
      </form>
    </aside>
  );
}
