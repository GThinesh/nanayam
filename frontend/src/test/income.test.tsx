import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

function renderIncome() {
  return render(
    <MemoryRouter initialEntries={["/income"]}>
      <App />
    </MemoryRouter>,
  );
}

describe("income", () => {
  it("shows expected cash income, the chart, and upcoming events", async () => {
    renderIncome();

    expect(await screen.findByRole("heading", { level: 1, name: "Income" })).toBeInTheDocument();
    expect(screen.getByText("Expected cash income")).toBeInTheDocument();
    expect(await screen.findByText("Salary")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Expected income by month in SEK/ }),
    ).toBeInTheDocument();
  });

  it("switches to accrual and shows money-market interest", async () => {
    const user = userEvent.setup();
    renderIncome();
    await screen.findByRole("heading", { level: 1, name: "Income" });

    await user.click(screen.getByRole("button", { name: "Accrual" }));

    expect(screen.getByText("Expected interest earned")).toBeInTheDocument();
    expect(screen.getAllByText("Money market").length).toBeGreaterThan(0);
  });

  it("changes the range label with the selected horizon", async () => {
    const user = userEvent.setup();
    renderIncome();
    await screen.findByRole("heading", { level: 1, name: "Income" });

    await user.click(screen.getByRole("button", { name: "All" }));

    expect(screen.getByText("next 5 years")).toBeInTheDocument();
  });

  it("switches to the table view for both tabs", async () => {
    const user = userEvent.setup();
    renderIncome();
    await screen.findByRole("heading", { level: 1, name: "Income" });

    await user.click(screen.getByRole("button", { name: "Table" }));
    const cashTable = await screen.findByRole("table");
    expect(within(cashTable).getByText("FD interest")).toBeInTheDocument();
    expect(within(cashTable).getByText("Recurring income")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Accrual" }));
    const accrualTable = screen.getByRole("table");
    expect(within(accrualTable).getByText("Money market")).toBeInTheDocument();
  });
});
