import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import type { AccountRecord } from "../api/client";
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

describe("account combobox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists the last four used accounts and expands to all from the last option", async () => {
    const accounts: AccountRecord[] = Array.from({ length: 6 }, (_, index) => ({
      id: `acc-${index + 1}`,
      name: `Account ${index + 1}`,
      type: "SAVINGS",
      currency: "SEK",
      openingBalance: 0,
      openingDate: "2026-01-01",
      status: "ACTIVE",
    }));
    vi.mocked(api.accounts.list).mockResolvedValueOnce(accounts);
    localStorage.setItem(
      "nanayam-recent-account-ids",
      JSON.stringify(["acc-5", "acc-4", "acc-3", "acc-2", "acc-1"]),
    );

    const user = userEvent.setup();
    renderRoute("/transactions");
    await screen.findByRole("heading", { level: 1, name: "Transactions" });
    const slip = await screen.findByRole("complementary", { name: "New entry" });
    const combo = within(slip).getByRole("combobox", { name: "Account" });

    await user.click(combo);
    const listbox = within(slip).getByRole("listbox");
    const initial = within(listbox).getAllByRole("option");
    expect(initial).toHaveLength(5);
    expect(initial[0]).toHaveTextContent("Account 5");
    expect(initial[3]).toHaveTextContent("Account 2");
    expect(initial[4]).toHaveTextContent("Search all accounts…");

    await user.click(initial[4]);
    const expanded = within(within(slip).getByRole("listbox")).getAllByRole("option");
    expect(expanded).toHaveLength(6);
    expect(expanded[5]).toHaveTextContent("Account 6");
    expect(within(slip).queryByText("Search all accounts…")).not.toBeInTheDocument();

    await user.type(combo, "Account 6");
    const filtered = within(within(slip).getByRole("listbox")).getAllByRole("option");
    expect(filtered).toHaveLength(1);
    await user.click(filtered[0]);
    expect(combo).toHaveValue("Account 6 · SEK");
  });

  it("uses the recent accounts setting from Settings", async () => {
    const user = userEvent.setup();
    renderRoute("/settings");
    await screen.findByRole("heading", { level: 1, name: "Settings" });

    const select = screen.getByLabelText("Recent accounts");
    expect(select).toHaveValue("4");
    await user.selectOptions(select, "6");
    expect(localStorage.getItem("nanayam-account-picker-limit")).toBe("6");
  });
});

describe("transaction editing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("edits a manual transaction from the row actions next to Delete", async () => {
    const user = userEvent.setup();
    renderRoute("/transactions");
    await screen.findByRole("heading", { level: 1, name: "Transactions" });

    const description = await screen.findByText("ICA Nära", { selector: ".tx-desc" });
    const row = description.closest(".tx-row") as HTMLElement;
    expect(within(row).getByRole("button", { name: "Delete" })).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Edit" }));

    const slip = await screen.findByRole("complementary", { name: "Edit entry" });
    await waitFor(() => {
      expect(within(slip).getByLabelText("Amount")).toHaveValue(482.35);
    });
    expect(within(slip).getByLabelText("Account")).toHaveValue("Swedbank Everyday · SEK");

    await user.clear(within(slip).getByLabelText("Amount"));
    await user.type(within(slip).getByLabelText("Amount"), "500");
    await user.clear(within(slip).getByLabelText("Description"));
    await user.type(within(slip).getByLabelText("Description"), "ICA Supermarket");
    await user.click(within(slip).getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(api.transactions.update).toHaveBeenCalledWith("tx-003", {
        date: "2026-12-03",
        type: "EXPENSE",
        accountId: "swedbank",
        amount: 500,
        categoryId: "groceries",
        description: "ICA Supermarket",
        tags: ["weekly"],
      });
    });
    expect(await screen.findByRole("complementary", { name: "New entry" })).toBeInTheDocument();
  });
});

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
      expect(within(slip).getByLabelText("Account")).toHaveValue("Swedbank Everyday · SEK");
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
