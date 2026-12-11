package com.thinesh.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "accounts")
@CompoundIndex(name = "account_type_status", def = "{'type': 1, 'status': 1}")
public class Account {

    @Id
    private String id;
    private String name;
    @Indexed(name = "account_organisation")
    private String organisationId;
    @Transient
    private String organisationName;
    private AccountType type;
    @Indexed(name = "account_currency")
    private CurrencyCode currency;
    private BigDecimal openingBalance;
    private LocalDate openingDate;
    private AccountStatus status;
    private DepositTerms deposit;
    private InterestTerms interest;
    private String notes;
    private Instant createdAt;
    private Instant updatedAt;

    public Account() {
    }

    public Account(String id, String name, String organisationId, AccountType type, CurrencyCode currency,
                   BigDecimal openingBalance, LocalDate openingDate, AccountStatus status,
                   DepositTerms deposit, InterestTerms interest, String notes,
                   Instant createdAt, Instant updatedAt) {
        this.id = id;
        this.name = name;
        this.organisationId = organisationId;
        this.type = type;
        this.currency = currency;
        this.openingBalance = openingBalance;
        this.openingDate = openingDate;
        this.status = status;
        this.deposit = deposit;
        this.interest = interest;
        this.notes = notes;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getOrganisationId() {
        return organisationId;
    }

    public void setOrganisationId(String organisationId) {
        this.organisationId = organisationId;
    }

    public String getOrganisationName() {
        return organisationName;
    }

    public void setOrganisationName(String organisationName) {
        this.organisationName = organisationName;
    }

    public AccountType getType() {
        return type;
    }

    public void setType(AccountType type) {
        this.type = type;
    }

    public CurrencyCode getCurrency() {
        return currency;
    }

    public void setCurrency(CurrencyCode currency) {
        this.currency = currency;
    }

    public BigDecimal getOpeningBalance() {
        return openingBalance;
    }

    public void setOpeningBalance(BigDecimal openingBalance) {
        this.openingBalance = openingBalance;
    }

    public LocalDate getOpeningDate() {
        return openingDate;
    }

    public void setOpeningDate(LocalDate openingDate) {
        this.openingDate = openingDate;
    }

    public AccountStatus getStatus() {
        return status;
    }

    public void setStatus(AccountStatus status) {
        this.status = status;
    }

    public DepositTerms getDeposit() {
        return deposit;
    }

    public void setDeposit(DepositTerms deposit) {
        this.deposit = deposit;
    }

    public InterestTerms getInterest() {
        return interest;
    }

    public void setInterest(InterestTerms interest) {
        this.interest = interest;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
