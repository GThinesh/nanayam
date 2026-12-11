package com.thinesh.repository;

import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.AuditEvent;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface AuditEventRepository extends MongoRepository<AuditEvent, String> {

    List<AuditEvent> findByEntityTypeAndEntityIdOrderByAtDesc(AuditEntityType entityType, String entityId);

    List<AuditEvent> findAllByOrderByAtDesc();
}
