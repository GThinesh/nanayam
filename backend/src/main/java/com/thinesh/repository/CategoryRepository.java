package com.thinesh.repository;

import com.thinesh.domain.Category;
import com.thinesh.domain.CategoryKind;
import java.util.List;
import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;

public interface CategoryRepository extends MongoRepository<Category, String> {

    List<Category> findByArchivedFalseOrderBySortOrderAsc();

    List<Category> findAllByOrderBySortOrderAsc();

    List<Category> findByParentIdOrderBySortOrderAsc(String parentId);

    List<Category> findByKindOrderBySortOrderAsc(CategoryKind kind);

    @Query("{ 'name': ?0, 'parentId': ?1 }")
    Optional<Category> findSibling(String name, String parentId);

    @Query("{ 'name': ?0, 'parentId': null }")
    Optional<Category> findRootByName(String name);

    boolean existsByParentId(String parentId);

    boolean existsByName(String name);
}
