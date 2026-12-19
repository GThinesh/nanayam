package com.thinesh.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.Organisation;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.RecurringTemplateRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Requests.AccountRequest;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AccountServiceTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-11T00:00:00Z"), ZoneOffset.UTC);

    private AccountRepository accountRepository;
    private OrganisationService organisationService;
    private CurrencyService currencyService;
    private AccountService service;

    @BeforeEach
    void setUp() {
        accountRepository = mock(AccountRepository.class);
        organisationService = mock(OrganisationService.class);
        currencyService = mock(CurrencyService.class);
        when(currencyService.requireSupported(any()))
                .thenAnswer(invocation -> CurrencyCode.normalize(invocation.getArgument(0)));
        service = new AccountService(accountRepository, mock(TransactionRepository.class),
                mock(RecurringTemplateRepository.class), mock(BalanceService.class), organisationService,
                currencyService, mock(AuditService.class), CLOCK);
        when(accountRepository.save(any(Account.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private static AccountRequest request(String organisationId) {
        return new AccountRequest("Everyday", organisationId, AccountType.SAVINGS, CurrencyCode.SEK,
                BigDecimal.ZERO, LocalDate.of(2026, 1, 1), null, null, null, null);
    }

    private static Account existingAccount() {
        return new Account("acct-1", "Everyday", "org-1", AccountType.SAVINGS, CurrencyCode.SEK,
                BigDecimal.ZERO, LocalDate.of(2026, 1, 1), AccountStatus.ACTIVE, null, null, null,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"));
    }

    @Test
    void createResolvesTheOrganisationAndAttachesItsName() {
        Organisation organisation = new Organisation("org-1", "Swedbank", "swedbank", null, false,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"));
        when(organisationService.requireAssignable("org-1")).thenReturn(organisation);
        when(organisationService.nameOf("org-1")).thenReturn("Swedbank");

        Account created = service.create(request("org-1"));

        assertThat(created.getOrganisationId()).isEqualTo("org-1");
        assertThat(created.getOrganisationName()).isEqualTo("Swedbank");
    }

    @Test
    void createAllowsAnAccountWithoutAnOrganisation() {
        Account created = service.create(request(null));

        assertThat(created.getOrganisationId()).isNull();
        assertThat(created.getOrganisationName()).isNull();
    }

    @Test
    void createRejectsAnOrganisationThatCannotBeAssigned() {
        when(organisationService.requireAssignable("gone"))
                .thenThrow(ApiException.badRequest("Organisation is archived: Swedbank"));

        assertThatThrownBy(() -> service.create(request("gone")))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("archived");
    }

    @Test
    void updateKeepsAnArchivedOrganisationWhenItIsUnchanged() {
        when(accountRepository.findById("acct-1")).thenReturn(Optional.of(existingAccount()));
        when(organisationService.nameOf("org-1")).thenReturn("Swedbank");

        Account updated = service.update("acct-1", request("org-1"));

        assertThat(updated.getOrganisationId()).isEqualTo("org-1");
        assertThat(updated.getOrganisationName()).isEqualTo("Swedbank");
        verify(organisationService, never()).requireAssignable("org-1");
    }

    @Test
    void updateRejectsChangingToAnUnassignableOrganisation() {
        when(accountRepository.findById("acct-1")).thenReturn(Optional.of(existingAccount()));
        when(organisationService.requireAssignable("org-2"))
                .thenThrow(ApiException.badRequest("Organisation is archived: Nordea"));

        assertThatThrownBy(() -> service.update("acct-1", request("org-2")))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("archived");
        verify(organisationService).requireAssignable("org-2");
    }
}
