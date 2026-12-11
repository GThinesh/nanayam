package com.thinesh.repository;

import com.thinesh.domain.Organisation;
import java.util.List;
import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface OrganisationRepository extends MongoRepository<Organisation, String> {

    List<Organisation> findAllByOrderByNameAsc();

    List<Organisation> findByArchivedFalseOrderByNameAsc();

    Optional<Organisation> findByNormalizedName(String normalizedName);

    boolean existsByNormalizedName(String normalizedName);
}
