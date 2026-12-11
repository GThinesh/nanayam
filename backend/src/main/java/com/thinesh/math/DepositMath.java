package com.thinesh.math;

import com.thinesh.domain.DepositTerms;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Pure fixed-deposit accrual and tax rules. No MongoDB, no clock.
 * Money is rounded HALF_UP at two decimals; rates at eight decimals.
 */
public final class DepositMath {

    public static final int MONEY_SCALE = 2;
    public static final int RATE_SCALE = 8;

    private DepositMath() {
    }

    public static BigDecimal taxAmount(BigDecimal grossInterest, BigDecimal taxRate) {
        return safe(grossInterest).multiply(safe(taxRate)).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public static BigDecimal netInterest(BigDecimal grossInterest, BigDecimal taxAmount) {
        return safe(grossInterest).subtract(safe(taxAmount)).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public static BigDecimal impliedAnnualRate(BigDecimal principal, BigDecimal grossInterest,
                                               LocalDate startDate, LocalDate endDate) {
        long days = ChronoUnit.DAYS.between(startDate, endDate);
        if (days <= 0 || principal == null || principal.signum() == 0) {
            return BigDecimal.ZERO.setScale(RATE_SCALE, RoundingMode.HALF_UP);
        }
        return grossInterest
                .multiply(BigDecimal.valueOf(365))
                .divide(principal.multiply(BigDecimal.valueOf(days)), RATE_SCALE, RoundingMode.HALF_UP);
    }

    /** Linear progress in [0, 1] between startDate and endDate. */
    public static BigDecimal progress(DepositTerms terms, LocalDate date) {
        long totalDays = ChronoUnit.DAYS.between(terms.getStartDate(), terms.getEndDate());
        if (totalDays <= 0) {
            return BigDecimal.ZERO.setScale(RATE_SCALE, RoundingMode.HALF_UP);
        }
        long elapsed = ChronoUnit.DAYS.between(terms.getStartDate(), date);
        long clamped = Math.max(0, Math.min(elapsed, totalDays));
        return BigDecimal.valueOf(clamped)
                .divide(BigDecimal.valueOf(totalDays), RATE_SCALE, RoundingMode.HALF_UP);
    }

    /**
     * Value of the deposit on a date. Interest is not recognized until maturity, so the deposit
     * holds its principal for the term and drops to zero once the payout is due. This prevents
     * counting interest twice when the maturity transaction credits the linked account.
     */
    public static BigDecimal balance(DepositTerms terms, LocalDate date) {
        if (terms == null || terms.getStartDate() == null || terms.getEndDate() == null) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        if (date.isBefore(terms.getStartDate()) || !date.isBefore(terms.getEndDate())) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        return safe(terms.getPrincipal()).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    private static BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
