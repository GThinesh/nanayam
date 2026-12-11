package com.thinesh.web;

import com.thinesh.domain.AppSettings;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.web.dto.Requests.SettingsRequest;
import com.thinesh.web.dto.Responses.Settings;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final AppSettingsRepository settingsRepository;

    public SettingsController(AppSettingsRepository settingsRepository) {
        this.settingsRepository = settingsRepository;
    }

    @GetMapping
    public Settings get() {
        return new Settings(current().getDefaultDisplayCurrency());
    }

    @PutMapping
    public Settings update(@Valid @RequestBody SettingsRequest request) {
        AppSettings settings = current();
        settings.setDefaultDisplayCurrency(request.defaultDisplayCurrency());
        return new Settings(settingsRepository.save(settings).getDefaultDisplayCurrency());
    }

    private AppSettings current() {
        return settingsRepository.findById(AppSettings.SINGLETON_ID)
                .orElseGet(() -> new AppSettings(AppSettings.SINGLETON_ID, null, CurrencyCode.SEK, false));
    }
}
