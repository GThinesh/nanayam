import { formatShort } from "../lib/money";

const WIDTH = 780;
const HEIGHT = 230;
const PAD = { left: 62, right: 14, top: 18, bottom: 28 };

export interface CashflowData {
  months: string[];
  income: number[];
  expense: number[];
}

export function CashflowChart({ data }: { data: CashflowData }) {
  const maxIncome = Math.max(0, ...data.income);
  const maxExpense = Math.max(0, ...data.expense);
  const span = Math.max(maxIncome + maxExpense, 1);
  const zeroY = PAD.top + (maxIncome / span) * (HEIGHT - PAD.top - PAD.bottom);
  const scale = (HEIGHT - PAD.top - PAD.bottom) / span;
  const groupWidth = (WIDTH - PAD.left - PAD.right) / Math.max(1, data.months.length);
  const barWidth = Math.min(22, groupWidth / 4);

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label="Monthly income and expenses"
    >
      <title>Monthly cash flow, last six months</title>

      <line
        className="baseline"
        x1={PAD.left}
        x2={WIDTH - PAD.right}
        y1={zeroY}
        y2={zeroY}
      />

      {data.months.map((month, index) => {
        const center = PAD.left + groupWidth * index + groupWidth / 2;
        return (
          <g key={`${month}-${index}`}>
            <rect
              className="bar-income"
              x={center - barWidth - 1}
              y={zeroY - data.income[index] * scale}
              width={barWidth}
              height={data.income[index] * scale}
            />
            <rect
              className="bar-expense"
              x={center + 1}
              y={zeroY}
              width={barWidth}
              height={data.expense[index] * scale}
            />
            <text x={center} y={HEIGHT - 8} textAnchor="middle">
              {month}
            </text>
          </g>
        );
      })}

      {[
        { value: maxIncome, y: zeroY - maxIncome * scale },
        { value: 0, y: zeroY },
        { value: -maxExpense, y: zeroY + maxExpense * scale },
      ].map((label, index) => (
        <text key={index} x={PAD.left - 8} y={label.y + 3} textAnchor="end">
          {formatShort(label.value)}
        </text>
      ))}
    </svg>
  );
}
