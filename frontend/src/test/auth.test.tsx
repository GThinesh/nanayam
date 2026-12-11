import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../api/client";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

function renderApp() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <App />
    </MemoryRouter>,
  );
}

describe("login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.auth.status).mockResolvedValue({ setupComplete: true });
    vi.mocked(api.auth.me).mockResolvedValue({
      setupComplete: true,
      defaultDisplayCurrency: "SEK",
    });
    vi.mocked(api.auth.login).mockResolvedValue({ expiresAt: "2027-01-01T00:00:00Z" });
    vi.mocked(api.auth.setup).mockResolvedValue({ expiresAt: "2027-01-01T00:00:00Z" });
  });

  it("shows setup with a confirmation field on first run", async () => {
    vi.mocked(api.auth.status).mockResolvedValue({ setupComplete: false });
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("heading", { level: 1, name: "நாணயம்" });
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Password"), "hunter22");
    await user.type(screen.getByLabelText("Confirm password"), "hunter22");
    await user.click(screen.getByRole("button", { name: "Set password" }));

    expect(api.auth.setup).toHaveBeenCalledWith("hunter22");
    expect(await screen.findByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
  });

  it("rejects a mismatch before calling the API", async () => {
    vi.mocked(api.auth.status).mockResolvedValue({ setupComplete: false });
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("heading", { level: 1, name: "நாணயம்" });
    await user.type(screen.getByLabelText("Password"), "hunter22");
    await user.type(screen.getByLabelText("Confirm password"), "hunter23");
    await user.click(screen.getByRole("button", { name: "Set password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Passwords do not match");
    expect(api.auth.setup).not.toHaveBeenCalled();
  });

  it("signs in with the session expired", async () => {
    vi.mocked(api.auth.me).mockRejectedValueOnce(new ApiError(401, "Authentication required"));
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("heading", { level: 1, name: "நாணயம்" });
    expect(screen.queryByLabelText("Confirm password")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Password"), "hunter22");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(api.auth.login).toHaveBeenCalledWith("hunter22");
    expect(await screen.findByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
  });

  it("shows an API error inline", async () => {
    vi.mocked(api.auth.me).mockRejectedValueOnce(new ApiError(401, "Authentication required"));
    vi.mocked(api.auth.login).mockRejectedValueOnce(new ApiError(401, "Invalid password"));
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("heading", { level: 1, name: "நாணயம்" });
    await user.type(screen.getByLabelText("Password"), "wrong-one");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid password");
  });
});
