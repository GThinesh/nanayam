import { useCallback, useMemo } from "react";
import type { CashFlowRow } from "../../api/client";
import { EChart } from "../../components/EChart";
import { formatCompact, formatMoney, type ChartTokens } from "../../lib/chartTokens";
import type { EChartsCoreOption } from "../../lib/echarts";
import { messageFor } from "../../lib/errors";
import type { Category, Currency } from "../../types";

interface SpendingTabProps {
  rows: CashFlowRow[];
  categories: Category[];
  currency: Currency;
  loading: boolean;
  error: Error | null;
}

interface SpendSeries {
  label: string;
  tone: number;
  values: number[];
}

type TooltipRow = {
  color?: string;
  value?: number;
  seriesName?: string;
  axisValue?: string;
};

function monthLabel(month: string, withYear: boolean): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1).toLocaleDateString(
    "en-GB",
    withYear ? { month: "short", year: "2-digit" } : { month: "short" },
  );
}

function toneFor(name: string): number {
  let hash = 0;
  for (const character of name) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return (hash % 5) + 1;
}

function colorFor(name: string, tokens: ChartTokens): string {
  return tokens.series[toneFor(name) - 1];
}

export function SpendingTab({ rows, categories, currency, loading, error }: SpendingTabProps) {
  const byId = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);

  const groupName = useCallback(
    (categoryId?: string | null) => {
      if (!categoryId) return "Uncategorized";
      const category = byId.get(categoryId);
      if (!category) return "Uncategorized";
      if (category.parentId) {
        return byId.get(category.parentId)?.name ?? category.name;
      }
      return category.name;
    },
    [byId],
  );

  const { months, groups, byMonth } = useMemo(() => {
    const monthSet = new Set<string>();
    const totals = new Map<string, number>();
    const monthMap = new Map<string, Map<string, number>>();

    for (const row of rows) {
      if (row.kind !== "EXPENSE") continue;
      monthSet.add(row.month);
      const group = groupName(row.categoryId);
      totals.set(group, (totals.get(group) ?? 0) + row.amount);
      const entries = monthMap.get(row.month) ?? new Map<string, number>();
      entries.set(group, (entries.get(group) ?? 0) + row.amount);
      monthMap.set(row.month, entries);
    }

    return {
      months: [...monthSet].sort(),
      groups: [...totals.entries()].sort((left, right) => right[1] - left[1]),
      byMonth: monthMap,
    };
  }, [rows, groupName]);

  const topGroups = useMemo(() => groups.slice(0, 5).map(([name]) => name), [groups]);
  const topSet = useMemo(() => new Set(topGroups), [topGroups]);
  const ranked = useMemo(() => groups.slice(0, 7), [groups]);
  const miniGroups = useMemo(() => topGroups.slice(0, 6), [topGroups]);
  const labels = useMemo(
    () => months.map((month) => monthLabel(month, months.length > 12)),
    [months],
  );

  const otherValues = useMemo(
    () =>
      months.map((month) => {
        const entries = byMonth.get(month);
        if (!entries) return 0;
        let sum = 0;
        for (const [name, value] of entries) {
          if (!topSet.has(name)) sum += value;
        }
        return sum;
      }),
    [months, byMonth, topSet],
  );

  const mixSeries = useMemo<SpendSeries[]>(
    () => [
      ...topGroups.map((name) => ({
        label: name,
        tone: toneFor(name),
        values: months.map((month) => byMonth.get(month)?.get(name) ?? 0),
      })),
      { label: "Other", tone: 0, values: otherValues },
    ],
    [topGroups, months, byMonth, otherValues],
  );

  const mixOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => ({
      animation: false,
      grid: { left: 58, right: 16, top: 20, bottom: 50 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: tokens.paper2,
        borderColor: tokens.ruleStrong,
        borderWidth: 1,
        textStyle: { color: tokens.ink, fontFamily: "IBM Plex Mono", fontSize: 12 },
        formatter: (raw: unknown) => {
          const rows = (Array.isArray(raw) ? raw : [raw]) as TooltipRow[];
          const title = rows[0]?.axisValue ?? "";
          const lines = rows.map((row) => {
            const dot = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${row.color ?? tokens.ink3};margin-right:7px"></span>`;
            return `<div style="display:flex;justify-content:space-between;gap:18px;align-items:center"><span>${dot}${formatMoney(Number(row.value ?? 0))}</span><span style="color:${tokens.ink3}">${row.seriesName ?? ""}</span></div>`;
          });
          return `<div style="min-width:170px"><div style="margin-bottom:5px;color:${tokens.ink3}">${title}</div>${lines.join("")}</div>`;
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        name: "Month",
        nameLocation: "middle",
        nameGap: 32,
        nameTextStyle: { color: tokens.ink3, fontFamily: "IBM Plex Mono", fontSize: 10 },
        axisLine: { lineStyle: { color: tokens.ruleStrong } },
        axisTick: { show: false },
        axisLabel: {
          color: tokens.ink2,
          fontFamily: "IBM Plex Mono",
          fontSize: 10,
          interval: labels.length > 12 ? 1 : 0,
        },
      },
      yAxis: {
        type: "value",
        name: currency,
        nameLocation: "end",
        nameGap: 10,
        nameTextStyle: { color: tokens.ink3, fontFamily: "IBM Plex Mono", fontSize: 10 },
        axisLabel: {
          color: tokens.ink2,
          fontFamily: "IBM Plex Mono",
          fontSize: 10,
          formatter: (value: number) => formatCompact(value),
        },
        splitLine: { lineStyle: { color: tokens.rule, type: "solid" } },
      },
      series: mixSeries.map((item, index) => ({
        name: item.label,
        type: "bar",
        stack: "spend",
        barMaxWidth: 22,
        data: item.values,
        itemStyle: {
          color: item.tone === 0 ? tokens.ink3 : tokens.series[item.tone - 1],
          borderColor: tokens.paper,
          borderWidth: 2,
          borderRadius: index === mixSeries.length - 1 ? [4, 4, 0, 0] : 0,
        },
        emphasis: { focus: "series" },
      })) as EChartsCoreOption["series"],
    }),
    [labels, mixSeries, currency],
  );

  const rankedOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => ({
      animation: false,
      grid: { left: 132, right: 58, top: 10, bottom: 24 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: tokens.paper2,
        borderColor: tokens.ruleStrong,
        borderWidth: 1,
        textStyle: { color: tokens.ink, fontFamily: "IBM Plex Mono", fontSize: 12 },
      },
      xAxis: {
        type: "value",
        axisLabel: {
          color: tokens.ink2,
          fontFamily: "IBM Plex Mono",
          fontSize: 10,
          formatter: (value: number) => formatCompact(value),
        },
        splitLine: { lineStyle: { color: tokens.rule, type: "solid" } },
      },
      yAxis: {
        type: "category",
        data: ranked.map(([name]) => name).reverse(),
        axisLabel: { color: tokens.ink2, fontSize: 11, width: 120, overflow: "truncate" },
        axisTick: { show: false },
        axisLine: { show: false },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 18,
          data: ranked
            .map(([name, value]) => ({
              value,
              itemStyle: { color: colorFor(name, tokens) },
            }))
            .reverse(),
          label: {
            show: true,
            position: "right",
            formatter: (params: { value?: number }) => formatCompact(Number(params.value ?? 0)),
            color: tokens.ink3,
            fontFamily: "IBM Plex Mono",
            fontSize: 10,
          },
        },
      ] as EChartsCoreOption["series"],
    }),
    [ranked],
  );

  const miniOptions = useMemo(
    () =>
      miniGroups.map((name) => ({
        name,
        option: (tokens: ChartTokens): EChartsCoreOption => ({
          animation: false,
          grid: { left: 0, right: 0, top: 4, bottom: 0 },
          xAxis: { type: "category", data: months, show: false },
          yAxis: { type: "value", show: false, scale: true },
          tooltip: {
            trigger: "axis",
            backgroundColor: tokens.paper2,
            borderColor: tokens.ruleStrong,
            borderWidth: 1,
            textStyle: { color: tokens.ink, fontFamily: "IBM Plex Mono", fontSize: 11 },
          },
          series: [
            {
              type: "bar",
              data: months.map((month) => byMonth.get(month)?.get(name) ?? 0),
              barMaxWidth: 12,
              itemStyle: {
                color: colorFor(name, tokens),
                borderRadius: [2, 2, 0, 0],
              },
            },
          ] as EChartsCoreOption["series"],
        }),
      })),
    [miniGroups, months, byMonth],
  );

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Spending</h2>
        <span className="panel-sub">Expenses, rolled up to parent categories</span>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {messageFor(error)}
        </p>
      ) : null}
      {loading && rows.length === 0 ? (
        <p className="panel-sub" role="status">
          Loading spending…
        </p>
      ) : null}
      {!loading && !error && months.length === 0 ? (
        <p className="panel-sub">No expenses in this range yet.</p>
      ) : null}

      {months.length > 0 ? (
        <>
          <div className="chart-grid">
            <div>
              <h3 className="analytics-section-title">Category mix by month</h3>
              <EChart
                option={mixOption}
                ariaLabel="Category spending mix by month"
                className="chart-host"
              />
              <div className="legend-row">
                {mixSeries.map((item) => (
                  <span key={item.label}>
                    <i
                      className={`income-swatch tone-${item.tone}`}
                      style={item.tone === 0 ? { background: "var(--ink-3)" } : undefined}
                    />
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h3 className="analytics-section-title">Where it goes</h3>
              <EChart
                option={rankedOption}
                ariaLabel="Spending by category"
                className="chart-host ranked"
              />
            </div>
          </div>

          <h3 className="analytics-section-title">Small multiples</h3>
          <div className="mini-grid">
            {miniOptions.map(({ name, option }) => (
              <div className="mini-card" key={name}>
                <div className="mini-title">{name}</div>
                <EChart
                  option={option}
                  ariaLabel={`Monthly ${name} spending`}
                  className="chart-host mini"
                />
              </div>
            ))}
          </div>

          <h3 className="analytics-section-title">Monthly spending</h3>
          <div className="table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>Month</th>
                  {topGroups.map((name) => (
                    <th key={name}>{name}</th>
                  ))}
                  <th>Other</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {months.map((month, index) => {
                  const entries = byMonth.get(month);
                  const total = [...(entries?.values() ?? [])].reduce(
                    (sum, value) => sum + value,
                    0,
                  );
                  return (
                    <tr key={month}>
                      <th scope="row">{monthLabel(month, months.length > 12)}</th>
                      {topGroups.map((name) => (
                        <td key={name}>{formatMoney(entries?.get(name) ?? 0)}</td>
                      ))}
                      <td>{formatMoney(otherValues[index] ?? 0)}</td>
                      <td className="total">{formatMoney(total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="analytics-note">
            Top five categories plus Other. Category colours are fixed across ranges, so a category
            keeps its colour when the period changes.
          </p>
        </>
      ) : null}
    </section>
  );
}
