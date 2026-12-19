import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../api/client";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

const BASE_SETTINGS = {
  defaultDisplayCurrency: "SEK",
  displayCurrency: "SEK",
  currencies: ["SEK", "LKR", "USD"],
};

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("pluggable currencies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("persists the display currency chosen in the vault instead of localStorage", async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings.update).mockResolvedValueOnce({
      ...BASE_SETTINGS,
      displayCurrency: "USD",
    });
    renderRoute("/");
    await screen.findByRole("heading", { level: 1, name: "Overview" });

    const switcher = screen.getByRole("group", { name: "Display currency" });
    await user.click(within(switcher).getByRole("button", { name: "USD" }));

    await waitFor(() => {
      expect(api.settings.update).toHaveBeenCalledWith({ displayCurrency: "USD" });
    });
    expect(localStorage.getItem("nanayam-currency")).toBeNull();
  });

  it("migrates a legacy browser currency into the database once", async () => {
    vi.mocked(api.settings.get).mockResolvedValueOnce({ ...BASE_SETTINGS });
    vi.mocked(api.settings.update).mockResolvedValueOnce({
      ...BASE_SETTINGS,
      displayCurrency: "USD",
    });
    localStorage.setItem("nanayam-currency", "USD");

    renderRoute("/");
    await screen.findByRole("heading", { level: 1, name: "Overview" });

    await waitFor(() => {
      expect(api.settings.update).toHaveBeenCalledWith({ displayCurrency: "USD" });
    });
    const switcher = screen.getByRole("group", { name: "Display currency" });
    expect(within(switcher).getByRole("button", { name: "USD" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await waitFor(() => {
      expect(localStorage.getItem("nanayam-currency")).toBeNull();
    });
  });

  it("manages supported currencies in Settings and blocks removing linked ones", async () => {
    const user = userEvent.setup();
    renderRoute("/settings");
    await screen.findByRole("heading", { level: 1, name: "Settings" });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Remove LKR" })).toBeDisabled();
    });
    expect(screen.getByText("Default currency", { selector: ".hint" })).toBeInTheDocument();
    expect(screen.getByText(/Linked to 1 account · cannot be removed/)).toBeInTheDocument();
    expect(screen.getByText(/Linked to 2 accounts · cannot be removed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove SEK" })).toBeDisabled();

    vi.mocked(api.settings.addCurrency).mockResolvedValueOnce({
      ...BASE_SETTINGS,
      currencies: ["SEK", "LKR", "USD", "EUR"],
    });
    await user.type(screen.getByLabelText("Add currency"), "eur");
    await user.click(screen.getByRole("button", { name: "Add currency" }));
    await waitFor(() => {
      expect(api.settings.addCurrency).toHaveBeenCalledWith("EUR");
    });

    const removeEur = await screen.findByRole("button", { name: "Remove EUR" });
    expect(removeEur).toBeEnabled();

    vi.mocked(api.settings.removeCurrency).mockResolvedValueOnce({ ...BASE_SETTINGS });
    await user.click(removeEur);
    await waitFor(() => {
      expect(api.settings.removeCurrency).toHaveBeenCalledWith("EUR");
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Remove EUR" })).not.toBeInTheDocument();
    });
  });

  it("shows an error when adding a currency fails to load rates", async () => {
    const user = userEvent.setup();
    renderRoute("/settings");
    await screen.findByRole("heading", { level: 1, name: "Settings" });

    vi.mocked(api.settings.addCurrency).mockRejectedValueOnce(
      new ApiError(400, "No exchange rate found for ZZZ"),
    );
    await user.type(screen.getByLabelText("Add currency"), "zzz");
    await user.click(screen.getByRole("button", { name: "Add currency" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No exchange rate found for ZZZ",
    );
  });
});
