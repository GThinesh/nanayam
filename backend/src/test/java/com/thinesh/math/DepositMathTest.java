package com.thinesh.math;

import static org.assertj.core.api.Assertions.assertThat;

import com.thinesh.domain.DepositTerms;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class DepositMathTest {

    private static DepositTerms terms(BigDecimal principal, LocalDate start, LocalDate end,
                                      BigDecimal grossInterest, BigDecimal taxRate) {
        DepositTerms terms = new DepositTerms();
        terms.setPrincipal(principal);
        terms.setStartDate(start);
        terms.setEndDate(end);
        terms.setGrossInterest(grossInterest);
        terms.setTaxRate(taxRate);
        BigDecimal tax = DepositMath.taxAmount(grossInterest, taxRate);
        terms.setTaxAmount(tax);
        terms.setNetInterest(DepositMath.netInterest(grossInterest, tax));
        terms.setImpliedAnnualRate(DepositMath.impliedAnnualRate(principal, grossInterest, start, end));
        return terms;
    }

    @Test
    void withholdsTaxOnGrossInterestWithHalfUpRounding() {
        BigDecimal tax = DepositMath.taxAmount(new BigDecimal("123.45"), new BigDecimal("0.30"));

        assertThat(tax).isEqualByComparingTo("37.04");
    }

    @Test
    void netInterestSubtractsTax() {
        BigDecimal net = DepositMath.netInterest(new BigDecimal("1000.00"), new BigDecimal("50.00"));

        assertThat(net).isEqualByComparingTo("950.00");
    }

    @Test
    void impliedAnnualRateAnnualizesSimpleInterest() {
        LocalDate start = LocalDate.of(2026, 1, 1);
        LocalDate end = start.plusDays(365);

        BigDecimal rate = DepositMath.impliedAnnualRate(new BigDecimal("100000.00"),
                new BigDecimal("5000.00"), start, end);

        assertThat(rate).isEqualByComparingTo("0.05000000");
    }

    @Test
    void balanceHoldsPrincipalUntilMaturityAndDropsToZero() {
        DepositTerms terms = terms(new BigDecimal("1000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 11),
                new BigDecimal("100.00"), new BigDecimal("0.10"));

        assertThat(terms.getNetInterest()).isEqualByComparingTo("90.00");
        assertThat(DepositMath.balance(terms, LocalDate.of(2025, 12, 31))).isEqualByComparingTo("0.00");
        assertThat(DepositMath.balance(terms, LocalDate.of(2026, 1, 1))).isEqualByComparingTo("1000.00");
        assertThat(DepositMath.balance(terms, LocalDate.of(2026, 1, 6))).isEqualByComparingTo("1000.00");
        assertThat(DepositMath.balance(terms, LocalDate.of(2026, 1, 11))).isEqualByComparingTo("0.00");
    }

    @Test
    void progressClampsInsideTheDepositWindow() {
        DepositTerms terms = terms(new BigDecimal("1000.00"),
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 11),
                new BigDecimal("100.00"), BigDecimal.ZERO);

        assertThat(DepositMath.progress(terms, LocalDate.of(2025, 12, 1))).isEqualByComparingTo("0.00000000");
        assertThat(DepositMath.progress(terms, LocalDate.of(2026, 1, 6))).isEqualByComparingTo("0.50000000");
        assertThat(DepositMath.progress(terms, LocalDate.of(2026, 2, 1))).isEqualByComparingTo("1.00000000");
    }
}
