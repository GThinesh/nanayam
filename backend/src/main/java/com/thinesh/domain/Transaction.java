package com.thinesh.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "transactions")
@CompoundIndex(name = "tx_account_date", def = "{'accountId': 1, 'date': 1}")
@CompoundIndex(name = "tx_to_account_date", def = "{'toAccountId': 1, 'date': 1}")
@CompoundIndex(name = "tx_category_date", def = "{'categoryId': 1, 'date': 1}")
@CompoundIndex(name = "tx_template_period", def = "{'recurringTemplateId': 1, 'periodKey': 1}",
        unique = true, sparse = true)
public class Transaction {

    @Id
    private String id;
    @Indexed(name = "tx_date")
    private LocalDate date;
    private TransactionType type;
    private TransactionSource source;
    private String accountId;
    private BigDecimal amount;
    private CurrencyCode currency;
    private String toAccountId;
    private BigDecimal toAmount;
    private BigDecimal impliedRate;
    private String categoryId;
    private BigDecimal originalAmount;
    private CurrencyCode originalCurrency;
    private BigDecimal originalRate;
    private String recurringTemplateId;
    private String periodKey;
    private String fdAccountId;
    private String description;
    private List<String> tags;

    public Transaction() {
    }

    public Transaction(String id, LocalDate date, TransactionType type, TransactionSource source,
                       String accountId, BigDecimal amount, CurrencyCode currency,
                       String toAccountId, BigDecimal toAmount, BigDecimal impliedRate,
                       String categoryId, BigDecimal originalAmount, CurrencyCode originalCurrency,
                       BigDecimal originalRate, String recurringTemplateId, String periodKey,
                       String fdAccountId, String description, List<String> tags) {
        this.id = id;
        this.date = date;
        this.type = type;
        this.source = source;
        this.accountId = accountId;
        this.amount = amount;
        this.currency = currency;
        this.toAccountId = toAccountId;
        this.toAmount = toAmount;
        this.impliedRate = impliedRate;
        this.categoryId = categoryId;
        this.originalAmount = originalAmount;
        this.originalCurrency = originalCurrency;
        this.originalRate = originalRate;
        this.recurringTemplateId = recurringTemplateId;
        this.periodKey = periodKey;
        this.fdAccountId = fdAccountId;
        this.description = description;
        this.tags = tags;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public TransactionType getType() {
        return type;
    }

    public void setType(TransactionType type) {
        this.type = type;
    }

    public TransactionSource getSource() {
        return source;
    }

    public void setSource(TransactionSource source) {
        this.source = source;
    }

    public String getAccountId() {
        return accountId;
    }

    public void setAccountId(String accountId) {
        this.accountId = accountId;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public CurrencyCode getCurrency() {
        return currency;
    }

    public void setCurrency(CurrencyCode currency) {
        this.currency = currency;
    }

    public String getToAccountId() {
        return toAccountId;
    }

    public void setToAccountId(String toAccountId) {
        this.toAccountId = toAccountId;
    }

    public BigDecimal getToAmount() {
        return toAmount;
    }

    public void setToAmount(BigDecimal toAmount) {
        this.toAmount = toAmount;
    }

    public BigDecimal getImpliedRate() {
        return impliedRate;
    }

    public void setImpliedRate(BigDecimal impliedRate) {
        this.impliedRate = impliedRate;
    }

    public String getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(String categoryId) {
        this.categoryId = categoryId;
    }

    public BigDecimal getOriginalAmount() {
        return originalAmount;
    }

    public void setOriginalAmount(BigDecimal originalAmount) {
        this.originalAmount = originalAmount;
    }

    public CurrencyCode getOriginalCurrency() {
        return originalCurrency;
    }

    public void setOriginalCurrency(CurrencyCode originalCurrency) {
        this.originalCurrency = originalCurrency;
    }

    public BigDecimal getOriginalRate() {
        return originalRate;
    }

    public void setOriginalRate(BigDecimal originalRate) {
        this.originalRate = originalRate;
    }

    public String getRecurringTemplateId() {
        return recurringTemplateId;
    }

    public void setRecurringTemplateId(String recurringTemplateId) {
        this.recurringTemplateId = recurringTemplateId;
    }

    public String getPeriodKey() {
        return periodKey;
    }

    public void setPeriodKey(String periodKey) {
        this.periodKey = periodKey;
    }

    public String getFdAccountId() {
        return fdAccountId;
    }

    public void setFdAccountId(String fdAccountId) {
        this.fdAccountId = fdAccountId;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public List<String> getTags() {
        return tags;
    }

    public void setTags(List<String> tags) {
        this.tags = tags;
    }
}
