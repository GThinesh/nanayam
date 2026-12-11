package com.thinesh.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.ExchangeRate;
import com.thinesh.domain.RateSource;
import com.thinesh.domain.Transaction;
import com.thinesh.domain.TransactionSource;
import com.thinesh.domain.TransactionType;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.CategoryRepository;
import com.thinesh.repository.ExchangeRateRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.dto.Responses.AttributionComponent;
import com.thinesh.web.dto.Responses.NetWorthAttribution;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ReportingServiceAttributionTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-31T00:00:00Z"), ZoneOffset.UTC);

    private final AccountRepository accountRepository = mock(AccountRepository.class);
    private final TransactionRepository transactionRepository = mock(TransactionRepository.class);
    private final ExchangeRateRepository exchangeRateRepository = mock(ExchangeRateRepository.class);
    private final ExchangeRateService exchangeRateService = mock(ExchangeRateService.class);
    private final RecurringService recurringService = mock(RecurringService.class);
    private ReportingService service;

    @BeforeEach
    void setUp() {
        when(exchangeRateService.convert(any(BigDecimal.class), any(CurrencyCode.class),
                any(CurrencyCode.class), any(LocalDate.class)))
                .thenAnswer(invocation -> ((BigDecimal) invocation.getArgument(0))
                        .setScale(2, RoundingMode.HALF_UP));
        service = new ReportingService(accountRepository, transactionRepository,
                mock(CategoryRepository.class), exchangeRateRepository, exchangeRateService,
                recurringService, CLOCK);
    }

    private static Account account() {
        return new Account("a1", "Everyday", null, AccountType.SAVINGS, CurrencyCode.SEK,
                new BigDecimal("1000.00"), LocalDate.of(2025, 1, 1), AccountStatus.ACTIVE,
                null, null, null, Instant.parse("2025-01-01T00:00:00Z"),
                Instant.parse("2025-01-01T00:00:00Z"));
    }

    private static Transaction transaction(String id, LocalDate date, TransactionType type, String amount) {
        Transaction transaction = new Transaction();
        transaction.setId(id);
        transaction.setDate(date);
        transaction.setType(type);
        transaction.setSource(TransactionSource.MANUAL);
        transaction.setAccountId("a1");
        transaction.setAmount(new BigDecimal(amount));
        transaction.setCurrency(CurrencyCode.SEK);
        return transaction;
    }

    private static ExchangeRate rate() {
        return new ExchangeRate("2025-01-01", LocalDate.of(2025, 1, 1), "USD",
                new BigDecimal("10.0"), new BigDecimal("300.0"), RateSource.MANUAL,
                Instant.parse("2025-01-01T00:00:00Z"));
    }

    private static BigDecimal component(NetWorthAttribution attribution, String key) {
        return attribution.components().stream()
                .filter(item -> item.key().equals(key))
                .findFirst()
                .orElseThrow()
                .amount();
    }

    @Test
    void attributionReconcilesOpeningToClosing() {
        when(accountRepository.findAll()).thenReturn(List.of(account()));
        Transaction income = transaction("t1", LocalDate.of(2026, 6, 1), TransactionType.INCOME, "500.00");
        Transaction expense = transaction("t2", LocalDate.of(2026, 7, 1), TransactionType.EXPENSE, "200.00");
        when(transactionRepository.findByDateLessThanEqualOrderByDateAsc(LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(income, expense));
        when(transactionRepository.findByDateBetweenOrderByDateAsc(
                LocalDate.of(2026, 1, 2), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(income, expense));
        when(exchangeRateRepository.findByDateLessThanEqualOrderByDateAsc(LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(rate()));

        NetWorthAttribution attribution = service.attribution(CurrencyCode.SEK,
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31));

        assertThat(attribution.opening()).isEqualByComparingTo("1000.00");
        assertThat(attribution.closing()).isEqualByComparingTo("1300.00");
        assertThat(component(attribution, "income")).isEqualByComparingTo("500.00");
        assertThat(component(attribution, "expenses")).isEqualByComparingTo("-200.00");
        assertThat(component(attribution, "fx")).isEqualByComparingTo("0.00");

        BigDecimal movement = attribution.components().stream()
                .filter(item -> !item.kind().equals("total"))
                .map(AttributionComponent::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(attribution.opening().add(movement)).isEqualByComparingTo(attribution.closing());
    }
}
