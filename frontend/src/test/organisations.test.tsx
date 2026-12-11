import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { Organisations } from "../pages/Organisations";
import { UiProvider } from "../state/UiProvider";

vi.mock("../api/client", () => import("./apiMock"));

function renderOrganisations() {
  return render(
    <UiProvider>
      <MemoryRouter initialEntries={["/organisations"]}>
        <Organisations />
      </MemoryRouter>
    </UiProvider>,
  );
}

describe("organisations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists active organisations with their country", async () => {
    renderOrganisations();

    expect(await screen.findByText("Swedbank")).toBeInTheDocument();
    expect(screen.getByText("Commercial Bank")).toBeInTheDocument();
    expect(screen.getAllByText("SE").length).toBeGreaterThan(0);
  });

  it("adds an organisation with an uppercased country", async () => {
    const user = userEvent.setup();
    renderOrganisations();
    await screen.findByText("Swedbank");

    await user.type(screen.getByLabelText("Name"), "Nordea");
    await user.type(screen.getByLabelText("Country"), "se");
    await user.click(screen.getByRole("button", { name: "Add organisation" }));

    expect(api.organisations.create).toHaveBeenCalledWith({ name: "Nordea", country: "SE" });
  });

  it("renames an organisation", async () => {
    const user = userEvent.setup();
    renderOrganisations();
    await screen.findByText("Swedbank");

    const row = screen.getByText("Swedbank").closest(".org-row");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button", { name: "Edit" }));

    const nameInput = screen.getByLabelText("Name");
    await user.clear(nameInput);
    await user.type(nameInput, "Swedbank Sverige");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(api.organisations.update).toHaveBeenCalledWith(
      "swedbank-org",
      expect.objectContaining({ name: "Swedbank Sverige", country: "SE" }),
    );
  });

  it("archives an organisation", async () => {
    const user = userEvent.setup();
    renderOrganisations();
    await screen.findByText("Swedbank");

    const row = screen.getByText("Swedbank").closest(".org-row");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button", { name: "Archive" }));

    expect(api.organisations.remove).toHaveBeenCalledWith("swedbank-org");
  });
});
