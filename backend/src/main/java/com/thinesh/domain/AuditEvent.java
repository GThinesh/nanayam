package com.thinesh.domain;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "audit_events")
@CompoundIndex(name = "audit_entity_at", def = "{'entityType': 1, 'entityId': 1, 'at': -1}")
public class AuditEvent {

    @Id
    private String id;
    private Instant at;
    private AuditEntityType entityType;
    private String entityId;
    private AuditAction action;
    private List<Map<String, Object>> changes;

    public AuditEvent() {
    }

    public AuditEvent(String id, Instant at, AuditEntityType entityType, String entityId,
                      AuditAction action, List<Map<String, Object>> changes) {
        this.id = id;
        this.at = at;
        this.entityType = entityType;
        this.entityId = entityId;
        this.action = action;
        this.changes = changes;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public Instant getAt() {
        return at;
    }

    public void setAt(Instant at) {
        this.at = at;
    }

    public AuditEntityType getEntityType() {
        return entityType;
    }

    public void setEntityType(AuditEntityType entityType) {
        this.entityType = entityType;
    }

    public String getEntityId() {
        return entityId;
    }

    public void setEntityId(String entityId) {
        this.entityId = entityId;
    }

    public AuditAction getAction() {
        return action;
    }

    public void setAction(AuditAction action) {
        this.action = action;
    }

    public List<Map<String, Object>> getChanges() {
        return changes;
    }

    public void setChanges(List<Map<String, Object>> changes) {
        this.changes = changes;
    }
}
