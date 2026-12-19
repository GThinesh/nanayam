package com.thinesh.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

/**
 * Daily USD-based rates: one document per date holding a map of
 * currency code to units per 1 USD. The legacy {@code sek}/{@code lkr}
 * fields are still readable until the startup migration rewrites them.
 */
@Document(collection = "exchange_rates")
public class ExchangeRate {

    /** Equal to the ISO date, per the data contract. */
    @Id
    private String id;
    @Indexed(name = "rate_date", unique = true)
    private LocalDate date;
    private String base;
    private Map<String, BigDecimal> rates = new LinkedHashMap<>();
    private Map<String, RateSource> sources = new LinkedHashMap<>();
    private BigDecimal sek;
    private BigDecimal lkr;
    private RateSource source;
    private Instant fetchedAt;

    public ExchangeRate() {
    }

    /** Legacy shape: SEK and LKR columns on the document. */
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

    /** Pluggable shape: one rate per currency code for the date. */
    public ExchangeRate(String id, LocalDate date, String base, Map<String, BigDecimal> rates,
                        Map<String, RateSource> sources, RateSource source, Instant fetchedAt) {
        this.id = id;
        this.date = date;
        this.base = base;
        this.rates = new LinkedHashMap<>(rates);
        this.sources = new LinkedHashMap<>(sources);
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

    public Map<String, BigDecimal> getRates() {
        return rates;
    }

    public void setRates(Map<String, BigDecimal> rates) {
        this.rates = rates == null ? new LinkedHashMap<>() : new LinkedHashMap<>(rates);
    }

    public Map<String, RateSource> getSources() {
        return sources;
    }

    public void setSources(Map<String, RateSource> sources) {
        this.sources = sources == null ? new LinkedHashMap<>() : new LinkedHashMap<>(sources);
    }

    public BigDecimal getSek() {
        return sek != null ? sek : getRate(CurrencyCode.SEK);
    }

    public void setSek(BigDecimal sek) {
        this.sek = sek;
    }

    public BigDecimal getLkr() {
        return lkr != null ? lkr : getRate(CurrencyCode.LKR);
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

    /** Units of {@code currency} per 1 USD, or null when the date has no quote. */
    public BigDecimal getRate(String currency) {
        if (rates != null && rates.containsKey(currency)) {
            return rates.get(currency);
        }
        if (CurrencyCode.SEK.equals(currency)) {
            return sek;
        }
        if (CurrencyCode.LKR.equals(currency)) {
            return lkr;
        }
        return null;
    }

    /** Rates as a map, including the legacy SEK/LKR fields when present. */
    public Map<String, BigDecimal> ratesIncludingLegacy() {
        Map<String, BigDecimal> all = new LinkedHashMap<>();
        if (rates != null) {
            all.putAll(rates);
        }
        if (sek != null) {
            all.putIfAbsent(CurrencyCode.SEK, sek);
        }
        if (lkr != null) {
            all.putIfAbsent(CurrencyCode.LKR, lkr);
        }
        return all;
    }

    /** Per-currency source map, falling back to the row source for legacy rows. */
    public Map<String, RateSource> sourcesIncludingLegacy() {
        Map<String, RateSource> all = new LinkedHashMap<>();
        if (source != null) {
            for (String currency : ratesIncludingLegacy().keySet()) {
                all.put(currency, source);
            }
        }
        if (sources != null) {
            all.putAll(sources);
        }
        return all;
    }
}
