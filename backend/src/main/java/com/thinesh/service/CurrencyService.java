package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AppSettings;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Requests.SettingsRequest;
import com.thinesh.web.dto.Responses.Settings;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Owns the pluggable currency settings stored on the app settings singleton:
 * the supported currency list, the default display currency, and the
 * currently selected display currency.
 */
@Service
public class CurrencyService {

    private static final Logger log = LoggerFactory.getLogger(CurrencyService.class);

    private final AppSettingsRepository settingsRepository;
    private final AccountRepository accountRepository;
    private final ExchangeRateService exchangeRateService;

    public CurrencyService(AppSettingsRepository settingsRepository, AccountRepository accountRepository,
                           ExchangeRateService exchangeRateService) {
        this.settingsRepository = settingsRepository;
        this.accountRepository = accountRepository;
        this.exchangeRateService = exchangeRateService;
    }

    public Settings view() {
        return view(current());
    }

    private Settings view(AppSettings settings) {
        return new Settings(defaultOf(settings), displayOf(settings), settings.getCurrencies());
    }

    public List<String> supportedCurrencies() {
        return current().getCurrencies();
    }

    public String defaultDisplayCurrency() {
        return defaultOf(current());
    }

    public String displayCurrency() {
        return displayOf(current());
    }

    public String requireSupported(String raw) {
        String code = requireCode(raw);
        if (!current().getCurrencies().contains(code)) {
            throw ApiException.badRequest("Currency is not supported: " + code);
        }
        return code;
    }

    public Settings update(SettingsRequest request) {
        AppSettings settings = current();
        if (request.defaultDisplayCurrency() != null) {
            String nextDefault = requireSupported(settings, request.defaultDisplayCurrency());
            settings.setDefaultDisplayCurrency(nextDefault);
        }
        if (request.displayCurrency() != null) {
            settings.setDisplayCurrency(requireSupported(settings, request.displayCurrency()));
        }
        return view(settingsRepository.save(settings));
    }

    public Settings addCurrency(String raw) {
        String code = requireCode(raw);
        AppSettings settings = current();
        List<String> previous = settings.getCurrencies();
        if (previous.contains(code)) {
            throw ApiException.conflict("Currency " + code + " is already supported");
        }
        List<String> next = new ArrayList<>(previous);
        next.add(code);
        settings.setCurrencies(next);
        AppSettings saved = settingsRepository.save(settings);
        if (!CurrencyCode.USD.equals(code)) {
            try {
                exchangeRateService.loadCurrencyHistory(code);
            } catch (RuntimeException exception) {
                settings.setCurrencies(previous);
                settingsRepository.save(settings);
                if (exception instanceof ApiException apiException) {
                    throw apiException;
                }
                throw ApiException.badRequest("Could not load exchange rates for " + code + ": "
                        + exception.getMessage());
            }
        }
        log.info("Added currency {} with {} history", code, "exchange-rate");
        return view(saved);
    }

    public Settings removeCurrency(String raw) {
        String code = requireCode(raw);
        AppSettings settings = current();
        List<String> previous = settings.getCurrencies();
        if (!previous.contains(code)) {
            throw ApiException.badRequest("Currency is not supported: " + code);
        }
        if (code.equals(defaultOf(settings))) {
            throw ApiException.conflict("The default display currency cannot be removed");
        }
        List<Account> linked = accountRepository.findByCurrency(code);
        int count = linked == null ? 0 : linked.size();
        if (count > 0) {
            throw ApiException.conflict("Currency " + code + " is linked to " + count
                    + (count == 1 ? " account" : " accounts") + " and cannot be removed");
        }
        List<String> next = new ArrayList<>(previous);
        next.remove(code);
        settings.setCurrencies(next);
        if (code.equals(displayOf(settings))) {
            settings.setDisplayCurrency(defaultOf(settings));
        }
        return view(settingsRepository.save(settings));
    }

    /** Normalises an existing settings document so old vaults gain the new fields. */
    public void migrateSettings() {
        settingsRepository.findById(AppSettings.SINGLETON_ID).ifPresent(settings -> {
            settings.setDefaultDisplayCurrency(defaultOf(settings));
            settings.setDisplayCurrency(displayOf(settings));
            settings.setCurrencies(new ArrayList<>(settings.getCurrencies()));
            settingsRepository.save(settings);
        });
    }

    private AppSettings current() {
        return settingsRepository.findById(AppSettings.SINGLETON_ID)
                .orElseGet(() -> {
                    AppSettings settings = new AppSettings(
                            AppSettings.SINGLETON_ID, null, CurrencyCode.SEK, false);
                    settings.setCurrencies(CurrencyCode.DEFAULTS);
                    settings.setDisplayCurrency(CurrencyCode.SEK);
                    return settings;
                });
    }

    private static String defaultOf(AppSettings settings) {
        String value = settings.getDefaultDisplayCurrency();
        return value != null && CurrencyCode.isValid(value) ? value : CurrencyCode.SEK;
    }

    private static String displayOf(AppSettings settings) {
        String value = settings.getDisplayCurrency();
        return value != null ? value : defaultOf(settings);
    }

    private String requireSupported(AppSettings settings, String raw) {
        String code = requireCode(raw);
        if (!settings.getCurrencies().contains(code)) {
            throw ApiException.badRequest("Currency is not supported: " + code);
        }
        return code;
    }

    private static String requireCode(String raw) {
        String code = CurrencyCode.normalize(raw);
        if (!CurrencyCode.isValid(code)) {
            throw ApiException.badRequest("Currency code must be three letters");
        }
        return code;
    }
}
