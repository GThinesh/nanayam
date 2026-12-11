package com.thinesh.math;

import com.thinesh.domain.Transaction;
import java.math.BigDecimal;

/** Pure signed effects a transaction applies to an account balance. */
public final class BalanceMath {

    private BalanceMath() {
    }

    public static BigDecimal primaryEffect(Transaction transaction) {
        BigDecimal amount = transaction.getAmount() == null ? BigDecimal.ZERO : transaction.getAmount();
        return switch (transaction.getType()) {
            case INCOME -> amount;
            case EXPENSE -> amount.negate();
            case TRANSFER -> amount.negate();
            case ADJUSTMENT -> amount;
        };
    }

    public static BigDecimal counterEffect(Transaction transaction) {
        if (transaction.getType() == com.thinesh.domain.TransactionType.TRANSFER
                && transaction.getToAmount() != null) {
            return transaction.getToAmount();
        }
        return BigDecimal.ZERO;
    }
}
