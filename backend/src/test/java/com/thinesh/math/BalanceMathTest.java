package com.thinesh.math;

import static org.assertj.core.api.Assertions.assertThat;

import com.thinesh.domain.Transaction;
import com.thinesh.domain.TransactionType;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class BalanceMathTest {

    private static Transaction transaction(TransactionType type, String amount, String toAmount) {
        Transaction transaction = new Transaction();
        transaction.setId("tx");
        transaction.setDate(LocalDate.of(2026, 1, 1));
        transaction.setType(type);
        transaction.setAmount(new BigDecimal(amount));
        if (toAmount != null) {
            transaction.setToAmount(new BigDecimal(toAmount));
        }
        return transaction;
    }

    @Test
    void incomeCreditsThePrimaryAccount() {
        assertThat(BalanceMath.primaryEffect(transaction(TransactionType.INCOME, "100.00", null)))
                .isEqualByComparingTo("100.00");
    }

    @Test
    void expenseDebitsThePrimaryAccount() {
        assertThat(BalanceMath.primaryEffect(transaction(TransactionType.EXPENSE, "100.00", null)))
                .isEqualByComparingTo("-100.00");
    }

    @Test
    void transferDebitsPrimaryAndCreditsCounterWithToAmount() {
        Transaction transfer = transaction(TransactionType.TRANSFER, "100.00", "900.00");

        assertThat(BalanceMath.primaryEffect(transfer)).isEqualByComparingTo("-100.00");
        assertThat(BalanceMath.counterEffect(transfer)).isEqualByComparingTo("900.00");
    }

    @Test
    void adjustmentAppliesTheSignedAmount() {
        assertThat(BalanceMath.primaryEffect(transaction(TransactionType.ADJUSTMENT, "-25.00", null)))
                .isEqualByComparingTo("-25.00");
        assertThat(BalanceMath.primaryEffect(transaction(TransactionType.ADJUSTMENT, "25.00", null)))
                .isEqualByComparingTo("25.00");
    }

    @Test
    void nonTransferNeverCreditsACounterAccount() {
        assertThat(BalanceMath.counterEffect(transaction(TransactionType.INCOME, "100.00", "50.00")))
                .isEqualByComparingTo("0");
    }
}
