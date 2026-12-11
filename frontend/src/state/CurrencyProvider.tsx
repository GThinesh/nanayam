import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { CURRENCIES, type Currency } from "../types";

const CURRENCY_STORAGE_KEY = "nanayam-currency";

function readInitialCurrency(): Currency {
  try {
    const stored = localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (stored && (CURRENCIES as readonly string[]).includes(stored)) {
      return stored as Currency;
    }
  } catch {
    /* storage can be unavailable; fall back to the home currency */
  }
  return "SEK";
}

interface CurrencyContextValue {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({
  children,
  initial,
}: {
  children: ReactNode;
  initial?: Currency;
}) {
  const [currency, setCurrencyState] = useState<Currency>(
    () => initial ?? readInitialCurrency(),
  );

  const setCurrency = useCallback((next: Currency) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    } catch {
      /* the choice still applies for this session */
    }
  }, []);

  const value = useMemo(() => ({ currency, setCurrency }), [currency, setCurrency]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const context = useContext(CurrencyContext);
  if (!context) throw new Error("useCurrency must be used inside CurrencyProvider");
  return context;
}
