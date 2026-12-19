package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AuditAction;
import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.RecurrenceCadence;
import com.thinesh.domain.RecurringTemplate;
import com.thinesh.domain.Transaction;
import com.thinesh.domain.TransactionSource;
import com.thinesh.domain.TransactionType;
import com.thinesh.math.RecurringPlanner;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.RecurringTemplateRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Requests.RecurringTemplateRequest;
import com.thinesh.web.dto.Responses.ProjectionRow;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

@Service
public class RecurringService {

    private static final Logger log = LoggerFactory.getLogger(RecurringService.class);

    private final RecurringTemplateRepository templateRepository;
    private final AccountRepository accountRepository;
    private final CategoryService categoryService;
    private final TransactionRepository transactionRepository;
    private final AuditService auditService;
    private final Clock clock;

    public RecurringService(RecurringTemplateRepository templateRepository, AccountRepository accountRepository,
                            CategoryService categoryService, TransactionRepository transactionRepository,
                            AuditService auditService, Clock clock) {
        this.templateRepository = templateRepository;
        this.accountRepository = accountRepository;
        this.categoryService = categoryService;
        this.transactionRepository = transactionRepository;
        this.auditService = auditService;
        this.clock = clock;
    }

    public List<RecurringTemplate> list() {
        return templateRepository.findAllByOrderByStartDateAsc();
    }

    public RecurringTemplate get(String id) {
        return templateRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Recurring template not found: " + id));
    }

    public RecurringTemplate create(RecurringTemplateRequest request) {
        RecurringTemplate template = build(UUID.randomUUID().toString(), request);
        RecurringTemplate saved = templateRepository.save(template);
        auditService.record(AuditEntityType.TEMPLATE, saved.getId(), AuditAction.CREATE,
                List.of(AuditService.change("name", null, saved.getName()),
                        AuditService.change("type", null, saved.getType()),
                        AuditService.change("amount", null, saved.getAmount())));
        return saved;
    }

    public RecurringTemplate update(String id, RecurringTemplateRequest request) {
        RecurringTemplate existing = get(id);
        RecurringTemplate updated = build(id, request);
        RecurringTemplate saved = templateRepository.save(updated);
        auditService.record(AuditEntityType.TEMPLATE, id, AuditAction.UPDATE,
                List.of(AuditService.change("name", existing.getName(), saved.getName()),
                        AuditService.change("amount", existing.getAmount(), saved.getAmount()),
                        AuditService.change("active", existing.isActive(), saved.isActive())));
        return saved;
    }

    public void delete(String id) {
        RecurringTemplate existing = get(id);
        auditService.record(AuditEntityType.TEMPLATE, id, AuditAction.DELETE,
                List.of(AuditService.change("name", existing.getName(), null)));
        templateRepository.deleteById(id);
    }

    /** Materializes every due period through today in the business time zone. */
    public int generateNow() {
        return generate(LocalDate.now(clock));
    }

    /** Materializes every due period on or before {@code asOf}. Idempotent. */
    public int generate(LocalDate asOf) {
        int created = 0;
        for (RecurringTemplate template : templateRepository.findByActiveTrueOrderByStartDateAsc()) {
            Optional<Account> accountOptional = accountRepository.findById(template.getAccountId());
            if (accountOptional.isEmpty()) {
                log.warn("Skipping recurring template {}: account {} is missing",
                        template.getId(), template.getAccountId());
                continue;
            }
            Account account = accountOptional.get();
            for (LocalDate due : RecurringPlanner.dueDates(template, asOf)) {
                String periodKey = due.toString();
                if (transactionRepository.existsByRecurringTemplateIdAndPeriodKey(template.getId(), periodKey)) {
                    continue;
                }
                BigDecimal amount = AccountService.scaleMoney(template.getAmount());
                BigDecimal toAmount = template.getType() == TransactionType.TRANSFER ? amount : null;
                Transaction transaction = new Transaction(UUID.randomUUID().toString(), due,
                        template.getType(), TransactionSource.RECURRING, template.getAccountId(), amount,
                        account.getCurrency(), template.getToAccountId(), toAmount, null,
                        template.getCategoryId(), null, null, null, template.getId(), periodKey,
                        null, template.getName(), List.of());
                try {
                    transactionRepository.save(transaction);
                    created++;
                } catch (DuplicateKeyException exception) {
                    log.debug("Recurring period {} already materialized for template {}",
                            periodKey, template.getId());
                }
            }
        }
        if (created > 0) {
            log.info("Materialized {} recurring transactions through {}", created, asOf);
        }
        return created;
    }

    /** Future occurrences that are not materialized yet, for chart projection. */
    public List<ProjectionRow> projection(LocalDate from, LocalDate to) {
        LocalDate today = LocalDate.now(clock);
        LocalDate start = from != null ? from : today.plusDays(1);
        LocalDate end = to != null ? to : today.plusMonths(3);
        if (end.isBefore(start)) {
            throw ApiException.badRequest("Projection end must be on or after start");
        }
        Map<String, Account> accounts = accountRepository.findAll().stream()
                .collect(Collectors.toMap(Account::getId, Function.identity()));
        List<ProjectionRow> rows = new ArrayList<>();
        for (RecurringTemplate template : templateRepository.findByActiveTrueOrderByStartDateAsc()) {
            Account account = accounts.get(template.getAccountId());
            if (account == null) {
                continue;
            }
            for (LocalDate due : RecurringPlanner.dueDates(template, end)) {
                if (due.isBefore(start)) {
                    continue;
                }
                if (transactionRepository.existsByRecurringTemplateIdAndPeriodKey(
                        template.getId(), due.toString())) {
                    continue;
                }
                rows.add(new ProjectionRow(due, template.getId(), template.getName(), template.getType(),
                        AccountService.scaleMoney(template.getAmount()), account.getCurrency(),
                        template.getAccountId(), template.getCategoryId(), template.getToAccountId()));
            }
        }
        rows.sort(Comparator.comparing(ProjectionRow::date).thenComparing(ProjectionRow::templateId));
        return rows;
    }

    private RecurringTemplate build(String id, RecurringTemplateRequest request) {
        Account account = accountRepository.findById(request.accountId())
                .orElseThrow(() -> ApiException.badRequest("Account not found: " + request.accountId()));
        AccountService.requireTransactable(account);
        if (request.type() == TransactionType.ADJUSTMENT) {
            throw ApiException.badRequest("Recurring adjustments are not supported");
        }
        if (request.endDate() != null && request.endDate().isBefore(request.startDate())) {
            throw ApiException.badRequest("Template endDate must be on or after startDate");
        }
        int interval = resolveInterval(request.cadence(), request.intervalMonths());
        int dayOfMonth = request.dayOfMonth() != null ? request.dayOfMonth() : request.startDate().getDayOfMonth();

        String toAccountId = null;
        String categoryId = null;
        if (request.type() == TransactionType.TRANSFER) {
            if (AccountService.trimToNull(request.toAccountId()) == null) {
                throw ApiException.badRequest("Recurring transfers require a counter account");
            }
            if (request.toAccountId().equals(account.getId())) {
                throw ApiException.badRequest("Transfer accounts must differ");
            }
            Account target = accountRepository.findById(request.toAccountId())
                    .orElseThrow(() -> ApiException.badRequest("Counter account not found"));
            AccountService.requireTransactable(target);
            if (!target.getCurrency().equals(account.getCurrency())) {
                throw ApiException.badRequest(
                        "Recurring transfers must share a currency; use manual transfers for FX moves");
            }
            toAccountId = target.getId();
            if (request.categoryId() != null) {
                throw ApiException.badRequest("Transfers do not use categories");
            }
        } else {
            if (request.toAccountId() != null) {
                throw ApiException.badRequest("Only transfers have a counter account");
            }
            if (AccountService.trimToNull(request.categoryId()) == null) {
                throw ApiException.badRequest("Income and expense require a category");
            }
            CategoryKind requiredKind = request.type() == TransactionType.INCOME
                    ? CategoryKind.INCOME : CategoryKind.EXPENSE;
            categoryService.requireKind(request.categoryId(), requiredKind);
            categoryId = request.categoryId();
        }

        RecurringTemplate template = new RecurringTemplate();
        template.setId(id);
        template.setName(request.name().trim());
        template.setType(request.type());
        template.setAccountId(account.getId());
        template.setToAccountId(toAccountId);
        template.setAmount(AccountService.scaleMoney(request.amount()));
        template.setCategoryId(categoryId);
        template.setCadence(request.cadence());
        template.setIntervalMonths(interval);
        template.setStartDate(request.startDate());
        template.setEndDate(request.endDate());
        template.setDayOfMonth(dayOfMonth);
        template.setActive(request.active() == null || request.active());
        return template;
    }

    private static int resolveInterval(RecurrenceCadence cadence, Integer intervalMonths) {
        return switch (cadence) {
            case MONTHLY -> 1;
            case QUARTERLY -> 3;
            case YEARLY -> 12;
            case EVERY_N_MONTHS -> {
                if (intervalMonths == null || intervalMonths < 1) {
                    throw ApiException.badRequest("EVERY_N_MONTHS requires intervalMonths >= 1");
                }
                yield intervalMonths;
            }
        };
    }
}
