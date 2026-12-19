import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { api } from "../api/client";
import { parseIsoDate } from "../lib/dates";
import { RATES_PER_USD } from "../lib/money";
import { useResource } from "../lib/useResource";
import { DEFAULT_CURRENCIES, type Currency, type ExchangeRate } from "../types";
import { useCurrency } from "./CurrencyProvider";

interface RatesContextValue {
  latestDate: Date | null;
  updatedLabel: string;
  rates: Record<Currency, number>;
  convert: (amount: number, from: Currency, to: Currency) => number;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

const RatesContext = createContext<RatesContextValue | null>(null);

async function fetchRates(signal: AbortSignal): Promise<ExchangeRate[]> {
  return api.exchangeRates.list({}, signal);
}

export function RatesProvider({ children }: { children: ReactNode }) {
  const { currencies } = useCurrency();
  const currencyKey = currencies.join(",");
  const fetchOnce = useCallback(fetchRates, []);
  const { data, error, loading, reload } = useResource(fetchOnce, [fetchOnce, currencyKey]);

  const latest = data && data.length > 0 ? data[data.length - 1] : undefined;

  const rates = useMemo<Record<Currency, number>>(() => {
    const merged: Record<Currency, number> = { USD: 1 };
    for (const code of DEFAULT_CURRENCIES) {
      if (code !== "USD") merged[code] = RATES_PER_USD[code];
    }
    if (latest?.rates) {
      for (const [code, value] of Object.entries(latest.rates)) {
        if (typeof value === "number") merged[code] = value;
      }
    }
    return merged;
  }, [latest]);

  const latestDate = useMemo(
    () => (latest ? parseIsoDate(latest.date) : null),
    [latest],
  );

  const updatedLabel = useMemo(() => {
    if (!latestDate) return "No rate data";
    const dateLabel = latestDate.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    if (!latest?.fetchedAt) return dateLabel;
    const timeLabel = new Date(latest.fetchedAt).toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${dateLabel}, ${timeLabel}`;
  }, [latestDate, latest]);

  const convert = useCallback(
    (amount: number, from: Currency, to: Currency) => {
      if (from === to) return amount;
      const fromRate = rates[from];
      const toRate = rates[to];
      if (!fromRate || !toRate) return amount;
      return (amount / fromRate) * toRate;
    },
    [rates],
  );

  const value = useMemo(
    () => ({
      latestDate,
      updatedLabel,
      rates,
      convert,
      loading,
      error,
      reload,
    }),
    [latestDate, updatedLabel, rates, convert, loading, error, reload],
  );

  return <RatesContext.Provider value={value}>{children}</RatesContext.Provider>;
}

export function useRates(): RatesContextValue {
  const context = useContext(RatesContext);
  if (!context) throw new Error("useRates must be used inside RatesProvider");
  return context;
}
