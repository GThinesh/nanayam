package com.thinesh.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.DepositTerms;
import com.thinesh.domain.InterestTerms;
import com.thinesh.domain.TransactionType;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.CategoryRepository;
import com.thinesh.repository.ExchangeRateRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.dto.Responses.IncomeMonth;
import com.thinesh.web.dto.Responses.IncomeProjection;
import com.thinesh.web.dto.Responses.ProjectionRow;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ReportingServiceIncomeTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
    private static final LocalDate YEAR_START = LocalDate.of(2026, 1, 1);
    private static final LocalDate YEAR_END = LocalDate.of(2026, 12, 31);

    private final AccountRepository accountRepository = mock(AccountRepository.class);
    private final ExchangeRateService exchangeRateService = mock(ExchangeRateService.class);
    private final RecurringService recurringService = mock(RecurringService.class);
    private ReportingService service;

    @BeforeEach
    void setUp() {
        when(exchangeRateService.convert(any(BigDecimal.class), any(CurrencyCode.class),
                any(CurrencyCode.class), any(LocalDate.class)))
                .thenAnswer(invocation -> ((BigDecimal) invocation.getArgument(0))
                        .setScale(2, RoundingMode.HALF_UP));
        when(recurringService.projection(any(LocalDate.class), any(LocalDate.class))).thenReturn(List.of());
        service = new ReportingService(accountRepository, mock(TransactionRepository.class),
                mock(CategoryRepository.class), mock(ExchangeRateRepository.class), exchangeRateService,
                recurringService, CLOCK);
    }

    private static Account account(String id, String name, AccountType type, CurrencyCode currency,
                                   BigDecimal openingBalance, DepositTerms deposit, InterestTerms interest) {
        return new Account(id, name, null, type, currency, openingBalance, YEAR_START,
                AccountStatus.ACTIVE, deposit, interest, null,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"));
    }

    private static DepositTerms deposit(LocalDate start, LocalDate end, String netInterest) {
        DepositTerms terms = new DepositTerms();
        terms.setPrincipal(new BigDecimal("100000"));
        terms.setStartDate(start);
        terms.setEndDate(end);
        terms.setNetInterest(new BigDecimal(netInterest));
        return terms;
    }

    private static InterestTerms moneyMarketTerms() {
        InterestTerms terms = new InterestTerms();
        terms.setStartDate(YEAR_START);
        terms.setAnnualRate(new BigDecimal("0.10"));
        terms.setTaxRate(new BigDecimal("0.30"));
        return terms;
    }

    private static BigDecimal total(List<IncomeMonth> months, java.util.function.Function<IncomeMonth, BigDecimal> field) {
        return months.stream().map(field).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    @Test
    void cashInPlacesDepositInterestAtMaturity() {
        Account fixedDeposit = account("fd-1", "Commercial Bank FD", AccountType.FIXED_DEPOSIT,
                CurrencyCode.SEK, new BigDecimal("100000"),
                deposit(YEAR_START, LocalDate.of(2026, 7, 1), "6000"), null);
        when(accountRepository.findAll()).thenReturn(List.of(fixedDeposit));

        IncomeProjection projection = service.income(CurrencyCode.SEK, YEAR_START, YEAR_END);

        assertThat(projection.events()).singleElement().satisfies(event -> {
            assertThat(event.date()).isEqualTo(LocalDate.of(2026, 7, 1));
            assertThat(event.source()).isEqualTo("FD_INTEREST");
            assertThat(event.certainty()).isEqualTo("CONTRACTED");
            assertThat(event.nativeAmount()).isEqualByComparingTo("6000.00");
        });
        IncomeMonth july = projection.cashIn().stream()
                .filter(month -> month.month().equals("2026-07")).findFirst().orElseThrow();
        assertThat(july.fdInterest()).isEqualByComparingTo("6000.00");
        assertThat(july.recurringIncome()).isEqualByComparingTo("0.00");
        assertThat(total(projection.accrual(), IncomeMonth::fdInterest)).isEqualByComparingTo("6000.00");
    }

    @Test
    void accrualSpreadsMoneyMarketInterestAcrossMonths() {
        Account moneyMarket = account("mm-1", "Money Market", AccountType.MONEY_MARKET, CurrencyCode.SEK,
                new BigDecimal("100000"), null, moneyMarketTerms());
        when(accountRepository.findAll()).thenReturn(List.of(moneyMarket));

        IncomeProjection projection = service.income(CurrencyCode.SEK, YEAR_START, YEAR_END);

        assertThat(projection.events()).isEmpty();
        assertThat(total(projection.accrual(), IncomeMonth::moneyMarketInterest))
                .isEqualByComparingTo("6980.82");
        assertThat(total(projection.accrual(), IncomeMonth::fdInterest)).isEqualByComparingTo("0");
        assertThat(total(projection.cashIn(), IncomeMonth::moneyMarketInterest)).isEqualByComparingTo("0");
    }

    @Test
    void recurringIncomeBecomesAScheduledEvent() {
        Account savings = account("acct-1", "Everyday", AccountType.SAVINGS, CurrencyCode.SEK,
                BigDecimal.ZERO, null, null);
        when(accountRepository.findAll()).thenReturn(List.of(savings));
        ProjectionRow row = new ProjectionRow(LocalDate.of(2026, 3, 25), "tpl-salary", "Salary",
                TransactionType.INCOME, new BigDecimal("42500"), CurrencyCode.SEK, "acct-1", null, null);
        when(recurringService.projection(YEAR_START, YEAR_END)).thenReturn(List.of(row));

        IncomeProjection projection = service.income(CurrencyCode.SEK, YEAR_START, YEAR_END);

        assertThat(projection.events()).singleElement().satisfies(event -> {
            assertThat(event.source()).isEqualTo("RECURRING_INCOME");
            assertThat(event.certainty()).isEqualTo("SCHEDULED");
            assertThat(event.label()).isEqualTo("Salary");
            assertThat(event.nativeAmount()).isEqualByComparingTo("42500.00");
        });
        IncomeMonth march = projection.cashIn().stream()
                .filter(month -> month.month().equals("2026-03")).findFirst().orElseThrow();
        assertThat(march.recurringIncome()).isEqualByComparingTo("42500.00");
    }

    @Test
    void maturedDepositsAndArchivedAccountsAreNotProjected() {
        Account matured = account("fd-1", "Matured FD", AccountType.FIXED_DEPOSIT, CurrencyCode.SEK,
                new BigDecimal("100000"), deposit(YEAR_START, LocalDate.of(2026, 7, 1), "6000"), null);
        matured.getDeposit().setMaturityTransactionId("tx-1");
        Account archived = account("fd-2", "Archived FD", AccountType.FIXED_DEPOSIT, CurrencyCode.SEK,
                new BigDecimal("100000"), deposit(YEAR_START, LocalDate.of(2026, 7, 1), "6000"), null);
        archived.setStatus(AccountStatus.ARCHIVED);
        when(accountRepository.findAll()).thenReturn(List.of(matured, archived));

        IncomeProjection projection = service.income(CurrencyCode.SEK, YEAR_START, YEAR_END);

        assertThat(projection.events()).isEmpty();
        assertThat(total(projection.cashIn(), IncomeMonth::fdInterest)).isEqualByComparingTo("0");
    }
}
