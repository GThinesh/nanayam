import { useMemo, useState } from "react";
import { api, type IncomeProjection } from "../api/client";
import { CurrencySwitch } from "../components/CurrencySwitch";
import { IncomeChart, type IncomeSeries } from "../components/IncomeChart";
import { IncomeTable } from "../components/IncomeTable";
import { PageHeader } from "../components/PageHeader";
import { Segmented, type SegmentedOption } from "../components/Segmented";
import { addMonthsIso, formatShortDate, todayIso } from "../lib/dates";
import { messageFor } from "../lib/errors";
import { formatNative, formatNumber } from "../lib/money";
import { useResource } from "../lib/useResource";
import { useCurrency } from "../state/CurrencyProvider";

type IncomeRange = "6M" | "1Y" | "2Y" | "All";
type IncomeTab = "cash-in" | "accrual";
type ChartMode = "monthly" | "cumulative";
type IncomeView = "chart" | "table";

const RANGE_OPTIONS: readonly { value: IncomeRange; label: string }[] = [
  { value: "6M", label: "6M" },
  { value: "1Y", label: "1Y" },
  { value: "2Y", label: "2Y" },
  { value: "All", label: "All" },
];

const RANGE_LABELS: Record<IncomeRange, string> = {
  "6M": "next 6 months",
  "1Y": "next 12 months",
  "2Y": "next 2 years",
  All: "next 5 years",
};

const RANGE_MONTHS: Record<IncomeRange, number> = { "6M": 6, "1Y": 12, "2Y": 24, All: 60 };

const TAB_OPTIONS: readonly SegmentedOption<IncomeTab>[] = [
  { value: "cash-in", label: "Cash in" },
  { value: "accrual", label: "Accrual" },
];

const MODE_OPTIONS: readonly SegmentedOption<ChartMode>[] = [
  { value: "monthly", label: "Monthly" },
  { value: "cumulative", label: "Cumulative" },
];

const VIEW_OPTIONS: readonly SegmentedOption<IncomeView>[] = [
  { value: "chart", label: "Chart" },
  { value: "table", label: "Table" },
];

function monthLabel(month: string, withYear: boolean): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString(
    "en-GB",
    withYear ? { month: "short", year: "2-digit" } : { month: "short" },
  );
}

export function Income() {
  const { currency } = useCurrency();
  const [range, setRange] = useState<IncomeRange>("1Y");
  const [tab, setTab] = useState<IncomeTab>("cash-in");
  const [mode, setMode] = useState<ChartMode>("monthly");
  const [view, setView] = useState<IncomeView>("chart");
  const [sources, setSources] = useState({
    interest: true,
    recurring: true,
    moneyMarket: true,
  });

  const from = useMemo(() => todayIso(), []);
  const to = useMemo(() => addMonthsIso(from, RANGE_MONTHS[range]), [from, range]);

  const projection = useResource<IncomeProjection>(
    (signal) => api.reports.income({ currency, from, to }, signal),
    [currency, from, to],
  );

  const data = projection.data;
  const months = (tab === "cash-in" ? data?.cashIn : data?.accrual) ?? [];
  const withYear = range === "2Y" || range === "All";
  const labels = useMemo(
    () => months.map((month) => monthLabel(month.month, withYear)),
    [months, withYear],
  );

  const series = useMemo<IncomeSeries[]>(() => {
    const rows: IncomeSeries[] = [];
    if (tab === "cash-in") {
      if (sources.interest) {
        rows.push({
          label: "FD interest",
          tone: 1,
          values: months.map((month) => month.fdInterest),
        });
      }
      if (sources.recurring) {
        rows.push({
          label: "Recurring income",
          tone: 2,
          values: months.map((month) => month.recurringIncome),
        });
      }
    } else {
      if (sources.interest) {
        rows.push({
          label: "FD interest",
          tone: 1,
          values: months.map((month) => month.fdInterest),
        });
      }
      if (sources.moneyMarket) {
        rows.push({
          label: "Money market",
          tone: 3,
          values: months.map((month) => month.moneyMarketInterest),
        });
      }
    }
    return rows;
  }, [tab, sources, months]);

  const total = useMemo(
    () =>
      series.reduce(
        (sum, item) => sum + item.values.reduce((rowSum, value) => rowSum + value, 0),
        0,
      ),
    [series],
  );

  const events = useMemo(
    () => (data?.events ?? []).filter((event) => event.date >= from),
    [data, from],
  );
  const nextEvent = events[0];

  function toggle(key: keyof typeof sources) {
    setSources((current) => ({ ...current, [key]: !current[key] }));
  }

  return (
    <>
      <PageHeader kicker="Forecast" title="Income">
        <CurrencySwitch />
      </PageHeader>

      <div className="content">
        <section className="income-summary">
          <div>
            <div className="label">
              {tab === "cash-in" ? "Expected cash income" : "Expected interest earned"}
            </div>
            <div className="income-figure">
              {formatNumber(total, 0)} <span className="cur">{currency}</span>
            </div>
            <div className="income-range">{RANGE_LABELS[range]}</div>
          </div>
          <div>
            <div className="label">Next income</div>
            {nextEvent ? (
              <div className="income-next">
                {formatShortDate(nextEvent.date)} · {nextEvent.label} ·{" "}
                {formatNative(nextEvent.nativeAmount, nextEvent.nativeCurrency)}
              </div>
            ) : (
              <div className="income-next">Nothing scheduled in this range</div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <Segmented
              options={TAB_OPTIONS}
              value={tab}
              onChange={setTab}
              ariaLabel="Income view"
            />
            <div className="range" role="group" aria-label="Income range">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={range === option.value}
                  onClick={() => setRange(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="income-controls">
            <div className="income-sources">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={sources.interest}
                  onChange={() => toggle("interest")}
                />
                {tab === "cash-in" ? "Interest" : "Fixed deposits"}
              </label>
              {tab === "cash-in" ? (
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={sources.recurring}
                    onChange={() => toggle("recurring")}
                  />
                  Recurring income
                </label>
              ) : (
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={sources.moneyMarket}
                    onChange={() => toggle("moneyMarket")}
                  />
                  Money market
                </label>
              )}
            </div>
            <div className="income-view-controls">
              <Segmented
                className="seg income-mode"
                options={MODE_OPTIONS}
                value={mode}
                onChange={setMode}
                ariaLabel="Chart style"
              />
              <Segmented
                className="seg income-mode"
                options={VIEW_OPTIONS}
                value={view}
                onChange={setView}
                ariaLabel="Income display"
              />
            </div>
          </div>

          {projection.error ? (
            <p className="form-error" role="alert">
              {messageFor(projection.error)}
            </p>
          ) : null}
          {projection.loading && data === undefined ? (
            <p className="panel-sub" role="status">
              Loading income…
            </p>
          ) : null}
          {data && series.length === 0 ? (
            <p className="panel-sub">Choose at least one source to see the forecast.</p>
          ) : null}
          {data && series.length > 0 && total === 0 ? (
            <p className="panel-sub">
              No future income in this range. Add a fixed deposit, a money market account, or a
              recurring income template.
            </p>
          ) : null}
          {data && total > 0 ? (
            <>
              {view === "chart" ? (
                <div className="income-chart-wrap">
                  <IncomeChart
                    months={labels}
                    series={series}
                    cumulative={mode === "cumulative"}
                    currency={currency}
                  />
                </div>
              ) : (
                <IncomeTable
                  months={labels}
                  series={series}
                  cumulative={mode === "cumulative"}
                  currency={currency}
                />
              )}
              <div className="income-legend">
                {series.map((item) => (
                  <span key={item.label}>
                    <i className={`income-swatch tone-${item.tone}`} />
                    {item.label}
                  </span>
                ))}
              </div>
              <p className="field-hint">
                Accrual uses each account's current rate and the latest exchange rate. Cash in uses
                contracted deposit interest and scheduled templates.
              </p>
            </>
          ) : null}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Upcoming income</h2>
            <span className="panel-sub">
              {events.length === 0 ? "None scheduled" : `${events.length} scheduled`}
            </span>
          </div>

          {events.length === 0 ? (
            <p className="panel-sub">No scheduled cash income in this range.</p>
          ) : (
            <div className="income-list">
              {events.slice(0, 12).map((event) => (
                <div
                  className="income-row"
                  key={`${event.source}-${event.sourceId}-${event.date}`}
                >
                  <time dateTime={event.date}>{formatShortDate(event.date)}</time>
                  <div className="income-main">
                    <div className="label">{event.label}</div>
                    <span className="income-chip">{event.certainty.toLowerCase()}</span>
                  </div>
                  <span className="native">
                    {formatNative(event.nativeAmount, event.nativeCurrency)}
                  </span>
                  <span className="converted">
                    {formatNumber(event.amount, 0)} {currency}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
