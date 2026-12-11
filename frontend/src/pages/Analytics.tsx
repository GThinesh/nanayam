import { useMemo, useState } from "react";
import {
  api,
  type CashFlowRow,
  type DepositScheduleRow,
  type NetWorthAttribution,
} from "../api/client";
import { CurrencySwitch } from "../components/CurrencySwitch";
import { PageHeader } from "../components/PageHeader";
import { Segmented, type SegmentedOption } from "../components/Segmented";
import { addMonthsIso, todayIso } from "../lib/dates";
import { useResource } from "../lib/useResource";
import { useAccounts } from "../state/AccountsProvider";
import { useCurrency } from "../state/CurrencyProvider";
import { useRates } from "../state/RatesProvider";
import type { Category } from "../types";
import { CommitmentsTab } from "./analytics/CommitmentsTab";
import { ResilienceTab } from "./analytics/ResilienceTab";
import { SpendingTab } from "./analytics/SpendingTab";
import { WealthTab } from "./analytics/WealthTab";

type AnalyticsTab = "resilience" | "spending" | "commitments" | "wealth";
type AnalyticsRange = "6M" | "1Y" | "2Y";

const TAB_OPTIONS: readonly SegmentedOption<AnalyticsTab>[] = [
  { value: "resilience", label: "Resilience" },
  { value: "spending", label: "Spending" },
  { value: "commitments", label: "Commitments" },
  { value: "wealth", label: "Wealth" },
];

const RANGE_OPTIONS: readonly AnalyticsRange[] = ["6M", "1Y", "2Y"];
const RANGE_MONTHS: Record<AnalyticsRange, number> = { "6M": 6, "1Y": 12, "2Y": 24 };

export function Analytics() {
  const { currency } = useCurrency();
  const { convert } = useRates();
  const { accounts, balances } = useAccounts();
  const [tab, setTab] = useState<AnalyticsTab>("resilience");
  const [range, setRange] = useState<AnalyticsRange>("1Y");

  const to = useMemo(() => todayIso(), []);
  const from = useMemo(() => addMonthsIso(to, -RANGE_MONTHS[range]), [to, range]);

  const cashFlow = useResource<CashFlowRow[]>(
    (signal) => api.reports.cashFlow({ currency, from, to }, signal),
    [currency, from, to],
  );
  const categories = useResource<Category[]>(
    (signal) => api.categories.list(true, signal),
    [],
  );
  const deposits = useResource<DepositScheduleRow[]>(
    (signal) => api.reports.deposits({}, signal),
    [],
  );
  const attribution = useResource<NetWorthAttribution>(
    (signal) => api.reports.attribution({ currency, from, to }, signal),
    [currency, from, to],
  );

  return (
    <>
      <PageHeader kicker="Analysis" title="Analytics">
        <CurrencySwitch />
      </PageHeader>

      <div className="content">
        <div className="analytics-toolbar">
          <Segmented
            className="seg analytics-tabs"
            options={TAB_OPTIONS}
            value={tab}
            onChange={setTab}
            ariaLabel="Analytics view"
          />
          <div className="range" role="group" aria-label="Analytics range">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={range === option}
                onClick={() => setRange(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        {tab === "resilience" ? (
          <ResilienceTab
            rows={cashFlow.data ?? []}
            accounts={accounts}
            balances={balances}
            convert={convert}
            currency={currency}
            loading={cashFlow.loading}
            error={cashFlow.error}
          />
        ) : null}

        {tab === "spending" ? (
          <SpendingTab
            rows={cashFlow.data ?? []}
            categories={categories.data ?? []}
            currency={currency}
            loading={cashFlow.loading}
            error={cashFlow.error}
          />
        ) : null}

        {tab === "commitments" ? (
          <CommitmentsTab
            deposits={deposits.data ?? []}
            convert={convert}
            currency={currency}
            loading={deposits.loading}
            error={deposits.error}
          />
        ) : null}

        {tab === "wealth" ? (
          <WealthTab
            attribution={attribution.data}
            currency={currency}
            loading={attribution.loading}
            error={attribution.error}
          />
        ) : null}
      </div>
    </>
  );
}
