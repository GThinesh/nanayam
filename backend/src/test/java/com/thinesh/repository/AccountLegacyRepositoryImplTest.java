package com.thinesh.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import org.bson.Document;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

class AccountLegacyRepositoryImplTest {

    private final MongoTemplate mongoTemplate = mock(MongoTemplate.class);
    private final AccountLegacyRepositoryImpl repository = new AccountLegacyRepositoryImpl(mongoTemplate);

    @Test
    void readsTheLegacyCollectionAndField() {
        when(mongoTemplate.find(any(Query.class), eq(Document.class), eq("accounts")))
                .thenReturn(List.of(new Document("_id", "acct-1").append("institution", "Swedbank")));

        List<AccountLegacyRepository.LegacyInstitution> rows = repository.findLegacyInstitutions();

        assertThat(rows)
                .containsExactly(new AccountLegacyRepository.LegacyInstitution("acct-1", "Swedbank"));
        ArgumentCaptor<Query> query = ArgumentCaptor.forClass(Query.class);
        verify(mongoTemplate).find(query.capture(), eq(Document.class), eq("accounts"));
        assertThat(query.getValue().getQueryObject()).containsKey("institution");
    }

    @Test
    void setsTheOrganisationAndUnsetsTheLegacyField() {
        repository.linkOrganisation("acct-1", "org-1");

        ArgumentCaptor<Query> query = ArgumentCaptor.forClass(Query.class);
        ArgumentCaptor<Update> update = ArgumentCaptor.forClass(Update.class);
        verify(mongoTemplate).updateFirst(query.capture(), update.capture(), eq("accounts"));

        assertThat(query.getValue().getQueryObject()).containsEntry("_id", "acct-1");
        Document updateObject = update.getValue().getUpdateObject();
        assertThat((Document) updateObject.get("$set")).containsEntry("organisationId", "org-1");
        assertThat((Document) updateObject.get("$unset")).containsKey("institution");
    }
}
