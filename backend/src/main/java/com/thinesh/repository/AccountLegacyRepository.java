package com.thinesh.repository;

import java.util.List;

/** One-time access to the pre-normalisation {@code institution} text. */
public interface AccountLegacyRepository {

    record LegacyInstitution(String id, String institution) {
    }

    List<LegacyInstitution> findLegacyInstitutions();

    void linkOrganisation(String accountId, String organisationId);
}
