import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

function renderAnalytics() {
  return render(
    <MemoryRouter initialEntries={["/analytics"]}>
      <App />
    </MemoryRouter>,
  );
}

describe("analytics", () => {
  it("shows the resilience scorecard by default", async () => {
    renderAnalytics();

    expect(await screen.findByRole("heading", { level: 1, name: "Analytics" })).toBeInTheDocument();
    expect(await screen.findByText("Savings rate")).toBeInTheDocument();
    expect(screen.getByText("Runway")).toBeInTheDocument();
    expect(screen.getByText("Monthly surplus")).toBeInTheDocument();
  });

  it("switches to spending and shows the category table", async () => {
    const user = userEvent.setup();
    renderAnalytics();
    await screen.findByRole("heading", { level: 1, name: "Analytics" });

    await user.click(screen.getByRole("button", { name: "Spending" }));

    expect(await screen.findByText("Category mix by month")).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Housing")).toBeInTheDocument();
  });

  it("switches to commitments and shows the deposit timeline", async () => {
    const user = userEvent.setup();
    renderAnalytics();
    await screen.findByRole("heading", { level: 1, name: "Analytics" });

    await user.click(screen.getByRole("button", { name: "Commitments" }));

    expect(await screen.findByText("Deposit timeline")).toBeInTheDocument();
    expect(screen.getByText("Maturity ladder")).toBeInTheDocument();
    expect(screen.getByText("Rate against term")).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Commercial Bank Fixed Deposit")).toBeInTheDocument();
  });

  it("switches to wealth and shows the attribution", async () => {
    const user = userEvent.setup();
    renderAnalytics();
    await screen.findByRole("heading", { level: 1, name: "Analytics" });

    await user.click(screen.getByRole("button", { name: "Wealth" }));

    expect(await screen.findByText("What moved net worth")).toBeInTheDocument();
    expect(screen.getAllByText("FX and other").length).toBeGreaterThan(0);
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Opening net worth")).toBeInTheDocument();
  });
});
