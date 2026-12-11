import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  api,
  type AccountRecord,
  type ProjectionRow,
  type RecurringTemplateInput,
  type RecurringTemplateRecord,
} from "../api/client";
import { PageHeader } from "../components/PageHeader";
import { formatShortDate, todayIso } from "../lib/dates";
import { messageFor } from "../lib/errors";
import { formatNative, formatNumber } from "../lib/money";
import { useResource } from "../lib/useResource";
import { useAccounts } from "../state/AccountsProvider";
import { useUi } from "../state/UiProvider";
import type { Currency, RecurringTemplate, TransactionType } from "../types";

type TemplateType = RecurringTemplate["type"];
type Cadence = RecurringTemplate["cadence"];

interface TemplateForm {
  name: string;
  type: TemplateType;
  accountId: string;
  toAccountId: string;
  amount: string;
  categoryId: string;
  cadence: Cadence;
  intervalMonths: string;
  startDate: string;
  endDate: string;
  dayOfMonth: string;
  active: boolean;
}

const TEMPLATE_TYPES: readonly TemplateType[] = ["EXPENSE", "INCOME", "TRANSFER"];

const CADENCES: readonly { value: Cadence; label: string }[] = [
  { value: "MONTHLY", label: "Monthly" },
  { value: "QUARTERLY", label: "Quarterly" },
  { value: "YEARLY", label: "Yearly" },
  { value: "EVERY_N_MONTHS", label: "Every N months" },
];

const TYPE_LABELS: Record<TransactionType, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
  ADJUSTMENT: "Adjustment",
};

function isTransactable(account: AccountRecord): boolean {
  return (
    account.status === "ACTIVE" &&
    account.type !== "FIXED_DEPOSIT" &&
    account.type !== "MONEY_MARKET"
  );
}

function typeChipClass(type: TemplateType): string {
  if (type === "INCOME") return "chip green";
  if (type === "EXPENSE") return "chip red";
  return "chip blue";
}

function cadenceLabel(template: RecurringTemplateRecord): string {
  if (template.cadence === "MONTHLY") return "Monthly";
  if (template.cadence === "QUARTERLY") return "Quarterly";
  if (template.cadence === "YEARLY") return "Yearly";
  return `Every ${template.intervalMonths} ${
    template.intervalMonths === 1 ? "month" : "months"
  }`;
}

function dateRangeLabel(template: RecurringTemplateRecord): string {
  return template.endDate
    ? `${template.startDate} → ${template.endDate}`
    : `${template.startDate} onwards`;
}

function amountLabel(amount: number, currency: Currency | undefined): string {
  return currency ? formatNative(amount, currency) : formatNumber(amount);
}

function emptyForm(): TemplateForm {
  return {
    name: "",
    type: "EXPENSE",
    accountId: "",
    toAccountId: "",
    amount: "",
    categoryId: "",
    cadence: "MONTHLY",
    intervalMonths: "3",
    startDate: todayIso(),
    endDate: "",
    dayOfMonth: "",
    active: true,
  };
}

function formFromTemplate(template: RecurringTemplateRecord): TemplateForm {
  return {
    name: template.name,
    type: template.type,
    accountId: template.accountId,
    toAccountId: template.toAccountId ?? "",
    amount: String(template.amount),
    categoryId: template.categoryId ?? "",
    cadence: template.cadence,
    intervalMonths: String(template.intervalMonths),
    startDate: template.startDate,
    endDate: template.endDate ?? "",
    dayOfMonth: String(template.dayOfMonth),
    active: template.active,
  };
}

/** The one place that decides which optional fields leave the browser. */
function buildInput(form: TemplateForm): RecurringTemplateInput {
  const input: RecurringTemplateInput = {
    name: form.name.trim(),
    type: form.type,
    accountId: form.accountId,
    amount: Number(form.amount),
    cadence: form.cadence,
    startDate: form.startDate,
    active: form.active,
  };

  if (form.type === "TRANSFER") {
    if (form.toAccountId !== "") input.toAccountId = form.toAccountId;
  } else if (form.categoryId !== "") {
    input.categoryId = form.categoryId;
  }

  if (form.cadence === "EVERY_N_MONTHS") {
    input.intervalMonths = Number(form.intervalMonths);
  }
  if (form.endDate !== "") input.endDate = form.endDate;
  if (form.dayOfMonth.trim() !== "") input.dayOfMonth = Number(form.dayOfMonth);

  return input;
}

export function Recurring() {
  const ids = useId();
  const { accounts, accountById, reload: reloadAccounts } = useAccounts();
  const { showToast } = useUi();
  const templates = useResource<RecurringTemplateRecord[]>(
    (signal) => api.recurringTemplates.list(signal),
    [],
  );
  const categories = useResource(
    (signal) => api.categories.list(false, signal),
    [],
  );
  const projection = useResource<ProjectionRow[]>(
    (signal) => api.recurringTemplates.projection({}, signal),
    [],
  );

  const [form, setForm] = useState<TemplateForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const formSectionRef = useRef<HTMLElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const rows = templates.data ?? [];
  const accountOptions = useMemo(() => accounts.filter(isTransactable), [accounts]);
  const selectedAccount = accountById(form.accountId);

  const counterAccountOptions = useMemo(
    () =>
      selectedAccount
        ? accountOptions.filter(
            (account) =>
              account.id !== selectedAccount.id &&
              account.currency === selectedAccount.currency,
          )
        : [],
    [accountOptions, selectedAccount],
  );

  const categoryKind = form.type === "TRANSFER" ? null : form.type;
  const categoryOptions = useMemo(
    () =>
      categoryKind === null
        ? []
        : (categories.data ?? []).filter(
            (category) => !category.archived && category.kind === categoryKind,
          ),
    [categoryKind, categories.data],
  );

  useEffect(() => {
    if (accountOptions.length === 0) return;
    if (accountOptions.some((account) => account.id === form.accountId)) return;
    setForm((current) => ({ ...current, accountId: accountOptions[0].id }));
  }, [accountOptions, form.accountId]);

  useEffect(() => {
    if (form.type !== "TRANSFER") {
      if (form.toAccountId !== "") {
        setForm((current) => ({ ...current, toAccountId: "" }));
      }
      return;
    }
    if (counterAccountOptions.some((account) => account.id === form.toAccountId)) return;
    setForm((current) => ({
      ...current,
      toAccountId: counterAccountOptions[0]?.id ?? "",
    }));
  }, [form.type, form.toAccountId, counterAccountOptions]);

  useEffect(() => {
    if (categories.loading) return;
    if (categoryKind === null) {
      if (form.categoryId !== "") {
        setForm((current) => ({ ...current, categoryId: "" }));
      }
      return;
    }
    if (categoryOptions.some((category) => category.id === form.categoryId)) return;
    setForm((current) => ({ ...current, categoryId: categoryOptions[0]?.id ?? "" }));
  }, [categories.loading, categoryKind, categoryOptions, form.categoryId]);

  const projectionTotal = projection.data?.length ?? 0;
  const projectionShown = Math.min(projectionTotal, 12);

  const projectionGroups = useMemo(() => {
    const groups: { date: string; rows: ProjectionRow[] }[] = [];
    for (const row of (projection.data ?? []).slice(0, 12)) {
      const last = groups[groups.length - 1];
      if (last && last.date === row.date) {
        last.rows.push(row);
      } else {
        groups.push({ date: row.date, rows: [row] });
      }
    }
    return groups;
  }, [projection.data]);

  function updateField<K extends keyof TemplateForm>(key: K, value: TemplateForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function accountName(id: string | undefined): string {
    return id ? accountById(id)?.name ?? id : "—";
  }

  function focusForm() {
    formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    nameInputRef.current?.focus({ preventScroll: true });
  }

  function startEdit(template: RecurringTemplateRecord) {
    setEditingId(template.id);
    setForm(formFromTemplate(template));
    setFormError(null);
    formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    nameInputRef.current?.focus({ preventScroll: true });
  }

  function stopEdit() {
    setEditingId(null);
    setForm(emptyForm());
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (accountOptions.length === 0) {
      setFormError("Create an active savings or checking account first.");
      return;
    }

    const input = buildInput(form);
    if (input.name === "") {
      setFormError("Template name is required.");
      return;
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      setFormError("Amount must be greater than zero.");
      return;
    }
    if (form.type === "TRANSFER") {
      if (!input.toAccountId) {
        setFormError("Choose a counter account.");
        return;
      }
    } else if (!input.categoryId) {
      setFormError("Choose a category.");
      return;
    }
    if (
      form.cadence === "EVERY_N_MONTHS" &&
      (input.intervalMonths === undefined ||
        !Number.isInteger(input.intervalMonths) ||
        input.intervalMonths < 1)
    ) {
      setFormError("Interval must be a whole number of months.");
      return;
    }
    if (input.endDate !== undefined && input.endDate < input.startDate) {
      setFormError("End date must be on or after the start date.");
      return;
    }

    setSaving(true);
    try {
      if (editingId !== null) {
        await api.recurringTemplates.update(editingId, input);
        showToast("Template updated");
      } else {
        await api.recurringTemplates.create(input);
        showToast("Template added");
      }
      setEditingId(null);
      setForm(emptyForm());
      templates.reload();
      projection.reload();
    } catch (caught) {
      setFormError(messageFor(caught));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(template: RecurringTemplateRecord) {
    setActionError(null);
    setBusyId(template.id);
    try {
      const input = buildInput({
        ...formFromTemplate(template),
        active: !template.active,
      });
      await api.recurringTemplates.update(template.id, input);
      showToast(template.active ? "Template deactivated" : "Template activated");
      templates.reload();
      projection.reload();
    } catch (caught) {
      setActionError(messageFor(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(template: RecurringTemplateRecord) {
    if (!window.confirm(`Delete ${template.name}?`)) return;
    setActionError(null);
    setBusyId(template.id);
    try {
      await api.recurringTemplates.remove(template.id);
      showToast("Template deleted");
      if (editingId === template.id) {
        setEditingId(null);
        setForm(emptyForm());
      }
      templates.reload();
      projection.reload();
    } catch (caught) {
      setActionError(messageFor(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function handleGenerate() {
    setActionError(null);
    setGenerating(true);
    try {
      const result = await api.recurringTemplates.generate();
      showToast(
        `Recorded ${result.generated} due ${
          result.generated === 1 ? "entry" : "entries"
        }`,
      );
      templates.reload();
      projection.reload();
      reloadAccounts();
    } catch (caught) {
      setActionError(messageFor(caught));
    } finally {
      setGenerating(false);
    }
  }

  const selectedCurrency = selectedAccount?.currency;

  return (
    <>
      <PageHeader kicker="Rhythm" title="Recurring">
        <button
          className="btn primary"
          type="button"
          onClick={handleGenerate}
          disabled={generating}
        >
          {generating ? "Recording…" : "Record due entries"}
        </button>
      </PageHeader>

      <div className="content">
        <p className="note" style={{ maxWidth: 780, margin: "0 0 8px" }}>
          Templates generate entries on their own schedule. Only active templates run,
          and transfers need a counter account in the same currency.
        </p>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Templates</h2>
            <span className="panel-sub">{rows.length} in total</span>
          </div>

          {templates.error ? (
            <p className="form-error" role="alert">
              {messageFor(templates.error)}
            </p>
          ) : null}
          {actionError ? (
            <p className="form-error" role="alert">
              {actionError}
            </p>
          ) : null}
          {templates.loading && rows.length === 0 ? (
            <p className="panel-sub" role="status">
              Loading templates…
            </p>
          ) : null}
          {!templates.loading && !templates.error && rows.length === 0 ? (
            <p className="panel-sub">
              No recurring templates yet.{" "}
              <button className="btn small ghost" type="button" onClick={focusForm}>
                Add the first one
              </button>
            </p>
          ) : null}

          {rows.length > 0 ? (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Template</th>
                  <th className="hide-sm">Type</th>
                  <th className="num">Amount</th>
                  <th className="hide-sm">Account</th>
                  <th className="hide-sm">Cadence</th>
                  <th className="hide-sm num">Day</th>
                  <th className="hide-sm">Dates</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((template) => (
                  <tr key={template.id}>
                    <td>
                      <div className="acct-name">{template.name}</div>
                    </td>
                    <td className="hide-sm">
                      <span className={typeChipClass(template.type)}>
                        {TYPE_LABELS[template.type]}
                      </span>
                    </td>
                    <td className="num">
                      <span className="native">
                        {amountLabel(
                          template.amount,
                          accountById(template.accountId)?.currency,
                        )}
                      </span>
                    </td>
                    <td className="hide-sm">
                      {accountName(template.accountId)}
                      {template.type === "TRANSFER" && template.toAccountId
                        ? ` → ${accountName(template.toAccountId)}`
                        : ""}
                    </td>
                    <td className="hide-sm">{cadenceLabel(template)}</td>
                    <td className="hide-sm num">{template.dayOfMonth}</td>
                    <td className="hide-sm">{dateRangeLabel(template)}</td>
                    <td>
                      <span className={template.active ? "chip green" : "chip"}>
                        {template.active ? "Active" : "Paused"}
                      </span>
                    </td>
                    <td className="num">
                      <div className="row-actions">
                        <button
                          className="btn small ghost"
                          type="button"
                          aria-label={`Edit ${template.name}`}
                          onClick={() => startEdit(template)}
                        >
                          Edit
                        </button>
                        <button
                          className="btn small ghost"
                          type="button"
                          aria-label={`${
                            template.active ? "Deactivate" : "Activate"
                          } ${template.name}`}
                          disabled={busyId === template.id}
                          onClick={() => handleToggle(template)}
                        >
                          {busyId === template.id
                            ? "Saving…"
                            : template.active
                              ? "Deactivate"
                              : "Activate"}
                        </button>
                        <button
                          className="btn small danger"
                          type="button"
                          aria-label={`Delete ${template.name}`}
                          disabled={busyId === template.id}
                          onClick={() => handleDelete(template)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </section>

        <div className="cols">
          <div>
            <section className="panel" ref={formSectionRef} id="template-form">
              <div className="panel-head">
                <h2 className="panel-title">
                  {editingId !== null ? "Edit template" : "New template"}
                </h2>
                <span className="panel-sub">
                  {editingId !== null ? "Rewrites the schedule" : "Generates future entries"}
                </span>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor={`${ids}-name`}>Name</label>
                    <input
                      id={`${ids}-name`}
                      ref={nameInputRef}
                      placeholder="e.g. Rent"
                      value={form.name}
                      onChange={(event) => updateField("name", event.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-type`}>Type</label>
                    <select
                      id={`${ids}-type`}
                      value={form.type}
                      onChange={(event) =>
                        updateField("type", event.target.value as TemplateType)
                      }
                    >
                      {TEMPLATE_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-account`}>Account</label>
                    <select
                      id={`${ids}-account`}
                      value={form.accountId}
                      onChange={(event) => updateField("accountId", event.target.value)}
                      required
                    >
                      <option value="" disabled>
                        {accountOptions.length === 0
                          ? "No transactable accounts"
                          : "Select an account"}
                      </option>
                      {accountOptions.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name} · {account.currency}
                        </option>
                      ))}
                    </select>
                  </div>

                  {form.type === "TRANSFER" ? (
                    <div className="field">
                      <label htmlFor={`${ids}-counter`}>Counter account</label>
                      <select
                        id={`${ids}-counter`}
                        value={form.toAccountId}
                        onChange={(event) =>
                          updateField("toAccountId", event.target.value)
                        }
                        required
                      >
                        <option value="" disabled>
                          {counterAccountOptions.length === 0
                            ? "No same-currency account"
                            : "Select a counter account"}
                        </option>
                        {counterAccountOptions.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name} · {account.currency}
                          </option>
                        ))}
                      </select>
                      <span className="field-hint">
                        Only active accounts in the same currency qualify.
                      </span>
                    </div>
                  ) : (
                    <div className="field">
                      <label htmlFor={`${ids}-category`}>Category</label>
                      <select
                        id={`${ids}-category`}
                        value={form.categoryId}
                        onChange={(event) =>
                          updateField("categoryId", event.target.value)
                        }
                        required
                      >
                        <option value="" disabled>
                          {categoryOptions.length === 0
                            ? "No categories for this type"
                            : "Select a category"}
                        </option>
                        {categoryOptions.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="field">
                    <label htmlFor={`${ids}-amount`}>Amount</label>
                    <div className="amount-input">
                      <input
                        id={`${ids}-amount`}
                        inputMode="decimal"
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={form.amount}
                        onChange={(event) =>
                          updateField("amount", event.target.value)
                        }
                        required
                      />
                      <span className="cur">{selectedCurrency ?? "—"}</span>
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-cadence`}>Cadence</label>
                    <select
                      id={`${ids}-cadence`}
                      value={form.cadence}
                      onChange={(event) =>
                        updateField("cadence", event.target.value as Cadence)
                      }
                    >
                      {CADENCES.map((cadence) => (
                        <option key={cadence.value} value={cadence.value}>
                          {cadence.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {form.cadence === "EVERY_N_MONTHS" ? (
                    <div className="field">
                      <label htmlFor={`${ids}-interval`}>Interval, months</label>
                      <input
                        id={`${ids}-interval`}
                        inputMode="numeric"
                        type="number"
                        step="1"
                        min="1"
                        value={form.intervalMonths}
                        onChange={(event) =>
                          updateField("intervalMonths", event.target.value)
                        }
                        required
                      />
                    </div>
                  ) : null}

                  <div className="field">
                    <label htmlFor={`${ids}-start-date`}>Start date</label>
                    <input
                      id={`${ids}-start-date`}
                      type="date"
                      value={form.startDate}
                      onChange={(event) =>
                        updateField("startDate", event.target.value)
                      }
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-end-date`}>End date</label>
                    <input
                      id={`${ids}-end-date`}
                      type="date"
                      min={form.startDate || undefined}
                      value={form.endDate}
                      onChange={(event) =>
                        updateField("endDate", event.target.value)
                      }
                    />
                    <span className="field-hint">Optional.</span>
                  </div>

                  <div className="field">
                    <label htmlFor={`${ids}-day`}>Day of month</label>
                    <input
                      id={`${ids}-day`}
                      inputMode="numeric"
                      type="number"
                      step="1"
                      min="1"
                      max="31"
                      placeholder="Start date's day"
                      value={form.dayOfMonth}
                      onChange={(event) =>
                        updateField("dayOfMonth", event.target.value)
                      }
                    />
                    <span className="field-hint">
                      Leave blank to use the start date's day.
                    </span>
                  </div>

                  <div className="field span-2">
                    <label className="check-row" htmlFor={`${ids}-active`}>
                      <input
                        id={`${ids}-active`}
                        type="checkbox"
                        checked={form.active}
                        onChange={(event) =>
                          updateField("active", event.target.checked)
                        }
                      />
                      Active
                    </label>
                    <span className="field-hint">
                      Inactive templates stay saved but generate nothing.
                    </span>
                  </div>
                </div>

                {formError ? (
                  <p className="form-error" role="alert">
                    {formError}
                  </p>
                ) : null}

                <div className="form-actions">
                  {editingId !== null ? (
                    <button
                      className="btn ghost"
                      type="button"
                      onClick={stopEdit}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                  ) : null}
                  <button
                    className="btn primary"
                    type="submit"
                    disabled={saving || accountOptions.length === 0}
                  >
                    {saving
                      ? "Saving…"
                      : editingId !== null
                        ? "Save changes"
                        : "Add template"}
                  </button>
                </div>
              </form>
            </section>
          </div>

          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Next three months</h2>
                <span className="panel-sub">
                  {projectionTotal > projectionShown
                    ? `Showing ${projectionShown} of ${projectionTotal}`
                    : `${projectionTotal} projected`}
                </span>
              </div>

              {projection.error ? (
                <p className="form-error" role="alert">
                  {messageFor(projection.error)}
                </p>
              ) : null}
              {projection.loading && projection.data === undefined ? (
                <p className="panel-sub" role="status">
                  Loading projections…
                </p>
              ) : null}
              {!projection.loading &&
              !projection.error &&
              projectionGroups.length === 0 ? (
                <p className="panel-sub">No upcoming entries.</p>
              ) : null}

              {projectionGroups.map((group) => (
                <div key={group.date}>
                  <div className="tx-date">
                    <span>{formatShortDate(group.date)}</span>
                    <span className="day-total">
                      {group.rows.length}{" "}
                      {group.rows.length === 1 ? "entry" : "entries"}
                    </span>
                  </div>
                  {group.rows.map((row) => (
                    <div
                      className="projection-row"
                      key={`${row.templateId}-${row.date}`}
                    >
                      <div>
                        <div>{row.name}</div>
                        <div className="tx-meta">
                          {TYPE_LABELS[row.type]} · {accountName(row.accountId)}
                        </div>
                      </div>
                      <span className="amt">
                        {formatNative(row.amount, row.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
