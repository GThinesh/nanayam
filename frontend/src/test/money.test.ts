import { describe, expect, it } from "vitest";
import {
  SEK_LKR,
  convert,
  formatCurrency,
  formatNative,
  formatNumber,
  formatShort,
  formatSigned,
  sekTo,
  toSek,
} from "../lib/money";

describe("money conversion", () => {
  it("derives the SEK/LKR cross rate through USD", () => {
    expect(SEK_LKR).toBeCloseTo(332.9 / 10.35, 10);
    expect(sekTo(1000, "LKR")).toBeCloseTo(1000 * SEK_LKR, 8);
    expect(sekTo(1000, "USD")).toBeCloseTo(1000 / 10.35, 8);
    expect(sekTo(1000, "SEK")).toBe(1000);
  });

  it("round-trips native amounts through SEK", () => {
    for (const currency of ["SEK", "LKR", "USD"] as const) {
      expect(toSek(sekTo(181962, currency), currency)).toBeCloseTo(181962, 6);
    }
    expect(convert(100, "USD", "LKR")).toBeCloseTo(33290, 6);
    expect(convert(33290, "LKR", "USD")).toBeCloseTo(100, 6);
  });

  it("formats amounts the way the templates do", () => {
    expect(formatNumber(84320)).toBe("84,320.00");
    expect(formatNative(84320, "SEK")).toBe("SEK 84,320.00");
    expect(formatNative(1286983.16, "LKR")).toBe("LKR 1,286,983.16");
    expect(formatCurrency(181962, "SEK", 0)).toBe("181,962 kr");
    expect(formatCurrency(2410.5, "USD")).toBe("$2,410.50");
    expect(formatCurrency(1286983.16, "LKR")).toBe("LKR 1,286,983.16");
    expect(formatSigned(-482.35, "SEK")).toBe("−482.35 SEK");
    expect(formatSigned(42500, "SEK")).toBe("+42,500.00 SEK");
    expect(formatShort(181962)).toBe("182k");
    expect(formatShort(1318281.25)).toBe("1.3M");
  });
});
