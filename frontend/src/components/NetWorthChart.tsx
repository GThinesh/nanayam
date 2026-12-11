import type { NetWorthSeries } from "../api/client";
import { parseIsoDate } from "../lib/dates";
import { formatShort } from "../lib/money";
import type { ChartRange } from "../types";

const WIDTH = 780;
const HEIGHT = 300;
const PAD = { left: 62, right: 14, top: 16, bottom: 30 };

interface Point {
  x: number;
  y: number;
}

function pathFrom(points: Point[]): string {
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
}

export function NetWorthChart({
  range,
  series,
}: {
  range: ChartRange;
  series: NetWorthSeries;
}) {
  const dates = series.points.map((point) => parseIsoDate(point.date));
  const values = series.points.map((point) => Number(point.value));

  if (values.length === 0) {
    return <p className="panel-sub">No net worth history yet.</p>;
  }

  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  } else {
    const span = max - min;
    min -= span * 0.03;
    max += span * 0.03;
  }

  const xAt = (index: number) =>
    PAD.left + (index * (WIDTH - PAD.left - PAD.right)) / Math.max(1, values.length - 1);
  const yAt = (value: number) =>
    PAD.top + (1 - (value - min) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom);

  const points = values.map((value, index) => ({ x: xAt(index), y: yAt(value) }));
  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = `${pathFrom(points)} L ${last.x.toFixed(2)} ${
    HEIGHT - PAD.bottom
  } L ${first.x.toFixed(2)} ${HEIGHT - PAD.bottom} Z`;
  const todayX = xAt(values.length - 1);

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Net worth over time, ${range}`}
    >
      <title>
        {`Net worth, ${range}, from ${formatShort(values[0])} to ${formatShort(
          values[values.length - 1],
        )} ${series.currency}`}
      </title>

      {Array.from({ length: 4 }, (_, index) => {
        const value = min + ((max - min) * index) / 3;
        const y = yAt(value);
        return (
          <g key={index}>
            <line className="grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} />
            <text x={PAD.left - 8} y={y + 3} textAnchor="end">
              {formatShort(value)}
            </text>
          </g>
        );
      })}

      <path className="area" d={areaPath} />
      <path className="line" d={pathFrom(points)} />

      <line
        className="today"
        x1={todayX}
        x2={todayX}
        y1={PAD.top}
        y2={HEIGHT - PAD.bottom}
      />
      <circle className="dot" cx={todayX} cy={yAt(values[values.length - 1])} r={4} />

      <line
        className="axis"
        x1={PAD.left}
        x2={WIDTH - PAD.right}
        y1={HEIGHT - PAD.bottom}
        y2={HEIGHT - PAD.bottom}
      />

      {Array.from({ length: 5 }, (_, index) => {
        const dateIndex = Math.round((index * (dates.length - 1)) / 4);
        const date = dates[dateIndex];
        return (
          <text
            key={index}
            x={xAt(dateIndex)}
            y={HEIGHT - 8}
            textAnchor={index === 0 ? "start" : index === 4 ? "end" : "middle"}
          >
            {`${date.toLocaleDateString("en-GB", { month: "short" })} '${String(
              date.getFullYear(),
            ).slice(2)}`}
          </text>
        );
      })}
    </svg>
  );
}
