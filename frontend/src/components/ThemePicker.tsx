import { useTheme } from "../state/ThemeProvider";
import { THEMES } from "../lib/theme";

export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();

  return (
    <div className={compact ? "theme-picker compact" : "theme-picker"}>
      {compact ? <span className="theme-label">Palette</span> : null}
      {THEMES.map((option) => (
        <button
          key={option.id}
          type="button"
          title={option.label}
          aria-label={`Use the ${option.label} palette`}
          aria-pressed={theme === option.id}
          onClick={() => setTheme(option.id)}
        >
          <span
            className="theme-dot"
            style={{
              background: `linear-gradient(135deg, ${option.paper} 0 50%, ${option.blue} 50% 100%)`,
            }}
          />
          <span className="theme-name">{option.label}</span>
        </button>
      ))}
    </div>
  );
}
