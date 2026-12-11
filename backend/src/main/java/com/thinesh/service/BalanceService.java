package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.Transaction;
import com.thinesh.math.BalanceMath;
import com.thinesh.math.DepositMath;
import com.thinesh.math.InterestMath;
import com.thinesh.repository.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import org.springframework.stereotype.Service;

@Service
public class BalanceService {

    private final TransactionRepository transactionRepository;

    public BalanceService(TransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    public BigDecimal balanceAsOf(Account account, LocalDate date) {
        if (account.getOpeningDate() != null && date.isBefore(account.getOpeningDate())) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        if (account.getType() == AccountType.FIXED_DEPOSIT) {
            return DepositMath.balance(account.getDeposit(), date);
        }
        if (account.getType() == AccountType.MONEY_MARKET) {
            return InterestMath.balance(account.getOpeningBalance(), account.getInterest(), date);
        }
        BigDecimal total = account.getOpeningBalance() == null ? BigDecimal.ZERO : account.getOpeningBalance();
        for (Transaction transaction : transactionRepository
                .findByAccountIdAndDateLessThanEqual(account.getId(), date)) {
            total = total.add(BalanceMath.primaryEffect(transaction));
        }
        for (Transaction transaction : transactionRepository
                .findByToAccountIdAndDateLessThanEqual(account.getId(), date)) {
            total = total.add(BalanceMath.counterEffect(transaction));
        }
        return total.setScale(2, RoundingMode.HALF_UP);
    }
}
