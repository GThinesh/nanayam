import { useCallback } from "react";
import { EChart } from "./EChart";
import type { EChartsCoreOption } from "../lib/echarts";
import {
  cumulativeValues,
  formatCompact,
  formatMoney,
  type ChartTokens,
} from "../lib/chartTokens";
import type { Currency } from "../types";

export interface IncomeSeries {
  label: string;
  tone: 1 | 2 | 3;
  values: number[];
}

interface IncomeChartProps {
  months: string[];
  series: IncomeSeries[];
  cumulative: boolean;
  currency: Currency;
}

type TooltipRow = {
  color?: string;
  value?: number | string;
  seriesName?: string;
  axisValue?: string;
};

function incomeOption(
  months: string[],
  series: IncomeSeries[],
  isCumulative: boolean,
  currency: Currency,
  tokens: ChartTokens,
): EChartsCoreOption {
  const values = series.map((item) =>
    isCumulative ? cumulativeValues(item.values) : item.values,
  );

  return {
    animation: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    animationDuration: 400,
    grid: { left: 58, right: 18, top: 30, bottom: 58 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: isCumulative ? "line" : "shadow" },
      backgroundColor: tokens.paper2,
      borderColor: tokens.ruleStrong,
      borderWidth: 1,
      padding: 10,
      textStyle: { color: tokens.ink, fontFamily: "IBM Plex Mono", fontSize: 12 },
      formatter: (raw: unknown) => {
        const rows = (Array.isArray(raw) ? raw : [raw]) as TooltipRow[];
        const title = rows[0]?.axisValue ?? "";
        const lines = rows.map((row) => {
          const dot = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${row.color ?? tokens.ink3};margin-right:7px"></span>`;
          const value = typeof row.value === "number" ? formatMoney(row.value) : String(row.value ?? "");
          return `<div style="display:flex;justify-content:space-between;gap:18px;align-items:center"><span>${dot}${value}</span><span style="color:${tokens.ink3}">${row.seriesName ?? ""}</span></div>`;
        });
        return `<div style="min-width:170px"><div style="margin-bottom:5px;color:${tokens.ink3}">${title}</div>${lines.join("")}</div>`;
      },
    },
    xAxis: {
      type: "category",
      data: months,
      name: "Month",
      nameLocation: "middle",
      nameGap: 34,
      nameTextStyle: { color: tokens.ink3, fontFamily: "IBM Plex Mono", fontSize: 10 },
      axisLine: { lineStyle: { color: tokens.ruleStrong } },
      axisTick: { show: false },
      axisLabel: {
        color: tokens.ink2,
        fontFamily: "IBM Plex Mono",
        fontSize: 10,
        interval: months.length > 12 ? 1 : 0,
      },
    },
    yAxis: {
      type: "value",
      name: currency,
      nameLocation: "end",
      nameGap: 12,
      nameTextStyle: { color: tokens.ink3, fontFamily: "IBM Plex Mono", fontSize: 10 },
      splitLine: { lineStyle: { color: tokens.rule, type: "solid", width: 1 } },
      axisLabel: {
        color: tokens.ink2,
        fontFamily: "IBM Plex Mono",
        fontSize: 10,
        formatter: (value: number) => formatCompact(value),
      },
    },
    series: series.map((item, index) => {
      const color = tokens.series[item.tone - 1];
      if (isCumulative) {
        return {
          name: item.label,
          type: "line",
          stack: "total",
          showSymbol: false,
          symbol: "circle",
          symbolSize: 4,
          data: values[index],
          lineStyle: { width: 2, color },
          itemStyle: { color, borderColor: tokens.paper, borderWidth: 2 },
          areaStyle: { color, opacity: 0.16 },
          emphasis: { focus: "series" },
        };
      }
      return {
        name: item.label,
        type: "bar",
        stack: "income",
        barMaxWidth: 22,
        data: values[index],
        itemStyle: {
          color,
          borderColor: tokens.paper,
          borderWidth: 2,
          borderRadius: index === series.length - 1 ? [4, 4, 0, 0] : 0,
        },
        emphasis: { focus: "series" },
      };
    }) as EChartsCoreOption["series"],
  };
}

export function IncomeChart({ months, series, cumulative, currency }: IncomeChartProps) {
  const option = useCallback(
    (tokens: ChartTokens) => incomeOption(months, series, cumulative, currency, tokens),
    [months, series, cumulative, currency],
  );

  return (
    <EChart
      option={option}
      ariaLabel={`Expected income by month in ${currency}`}
      className="income-chart-host"
    />
  );
}
