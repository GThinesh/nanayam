package com.thinesh.service;

import com.thinesh.domain.AuditAction;
import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.AuditEvent;
import com.thinesh.repository.AuditEventRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Append-only audit trail for dated data. */
@Service
public class AuditService {

    private final AuditEventRepository repository;
    private final Clock clock;

    public AuditService(AuditEventRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public void record(AuditEntityType entityType, String entityId, AuditAction action,
                       List<Map<String, Object>> changes) {
        List<Map<String, Object>> safeChanges = changes == null ? List.of() : List.copyOf(changes);
        repository.save(new AuditEvent(UUID.randomUUID().toString(), Instant.now(clock),
                entityType, entityId, action, safeChanges));
    }

    /** A single field change. {@code before}/{@code after} may be null. */
    public static Map<String, Object> change(String field, Object before, Object after) {
        Map<String, Object> change = new LinkedHashMap<>();
        change.put("field", field);
        change.put("before", before);
        change.put("after", after);
        return change;
    }
}
