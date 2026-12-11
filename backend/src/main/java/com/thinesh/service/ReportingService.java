package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.Category;
import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.DepositTerms;
import com.thinesh.domain.ExchangeRate;
import com.thinesh.domain.Transaction;
import com.thinesh.domain.TransactionType;
import com.thinesh.math.AccountLedger;
import com.thinesh.math.DepositMath;
import com.thinesh.math.ForwardFill;
import com.thinesh.math.NetWorthCalculator;
import com.thinesh.math.NetWorthCalculator.AccountBalance;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.CategoryRepository;
import com.thinesh.repository.ExchangeRateRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Responses.CashFlowRow;
import com.thinesh.web.dto.Responses.DepositScheduleRow;
import com.thinesh.web.dto.Responses.NetWorthPoint;
import com.thinesh.web.dto.Responses.NetWorthSeries;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class ReportingService {

    private static final BigDecimal ONE = BigDecimal.ONE;

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;
    private final ExchangeRateRepository exchangeRateRepository;
    private final ExchangeRateService exchangeRateService;
    private final Clock clock;

    public ReportingService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                            CategoryRepository categoryRepository, ExchangeRateRepository exchangeRateRepository,
                            ExchangeRateService exchangeRateService, Clock clock) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
        this.exchangeRateRepository = exchangeRateRepository;
        this.exchangeRateService = exchangeRateService;
        this.clock = clock;
    }

    public NetWorthSeries netWorth(CurrencyCode reporting, String range, LocalDate asOf) {
        CurrencyCode currency = reporting != null ? reporting : CurrencyCode.SEK;
        String normalized = normalizeRange(range);
        LocalDate end = asOf != null ? asOf : LocalDate.now(clock);
        List<Account> accounts = accountRepository.findAll().stream()
                .filter(account -> account.getStatus() != AccountStatus.ARCHIVED)
                .toList();
        LocalDate start = startDate(normalized, accounts, end);
        List<LocalDate> dates = seriesDates(normalized, start, end);

        List<Transaction> allTransactions = transactionRepository.findByDateLessThanEqualOrderByDateAsc(end);
        Map<String, List<Transaction>> primaryByAccount = allTransactions.stream()
                .collect(Collectors.groupingBy(Transaction::getAccountId));
        Map<String, List<Transaction>> counterByAccount = allTransactions.stream()
                .filter(transaction -> transaction.getToAccountId() != null)
                .collect(Collectors.groupingBy(Transaction::getToAccountId));

        Map<String, AccountLedger> ledgers = new HashMap<>();
        for (Account account : accounts) {
            ledgers.put(account.getId(), AccountLedger.build(account,
                    primaryByAccount.getOrDefault(account.getId(), List.of()),
                    counterByAccount.getOrDefault(account.getId(), List.of())));
        }

        List<ExchangeRate> rates = exchangeRateRepository.findByDateLessThanEqualOrderByDateAsc(end);
        List<NetWorthPoint> points = new ArrayList<>(dates.size());
        for (LocalDate date : dates) {
            Map<CurrencyCode, BigDecimal> usdRates = usdRatesAt(rates, date);
            List<AccountBalance> balances = new ArrayList<>();
            for (Account account : accounts) {
                BigDecimal balance = ledgers.get(account.getId()).balanceAt(date);
                if (balance.signum() != 0) {
                    balances.add(new AccountBalance(account.getCurrency(), balance));
                }
            }
            BigDecimal value = netWorthAt(balances, currency, usdRates, date);
            points.add(new NetWorthPoint(date, value));
        }
        return new NetWorthSeries(currency, normalized, points);
    }

    public List<CashFlowRow> cashFlow(CurrencyCode reporting, LocalDate from, LocalDate to) {
        CurrencyCode currency = reporting != null ? reporting : CurrencyCode.SEK;
        LocalDate end = to != null ? to : LocalDate.now(clock);
        LocalDate start = from != null ? from : end.minusMonths(6);
        if (start.isAfter(end)) {
            throw ApiException.badRequest("Cash-flow start must be on or before end");
        }
        List<Transaction> transactions = transactionRepository.findByDateBetweenOrderByDateAsc(start, end);
        Map<String, Category> categories = categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getId, Function.identity()));
        Map<String, CashFlowRow> rows = new LinkedHashMap<>();

        for (Transaction transaction : transactions) {
            if (transaction.getType() != TransactionType.INCOME
                    && transaction.getType() != TransactionType.EXPENSE) {
                continue;
            }
            Category category = transaction.getCategoryId() == null
                    ? null : categories.get(transaction.getCategoryId());
            String categoryId = transaction.getCategoryId();
            String categoryName = category != null ? category.getName() : "Uncategorized";
            CategoryKind kind = category != null ? category.getKind()
                    : (transaction.getType() == TransactionType.INCOME
                    ? CategoryKind.INCOME : CategoryKind.EXPENSE);
            String month = YearMonth.from(transaction.getDate()).toString();
            String key = month + "|" + (categoryId == null ? "none" : categoryId);
            BigDecimal converted = exchangeRateService.convert(transaction.getAmount(),
                    transaction.getCurrency(), currency, transaction.getDate());
            rows.merge(key, new CashFlowRow(month, categoryId, categoryName, kind, converted),
                    (left, right) -> new CashFlowRow(left.month(), left.categoryId(), left.categoryName(),
                            left.kind(), left.amount().add(right.amount())));
        }
        return rows.values().stream()
                .sorted(Comparator.comparing(CashFlowRow::month)
                        .thenComparing(CashFlowRow::kind)
                        .thenComparing(CashFlowRow::categoryName))
                .toList();
    }

    public List<DepositScheduleRow> deposits(LocalDate asOf) {
        LocalDate date = asOf != null ? asOf : LocalDate.now(clock);
        List<Account> accounts = accountRepository.findAll();
        Map<String, String> names = accounts.stream()
                .collect(Collectors.toMap(Account::getId, Account::getName));
        List<DepositScheduleRow> rows = new ArrayList<>();
        for (Account account : accounts) {
            if (account.getType() != AccountType.FIXED_DEPOSIT || account.getDeposit() == null) {
                continue;
            }
            DepositTerms terms = account.getDeposit();
            BigDecimal progress = DepositMath.progress(terms, date);
            BigDecimal accrued = AccountService.scaleMoney(
                    terms.getNetInterest() == null ? BigDecimal.ZERO
                            : terms.getNetInterest().multiply(progress));
            rows.add(new DepositScheduleRow(account.getId(), account.getName(), account.getCurrency(),
                    terms.getPrincipal(), terms.getGrossInterest(), terms.getTaxAmount(),
                    terms.getNetInterest(), terms.getImpliedAnnualRate(), terms.getStartDate(),
                    terms.getEndDate(), progress, accrued, DepositMath.balance(terms, date),
                    account.getStatus() != null ? account.getStatus().name() : null,
                    terms.getLinkedAccountId(), names.get(terms.getLinkedAccountId()),
                    terms.getMaturityTransactionId() != null));
        }
        rows.sort(Comparator.comparing(DepositScheduleRow::endDate));
        return rows;
    }

    private BigDecimal netWorthAt(List<AccountBalance> balances, CurrencyCode reporting,
                                  Map<CurrencyCode, BigDecimal> usdRates, LocalDate date) {
        try {
            return NetWorthCalculator.netWorth(balances, reporting, usdRates::get);
        } catch (IllegalArgumentException exception) {
            throw ApiException.unprocessable("Missing exchange rate data for " + date);
        }
    }

    private static Map<CurrencyCode, BigDecimal> usdRatesAt(List<ExchangeRate> ascending, LocalDate date) {
        Optional<ExchangeRate> rate = ForwardFill.latestAtOrBefore(ascending, date);
        if (rate.isEmpty() && !ascending.isEmpty()) {
            rate = Optional.of(ascending.get(0));
        }
        Map<CurrencyCode, BigDecimal> rates = new EnumMap<>(CurrencyCode.class);
        rates.put(CurrencyCode.USD, ONE);
        rate.ifPresent(exchangeRate -> {
            if (exchangeRate.getSek() != null) {
                rates.put(CurrencyCode.SEK, exchangeRate.getSek());
            }
            if (exchangeRate.getLkr() != null) {
                rates.put(CurrencyCode.LKR, exchangeRate.getLkr());
            }
        });
        return rates;
    }

    private static String normalizeRange(String range) {
        if (range == null) {
            return "1Y";
        }
        String normalized = range.trim().toUpperCase();
        return switch (normalized) {
            case "1M", "6M", "1Y", "5Y", "ALL" -> normalized;
            default -> "1Y";
        };
    }

    private static LocalDate startDate(String range, List<Account> accounts, LocalDate end) {
        return switch (range) {
            case "1M" -> end.minusMonths(1);
            case "6M" -> end.minusMonths(6);
            case "5Y" -> end.minusYears(5);
            case "ALL" -> accounts.stream()
                    .map(Account::getOpeningDate)
                    .filter(date -> date != null)
                    .min(LocalDate::compareTo)
                    .orElse(end.minusYears(5));
            default -> end.minusYears(1);
        };
    }

    private static List<LocalDate> seriesDates(String range, LocalDate start, LocalDate end) {
        long days = ChronoUnit.DAYS.between(start, end);
        boolean monthly = range.equals("5Y") || range.equals("ALL") || days > 400;
        List<LocalDate> dates = new ArrayList<>();
        if (monthly) {
            YearMonth cursor = YearMonth.from(start);
            YearMonth last = YearMonth.from(end);
            while (!cursor.isAfter(last)) {
                LocalDate point = cursor.atEndOfMonth();
                if (point.isAfter(end)) {
                    point = end;
                }
                if (!point.isBefore(start)) {
                    dates.add(point);
                }
                cursor = cursor.plusMonths(1);
            }
        } else {
            for (LocalDate point = start; !point.isAfter(end); point = point.plusDays(1)) {
                dates.add(point);
            }
        }
        return dates;
    }
}
