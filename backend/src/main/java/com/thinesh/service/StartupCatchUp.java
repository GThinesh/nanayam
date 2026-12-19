package com.thinesh.service;

import java.time.Clock;
import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Idempotent catch-up so a server that was off loses nothing. */
@Component
public class StartupCatchUp implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(StartupCatchUp.class);

    private final CategoryService categoryService;
    private final RecurringService recurringService;
    private final DepositService depositService;
    private final ExchangeRateService exchangeRateService;
    private final OrganisationService organisationService;
    private final CurrencyService currencyService;
    private final LegacyRateMigration legacyRateMigration;
    private final Clock clock;

    public StartupCatchUp(CategoryService categoryService, RecurringService recurringService,
                          DepositService depositService, ExchangeRateService exchangeRateService,
                          OrganisationService organisationService, CurrencyService currencyService,
                          LegacyRateMigration legacyRateMigration, Clock clock) {
        this.categoryService = categoryService;
        this.recurringService = recurringService;
        this.depositService = depositService;
        this.exchangeRateService = exchangeRateService;
        this.organisationService = organisationService;
        this.currencyService = currencyService;
        this.legacyRateMigration = legacyRateMigration;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        LocalDate today = LocalDate.now(clock);
        attempt("currency settings migration", currencyService::migrateSettings);
        attempt("legacy rate migration", legacyRateMigration::migrate);
        attempt("organisation migration", organisationService::migrateLegacyInstitutions);
        attempt("category seed", categoryService::seedDefaults);
        attempt("fixed-deposit maturity", () -> depositService.matureDue(today));
        attempt("recurring generation", () -> recurringService.generate(today));
        attempt("exchange-rate catch-up", exchangeRateService::startupCatchUp);
    }

    private void attempt(String step, Runnable action) {
        try {
            action.run();
        } catch (Exception exception) {
            log.warn("Startup catch-up step '{}' failed: {}", step, exception.toString());
        }
    }
}
