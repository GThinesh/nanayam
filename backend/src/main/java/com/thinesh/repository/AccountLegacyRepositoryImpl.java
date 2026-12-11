package com.thinesh.repository;

import java.util.List;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

public class AccountLegacyRepositoryImpl implements AccountLegacyRepository {

    private final MongoTemplate mongoTemplate;

    public AccountLegacyRepositoryImpl(MongoTemplate mongoTemplate) {
        this.mongoTemplate = mongoTemplate;
    }

    @Override
    public List<LegacyInstitution> findLegacyInstitutions() {
        Query query = new Query(Criteria.where("institution").exists(true).ne(null));
        query.fields().include("institution");
        return mongoTemplate.find(query, Document.class, "accounts").stream()
                .map(document -> new LegacyInstitution(document.getString("_id"),
                        document.getString("institution")))
                .toList();
    }

    @Override
    public void linkOrganisation(String accountId, String organisationId) {
        Query query = new Query(Criteria.where("_id").is(accountId));
        Update update = new Update().set("organisationId", organisationId).unset("institution");
        mongoTemplate.updateFirst(query, update, "accounts");
    }
}
