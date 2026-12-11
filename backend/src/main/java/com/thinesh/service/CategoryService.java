package com.thinesh.service;

import com.thinesh.domain.AuditAction;
import com.thinesh.domain.AuditEntityType;
import com.thinesh.domain.AppSettings;
import com.thinesh.domain.Category;
import com.thinesh.domain.CategoryKind;
import com.thinesh.domain.CurrencyCode;
import com.thinesh.repository.AppSettingsRepository;
import com.thinesh.repository.CategoryRepository;
import com.thinesh.repository.TransactionRepository;
import com.thinesh.web.ApiException;
import com.thinesh.web.dto.Requests.CategoryRequest;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CategoryService {

    private record Starter(String name, CategoryKind kind) {
    }

    private static final List<Starter> STARTERS = List.of(
            new Starter("Housing", CategoryKind.EXPENSE),
            new Starter("Groceries", CategoryKind.EXPENSE),
            new Starter("Transport", CategoryKind.EXPENSE),
            new Starter("Utilities", CategoryKind.EXPENSE),
            new Starter("Dining", CategoryKind.EXPENSE),
            new Starter("Health", CategoryKind.EXPENSE),
            new Starter("Shopping", CategoryKind.EXPENSE),
            new Starter("Entertainment", CategoryKind.EXPENSE),
            new Starter("Travel", CategoryKind.EXPENSE),
            new Starter("Fees", CategoryKind.EXPENSE),
            new Starter("Taxes", CategoryKind.EXPENSE),
            new Starter("Salary", CategoryKind.INCOME),
            new Starter("Interest", CategoryKind.INCOME),
            new Starter("Transfers", CategoryKind.TRANSFER),
            new Starter("Other", CategoryKind.EXPENSE));

    private final CategoryRepository repository;
    private final AppSettingsRepository settingsRepository;
    private final TransactionRepository transactionRepository;
    private final AuditService auditService;

    public CategoryService(CategoryRepository repository, AppSettingsRepository settingsRepository,
                           TransactionRepository transactionRepository, AuditService auditService) {
        this.repository = repository;
        this.settingsRepository = settingsRepository;
        this.transactionRepository = transactionRepository;
        this.auditService = auditService;
    }

    /** Seeds the starter set exactly once, tracked on the settings singleton. */
    public synchronized void seedDefaults() {
        AppSettings settings = settingsRepository.findById(AppSettings.SINGLETON_ID)
                .orElseGet(() -> new AppSettings(AppSettings.SINGLETON_ID, null, CurrencyCode.SEK, false));
        if (settings.isCategoriesSeeded()) {
            return;
        }
        if (repository.count() == 0) {
            int order = 10;
            for (Starter starter : STARTERS) {
                repository.save(new Category(UUID.randomUUID().toString(), starter.name(),
                        starter.kind(), null, false, order));
                order += 10;
            }
        }
        if (settings.getDefaultDisplayCurrency() == null) {
            settings.setDefaultDisplayCurrency(CurrencyCode.SEK);
        }
        settings.setCategoriesSeeded(true);
        settingsRepository.save(settings);
    }

    public List<Category> list(boolean includeArchived) {
        List<Category> categories = includeArchived
                ? repository.findAllByOrderBySortOrderAsc()
                : repository.findByArchivedFalseOrderBySortOrderAsc();
        return categories.stream()
                .sorted(Comparator.comparingInt(Category::getSortOrder).thenComparing(Category::getName))
                .toList();
    }

    public Category get(String id) {
        return repository.findById(id).orElseThrow(() -> ApiException.notFound("Category not found: " + id));
    }

    public Category create(CategoryRequest request) {
        String name = normalizeName(request.name());
        validateParent(null, request.parentId(), request.kind());
        ensureUniqueName(name, request.parentId(), null);
        int order = request.sortOrder() != null ? request.sortOrder() : nextSortOrder(request.parentId());
        Category category = new Category(UUID.randomUUID().toString(), name, request.kind(),
                request.parentId(), Boolean.TRUE.equals(request.archived()), order);
        Category saved = repository.save(category);
        auditService.record(AuditEntityType.CATEGORY, saved.getId(), AuditAction.CREATE,
                List.of(AuditService.change("name", null, name),
                        AuditService.change("kind", null, request.kind())));
        return saved;
    }

    public Category update(String id, CategoryRequest request) {
        Category existing = get(id);
        String name = normalizeName(request.name());
        validateParent(id, request.parentId(), request.kind());
        ensureUniqueName(name, request.parentId(), id);
        if (existing.getKind() != request.kind()) {
            if (repository.existsByParentId(id)) {
                throw ApiException.conflict("Cannot change kind while the category has children");
            }
            if (transactionRepository.existsByCategoryId(id)) {
                throw ApiException.conflict("Cannot change kind while transactions use this category");
            }
        }
        Category updated = new Category(id, name, request.kind(), request.parentId(),
                request.archived() != null ? request.archived() : existing.isArchived(),
                request.sortOrder() != null ? request.sortOrder() : existing.getSortOrder());
        Category saved = repository.save(updated);
        auditService.record(AuditEntityType.CATEGORY, id, AuditAction.UPDATE,
                List.of(AuditService.change("name", existing.getName(), name),
                        AuditService.change("kind", existing.getKind(), request.kind()),
                        AuditService.change("parentId", existing.getParentId(), request.parentId())));
        return saved;
    }

    /** Categories are hidden, never deleted. */
    public void archive(String id) {
        Category existing = get(id);
        if (existing.isArchived()) {
            return;
        }
        existing.setArchived(true);
        repository.save(existing);
        auditService.record(AuditEntityType.CATEGORY, id, AuditAction.UPDATE,
                List.of(AuditService.change("archived", false, true)));
    }

    public synchronized String findOrCreateInterestCategory() {
        Optional<Category> existing = repository.findRootByName("Interest");
        if (existing.isPresent()) {
            return existing.get().getId();
        }
        Category created = repository.save(new Category(UUID.randomUUID().toString(), "Interest",
                CategoryKind.INCOME, null, false, nextSortOrder(null)));
        auditService.record(AuditEntityType.CATEGORY, created.getId(), AuditAction.CREATE,
                List.of(AuditService.change("name", null, "Interest")));
        return created.getId();
    }

    public Category requireKind(String categoryId, CategoryKind kind) {
        Category category = get(categoryId);
        if (category.getKind() != kind) {
            throw ApiException.badRequest("Category " + category.getName() + " is not a " + kind + " category");
        }
        return category;
    }

    private void validateParent(String selfId, String parentId, CategoryKind kind) {
        if (parentId == null) {
            return;
        }
        if (parentId.equals(selfId)) {
            throw ApiException.badRequest("A category cannot be its own parent");
        }
        Category parent = repository.findById(parentId)
                .orElseThrow(() -> ApiException.badRequest("Parent category not found: " + parentId));
        if (parent.getParentId() != null) {
            throw ApiException.badRequest("Categories support at most two levels");
        }
        if (parent.getKind() != kind) {
            throw ApiException.badRequest("Child category kind must match its parent");
        }
    }

    private void ensureUniqueName(String name, String parentId, String selfId) {
        Optional<Category> sibling = parentId == null
                ? repository.findRootByName(name)
                : repository.findSibling(name, parentId);
        sibling.filter(category -> !category.getId().equals(selfId)).ifPresent(category -> {
            throw ApiException.conflict("A sibling category named " + name + " already exists");
        });
    }

    private int nextSortOrder(String parentId) {
        List<Category> siblings = parentId == null
                ? repository.findAllByOrderBySortOrderAsc().stream().filter(c -> c.getParentId() == null).toList()
                : repository.findByParentIdOrderBySortOrderAsc(parentId);
        return siblings.stream().mapToInt(Category::getSortOrder).max().orElse(0) + 10;
    }

    private static String normalizeName(String name) {
        String trimmed = name == null ? "" : name.trim();
        if (trimmed.isEmpty()) {
            throw ApiException.badRequest("Category name is required");
        }
        return trimmed;
    }
}
