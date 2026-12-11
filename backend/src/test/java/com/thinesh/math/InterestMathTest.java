package com.thinesh.math;

import static org.assertj.core.api.Assertions.assertThat;

import com.thinesh.domain.InterestTerms;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class InterestMathTest {

    private static final LocalDate START = LocalDate.of(2026, 1, 1);

    private static InterestTerms terms(BigDecimal annualRate, BigDecimal taxRate) {
        InterestTerms terms = new InterestTerms();
        terms.setStartDate(START);
        terms.setAnnualRate(annualRate);
        terms.setTaxRate(taxRate);
        return terms;
    }

    @Test
    void accruesFullYearAfterWithholdingTax() {
        BigDecimal balance = InterestMath.balance(new BigDecimal("100000.00"),
                terms(new BigDecimal("0.09"), new BigDecimal("0.30")), START.plusDays(365));

        assertThat(balance).isEqualByComparingTo("106300.00");
    }

    @Test
    void returnsZeroBeforeStartDate() {
        InterestTerms terms = terms(new BigDecimal("0.09"), new BigDecimal("0.30"));

        assertThat(InterestMath.balance(new BigDecimal("100000.00"), terms, START.minusDays(1)))
                .isEqualByComparingTo("0.00");
        assertThat(InterestMath.balance(new BigDecimal("100000.00"), terms, START))
                .isEqualByComparingTo("100000.00");
    }

    @Test
    void roundsPartialYearGrossHalfUp() {
        // 1000 × 0.09 × 100 / 365 = 24.6575…, gross 24.66, tax 7.40, net 17.26.
        BigDecimal balance = InterestMath.balance(new BigDecimal("1000.00"),
                terms(new BigDecimal("0.09"), new BigDecimal("0.30")), START.plusDays(100));

        assertThat(balance).isEqualByComparingTo("1017.26");
    }

    @Test
    void returnsZeroForMissingInputs() {
        InterestTerms terms = terms(new BigDecimal("0.09"), new BigDecimal("0.30"));
        InterestTerms noStart = terms(new BigDecimal("0.09"), new BigDecimal("0.30"));
        noStart.setStartDate(null);

        assertThat(InterestMath.balance(null, terms, START.plusDays(365)))
                .isEqualByComparingTo("0.00");
        assertThat(InterestMath.balance(new BigDecimal("100000.00"), null, START.plusDays(365)))
                .isEqualByComparingTo("0.00");
        assertThat(InterestMath.balance(new BigDecimal("100000.00"), noStart, START.plusDays(365)))
                .isEqualByComparingTo("0.00");
    }

    @Test
    void neverMaturesAndKeepsGrowing() {
        InterestTerms terms = terms(new BigDecimal("0.09"), new BigDecimal("0.30"));
        BigDecimal principal = new BigDecimal("100000.00");

        BigDecimal firstYear = InterestMath.balance(principal, terms, START.plusDays(365));
        BigDecimal secondYear = InterestMath.balance(principal, terms, START.plusDays(730));
        BigDecimal tenYears = InterestMath.balance(principal, terms, START.plusDays(3650));

        assertThat(secondYear).isGreaterThan(firstYear);
        assertThat(secondYear).isEqualByComparingTo("112600.00");
        assertThat(tenYears).isEqualByComparingTo("163000.00");
    }
}
