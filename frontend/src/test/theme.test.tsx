import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

async function renderApp(path = "/") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", {
    level: 1,
    name: path === "/settings" ? "Settings" : "Overview",
  });
}

describe("theme selection", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    window.history.replaceState({}, "", "/");
  });

  it("uses Clarity Dark when no choice is stored", async () => {
    await renderApp("/settings");

    expect(document.documentElement).toHaveAttribute("data-theme", "clarity-dark");
    expect(
      screen.getByRole("button", { name: "Use the Clarity Dark palette" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("gives a stored palette precedence over the default", async () => {
    localStorage.setItem("nanayam-theme", "sage");

    await renderApp("/settings");

    expect(document.documentElement).toHaveAttribute("data-theme", "sage");
    expect(
      screen.getByRole("button", { name: "Use the Sage palette" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Use the Ink palette" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("honours the ?theme= override", async () => {
    window.history.replaceState({}, "", "/?theme=graphite");

    await renderApp();

    expect(document.documentElement).toHaveAttribute("data-theme", "graphite");
  });

  it("offers every palette and remembers each choice", async () => {
    const user = userEvent.setup();
    await renderApp("/settings");

    const palettes = [
      { label: "Clarity", id: "clarity" },
      { label: "Clarity Dark", id: "clarity-dark" },
      { label: "Clarity Navy", id: "clarity-classic" },
      { label: "Banknote", id: "banknote" },
      { label: "Ink", id: "ink" },
      { label: "Sage", id: "sage" },
      { label: "Graphite", id: "graphite" },
    ];

    for (const palette of palettes) {
      await user.click(screen.getByRole("button", { name: `Use the ${palette.label} palette` }));
      expect(document.documentElement).toHaveAttribute("data-theme", palette.id);
      expect(localStorage.getItem("nanayam-theme")).toBe(palette.id);
    }
  });
});
