import { useCallback, useMemo } from "react";
import type { AccountRecord, CashFlowRow } from "../../api/client";
import { EChart } from "../../components/EChart";
import { formatMoney, percent, type ChartTokens } from "../../lib/chartTokens";
import type { EChartsCoreOption } from "../../lib/echarts";
import { todayIso } from "../../lib/dates";
import { messageFor } from "../../lib/errors";
import type { Currency } from "../../types";

interface ResilienceTabProps {
  rows: CashFlowRow[];
  accounts: AccountRecord[];
  balances: Record<string, number>;
  convert: (amount: number, from: Currency, to: Currency) => number;
  currency: Currency;
  loading: boolean;
  error: Error | null;
}

interface MonthTotal {
  month: string;
  income: number;
  expense: number;
}

function monthLabel(month: string, withYear: boolean): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1).toLocaleDateString(
    "en-GB",
    withYear ? { month: "short", year: "2-digit" } : { month: "short" },
  );
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function rateOf(month: MonthTotal): number | null {
  return month.income > 0 ? (month.income - month.expense) / month.income : null;
}

export function ResilienceTab({
  rows,
  accounts,
  balances,
  convert,
  currency,
  loading,
  error,
}: ResilienceTabProps) {
  const months = useMemo<MonthTotal[]>(() => {
    const totals = new Map<string, { income: number; expense: number }>();
    for (const row of rows) {
      const entry = totals.get(row.month) ?? { income: 0, expense: 0 };
      if (row.kind === "INCOME") entry.income += row.amount;
      if (row.kind === "EXPENSE") entry.expense += row.amount;
      totals.set(row.month, entry);
    }
    return [...totals.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([month, value]) => ({ month, ...value }));
  }, [rows]);

  const currentMonth = todayIso().slice(0, 7);
  const complete = months.filter((month) => month.month < currentMonth);
  const recent = complete.slice(-3);
  const previous = complete.slice(-6, -3);

  const recentRates = recent
    .map(rateOf)
    .filter((value): value is number => value !== null);
  const previousRates = previous
    .map(rateOf)
    .filter((value): value is number => value !== null);

  const savingsRate = recentRates.length > 0 ? median(recentRates) : null;
  const previousRate = previousRates.length > 0 ? median(previousRates) : null;
  const rateDelta =
    savingsRate !== null && previousRate !== null
      ? (savingsRate - previousRate) * 100
      : null;
  const medianIncome = median(recent.map((month) => month.income));
  const medianExpense = median(recent.map((month) => month.expense));
  const surplus = medianIncome - medianExpense;

  const liquid = accounts
    .filter(
      (account) =>
        account.status === "ACTIVE" &&
        (account.type === "SAVINGS" || account.type === "CHECKING"),
    )
    .reduce(
      (sum, account) => sum + convert(balances[account.id] ?? 0, account.currency, currency),
      0,
    );
  const runway = medianExpense > 0 ? liquid / medianExpense : null;

  const sparkOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => ({
      animation: false,
      grid: { left: 0, right: 0, top: 4, bottom: 0 },
      xAxis: { type: "category", show: false, data: complete.map((month) => month.month) },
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
          type: "line",
          data: complete.map((month) => month.income - month.expense),
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2, color: tokens.series[0] },
          areaStyle: { color: tokens.series[0], opacity: 0.12 },
        },
      ] as EChartsCoreOption["series"],
    }),
    [complete],
  );

  const rateOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => {
      const labels = complete.map((month) => monthLabel(month.month, complete.length > 12));
      const data = complete.map((month) => {
        const rate = rateOf(month);
        return rate === null ? 0 : rate * 100;
      });
      const markers: { yAxis: number; name?: string }[] = [{ yAxis: 0 }];
      if (savingsRate !== null) {
        markers.push({ yAxis: savingsRate * 100, name: "3-month median" });
      }
      return {
        animation: false,
        grid: { left: 50, right: 18, top: 26, bottom: 50 },
        tooltip: {
          trigger: "axis",
          backgroundColor: tokens.paper2,
          borderColor: tokens.ruleStrong,
          borderWidth: 1,
          textStyle: { color: tokens.ink, fontFamily: "IBM Plex Mono", fontSize: 12 },
          valueFormatter: (value: unknown) => percent(Number(value), 1),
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
          name: "%",
          nameLocation: "end",
          nameGap: 10,
          nameTextStyle: { color: tokens.ink3, fontFamily: "IBM Plex Mono", fontSize: 10 },
          axisLabel: {
            color: tokens.ink2,
            fontFamily: "IBM Plex Mono",
            fontSize: 10,
            formatter: (value: number) => `${Math.round(value)}%`,
          },
          splitLine: { lineStyle: { color: tokens.rule, type: "solid" } },
        },
        series: [
          {
            type: "line",
            data,
            smooth: true,
            symbol: "circle",
            symbolSize: 4,
            lineStyle: { width: 2, color: tokens.series[0] },
            itemStyle: { color: tokens.series[0], borderColor: tokens.paper, borderWidth: 2 },
            areaStyle: { color: tokens.series[0], opacity: 0.12 },
            markLine: {
              silent: true,
              symbol: "none",
              lineStyle: { color: tokens.ink3, type: "dashed" },
              label: { color: tokens.ink3, fontFamily: "IBM Plex Mono", fontSize: 10 },
              data: markers,
            },
          },
        ] as EChartsCoreOption["series"],
      };
    },
    [complete, savingsRate],
  );

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Resilience</h2>
        <span className="panel-sub">Trailing three complete months</span>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {messageFor(error)}
        </p>
      ) : null}
      {loading && rows.length === 0 ? (
        <p className="panel-sub" role="status">
          Loading cash flow…
        </p>
      ) : null}
      {!loading && !error && complete.length === 0 ? (
        <p className="panel-sub">No complete months in this range yet.</p>
      ) : null}

      {complete.length > 0 ? (
        <>
          <div className="stat-grid">
            <div className="stat">
              <div className="stat-label">Savings rate</div>
              <div className="stat-value">
                {savingsRate === null ? "—" : percent(savingsRate * 100, 1)}
              </div>
              <div
                className={
                  rateDelta === null ? "stat-delta" : `stat-delta ${rateDelta >= 0 ? "pos" : "neg"}`
                }
              >
                {rateDelta === null
                  ? "No prior window"
                  : `${rateDelta >= 0 ? "+" : "−"}${Math.abs(rateDelta).toFixed(1)} pp`}
              </div>
              <div className="stat-note">3-month median · against the previous 3</div>
            </div>

            <div className="stat">
              <div className="stat-label">Runway</div>
              <div className="stat-value">{runway === null ? "—" : `${runway.toFixed(1)} mo`}</div>
              <div className="meter" aria-hidden="true">
                <div
                  className="meter-fill"
                  style={{ width: `${Math.min(100, ((runway ?? 0) / 6) * 100)}%` }}
                />
              </div>
              <div className="stat-note">
                6-month target · {formatMoney(liquid)} {currency} liquid
              </div>
            </div>

            <div className="stat">
              <div className="stat-label">Monthly surplus</div>
              <div className={surplus >= 0 ? "stat-value" : "stat-value neg"}>
                {formatMoney(surplus)} <span className="cur">{currency}</span>
              </div>
              <EChart
                option={sparkOption}
                ariaLabel="Monthly surplus trend"
                className="chart-host spark"
              />
              <div className="stat-note">3-month median</div>
            </div>
          </div>

          {recent.length < 3 ? (
            <p className="field-hint">
              At least three complete months are needed for a stable median.
            </p>
          ) : null}

          <div className="chart-grid">
            <div>
              <h3 className="analytics-section-title">Savings rate by month</h3>
              <EChart
                option={rateOption}
                ariaLabel="Savings rate by month"
                className="chart-host short"
              />
            </div>
            <div>
              <h3 className="analytics-section-title">Monthly cash flow</h3>
              <div className="table-wrap">
                <table className="income-table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Income</th>
                      <th>Expenses</th>
                      <th>Surplus</th>
                      <th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {complete.map((month) => {
                      const rate = rateOf(month);
                      return (
                        <tr key={month.month}>
                          <th scope="row">{monthLabel(month.month, complete.length > 12)}</th>
                          <td>{formatMoney(month.income)}</td>
                          <td>{formatMoney(month.expense)}</td>
                          <td>{formatMoney(month.income - month.expense)}</td>
                          <td>{rate === null ? "—" : percent(rate * 100, 1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <p className="analytics-note">
            The current month is excluded because it is incomplete. Fixed-deposit interest counts
            when it matures, not while it accrues.
          </p>
        </>
      ) : null}
    </section>
  );
}
