package com.thinesh.service;

import com.thinesh.security.SessionService;
import java.time.Clock;
import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class JobScheduler {

    private static final Logger log = LoggerFactory.getLogger(JobScheduler.class);

    private final RecurringService recurringService;
    private final DepositService depositService;
    private final ExchangeRateService exchangeRateService;
    private final SessionService sessionService;
    private final Clock clock;

    public JobScheduler(RecurringService recurringService, DepositService depositService,
                        ExchangeRateService exchangeRateService, SessionService sessionService,
                        Clock clock) {
        this.recurringService = recurringService;
        this.depositService = depositService;
        this.exchangeRateService = exchangeRateService;
        this.sessionService = sessionService;
        this.clock = clock;
    }

    @Scheduled(cron = "0 5 0 * * *", zone = "Europe/Stockholm")
    public void dailyMaintenance() {
        LocalDate today = LocalDate.now(clock);
        try {
            int generated = recurringService.generate(today);
            int matured = depositService.matureDue(today);
            sessionService.purgeExpired();
            log.info("Daily maintenance: {} recurring rows, {} deposits matured", generated, matured);
        } catch (Exception exception) {
            log.error("Daily maintenance failed", exception);
        }
    }

    @Scheduled(cron = "0 0 7 * * *", zone = "Europe/Stockholm")
    public void dailyRates() {
        try {
            int written = exchangeRateService.startupCatchUp();
            log.info("Daily rate catch-up wrote {} exchange rate rows", written);
        } catch (Exception exception) {
            log.error("Daily rate catch-up failed", exception);
        }
    }
}
