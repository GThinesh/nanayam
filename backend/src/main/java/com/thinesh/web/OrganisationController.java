package com.thinesh.web;

import com.thinesh.domain.Organisation;
import com.thinesh.service.OrganisationService;
import com.thinesh.web.dto.Requests.OrganisationRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/organisations")
public class OrganisationController {

    private final OrganisationService organisationService;

    public OrganisationController(OrganisationService organisationService) {
        this.organisationService = organisationService;
    }

    @GetMapping
    public List<Organisation> list(@RequestParam(defaultValue = "false") boolean includeArchived) {
        return organisationService.list(includeArchived);
    }

    @GetMapping("/{id}")
    public Organisation get(@PathVariable String id) {
        return organisationService.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Organisation create(@Valid @RequestBody OrganisationRequest request) {
        return organisationService.create(request);
    }

    @PutMapping("/{id}")
    public Organisation update(@PathVariable String id, @Valid @RequestBody OrganisationRequest request) {
        return organisationService.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> archive(@PathVariable String id) {
        organisationService.archive(id);
        return ResponseEntity.noContent().build();
    }
}
