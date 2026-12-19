import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { AccountRecord } from "../api/client";

export const SEARCH_ALL_ACCOUNTS_LABEL = "Search all accounts…";

interface AccountComboboxProps {
  id?: string;
  accounts: readonly AccountRecord[];
  value: string;
  recentIds: readonly string[];
  limit: number;
  onChange: (id: string) => void;
  disabled?: boolean;
}

type Row =
  | { kind: "account"; account: AccountRecord }
  | { kind: "expand" };

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function labelFor(account: AccountRecord): string {
  return `${account.name} · ${account.currency}`;
}

/**
 * Account picker that lists only the most recently used accounts at first.
 * The last option, "Search all accounts…", expands the list to every account
 * so the user can type to filter.
 */
export function AccountCombobox({
  id,
  accounts,
  value,
  recentIds,
  limit,
  onChange,
  disabled = false,
}: AccountComboboxProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const selected = accounts.find((account) => account.id === value);
  const recentAccounts = useMemo(() => {
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const seen = new Set<string>();
    const list: AccountRecord[] = [];
    for (const recentId of recentIds) {
      if (list.length >= limit) break;
      const account = byId.get(recentId);
      if (!account || seen.has(recentId)) continue;
      seen.add(recentId);
      list.push(account);
    }
    return list.length > 0 ? list : accounts.slice(0, limit);
  }, [accounts, recentIds, limit]);

  const filteredAll = useMemo(() => {
    const needle = normalize(query);
    if (needle === "") return accounts;
    return accounts.filter(
      (account) =>
        normalize(account.name).includes(needle) ||
        account.currency.toLowerCase().includes(needle),
    );
  }, [accounts, query]);

  const shownAccounts = expanded ? filteredAll : recentAccounts;
  const showExpand = !expanded && accounts.length > shownAccounts.length;
  const rows: Row[] = useMemo(
    () => [
      ...shownAccounts.map((account): Row => ({ kind: "account", account })),
      ...(showExpand ? [{ kind: "expand" } as Row] : []),
    ],
    [shownAccounts, showExpand],
  );

  function openList() {
    if (disabled) return;
    setQuery("");
    setExpanded(false);
    setActiveIndex(-1);
    setOpen(true);
  }

  function closeList() {
    setOpen(false);
    setExpanded(false);
    setQuery("");
    setActiveIndex(-1);
  }

  function choose(account: AccountRecord) {
    onChange(account.id);
    closeList();
  }

  function expand() {
    setExpanded(true);
    setQuery("");
    setActiveIndex(-1);
    inputRef.current?.focus();
  }

  function activate(row: Row) {
    if (row.kind === "account") choose(row.account);
    else expand();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openList();
        return;
      }
      setActiveIndex((index) =>
        index < 0 ? 0 : Math.min(index + 1, rows.length - 1),
      );
      return;
    }
    if (event.key === "ArrowUp") {
      if (!open) return;
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter" && open) {
      const row = activeIndex >= 0 ? rows[activeIndex] : rows[0];
      if (row) {
        event.preventDefault();
        activate(row);
      } else {
        closeList();
      }
      return;
    }
    if (event.key === "Escape") {
      closeList();
      inputRef.current?.blur();
    }
  }

  const closedLabel = selected ? labelFor(selected) : "";

  return (
    <div className="combo">
      <input
        id={id}
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        value={open ? query : closedLabel}
        placeholder={selected ? closedLabel : "Select account"}
        onFocus={openList}
        onClick={() => {
          if (!open) openList();
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setExpanded(true);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onBlur={closeList}
        onKeyDown={handleKeyDown}
      />

      {open ? (
        <ul id={listId} className="combo-list" role="listbox">
          {rows.map((row, index) => {
            const active = index === activeIndex;
            if (row.kind === "expand") {
              return (
                <li
                  key="expand-all"
                  role="option"
                  aria-selected={active}
                  className={`combo-option combo-expand${active ? " active" : ""}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={expand}
                >
                  {SEARCH_ALL_ACCOUNTS_LABEL}
                </li>
              );
            }
            return (
              <li
                key={row.account.id}
                role="option"
                aria-selected={active}
                className={active ? "combo-option active" : "combo-option"}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(row.account)}
              >
                <span>{row.account.name}</span>
                <span className="combo-country">{row.account.currency}</span>
              </li>
            );
          })}

          {rows.length === 0 ? (
            <li className="combo-empty">No accounts match “{query.trim()}”.</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
