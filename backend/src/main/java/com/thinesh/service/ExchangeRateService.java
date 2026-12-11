package com.thinesh.service;

import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.ExchangeRate;
import com.thinesh.domain.RateSource;
import com.thinesh.repository.ExchangeRateRepository;
import com.thinesh.web.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Owns USD-based rate storage and conversion. Missing dates forward-fill from the
 * latest earlier row; manual rows are never overwritten by the poller.
 */
@Service
public class ExchangeRateService {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRateService.class);
    private static final int RATE_SCALE = 8;
    private static final int MONEY_SCALE = 2;
    private static final int BACKFILL_CHUNK_DAYS = 400;

    private final ExchangeRateRepository repository;
    private final FrankfurterClient client;
    private final Clock clock;

    public ExchangeRateService(ExchangeRateRepository repository, FrankfurterClient client, Clock clock) {
        this.repository = repository;
        this.client = client;
        this.clock = clock;
    }

    public int refreshLatest() {
        try {
            return upsert(client.latest());
        } catch (Exception exception) {
            log.warn("Frankfurter latest fetch failed: {}", exception.toString());
            return 0;
        }
    }

    public int refreshForDate(LocalDate date) {
        try {
            return upsert(client.forDate(date));
        } catch (Exception exception) {
            log.warn("Frankfurter fetch for {} failed: {}", date, exception.toString());
            return 0;
        }
    }

    public int backfill(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isAfter(to)) {
            throw ApiException.badRequest("Backfill range is invalid");
        }
        int total = 0;
        LocalDate cursor = from;
        while (!cursor.isAfter(to)) {
            LocalDate chunkEnd = cursor.plusDays(BACKFILL_CHUNK_DAYS);
            if (chunkEnd.isAfter(to)) {
                chunkEnd = to;
            }
            try {
                total += upsert(client.range(cursor, chunkEnd));
            } catch (Exception exception) {
                log.warn("Frankfurter range {}..{} failed: {}", cursor, chunkEnd, exception.toString());
            }
            cursor = chunkEnd.plusDays(1);
        }
        return total;
    }

    public int fiveYearBackfill() {
        LocalDate today = LocalDate.now(clock);
        return backfill(today.minusYears(5), today);
    }

    /** Startup catch-up: full history on an empty store, otherwise fill the gap. */
    public int startupCatchUp() {
        if (repository.count() == 0) {
            log.info("No exchange rates stored; running five-year backfill");
            return fiveYearBackfill();
        }
        LocalDate today = LocalDate.now(clock);
        Optional<ExchangeRate> latest = repository.findTopByDateLessThanEqualOrderByDateDesc(today);
        if (latest.isPresent() && !latest.get().getDate().isBefore(today)) {
            return 0;
        }
        LocalDate from = latest.map(rate -> rate.getDate().plusDays(1)).orElse(today.minusYears(5));
        if (from.isAfter(today)) {
            return 0;
        }
        return backfill(from, today);
    }

    public int upsert(List<FrankfurterClient.FrankfurterRate> rates) {
        Map<LocalDate, Map<CurrencyCode, BigDecimal>> grouped = new TreeMap<>();
        for (FrankfurterClient.FrankfurterRate rate : rates) {
            LocalDate date = LocalDate.parse(rate.date());
            CurrencyCode currency = quoteToCurrency(rate.quote());
            if (currency == null || rate.rate() == null) {
                continue;
            }
            grouped.computeIfAbsent(date, ignored -> new EnumMap<>(CurrencyCode.class))
                    .put(currency, rate.rate().setScale(RATE_SCALE, RoundingMode.HALF_UP));
        }

        int written = 0;
        for (Map.Entry<LocalDate, Map<CurrencyCode, BigDecimal>> entry : grouped.entrySet()) {
            LocalDate date = entry.getKey();
            Optional<ExchangeRate> existing = repository.findById(date.toString());
            if (existing.isPresent() && existing.get().getSource() == RateSource.MANUAL) {
                continue;
            }
            BigDecimal sek = entry.getValue().get(CurrencyCode.SEK);
            BigDecimal lkr = entry.getValue().get(CurrencyCode.LKR);
            if (sek == null || lkr == null) {
                log.warn("Skipping incomplete Frankfurter row for {}", date);
                continue;
            }
            repository.save(new ExchangeRate(date.toString(), date, "USD", sek, lkr,
                    RateSource.FRANKFURTER, Instant.now(clock)));
            written++;
        }
        return written;
    }

    public ExchangeRate manualOverride(LocalDate date, BigDecimal sek, BigDecimal lkr) {
        return repository.save(new ExchangeRate(date.toString(), date, "USD",
                sek.setScale(RATE_SCALE, RoundingMode.HALF_UP),
                lkr.setScale(RATE_SCALE, RoundingMode.HALF_UP),
                RateSource.MANUAL, Instant.now(clock)));
    }

    /** Units of {@code currency} per 1 USD, forward-filled to {@code date}. */
    public BigDecimal usdRate(CurrencyCode currency, LocalDate date) {
        if (currency == CurrencyCode.USD) {
            return BigDecimal.ONE.setScale(RATE_SCALE, RoundingMode.HALF_UP);
        }
        ExchangeRate rate = repository.findTopByDateLessThanEqualOrderByDateDesc(date)
                .or(() -> repository.findTopByDateGreaterThanEqualOrderByDateAsc(date))
                .orElseThrow(() -> ApiException.unprocessable(
                        "No exchange rate is available for " + date));
        BigDecimal value = currency == CurrencyCode.SEK ? rate.getSek() : rate.getLkr();
        if (value == null) {
            throw ApiException.unprocessable("Missing " + currency + " rate for " + rate.getDate());
        }
        return value;
    }

    public BigDecimal convert(BigDecimal amount, CurrencyCode from, CurrencyCode to, LocalDate date) {
        if (amount == null) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        if (from == to) {
            return amount.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        BigDecimal fromRate = usdRate(from, date);
        BigDecimal toRate = usdRate(to, date);
        if (fromRate.signum() == 0) {
            throw ApiException.unprocessable("Zero exchange rate for " + from);
        }
        return amount.multiply(toRate).divide(fromRate, MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public List<ExchangeRate> series(LocalDate from, LocalDate to) {
        return repository.findByDateBetweenOrderByDateAsc(from, to);
    }

    public List<ExchangeRate> upTo(LocalDate date) {
        return repository.findByDateLessThanEqualOrderByDateAsc(date);
    }

    public Optional<ExchangeRate> rateForDate(LocalDate date) {
        return repository.findById(date.toString());
    }

    public List<ExchangeRate> all() {
        return repository.findAllByOrderByDateAsc();
    }

    private static CurrencyCode quoteToCurrency(String quote) {
        if (quote == null) {
            return null;
        }
        return switch (quote.toUpperCase()) {
            case "SEK" -> CurrencyCode.SEK;
            case "LKR" -> CurrencyCode.LKR;
            default -> null;
        };
    }
}
