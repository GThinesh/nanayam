import { formatShort } from "../lib/money";

export interface IncomeSeries {
  label: string;
  className: string;
  values: number[];
}

interface IncomeChartProps {
  months: string[];
  series: IncomeSeries[];
  cumulative: boolean;
  currency: string;
}

const WIDTH = 780;
const HEIGHT = 250;
const PAD = { left: 62, right: 16, top: 18, bottom: 30 };

export function IncomeChart({ months, series, cumulative, currency }: IncomeChartProps) {
  const totals = months.map((_, index) =>
    series.reduce((sum, item) => sum + (item.values[index] ?? 0), 0),
  );
  const max = cumulative
    ? Math.max(1, totals.reduce((sum, value) => sum + value, 0))
    : Math.max(1, ...totals);
  const chartWidth = WIDTH - PAD.left - PAD.right;
  const chartHeight = HEIGHT - PAD.top - PAD.bottom;
  const groupWidth = chartWidth / Math.max(1, months.length);
  const barWidth = Math.min(20, groupWidth / 3);
  const labelEvery = Math.max(1, Math.ceil(months.length / 8));

  const x = (index: number) => PAD.left + groupWidth * index + groupWidth / 2;
  const y = (value: number) => PAD.top + chartHeight - (value / max) * chartHeight;

  let cumulativeLine = "";
  let cumulativeArea = "";
  if (cumulative) {
    let running = 0;
    const points = months.map((_, index) => {
      running += totals[index];
      return `${x(index)},${y(running)}`;
    });
    cumulativeLine = `M${points.join(" L")}`;
    cumulativeArea = `${cumulativeLine} L${x(months.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  }

  return (
    <svg
      className="chart income-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Expected income by month in ${currency}`}
    >
      <title>Expected income by month</title>

      {[0, 0.5, 1].map((fraction) => {
        const value = max * fraction;
        return (
          <g key={fraction}>
            <line
              className="grid"
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(value)}
              y2={y(value)}
            />
            <text x={PAD.left - 8} y={y(value) + 3} textAnchor="end">
              {formatShort(value)}
            </text>
          </g>
        );
      })}

      <line
        className="baseline"
        x1={PAD.left}
        x2={WIDTH - PAD.right}
        y1={y(0)}
        y2={y(0)}
      />

      {cumulative ? (
        <>
          <path className="income-area" d={cumulativeArea} />
          <path className="income-line" d={cumulativeLine} />
        </>
      ) : (
        months.map((month, index) => {
          let stack = 0;
          return (
            <g key={month}>
              {series.map((item) => {
                const value = item.values[index] ?? 0;
                if (value <= 0) return null;
                const top = y(stack + value);
                const height = y(stack) - top;
                stack += value;
                return (
                  <rect
                    key={item.label}
                    className={item.className}
                    x={x(index) - barWidth / 2}
                    y={top}
                    width={barWidth}
                    height={height}
                    rx="1"
                  />
                );
              })}
            </g>
          );
        })
      )}

      {months.map((month, index) =>
        index % labelEvery === 0 ? (
          <text key={month} x={x(index)} y={HEIGHT - 10} textAnchor="middle">
            {month}
          </text>
        ) : null,
      )}
    </svg>
  );
}
