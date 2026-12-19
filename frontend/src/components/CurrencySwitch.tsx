import { useCurrency } from "../state/CurrencyProvider";

export function CurrencySwitch({ ariaLabel = "Display currency" }: { ariaLabel?: string }) {
  const { currency, currencies, setCurrency } = useCurrency();

  return (
    <div className="cur-switch" role="group" aria-label={ariaLabel}>
      {currencies.map((option) => (
        <button
          key={option}
          type="button"
          data-cur={option}
          aria-pressed={currency === option}
          onClick={() => void setCurrency(option).catch(() => undefined)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
