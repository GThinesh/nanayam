package com.thinesh.domain;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Embedded 1:1 document inside an {@link Account} of type FIXED_DEPOSIT.
 * All money is stored in the account's native currency.
 */
public class DepositTerms {

    private BigDecimal principal;
    private LocalDate startDate;
    private LocalDate endDate;
    private BigDecimal grossInterest;
    private BigDecimal taxRate;
    private BigDecimal taxAmount;
    private BigDecimal netInterest;
    private BigDecimal impliedAnnualRate;
    private String linkedAccountId;
    private String maturityTransactionId;
    private String rolloverFromId;

    public DepositTerms() {
    }

    public BigDecimal getPrincipal() {
        return principal;
    }

    public void setPrincipal(BigDecimal principal) {
        this.principal = principal;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public BigDecimal getGrossInterest() {
        return grossInterest;
    }

    public void setGrossInterest(BigDecimal grossInterest) {
        this.grossInterest = grossInterest;
    }

    public BigDecimal getTaxRate() {
        return taxRate;
    }

    public void setTaxRate(BigDecimal taxRate) {
        this.taxRate = taxRate;
    }

    public BigDecimal getTaxAmount() {
        return taxAmount;
    }

    public void setTaxAmount(BigDecimal taxAmount) {
        this.taxAmount = taxAmount;
    }

    public BigDecimal getNetInterest() {
        return netInterest;
    }

    public void setNetInterest(BigDecimal netInterest) {
        this.netInterest = netInterest;
    }

    public BigDecimal getImpliedAnnualRate() {
        return impliedAnnualRate;
    }

    public void setImpliedAnnualRate(BigDecimal impliedAnnualRate) {
        this.impliedAnnualRate = impliedAnnualRate;
    }

    public String getLinkedAccountId() {
        return linkedAccountId;
    }

    public void setLinkedAccountId(String linkedAccountId) {
        this.linkedAccountId = linkedAccountId;
    }

    public String getMaturityTransactionId() {
        return maturityTransactionId;
    }

    public void setMaturityTransactionId(String maturityTransactionId) {
        this.maturityTransactionId = maturityTransactionId;
    }

    public String getRolloverFromId() {
        return rolloverFromId;
    }

    public void setRolloverFromId(String rolloverFromId) {
        this.rolloverFromId = rolloverFromId;
    }
}
