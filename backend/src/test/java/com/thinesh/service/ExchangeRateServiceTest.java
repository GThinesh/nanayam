package com.thinesh.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.ExchangeRate;
import com.thinesh.domain.RateSource;
import com.thinesh.math.ForwardFill;
import com.thinesh.repository.ExchangeRateRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class ExchangeRateServiceTest {

    private static final ZoneId STOCKHOLM = ZoneId.of("Europe/Stockholm");

    private ExchangeRateRepository repository;
    private ExchangeRateService service;
    private Clock clock;

    @BeforeEach
    void setUp() {
        repository = mock(ExchangeRateRepository.class);
        FrankfurterClient client = mock(FrankfurterClient.class);
        clock = Clock.fixed(Instant.parse("2026-12-10T08:00:00Z"), STOCKHOLM);
        service = new ExchangeRateService(repository, client, clock);
    }

    private static ExchangeRate rate(String date, String sek, String lkr, RateSource source) {
        LocalDate localDate = LocalDate.parse(date);
        return new ExchangeRate(date, localDate, "USD",
                new BigDecimal(sek), new BigDecimal(lkr), source, Instant.parse("2026-12-10T07:00:00Z"));
    }

    @Test
    void forwardFillPicksTheLatestEarlierRowAcrossAWeekend() {
        List<ExchangeRate> ascending = List.of(
                rate("2026-12-03", "10.0", "300.0", RateSource.FRANKFURTER),
                rate("2026-12-04", "10.2", "305.0", RateSource.FRANKFURTER),
                rate("2026-12-07", "10.4", "310.0", RateSource.FRANKFURTER));

        assertThat(ForwardFill.latestAtOrBefore(ascending, LocalDate.of(2026, 12, 6))
                .orElseThrow()
                .getDate())
                .isEqualTo(LocalDate.of(2026, 12, 4));
        assertThat(ForwardFill.latestAtOrBefore(ascending, LocalDate.of(2026, 12, 2))).isEmpty();
    }

    @Test
    void usdRateForwardFillsThroughTheRepository() {
        LocalDate requested = LocalDate.of(2026, 12, 8);
        when(repository.findTopByDateLessThanEqualOrderByDateDesc(requested))
                .thenReturn(Optional.of(rate("2026-12-04", "10.2", "305.0", RateSource.FRANKFURTER)));

        assertThat(service.usdRate(CurrencyCode.SEK, requested)).isEqualByComparingTo("10.2");
        assertThat(service.usdRate(CurrencyCode.LKR, requested)).isEqualByComparingTo("305.0");
        assertThat(service.usdRate(CurrencyCode.USD, requested)).isEqualByComparingTo("1");
    }

    @Test
    void convertsCrossRatesThroughUsd() {
        LocalDate date = LocalDate.of(2026, 12, 8);
        when(repository.findTopByDateLessThanEqualOrderByDateDesc(date))
                .thenReturn(Optional.of(rate("2026-12-08", "10.0", "300.0", RateSource.FRANKFURTER)));

        assertThat(service.convert(new BigDecimal("300.00"), CurrencyCode.LKR, CurrencyCode.SEK, date))
                .isEqualByComparingTo("10.00");
        assertThat(service.convert(new BigDecimal("100.00"), CurrencyCode.USD, CurrencyCode.SEK, date))
                .isEqualByComparingTo("1000.00");
        assertThat(service.convert(new BigDecimal("10.00"), CurrencyCode.SEK, CurrencyCode.SEK, date))
                .isEqualByComparingTo("10.00");
    }

    @Test
    void manualOverrideIsNeverOverwrittenByThePoller() {
        LocalDate date = LocalDate.of(2026, 12, 8);
        when(repository.findById("2026-12-08"))
                .thenReturn(Optional.of(rate("2026-12-08", "9.9", "299.0", RateSource.MANUAL)));

        int written = service.upsert(List.of(
                new FrankfurterClient.FrankfurterRate("2026-12-08", "USD", "SEK", new BigDecimal("10.0")),
                new FrankfurterClient.FrankfurterRate("2026-12-08", "USD", "LKR", new BigDecimal("300.0"))));

        assertThat(written).isZero();
        verify(repository, never()).save(any());
    }

    @Test
    void upsertMergesBothQuotesIntoOneDatedDocument() {
        when(repository.findById("2026-12-08")).thenReturn(Optional.empty());

        int written = service.upsert(List.of(
                new FrankfurterClient.FrankfurterRate("2026-12-08", "USD", "SEK", new BigDecimal("10.1234")),
                new FrankfurterClient.FrankfurterRate("2026-12-08", "USD", "LKR", new BigDecimal("300.5"))));

        ArgumentCaptor<ExchangeRate> saved = ArgumentCaptor.forClass(ExchangeRate.class);
        verify(repository).save(saved.capture());
        assertThat(written).isEqualTo(1);
        assertThat(saved.getValue().getId()).isEqualTo("2026-12-08");
        assertThat(saved.getValue().getBase()).isEqualTo("USD");
        assertThat(saved.getValue().getSource()).isEqualTo(RateSource.FRANKFURTER);
        assertThat(saved.getValue().getSek()).isEqualByComparingTo("10.1234");
        assertThat(saved.getValue().getLkr()).isEqualByComparingTo("300.5");
    }
}
