package com.thinesh.domain;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Embedded 1:1 document inside an {@link Account} of type MONEY_MARKET.
 * The principal is the account's openingBalance. All rates are fractions and
 * all money is stored in the account's native currency.
 */
public class InterestTerms {

    private LocalDate startDate;
    private BigDecimal annualRate;
    private BigDecimal taxRate;

    public InterestTerms() {
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public BigDecimal getAnnualRate() {
        return annualRate;
    }

    public void setAnnualRate(BigDecimal annualRate) {
        this.annualRate = annualRate;
    }

    public BigDecimal getTaxRate() {
        return taxRate;
    }

    public void setTaxRate(BigDecimal taxRate) {
        this.taxRate = taxRate;
    }
}
