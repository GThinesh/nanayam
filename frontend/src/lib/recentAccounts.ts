const RECENT_ACCOUNTS_KEY = "nanayam-recent-account-ids";
const MAX_REMEMBERED = 20;

function readRaw(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_ACCOUNTS_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === "string" && value !== "");
  } catch {
    return [];
  }
}

export function readRecentAccountIds(): string[] {
  return readRaw();
}

/** Moves the given account ids to the front of the recently-used list. */
export function rememberAccountUse(accountIds: readonly string[]): void {
  const fresh = accountIds.filter((id) => id !== "");
  if (fresh.length === 0) return;
  const next = mergeRecentAccountIds(fresh, readRaw()).slice(0, MAX_REMEMBERED);
  try {
    localStorage.setItem(RECENT_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    /* the in-session order still applies until storage is available */
  }
}

/** Local picks first, then the ledger's newest accounts, each id once. */
export function mergeRecentAccountIds(
  local: readonly string[],
  ledger: readonly string[],
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const id of [...local, ...ledger]) {
    if (id === "" || seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
  }
  return merged;
}
