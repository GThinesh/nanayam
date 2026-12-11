import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import type { PerspectiveClickEventDetail, ViewerConfigUpdate } from "@perspective-dev/viewer";
import {
  api,
  type CashFlowRow,
  type DepositScheduleRow,
  type IncomeProjection,
} from "../api/client";
import { CurrencySwitch } from "../components/CurrencySwitch";
import { PageHeader } from "../components/PageHeader";
import { Segmented, type SegmentedOption } from "../components/Segmented";
import {
  buildDepositRows,
  buildForecastRows,
  buildPivotRows,
  buildWealthRows,
  PIVOT_COLUMNS,
  PIVOT_DATASETS,
  PIVOT_PLUGINS,
  pivotCsv,
  pivotCsvFilename,
  type DatasetRow,
  type PivotDataset,
  type PivotKind,
  type PivotPlugin,
} from "../lib/analytics";
import { addMonthsIso, todayIso } from "../lib/dates";
import { messageFor } from "../lib/errors";
import { formatMoney } from "../lib/chartTokens";
import { useResource } from "../lib/useResource";
import { useAccounts } from "../state/AccountsProvider";
import { useCurrency } from "../state/CurrencyProvider";
import { useRates } from "../state/RatesProvider";
import { DrillPanel, type DrillTarget } from "./pivot/DrillPanel";

const PivotWorkbench = lazy(() => import("../components/PivotWorkbench"));

type PivotRange = "6M" | "1Y" | "2Y";

const RANGE_OPTIONS: readonly PivotRange[] = ["6M", "1Y", "2Y"];
const RANGE_MONTHS: Record<PivotRange, number> = { "6M": 6, "1Y": 12, "2Y": 24 };

const KIND_OPTIONS: readonly SegmentedOption<PivotKind>[] = [
  { value: "EXPENSE", label: "Expenses" },
  { value: "INCOME", label: "Income" },
];

const DATASET_OPTIONS: readonly SegmentedOption<PivotDataset>[] = PIVOT_DATASETS;
const PLUGIN_OPTIONS: readonly SegmentedOption<PivotPlugin>[] = PIVOT_PLUGINS;

const SPLIT_BY: Record<PivotDataset, string[]> = {
  cash: ["month"],
  forecast: ["month"],
  deposits: ["nativeCurrency"],
  wealth: ["nativeCurrency"],
};

const GROUP_BY: Record<PivotDataset, string[]> = {
  cash: ["category"],
  forecast: ["source"],
  deposits: ["status"],
  wealth: ["type"],
};

function configFor(
  dataset: PivotDataset,
  plugin: PivotPlugin,
  kind: PivotKind,
): ViewerConfigUpdate {
  const split_by = plugin === "Sunburst" ? [] : SPLIT_BY[dataset];
  const shared = { plugin, group_by: GROUP_BY[dataset], split_by };

  if (dataset === "cash") {
    const filter: [string, string, string] = ["kind", "==", kind];
    return {
      ...shared,
      columns: ["amount"],
      aggregates: { amount: "sum" },
      filter: [filter],
    };
  }
  if (dataset === "forecast") {
    return { ...shared, columns: ["amount"], aggregates: { amount: "sum" } };
  }
  if (dataset === "deposits") {
    return {
      ...shared,
      columns: ["principal", "netInterest"],
      aggregates: { principal: "sum", netInterest: "sum" },
    };
  }
  return { ...shared, columns: ["balance"], aggregates: { balance: "sum" } };
}

function sumBy(rows: readonly DatasetRow[], column: string): number {
  return rows.reduce((sum, row) => {
    const value = row[column];
    return sum + (typeof value === "number" ? value : 0);
  }, 0);
}

function downloadCsv(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function Pivot() {
  const { currency } = useCurrency();
  const { convert } = useRates();
  const { accounts, balances, loading: accountsLoading, error: accountsError } = useAccounts();
  const [dataset, setDataset] = useState<PivotDataset>("cash");
  const [range, setRange] = useState<PivotRange>("1Y");
  const [kind, setKind] = useState<PivotKind>("EXPENSE");
  const [plugin, setPlugin] = useState<PivotPlugin>("Datagrid");
  const [drill, setDrill] = useState<DrillTarget | null>(null);

  const to = useMemo(() => todayIso(), []);
  const from = useMemo(() => addMonthsIso(to, -RANGE_MONTHS[range]), [to, range]);

  const cashFlow = useResource<CashFlowRow[]>(
    (signal) =>
      dataset === "cash"
        ? api.reports.cashFlow({ currency, from, to }, signal)
        : Promise.resolve([]),
    [dataset, currency, from, to],
  );
  const forecast = useResource<IncomeProjection | undefined>(
    (signal) =>
      dataset === "forecast"
        ? api.reports.income({ currency, from, to }, signal)
        : Promise.resolve(undefined),
    [dataset, currency, from, to],
  );
  const deposits = useResource<DepositScheduleRow[]>(
    (signal) =>
      dataset === "deposits" ? api.reports.deposits({}, signal) : Promise.resolve([]),
    [dataset],
  );

  const cashRows = useMemo(() => buildPivotRows(cashFlow.data ?? []), [cashFlow.data]);
  const forecastRows = useMemo(() => buildForecastRows(forecast.data), [forecast.data]);
  const depositRows = useMemo(
    () => buildDepositRows(deposits.data ?? [], convert, currency),
    [deposits.data, convert, currency],
  );
  const wealthRows = useMemo(
    () => buildWealthRows(accounts, balances, convert, currency),
    [accounts, balances, convert, currency],
  );

  const rows: readonly DatasetRow[] =
    dataset === "cash"
      ? cashRows
      : dataset === "forecast"
        ? forecastRows
        : dataset === "deposits"
          ? depositRows
          : wealthRows;

  const config = useMemo(() => configFor(dataset, plugin, kind), [dataset, plugin, kind]);

  const summary = useMemo(() => {
    if (dataset === "cash") {
      const visible = cashRows.filter((row) => row.kind === kind);
      return {
        label: kind === "EXPENSE" ? "Total expenses" : "Total income",
        total: sumBy(visible, "amount"),
        sub: `${visible.length} category-month rows`,
      };
    }
    if (dataset === "forecast") {
      return {
        label: "Expected income",
        total: sumBy(forecastRows, "amount"),
        sub: `${forecastRows.length} forecast events`,
      };
    }
    if (dataset === "deposits") {
      return {
        label: "Total principal",
        total: sumBy(depositRows, "principal"),
        sub: `${depositRows.length} deposits · ${formatMoney(sumBy(depositRows, "netInterest"))} net interest`,
      };
    }
    return {
      label: "Total balance",
      total: sumBy(wealthRows, "balance"),
      sub: `${wealthRows.length} accounts`,
    };
  }, [dataset, cashRows, kind, forecastRows, depositRows, wealthRows]);

  const loading =
    dataset === "cash"
      ? cashFlow.loading
      : dataset === "forecast"
        ? forecast.loading
        : dataset === "deposits"
          ? deposits.loading
          : accountsLoading;
  const error =
    dataset === "cash"
      ? cashFlow.error
      : dataset === "forecast"
        ? forecast.error
        : dataset === "deposits"
          ? deposits.error
          : accountsError;

  const onDrill = useCallback(
    (detail: PerspectiveClickEventDetail) => {
      if (dataset !== "cash") return;
      const row = detail.row ?? {};
      setDrill({
        category: typeof row.category === "string" ? row.category : undefined,
        month: typeof row.month === "string" ? row.month : undefined,
        kind,
      });
    },
    [dataset, kind],
  );

  const exportCsv = useCallback(() => {
    downloadCsv(
      pivotCsvFilename(dataset, currency, to),
      pivotCsv(rows, PIVOT_COLUMNS[dataset]),
    );
  }, [dataset, currency, to, rows]);

  const kindVisible = dataset === "cash";
  const rangeVisible = dataset === "cash" || dataset === "forecast";

  return (
    <>
      <PageHeader kicker="Analysis" title="Pivot">
        <CurrencySwitch />
      </PageHeader>

      <div className="content">
        <div className="analytics-toolbar">
          <Segmented
            className="seg pivot-datasets"
            options={DATASET_OPTIONS}
            value={dataset}
            onChange={setDataset}
            ariaLabel="Pivot dataset"
          />
          <div className="pivot-controls">
            {kindVisible ? (
              <Segmented
                options={KIND_OPTIONS}
                value={kind}
                onChange={setKind}
                ariaLabel="Pivot ledger side"
              />
            ) : null}
            {rangeVisible ? (
              <div className="range" role="group" aria-label="Pivot range">
                {RANGE_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={range === option}
                    onClick={() => setRange(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            ) : null}
            <button
              type="button"
              className="btn ghost"
              onClick={exportCsv}
              disabled={rows.length === 0}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="pivot-controls pivot-plugin-row">
          <Segmented
            className="seg pivot-plugins"
            options={PLUGIN_OPTIONS}
            value={plugin}
            onChange={setPlugin}
            ariaLabel="Pivot visualisation"
          />
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {messageFor(error)}
          </p>
        ) : null}

        {!error && !loading && rows.length === 0 ? (
          <p className="panel-sub">Nothing to pivot in this range yet.</p>
        ) : null}

        {rows.length > 0 ? (
          <section className="panel pivot-panel" aria-label="Pivot workbench">
            <div className="pivot-summary">
              <span>{summary.label}</span>
              <strong>
                {formatMoney(summary.total)} {currency}
              </strong>
              <span className="pivot-summary-sub">{summary.sub}</span>
            </div>
            <Suspense
              fallback={
                <p className="panel-sub" role="status">
                  Loading the pivot workbench…
                </p>
              }
            >
              <PivotWorkbench rows={rows} config={config} onDrill={onDrill} />
            </Suspense>
            <p className="analytics-note">
              {dataset === "cash"
                ? "Drag fields between Rows, Columns, Values and Filters, exactly like Excel. Click a cell or a bar to see the transactions behind it."
                : dataset === "forecast"
                  ? "Forecast events from fixed-deposit interest and recurring templates, converted to the display currency."
                  : dataset === "deposits"
                    ? "Deposit terms and balances, converted to the display currency at today's rate."
                    : "Account balances, converted to the display currency at today's rate. Archived accounts are included."}
            </p>
          </section>
        ) : null}

        {dataset === "cash" && drill ? (
          <DrillPanel
            target={drill}
            rows={cashRows}
            from={from}
            to={to}
            currency={currency}
            onClose={() => setDrill(null)}
          />
        ) : null}
      </div>
    </>
  );
}
