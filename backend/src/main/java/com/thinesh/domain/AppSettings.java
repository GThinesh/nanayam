package com.thinesh.domain;

import java.util.List;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "app_settings")
public class AppSettings {

    public static final String SINGLETON_ID = "settings";

    @Id
    private String id;
    private String passwordHash;
    private String defaultDisplayCurrency;
    private String displayCurrency;
    private List<String> currencies;
    private boolean categoriesSeeded;
    private boolean organisationsMigrated;

    public AppSettings() {
    }

    public AppSettings(String id, String passwordHash, String defaultDisplayCurrency, boolean categoriesSeeded) {
        this.id = id;
        this.passwordHash = passwordHash;
        this.defaultDisplayCurrency = defaultDisplayCurrency;
        this.categoriesSeeded = categoriesSeeded;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public String getDefaultDisplayCurrency() {
        return defaultDisplayCurrency;
    }

    public void setDefaultDisplayCurrency(String defaultDisplayCurrency) {
        this.defaultDisplayCurrency = defaultDisplayCurrency;
    }

    /** The currency currently used for reports and views; falls back to the default. */
    public String getDisplayCurrency() {
        return displayCurrency != null ? displayCurrency : getDefaultDisplayCurrency();
    }

    public void setDisplayCurrency(String displayCurrency) {
        this.displayCurrency = displayCurrency;
    }

    /** Supported currencies; missing on legacy documents, so it falls back to the seed set. */
    public List<String> getCurrencies() {
        return currencies == null || currencies.isEmpty() ? CurrencyCode.DEFAULTS : List.copyOf(currencies);
    }

    public void setCurrencies(List<String> currencies) {
        this.currencies = currencies == null ? null : List.copyOf(currencies);
    }

    public boolean isCategoriesSeeded() {
        return categoriesSeeded;
    }

    public void setCategoriesSeeded(boolean categoriesSeeded) {
        this.categoriesSeeded = categoriesSeeded;
    }

    public boolean isOrganisationsMigrated() {
        return organisationsMigrated;
    }

    public void setOrganisationsMigrated(boolean organisationsMigrated) {
        this.organisationsMigrated = organisationsMigrated;
    }
}
