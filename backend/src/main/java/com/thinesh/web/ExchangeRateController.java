package com.thinesh.web;

import com.thinesh.domain.CurrencyCode;
import com.thinesh.domain.ExchangeRate;
import com.thinesh.service.ExchangeRateService;
import com.thinesh.web.dto.Requests.ManualRateRequest;
import com.thinesh.web.dto.Responses.ConvertResult;
import com.thinesh.web.dto.Responses.GenerationResult;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/exchange-rates")
public class ExchangeRateController {

    private final ExchangeRateService exchangeRateService;

    public ExchangeRateController(ExchangeRateService exchangeRateService) {
        this.exchangeRateService = exchangeRateService;
    }

    @GetMapping
    public List<ExchangeRate> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now();
        LocalDate start = from != null ? from : end.minusDays(30);
        return exchangeRateService.series(start, end);
    }

    @GetMapping("/{date}")
    public ExchangeRate get(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return exchangeRateService.rateForDate(date)
                .orElseThrow(() -> ApiException.notFound("No exchange rate for " + date));
    }

    @PutMapping("/{date}")
    public ExchangeRate manualOverride(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @Valid @RequestBody ManualRateRequest request) {
        return exchangeRateService.manualOverride(date, request.rates());
    }

    @PostMapping("/refresh")
    public GenerationResult refresh() {
        return new GenerationResult(exchangeRateService.refreshLatest());
    }

    @PostMapping("/backfill")
    public GenerationResult backfill(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        int written = from == null || to == null
                ? exchangeRateService.fiveYearBackfill()
                : exchangeRateService.backfill(from, to);
        return new GenerationResult(written);
    }

    @GetMapping("/convert")
    public ConvertResult convert(
            @RequestParam BigDecimal amount,
            @RequestParam String from,
            @RequestParam String to,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        LocalDate effective = date != null ? date : LocalDate.now();
        return new ConvertResult(amount, CurrencyCode.normalize(from), CurrencyCode.normalize(to),
                effective, exchangeRateService.convert(amount, from, to, effective));
    }
}
