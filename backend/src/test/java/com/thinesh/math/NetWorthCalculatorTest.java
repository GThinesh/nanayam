package com.thinesh.math;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.thinesh.domain.CurrencyCode;
import com.thinesh.math.NetWorthCalculator.AccountBalance;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import org.junit.jupiter.api.Test;

class NetWorthCalculatorTest {

    private static Function<CurrencyCode, BigDecimal> rates(String sek, String lkr) {
        Map<CurrencyCode, BigDecimal> values = Map.of(
                CurrencyCode.USD, BigDecimal.ONE,
                CurrencyCode.SEK, new BigDecimal(sek),
                CurrencyCode.LKR, new BigDecimal(lkr));
        return values::get;
    }

    private static List<AccountBalance> balances() {
        return List.of(
                new AccountBalance(CurrencyCode.SEK, new BigDecimal("1000.00")),
                new AccountBalance(CurrencyCode.LKR, new BigDecimal("100000.00")),
                new AccountBalance(CurrencyCode.USD, new BigDecimal("100.00")));
    }

    @Test
    void convertsEveryBalanceThroughUsdAtTheGivenDate() {
        BigDecimal worth = NetWorthCalculator.netWorth(balances(), CurrencyCode.SEK,
                rates("10", "300"));

        // 1000 + 100000 * (10/300) + 100 * 10 = 1000 + 3333.33 + 1000
        assertThat(worth).isEqualByComparingTo("5333.33");
    }

    @Test
    void usesTheRateForTheReportedDate() {
        BigDecimal first = NetWorthCalculator.netWorth(balances(), CurrencyCode.SEK,
                rates("10", "300"));
        BigDecimal later = NetWorthCalculator.netWorth(balances(), CurrencyCode.SEK,
                rates("11", "330"));

        assertThat(first).isEqualByComparingTo("5333.33");
        assertThat(later).isEqualByComparingTo("5433.33");
        assertThat(later).isNotEqualByComparingTo(first);
    }

    @Test
    void sameCurrencyRoundsOnlyAtTheBoundary() {
        BigDecimal converted = NetWorthCalculator.convert(new BigDecimal("123.456"),
                CurrencyCode.SEK, CurrencyCode.SEK, rates("10", "300"));

        assertThat(converted).isEqualByComparingTo("123.46");
    }

    @Test
    void zeroBalancesAreZero() {
        BigDecimal converted = NetWorthCalculator.convert(BigDecimal.ZERO,
                CurrencyCode.LKR, CurrencyCode.USD, rates("10", "300"));

        assertThat(converted).isEqualByComparingTo("0.00");
    }

    @Test
    void missingRateIsRejected() {
        assertThatThrownBy(() -> NetWorthCalculator.convert(new BigDecimal("10.00"),
                CurrencyCode.LKR, CurrencyCode.SEK, ignored -> null))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
