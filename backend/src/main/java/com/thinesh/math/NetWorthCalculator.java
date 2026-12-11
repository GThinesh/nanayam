package com.thinesh.math;

import com.thinesh.domain.CurrencyCode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;
import java.util.function.Function;

/**
 * Converts native balances to a reporting currency through USD rates
 * (units of currency per 1 USD) and sums them. Rounding happens only here,
 * at the conversion boundary.
 */
public final class NetWorthCalculator {

    public static final int RATE_SCALE = 8;
    public static final int MONEY_SCALE = 2;

    private NetWorthCalculator() {
    }

    public record AccountBalance(CurrencyCode currency, BigDecimal amount) {
    }

    public static BigDecimal convert(BigDecimal amount, CurrencyCode from, CurrencyCode to,
                                     Function<CurrencyCode, BigDecimal> usdRate) {
        if (amount == null || amount.signum() == 0) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        if (from == to) {
            return amount.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        BigDecimal rateFrom = usdRate.apply(from);
        BigDecimal rateTo = usdRate.apply(to);
        if (rateFrom == null || rateTo == null || rateFrom.signum() == 0) {
            throw new IllegalArgumentException("Missing or zero exchange rate for conversion " + from + " -> " + to);
        }
        BigDecimal crossRate = rateTo.divide(rateFrom, RATE_SCALE, RoundingMode.HALF_UP);
        return amount.multiply(crossRate).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public static BigDecimal netWorth(Collection<AccountBalance> balances, CurrencyCode reporting,
                                      Function<CurrencyCode, BigDecimal> usdRate) {
        BigDecimal total = BigDecimal.ZERO;
        for (AccountBalance balance : balances) {
            total = total.add(convert(balance.amount(), balance.currency(), reporting, usdRate));
        }
        return total.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }
}
