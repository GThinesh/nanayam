package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AuditAction;
import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.Transaction;
import com.thinesh.domain.TransactionSource;
import com.thinesh.domain.TransactionType;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Requests.TransactionRequest;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;

@Service
public class TransactionService {

    private static final int RATE_SCALE = 8;

    private final TransactionRepository transactionRepository;
    private final AccountRepository accountRepository;
    private final CategoryService categoryService;
    private final AuditService auditService;
    private final Clock clock;

    public TransactionService(TransactionRepository transactionRepository, AccountRepository accountRepository,
                              CategoryService categoryService, AuditService auditService, Clock clock) {
        this.transactionRepository = transactionRepository;
        this.accountRepository = accountRepository;
        this.categoryService = categoryService;
        this.auditService = auditService;
        this.clock = clock;
    }

    public Transaction create(TransactionRequest request) {
        Transaction transaction = build(UUID.randomUUID().toString(), request,
                TransactionSource.MANUAL, null, null, null);
        Transaction saved = transactionRepository.save(transaction);
        auditService.record(AuditEntityType.TRANSACTION, saved.getId(), AuditAction.CREATE,
                List.of(AuditService.change("date", null, saved.getDate()),
                        AuditService.change("type", null, saved.getType()),
                        AuditService.change("amount", null, saved.getAmount()),
                        AuditService.change("accountId", null, saved.getAccountId())));
        return saved;
    }

    public Transaction update(String id, TransactionRequest request) {
        Transaction existing = get(id);
        if (existing.getSource() != TransactionSource.MANUAL) {
            throw ApiException.conflict("Generated transactions are immutable; post an adjustment instead");
        }
        Transaction rebuilt = build(id, request, TransactionSource.MANUAL, null, null, null);
        Transaction saved = transactionRepository.save(rebuilt);
        auditService.record(AuditEntityType.TRANSACTION, id, AuditAction.UPDATE,
                List.of(AuditService.change("date", existing.getDate(), saved.getDate()),
                        AuditService.change("type", existing.getType(), saved.getType()),
                        AuditService.change("amount", existing.getAmount(), saved.getAmount()),
                        AuditService.change("accountId", existing.getAccountId(), saved.getAccountId())));
        return saved;
    }

    public void delete(String id) {
        Transaction existing = get(id);
        if (existing.getSource() != TransactionSource.MANUAL) {
            throw ApiException.conflict("Generated transactions are immutable; post an adjustment instead");
        }
        auditService.record(AuditEntityType.TRANSACTION, id, AuditAction.DELETE,
                List.of(AuditService.change("date", existing.getDate(), null),
                        AuditService.change("amount", existing.getAmount(), null)));
        transactionRepository.deleteById(id);
    }

    public Transaction get(String id) {
        return transactionRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Transaction not found: " + id));
    }

    public List<Transaction> list(LocalDate from, LocalDate to, String accountId, TransactionType type,
                                  String categoryId, String query, Integer limit) {
        List<Transaction> transactions;
        if (from != null && to != null) {
            transactions = transactionRepository.findByDateBetweenOrderByDateDesc(from, to);
        } else if (to != null) {
            transactions = transactionRepository.findByDateLessThanEqualOrderByDateDesc(to);
        } else if (from != null) {
            transactions = transactionRepository.findAllByOrderByDateDesc().stream()
                    .filter(transaction -> !transaction.getDate().isBefore(from))
                    .toList();
        } else {
            transactions = transactionRepository.findAllByOrderByDateDesc();
        }

        Stream<Transaction> stream = transactions.stream()
                .filter(transaction -> accountId == null
                        || accountId.equals(transaction.getAccountId())
                        || accountId.equals(transaction.getToAccountId()))
                .filter(transaction -> type == null || transaction.getType() == type)
                .filter(transaction -> categoryId == null || categoryId.equals(transaction.getCategoryId()));
        if (query != null && !query.isBlank()) {
            String needle = query.trim().toLowerCase();
            stream = stream.filter(transaction -> transaction.getDescription() != null
                    && transaction.getDescription().toLowerCase().contains(needle));
        }
        int cap = limit == null ? 500 : Math.max(1, Math.min(limit, 5000));
        return stream.limit(cap).toList();
    }

    private Transaction build(String id, TransactionRequest request, TransactionSource source,
                              String templateId, String periodKey, String fdAccountId) {
        Account account = accountRepository.findById(request.accountId())
                .orElseThrow(() -> ApiException.badRequest("Account not found: " + request.accountId()));
        AccountService.requireTransactable(account);
        TransactionType type = request.type();
        BigDecimal amount = request.amount();
        if (type == TransactionType.ADJUSTMENT) {
            if (amount == null || amount.signum() == 0) {
                throw ApiException.badRequest("Adjustment amount must be signed and non-zero");
            }
            if (AccountService.trimToNull(request.description()) == null) {
                throw ApiException.badRequest("Adjustments require a note");
            }
        } else if (amount == null || amount.signum() <= 0) {
            throw ApiException.badRequest("Amount must be greater than zero");
        }
        amount = AccountService.scaleMoney(amount);

        String toAccountId = null;
        BigDecimal toAmount = null;
        BigDecimal impliedRate = null;
        String categoryId = null;

        if (type == TransactionType.TRANSFER) {
            if (AccountService.trimToNull(request.toAccountId()) == null) {
                throw ApiException.badRequest("Transfers require a counter account");
            }
            if (request.toAccountId().equals(account.getId())) {
                throw ApiException.badRequest("Transfer accounts must differ");
            }
            Account target = accountRepository.findById(request.toAccountId())
                    .orElseThrow(() -> ApiException.badRequest("Counter account not found: " + request.toAccountId()));
            AccountService.requireTransactable(target);
            toAccountId = target.getId();
            if (target.getCurrency().equals(account.getCurrency())) {
                if (request.toAmount() != null
                        && AccountService.scaleMoney(request.toAmount()).compareTo(amount) != 0) {
                    throw ApiException.badRequest("Same-currency transfers require toAmount = amount");
                }
                toAmount = amount;
            } else {
                if (request.toAmount() == null || request.toAmount().signum() <= 0) {
                    throw ApiException.badRequest("Cross-currency transfers require toAmount > 0");
                }
                toAmount = AccountService.scaleMoney(request.toAmount());
                impliedRate = toAmount.divide(amount, RATE_SCALE, RoundingMode.HALF_UP);
            }
            if (request.categoryId() != null) {
                throw ApiException.badRequest("Transfers do not use categories");
            }
        } else if (type == TransactionType.ADJUSTMENT) {
            if (request.toAccountId() != null || request.toAmount() != null) {
                throw ApiException.badRequest("Adjustments target a single account");
            }
            if (request.categoryId() != null) {
                throw ApiException.badRequest("Adjustments do not use categories");
            }
        } else {
            if (request.toAccountId() != null || request.toAmount() != null) {
                throw ApiException.badRequest("Only transfers have a counter account");
            }
            if (AccountService.trimToNull(request.categoryId()) == null) {
                throw ApiException.badRequest("Income and expense require a category");
            }
            CategoryKind requiredKind = type == TransactionType.INCOME ? CategoryKind.INCOME : CategoryKind.EXPENSE;
            categoryService.requireKind(request.categoryId(), requiredKind);
            categoryId = request.categoryId();
        }

        BigDecimal originalAmount = null;
        String originalCurrency = null;
        BigDecimal originalRate = null;
        if (request.originalAmount() != null || request.originalCurrency() != null
                || request.originalRate() != null) {
            if (request.originalAmount() == null || request.originalAmount().signum() <= 0) {
                throw ApiException.badRequest("originalAmount must be greater than zero");
            }
            if (request.originalCurrency() == null) {
                throw ApiException.badRequest("originalCurrency is required with originalAmount");
            }
            String requestedOriginal = CurrencyCode.normalize(request.originalCurrency());
            if (!CurrencyCode.isValid(requestedOriginal)) {
                throw ApiException.badRequest("originalCurrency must be a three-letter currency code");
            }
            if (requestedOriginal.equals(account.getCurrency())) {
                throw ApiException.badRequest("originalCurrency must differ from the account currency");
            }
            originalAmount = AccountService.scaleMoney(request.originalAmount());
            originalCurrency = requestedOriginal;
            originalRate = request.originalRate() != null
                    ? request.originalRate().setScale(RATE_SCALE, RoundingMode.HALF_UP)
                    : amount.divide(originalAmount, RATE_SCALE, RoundingMode.HALF_UP);
        }

        List<String> tags = request.tags() == null ? List.of() : request.tags().stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(tag -> !tag.isEmpty())
                .toList();

        return new Transaction(id, request.date(), type, source, account.getId(), amount,
                account.getCurrency(), toAccountId, toAmount, impliedRate, categoryId,
                originalAmount, originalCurrency, originalRate, templateId, periodKey, fdAccountId,
                AccountService.trimToNull(request.description()), tags);
    }
}
