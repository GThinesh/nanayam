import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { api, type AccountRecord } from "../api/client";
import { useResource } from "../lib/useResource";

interface AccountsData {
  accounts: AccountRecord[];
  balances: Record<string, number>;
}

interface AccountsContextValue {
  accounts: AccountRecord[];
  balances: Record<string, number>;
  loading: boolean;
  error: Error | null;
  reload: () => void;
  accountById: (id: string | undefined) => AccountRecord | undefined;
}

const EMPTY_ACCOUNTS: AccountRecord[] = [];
const EMPTY_BALANCES: Record<string, number> = {};

const AccountsContext = createContext<AccountsContextValue | null>(null);

async function fetchAccounts(signal: AbortSignal): Promise<AccountsData> {
  const accounts = await api.accounts.list(undefined, undefined, undefined, signal);
  const entries = await Promise.all(
    accounts.map(async (account) => {
      const balance = await api.accounts.balance(account.id, undefined, signal);
      return [account.id, balance.balance] as const;
    }),
  );
  return { accounts, balances: Object.fromEntries(entries) };
}

export function AccountsProvider({ children }: { children: ReactNode }) {
  const fetchOnce = useCallback(fetchAccounts, []);
  const { data, error, loading, reload } = useResource(fetchOnce, [fetchOnce]);

  const accounts = data?.accounts ?? EMPTY_ACCOUNTS;
  const balances = data?.balances ?? EMPTY_BALANCES;

  const byId = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );

  const accountById = useCallback(
    (id: string | undefined) => (id ? byId.get(id) : undefined),
    [byId],
  );

  const value = useMemo(
    () => ({ accounts, balances, loading, error, reload, accountById }),
    [accounts, balances, loading, error, reload, accountById],
  );

  return <AccountsContext.Provider value={value}>{children}</AccountsContext.Provider>;
}

export function useAccounts(): AccountsContextValue {
  const context = useContext(AccountsContext);
  if (!context) throw new Error("useAccounts must be used inside AccountsProvider");
  return context;
}
