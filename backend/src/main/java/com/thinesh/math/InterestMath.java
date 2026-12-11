package com.thinesh.math;

import com.thinesh.domain.InterestTerms;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Pure money-market accrual. Simple daily net interest on the principal,
 * tax withheld at the quoted rate, no compounding and no maturity.
 * Money rounds HALF_UP at two decimals; rates at eight decimals.
 */
public final class InterestMath {

    public static final int MONEY_SCALE = 2;
    public static final int RATE_SCALE = 8;
    private static final BigDecimal DAYS_PER_YEAR = BigDecimal.valueOf(365);

    private InterestMath() {
    }

    /** Principal plus accrued net interest on {@code asOf}. */
    public static BigDecimal balance(BigDecimal principal, InterestTerms terms, LocalDate asOf) {
        if (principal == null || terms == null || terms.getStartDate() == null || asOf == null
                || asOf.isBefore(terms.getStartDate())) {
            return zero();
        }
        long days = ChronoUnit.DAYS.between(terms.getStartDate(), asOf);
        BigDecimal gross = principal
                .multiply(safe(terms.getAnnualRate()))
                .multiply(BigDecimal.valueOf(days))
                .divide(DAYS_PER_YEAR, MONEY_SCALE, RoundingMode.HALF_UP);
        BigDecimal tax = gross.multiply(safe(terms.getTaxRate())).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        BigDecimal net = gross.subtract(tax).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        return principal.add(net).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    private static BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private static BigDecimal zero() {
        return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }
}
