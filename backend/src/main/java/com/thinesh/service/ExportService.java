package com.thinesh.service;

import com.thinesh.domain.Account;
import com.thinesh.domain.AppSettings;
import com.thinesh.domain.Category;
import com.thinesh.domain.Transaction;
import com.thinesh.repository.AccountRepository;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.repository.AuditEventRepository;
import com.thinesh.repository.CategoryRepository;
import com.thinesh.repository.ExchangeRateRepository;
import com.thinesh.repository.OrganisationRepository;
import com.thinesh.repository.RecurringTemplateRepository;
import com.thinesh.repository.TransactionRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class ExportService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;
    private final OrganisationRepository organisationRepository;
    private final RecurringTemplateRepository templateRepository;
    private final ExchangeRateRepository exchangeRateRepository;
    private final AuditEventRepository auditEventRepository;
    private final AppSettingsRepository settingsRepository;
    private final Clock clock;

    public ExportService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                         CategoryRepository categoryRepository, OrganisationRepository organisationRepository,
                         RecurringTemplateRepository templateRepository,
                         ExchangeRateRepository exchangeRateRepository,
                         AuditEventRepository auditEventRepository,
                         AppSettingsRepository settingsRepository, Clock clock) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
        this.organisationRepository = organisationRepository;
        this.templateRepository = templateRepository;
        this.exchangeRateRepository = exchangeRateRepository;
        this.auditEventRepository = auditEventRepository;
        this.settingsRepository = settingsRepository;
        this.clock = clock;
    }

    /** Full export. Sessions and the password hash are never included. */
    public Map<String, Object> exportAll() {
        Map<String, Object> export = new LinkedHashMap<>();
        export.put("exportedAt", Instant.now(clock));
        export.put("accounts", accountRepository.findAll());
        export.put("organisations", organisationRepository.findAll());
        export.put("transactions", transactionRepository.findAllByOrderByDateAsc());
        export.put("categories", categoryRepository.findAllByOrderBySortOrderAsc());
        export.put("recurringTemplates", templateRepository.findAllByOrderByStartDateAsc());
        export.put("exchangeRates", exchangeRateRepository.findAllByOrderByDateAsc());
        export.put("auditEvents", auditEventRepository.findAllByOrderByAtDesc());
        export.put("settings", redactedSettings());
        return export;
    }

    public String transactionsCsv() {
        Map<String, String> accountNames = accountRepository.findAll().stream()
                .collect(Collectors.toMap(Account::getId, Account::getName));
        Map<String, String> categoryNames = categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getId, Category::getName));

        StringBuilder csv = new StringBuilder();
        csv.append("date,type,source,accountId,accountName,amount,currency,toAccountId,toAccountName,")
                .append("toAmount,impliedRate,categoryId,categoryName,description,tags,")
                .append("recurringTemplateId,periodKey,fdAccountId\n");
        for (Transaction transaction : transactionRepository.findAllByOrderByDateAsc()) {
            List<String> row = List.of(
                    value(transaction.getDate()),
                    value(transaction.getType()),
                    value(transaction.getSource()),
                    value(transaction.getAccountId()),
                    value(accountNames.get(transaction.getAccountId())),
                    value(transaction.getAmount()),
                    value(transaction.getCurrency()),
                    value(transaction.getToAccountId()),
                    value(accountNames.get(transaction.getToAccountId())),
                    value(transaction.getToAmount()),
                    value(transaction.getImpliedRate()),
                    value(transaction.getCategoryId()),
                    value(categoryNames.get(transaction.getCategoryId())),
                    value(transaction.getDescription()),
                    transaction.getTags() == null ? "" : String.join(";", transaction.getTags()),
                    value(transaction.getRecurringTemplateId()),
                    value(transaction.getPeriodKey()),
                    value(transaction.getFdAccountId()));
            for (int index = 0; index < row.size(); index++) {
                if (index > 0) {
                    csv.append(',');
                }
                csv.append(escape(row.get(index)));
            }
            csv.append('\n');
        }
        return csv.toString();
    }

    private Map<String, Object> redactedSettings() {
        return settingsRepository.findById(AppSettings.SINGLETON_ID)
                .map(settings -> {
                    Map<String, Object> map = new LinkedHashMap<>();
                    map.put("id", settings.getId());
                    map.put("defaultDisplayCurrency", settings.getDefaultDisplayCurrency());
                    map.put("displayCurrency", settings.getDisplayCurrency());
                    map.put("currencies", settings.getCurrencies());
                    map.put("categoriesSeeded", settings.isCategoriesSeeded());
                    return map;
                })
                .orElseGet(LinkedHashMap::new);
    }

    private static String value(Object value) {
        return value == null ? "" : value.toString();
    }

    private static String escape(String value) {
        if (value.indexOf(',') < 0 && value.indexOf('"') < 0
                && value.indexOf('\n') < 0 && value.indexOf('\r') < 0) {
            return value;
        }
        return '"' + value.replace("\"", "\"\"") + '"';
    }
}
