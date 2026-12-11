import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { App } from "../App";
import type { Category } from "../types";

vi.mock("../api/client", () => import("./apiMock"));

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("transaction entry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an expense with its category, description and tags", async () => {
    const user = userEvent.setup();
    renderRoute("/transactions");
    await screen.findByRole("heading", { level: 1, name: "Transactions" });
    await screen.findByText("ICA Nära");

    const slip = screen.getByRole("complementary", { name: "New entry" });
    await within(slip).findByRole("option", { name: "Groceries" });
    await waitFor(() => {
      expect(within(slip).getByLabelText("Account")).toHaveValue("swedbank");
    });

    await user.type(within(slip).getByLabelText("Amount"), "482.35");
    await user.selectOptions(within(slip).getByLabelText("Category"), "groceries");
    await user.type(within(slip).getByLabelText("Description"), "ICA Nära");
    await user.type(within(slip).getByLabelText("Tags"), "weekly, food");
    await user.click(within(slip).getByRole("button", { name: "Record entry" }));

    await waitFor(() => {
      expect(api.transactions.create).toHaveBeenCalledTimes(1);
    });
    expect(api.transactions.create).toHaveBeenCalledWith({
      date: expect.any(String),
      type: "EXPENSE",
      accountId: "swedbank",
      amount: 482.35,
      categoryId: "groceries",
      description: "ICA Nära",
      tags: ["weekly", "food"],
    });
  });
});

describe("category archive and restore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("archives with DELETE and restores with an unarchived update", async () => {
    let categories: Category[] = [
      {
        id: "groceries",
        name: "Groceries",
        kind: "EXPENSE",
        archived: false,
        sortOrder: 20,
      },
      {
        id: "salary",
        name: "Salary",
        kind: "INCOME",
        archived: false,
        sortOrder: 40,
      },
    ];

    vi.mocked(api.categories.list).mockImplementation(async () => categories);
    vi.mocked(api.categories.remove).mockImplementation(async (id) => {
      categories = categories.map((category) =>
        category.id === id ? { ...category, archived: true } : category,
      );
    });
    vi.mocked(api.categories.update).mockImplementation(async (id, input) => {
      categories = categories.map((category) =>
        category.id === id
          ? {
              ...category,
              name: input.name,
              kind: input.kind,
              parentId: input.parentId,
              archived: input.archived ?? false,
            }
          : category,
      );
      return categories.find((category) => category.id === id) as Category;
    });

    const user = userEvent.setup();
    renderRoute("/categories");
    await screen.findByRole("heading", { level: 1, name: "Categories" });

    const groceries = await screen.findByText("Groceries", { selector: ".cat-name" });
    const row = groceries.closest(".cat-row") as HTMLElement;
    await user.click(within(row).getByRole("button", { name: "Archive" }));

    await waitFor(() => {
      expect(api.categories.remove).toHaveBeenCalledWith("groceries");
    });

    const restore = await screen.findByText("Restore");
    await user.click(restore);

    await waitFor(() => {
      expect(api.categories.update).toHaveBeenCalledWith("groceries", {
        name: "Groceries",
        kind: "EXPENSE",
        parentId: undefined,
        archived: false,
      });
    });
  });
});

describe("settings activity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows recent audit events with their field changes", async () => {
    vi.mocked(api.auditEvents.list).mockResolvedValue([
      {
        id: "audit-1",
        at: "2026-12-10T18:00:00Z",
        entityType: "ACCOUNT",
        entityId: "savings",
        action: "CREATE",
        changes: [{ field: "name", before: null, after: "Savings" }],
      },
    ]);

    renderRoute("/settings");
    await screen.findByRole("heading", { level: 1, name: "Settings" });

    expect(await screen.findByText("CREATE")).toBeInTheDocument();
    expect(screen.getByText("account")).toBeInTheDocument();
    expect(screen.getByText("name: — → Savings")).toBeInTheDocument();
  });
});
