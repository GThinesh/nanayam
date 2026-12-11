import { useMemo } from "react";
import type { IncomeSeries } from "./IncomeChart";
import type { Currency } from "../types";

interface IncomeTableProps {
  months: string[];
  series: IncomeSeries[];
  cumulative: boolean;
  currency: Currency;
}

const moneyFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

function cumulativeValues(values: number[]): number[] {
  let sum = 0;
  return values.map((value) => (sum += value));
}

export function IncomeTable({ months, series, cumulative, currency }: IncomeTableProps) {
  const values = useMemo(
    () => series.map((item) => (cumulative ? cumulativeValues(item.values) : item.values)),
    [series, cumulative],
  );

  if (series.length === 0) {
    return <p className="panel-sub">Choose at least one source to see the table.</p>;
  }

  return (
    <div className="income-table-wrap">
      <table className="income-table">
        <caption className="visually-hidden">
          {cumulative ? "Cumulative" : "Monthly"} income in {currency}
        </caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            {series.map((item) => (
              <th key={item.label} scope="col">
                {item.label}
              </th>
            ))}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month, index) => {
            const total = values.reduce((sum, column) => sum + (column[index] ?? 0), 0);
            return (
              <tr key={month}>
                <th scope="row">{month}</th>
                {values.map((column, seriesIndex) => (
                  <td key={series[seriesIndex].label}>
                    {moneyFormat.format(Math.round(column[index] ?? 0))}
                  </td>
                ))}
                <td className="total">{moneyFormat.format(Math.round(total))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
