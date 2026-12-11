package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.Category;
import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.DepositTerms;
import com.thinesh.domain.ExchangeRate;
import com.thinesh.domain.InterestTerms;
import com.thinesh.domain.Transaction;
import com.thinesh.domain.TransactionSource;
import com.thinesh.domain.TransactionType;
import com.thinesh.math.AccountLedger;
import com.thinesh.math.DepositMath;
import com.thinesh.math.ForwardFill;
import com.thinesh.math.InterestMath;
import com.thinesh.math.NetWorthCalculator;
import com.thinesh.math.NetWorthCalculator.AccountBalance;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.CategoryRepository;
import com.thinesh.repository.ExchangeRateRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Responses.AttributionComponent;
import com.thinesh.web.dto.Responses.CashFlowRow;
import com.thinesh.web.dto.Responses.DepositScheduleRow;
import com.thinesh.web.dto.Responses.IncomeEvent;
import com.thinesh.web.dto.Responses.IncomeMonth;
import com.thinesh.web.dto.Responses.IncomeProjection;
import com.thinesh.web.dto.Responses.NetWorthAttribution;
import com.thinesh.web.dto.Responses.NetWorthPoint;
import com.thinesh.web.dto.Responses.NetWorthSeries;
import com.thinesh.web.dto.Responses.ProjectionRow;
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
import java.util.Set;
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
    private final RecurringService recurringService;
    private final Clock clock;

    public ReportingService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                            CategoryRepository categoryRepository, ExchangeRateRepository exchangeRateRepository,
                            ExchangeRateService exchangeRateService, RecurringService recurringService,
                            Clock clock) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
        this.exchangeRateRepository = exchangeRateRepository;
        this.exchangeRateService = exchangeRateService;
        this.recurringService = recurringService;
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

    /**
     * Forward-looking income. Cash-in places FD net interest on its maturity date and recurring
     * income on its scheduled dates. Accrual spreads FD and money-market interest across months.
     */
    public IncomeProjection income(CurrencyCode reporting, LocalDate from, LocalDate to) {
        CurrencyCode currency = reporting != null ? reporting : CurrencyCode.SEK;
        LocalDate today = LocalDate.now(clock);
        LocalDate start = from != null ? from : today;
        LocalDate end = to != null ? to : start.plusYears(1);
        if (end.isBefore(start)) {
            throw ApiException.badRequest("Income start must be on or before end");
        }

        List<Account> accounts = accountRepository.findAll().stream()
                .filter(account -> account.getStatus() != AccountStatus.ARCHIVED
                        && account.getStatus() != AccountStatus.CLOSED)
                .toList();
        Set<String> activeAccountIds = accounts.stream().map(Account::getId).collect(Collectors.toSet());

        List<IncomeEvent> events = new ArrayList<>();
        for (Account account : accounts) {
            if (account.getType() != AccountType.FIXED_DEPOSIT || account.getDeposit() == null) {
                continue;
            }
            DepositTerms terms = account.getDeposit();
            if (terms.getMaturityTransactionId() != null
                    || terms.getEndDate() == null
                    || terms.getEndDate().isBefore(start)
                    || terms.getEndDate().isAfter(end)) {
                continue;
            }
            BigDecimal net = AccountService.scaleMoney(
                    terms.getNetInterest() == null ? BigDecimal.ZERO : terms.getNetInterest());
            if (net.signum() <= 0) {
                continue;
            }
            events.add(new IncomeEvent(terms.getEndDate(), "FD_INTEREST", account.getId(), account.getName(),
                    "CONTRACTED", account.getCurrency(), net,
                    exchangeRateService.convert(net, account.getCurrency(), currency, terms.getEndDate())));
        }

        for (ProjectionRow row : recurringService.projection(start, end)) {
            if (row.type() != TransactionType.INCOME || !activeAccountIds.contains(row.accountId())) {
                continue;
            }
            BigDecimal amount = AccountService.scaleMoney(row.amount());
            events.add(new IncomeEvent(row.date(), "RECURRING_INCOME", row.templateId(), row.name(),
                    "SCHEDULED", row.currency(), amount,
                    exchangeRateService.convert(amount, row.currency(), currency, row.date())));
        }
        events.sort(Comparator.comparing(IncomeEvent::date).thenComparing(IncomeEvent::label));

        Map<YearMonth, BigDecimal[]> cashByMonth = emptyMonths(start, end);
        Map<YearMonth, BigDecimal[]> accrualByMonth = emptyMonths(start, end);

        for (IncomeEvent event : events) {
            BigDecimal[] bucket = cashByMonth.get(YearMonth.from(event.date()));
            if (bucket == null) {
                continue;
            }
            if ("FD_INTEREST".equals(event.source())) {
                bucket[0] = bucket[0].add(event.amount());
            } else if ("RECURRING_INCOME".equals(event.source())) {
                bucket[1] = bucket[1].add(event.amount());
            }
        }

        for (Map.Entry<YearMonth, BigDecimal[]> entry : accrualByMonth.entrySet()) {
            YearMonth month = entry.getKey();
            LocalDate monthStart = month.atDay(1).isBefore(start) ? start : month.atDay(1);
            LocalDate monthEnd = month.atEndOfMonth().isAfter(end) ? end : month.atEndOfMonth();
            LocalDate before = monthStart.minusDays(1);
            BigDecimal fixedDeposit = BigDecimal.ZERO;
            BigDecimal moneyMarket = BigDecimal.ZERO;
            for (Account account : accounts) {
                if (account.getType() == AccountType.FIXED_DEPOSIT && account.getDeposit() != null) {
                    BigDecimal nativeAmount = fixedDepositAccrual(account.getDeposit(), before, monthEnd);
                    if (nativeAmount.signum() != 0) {
                        fixedDeposit = fixedDeposit.add(exchangeRateService.convert(
                                nativeAmount, account.getCurrency(), currency, monthEnd));
                    }
                } else if (account.getType() == AccountType.MONEY_MARKET && account.getInterest() != null) {
                    BigDecimal nativeAmount = moneyMarketAccrual(account, before, monthEnd);
                    if (nativeAmount.signum() != 0) {
                        moneyMarket = moneyMarket.add(exchangeRateService.convert(
                                nativeAmount, account.getCurrency(), currency, monthEnd));
                    }
                }
            }
            entry.getValue()[0] = fixedDeposit;
            entry.getValue()[1] = moneyMarket;
        }

        List<IncomeMonth> cashIn = cashByMonth.entrySet().stream()
                .map(entry -> new IncomeMonth(entry.getKey().toString(),
                        AccountService.scaleMoney(entry.getValue()[0]),
                        AccountService.scaleMoney(BigDecimal.ZERO),
                        AccountService.scaleMoney(entry.getValue()[1])))
                .toList();
        List<IncomeMonth> accrual = accrualByMonth.entrySet().stream()
                .map(entry -> new IncomeMonth(entry.getKey().toString(),
                        AccountService.scaleMoney(entry.getValue()[0]),
                        AccountService.scaleMoney(entry.getValue()[1]),
                        AccountService.scaleMoney(BigDecimal.ZERO)))
                .toList();

        return new IncomeProjection(currency, start, end, events, cashIn, accrual);
    }

    private static Map<YearMonth, BigDecimal[]> emptyMonths(LocalDate start, LocalDate end) {
        Map<YearMonth, BigDecimal[]> months = new LinkedHashMap<>();
        YearMonth cursor = YearMonth.from(start);
        YearMonth last = YearMonth.from(end);
        while (!cursor.isAfter(last)) {
            months.put(cursor, new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            cursor = cursor.plusMonths(1);
        }
        return months;
    }

    private static BigDecimal fixedDepositAccrual(DepositTerms terms, LocalDate before, LocalDate after) {
        BigDecimal delta = accruedDepositInterest(terms, after).subtract(accruedDepositInterest(terms, before));
        return delta.signum() < 0 ? BigDecimal.ZERO : delta;
    }

    private static BigDecimal accruedDepositInterest(DepositTerms terms, LocalDate date) {
        BigDecimal net = terms.getNetInterest() == null ? BigDecimal.ZERO : terms.getNetInterest();
        return AccountService.scaleMoney(net.multiply(DepositMath.progress(terms, date)));
    }

    private static BigDecimal moneyMarketAccrual(Account account, LocalDate before, LocalDate after) {
        BigDecimal delta = accruedMoneyMarketInterest(account, after)
                .subtract(accruedMoneyMarketInterest(account, before));
        return delta.signum() < 0 ? BigDecimal.ZERO : delta;
    }

    private static BigDecimal accruedMoneyMarketInterest(Account account, LocalDate date) {
        InterestTerms terms = account.getInterest();
        if (terms == null || terms.getStartDate() == null || date.isBefore(terms.getStartDate())) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal principal = account.getOpeningBalance() == null
                ? BigDecimal.ZERO : account.getOpeningBalance();
        return InterestMath.balance(principal, terms, date)
                .subtract(principal)
                .setScale(2, RoundingMode.HALF_UP);
    }

    /**
     * Decomposes the change in net worth. Income, expenses, adjustments, maturity interest,
     * money-market accrual and new-account openings are valued at their own dates. The remaining
     * difference is reported as FX and other, absorbing valuation and cross-currency effects.
     */
    public NetWorthAttribution attribution(CurrencyCode reporting, LocalDate from, LocalDate to) {
        CurrencyCode currency = reporting != null ? reporting : CurrencyCode.SEK;
        LocalDate end = to != null ? to : LocalDate.now(clock);
        LocalDate start = from != null ? from : end.minusMonths(6);
        if (end.isBefore(start)) {
            throw ApiException.badRequest("Attribution start must be on or before end");
        }

        List<Account> accounts = accountRepository.findAll().stream()
                .filter(account -> account.getStatus() != AccountStatus.ARCHIVED)
                .toList();
        List<Transaction> upToEnd = transactionRepository.findByDateLessThanEqualOrderByDateAsc(end);
        Map<String, List<Transaction>> primaryByAccount = upToEnd.stream()
                .collect(Collectors.groupingBy(Transaction::getAccountId));
        Map<String, List<Transaction>> counterByAccount = upToEnd.stream()
                .filter(transaction -> transaction.getToAccountId() != null)
                .collect(Collectors.groupingBy(Transaction::getToAccountId));

        Map<String, AccountLedger> ledgers = new HashMap<>();
        for (Account account : accounts) {
            ledgers.put(account.getId(), AccountLedger.build(account,
                    primaryByAccount.getOrDefault(account.getId(), List.of()),
                    counterByAccount.getOrDefault(account.getId(), List.of())));
        }
        List<ExchangeRate> rates = exchangeRateRepository.findByDateLessThanEqualOrderByDateAsc(end);
        BigDecimal opening = netWorthOn(accounts, ledgers, rates, currency, start);
        BigDecimal closing = netWorthOn(accounts, ledgers, rates, currency, end);

        BigDecimal income = BigDecimal.ZERO;
        BigDecimal interest = BigDecimal.ZERO;
        BigDecimal expenses = BigDecimal.ZERO;
        BigDecimal adjustments = BigDecimal.ZERO;
        List<Transaction> window = transactionRepository
                .findByDateBetweenOrderByDateAsc(start.plusDays(1), end);
        for (Transaction transaction : window) {
            BigDecimal converted = exchangeRateService.convert(
                    transaction.getAmount(), transaction.getCurrency(), currency, transaction.getDate());
            switch (transaction.getType()) {
                case INCOME -> {
                    if (transaction.getSource() == TransactionSource.FD_MATURITY) {
                        interest = interest.add(converted);
                    } else {
                        income = income.add(converted);
                    }
                }
                case EXPENSE -> expenses = expenses.subtract(converted);
                case ADJUSTMENT -> adjustments = adjustments.add(converted);
                default -> {
                }
            }
        }

        BigDecimal newAccounts = BigDecimal.ZERO;
        for (Account account : accounts) {
            LocalDate opened = account.getOpeningDate();
            if (opened != null && opened.isAfter(start) && !opened.isAfter(end)) {
                BigDecimal balance = account.getOpeningBalance() == null
                        ? BigDecimal.ZERO : account.getOpeningBalance();
                newAccounts = newAccounts.add(exchangeRateService.convert(
                        balance, account.getCurrency(), currency, opened));
            }
        }

        BigDecimal moneyMarket = BigDecimal.ZERO;
        for (Account account : accounts) {
            if (account.getType() != AccountType.MONEY_MARKET || account.getInterest() == null) {
                continue;
            }
            BigDecimal delta = accruedMoneyMarketInterest(account, end)
                    .subtract(accruedMoneyMarketInterest(account, start));
            if (delta.signum() != 0) {
                moneyMarket = moneyMarket.add(exchangeRateService.convert(
                        delta, account.getCurrency(), currency, end));
            }
        }

        BigDecimal fx = closing.subtract(opening)
                .subtract(income)
                .subtract(interest)
                .subtract(expenses)
                .subtract(adjustments)
                .subtract(newAccounts)
                .subtract(moneyMarket);

        return new NetWorthAttribution(currency, start, end,
                AccountService.scaleMoney(opening), AccountService.scaleMoney(closing),
                List.of(
                        new AttributionComponent("opening", "Opening net worth",
                                AccountService.scaleMoney(opening), "total"),
                        new AttributionComponent("income", "Income",
                                AccountService.scaleMoney(income), "positive"),
                        new AttributionComponent("interest", "Interest",
                                AccountService.scaleMoney(interest), "positive"),
                        new AttributionComponent("expenses", "Expenses",
                                AccountService.scaleMoney(expenses), "negative"),
                        new AttributionComponent("moneyMarket", "Money-market accrual",
                                AccountService.scaleMoney(moneyMarket), "positive"),
                        new AttributionComponent("adjustments", "Adjustments",
                                AccountService.scaleMoney(adjustments), "signed"),
                        new AttributionComponent("newAccounts", "New accounts",
                                AccountService.scaleMoney(newAccounts), "positive"),
                        new AttributionComponent("fx", "FX and other",
                                AccountService.scaleMoney(fx), "signed"),
                        new AttributionComponent("closing", "Closing net worth",
                                AccountService.scaleMoney(closing), "total")
                ));
    }

    private BigDecimal netWorthOn(List<Account> accounts, Map<String, AccountLedger> ledgers,
                                  List<ExchangeRate> rates, CurrencyCode currency, LocalDate date) {
        Map<CurrencyCode, BigDecimal> usdRates = usdRatesAt(rates, date);
        List<AccountBalance> balances = new ArrayList<>();
        for (Account account : accounts) {
            BigDecimal balance = ledgers.get(account.getId()).balanceAt(date);
            if (balance.signum() != 0) {
                balances.add(new AccountBalance(account.getCurrency(), balance));
            }
        }
        return netWorthAt(balances, currency, usdRates, date);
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
