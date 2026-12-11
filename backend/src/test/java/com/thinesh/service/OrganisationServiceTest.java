package com.thinesh.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.thinesh.domain.AppSettings;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.Organisation;
import com.thinesh.repository.AccountLegacyRepository;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.repository.OrganisationRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Requests.OrganisationRequest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class OrganisationServiceTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-11T00:00:00Z"), ZoneOffset.UTC);

    private OrganisationRepository repository;
    private AccountRepository accountRepository;
    private AppSettingsRepository settingsRepository;
    private OrganisationService service;

    @BeforeEach
    void setUp() {
        repository = mock(OrganisationRepository.class);
        accountRepository = mock(AccountRepository.class);
        settingsRepository = mock(AppSettingsRepository.class);
        service = new OrganisationService(repository, accountRepository, settingsRepository, CLOCK);
    }

    private static Organisation organisation(String id, String name, String key, boolean archived) {
        return new Organisation(id, name, key, null, archived,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"));
    }

    private static AccountLegacyRepository.LegacyInstitution legacy(String id, String institution) {
        return new AccountLegacyRepository.LegacyInstitution(id, institution);
    }

    private static AppSettings settings(boolean migrated) {
        AppSettings settings = new AppSettings(AppSettings.SINGLETON_ID, null, CurrencyCode.SEK, true);
        settings.setOrganisationsMigrated(migrated);
        return settings;
    }

    @Test
    void createNormalisesNameAndCountry() {
        when(repository.findByNormalizedName("commercial bank")).thenReturn(Optional.empty());
        when(repository.save(any(Organisation.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Organisation created = service.create(new OrganisationRequest("  Commercial   Bank ", "lk", null));

        assertThat(created.getName()).isEqualTo("Commercial Bank");
        assertThat(created.getNormalizedName()).isEqualTo("commercial bank");
        assertThat(created.getCountry()).isEqualTo("LK");
        assertThat(created.isArchived()).isFalse();
    }

    @Test
    void createRejectsADuplicateName() {
        when(repository.findByNormalizedName("swedbank"))
                .thenReturn(Optional.of(organisation("org-1", "Swedbank", "swedbank", false)));

        assertThatThrownBy(() -> service.create(new OrganisationRequest("swedbank", null, null)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    void updateRejectsANameUsedByAnotherOrganisation() {
        when(repository.findById("org-1"))
                .thenReturn(Optional.of(organisation("org-1", "Swedbank", "swedbank", false)));
        when(repository.findByNormalizedName("swedbank ab"))
                .thenReturn(Optional.of(organisation("org-2", "Swedbank AB", "swedbank ab", false)));

        assertThatThrownBy(() -> service.update("org-1", new OrganisationRequest("Swedbank AB", null, null)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    void archivedOrganisationsCannotBeAssigned() {
        when(repository.findById("org-1"))
                .thenReturn(Optional.of(organisation("org-1", "Swedbank", "swedbank", true)));

        assertThatThrownBy(() -> service.requireAssignable("org-1"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("archived");
    }

    @Test
    void migrationLinksCaseVariantsToOneOrganisationAndSetsTheFlag() {
        AppSettings settings = settings(false);
        when(settingsRepository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.of(settings));
        when(repository.findAll()).thenReturn(List.of());
        when(repository.save(any(Organisation.class))).thenAnswer(invocation -> invocation.getArgument(0));
        List<AccountLegacyRepository.LegacyInstitution> legacyRows =
                List.of(legacy("acct-1", "Swedbank"), legacy("acct-2", "  swedbank  "));
        when(accountRepository.findLegacyInstitutions()).thenReturn(legacyRows);

        service.migrateLegacyInstitutions();

        ArgumentCaptor<Organisation> saved = ArgumentCaptor.forClass(Organisation.class);
        verify(repository).save(saved.capture());
        assertThat(saved.getValue().getName()).isEqualTo("Swedbank");
        String organisationId = saved.getValue().getId();
        verify(accountRepository).linkOrganisation("acct-1", organisationId);
        verify(accountRepository).linkOrganisation("acct-2", organisationId);
        assertThat(settings.isOrganisationsMigrated()).isTrue();
        verify(settingsRepository).save(settings);
    }

    @Test
    void migrationReusesAnOrganisationCreatedByAnEarlierPartialRun() {
        AppSettings settings = settings(false);
        when(settingsRepository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.of(settings));
        when(repository.findAll())
                .thenReturn(List.of(organisation("org-1", "Swedbank", "swedbank", false)));
        List<AccountLegacyRepository.LegacyInstitution> legacyRows =
                List.of(legacy("acct-1", "SWEDBANK"));
        when(accountRepository.findLegacyInstitutions()).thenReturn(legacyRows);

        service.migrateLegacyInstitutions();

        verify(repository, never()).save(any(Organisation.class));
        verify(accountRepository).linkOrganisation("acct-1", "org-1");
        assertThat(settings.isOrganisationsMigrated()).isTrue();
    }

    @Test
    void migrationDoesNothingWhenTheFlagIsAlreadySet() {
        when(settingsRepository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.of(settings(true)));

        service.migrateLegacyInstitutions();

        verifyNoInteractions(accountRepository);
        verify(repository, never()).findAll();
        verify(settingsRepository, never()).save(any(AppSettings.class));
    }
}
