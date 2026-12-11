package com.thinesh.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "exchange_rates")
public class ExchangeRate {

    /** Equal to the ISO date, per the data contract. */
    @Id
    private String id;
    @Indexed(name = "rate_date", unique = true)
    private LocalDate date;
    private String base;
    private BigDecimal sek;
    private BigDecimal lkr;
    private RateSource source;
    private Instant fetchedAt;

    public ExchangeRate() {
    }

    public ExchangeRate(String id, LocalDate date, String base, BigDecimal sek, BigDecimal lkr,
                        RateSource source, Instant fetchedAt) {
        this.id = id;
        this.date = date;
        this.base = base;
        this.sek = sek;
        this.lkr = lkr;
        this.source = source;
        this.fetchedAt = fetchedAt;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public String getBase() {
        return base;
    }

    public void setBase(String base) {
        this.base = base;
    }

    public BigDecimal getSek() {
        return sek;
    }

    public void setSek(BigDecimal sek) {
        this.sek = sek;
    }

    public BigDecimal getLkr() {
        return lkr;
    }

    public void setLkr(BigDecimal lkr) {
        this.lkr = lkr;
    }

    public RateSource getSource() {
        return source;
    }

    public void setSource(RateSource source) {
        this.source = source;
    }

    public Instant getFetchedAt() {
        return fetchedAt;
    }

    public void setFetchedAt(Instant fetchedAt) {
        this.fetchedAt = fetchedAt;
    }
}
