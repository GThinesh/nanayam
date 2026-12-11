package com.thinesh.repository;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.CurrencyCode;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface AccountRepository extends MongoRepository<Account, String> {

    List<Account> findByStatusOrderByCreatedAtAsc(AccountStatus status);

    List<Account> findByTypeAndStatus(AccountType type, AccountStatus status);

    List<Account> findByCurrency(CurrencyCode currency);

    List<Account> findByStatus(AccountStatus status);

    List<Account> findByType(AccountType type);
}
