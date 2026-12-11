package com.thinesh.repository;

import com.thinesh.domain.Transaction;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface TransactionRepository extends MongoRepository<Transaction, String> {

    List<Transaction> findByAccountIdAndDateLessThanEqual(String accountId, LocalDate date);

    List<Transaction> findByToAccountIdAndDateLessThanEqual(String toAccountId, LocalDate date);

    List<Transaction> findByAccountIdAndDateBetweenOrderByDateDesc(String accountId, LocalDate from, LocalDate to);

    List<Transaction> findByToAccountIdAndDateBetweenOrderByDateDesc(String toAccountId, LocalDate from, LocalDate to);

    List<Transaction> findByDateBetweenOrderByDateAsc(LocalDate from, LocalDate to);

    List<Transaction> findByDateBetweenOrderByDateDesc(LocalDate from, LocalDate to);

    List<Transaction> findByDateLessThanEqualOrderByDateAsc(LocalDate date);

    List<Transaction> findByDateLessThanEqualOrderByDateDesc(LocalDate date);

    List<Transaction> findAllByOrderByDateAsc();

    List<Transaction> findAllByOrderByDateDesc();

    boolean existsByRecurringTemplateIdAndPeriodKey(String recurringTemplateId, String periodKey);

    boolean existsByCategoryId(String categoryId);

    long countByAccountId(String accountId);

    long countByToAccountId(String toAccountId);
}
