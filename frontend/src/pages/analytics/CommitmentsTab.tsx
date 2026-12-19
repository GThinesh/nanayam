import { useCallback, useMemo } from "react";
import type { DepositScheduleRow } from "../../api/client";
import { EChart } from "../../components/EChart";
import { formatCompact, formatMoney, type ChartTokens } from "../../lib/chartTokens";
import type { EChartsCoreOption } from "../../lib/echarts";
import { formatShortDate, monthsBetween, todayIso } from "../../lib/dates";
import { messageFor } from "../../lib/errors";
import { formatNative } from "../../lib/money";
import { useCurrency } from "../../state/CurrencyProvider";
import type { Currency } from "../../types";

interface CommitmentsTabProps {
  deposits: DepositScheduleRow[];
  convert: (amount: number, from: Currency, to: Currency) => number;
  currency: Currency;
  loading: boolean;
  error: Error | null;
}

interface CustomApi {
  value: (index: number) => number;
  coord: (point: [number, number]) => [number, number];
  size: (point: [number, number]) => [number, number];
}

function quarterOf(date: string): string {
  const parsed = new Date(date);
  return `${parsed.getFullYear()}-Q${Math.floor(parsed.getMonth() / 3) + 1}`;
}

export function CommitmentsTab({
  deposits,
  convert,
  currency,
  loading,
  error,
}: CommitmentsTabProps) {
  const { currencies } = useCurrency();
  const today = useMemo(() => todayIso(), []);
  const active = useMemo(() => deposits.filter((deposit) => !deposit.matured), [deposits]);
  const names = useMemo(() => active.map((deposit) => deposit.accountName), [active]);

  const minTime = useMemo(() => {
    if (active.length === 0) return 0;
    return Math.min(...active.map((deposit) => Date.parse(deposit.startDate)), Date.parse(today))
      - 30 * 86_400_000;
  }, [active, today]);
  const maxTime = useMemo(() => {
    if (active.length === 0) return 0;
    return Math.max(...active.map((deposit) => Date.parse(deposit.endDate)), Date.parse(today))
      + 30 * 86_400_000;
  }, [active, today]);

  const ganttData = useMemo(
    () =>
      active.map((deposit, index) => {
        const end = Date.parse(deposit.endDate);
        const progress = Math.min(Date.parse(today), end);
        return [index, Date.parse(deposit.startDate), end, progress, deposit.accountName];
      }),
    [active, today],
  );

  const ganttOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => ({
      animation: false,
      grid: { left: 156, right: 24, top: 18, bottom: 38 },
      tooltip: {
        trigger: "item",
        backgroundColor: tokens.paper2,
        borderColor: tokens.ruleStrong,
        borderWidth: 1,
        textStyle: { color: tokens.ink, fontFamily: tokens.font, fontSize: 12 },
        formatter: (raw: unknown) => {
          const dataIndex = (raw as { dataIndex: number }).dataIndex;
          const deposit = active[dataIndex];
          if (!deposit) return "";
          return `<div style="min-width:210px"><b>${deposit.accountName}</b><br/>${formatShortDate(deposit.startDate)} → ${formatShortDate(deposit.endDate)}<br/>${formatNative(deposit.principal, deposit.currency)} · net ${formatNative(deposit.netInterest, deposit.currency)}</div>`;
        },
      },
      xAxis: {
        type: "time",
        min: minTime,
        max: maxTime,
        axisLabel: { color: tokens.ink2, fontFamily: tokens.font, fontSize: 10 },
        axisLine: { lineStyle: { color: tokens.ruleStrong } },
        splitLine: { show: false },
      },
      yAxis: {
        type: "category",
        data: names,
        axisLabel: { color: tokens.ink2, fontSize: 11, width: 140, overflow: "truncate" },
        axisTick: { show: false },
        axisLine: { show: false },
      },
      series: [
        {
          type: "custom",
          encode: { x: [1, 2], y: 0 },
          data: ganttData,
          renderItem: (_params: unknown, api: CustomApi) => {
            const row = api.value(0);
            const start = api.coord([api.value(1), row]);
            const end = api.coord([api.value(2), row]);
            const progress = api.coord([api.value(3), row]);
            const height = api.size([0, 1])[1] * 0.42;
            const width = Math.max(2, end[0] - start[0]);
            return {
              type: "group",
              children: [
                {
                  type: "rect",
                  shape: { x: start[0], y: start[1] - height / 2, width, height },
                  style: { fill: tokens.paper2, stroke: tokens.ruleStrong, lineWidth: 1 },
                },
                {
                  type: "rect",
                  shape: {
                    x: start[0],
                    y: start[1] - height / 2,
                    width: Math.max(0, Math.min(progress[0], end[0]) - start[0]),
                    height,
                  },
                  style: { fill: tokens.series[0] },
                },
              ],
            };
          },
          markLine: {
            silent: true,
            symbol: "none",
            label: { show: false },
            lineStyle: { color: tokens.ink3, type: "dashed" },
            data: [{ xAxis: Date.parse(today) }],
          },
        },
      ] as EChartsCoreOption["series"],
    }),
    [active, names, ganttData, minTime, maxTime, today],
  );

  const quarters = useMemo(
    () => [...new Set(active.map((deposit) => quarterOf(deposit.endDate)))].sort(),
    [active],
  );
  const ladderSeries = useMemo(
    () =>
      currencies.map((code) => ({
        code,
        values: quarters.map((quarter) =>
          active
            .filter(
              (deposit) =>
                deposit.currency === code && quarterOf(deposit.endDate) === quarter,
            )
            .reduce(
              (sum, deposit) => sum + convert(deposit.principal, deposit.currency, currency),
              0,
            ),
        ),
      })),
    [active, currencies, quarters, convert, currency],
  );

  const ladderOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => ({
      animation: false,
      grid: { left: 58, right: 18, top: 20, bottom: 46 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: tokens.paper2,
        borderColor: tokens.ruleStrong,
        borderWidth: 1,
        textStyle: { color: tokens.ink, fontFamily: tokens.font, fontSize: 12 },
      },
      xAxis: {
        type: "category",
        data: quarters,
        name: "Maturity quarter",
        nameLocation: "middle",
        nameGap: 32,
        nameTextStyle: { color: tokens.ink3, fontFamily: tokens.font, fontSize: 10 },
        axisLine: { lineStyle: { color: tokens.ruleStrong } },
        axisTick: { show: false },
        axisLabel: { color: tokens.ink2, fontFamily: tokens.font, fontSize: 10 },
      },
      yAxis: {
        type: "value",
        name: currency,
        nameLocation: "end",
        nameGap: 10,
        nameTextStyle: { color: tokens.ink3, fontFamily: tokens.font, fontSize: 10 },
        axisLabel: {
          color: tokens.ink2,
          fontFamily: tokens.font,
          fontSize: 10,
          formatter: (value: number) => formatCompact(value),
        },
        splitLine: { lineStyle: { color: tokens.rule, type: "solid" } },
      },
      series: ladderSeries.map((item, index) => ({
        name: item.code,
        type: "bar",
        stack: "ladder",
        barMaxWidth: 28,
        data: item.values,
        itemStyle: {
          color: tokens.series[index],
          borderColor: tokens.paper,
          borderWidth: 2,
          borderRadius: index === ladderSeries.length - 1 ? [4, 4, 0, 0] : 0,
        },
      })) as EChartsCoreOption["series"],
    }),
    [quarters, ladderSeries, currency],
  );

  const scatterSeries = useMemo(
    () =>
      currencies.map((code) => ({
        code,
        points: active
          .filter((deposit) => deposit.currency === code)
          .map((deposit) => [
            monthsBetween(deposit.startDate, deposit.endDate),
            Number(deposit.impliedAnnualRate) * 100,
            convert(deposit.principal, deposit.currency, currency),
            deposit.accountName,
          ]),
      })),
    [active, currencies, convert, currency],
  );

  const scatterOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => ({
      animation: false,
      grid: { left: 58, right: 18, top: 20, bottom: 46 },
      tooltip: {
        trigger: "item",
        backgroundColor: tokens.paper2,
        borderColor: tokens.ruleStrong,
        borderWidth: 1,
        textStyle: { color: tokens.ink, fontFamily: tokens.font, fontSize: 12 },
        formatter: (raw: unknown) => {
          const data = (raw as { data: [number, number, number, string] }).data;
          return `<b>${data[3]}</b><br/>${data[0]} months · ${data[1].toFixed(1)}%<br/>${formatMoney(data[2])} ${currency}`;
        },
      },
      xAxis: {
        type: "value",
        name: "Term (months)",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: { color: tokens.ink3, fontFamily: tokens.font, fontSize: 10 },
        axisLabel: { color: tokens.ink2, fontFamily: tokens.font, fontSize: 10 },
        splitLine: { lineStyle: { color: tokens.rule, type: "solid" } },
      },
      yAxis: {
        type: "value",
        name: "Annual rate %",
        nameLocation: "end",
        nameGap: 10,
        nameTextStyle: { color: tokens.ink3, fontFamily: tokens.font, fontSize: 10 },
        axisLabel: {
          color: tokens.ink2,
          fontFamily: tokens.font,
          fontSize: 10,
          formatter: (value: number) => `${Math.round(value)}%`,
        },
        splitLine: { lineStyle: { color: tokens.rule, type: "solid" } },
      },
      series: scatterSeries.map((item, index) => ({
        name: item.code,
        type: "scatter",
        data: item.points,
        symbolSize: (value: unknown) => {
          const point = value as number[];
          return Math.max(10, Math.min(40, Math.sqrt(Math.max(0, point[2])) * 0.35));
        },
        itemStyle: {
          color: tokens.series[index],
          borderColor: tokens.paper,
          borderWidth: 2,
        },
      })) as EChartsCoreOption["series"],
    }),
    [scatterSeries, currency],
  );

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Commitments</h2>
        <span className="panel-sub">Fixed-deposit ladder and maturities</span>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {messageFor(error)}
        </p>
      ) : null}
      {loading && deposits.length === 0 ? (
        <p className="panel-sub" role="status">
          Loading deposits…
        </p>
      ) : null}
      {!loading && !error && deposits.length === 0 ? (
        <p className="panel-sub">No fixed deposits yet.</p>
      ) : null}

      {active.length > 0 ? (
        <>
          <h3 className="analytics-section-title">Deposit timeline</h3>
          <EChart
            option={ganttOption}
            ariaLabel="Fixed-deposit timeline from start to maturity"
            className="chart-host gantt"
          />

          <div className="chart-grid">
            <div>
              <h3 className="analytics-section-title">Maturity ladder</h3>
              <EChart
                option={ladderOption}
                ariaLabel="Principal maturing by quarter and currency"
                className="chart-host short"
              />
              <div className="legend-row">
                {currencies.map((code, index) => (
                  <span key={code}>
                    <i
                      className="income-swatch"
                      style={{ background: `var(--series-${index + 1})` }}
                    />
                    {code}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h3 className="analytics-section-title">Rate against term</h3>
              <EChart
                option={scatterOption}
                ariaLabel="Implied annual rate against deposit term"
                className="chart-host short"
              />
            </div>
          </div>
        </>
      ) : null}

      {deposits.length > 0 ? (
        <>
          <h3 className="analytics-section-title">Deposits</h3>
          <div className="table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>Deposit</th>
                  <th>Start</th>
                  <th>Maturity</th>
                  <th>Principal</th>
                  <th>Net interest</th>
                  <th>Rate</th>
                </tr>
              </thead>
              <tbody>
                {deposits.map((deposit) => (
                  <tr key={deposit.accountId}>
                    <th scope="row">{deposit.accountName}</th>
                    <td>{formatShortDate(deposit.startDate)}</td>
                    <td>{formatShortDate(deposit.endDate)}</td>
                    <td>{formatNative(deposit.principal, deposit.currency)}</td>
                    <td>{formatNative(deposit.netInterest, deposit.currency)}</td>
                    <td>{(Number(deposit.impliedAnnualRate) * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="analytics-note">
            Matured deposits stay in the table but leave the forward timeline. The balance is
            principal until maturity; accrued interest is not shown as a balance.
          </p>
        </>
      ) : null}
    </section>
  );
}
