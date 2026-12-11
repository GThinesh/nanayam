import type { ReactNode } from "react";

export type NavIconName =
  | "overview"
  | "transactions"
  | "recurring"
  | "income"
  | "analytics"
  | "pivot"
  | "accounts"
  | "categories"
  | "settings";

const ICON_PATHS: Record<NavIconName, ReactNode> = {
  overview: (
    <>
      <rect x="3" y="3" width="6" height="6" />
      <rect x="11" y="3" width="6" height="6" />
      <rect x="3" y="11" width="6" height="6" />
      <rect x="11" y="11" width="6" height="6" />
    </>
  ),
  transactions: (
    <>
      <path d="M3 6h14M3 10h9M3 14h6" />
      <path d="M14 12l3 2-3 2" />
    </>
  ),
  recurring: (
    <>
      <path d="M4 8a6.5 6.5 0 0 1 11-2.4" />
      <path d="M15 3v3.2h-3.2" />
      <path d="M16 12a6.5 6.5 0 0 1-11 2.4" />
      <path d="M5 17v-3.2h3.2" />
    </>
  ),
  income: (
    <>
      <path d="M3 15l4-4 3 3 7-8" />
      <path d="M12 6h5v5" />
    </>
  ),
  analytics: (
    <>
      <path d="M4 16V9M9 16V4M14 16v-6M3 16h14" />
    </>
  ),
  pivot: (
    <>
      <path d="M3 5h14M3 10h14M3 15h14" />
      <path d="M8 3v14" />
    </>
  ),
  accounts: (
    <>
      <path d="M3 8l7-4 7 4" />
      <path d="M4 8v7h12V8" />
      <path d="M7 10v4M10 10v4M13 10v4" />
    </>
  ),
  categories: (
    <>
      <path d="M3 4h8l6 6-6 6-8-8z" />
      <circle cx="7" cy="8" r="1.2" />
    </>
  ),
  settings: (
    <>
      <path d="M3 6h14M3 14h14" />
      <circle cx="7" cy="6" r="2" />
      <circle cx="13" cy="14" r="2" />
    </>
  ),
};

export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg
      className="ico"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}
