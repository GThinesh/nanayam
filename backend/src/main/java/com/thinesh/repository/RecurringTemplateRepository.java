package com.thinesh.repository;

import com.thinesh.domain.RecurringTemplate;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface RecurringTemplateRepository extends MongoRepository<RecurringTemplate, String> {

    List<RecurringTemplate> findByActiveTrueOrderByStartDateAsc();

    List<RecurringTemplate> findAllByOrderByStartDateAsc();

    long countByAccountId(String accountId);

    long countByToAccountId(String toAccountId);
}
