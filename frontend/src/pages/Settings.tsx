import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, type AuditEventRecord } from "../api/client";
import { PageHeader } from "../components/PageHeader";
import { ThemePicker } from "../components/ThemePicker";
import { messageFor } from "../lib/errors";
import {
  ACCOUNT_PICKER_LIMITS,
  readAccountPickerLimit,
  readDateFormat,
  readDefaultRange,
  writeAccountPickerLimit,
  writeDateFormat,
  writeDefaultRange,
  type AccountPickerLimit,
  type DateFormat,
} from "../lib/preferences";
import { RANGES } from "../lib/series";
import { useResource } from "../lib/useResource";
import { useAuth } from "../state/AuthProvider";
import { useCurrency } from "../state/CurrencyProvider";
import { useRates } from "../state/RatesProvider";
import { useUi } from "../state/UiProvider";
import { CURRENCIES, type ChartRange, type Currency } from "../types";

const RANGE_LABELS: Record<ChartRange, string> = {
  "1M": "1 month",
  "6M": "6 months",
  "1Y": "1 year",
  "5Y": "5 years",
  All: "All",
};

function renderValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function describeChange(change: Record<string, unknown>): string {
  const field = typeof change.field === "string" ? change.field : "field";
  return `${field}: ${renderValue(change.before)} → ${renderValue(change.after)}`;
}

function describeEvent(event: AuditEventRecord): string {
  if (!event.changes || event.changes.length === 0) {
    return "No field changes recorded.";
  }
  const shown = event.changes.slice(0, 3).map(describeChange).join(" · ");
  const rest = event.changes.length - 3;
  return rest > 0 ? `${shown} · +${rest} more` : shown;
}

function formatActivityTime(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return at;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function SettingBlock({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="setting-block">
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </section>
  );
}

function SettingRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="setting-row">
      <div>
        <div className="label">{label}</div>
        <div className="hint">{hint}</div>
      </div>
      {children}
    </div>
  );
}

export function Settings() {
  const { logout } = useAuth();
  const { currency, setCurrency } = useCurrency();
  const { updatedLabel, reload: reloadRates } = useRates();
  const { showToast } = useUi();
  const settings = useResource(api.settings.get, []);
  const activity = useResource<AuditEventRecord[]>(
    (signal) => api.auditEvents.list(20, signal),
    [],
  );
  const [defaultCurrency, setDefaultCurrency] = useState<Currency | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const appliedDefaults = useRef(false);
  const [dateFormat, setDateFormat] = useState<DateFormat>(readDateFormat);
  const [defaultRange, setDefaultRange] = useState<ChartRange>(readDefaultRange);
  const [accountPickerLimit, setAccountPickerLimit] =
    useState<AccountPickerLimit>(readAccountPickerLimit);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [ratesBusy, setRatesBusy] = useState(false);
  const [rateError, setRateError] = useState<string | null>(null);

  useEffect(() => {
    if (!settings.data || appliedDefaults.current) return;
    appliedDefaults.current = true;
    setDefaultCurrency(settings.data.defaultDisplayCurrency);
    setCurrency(settings.data.defaultDisplayCurrency);
  }, [settings.data, setCurrency]);

  async function handleDefaultCurrency(next: Currency) {
    setSettingsError(null);
    setDefaultCurrency(next);
    setCurrency(next);
    try {
      await api.settings.update({ defaultDisplayCurrency: next });
      showToast("Default currency saved");
    } catch (caught) {
      setSettingsError(messageFor(caught));
    }
  }

  function handleDateFormat(next: DateFormat) {
    setDateFormat(next);
    writeDateFormat(next);
  }

  function handleDefaultRange(next: ChartRange) {
    setDefaultRange(next);
    writeDefaultRange(next);
  }

  function handleAccountPickerLimit(next: AccountPickerLimit) {
    setAccountPickerLimit(next);
    writeAccountPickerLimit(next);
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }
    setChangingPassword(true);
    try {
      await api.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("Password changed");
    } catch (caught) {
      setPasswordError(messageFor(caught));
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleSignOut() {
    try {
      await logout();
    } catch {
      showToast("Sign out failed. Try again.");
    }
  }

  async function handleRefreshRates() {
    setRateError(null);
    setRatesBusy(true);
    try {
      const result = await api.exchangeRates.refresh();
      reloadRates();
      showToast(`Refreshed ${result.generated} rate${result.generated === 1 ? "" : "s"}`);
    } catch (caught) {
      setRateError(messageFor(caught));
    } finally {
      setRatesBusy(false);
    }
  }

  async function handleBackfill() {
    setRateError(null);
    setRatesBusy(true);
    try {
      const result = await api.exchangeRates.backfill();
      reloadRates();
      showToast(`Backfilled ${result.generated} rate${result.generated === 1 ? "" : "s"}`);
    } catch (caught) {
      setRateError(messageFor(caught));
    } finally {
      setRatesBusy(false);
    }
  }

  return (
    <>
      <PageHeader kicker="Setup" title="Settings">
        <span className="panel-sub">Changes save as you go</span>
      </PageHeader>

      <div className="content">
        <div className="settings-grid">
          <SettingBlock
            title="Security"
            description="One user, one password. No registration screen exists."
          >
            <form className="slip-body" style={{ padding: 0 }} onSubmit={handleChangePassword}>
              <div className="field">
                <label htmlFor="settings-current-password">Current password</label>
                <input
                  id="settings-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="settings-new-password">New password</label>
                <input
                  id="settings-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                />
                <span className="field-hint">At least 8 characters.</span>
              </div>
              <div className="field">
                <label htmlFor="settings-confirm-password">Confirm new password</label>
                <input
                  id="settings-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </div>
              {passwordError ? (
                <p className="form-error" role="alert">
                  {passwordError}
                </p>
              ) : null}
              <button className="btn small primary" type="submit" disabled={changingPassword}>
                {changingPassword ? "Changing…" : "Change password"}
              </button>
            </form>

            <SettingRow label="Active session" hint="This browser session ends when you sign out">
              <button className="btn small ghost" type="button" onClick={handleSignOut}>
                Sign out
              </button>
            </SettingRow>
          </SettingBlock>

          <SettingBlock
            title="Display"
            description="Controls the default view. Each screen can still switch currency in its header."
          >
            <SettingRow label="Default currency" hint="SEK is the home currency for totals">
              <select
                className="inline-select"
                aria-label="Default currency"
                value={defaultCurrency ?? currency}
                onChange={(event) => void handleDefaultCurrency(event.target.value as Currency)}
              >
                {CURRENCIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </SettingRow>
            {settings.loading ? (
              <p className="panel-sub" role="status">
                Loading settings…
              </p>
            ) : null}
            {settings.error ? (
              <p className="form-error" role="alert">
                {messageFor(settings.error)}
              </p>
            ) : null}
            {settingsError ? (
              <p className="form-error" role="alert">
                {settingsError}
              </p>
            ) : null}
            <SettingRow
              label="Palette"
              hint="Applies to every screen and is remembered in this browser"
            >
              <ThemePicker />
            </SettingRow>
            <SettingRow label="Date format" hint="Business dates are stored as ISO dates">
              <select
                className="inline-select"
                aria-label="Date format"
                value={dateFormat}
                onChange={(event) => handleDateFormat(event.target.value as DateFormat)}
              >
                <option value="iso">2026-12-09</option>
                <option value="long">9 December 2026</option>
              </select>
            </SettingRow>
            <SettingRow label="Default chart range" hint="Used by the wealth chart on open">
              <select
                className="inline-select"
                aria-label="Default chart range"
                value={defaultRange}
                onChange={(event) => handleDefaultRange(event.target.value as ChartRange)}
              >
                {RANGES.map((option) => (
                  <option key={option} value={option}>
                    {RANGE_LABELS[option]}
                  </option>
                ))}
              </select>
            </SettingRow>
            <SettingRow
              label="Recent accounts"
              hint="Account pickers list this many recently used accounts, then Search all accounts"
            >
              <select
                className="inline-select"
                aria-label="Recent accounts"
                value={accountPickerLimit}
                onChange={(event) =>
                  handleAccountPickerLimit(Number(event.target.value) as AccountPickerLimit)
                }
              >
                {ACCOUNT_PICKER_LIMITS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </SettingRow>
          </SettingBlock>

          <SettingBlock
            title="Organisations"
            description="Banks and institutions accounts can reference, with an optional country."
          >
            <SettingRow label="Manage organisations" hint="Add, rename, archive, and restore">
              <Link className="btn small" to="/organisations">
                Open
              </Link>
            </SettingRow>
          </SettingBlock>

          <SettingBlock
            title="Exchange rates"
            description="One source, one pair per currency, stored once per day."
          >
            <SettingRow label="Source" hint="Frankfurter v2 · no API key · MIT licence">
              <span className="chip green">Connected</span>
            </SettingRow>
            <SettingRow label="Last update" hint={`Latest rate ${updatedLabel}`}>
              <button
                className="btn small"
                type="button"
                onClick={() => void handleRefreshRates()}
                disabled={ratesBusy}
              >
                {ratesBusy ? "Refreshing…" : "Refresh now"}
              </button>
            </SettingRow>
            <SettingRow
              label="Stored pairs"
              hint="USD to SEK and USD to LKR. Cross rates are derived."
            >
              <span className="chip">2 pairs</span>
            </SettingRow>
            <SettingRow label="Missing dates" hint="Holidays reuse the latest earlier rate">
              <span className="chip">Forward fill</span>
            </SettingRow>
            <SettingRow label="History" hint="Backfill reaches five years at first run">
              <button
                className="btn small ghost"
                type="button"
                onClick={() => void handleBackfill()}
                disabled={ratesBusy}
              >
                Backfill
              </button>
            </SettingRow>
            {rateError ? (
              <p className="form-error" role="alert">
                {rateError}
              </p>
            ) : null}
          </SettingBlock>

          <SettingBlock title="Data" description="Your ledger leaves only when you export it.">
            <SettingRow
              label="Full export"
              hint="Accounts, entries, deposits, categories, rates as JSON"
            >
              <a
                className="btn small"
                href={api.export.jsonUrl()}
                target="_blank"
                rel="noreferrer"
              >
                Export JSON
              </a>
            </SettingRow>
            <SettingRow label="Transactions" hint="CSV with one row per entry">
              <a
                className="btn small"
                href={api.export.transactionsCsvUrl()}
                download
              >
                Export CSV
              </a>
            </SettingRow>
          </SettingBlock>

          <SettingBlock
            title="Recent activity"
            description="The last 20 changes the server recorded."
          >
            {activity.loading ? (
              <p className="panel-sub" role="status">
                Loading activity…
              </p>
            ) : null}
            {activity.error ? (
              <p className="form-error" role="alert">
                {messageFor(activity.error)}
              </p>
            ) : null}
            {!activity.loading && !activity.error && (activity.data?.length ?? 0) === 0 ? (
              <p className="panel-sub">No activity recorded yet.</p>
            ) : null}
            {activity.data && activity.data.length > 0 ? (
              <ul className="activity-list">
                {activity.data.map((event) => (
                  <li key={event.id}>
                    <div className="activity-head">
                      <span className="chip">{event.action}</span>
                      <span className="activity-entity">{event.entityType.toLowerCase()}</span>
                      <time className="activity-time" dateTime={event.at}>
                        {formatActivityTime(event.at)}
                      </time>
                    </div>
                    <div className="activity-detail">{describeEvent(event)}</div>
                  </li>
                ))}
              </ul>
            ) : null}
          </SettingBlock>
        </div>
      </div>
    </>
  );
}
