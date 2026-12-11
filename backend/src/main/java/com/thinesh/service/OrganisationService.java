package com.thinesh.service;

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
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class OrganisationService {

    private static final Logger log = LoggerFactory.getLogger(OrganisationService.class);

    private final OrganisationRepository repository;
    private final AccountRepository accountRepository;
    private final AppSettingsRepository settingsRepository;
    private final Clock clock;

    public OrganisationService(OrganisationRepository repository, AccountRepository accountRepository,
                               AppSettingsRepository settingsRepository, Clock clock) {
        this.repository = repository;
        this.accountRepository = accountRepository;
        this.settingsRepository = settingsRepository;
        this.clock = clock;
    }

    public List<Organisation> list(boolean includeArchived) {
        List<Organisation> organisations = includeArchived
                ? repository.findAll()
                : repository.findByArchivedFalseOrderByNameAsc();
        return organisations.stream()
                .sorted(Comparator.comparing(Organisation::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public Organisation get(String id) {
        return repository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Organisation not found: " + id));
    }

    public Organisation create(OrganisationRequest request) {
        String name = requireName(request.name());
        String key = OrganisationName.key(name);
        ensureUnique(key, null);
        Instant now = Instant.now(clock);
        Organisation organisation = new Organisation(UUID.randomUUID().toString(), name, key,
                normaliseCountry(request.country()), false, now, now);
        return repository.save(organisation);
    }

    public Organisation update(String id, OrganisationRequest request) {
        Organisation existing = get(id);
        String name = requireName(request.name());
        String key = OrganisationName.key(name);
        ensureUnique(key, id);
        boolean archived = request.archived() != null ? request.archived() : existing.isArchived();
        Organisation updated = new Organisation(id, name, key,
                normaliseCountry(request.country()), archived, existing.getCreatedAt(), Instant.now(clock));
        return repository.save(updated);
    }

    public void archive(String id) {
        Organisation existing = get(id);
        if (existing.isArchived()) {
            return;
        }
        repository.save(new Organisation(existing.getId(), existing.getName(), existing.getNormalizedName(),
                existing.getCountry(), true, existing.getCreatedAt(), Instant.now(clock)));
    }

    /** Used by account writes. Unknown or archived organisations cannot be assigned. */
    public Organisation requireAssignable(String id) {
        Organisation organisation = repository.findById(id)
                .orElseThrow(() -> ApiException.badRequest("Organisation not found: " + id));
        if (organisation.isArchived()) {
            throw ApiException.badRequest("Organisation is archived: " + organisation.getName());
        }
        return organisation;
    }

    public Map<String, String> nameById() {
        return repository.findAll().stream()
                .collect(Collectors.toMap(Organisation::getId, Organisation::getName, (left, right) -> left));
    }

    public String nameOf(String id) {
        return repository.findById(id).map(Organisation::getName).orElse(null);
    }

    public long accountCount(String id) {
        return accountRepository.countByOrganisationId(id);
    }

    /**
     * One-time conversion of the legacy free-text {@code institution} field. Guarded by the
     * settings flag and safe to retry after a partial run.
     */
    public synchronized void migrateLegacyInstitutions() {
        AppSettings settings = settingsRepository.findById(AppSettings.SINGLETON_ID)
                .orElseGet(() -> new AppSettings(AppSettings.SINGLETON_ID, null, CurrencyCode.SEK, false));
        if (settings.isOrganisationsMigrated()) {
            return;
        }

        Map<String, Organisation> byKey = repository.findAll().stream()
                .collect(Collectors.toMap(Organisation::getNormalizedName, organisation -> organisation,
                        (left, right) -> left));
        int linked = 0;
        int created = 0;
        for (AccountLegacyRepository.LegacyInstitution legacy : accountRepository.findLegacyInstitutions()) {
            String name = OrganisationName.display(legacy.institution());
            if (name == null) {
                continue;
            }
            String key = OrganisationName.key(name);
            Organisation organisation = byKey.get(key);
            if (organisation == null) {
                Instant now = Instant.now(clock);
                organisation = repository.save(new Organisation(UUID.randomUUID().toString(), name, key,
                        null, false, now, now));
                byKey.put(key, organisation);
                created++;
            }
            accountRepository.linkOrganisation(legacy.id(), organisation.getId());
            linked++;
        }

        settings.setOrganisationsMigrated(true);
        settingsRepository.save(settings);
        log.info("Organisation migration linked {} accounts and created {} organisations", linked, created);
    }

    private void ensureUnique(String normalizedName, String selfId) {
        repository.findByNormalizedName(normalizedName)
                .filter(organisation -> !organisation.getId().equals(selfId))
                .ifPresent(organisation -> {
                    throw ApiException.conflict(
                            "An organisation named " + organisation.getName() + " already exists");
                });
    }

    private static String requireName(String name) {
        String display = OrganisationName.display(name);
        if (display == null) {
            throw ApiException.badRequest("Organisation name is required");
        }
        return display;
    }

    private static String normaliseCountry(String country) {
        String trimmed = country == null ? "" : country.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (!trimmed.matches("[A-Za-z]{2}")) {
            throw ApiException.badRequest("Country must be a two-letter code");
        }
        return trimmed.toUpperCase(Locale.ROOT);
    }
}
