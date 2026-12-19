package com.thinesh.service;

import com.thinesh.domain.CurrencyCode;
import java.util.Map;
import org.bson.Document;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

/**
 * Rewrites legacy exchange-rate documents ({@code sek}/{@code lkr} columns)
 * into the pluggable {@code rates}/{@code sources} maps. Idempotent: only
 * touches documents that still carry the legacy fields.
 */
@Component
public class LegacyRateMigration {

    private static final Logger log = LoggerFactory.getLogger(LegacyRateMigration.class);
    private static final String COLLECTION = "exchange_rates";

    private final MongoTemplate mongoTemplate;

    public LegacyRateMigration(MongoTemplate mongoTemplate) {
        this.mongoTemplate = mongoTemplate;
    }

    public int migrate() {
        int migrated = 0;
        for (Document doc : mongoTemplate.findAll(Document.class, COLLECTION)) {
            boolean hasLegacy = doc.get("sek") != null || doc.get("lkr") != null;
            if (!hasLegacy) {
                continue;
            }
            Document rates = doc.get("rates", Document.class);
            rates = rates == null ? new Document() : new Document(rates);
            Document sources = doc.get("sources", Document.class);
            sources = sources == null ? new Document() : new Document(sources);
            String legacySource = doc.getString("source");
            if (doc.get("sek") != null) {
                rates.putIfAbsent(CurrencyCode.SEK, doc.get("sek"));
                if (legacySource != null) {
                    sources.putIfAbsent(CurrencyCode.SEK, legacySource);
                }
            }
            if (doc.get("lkr") != null) {
                rates.putIfAbsent(CurrencyCode.LKR, doc.get("lkr"));
                if (legacySource != null) {
                    sources.putIfAbsent(CurrencyCode.LKR, legacySource);
                }
            }
            Update update = new Update()
                    .set("rates", rates)
                    .set("sources", sources)
                    .unset("sek")
                    .unset("lkr");
            mongoTemplate.updateFirst(
                    Query.query(Criteria.where("_id").is(doc.get("_id"))), update, COLLECTION);
            migrated++;
        }
        if (migrated > 0) {
            log.info("Migrated {} legacy exchange-rate documents to pluggable rates", migrated);
        }
        return migrated;
    }
}
