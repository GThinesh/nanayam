import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const SCREENS = [
  { path: "/", heading: "Overview" },
  { path: "/transactions", heading: "Transactions" },
  { path: "/income", heading: "Income" },
  { path: "/analytics", heading: "Analytics" },
  { path: "/accounts", heading: "Accounts" },
  { path: "/deposit", heading: "Commercial Bank · 12 months" },
  { path: "/categories", heading: "Categories" },
  { path: "/organisations", heading: "Organisations" },
  { path: "/settings", heading: "Settings" },
];

describe("screens", () => {
  it.each(SCREENS)("renders $path", async ({ path, heading }) => {
    renderRoute(path);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
  });

  it("filters the transaction ledger by type", async () => {
    const user = userEvent.setup();
    renderRoute("/transactions");
    await screen.findByRole("heading", { level: 1, name: "Transactions" });

    expect(await screen.findByText("Salary", { selector: ".tx-desc" })).toBeInTheDocument();

    const filters = screen.getByRole("group", { name: "Filter by type" });
    await user.click(within(filters).getByRole("button", { name: "Transfer" }));

    expect(await screen.findByText("Transfer to Commercial Bank Savings")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText("Salary", { selector: ".tx-desc" })).not.toBeInTheDocument();
    });
  });

  it("renders every screen without calling fetch", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("the API client is mocked"));
    try {
      for (const screenDefinition of SCREENS) {
        const { unmount } = renderRoute(screenDefinition.path);
        await screen.findByRole("heading", {
          level: 1,
          name: screenDefinition.heading,
        });
        unmount();
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("filters the category tree by kind", async () => {
    const user = userEvent.setup();
    renderRoute("/categories");
    await screen.findByRole("heading", { level: 1, name: "Categories" });

    expect(await screen.findByText("Groceries", { selector: ".cat-name" })).toBeInTheDocument();

    const filter = screen.getByRole("group", { name: "Filter by kind" });
    await user.click(within(filter).getByRole("button", { name: "Income" }));

    expect(screen.queryByText("Groceries", { selector: ".cat-name" })).not.toBeInTheDocument();
    expect(await screen.findByText("Salary", { selector: ".cat-name" })).toBeInTheDocument();
  });
});
