package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.AuditAction;
import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.DepositTerms;
import com.thinesh.domain.InterestTerms;
import com.thinesh.math.DepositMath;
import com.thinesh.math.InterestMath;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.RecurringTemplateRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Requests.AccountRequest;
import com.thinesh.web.dto.Requests.DepositRequest;
import com.thinesh.web.dto.Requests.InterestRequest;
import com.thinesh.web.dto.Responses.Balance;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AccountService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final RecurringTemplateRepository templateRepository;
    private final BalanceService balanceService;
    private final OrganisationService organisationService;
    private final CurrencyService currencyService;
    private final AuditService auditService;
    private final Clock clock;

    public AccountService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                          RecurringTemplateRepository templateRepository, BalanceService balanceService,
                          OrganisationService organisationService, CurrencyService currencyService,
                          AuditService auditService, Clock clock) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.templateRepository = templateRepository;
        this.balanceService = balanceService;
        this.organisationService = organisationService;
        this.currencyService = currencyService;
        this.auditService = auditService;
        this.clock = clock;
    }

    public List<Account> list(AccountStatus status, AccountType type, String currency) {
        String wanted = currency == null ? null : CurrencyCode.normalize(currency);
        Map<String, String> organisationNames = organisationService.nameById();
        return accountRepository.findAll().stream()
                .filter(account -> status == null || account.getStatus() == status)
                .filter(account -> type == null || account.getType() == type)
                .filter(account -> wanted == null || wanted.equals(account.getCurrency()))
                .sorted(Comparator.comparing(Account::getName, Comparator.nullsLast(String::compareToIgnoreCase)))
                .map(account -> withOrganisationName(account, organisationNames))
                .toList();
    }

    public Account get(String id) {
        return withOrganisationName(accountRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Account not found: " + id)));
    }

    public Account create(AccountRequest rawRequest) {
        AccountRequest request = withValidatedCurrency(rawRequest);
        String id = UUID.randomUUID().toString();
        Account account = buildAccount(id, Instant.now(clock), request, null);
        Account saved = accountRepository.save(account);
        auditService.record(AuditEntityType.ACCOUNT, id, AuditAction.CREATE, List.of(
                AuditService.change("name", null, saved.getName()),
                AuditService.change("type", null, saved.getType()),
                AuditService.change("currency", null, saved.getCurrency()),
                AuditService.change("openingBalance", null, saved.getOpeningBalance())));
        return withOrganisationName(saved);
    }

    public Account update(String id, AccountRequest rawRequest) {
        AccountRequest request = withValidatedCurrency(rawRequest);
        Account existing = get(id);
        if (isInterestBearing(existing.getType()) != isInterestBearing(request.type())
                && isReferenced(id)) {
            throw ApiException.conflict(
                    "Interest-bearing accounts cannot change type while transactions or templates reference them");
        }
        boolean matured = existing.getType() == AccountType.FIXED_DEPOSIT
                && existing.getDeposit() != null
                && existing.getDeposit().getMaturityTransactionId() != null;

        Account updated;
        if (matured) {
            updated = updateMatured(existing, request);
        } else {
            AccountRequest effective = withExistingTermsWhenOmitted(existing, request);
            updated = buildAccount(id, existing.getCreatedAt(), effective, existing.getOrganisationId());
        }

        Account saved = accountRepository.save(updated);
        auditService.record(AuditEntityType.ACCOUNT, id, AuditAction.UPDATE, List.of(
                AuditService.change("name", existing.getName(), saved.getName()),
                AuditService.change("type", existing.getType(), saved.getType()),
                AuditService.change("currency", existing.getCurrency(), saved.getCurrency()),
                AuditService.change("openingBalance", existing.getOpeningBalance(), saved.getOpeningBalance()),
                AuditService.change("status", existing.getStatus(), saved.getStatus())));
        return withOrganisationName(saved);
    }

    public void delete(String id) {
        Account existing = get(id);
        if (existing.getType() == AccountType.FIXED_DEPOSIT
                && existing.getDeposit() != null
                && existing.getDeposit().getMaturityTransactionId() != null) {
            throw ApiException.conflict("A matured fixed deposit cannot be deleted");
        }
        if (isReferenced(id)) {
            throw ApiException.conflict("Account is referenced by transactions or recurring templates");
        }
        auditService.record(AuditEntityType.ACCOUNT, id, AuditAction.DELETE, List.of(
                AuditService.change("name", existing.getName(), null)));
        accountRepository.deleteById(id);
    }

    public Balance balance(String id, LocalDate asOf) {
        Account account = get(id);
        LocalDate date = asOf != null ? asOf : LocalDate.now(clock);
        BigDecimal balance = balanceService.balanceAsOf(account, date);
        return new Balance(id, date, account.getCurrency(), balance, balance.signum() < 0);
    }

    private Account updateMatured(Account existing, AccountRequest request) {
        if (request.type() != AccountType.FIXED_DEPOSIT) {
            throw ApiException.conflict("Deposit type is frozen after maturity");
        }
        if (request.currency() != existing.getCurrency()) {
            throw ApiException.conflict("Deposit currency is frozen after maturity");
        }
        if (request.openingBalance().compareTo(existing.getOpeningBalance()) != 0) {
            throw ApiException.conflict("Deposit principal is frozen after maturity");
        }
        if (request.deposit() != null && !sameTerms(request.deposit(), existing.getDeposit())) {
            throw ApiException.conflict("Deposit terms are frozen after maturity");
        }
        return new Account(existing.getId(), request.name().trim(),
                resolveOrganisationId(request.organisationId(), existing.getOrganisationId()),
                AccountType.FIXED_DEPOSIT, existing.getCurrency(), existing.getOpeningBalance(),
                existing.getOpeningDate(),
                request.status() != null ? request.status() : existing.getStatus(),
                copyDeposit(existing.getDeposit()),
                copyInterest(existing.getInterest()),
                request.notes() != null ? trimToNull(request.notes()) : existing.getNotes(),
                existing.getCreatedAt(), Instant.now(clock));
    }

    private AccountRequest withExistingTermsWhenOmitted(Account existing, AccountRequest request) {
        boolean carryDeposit = request.type() == AccountType.FIXED_DEPOSIT && request.deposit() == null
                && existing.getDeposit() != null;
        boolean carryInterest = request.type() == AccountType.MONEY_MARKET && request.interest() == null
                && existing.getInterest() != null;
        if (!carryDeposit && !carryInterest) {
            return request;
        }
        return new AccountRequest(request.name(), request.organisationId(), request.type(), request.currency(),
                request.openingBalance(), request.openingDate(), request.status(),
                carryDeposit ? toDepositRequest(existing.getDeposit()) : request.deposit(),
                carryInterest ? toInterestRequest(existing.getInterest()) : request.interest(),
                request.notes());
    }

    private Account buildAccount(String id, Instant createdAt, AccountRequest request,
                                 String existingOrganisationId) {
        if (request.type() == AccountType.FIXED_DEPOSIT && request.deposit() == null) {
            throw ApiException.badRequest("Fixed deposits require deposit terms");
        }
        if (request.type() != AccountType.FIXED_DEPOSIT && request.deposit() != null) {
            throw ApiException.badRequest("Only fixed deposits may carry deposit terms");
        }
        if (request.type() == AccountType.MONEY_MARKET && request.interest() == null) {
            throw ApiException.badRequest("Money market accounts require interest terms");
        }
        if (request.type() != AccountType.MONEY_MARKET && request.interest() != null) {
            throw ApiException.badRequest("Only money market accounts may carry interest terms");
        }
        BigDecimal openingBalance = scaleMoney(request.openingBalance());
        DepositTerms deposit = request.type() == AccountType.FIXED_DEPOSIT
                ? buildDeposit(id, request, openingBalance)
                : null;
        InterestTerms interest = request.type() == AccountType.MONEY_MARKET
                ? buildInterest(request)
                : null;
        return new Account(id, request.name().trim(),
                resolveOrganisationId(request.organisationId(), existingOrganisationId), request.type(),
                request.currency(), openingBalance, request.openingDate(),
                request.status() != null ? request.status() : AccountStatus.ACTIVE,
                deposit, interest, trimToNull(request.notes()), createdAt, Instant.now(clock));
    }

    private DepositTerms buildDeposit(String accountId, AccountRequest request, BigDecimal principal) {
        DepositRequest terms = request.deposit();
        if (terms.endDate() == null || terms.startDate() == null || !terms.endDate().isAfter(terms.startDate())) {
            throw ApiException.badRequest("Deposit endDate must be after startDate");
        }
        if (terms.grossInterest().signum() < 0) {
            throw ApiException.badRequest("Deposit grossInterest must be zero or positive");
        }
        if (terms.taxRate().signum() < 0 || terms.taxRate().compareTo(BigDecimal.ONE) >= 0) {
            throw ApiException.badRequest("Deposit taxRate must be in [0, 1)");
        }
        Account linked = accountRepository.findById(terms.linkedAccountId())
                .orElseThrow(() -> ApiException.badRequest("Linked account not found: " + terms.linkedAccountId()));
        if (linked.getId().equals(accountId)) {
            throw ApiException.badRequest("A deposit cannot link to itself");
        }
        if (linked.getStatus() != AccountStatus.ACTIVE) {
            throw ApiException.badRequest("Linked account must be active");
        }
        if (!linked.getCurrency().equals(request.currency())) {
            throw ApiException.badRequest("Linked account must use the same currency");
        }

        BigDecimal grossInterest = scaleMoney(terms.grossInterest());
        BigDecimal taxRate = terms.taxRate().setScale(4, RoundingMode.HALF_UP);
        DepositTerms deposit = new DepositTerms();
        deposit.setPrincipal(principal);
        deposit.setStartDate(terms.startDate());
        deposit.setEndDate(terms.endDate());
        deposit.setGrossInterest(grossInterest);
        deposit.setTaxRate(taxRate);
        deposit.setTaxAmount(DepositMath.taxAmount(grossInterest, taxRate));
        deposit.setNetInterest(DepositMath.netInterest(grossInterest, deposit.getTaxAmount()));
        deposit.setImpliedAnnualRate(DepositMath.impliedAnnualRate(principal, grossInterest,
                terms.startDate(), terms.endDate()));
        deposit.setLinkedAccountId(terms.linkedAccountId());
        deposit.setRolloverFromId(trimToNull(terms.rolloverFromId()));
        return deposit;
    }

    private InterestTerms buildInterest(AccountRequest request) {
        InterestRequest terms = request.interest();
        if (terms.startDate() == null) {
            throw ApiException.badRequest("Interest startDate is required");
        }
        if (terms.startDate().isBefore(request.openingDate())) {
            throw ApiException.badRequest("Interest startDate must be on or after openingDate");
        }
        if (terms.annualRate() == null || terms.annualRate().signum() <= 0
                || terms.annualRate().compareTo(BigDecimal.ONE) >= 0) {
            throw ApiException.badRequest("Interest annualRate must be in (0, 1)");
        }
        if (terms.taxRate() == null || terms.taxRate().signum() < 0
                || terms.taxRate().compareTo(BigDecimal.ONE) >= 0) {
            throw ApiException.badRequest("Interest taxRate must be in [0, 1)");
        }
        InterestTerms interest = new InterestTerms();
        interest.setStartDate(terms.startDate());
        interest.setAnnualRate(terms.annualRate().setScale(InterestMath.RATE_SCALE, RoundingMode.HALF_UP));
        interest.setTaxRate(terms.taxRate().setScale(4, RoundingMode.HALF_UP));
        return interest;
    }

    private static boolean sameTerms(DepositRequest request, DepositTerms existing) {
        return request.startDate().equals(existing.getStartDate())
                && request.endDate().equals(existing.getEndDate())
                && scaleMoney(request.grossInterest()).compareTo(existing.getGrossInterest()) == 0
                && request.taxRate().compareTo(existing.getTaxRate()) == 0
                && request.linkedAccountId().equals(existing.getLinkedAccountId())
                && java.util.Objects.equals(trimToNull(request.rolloverFromId()), existing.getRolloverFromId());
    }

    private static DepositRequest toDepositRequest(DepositTerms terms) {
        return new DepositRequest(terms.getStartDate(), terms.getEndDate(), terms.getGrossInterest(),
                terms.getTaxRate(), terms.getLinkedAccountId(), terms.getRolloverFromId());
    }

    private static InterestRequest toInterestRequest(InterestTerms terms) {
        return new InterestRequest(terms.getStartDate(), terms.getAnnualRate(), terms.getTaxRate());
    }

    private static DepositTerms copyDeposit(DepositTerms source) {
        DepositTerms copy = new DepositTerms();
        copy.setPrincipal(source.getPrincipal());
        copy.setStartDate(source.getStartDate());
        copy.setEndDate(source.getEndDate());
        copy.setGrossInterest(source.getGrossInterest());
        copy.setTaxRate(source.getTaxRate());
        copy.setTaxAmount(source.getTaxAmount());
        copy.setNetInterest(source.getNetInterest());
        copy.setImpliedAnnualRate(source.getImpliedAnnualRate());
        copy.setLinkedAccountId(source.getLinkedAccountId());
        copy.setMaturityTransactionId(source.getMaturityTransactionId());
        copy.setRolloverFromId(source.getRolloverFromId());
        return copy;
    }

    private static InterestTerms copyInterest(InterestTerms source) {
        if (source == null) {
            return null;
        }
        InterestTerms copy = new InterestTerms();
        copy.setStartDate(source.getStartDate());
        copy.setAnnualRate(source.getAnnualRate());
        copy.setTaxRate(source.getTaxRate());
        return copy;
    }

    /** Interest-bearing accounts accrue instead of accepting posted transactions. */
    static void requireTransactable(Account account) {
        if (isInterestBearing(account.getType())) {
            throw ApiException.badRequest("Interest-bearing accounts do not accept transactions");
        }
    }

    private static boolean isInterestBearing(AccountType type) {
        return type == AccountType.FIXED_DEPOSIT || type == AccountType.MONEY_MARKET;
    }

    private boolean isReferenced(String id) {
        return transactionRepository.countByAccountId(id) > 0
                || transactionRepository.countByToAccountId(id) > 0
                || templateRepository.countByAccountId(id) > 0
                || templateRepository.countByToAccountId(id) > 0;
    }

    private AccountRequest withValidatedCurrency(AccountRequest request) {
        String currency = currencyService.requireSupported(request.currency());
        return new AccountRequest(request.name(), request.organisationId(), request.type(), currency,
                request.openingBalance(), request.openingDate(), request.status(), request.deposit(),
                request.interest(), request.notes());
    }

    static BigDecimal scaleMoney(BigDecimal value) {
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String resolveOrganisationId(String organisationId, String existingOrganisationId) {
        if (organisationId == null || organisationId.isBlank()) {
            return null;
        }
        String trimmed = organisationId.trim();
        if (trimmed.equals(existingOrganisationId)) {
            return existingOrganisationId;
        }
        return organisationService.requireAssignable(trimmed).getId();
    }

    private Account withOrganisationName(Account account) {
        if (account.getOrganisationId() != null) {
            account.setOrganisationName(organisationService.nameOf(account.getOrganisationId()));
        }
        return account;
    }

    private static Account withOrganisationName(Account account, Map<String, String> organisationNames) {
        if (account.getOrganisationId() != null) {
            account.setOrganisationName(organisationNames.get(account.getOrganisationId()));
        }
        return account;
    }

    static List<String> emptyIfNull(List<String> values) {
        return values == null ? List.of() : new ArrayList<>(values);
    }
}
