package com.thinesh.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.thinesh.domain.AuditAction;
import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.AuditEvent;
import com.thinesh.repository.AuditEventRepository;
import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class AuditControllerTest {

    private final AuditEventRepository repository = mock(AuditEventRepository.class);
    private final AuditController controller = new AuditController(repository);

    @Test
    void listHonoursTheRequestedLimit() {
        when(repository.findAllByOrderByAtDesc()).thenReturn(events(250));

        List<AuditEvent> result = controller.list(100);

        assertThat(result).hasSize(100);
    }

    @Test
    void listCapsTheLimitAtTwoHundred() {
        when(repository.findAllByOrderByAtDesc()).thenReturn(events(250));

        List<AuditEvent> result = controller.list(500);

        assertThat(result).hasSize(200);
    }

    @Test
    void listReturnsEverythingBelowTheCap() {
        when(repository.findAllByOrderByAtDesc()).thenReturn(events(3));

        List<AuditEvent> result = controller.list(10);

        assertThat(result).hasSize(3);
    }

    @Test
    void listClampsNegativeLimitsToEmpty() {
        when(repository.findAllByOrderByAtDesc()).thenReturn(events(5));

        assertThat(controller.list(-1)).isEmpty();
    }

    @Test
    void listKeepsTheRepositoryOrder() {
        List<AuditEvent> ordered = events(4);
        when(repository.findAllByOrderByAtDesc()).thenReturn(ordered);

        List<AuditEvent> result = controller.list(4);

        assertThat(result).containsExactlyElementsOf(ordered);
    }

    private static List<AuditEvent> events(int count) {
        return IntStream.range(0, count)
                .mapToObj(index -> new AuditEvent(
                        "event-" + index,
                        Instant.parse("2026-12-10T00:00:00Z").plusSeconds(index),
                        AuditEntityType.ACCOUNT,
                        "account-" + index,
                        AuditAction.UPDATE,
                        List.of()))
                .toList();
    }
}
