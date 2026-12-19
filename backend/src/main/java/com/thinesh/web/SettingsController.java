package com.thinesh.web;

import com.thinesh.service.CurrencyService;
import com.thinesh.web.dto.Requests.CurrencyRequest;
import com.thinesh.web.dto.Requests.SettingsRequest;
import com.thinesh.web.dto.Responses.Settings;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final CurrencyService currencyService;

    public SettingsController(CurrencyService currencyService) {
        this.currencyService = currencyService;
    }

    @GetMapping
    public Settings get() {
        return currencyService.view();
    }

    @PutMapping
    public Settings update(@Valid @RequestBody SettingsRequest request) {
        return currencyService.update(request);
    }

    @PostMapping("/currencies")
    public Settings addCurrency(@Valid @RequestBody CurrencyRequest request) {
        return currencyService.addCurrency(request.currency());
    }

    @DeleteMapping("/currencies/{currency}")
    public Settings removeCurrency(@PathVariable String currency) {
        return currencyService.removeCurrency(currency);
    }
}
