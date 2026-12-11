import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

async function renderApp() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1, name: "Overview" });
}

describe("overview dashboard", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it("renders the sample ledger", async () => {
    await renderApp();

    expect(await screen.findByText("181,962")).toBeInTheDocument();
    expect(await screen.findByText("Swedbank Everyday")).toBeInTheDocument();
    expect(await screen.findByText("Commercial Bank Fixed Deposit")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Coming up" })).toBeInTheDocument();
    expect(await screen.findByText("1,318,281 LKR")).toBeInTheDocument();
  });

  it("converts totals and account sub-lines to the selected currency", async () => {
    const user = userEvent.setup();
    await renderApp();

    await user.click(screen.getByRole("button", { name: "USD" }));

    expect(await screen.findByText("17,581")).toBeInTheDocument();
    expect(await screen.findByText("≈ $8,146.86")).toBeInTheDocument();
  });

  it("switches the net worth chart range", async () => {
    const user = userEvent.setup();
    await renderApp();

    const oneMonth = screen.getByRole("button", { name: "1M" });
    expect(oneMonth).toHaveAttribute("aria-pressed", "false");

    await user.click(oneMonth);

    expect(oneMonth).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: "Net worth over time, 1M" })).toBeInTheDocument();
  });

  it("opens and closes the record-entry slip", async () => {
    const user = userEvent.setup();
    await renderApp();

    const slip = screen.getByRole("complementary", { name: "New entry" });
    expect(slip).not.toHaveClass("open");

    await user.click(screen.getAllByRole("button", { name: "Record entry" })[0]);
    expect(slip).toHaveClass("open");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(slip).not.toHaveClass("open");
  });
});
