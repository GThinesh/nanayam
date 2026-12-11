import { CURRENCIES } from "../types";
import { useCurrency } from "../state/CurrencyProvider";

export function CurrencySwitch({ ariaLabel = "Display currency" }: { ariaLabel?: string }) {
  const { currency, setCurrency } = useCurrency();

  return (
    <div className="cur-switch" role="group" aria-label={ariaLabel}>
      {CURRENCIES.map((option) => (
        <button
          key={option}
          type="button"
          data-cur={option}
          aria-pressed={currency === option}
          onClick={() => setCurrency(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
