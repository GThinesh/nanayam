package com.thinesh.domain;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "categories")
@CompoundIndex(name = "category_parent_sort", def = "{'parentId': 1, 'sortOrder': 1}")
public class Category {

    @Id
    private String id;
    private String name;
    private CategoryKind kind;
    private String parentId;
    private boolean archived;
    private int sortOrder;

    public Category() {
    }

    public Category(String id, String name, CategoryKind kind, String parentId, boolean archived, int sortOrder) {
        this.id = id;
        this.name = name;
        this.kind = kind;
        this.parentId = parentId;
        this.archived = archived;
        this.sortOrder = sortOrder;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public CategoryKind getKind() {
        return kind;
    }

    public void setKind(CategoryKind kind) {
        this.kind = kind;
    }

    public String getParentId() {
        return parentId;
    }

    public void setParentId(String parentId) {
        this.parentId = parentId;
    }

    public boolean isArchived() {
        return archived;
    }

    public void setArchived(boolean archived) {
        this.archived = archived;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }
}
