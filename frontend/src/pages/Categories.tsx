import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { PageHeader } from "../components/PageHeader";
import { Segmented, type SegmentedOption } from "../components/Segmented";
import { categoryColor, categoryKindLabel } from "../lib/categories";
import { messageFor } from "../lib/errors";
import { useResource } from "../lib/useResource";
import { useUi } from "../state/UiProvider";
import type { Category, CategoryFilter, CategoryKind } from "../types";

const KIND_FILTERS: readonly SegmentedOption<CategoryFilter>[] = [
  { value: "all", label: "All" },
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
];

const CATEGORY_KINDS: readonly SegmentedOption<CategoryKind>[] = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfer" },
];

function CategoryRow({
  category,
  parentName,
  archived = false,
  busy,
  onArchive,
  onRestore,
}: {
  category: Category;
  parentName?: string;
  archived?: boolean;
  busy: boolean;
  onArchive: (category: Category) => void;
  onRestore: (category: Category) => void;
}) {
  return (
    <div className="cat-row" data-archived={archived || undefined}>
      <span className="color-dot" style={{ background: categoryColor(category) }} />
      <div>
        <div className="cat-name">{category.name}</div>
        <div className="cat-sub">
          {parentName ? `Child of ${parentName}` : "Top level"}
          {archived ? " · archived" : ""}
        </div>
      </div>
      <div className="cat-count">{archived ? "—" : parentName ? "Child" : "Top level"}</div>
      <div className="cat-amount">{categoryKindLabel(category.kind)}</div>
      <div className="cat-actions">
        {archived ? (
          <button type="button" disabled={busy} onClick={() => onRestore(category)}>
            {busy ? "Restoring…" : "Restore"}
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => onArchive(category)}>
            {busy ? "Archiving…" : "Archive"}
          </button>
        )}
      </div>
    </div>
  );
}

export function Categories() {
  const { showToast } = useUi();
  const nameInput = useRef<HTMLInputElement>(null);
  const categories = useResource<Category[]>(
    (signal) => api.categories.list(true, signal),
    [],
  );
  const [kindFilter, setKindFilter] = useState<CategoryFilter>("all");
  const [name, setName] = useState("");
  const [parent, setParent] = useState("none");
  const [kind, setKind] = useState<CategoryKind>("EXPENSE");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const data = categories.data ?? [];

  const { topLevel, children, archived, parentNames } = useMemo(() => {
    const roots = data
      .filter((category) => !category.archived && !category.parentId)
      .sort((left, right) => left.sortOrder - right.sortOrder);
    const byParent = new Map<string, Category[]>();
    for (const category of data) {
      if (category.archived || !category.parentId) continue;
      const siblings = byParent.get(category.parentId) ?? [];
      siblings.push(category);
      byParent.set(category.parentId, siblings);
    }
    for (const siblings of byParent.values()) {
      siblings.sort((left, right) => left.sortOrder - right.sortOrder);
    }
    return {
      topLevel: roots,
      children: byParent,
      archived: data
        .filter((category) => category.archived)
        .sort((left, right) => left.sortOrder - right.sortOrder),
      parentNames: new Map(data.map((category) => [category.id, category.name])),
    };
  }, [data]);

  const parentOptions = topLevel.filter((category) => category.kind === kind);
  const visibleParents = topLevel.filter(
    (category) => kindFilter === "all" || category.kind.toLowerCase() === kindFilter,
  );

  useEffect(() => {
    if (parent === "none") return;
    if (!parentOptions.some((category) => category.id === parent)) {
      setParent("none");
    }
  }, [parent, parentOptions]);

  const focusName = () => {
    nameInput.current?.focus();
    nameInput.current?.scrollIntoView({ block: "center" });
  };

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (name.trim() === "") {
      setFormError("Category name is required.");
      return;
    }
    setSaving(true);
    try {
      await api.categories.create({
        name: name.trim(),
        kind,
        parentId: parent === "none" ? undefined : parent,
        archived: false,
      });
      setName("");
      setParent("none");
      showToast("Category added");
      categories.reload();
    } catch (caught) {
      setFormError(messageFor(caught));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(category: Category) {
    setActionError(null);
    setBusyId(category.id);
    try {
      await api.categories.remove(category.id);
      showToast("Category archived");
      categories.reload();
    } catch (caught) {
      setActionError(messageFor(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestore(category: Category) {
    setActionError(null);
    setBusyId(category.id);
    try {
      await api.categories.update(category.id, {
        name: category.name,
        kind: category.kind,
        parentId: category.parentId,
        archived: false,
      });
      showToast("Category restored");
      categories.reload();
    } catch (caught) {
      setActionError(messageFor(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader kicker="Structure" title="Categories">
        <button className="btn primary" type="button" onClick={focusName}>
          New category
        </button>
      </PageHeader>

      <div className="content">
        <p className="note" style={{ maxWidth: 780, margin: "0 0 8px" }}>
          Every entry gets one category. The kind drives the reports. Expenses count in cash flow,
          transfers stay out of it, income adds to it.
        </p>

        <div className="cols">
          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Category tree</h2>
                <Segmented
                  className="cat-kind"
                  options={KIND_FILTERS}
                  value={kindFilter}
                  onChange={setKindFilter}
                  ariaLabel="Filter by kind"
                />
              </div>

              {categories.error ? (
                <p className="form-error" role="alert">
                  {messageFor(categories.error)}
                </p>
              ) : null}
              {categories.loading && data.length === 0 ? (
                <p className="panel-sub" role="status">
                  Loading categories…
                </p>
              ) : null}
              {actionError ? (
                <p className="form-error" role="alert">
                  {actionError}
                </p>
              ) : null}

              <ul className="cat-tree">
                {visibleParents.map((category) => {
                  const categoryChildren = children.get(category.id) ?? [];
                  return (
                    <li key={category.id} data-kind={category.kind.toLowerCase()}>
                      <CategoryRow
                        category={category}
                        busy={busyId === category.id}
                        onArchive={handleArchive}
                        onRestore={handleRestore}
                      />
                      {categoryChildren.length > 0 ? (
                        <ul className="cat-children">
                          {categoryChildren.map((child) => (
                            <li key={child.id}>
                              <CategoryRow
                                category={child}
                                parentName={parentNames.get(child.parentId ?? "")}
                                busy={busyId === child.id}
                                onArchive={handleArchive}
                                onRestore={handleRestore}
                              />
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <details className="archived">
                <summary>Archived · {archived.length}</summary>
                <ul className="cat-tree">
                  {archived.map((category) => (
                    <li key={category.id}>
                      <CategoryRow
                        category={category}
                        parentName={parentNames.get(category.parentId ?? "")}
                        archived
                        busy={busyId === category.id}
                        onArchive={handleArchive}
                        onRestore={handleRestore}
                      />
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          </div>

          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">New category</h2>
                <span className="panel-sub">Two levels maximum</span>
              </div>
              <form className="slip-body" style={{ padding: 0 }} onSubmit={handleCreate}>
                <div className="field">
                  <label htmlFor="cat-name">Name</label>
                  <input
                    id="cat-name"
                    ref={nameInput}
                    placeholder="e.g. Insurance"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="cat-parent">Parent</label>
                  <select
                    id="cat-parent"
                    value={parent}
                    onChange={(event) => setParent(event.target.value)}
                  >
                    <option value="none">None, top level</option>
                    {parentOptions.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>Kind</label>
                  <Segmented
                    options={CATEGORY_KINDS}
                    value={kind}
                    onChange={setKind}
                    ariaLabel="Category kind"
                  />
                </div>

                {formError ? (
                  <p className="form-error" role="alert">
                    {formError}
                  </p>
                ) : null}

                <button className="btn primary" type="submit" disabled={saving}>
                  {saving ? "Adding…" : "Add category"}
                </button>
              </form>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">How kinds behave</h2>
              </div>
              <dl className="definition-list">
                <dt>Expense</dt>
                <dd>Subtracts from cash flow. Needs a category on each entry.</dd>
                <dt>Income</dt>
                <dd>Adds to cash flow. Salary, interest, other income.</dd>
                <dt>Transfer</dt>
                <dd>
                  Moves money between your accounts and stays out of both totals.
                </dd>
                <dt>Adjustment</dt>
                <dd>Not a category. It corrects a balance and carries a note.</dd>
              </dl>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
