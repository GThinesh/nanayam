package com.thinesh.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.thinesh.domain.CurrencyCode;
import com.thinesh.service.CurrencyService;
import com.thinesh.web.dto.Requests.CurrencyRequest;
import com.thinesh.web.dto.Requests.SettingsRequest;
import com.thinesh.web.dto.Responses.Settings;
import java.util.List;
import org.junit.jupiter.api.Test;

class SettingsControllerTest {

    private final CurrencyService currencyService = mock(CurrencyService.class);
    private final SettingsController controller = new SettingsController(currencyService);

    @Test
    void getReturnsTheCurrencyView() {
        Settings view = new Settings(CurrencyCode.SEK, CurrencyCode.USD,
                List.of(CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD));
        when(currencyService.view()).thenReturn(view);

        assertThat(controller.get()).isEqualTo(view);
    }

    @Test
    void updateDelegatesToTheCurrencyService() {
        Settings updated = new Settings(CurrencyCode.USD, CurrencyCode.USD,
                List.of(CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD));
        SettingsRequest request = new SettingsRequest(CurrencyCode.USD, null);
        when(currencyService.update(any())).thenReturn(updated);

        assertThat(controller.update(request)).isEqualTo(updated);
        verify(currencyService).update(request);
    }

    @Test
    void addCurrencyDelegatesToTheCurrencyService() {
        Settings updated = new Settings(CurrencyCode.SEK, CurrencyCode.SEK,
                List.of(CurrencyCode.SEK, CurrencyCode.LKR, CurrencyCode.USD, "EUR"));
        when(currencyService.addCurrency("EUR")).thenReturn(updated);

        assertThat(controller.addCurrency(new CurrencyRequest("EUR"))).isEqualTo(updated);
        verify(currencyService).addCurrency("EUR");
    }

    @Test
    void removeCurrencyDelegatesToTheCurrencyService() {
        Settings updated = new Settings(CurrencyCode.SEK, CurrencyCode.SEK,
                List.of(CurrencyCode.SEK, CurrencyCode.USD));
        when(currencyService.removeCurrency("LKR")).thenReturn(updated);

        assertThat(controller.removeCurrency("LKR")).isEqualTo(updated);
        verify(currencyService).removeCurrency("LKR");
    }
}
