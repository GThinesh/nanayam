package com.thinesh.service;

import com.thinesh.domain.AppSettings;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.ExchangeRate;
import com.thinesh.domain.RateSource;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.repository.ExchangeRateRepository;
import com.thinesh.web.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Owns USD-based rate storage and conversion. Quotes are loaded for every
 * currency listed in app settings, merged into one document per date.
 * Manual rows/currencies are never overwritten by the poller.
 */
@Service
public class ExchangeRateService {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRateService.class);
    private static final int RATE_SCALE = 8;
    private static final int MONEY_SCALE = 2;
    private static final int BACKFILL_CHUNK_DAYS = 400;
    private static final int HISTORY_YEARS = 5;

    private final ExchangeRateRepository repository;
    private final AppSettingsRepository settingsRepository;
    private final FrankfurterClient client;
    private final Clock clock;

    public ExchangeRateService(ExchangeRateRepository repository, AppSettingsRepository settingsRepository,
                               FrankfurterClient client, Clock clock) {
        this.repository = repository;
        this.settingsRepository = settingsRepository;
        this.client = client;
        this.clock = clock;
    }

    public List<String> supportedCurrencies() {
        return settingsRepository.findById(AppSettings.SINGLETON_ID)
                .map(AppSettings::getCurrencies)
                .orElse(CurrencyCode.DEFAULTS);
    }

    public int refreshLatest() {
        try {
            return upsert(client.latest(supportedCurrencies()));
        } catch (Exception exception) {
            log.warn("Frankfurter latest fetch failed: {}", exception.toString());
            return 0;
        }
    }

    public int refreshForDate(LocalDate date) {
        try {
            return upsert(client.forDate(date, supportedCurrencies()));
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
                total += upsert(client.range(cursor, chunkEnd, supportedCurrencies()));
            } catch (Exception exception) {
                log.warn("Frankfurter range {}..{} failed: {}", cursor, chunkEnd, exception.toString());
            }
            cursor = chunkEnd.plusDays(1);
        }
        return total;
    }

    public int fiveYearBackfill() {
        LocalDate today = LocalDate.now(clock);
        return backfill(today.minusYears(HISTORY_YEARS), today);
    }

    /**
     * Loads history for a newly added currency. Returns the number of dated rows
     * written; throws when the provider has no quote for the code.
     */
    public int loadCurrencyHistory(String currency) {
        String code = CurrencyCode.normalize(currency);
        if (CurrencyCode.USD.equals(code)) {
            return 0;
        }
        LocalDate today = LocalDate.now(clock);
        List<FrankfurterClient.FrankfurterRate> fetched;
        try {
            fetched = client.range(today.minusYears(HISTORY_YEARS), today, supportedCurrencies());
        } catch (Exception exception) {
            log.warn("Frankfurter history fetch for {} failed: {}", code, exception.toString());
            throw ApiException.badRequest("No exchange rate found for " + code);
        }
        boolean quoted = fetched.stream()
                .anyMatch(rate -> code.equals(CurrencyCode.normalize(rate.quote())) && rate.rate() != null);
        if (!quoted) {
            throw ApiException.badRequest("No exchange rate found for " + code);
        }
        return upsert(fetched);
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
        LocalDate from = latest.map(rate -> rate.getDate().plusDays(1)).orElse(today.minusYears(HISTORY_YEARS));
        if (from.isAfter(today)) {
            return 0;
        }
        return backfill(from, today);
    }

    public int upsert(List<FrankfurterClient.FrankfurterRate> rates) {
        Map<LocalDate, Map<String, BigDecimal>> grouped = new TreeMap<>();
        for (FrankfurterClient.FrankfurterRate rate : rates) {
            String currency = CurrencyCode.normalize(rate.quote());
            if (!CurrencyCode.isValid(currency) || rate.rate() == null || rate.date() == null) {
                continue;
            }
            LocalDate date = LocalDate.parse(rate.date());
            grouped.computeIfAbsent(date, ignored -> new LinkedHashMap<>())
                    .put(currency, rate.rate().setScale(RATE_SCALE, RoundingMode.HALF_UP));
        }

        int written = 0;
        for (Map.Entry<LocalDate, Map<String, BigDecimal>> entry : grouped.entrySet()) {
            LocalDate date = entry.getKey();
            Optional<ExchangeRate> existing = repository.findById(date.toString());
            Map<String, BigDecimal> mergedRates = existing
                    .map(ExchangeRate::ratesIncludingLegacy)
                    .map(LinkedHashMap::new)
                    .orElseGet(LinkedHashMap::new);
            Map<String, RateSource> mergedSources = existing
                    .map(ExchangeRate::sourcesIncludingLegacy)
                    .map(LinkedHashMap::new)
                    .orElseGet(LinkedHashMap::new);
            boolean changed = false;
            for (Map.Entry<String, BigDecimal> quote : entry.getValue().entrySet()) {
                String currency = quote.getKey();
                if (mergedSources.get(currency) == RateSource.MANUAL) {
                    continue;
                }
                mergedRates.put(currency, quote.getValue());
                mergedSources.put(currency, RateSource.FRANKFURTER);
                changed = true;
            }
            if (!changed) {
                continue;
            }
            ExchangeRate row = existing.orElseGet(() -> new ExchangeRate(
                    date.toString(), date, CurrencyCode.USD, Map.of(), Map.of(),
                    RateSource.FRANKFURTER, Instant.now(clock)));
            row.setRates(mergedRates);
            row.setSources(mergedSources);
            row.setSek(null);
            row.setLkr(null);
            row.setSource(RateSource.FRANKFURTER);
            row.setFetchedAt(Instant.now(clock));
            repository.save(row);
            written++;
        }
        return written;
    }

    public ExchangeRate manualOverride(LocalDate date, Map<String, BigDecimal> overrides) {
        Optional<ExchangeRate> existing = repository.findById(date.toString());
        Map<String, BigDecimal> mergedRates = existing
                .map(ExchangeRate::ratesIncludingLegacy)
                .map(LinkedHashMap::new)
                .orElseGet(LinkedHashMap::new);
        Map<String, RateSource> mergedSources = new LinkedHashMap<>();
        mergedRates.keySet().forEach(currency -> mergedSources.put(currency, RateSource.FRANKFURTER));
        existing.map(ExchangeRate::sourcesIncludingLegacy).ifPresent(mergedSources::putAll);
        for (Map.Entry<String, BigDecimal> override : overrides.entrySet()) {
            String currency = CurrencyCode.normalize(override.getKey());
            if (!CurrencyCode.isValid(currency) || override.getValue() == null) {
                continue;
            }
            mergedRates.put(currency, override.getValue().setScale(RATE_SCALE, RoundingMode.HALF_UP));
            mergedSources.put(currency, RateSource.MANUAL);
        }
        ExchangeRate row = new ExchangeRate(date.toString(), date, CurrencyCode.USD,
                mergedRates, mergedSources, RateSource.MANUAL, Instant.now(clock));
        return repository.save(row);
    }

    public ExchangeRate manualOverride(LocalDate date, BigDecimal sek, BigDecimal lkr) {
        Map<String, BigDecimal> overrides = new LinkedHashMap<>();
        overrides.put(CurrencyCode.SEK, sek);
        overrides.put(CurrencyCode.LKR, lkr);
        return manualOverride(date, overrides);
    }

    /** Units of {@code currency} per 1 USD, forward-filled to {@code date}. */
    public BigDecimal usdRate(String currency, LocalDate date) {
        String code = CurrencyCode.normalize(currency);
        if (CurrencyCode.USD.equals(code)) {
            return BigDecimal.ONE.setScale(RATE_SCALE, RoundingMode.HALF_UP);
        }
        ExchangeRate rate = repository.findTopByDateLessThanEqualOrderByDateDesc(date)
                .or(() -> repository.findTopByDateGreaterThanEqualOrderByDateAsc(date))
                .orElseThrow(() -> ApiException.unprocessable(
                        "No exchange rate is available for " + date));
        BigDecimal value = rate.getRate(code);
        if (value == null) {
            throw ApiException.unprocessable("Missing " + code + " rate for " + rate.getDate());
        }
        return value;
    }

    public BigDecimal convert(BigDecimal amount, String from, String to, LocalDate date) {
        if (amount == null) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        String fromCode = CurrencyCode.normalize(from);
        String toCode = CurrencyCode.normalize(to);
        if (fromCode.equals(toCode)) {
            return amount.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        BigDecimal fromRate = usdRate(fromCode, date);
        BigDecimal toRate = usdRate(toCode, date);
        if (fromRate.signum() == 0) {
            throw ApiException.unprocessable("Zero exchange rate for " + fromCode);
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
}
