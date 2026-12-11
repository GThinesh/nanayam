package com.thinesh.repository;

import com.thinesh.domain.ExchangeRate;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ExchangeRateRepository extends MongoRepository<ExchangeRate, String> {

    Optional<ExchangeRate> findTopByDateLessThanEqualOrderByDateDesc(LocalDate date);

    Optional<ExchangeRate> findTopByDateGreaterThanEqualOrderByDateAsc(LocalDate date);

    List<ExchangeRate> findByDateBetweenOrderByDateAsc(LocalDate from, LocalDate to);

    List<ExchangeRate> findByDateLessThanEqualOrderByDateAsc(LocalDate date);

    List<ExchangeRate> findAllByOrderByDateAsc();

    boolean existsByDate(LocalDate date);
}
