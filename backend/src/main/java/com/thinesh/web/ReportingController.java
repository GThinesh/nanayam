package com.thinesh.web;

import com.thinesh.domain.CurrencyCode;
import com.thinesh.service.ReportingService;
import com.thinesh.web.dto.Responses.CashFlowRow;
import com.thinesh.web.dto.Responses.DepositScheduleRow;
import com.thinesh.web.dto.Responses.IncomeProjection;
import com.thinesh.web.dto.Responses.NetWorthAttribution;
import com.thinesh.web.dto.Responses.NetWorthSeries;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports")
public class ReportingController {

    private final ReportingService reportingService;

    public ReportingController(ReportingService reportingService) {
        this.reportingService = reportingService;
    }

    @GetMapping("/net-worth")
    public NetWorthSeries netWorth(
            @RequestParam(required = false) CurrencyCode currency,
            @RequestParam(defaultValue = "1Y") String range,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return reportingService.netWorth(currency, range, asOf);
    }

    @GetMapping("/cash-flow")
    public List<CashFlowRow> cashFlow(
            @RequestParam(required = false) CurrencyCode currency,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reportingService.cashFlow(currency, from, to);
    }

    @GetMapping("/deposits")
    public List<DepositScheduleRow> deposits(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return reportingService.deposits(asOf);
    }

    @GetMapping("/income")
    public IncomeProjection income(
            @RequestParam(required = false) CurrencyCode currency,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reportingService.income(currency, from, to);
    }

    @GetMapping("/attribution")
    public NetWorthAttribution attribution(
            @RequestParam(required = false) CurrencyCode currency,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reportingService.attribution(currency, from, to);
    }
}
