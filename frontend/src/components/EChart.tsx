import { useEffect, useRef } from "react";
import { echarts, type EChartsCoreOption } from "../lib/echarts";
import { readChartTokens, type ChartTokens } from "../lib/chartTokens";
import { useTheme } from "../state/ThemeProvider";

interface EChartProps {
  option: (tokens: ChartTokens) => EChartsCoreOption;
  ariaLabel: string;
  className?: string;
}

/** Shared ECharts host: theme-aware, responsive, disposed on unmount. */
export function EChart({ option, ariaLabel, className = "chart-host" }: EChartProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (host.clientWidth === 0 || host.clientHeight === 0) return;

    const chart = echarts.init(host);
    chart.setOption(option(readChartTokens()));

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => chart.resize());
    observer?.observe(host);

    return () => {
      observer?.disconnect();
      chart.dispose();
    };
  }, [option, ariaLabel, theme]);

  return <div ref={hostRef} className={className} role="img" aria-label={ariaLabel} />;
}
