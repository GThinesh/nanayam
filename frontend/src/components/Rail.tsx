import { NavLink } from "react-router-dom";
import { formatNumber } from "../lib/money";
import { useRates } from "../state/RatesProvider";
import { NavIcon, type NavIconName } from "./NavIcon";
import { ThemePicker } from "./ThemePicker";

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
  { to: "/accounts", label: "Accounts", icon: "accounts" },
  { to: "/categories", label: "Categories", icon: "categories" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

export function Rail() {
  const { rates, updatedLabel } = useRates();

  return (
    <aside className="rail">
      <NavLink className="brand" to="/">
        <img className="brand-icon" src="/nanayam-icon.svg" alt="" />
        <span className="brand-name">நாணயம்</span>
      </NavLink>

      <nav className="nav" aria-label="Main">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end}>
            <NavIcon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <ThemePicker compact />

      <div className="rail-foot">
        <div>Rates updated</div>
        <div className="rate-line">{updatedLabel}</div>
        <div className="rate-line">1 USD = {formatNumber(rates.SEK)} SEK</div>
        <div className="rate-line">1 USD = {formatNumber(rates.LKR)} LKR</div>
      </div>
    </aside>
  );
}
