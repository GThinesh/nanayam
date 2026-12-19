package com.thinesh.web.dto;

import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.TransactionType;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Typed response bodies. */
public final class Responses {

    private Responses() {
    }

    public record AuthStatus(boolean setupComplete) {
    }

    public record Me(boolean setupComplete, String defaultDisplayCurrency) {
    }

    public record Login(Instant expiresAt) {
    }

    public record Message(String message) {
    }

    public record Balance(String accountId, LocalDate asOf, String currency,
                          BigDecimal balance, boolean negative) {
    }

    public record NetWorthPoint(LocalDate date, BigDecimal value) {
    }

    public record NetWorthSeries(String currency, String range, List<NetWorthPoint> points) {
    }

    public record CashFlowRow(String month, String categoryId, String categoryName,
                              CategoryKind kind, BigDecimal amount) {
    }

    public record DepositScheduleRow(String accountId, String accountName, String currency,
                                     BigDecimal principal, BigDecimal grossInterest, BigDecimal taxAmount,
                                     BigDecimal netInterest, BigDecimal impliedAnnualRate,
                                     LocalDate startDate, LocalDate endDate, BigDecimal progress,
                                     BigDecimal accruedNetInterest, BigDecimal balance, String status,
                                     String linkedAccountId, String linkedAccountName, boolean matured) {
    }

    public record ProjectionRow(LocalDate date, String templateId, String name, TransactionType type,
                                BigDecimal amount, String currency, String accountId,
                                String categoryId, String toAccountId) {
    }

    public record ConvertResult(BigDecimal amount, String from, String to,
                                LocalDate date, BigDecimal converted) {
    }

    public record IncomeEvent(LocalDate date, String source, String sourceId, String label,
                              String certainty, String nativeCurrency,
                              BigDecimal nativeAmount, BigDecimal amount) {
    }

    public record IncomeMonth(String month, BigDecimal fdInterest, BigDecimal moneyMarketInterest,
                              BigDecimal recurringIncome) {
    }

    public record IncomeProjection(String currency, LocalDate from, LocalDate to,
                                   List<IncomeEvent> events, List<IncomeMonth> cashIn,
                                   List<IncomeMonth> accrual) {
    }

    public record AttributionComponent(String key, String label, BigDecimal amount, String kind) {
    }

    public record NetWorthAttribution(String currency, LocalDate from, LocalDate to,
                                      BigDecimal opening, BigDecimal closing,
                                      List<AttributionComponent> components) {
    }

    public record GenerationResult(int generated) {
    }

    public record Settings(String defaultDisplayCurrency, String displayCurrency,
                           List<String> currencies) {
    }
}
