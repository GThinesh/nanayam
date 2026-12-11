import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

function renderRecurring() {
  return render(
    <MemoryRouter initialEntries={["/recurring"]}>
      <App />
    </MemoryRouter>,
  );
}

async function waitForForm() {
  await screen.findByRole("heading", { level: 1, name: "Recurring" });
  await waitFor(() => {
    expect(screen.getByLabelText("Account")).toHaveValue("swedbank");
  });
  await waitFor(() => {
    expect(
      within(screen.getByLabelText("Category")).getByRole("option", {
        name: "Groceries",
      }),
    ).toBeInTheDocument();
  });
}

describe("recurring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists a template with its schedule and account currency", async () => {
    renderRecurring();
    await screen.findByRole("heading", { level: 1, name: "Recurring" });

    const name = await screen.findByText("Rent", { selector: ".acct-name" });
    const row = name.closest("tr");
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);

    expect(cells.getByText("Expense")).toBeInTheDocument();
    expect(cells.getByText("SEK 9,850.00")).toBeInTheDocument();
    expect(cells.getByText("Swedbank Everyday")).toBeInTheDocument();
    expect(cells.getByText("Monthly")).toBeInTheDocument();
    expect(cells.getByText("2026-01-01 → 2027-12-31")).toBeInTheDocument();
    expect(cells.getByText("Active")).toBeInTheDocument();
  });

  it("creates an expense template with its category", async () => {
    const user = userEvent.setup();
    renderRecurring();
    await waitForForm();

    await user.type(screen.getByLabelText("Name"), "Rent payment");
    await user.selectOptions(screen.getByLabelText("Type"), "EXPENSE");
    await user.selectOptions(screen.getByLabelText("Account"), "swedbank");
    const amount = screen.getByLabelText("Amount");
    await user.clear(amount);
    await user.type(amount, "9850");
    await user.selectOptions(screen.getByLabelText("Category"), "housing");
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-02-15" },
    });
    await user.click(screen.getByRole("button", { name: "Add template" }));

    await waitFor(() => {
      expect(api.recurringTemplates.create).toHaveBeenCalledTimes(1);
    });
    const payload = vi.mocked(api.recurringTemplates.create).mock.calls[0][0];
    expect(payload).toEqual({
      name: "Rent payment",
      type: "EXPENSE",
      accountId: "swedbank",
      amount: 9850,
      categoryId: "housing",
      cadence: "MONTHLY",
      startDate: "2026-02-15",
      active: true,
    });
    expect("toAccountId" in payload).toBe(false);
    expect("intervalMonths" in payload).toBe(false);
    expect("endDate" in payload).toBe(false);
  });

  it("creates a transfer with a counter account and no category", async () => {
    const user = userEvent.setup();
    renderRecurring();
    await waitForForm();

    await user.type(screen.getByLabelText("Name"), "Cash top-up");
    await user.selectOptions(screen.getByLabelText("Type"), "TRANSFER");
    await user.selectOptions(screen.getByLabelText("Account"), "swedbank");

    const counter = await screen.findByLabelText("Counter account");
    expect(
      within(counter).getByRole("option", { name: "Cash · SEK" }),
    ).toBeInTheDocument();
    expect(
      within(counter).queryByRole("option", {
        name: "Commercial Bank Savings · LKR",
      }),
    ).not.toBeInTheDocument();
    await user.selectOptions(counter, "cash");

    await waitFor(() => {
      expect(screen.queryByLabelText("Category")).not.toBeInTheDocument();
    });

    const amount = screen.getByLabelText("Amount");
    await user.clear(amount);
    await user.type(amount, "1000");
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-03-05" },
    });
    await user.click(screen.getByRole("button", { name: "Add template" }));

    await waitFor(() => {
      expect(api.recurringTemplates.create).toHaveBeenCalledTimes(1);
    });
    const payload = vi.mocked(api.recurringTemplates.create).mock.calls[0][0];
    expect(payload).toEqual({
      name: "Cash top-up",
      type: "TRANSFER",
      accountId: "swedbank",
      toAccountId: "cash",
      amount: 1000,
      cadence: "MONTHLY",
      startDate: "2026-03-05",
      active: true,
    });
    expect("categoryId" in payload).toBe(false);
  });
});
