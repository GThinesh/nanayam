import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";
import { useTheme } from "../state/ThemeProvider";
import type { Currency } from "../types";

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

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

interface ChartTokens {
  paper: string;
  paper2: string;
  ink: string;
  ink2: string;
  ink3: string;
  rule: string;
  ruleStrong: string;
  series: [string, string, string];
}

type TooltipRow = {
  color?: string;
  value?: number | string;
  seriesName?: string;
  axisValue?: string;
};

const moneyFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

function formatMoney(value: number): string {
  return moneyFormat.format(Math.round(value));
}

function compact(value: number): string {
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(absolute >= 10_000_000 ? 0 : 1)}m`;
  }
  if (absolute >= 1_000) {
    return `${(value / 1_000).toFixed(absolute >= 10_000 ? 0 : 1)}k`;
  }
  return String(Math.round(value));
}

function cumulativeValues(values: number[]): number[] {
  let sum = 0;
  return values.map((value) => (sum += value));
}

function readTokens(): ChartTokens {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    paper: token("--paper"),
    paper2: token("--paper-2"),
    ink: token("--ink"),
    ink2: token("--ink-2"),
    ink3: token("--ink-3"),
    rule: token("--rule"),
    ruleStrong: token("--rule-strong"),
    series: [token("--series-1"), token("--series-2"), token("--series-3")],
  };
}

function chartOption(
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
        formatter: (value: number) => compact(value),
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
  const hostRef = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (host.clientWidth === 0 || host.clientHeight === 0) return;

    const chart = echarts.init(host);
    chart.setOption(chartOption(months, series, cumulative, currency, readTokens()));

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => chart.resize());
    observer?.observe(host);

    return () => {
      observer?.disconnect();
      chart.dispose();
    };
  }, [months, series, cumulative, currency, theme]);

  return (
    <div
      ref={hostRef}
      className="income-chart-host"
      role="img"
      aria-label={`Expected income by month in ${currency}`}
    />
  );
}
