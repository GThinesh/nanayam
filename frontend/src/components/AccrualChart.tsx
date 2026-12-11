import { formatShortDate } from "../lib/dates";
import { formatShort } from "../lib/money";
import type { Currency } from "../types";

interface AccrualChartProps {
  netInterest: number;
  progress: number;
  startDate: string;
  endDate: string;
  currency: Currency;
}

export function AccrualChart({
  netInterest,
  progress,
  startDate,
  endDate,
  currency,
}: AccrualChartProps) {
  const clamped = Math.min(1, Math.max(0, progress));
  const todayX = 60 + clamped * 680;
  const todayY = 200 - clamped * 160;
  const labels = [netInterest, netInterest * (2 / 3), netInterest / 3, 0];

  return (
    <svg
      className="chart"
      viewBox="0 0 760 240"
      role="img"
      aria-label={`Net interest accrual from ${formatShortDate(startDate)} to ${formatShortDate(
        endDate,
      )} in ${currency}`}
    >
      <title>Net interest accrual over the deposit term</title>

      <line className="grid" x1="60" x2="740" y1="40" y2="40" />
      <line className="grid" x1="60" x2="740" y1="93" y2="93" />
      <line className="grid" x1="60" x2="740" y1="146" y2="146" />
      <line className="grid" x1="60" x2="740" y1="200" y2="200" />

      {labels.map((value, index) => (
        <text key={index} x="52" y={43 + index * 53} textAnchor="end">
          {formatShort(value)}
        </text>
      ))}

      <path className="area" d="M60,200 L740,40 L740,200 Z" />
      <path className="line" d="M60,200 L740,40" />

      <line className="today" x1={todayX} x2={todayX} y1="40" y2="200" />
      <circle className="dot" cx={todayX} cy={todayY} r="4" />

      <text x="60" y="224" textAnchor="start">
        {formatShortDate(startDate)}
      </text>
      <text x={todayX} y="224" textAnchor="middle">
        {formatShortDate(new Date().toISOString().slice(0, 10))}
      </text>
      <text x="740" y="224" textAnchor="end">
        {formatShortDate(endDate)}
      </text>

      <line className="axis" x1="60" x2="740" y1="200" y2="200" />
    </svg>
  );
}
