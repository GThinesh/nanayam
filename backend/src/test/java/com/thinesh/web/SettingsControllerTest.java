package com.thinesh.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.thinesh.domain.AppSettings;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.web.dto.Requests.SettingsRequest;
import com.thinesh.web.dto.Responses.Settings;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class SettingsControllerTest {

    private final AppSettingsRepository repository = mock(AppSettingsRepository.class);
    private final SettingsController controller = new SettingsController(repository);

    @Test
    void getReturnsSekWhenSettingsAreMissing() {
        when(repository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.empty());

        Settings settings = controller.get();

        assertThat(settings.defaultDisplayCurrency()).isEqualTo(CurrencyCode.SEK);
        verify(repository, never()).save(any());
    }

    @Test
    void getReturnsTheStoredCurrency() {
        AppSettings stored = new AppSettings(AppSettings.SINGLETON_ID, "hash", CurrencyCode.LKR, true);
        when(repository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.of(stored));

        Settings settings = controller.get();

        assertThat(settings.defaultDisplayCurrency()).isEqualTo(CurrencyCode.LKR);
    }

    @Test
    void updateCreatesSettingsWhenMissingAndChangesOnlyTheCurrency() {
        when(repository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.empty());
        when(repository.save(any(AppSettings.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Settings settings = controller.update(new SettingsRequest(CurrencyCode.USD));

        assertThat(settings.defaultDisplayCurrency()).isEqualTo(CurrencyCode.USD);
        ArgumentCaptor<AppSettings> saved = ArgumentCaptor.forClass(AppSettings.class);
        verify(repository).save(saved.capture());
        assertThat(saved.getValue().getId()).isEqualTo(AppSettings.SINGLETON_ID);
        assertThat(saved.getValue().getDefaultDisplayCurrency()).isEqualTo(CurrencyCode.USD);
        assertThat(saved.getValue().getPasswordHash()).isNull();
        assertThat(saved.getValue().isCategoriesSeeded()).isFalse();
    }

    @Test
    void updateKeepsThePasswordHashAndSeedFlag() {
        AppSettings stored = new AppSettings(AppSettings.SINGLETON_ID, "hash", CurrencyCode.SEK, true);
        when(repository.findById(AppSettings.SINGLETON_ID)).thenReturn(Optional.of(stored));
        when(repository.save(any(AppSettings.class))).thenAnswer(invocation -> invocation.getArgument(0));

        controller.update(new SettingsRequest(CurrencyCode.LKR));

        ArgumentCaptor<AppSettings> saved = ArgumentCaptor.forClass(AppSettings.class);
        verify(repository).save(saved.capture());
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("hash");
        assertThat(saved.getValue().isCategoriesSeeded()).isTrue();
        assertThat(saved.getValue().getDefaultDisplayCurrency()).isEqualTo(CurrencyCode.LKR);
    }
}
