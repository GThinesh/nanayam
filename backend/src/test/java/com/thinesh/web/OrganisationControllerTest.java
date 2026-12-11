package com.thinesh.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.thinesh.domain.Organisation;
import com.thinesh.service.OrganisationService;
import com.thinesh.web.dto.Requests.OrganisationRequest;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class OrganisationControllerTest {

    private final OrganisationService service = mock(OrganisationService.class);
    private final OrganisationController controller = new OrganisationController(service);

    private static Organisation organisation() {
        return new Organisation("org-1", "Swedbank", "swedbank", "SE", false,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"));
    }

    @Test
    void listPassesTheArchiveFlagThrough() {
        when(service.list(true)).thenReturn(List.of(organisation()));

        List<Organisation> organisations = controller.list(true);

        assertThat(organisations).hasSize(1);
        verify(service).list(true);
    }

    @Test
    void createDelegatesToTheService() {
        OrganisationRequest request = new OrganisationRequest("Swedbank", "SE", null);
        when(service.create(request)).thenReturn(organisation());

        assertThat(controller.create(request).getName()).isEqualTo("Swedbank");
    }

    @Test
    void archiveReturnsNoContent() {
        assertThat(controller.archive("org-1").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        verify(service).archive("org-1");
    }
}
