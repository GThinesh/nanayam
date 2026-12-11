package com.thinesh.web;

import com.thinesh.domain.RecurringTemplate;
import com.thinesh.service.RecurringService;
import com.thinesh.web.dto.Requests.RecurringTemplateRequest;
import com.thinesh.web.dto.Responses.GenerationResult;
import com.thinesh.web.dto.Responses.ProjectionRow;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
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
@RequestMapping("/api/recurring-templates")
public class RecurringController {

    private final RecurringService recurringService;

    public RecurringController(RecurringService recurringService) {
        this.recurringService = recurringService;
    }

    @GetMapping
    public List<RecurringTemplate> list() {
        return recurringService.list();
    }

    @GetMapping("/{id}")
    public RecurringTemplate get(@PathVariable String id) {
        return recurringService.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RecurringTemplate create(@Valid @RequestBody RecurringTemplateRequest request) {
        return recurringService.create(request);
    }

    @PutMapping("/{id}")
    public RecurringTemplate update(@PathVariable String id,
                                    @Valid @RequestBody RecurringTemplateRequest request) {
        return recurringService.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        recurringService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/generate")
    public GenerationResult generate(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        int generated = asOf != null ? recurringService.generate(asOf) : recurringService.generateNow();
        return new GenerationResult(generated);
    }

    @GetMapping("/projection")
    public List<ProjectionRow> projection(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return recurringService.projection(from, to);
    }
}
