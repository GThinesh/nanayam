package com.thinesh.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class CurrencyServiceTest {

    private final AppSettingsRepository settingsRepository = mock(AppSettingsRepository.class);
    private final AccountRepository accountRepository = mock(AccountRepository.class);
    private final ExchangeRateService exchangeRateService = mock(ExchangeRateService.class);
    private final CurrencyService service =
            new CurrencyService(settingsRepository, accountRepository, exchangeRateService);
    private AppSettings settings;

    @BeforeEach
    void setUp() {
        settings = new AppSettings(AppSettings.SINGLETON_ID, "hash", CurrencyCode.SEK, true);
        settings.setCurrencies(new ArrayList<>(List.of(CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD)));
        settings.setDisplayCurrency(CurrencyCode.SEK);
        when(settingsRepository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.of(settings));
        when(settingsRepository.save(any(AppSettings.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(accountRepository.findByCurrency(any())).thenReturn(List.of());
    }

    @Test
    void missingSettingsFallBackToTheDefaultCurrencies() {
        when(settingsRepository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.empty());

        Settings view = service.view();

        assertThat(view.defaultDisplayCurrency()).isEqualTo(CurrencyCode.SEK);
        assertThat(view.displayCurrency()).isEqualTo(CurrencyCode.SEK);
        assertThat(view.currencies()).containsExactly(CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD);
        verify(settingsRepository, never()).save(any());
    }

    @Test
    void addingACurrencyLoadsItsHistoryAndPersistsIt() {
        Settings view = service.addCurrency("eur");

        assertThat(view.currencies()).containsExactly(
                CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD, "EUR");
        assertThat(settings.getCurrencies()).contains("EUR");
        verify(exchangeRateService).loadCurrencyHistory("EUR");
        verify(settingsRepository).save(settings);
    }

    @Test
    void addingAnAlreadySupportedCurrencyIsRejected() {
        assertThatThrownBy(() -> service.addCurrency("SEK"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("already supported");
        verify(exchangeRateService, never()).loadCurrencyHistory(any());
    }

    @Test
    void addingAnInvalidCodeIsRejectedBeforeSaving() {
        assertThatThrownBy(() -> service.addCurrency("eu"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("three letters");
        verify(settingsRepository, never()).save(any());
    }

    @Test
    void failedRateLoadRollsBackTheAddedCurrency() {
        when(exchangeRateService.loadCurrencyHistory("ZZZ"))
                .thenThrow(ApiException.badRequest("No exchange rate found for ZZZ"));

        assertThatThrownBy(() -> service.addCurrency("ZZZ"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("No exchange rate");

        assertThat(settings.getCurrencies())
                .containsExactly(CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD);
    }

    @Test
    void aCurrencyLinkedToAnAccountCannotBeRemoved() {
        when(accountRepository.findByCurrency("LKR")).thenReturn(List.of(mock(Account.class)));

        assertThatThrownBy(() -> service.removeCurrency("LKR"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("linked to 1 account");
        assertThat(settings.getCurrencies()).contains("LKR");
        verify(settingsRepository, never()).save(any());
    }

    @Test
    void theDefaultCurrencyCannotBeRemoved() {
        assertThatThrownBy(() -> service.removeCurrency("SEK"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("default display currency");
        assertThat(settings.getCurrencies()).contains("SEK");
    }

    @Test
    void removingTheDisplayedCurrencyFallsBackToTheDefault() {
        settings.setCurrencies(new ArrayList<>(List.of(CurrencyCode.SEK, "EUR")));
        settings.setDisplayCurrency("EUR");

        Settings view = service.removeCurrency("EUR");

        assertThat(view.currencies()).containsExactly(CurrencyCode.SEK);
        assertThat(view.displayCurrency()).isEqualTo(CurrencyCode.SEK);
    }

    @Test
    void updateValidatesAndStoresBothCurrencies() {
        Settings view = service.update(new SettingsRequest(CurrencyCode.USD, CurrencyCode.LKR));

        assertThat(view.defaultDisplayCurrency()).isEqualTo(CurrencyCode.USD);
        assertThat(view.displayCurrency()).isEqualTo(CurrencyCode.LKR);
    }

    @Test
    void updateRejectsAnUnsupportedCurrency() {
        assertThatThrownBy(() -> service.update(new SettingsRequest("EUR", null)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("not supported");
    }

    @Test
    void migrationFillsMissingFieldsOnLegacySettings() {
        AppSettings legacy = new AppSettings(AppSettings.SINGLETON_ID, "hash", CurrencyCode.SEK, true);
        when(settingsRepository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.of(legacy));

        service.migrateSettings();

        verify(settingsRepository).save(legacy);
        assertThat(legacy.getCurrencies())
                .containsExactly(CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD);
        assertThat(legacy.getDisplayCurrency()).isEqualTo(CurrencyCode.SEK);
    }
}
