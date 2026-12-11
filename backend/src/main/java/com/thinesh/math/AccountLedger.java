package com.thinesh.math;

import com.thinesh.domain.Account;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.Transaction;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * In-memory balance series for one transaction-driven account. Fixed deposits and
 * money market accounts defer to their accrual math. Built once per report so a
 * long series does not hit Mongo once per point.
 */
public final class AccountLedger {

    private final Account account;
    private final List<LocalDate> dates;
    private final List<BigDecimal> cumulative;

    private AccountLedger(Account account, List<LocalDate> dates, List<BigDecimal> cumulative) {
        this.account = account;
        this.dates = dates;
        this.cumulative = cumulative;
    }

    public static AccountLedger build(Account account, List<Transaction> primary,
                                      List<Transaction> counter) {
        List<Movement> movements = new ArrayList<>();
        if (account.getType() != AccountType.FIXED_DEPOSIT && account.getType() != AccountType.MONEY_MARKET) {
            for (Transaction transaction : primary) {
                if (account.getId().equals(transaction.getAccountId())) {
                    movements.add(new Movement(transaction.getDate(), BalanceMath.primaryEffect(transaction)));
                }
            }
            for (Transaction transaction : counter) {
                if (account.getId().equals(transaction.getToAccountId())) {
                    movements.add(new Movement(transaction.getDate(), BalanceMath.counterEffect(transaction)));
                }
            }
        }
        movements.sort(Comparator.comparing(Movement::date));

        List<LocalDate> dates = new ArrayList<>(movements.size());
        List<BigDecimal> cumulative = new ArrayList<>(movements.size());
        BigDecimal running = BigDecimal.ZERO;
        for (Movement movement : movements) {
            running = running.add(movement.amount());
            dates.add(movement.date());
            cumulative.add(running);
        }
        return new AccountLedger(account, dates, cumulative);
    }

    public BigDecimal balanceAt(LocalDate date) {
        if (account.getOpeningDate() != null && date.isBefore(account.getOpeningDate())) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        if (account.getType() == AccountType.FIXED_DEPOSIT) {
            return DepositMath.balance(account.getDeposit(), date);
        }
        if (account.getType() == AccountType.MONEY_MARKET) {
            return InterestMath.balance(account.getOpeningBalance(), account.getInterest(), date);
        }
        int index = lastIndexAtOrBefore(date);
        BigDecimal movement = index < 0 ? BigDecimal.ZERO : cumulative.get(index);
        BigDecimal opening = account.getOpeningBalance() == null ? BigDecimal.ZERO : account.getOpeningBalance();
        return opening.add(movement).setScale(2, RoundingMode.HALF_UP);
    }

    private int lastIndexAtOrBefore(LocalDate date) {
        int low = 0;
        int high = dates.size() - 1;
        int found = -1;
        while (low <= high) {
            int mid = (low + high) >>> 1;
            if (dates.get(mid).isAfter(date)) {
                high = mid - 1;
            } else {
                found = mid;
                low = mid + 1;
            }
        }
        return found;
    }

    private record Movement(LocalDate date, BigDecimal amount) {
    }
}
