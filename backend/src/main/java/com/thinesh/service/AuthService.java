package com.thinesh.service;

import com.thinesh.config.AppProperties;
import com.thinesh.domain.AppSettings;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.security.LoginRateLimiter;
import com.thinesh.security.SessionService;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Responses.AuthStatus;
import com.thinesh.web.dto.Responses.Me;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final AppSettingsRepository settingsRepository;
    private final SessionService sessionService;
    private final PasswordEncoder passwordEncoder;
    private final LoginRateLimiter rateLimiter;
    private final CategoryService categoryService;
    private final AppProperties properties;

    public AuthService(AppSettingsRepository settingsRepository, SessionService sessionService,
                       PasswordEncoder passwordEncoder, LoginRateLimiter rateLimiter,
                       CategoryService categoryService, AppProperties properties) {
        this.settingsRepository = settingsRepository;
        this.sessionService = sessionService;
        this.passwordEncoder = passwordEncoder;
        this.rateLimiter = rateLimiter;
        this.categoryService = categoryService;
        this.properties = properties;
    }

    public AuthStatus status() {
        return new AuthStatus(isSetupComplete());
    }

    public Me me() {
        Optional<AppSettings> settings = settingsRepository.findById(AppSettings.SINGLETON_ID);
        String currency = settings.map(AppSettings::getDefaultDisplayCurrency)
                .orElse(CurrencyCode.SEK);
        return new Me(isSetupComplete(), currency);
    }

    public SessionService.CreatedSession login(String password, String clientKey) {
        if (!rateLimiter.isAllowed(clientKey)) {
            throw ApiException.tooManyRequests("Too many login attempts. Try again later.");
        }
        AppSettings settings = requireSettings();
        if (passwordEncoder.matches(password, settings.getPasswordHash())) {
            rateLimiter.reset(clientKey);
            log.info("Login succeeded");
            return sessionService.create();
        }
        rateLimiter.recordFailure(clientKey);
        throw ApiException.unauthorized("Invalid password");
    }

    public SessionService.CreatedSession setup(String password) {
        if (isSetupComplete()) {
            throw ApiException.conflict("The password has already been set");
        }
        validatePassword(password);
        AppSettings settings = settingsRepository.findById(AppSettings.SINGLETON_ID)
                .orElseGet(() -> new AppSettings(AppSettings.SINGLETON_ID, null, CurrencyCode.SEK, false));
        settings.setPasswordHash(passwordEncoder.encode(password));
        if (settings.getDefaultDisplayCurrency() == null) {
            settings.setDefaultDisplayCurrency(CurrencyCode.SEK);
        }
        settings.setCurrencies(new java.util.ArrayList<>(settings.getCurrencies()));
        settings.setDisplayCurrency(settings.getDisplayCurrency());
        settingsRepository.save(settings);
        categoryService.seedDefaults();
        log.info("First-run password configured");
        return sessionService.create();
    }

    public void changePassword(String currentToken, String currentPassword, String newPassword) {
        AppSettings settings = requireSettings();
        if (!passwordEncoder.matches(currentPassword, settings.getPasswordHash())) {
            throw ApiException.unauthorized("Current password is invalid");
        }
        validatePassword(newPassword);
        settings.setPasswordHash(passwordEncoder.encode(newPassword));
        settingsRepository.save(settings);
        sessionService.deleteOthers(currentToken);
        log.info("Password changed; other sessions invalidated");
    }

    public void logout(String token) {
        sessionService.delete(token);
    }

    public int sessionDays() {
        return properties.auth().sessionDays();
    }

    private boolean isSetupComplete() {
        return settingsRepository.findById(AppSettings.SINGLETON_ID)
                .map(settings -> settings.getPasswordHash() != null && !settings.getPasswordHash().isBlank())
                .orElse(false);
    }

    private AppSettings requireSettings() {
        return settingsRepository.findById(AppSettings.SINGLETON_ID)
                .filter(settings -> settings.getPasswordHash() != null && !settings.getPasswordHash().isBlank())
                .orElseThrow(() -> ApiException.conflict("Password setup is required"));
    }

    private static void validatePassword(String password) {
        if (password == null || password.length() < 8) {
            throw ApiException.badRequest("Password must be at least 8 characters");
        }
        if (password.length() > 72) {
            throw ApiException.badRequest("Password must be at most 72 characters");
        }
    }
}
