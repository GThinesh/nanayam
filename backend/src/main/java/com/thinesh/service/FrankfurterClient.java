package com.thinesh.service;

import com.thinesh.config.AppProperties;
import com.thinesh.domain.CurrencyCode;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Thin client for Frankfurter v2. The API returns an array of
 * {@code {date, base, quote, rate}} rows for base USD.
 */
@Component
public class FrankfurterClient {

    public record FrankfurterRate(String date, String base, String quote, BigDecimal rate) {
    }

    private final RestClient restClient;

    public FrankfurterClient(AppProperties properties) {
        this.restClient = RestClient.builder()
                .baseUrl(properties.frankfurter().baseUrl())
                .build();
    }

    public List<FrankfurterRate> latest(List<String> currencies) {
        return fetch(currencies, null, null, null);
    }

    public List<FrankfurterRate> forDate(LocalDate date, List<String> currencies) {
        return fetch(currencies, date, null, null);
    }

    public List<FrankfurterRate> range(LocalDate from, LocalDate to, List<String> currencies) {
        return fetch(currencies, null, from, to);
    }

    private List<FrankfurterRate> fetch(List<String> currencies, LocalDate date,
                                        LocalDate from, LocalDate to) {
        Set<String> quotes = new LinkedHashSet<>();
        for (String currency : currencies) {
            String normalized = CurrencyCode.normalize(currency);
            if (CurrencyCode.isValid(normalized) && !CurrencyCode.USD.equals(normalized)) {
                quotes.add(normalized);
            }
        }
        if (quotes.isEmpty()) {
            return List.of();
        }
        StringBuilder uri = new StringBuilder("/v2/rates?base=USD&quotes=")
                .append(quotes.stream().collect(Collectors.joining(",")));
        if (date != null) {
            uri.append("&date=").append(date);
        }
        if (from != null) {
            uri.append("&from=").append(from);
        }
        if (to != null) {
            uri.append("&to=").append(to);
        }
        List<FrankfurterRate> rates = restClient.get()
                .uri(uri.toString())
                .retrieve()
                .body(new ParameterizedTypeReference<List<FrankfurterRate>>() {
                });
        return rates == null ? List.of() : rates;
    }
}
