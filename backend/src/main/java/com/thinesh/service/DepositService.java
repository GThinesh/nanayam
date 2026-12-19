package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.AuditAction;
import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.DepositTerms;
import com.thinesh.domain.Transaction;
import com.thinesh.domain.TransactionSource;
import com.thinesh.domain.TransactionType;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.TransactionRepository;
import com.mongodb.client.result.UpdateResult;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

/**
 * Matures fixed deposits once. The atomic write of {@code maturityTransactionId}
 * is the single guard; the payout transactions use deterministic ids so a retry
 * after a crash cannot duplicate them.
 */
@Service
public class DepositService {

    private static final Logger log = LoggerFactory.getLogger(DepositService.class);

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final MongoTemplate mongoTemplate;
    private final CategoryService categoryService;
    private final AuditService auditService;
    private final Clock clock;

    public DepositService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                          MongoTemplate mongoTemplate, CategoryService categoryService,
                          AuditService auditService, Clock clock) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.mongoTemplate = mongoTemplate;
        this.categoryService = categoryService;
        this.auditService = auditService;
        this.clock = clock;
    }

    public int matureDue(LocalDate asOf) {
        int matured = 0;
        for (Account deposit : accountRepository.findByTypeAndStatus(AccountType.FIXED_DEPOSIT, AccountStatus.ACTIVE)) {
            DepositTerms terms = deposit.getDeposit();
            if (terms == null || terms.getEndDate() == null || terms.getEndDate().isAfter(asOf)) {
                continue;
            }
            Optional<Account> linkedOptional = accountRepository.findById(terms.getLinkedAccountId());
            if (linkedOptional.isEmpty()) {
                log.error("Fixed deposit {} cannot mature: linked account {} is missing",
                        deposit.getId(), terms.getLinkedAccountId());
                continue;
            }
            Account linked = linkedOptional.get();
            if (linked.getStatus() != AccountStatus.ACTIVE
                    || !linked.getCurrency().equals(deposit.getCurrency())) {
                log.error("Fixed deposit {} cannot mature: linked account {} is inactive or has another currency",
                        deposit.getId(), linked.getId());
                continue;
            }

            String transferId = deterministicId("fd-maturity-transfer:" + deposit.getId());
            String incomeId = deterministicId("fd-maturity-interest:" + deposit.getId());

            // Deterministic ids make payout creation idempotent, so it is safe to write
            // the rows before the atomic claim. A crash cannot leave a claimed deposit
            // without its transactions, because the next run retries them.
            createTransferIfMissing(deposit, linked, transferId);
            createIncomeIfMissing(deposit, linked, incomeId, terms);

            boolean claimed = false;

            if (terms.getMaturityTransactionId() == null) {
                Query query = Query.query(Criteria.where("_id").is(deposit.getId())
                        .and("deposit.maturityTransactionId").is(null));
                Update update = new Update()
                        .set("deposit.maturityTransactionId", transferId)
                        .set("status", AccountStatus.CLOSED)
                        .set("updatedAt", Instant.now(clock));
                UpdateResult result = mongoTemplate.updateFirst(query, update, Account.class);
                if (result.getModifiedCount() != 1) {
                    log.debug("Fixed deposit {} was already claimed by another run", deposit.getId());
                    continue;
                }
                terms.setMaturityTransactionId(transferId);
                deposit.setStatus(AccountStatus.CLOSED);
                claimed = true;
            }

            if (claimed) {
                auditService.record(AuditEntityType.ACCOUNT, deposit.getId(), AuditAction.MATURE,
                        List.of(AuditService.change("maturityTransactionId", null, transferId),
                                AuditService.change("status", AccountStatus.ACTIVE, AccountStatus.CLOSED)));
                matured++;
            }
        }
        if (matured > 0) {
            log.info("Matured {} fixed deposits as of {}", matured, asOf);
        }
        return matured;
    }

    private void createTransferIfMissing(Account deposit, Account linked, String transferId) {
        if (transactionRepository.findById(transferId).isPresent()) {
            return;
        }
        DepositTerms terms = deposit.getDeposit();
        Transaction transfer = new Transaction(transferId, terms.getEndDate(), TransactionType.TRANSFER,
                TransactionSource.FD_MATURITY, deposit.getId(), AccountService.scaleMoney(terms.getPrincipal()),
                deposit.getCurrency(), linked.getId(), AccountService.scaleMoney(terms.getPrincipal()),
                null, null, null, null, null, null, null, deposit.getId(),
                "Fixed deposit principal matured: " + deposit.getName(), List.of());
        transactionRepository.save(transfer);
    }

    private void createIncomeIfMissing(Account deposit, Account linked, String incomeId, DepositTerms terms) {
        if (terms.getNetInterest() == null || terms.getNetInterest().signum() <= 0) {
            return;
        }
        if (transactionRepository.findById(incomeId).isPresent()) {
            return;
        }
        String interestCategoryId = categoryService.findOrCreateInterestCategory();
        Transaction income = new Transaction(incomeId, terms.getEndDate(), TransactionType.INCOME,
                TransactionSource.FD_MATURITY, linked.getId(), AccountService.scaleMoney(terms.getNetInterest()),
                linked.getCurrency(), null, null, null, interestCategoryId, null, null, null,
                null, null, deposit.getId(), "Fixed deposit net interest: " + deposit.getName(), List.of());
        transactionRepository.save(income);
    }

    private static String deterministicId(String key) {
        return UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8)).toString();
    }
}
