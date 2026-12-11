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
import type { Currency, ExchangeRate } from "../types";

interface RatesContextValue {
  latestDate: Date | null;
  updatedLabel: string;
  rates: Record<Currency, number>;
  convert: (amount: number, from: Currency, to: Currency) => number;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

const FALLBACK_RATES: Record<Currency, number> = {
  USD: 1,
  SEK: RATES_PER_USD.SEK,
  LKR: RATES_PER_USD.LKR,
};

const RatesContext = createContext<RatesContextValue | null>(null);

async function fetchRates(signal: AbortSignal): Promise<ExchangeRate[]> {
  return api.exchangeRates.list({}, signal);
}

export function RatesProvider({ children }: { children: ReactNode }) {
  const fetchOnce = useCallback(fetchRates, []);
  const { data, error, loading, reload } = useResource(fetchOnce, [fetchOnce]);

  const latest = data && data.length > 0 ? data[data.length - 1] : undefined;

  const rates = useMemo<Record<Currency, number>>(
    () => ({
      USD: 1,
      SEK: latest?.sek ?? FALLBACK_RATES.SEK,
      LKR: latest?.lkr ?? FALLBACK_RATES.LKR,
    }),
    [latest],
  );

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
      return (amount / rates[from]) * rates[to];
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
