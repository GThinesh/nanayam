export interface ChartTokens {
  paper: string;
  paper2: string;
  ink: string;
  ink2: string;
  ink3: string;
  rule: string;
  ruleStrong: string;
  red: string;
  font: string;
  series: [string, string, string, string, string];
}

const moneyFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

export function readChartTokens(): ChartTokens {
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
    red: token("--red"),
    font: token("--chart-font") || token("--mono"),
    series: [
      token("--series-1"),
      token("--series-2"),
      token("--series-3"),
      token("--series-4"),
      token("--series-5"),
    ],
  };
}

export function formatMoney(value: number): string {
  return moneyFormat.format(Math.round(value));
}

export function formatCompact(value: number): string {
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(absolute >= 10_000_000 ? 0 : 1)}m`;
  }
  if (absolute >= 1_000) {
    return `${(value / 1_000).toFixed(absolute >= 10_000 ? 0 : 1)}k`;
  }
  return String(Math.round(value));
}

export function cumulativeValues(values: number[]): number[] {
  let sum = 0;
  return values.map((value) => (sum += value));
}

export function percent(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}
