import { useState } from "react";
import { NavLink } from "react-router-dom";
import { formatNumber } from "../lib/money";
import { useCurrency } from "../state/CurrencyProvider";
import { useRates } from "../state/RatesProvider";
import { NavIcon, type NavIconName } from "./NavIcon";

interface NavItem {
  to: string;
  label: string;
  icon: NavIconName;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", icon: "overview", end: true },
  { to: "/transactions", label: "Transactions", icon: "transactions" },
  { to: "/recurring", label: "Recurring", icon: "recurring" },
  { to: "/income", label: "Income", icon: "income" },
  { to: "/analytics", label: "Analytics", icon: "analytics" },
  { to: "/pivot", label: "Pivot", icon: "pivot" },
  { to: "/accounts", label: "Accounts", icon: "accounts" },
  { to: "/categories", label: "Categories", icon: "categories" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

export function Rail() {
  const { rates, updatedLabel } = useRates();
  const { currencies } = useCurrency();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <aside className="rail">
      <button
        type="button"
        className="rail-toggle"
        aria-label="Menu"
        aria-expanded={menuOpen}
        aria-controls="rail-nav"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
          <path d="M3 5h14M3 10h14M3 15h14" />
        </svg>
      </button>

      <NavLink className="brand" to="/">
        <img className="brand-icon" src="/nanayam-icon.svg" alt="" />
        <span className="brand-name">நாணயம்</span>
      </NavLink>

      <nav id="rail-nav" className={menuOpen ? "nav open" : "nav"} aria-label="Main">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMenuOpen(false)}
          >
            <NavIcon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="rail-foot">
        <div>Rates updated</div>
        <div className="rate-line">{updatedLabel}</div>
        {currencies
          .filter((code) => code !== "USD")
          .map((code) => (
            <div className="rate-line" key={code}>
              1 USD = {formatNumber(rates[code])} {code}
            </div>
          ))}
      </div>
    </aside>
  );
}
