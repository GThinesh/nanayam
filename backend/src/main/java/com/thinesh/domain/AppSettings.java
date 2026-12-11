package com.thinesh.domain;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "app_settings")
public class AppSettings {

    public static final String SINGLETON_ID = "settings";

    @Id
    private String id;
    private String passwordHash;
    private CurrencyCode defaultDisplayCurrency;
    private boolean categoriesSeeded;
    private boolean organisationsMigrated;

    public AppSettings() {
    }

    public AppSettings(String id, String passwordHash, CurrencyCode defaultDisplayCurrency, boolean categoriesSeeded) {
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

    public CurrencyCode getDefaultDisplayCurrency() {
        return defaultDisplayCurrency;
    }

    public void setDefaultDisplayCurrency(CurrencyCode defaultDisplayCurrency) {
        this.defaultDisplayCurrency = defaultDisplayCurrency;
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
