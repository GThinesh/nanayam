package com.thinesh.web.dto;

import com.thinesh.domain.AccountStatus;
import com.thinesh.domain.AccountType;
import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.RecurrenceCadence;
import com.thinesh.domain.TransactionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Typed request bodies. Validation annotations guard the HTTP boundary. */
public final class Requests {

    private Requests() {
    }

    public record SetupRequest(
            @NotBlank @Size(min = 8, max = 72) String password) {
    }

    public record LoginRequest(
            @NotBlank String password) {
    }

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 8, max = 72) String newPassword) {
    }

    public record DepositRequest(
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate,
            @NotNull @DecimalMin("0.0") BigDecimal grossInterest,
            @NotNull @DecimalMin("0.0") @DecimalMax("0.9999") BigDecimal taxRate,
            @NotBlank String linkedAccountId,
            String rolloverFromId) {
    }

    public record InterestRequest(
            @NotNull LocalDate startDate,
            @NotNull @DecimalMin(value = "0.0", inclusive = false) @DecimalMax("0.99999999")
            BigDecimal annualRate,
            @NotNull @DecimalMin("0.0") @DecimalMax("0.9999") BigDecimal taxRate) {
    }

    public record AccountRequest(
            @NotBlank String name,
            String organisationId,
            @NotNull AccountType type,
            @NotNull @Pattern(regexp = "^[A-Za-z]{3}$", message = "Currency must be a three-letter code")
            String currency,
            @NotNull @DecimalMin("0.0") BigDecimal openingBalance,
            @NotNull LocalDate openingDate,
            AccountStatus status,
            @Valid DepositRequest deposit,
            @Valid InterestRequest interest,
            String notes) {
    }

    public record TransactionRequest(
            @NotNull LocalDate date,
            @NotNull TransactionType type,
            @NotNull String accountId,
            @NotNull BigDecimal amount,
            String toAccountId,
            BigDecimal toAmount,
            String categoryId,
            BigDecimal originalAmount,
            @Pattern(regexp = "^[A-Za-z]{3}$", message = "Currency must be a three-letter code")
            String originalCurrency,
            BigDecimal originalRate,
            String description,
            List<String> tags) {
    }

    public record CategoryRequest(
            @NotBlank String name,
            @NotNull CategoryKind kind,
            String parentId,
            Boolean archived,
            Integer sortOrder) {
    }

    public record OrganisationRequest(
            @NotBlank @Size(max = 120) String name,
            @Pattern(regexp = "^\\s*$|^[A-Za-z]{2}$", message = "Country must be a two-letter code")
            String country,
            Boolean archived) {
    }

    public record RecurringTemplateRequest(
            @NotBlank String name,
            @NotNull TransactionType type,
            @NotBlank String accountId,
            String toAccountId,
            @NotNull @DecimalMin(value = "0.0", inclusive = false) BigDecimal amount,
            String categoryId,
            @NotNull RecurrenceCadence cadence,
            Integer intervalMonths,
            @NotNull LocalDate startDate,
            LocalDate endDate,
            @Min(1) @Max(31) Integer dayOfMonth,
            Boolean active) {
    }

    public record ManualRateRequest(
            @NotNull Map<String, @DecimalMin(value = "0.0", inclusive = false) BigDecimal> rates) {
    }

    public record SettingsRequest(
            String defaultDisplayCurrency,
            String displayCurrency) {
    }

    public record CurrencyRequest(
            @NotBlank @Pattern(regexp = "^[A-Za-z]{3}$", message = "Currency must be a three-letter code")
            String currency) {
    }
}
