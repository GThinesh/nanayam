package com.thinesh.web;

import com.thinesh.domain.AuditEvent;
import com.thinesh.repository.AuditEventRepository;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/audit-events")
public class AuditController {

    private static final int MAX_LIMIT = 200;

    private final AuditEventRepository auditEventRepository;

    public AuditController(AuditEventRepository auditEventRepository) {
        this.auditEventRepository = auditEventRepository;
    }

    @GetMapping
    public List<AuditEvent> list(@RequestParam(defaultValue = "100") int limit) {
        int capped = Math.max(0, Math.min(limit, MAX_LIMIT));
        return auditEventRepository.findAllByOrderByAtDesc().stream().limit(capped).toList();
    }
}
