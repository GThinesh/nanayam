import { useCallback } from "react";
import type { AttributionComponent, NetWorthAttribution } from "../../api/client";
import { EChart } from "../../components/EChart";
import { formatCompact, formatMoney, type ChartTokens } from "../../lib/chartTokens";
import type { EChartsCoreOption } from "../../lib/echarts";
import { formatShortDate } from "../../lib/dates";
import { messageFor } from "../../lib/errors";
import type { Currency } from "../../types";

interface WealthTabProps {
  attribution: NetWorthAttribution | undefined;
  currency: Currency;
  loading: boolean;
  error: Error | null;
}

interface ComponentRow extends AttributionComponent {
  running: number;
}

export function WealthTab({ attribution, currency, loading, error }: WealthTabProps) {
  const components = attribution?.components ?? [];
  const opening = attribution?.opening ?? 0;
  const closing = attribution?.closing ?? 0;
  const change = closing - opening;

  const waterfallOption = useCallback(
    (tokens: ChartTokens): EChartsCoreOption => {
      const labels: string[] = [];
      const base: number[] = [];
      const delta: number[] = [];
      const colors: string[] = [];
      const valueLabels: string[] = [];
      let running = 0;

      for (const component of components) {
        labels.push(component.label);
        if (component.kind === "total") {
          base.push(0);
          delta.push(Math.abs(component.amount));
          colors.push(tokens.ink2);
          valueLabels.push(formatMoney(component.amount));
          running = component.amount;
        } else if (component.amount >= 0) {
          base.push(running);
          delta.push(component.amount);
          colors.push(tokens.series[0]);
          valueLabels.push(`+${formatMoney(component.amount)}`);
          running += component.amount;
        } else {
          base.push(running + component.amount);
          delta.push(-component.amount);
          colors.push(tokens.red);
          valueLabels.push(`−${formatMoney(Math.abs(component.amount))}`);
          running += component.amount;
        }
      }

      return {
        animation: false,
        grid: { left: 62, right: 18, top: 24, bottom: 76 },
        tooltip: {
          trigger: "axis",
          backgroundColor: tokens.paper2,
          borderColor: tokens.ruleStrong,
          borderWidth: 1,
          textStyle: { color: tokens.ink, fontFamily: "IBM Plex Mono", fontSize: 12 },
          formatter: (raw: unknown) => {
            const params = Array.isArray(raw) ? raw : [raw];
            const index = (params[0] as { dataIndex: number }).dataIndex;
            const component = components[index];
            if (!component) return "";
            const sign = component.amount >= 0 ? "+" : "−";
            return `<div style="min-width:180px"><b>${component.label}</b><br/>${sign}${formatMoney(Math.abs(component.amount))} ${currency}</div>`;
          },
        },
        xAxis: {
          type: "category",
          data: labels,
          axisLabel: {
            color: tokens.ink2,
            fontSize: 10,
            interval: 0,
            rotate: 28,
            width: 96,
            overflow: "truncate",
          },
          axisLine: { lineStyle: { color: tokens.ruleStrong } },
          axisTick: { show: false },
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
        series: [
          {
            type: "bar",
            stack: "waterfall",
            silent: true,
            data: base,
            itemStyle: { color: "transparent" },
          },
          {
            type: "bar",
            stack: "waterfall",
            data: delta,
            itemStyle: { color: (params: { dataIndex: number }) => colors[params.dataIndex] },
            label: {
              show: true,
              position: "top",
              formatter: (params: { dataIndex: number }) => valueLabels[params.dataIndex],
              color: tokens.ink2,
              fontFamily: "IBM Plex Mono",
              fontSize: 10,
            },
          },
        ] as EChartsCoreOption["series"],
      };
    },
    [components, currency],
  );

  let running = 0;
  const rows: ComponentRow[] = components.map((component) => {
    if (component.kind === "total") {
      running = component.amount;
    } else {
      running += component.amount;
    }
    return { ...component, running };
  });

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Wealth</h2>
        <span className="panel-sub">Net-worth attribution</span>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {messageFor(error)}
        </p>
      ) : null}
      {loading && !attribution ? (
        <p className="panel-sub" role="status">
          Loading attribution…
        </p>
      ) : null}
      {!loading && !error && !attribution ? (
        <p className="panel-sub">No attribution data for this range.</p>
      ) : null}

      {attribution ? (
        <>
          <div className="stat-grid">
            <div className="stat">
              <div className="stat-label">Opening</div>
              <div className="stat-value">
                {formatMoney(opening)} <span className="cur">{currency}</span>
              </div>
              <div className="stat-note">{formatShortDate(attribution.from)}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Closing</div>
              <div className="stat-value">
                {formatMoney(closing)} <span className="cur">{currency}</span>
              </div>
              <div className="stat-note">{formatShortDate(attribution.to)}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Change</div>
              <div className={change >= 0 ? "stat-value" : "stat-value neg"}>
                {formatMoney(change)} <span className="cur">{currency}</span>
              </div>
              <div className="stat-note">Opening plus every component</div>
            </div>
          </div>

          <h3 className="analytics-section-title">What moved net worth</h3>
          <EChart
            option={waterfallOption}
            ariaLabel="Net-worth attribution waterfall"
            className="chart-host gantt"
          />

          <h3 className="analytics-section-title">Components</h3>
          <div className="table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Amount</th>
                  <th>Running</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{row.label}</th>
                    <td className={row.kind === "total" ? "" : row.amount >= 0 ? "pos" : "neg"}>
                      {row.kind === "total"
                        ? formatMoney(row.amount)
                        : `${row.amount >= 0 ? "+" : "−"}${formatMoney(Math.abs(row.amount))}`}
                    </td>
                    <td className="total">{formatMoney(row.running)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="analytics-note">
            FX and other is the residual after income, expenses, interest, money-market accrual,
            adjustments, and new-account openings. It absorbs cross-currency effects. Archived
            accounts are excluded from the net-worth history.
          </p>
        </>
      ) : null}
    </section>
  );
}
