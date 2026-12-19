import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, type SettingsRecord } from "../api/client";
import { messageFor } from "../lib/errors";
import { DEFAULT_CURRENCIES, type Currency } from "../types";

const LEGACY_CURRENCY_STORAGE_KEY = "nanayam-currency";

function readLegacyCurrency(): Currency | null {
  try {
    return localStorage.getItem(LEGACY_CURRENCY_STORAGE_KEY);
  } catch {
    return null;
  }
}

function clearLegacyCurrency(): void {
  try {
    localStorage.removeItem(LEGACY_CURRENCY_STORAGE_KEY);
  } catch {
    /* nothing to clear when storage is unavailable */
  }
}

interface CurrencyContextValue {
  currency: Currency;
  currencies: Currency[];
  defaultCurrency: Currency;
  loading: boolean;
  error: string | null;
  setCurrency: (next: Currency) => Promise<void>;
  setDefaultCurrency: (next: Currency) => Promise<void>;
  addCurrency: (code: string) => Promise<void>;
  removeCurrency: (code: Currency) => Promise<void>;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({
  children,
  initial,
}: {
  children: ReactNode;
  initial?: Currency;
}) {
  const [currencies, setCurrencies] = useState<Currency[]>([...DEFAULT_CURRENCIES]);
  const [defaultCurrency, setDefaultCurrencyState] = useState<Currency>(initial ?? "SEK");
  const [currency, setCurrencyState] = useState<Currency>(initial ?? "SEK");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const currencyRef = useRef(currency);
  currencyRef.current = currency;

  const applySettings = useCallback((next: SettingsRecord) => {
    const nextCurrencies =
      next.currencies && next.currencies.length > 0
        ? next.currencies
        : [...DEFAULT_CURRENCIES];
    setCurrencies(nextCurrencies);
    setDefaultCurrencyState(next.defaultDisplayCurrency);
    setCurrencyState(
      nextCurrencies.includes(next.displayCurrency)
        ? next.displayCurrency
        : next.defaultDisplayCurrency,
    );
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void (async () => {
      try {
        let loaded = await api.settings.get(controller.signal);
        if (!active) return;
        const legacy = readLegacyCurrency();
        if (legacy && loaded.currencies.includes(legacy)) {
          try {
            const saved = await api.settings.update({ displayCurrency: legacy });
            if (!active) return;
            loaded = saved;
          } catch {
            /* keep the server value if migration fails */
          }
          clearLegacyCurrency();
        }
        applySettings(loaded);
      } catch (caught) {
        if (active) setError(messageFor(caught));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [applySettings]);

  const setCurrency = useCallback(
    async (next: Currency) => {
      const previous = currencyRef.current;
      setCurrencyState(next);
      setError(null);
      try {
        applySettings(await api.settings.update({ displayCurrency: next }));
      } catch (caught) {
        setCurrencyState(previous);
        setError(messageFor(caught));
        throw caught;
      }
    },
    [applySettings],
  );

  const setDefaultCurrency = useCallback(
    async (next: Currency) => {
      setError(null);
      try {
        applySettings(await api.settings.update({ defaultDisplayCurrency: next }));
      } catch (caught) {
        setError(messageFor(caught));
        throw caught;
      }
    },
    [applySettings],
  );

  const addCurrency = useCallback(
    async (raw: string) => {
      setError(null);
      try {
        applySettings(await api.settings.addCurrency(raw.trim().toUpperCase()));
      } catch (caught) {
        setError(messageFor(caught));
        throw caught;
      }
    },
    [applySettings],
  );

  const removeCurrency = useCallback(
    async (code: Currency) => {
      setError(null);
      try {
        applySettings(await api.settings.removeCurrency(code));
      } catch (caught) {
        setError(messageFor(caught));
        throw caught;
      }
    },
    [applySettings],
  );

  const value = useMemo(
    () => ({
      currency,
      currencies,
      defaultCurrency,
      loading,
      error,
      setCurrency,
      setDefaultCurrency,
      addCurrency,
      removeCurrency,
    }),
    [
      currency,
      currencies,
      defaultCurrency,
      loading,
      error,
      setCurrency,
      setDefaultCurrency,
      addCurrency,
      removeCurrency,
    ],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const context = useContext(CurrencyContext);
  if (!context) throw new Error("useCurrency must be used inside CurrencyProvider");
  return context;
}
