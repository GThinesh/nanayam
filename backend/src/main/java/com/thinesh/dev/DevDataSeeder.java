package com.thinesh.dev;

import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.RecurrenceCadence;
import com.thinesh.domain.TransactionType;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.service.AccountService;
import com.thinesh.service.AuthService;
import com.thinesh.service.CategoryService;
import com.thinesh.service.DepositService;
import com.thinesh.service.ExchangeRateService;
import com.thinesh.service.OrganisationService;
import com.thinesh.service.RecurringService;
import com.thinesh.service.TransactionService;
import com.thinesh.web.dto.Requests.AccountRequest;
import com.thinesh.web.dto.Requests.CategoryRequest;
import com.thinesh.web.dto.Requests.DepositRequest;
import com.thinesh.web.dto.Requests.InterestRequest;
import com.thinesh.web.dto.Requests.OrganisationRequest;
import com.thinesh.web.dto.Requests.RecurringTemplateRequest;
import com.thinesh.web.dto.Requests.TransactionRequest;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Seeds a full demo vault when the {@code dev} profile is active and the
 * database has no accounts yet. Runs before {@code StartupCatchUp} so the
 * startup jobs see a populated vault. Deterministic relative to today.
 */
@Component
@Profile("dev")
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DevDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);
    private static final int HISTORY_MONTHS = 6;

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final AuthService authService;
    private final CategoryService categoryService;
    private final OrganisationService organisationService;
    private final AccountService accountService;
    private final TransactionService transactionService;
    private final RecurringService recurringService;
    private final DepositService depositService;
    private final ExchangeRateService exchangeRateService;
    private final Clock clock;
    private final String seedPassword;

    public DevDataSeeder(AccountRepository accountRepository, TransactionRepository transactionRepository,
                         AuthService authService, CategoryService categoryService,
                         OrganisationService organisationService, AccountService accountService,
                         TransactionService transactionService, RecurringService recurringService,
                         DepositService depositService, ExchangeRateService exchangeRateService,
                         Clock clock, @Value("${app.dev.seed-password:nanayam-dev}") String seedPassword) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.authService = authService;
        this.categoryService = categoryService;
        this.organisationService = organisationService;
        this.accountService = accountService;
        this.transactionService = transactionService;
        this.recurringService = recurringService;
        this.depositService = depositService;
        this.exchangeRateService = exchangeRateService;
        this.clock = clock;
        this.seedPassword = seedPassword;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (accountRepository.count() > 0) {
            log.info("Dev seed skipped: accounts already exist");
            return;
        }
        LocalDate today = LocalDate.now(clock);
        log.info("Seeding dev vault for {}", today);

        if (!authService.status().setupComplete()) {
            authService.setup(seedPassword);
            log.info("Dev password configured from app.dev.seed-password");
        }
        categoryService.seedDefaults();

        Map<String, String> orgs = seedOrganisations();
        Map<String, String> accounts = seedAccounts(today, orgs);
        Map<String, String> categories = seedCategories();
        seedRates(today);
        seedManualTransactions(today, accounts, categories);
        seedRecurringTemplates(today, accounts, categories);

        depositService.matureDue(today);
        recurringService.generate(today);
        log.info("Dev vault seeded: {} accounts, {} transactions",
                accountRepository.count(), transactionRepository.count());
    }

    private Map<String, String> seedOrganisations() {
        Map<String, String> orgs = new LinkedHashMap<>();
        orgs.put("Swedbank", organisationService.create(
                new OrganisationRequest("Swedbank", "SE", false)).getId());
        orgs.put("Nordea", organisationService.create(
                new OrganisationRequest("Nordea", "SE", false)).getId());
        orgs.put("Commercial Bank", organisationService.create(
                new OrganisationRequest("Commercial Bank", "LK", false)).getId());
        orgs.put("Wise", organisationService.create(
                new OrganisationRequest("Wise", "GB", false)).getId());
        orgs.put("Wallet", organisationService.create(
                new OrganisationRequest("Wallet", "", false)).getId());
        orgs.put("SEB", organisationService.create(
                new OrganisationRequest("SEB", "SE", false)).getId());
        return orgs;
    }

    private Map<String, String> seedAccounts(LocalDate today, Map<String, String> orgs) {
        Map<String, String> accounts = new LinkedHashMap<>();
        LocalDate opened = today.minusMonths(18);

        accounts.put("everyday", accountService.create(new AccountRequest(
                "Swedbank Everyday", orgs.get("Swedbank"), AccountType.CHECKING, CurrencyCode.SEK,
                money(30000), opened, AccountStatus.ACTIVE, null, null,
                "Day-to-day card and salary account.")).getId());
        accounts.put("savings", accountService.create(new AccountRequest(
                "Swedbank Savings", orgs.get("Swedbank"), AccountType.SAVINGS, CurrencyCode.SEK,
                money(50000), opened, AccountStatus.ACTIVE, null, null,
                "Emergency fund.")).getId());
        accounts.put("moneyMarket", accountService.create(new AccountRequest(
                "Nordea Money Market", orgs.get("Nordea"), AccountType.MONEY_MARKET, CurrencyCode.SEK,
                money(120000), today.minusMonths(10), AccountStatus.ACTIVE, null,
                new InterestRequest(today.minusMonths(10), new BigDecimal("0.0325"),
                        new BigDecimal("0.30")),
                "Open-ended reserve with daily accrual.")).getId());
        accounts.put("commercial", accountService.create(new AccountRequest(
                "Commercial Bank Savings", orgs.get("Commercial Bank"), AccountType.SAVINGS,
                CurrencyCode.LKR, money(150000), opened, AccountStatus.ACTIVE, null, null,
                "LKR household account.")).getId());
        accounts.put("wise", accountService.create(new AccountRequest(
                "Wise USD", orgs.get("Wise"), AccountType.SAVINGS, CurrencyCode.USD,
                money(800), opened, AccountStatus.ACTIVE, null, null,
                "USD card and subscriptions.")).getId());
        accounts.put("cash", accountService.create(new AccountRequest(
                "Cash", orgs.get("Wallet"), AccountType.CHECKING, CurrencyCode.SEK,
                money(1500), opened, AccountStatus.ACTIVE, null, null,
                "Physical cash.")).getId());
        accounts.put("fixedDeposit", accountService.create(new AccountRequest(
                "Commercial Bank Fixed Deposit", orgs.get("Commercial Bank"), AccountType.FIXED_DEPOSIT,
                CurrencyCode.LKR, money(1250000), today.minusMonths(4), AccountStatus.ACTIVE,
                new DepositRequest(today.minusMonths(4), today.plusMonths(8), money(96000),
                        new BigDecimal("0.05"), accounts.get("commercial"), null),
                null, "12-month deposit, active.")).getId());
        accounts.put("maturedDeposit", accountService.create(new AccountRequest(
                "Swedbank 12-month Deposit", orgs.get("Swedbank"), AccountType.FIXED_DEPOSIT,
                CurrencyCode.SEK, money(100000), today.minusMonths(15), AccountStatus.ACTIVE,
                new DepositRequest(today.minusMonths(15), today.minusMonths(3), money(10500),
                        new BigDecimal("0.25"), accounts.get("savings"), null),
                null, "Matured deposit, pays out to Swedbank Savings.")).getId());
        accounts.put("closed", accountService.create(new AccountRequest(
                "Old SEB Account", orgs.get("SEB"), AccountType.CHECKING, CurrencyCode.SEK,
                money(5000), today.minusYears(2), AccountStatus.CLOSED, null, null,
                "Closed account kept for history.")).getId());
        return accounts;
    }

    private Map<String, String> seedCategories() {
        Map<String, String> categories = new HashMap<>();
        for (var category : categoryService.list(true)) {
            if (category.getParentId() == null) {
                categories.putIfAbsent(category.getName(), category.getId());
            }
        }
        child(categories, "Housing", "Rent", CategoryKind.EXPENSE);
        child(categories, "Groceries", "Supermarket", CategoryKind.EXPENSE);
        child(categories, "Transport", "Public transport", CategoryKind.EXPENSE);
        child(categories, "Dining", "Restaurants", CategoryKind.EXPENSE);
        child(categories, "Utilities", "Electricity", CategoryKind.EXPENSE);
        child(categories, "Utilities", "Internet", CategoryKind.EXPENSE);
        child(categories, "Shopping", "Clothing", CategoryKind.EXPENSE);
        child(categories, "Entertainment", "Streaming", CategoryKind.EXPENSE);
        child(categories, "Health", "Gym", CategoryKind.EXPENSE);
        String freelance = categoryService.create(new CategoryRequest(
                "Freelance", CategoryKind.INCOME, null, false, null)).getId();
        categories.put("Freelance", freelance);
        String crypto = categoryService.create(new CategoryRequest(
                "Crypto", CategoryKind.EXPENSE, categories.get("Other"), false, null)).getId();
        categoryService.archive(crypto);
        return categories;
    }

    private void child(Map<String, String> categories, String parent, String name, CategoryKind kind) {
        String id = categoryService.create(new CategoryRequest(
                name, kind, categories.get(parent), false, null)).getId();
        categories.put(name, id);
    }

    private void seedRates(LocalDate today) {
        LocalDate start = today.minusYears(2);
        long days = ChronoUnit.DAYS.between(start, today);
        for (long index = 0; index <= days; index++) {
            LocalDate date = start.plusDays(index);
            BigDecimal sek = BigDecimal.valueOf(10.35 + 0.22 * Math.sin(index / 45.0))
                    .setScale(4, RoundingMode.HALF_UP);
            BigDecimal lkr = BigDecimal.valueOf(332.9 + 7.5 * Math.sin(index / 60.0))
                    .setScale(4, RoundingMode.HALF_UP);
            exchangeRateService.manualOverride(date, sek, lkr);
        }
    }

    private void seedManualTransactions(LocalDate today, Map<String, String> accounts,
                                        Map<String, String> categories) {
        String everyday = accounts.get("everyday");
        String commercial = accounts.get("commercial");
        String wise = accounts.get("wise");
        String cash = accounts.get("cash");
        String[] grocers = {"ICA Nära", "Coop Konsum", "Willys", "Hemköp"};

        for (int monthsAgo = 0; monthsAgo < HISTORY_MONTHS; monthsAgo++) {
            final int offset = monthsAgo;
            double drift = 1.0 + monthsAgo * 0.04;

            for (int visit = 0; visit < 4; visit++) {
                LocalDate when = past(today, offset, 3 + visit * 7);
                if (when != null) {
                    double amount = (320 + visit * 70 + offset * 19) * drift;
                    expense(when, everyday, categories.get("Supermarket"), amount,
                            grocers[(offset + visit) % grocers.length],
                            visit == 0 ? List.of("weekly", "food") : null);
                }
            }

            addPast(today, offset, 4, when -> expense(when, everyday,
                    categories.get("Restaurants"), 240 + offset * 25, "Lunch out", null));
            addPast(today, offset, 18, when -> expense(when, everyday,
                    categories.get("Restaurants"), 410 + offset * 30, "Dinner with friends", null));
            addPast(today, offset, 7, when -> expense(when, everyday,
                    categories.get("Public transport"), 650, "SL monthly card", List.of("commute")));
            addPast(today, offset, 14, when -> expense(when, everyday,
                    categories.get("Electricity"), 620 + offset * 55 + (offset % 2) * 180,
                    "Electricity bill", List.of("home")));
            addPast(today, offset, 9, when -> expense(when, everyday,
                    categories.get("Health"), 180 + offset * 12, "Pharmacy", null));

            addPast(today, offset, 6, when -> foreignExpense(when, everyday,
                    categories.get("Streaming"), 115.0, 10.0, 11.5,
                    "GitHub Copilot", List.of("subscription")));
            addPast(today, offset, 21, when -> expense(when, wise,
                    categories.get("Other"), 20, "OpenAI API", List.of("subscription")));
            addPast(today, offset, 11, when -> expense(when, wise,
                    categories.get("Entertainment"), 15, "Cloud storage", null));

            addPast(today, offset, 8, when -> expense(when, commercial,
                    categories.get("Supermarket"), 16500 + offset * 900, "Keells Super", null));
            addPast(today, offset, 13, when -> expense(when, commercial,
                    categories.get("Electricity"), 9200 + offset * 350, "Ceylon Electricity Board", null));
            addPast(today, offset, 22, when -> expense(when, commercial,
                    categories.get("Public transport"), 5200, "PickMe rides", null));
        }

        addPast(today, 5, 16, when -> expense(when, everyday, categories.get("Clothing"), 890,
                "Winter jacket", null));
        addPast(today, 3, 20, when -> expense(when, everyday, categories.get("Clothing"), 540,
                "Running shoes", null));
        addPast(today, 1, 11, when -> expense(when, everyday, categories.get("Shopping"), 760,
                "Kitchen utensils", null));
        addPast(today, 4, 9, when -> expense(when, everyday, categories.get("Travel"), 2350,
                "Train ticket to Gothenburg", List.of("trip")));
        addPast(today, 2, 27, when -> expense(when, everyday, categories.get("Fees"), 65,
                "Card annual fee", null));

        addPast(today, 4, 12, when -> income(when, everyday, categories.get("Freelance"), 7200,
                "Freelance design invoice", List.of("invoice")));
        addPast(today, 2, 12, when -> income(when, everyday, categories.get("Freelance"), 6500,
                "Freelance design invoice", List.of("invoice")));
        addPast(today, 3, 28, when -> income(when, accounts.get("savings"),
                categories.get("Interest"), 48.25, "Savings interest", null));

        addPast(today, 5, 27, when -> crossTransfer(when, everyday, wise, 1035, 100,
                "Top up Wise"));
        addPast(today, 3, 27, when -> crossTransfer(when, everyday, wise, 1050, 100,
                "Top up Wise"));
        addPast(today, 1, 27, when -> crossTransfer(when, everyday, wise, 1040, 100,
                "Top up Wise"));
        addPast(today, 4, 16, when -> crossTransfer(when, everyday, commercial, 1500, 50000,
                "Send money to LKR account"));
        addPast(today, 2, 16, when -> crossTransfer(when, everyday, commercial, 1500, 49500,
                "Send money to LKR account"));
        addPast(today, 4, 8, when -> transfer(when, everyday, cash, 1000, "ATM withdrawal"));
        addPast(today, 2, 8, when -> transfer(when, everyday, cash, 1000, "ATM withdrawal"));
        addPast(today, 0, 8, when -> transfer(when, everyday, cash, 800, "ATM withdrawal"));

        addPast(today, 2, 14, when -> adjustment(when, everyday, 250,
                "Reconcile card settlement"));
        addPast(today, 1, 6, when -> adjustment(when, cash, -120, "Cash count correction"));
    }

    private void seedRecurringTemplates(LocalDate today, Map<String, String> accounts,
                                        Map<String, String> categories) {
        String everyday = accounts.get("everyday");
        LocalDate salaryStart = monthDay(today, 5, 25);
        LocalDate rentStart = monthDay(today, 5, 1);
        LocalDate streamingStart = monthDay(today, 5, 12);
        LocalDate internetStart = monthDay(today, 6, 20);
        LocalDate savingsStart = monthDay(today, 5, 26);
        LocalDate insuranceStart = monthDay(today, 6, 10);
        LocalDate gymStart = YearMonth.from(today).plusMonths(1).atDay(5);

        recurringService.create(new RecurringTemplateRequest(
                "Monthly salary", TransactionType.INCOME, everyday, null, money(42500),
                categories.get("Salary"), RecurrenceCadence.MONTHLY, null, salaryStart, null,
                25, true));
        recurringService.create(new RecurringTemplateRequest(
                "Apartment rent", TransactionType.EXPENSE, everyday, null, money(9850),
                categories.get("Rent"), RecurrenceCadence.MONTHLY, null, rentStart, null,
                1, true));
        recurringService.create(new RecurringTemplateRequest(
                "Streaming bundle", TransactionType.EXPENSE, everyday, null, money(129),
                categories.get("Streaming"), RecurrenceCadence.MONTHLY, null, streamingStart, null,
                12, true));
        recurringService.create(new RecurringTemplateRequest(
                "Home internet", TransactionType.EXPENSE, everyday, null, money(399),
                categories.get("Internet"), RecurrenceCadence.MONTHLY, null, internetStart, null,
                20, true));
        recurringService.create(new RecurringTemplateRequest(
                "Monthly savings", TransactionType.TRANSFER, everyday, accounts.get("savings"),
                money(5000), null, RecurrenceCadence.MONTHLY, null, savingsStart, null,
                26, true));
        recurringService.create(new RecurringTemplateRequest(
                "Home insurance", TransactionType.EXPENSE, everyday, null, money(1450),
                categories.get("Other"), RecurrenceCadence.QUARTERLY, null, insuranceStart, null,
                10, true));
        recurringService.create(new RecurringTemplateRequest(
                "Gym membership", TransactionType.EXPENSE, everyday, null, money(399),
                categories.get("Gym"), RecurrenceCadence.MONTHLY, null, gymStart, null,
                5, false));
    }

    private void addPast(LocalDate today, int monthsAgo, int day,
                         java.util.function.Consumer<LocalDate> action) {
        LocalDate when = past(today, monthsAgo, day);
        if (when != null) {
            action.accept(when);
        }
    }

    private static LocalDate past(LocalDate today, int monthsAgo, int day) {
        YearMonth month = YearMonth.from(today).minusMonths(monthsAgo);
        LocalDate date = month.atDay(Math.min(day, month.lengthOfMonth()));
        return date.isAfter(today) ? null : date;
    }

    private static LocalDate monthDay(LocalDate today, int monthsAgo, int day) {
        YearMonth month = YearMonth.from(today).minusMonths(monthsAgo);
        return month.atDay(Math.min(day, month.lengthOfMonth()));
    }

    private void expense(LocalDate date, String accountId, String categoryId, double amount,
                         String description, List<String> tags) {
        transactionService.create(new TransactionRequest(date, TransactionType.EXPENSE, accountId,
                money(amount), null, null, categoryId, null, null, null, description, tags));
    }

    private void income(LocalDate date, String accountId, String categoryId, double amount,
                        String description, List<String> tags) {
        transactionService.create(new TransactionRequest(date, TransactionType.INCOME, accountId,
                money(amount), null, null, categoryId, null, null, null, description, tags));
    }

    private void foreignExpense(LocalDate date, String accountId, String categoryId,
                                double amount, double originalAmount, double rate,
                                String description, List<String> tags) {
        transactionService.create(new TransactionRequest(date, TransactionType.EXPENSE, accountId,
                money(amount), null, null, categoryId, money(originalAmount), CurrencyCode.USD,
                BigDecimal.valueOf(rate), description, tags));
    }

    private void transfer(LocalDate date, String fromId, String toId, double amount,
                          String description) {
        transactionService.create(new TransactionRequest(date, TransactionType.TRANSFER, fromId,
                money(amount), toId, null, null, null, null, null, description, null));
    }

    private void crossTransfer(LocalDate date, String fromId, String toId, double amount,
                               double toAmount, String description) {
        transactionService.create(new TransactionRequest(date, TransactionType.TRANSFER, fromId,
                money(amount), toId, money(toAmount), null, null, null, null, description, null));
    }

    private void adjustment(LocalDate date, String accountId, double amount, String description) {
        transactionService.create(new TransactionRequest(date, TransactionType.ADJUSTMENT, accountId,
                money(amount), null, null, null, null, null, null, description, null));
    }

    private static BigDecimal money(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP);
    }
}
