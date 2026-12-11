import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, type AccountRecord } from "../api/client";
import { App } from "../App";

vi.mock("../api/client", () => import("./apiMock"));

function account(
  overrides: Partial<AccountRecord> & Pick<AccountRecord, "id" | "name">,
): AccountRecord {
  return {
    type: "SAVINGS",
    currency: "SEK",
    openingBalance: 0,
    openingDate: "2026-01-01",
    status: "ACTIVE",
    ...overrides,
  };
}

function renderAccounts() {
  return render(
    <MemoryRouter initialEntries={["/accounts"]}>
      <App />
    </MemoryRouter>,
  );
}

const SAVINGS = account({
  id: "savings",
  name: "Swedbank Everyday",
  organisationId: "swedbank-org",
  organisationName: "Swedbank",
});

const LKR_SAVINGS = account({
  id: "lkr-savings",
  name: "LKR Savings",
  currency: "LKR",
});

const FIXED_DEPOSIT = account({
  id: "fd",
  name: "Commercial Bank Fixed Deposit",
  organisationId: "commercial-org",
  organisationName: "Commercial Bank",
  type: "FIXED_DEPOSIT",
  currency: "LKR",
  openingBalance: 1250000,
  deposit: {
    principal: 1250000,
    startDate: "2026-01-01",
    endDate: "2027-01-01",
    grossInterest: 71875,
    taxRate: 0.05,
    taxAmount: 3593.75,
    netInterest: 68281.25,
    impliedAnnualRate: 0.115,
    linkedAccountId: "lkr-savings",
  },
});

describe("accounts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.accounts.list).mockResolvedValue([]);
    vi.mocked(api.accounts.balance).mockImplementation(async (id) => ({
      accountId: id,
      asOf: "2026-12-10",
      currency: "SEK",
      balance: 0,
      negative: false,
    }));
    vi.mocked(api.accounts.create).mockResolvedValue(account({ id: "new", name: "New" }));
    vi.mocked(api.accounts.update).mockResolvedValue(SAVINGS);
  });

  it("renders each account with its native balance and a per-currency total", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([SAVINGS]);
    vi.mocked(api.accounts.balance).mockResolvedValue({
      accountId: "savings",
      asOf: "2026-12-10",
      currency: "SEK",
      balance: 1500,
      negative: false,
    });

    renderAccounts();

    expect(await screen.findByRole("heading", { level: 1, name: "Accounts" })).toBeInTheDocument();
    expect(await screen.findByText("Swedbank Everyday")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Savings")).toBeInTheDocument();
    expect(within(table).getByText("Active")).toBeInTheDocument();
    expect(within(table).getByText("SEK 1,500.00")).toBeInTheDocument();
    expect(screen.getByText(/SEK total/, { selector: "span" })).toBeInTheDocument();
  });

  it("creates a money market account with percent rates converted to fractions", async () => {
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByRole("heading", { level: 1, name: "Accounts" });

    await user.selectOptions(screen.getByLabelText("Type"), "MONEY_MARKET");
    await user.type(screen.getByLabelText("Name"), "Money market fund");
    const openingBalance = screen.getByLabelText("Opening balance");
    await user.clear(openingBalance);
    await user.type(openingBalance, "5000");
    await user.type(screen.getByLabelText("Annual rate, percent"), "9");
    await user.type(screen.getByLabelText("Tax rate, percent"), "30");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(api.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Money market fund",
        type: "MONEY_MARKET",
        currency: "SEK",
        openingBalance: 5000,
        interest: {
          startDate: expect.any(String),
          annualRate: 0.09,
          taxRate: 0.3,
        },
      }),
    );
  });

  it("limits fixed deposit links to active same-currency savings accounts", async () => {
    const usd = account({ id: "usd", name: "Wise USD", currency: "USD" });
    const archived = account({
      id: "archived",
      name: "Old savings",
      status: "ARCHIVED",
    });
    vi.mocked(api.accounts.list).mockResolvedValue([
      SAVINGS,
      usd,
      archived,
      account({ id: "mm", name: "Money market", type: "MONEY_MARKET" }),
    ]);

    const user = userEvent.setup();
    renderAccounts();
    await screen.findByText("Swedbank Everyday");

    await user.selectOptions(screen.getByLabelText("Type"), "FIXED_DEPOSIT");
    const linked = screen.getByLabelText("Linked account");
    const options = within(linked)
      .getAllByRole("option")
      .map((option) => option.textContent);

    expect(options).toContain("Swedbank Everyday · SEK");
    expect(options).not.toContain("Wise USD · USD");
    expect(options).not.toContain("Old savings · SEK");
    expect(options).not.toContain("Money market · SEK");
  });

  it("creates a fixed deposit and converts the tax percent", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([SAVINGS]);
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByText("Swedbank Everyday");

    await user.selectOptions(screen.getByLabelText("Type"), "FIXED_DEPOSIT");
    await user.type(screen.getByLabelText("Name"), "Commercial Bank FD");
    const openingBalance = screen.getByLabelText("Opening balance");
    await user.clear(openingBalance);
    await user.type(openingBalance, "10000");
    const endDate = screen.getByLabelText("Maturity date");
    fireEvent.change(endDate, { target: { value: "2027-12-10" } });
    await user.type(screen.getByLabelText("Gross interest"), "900");
    await user.type(screen.getByLabelText("Tax rate, percent"), "30");
    await user.selectOptions(screen.getByLabelText("Linked account"), "savings");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(api.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Commercial Bank FD",
        type: "FIXED_DEPOSIT",
        openingBalance: 10000,
        deposit: expect.objectContaining({
          endDate: "2027-12-10",
          grossInterest: 900,
          taxRate: 0.3,
          linkedAccountId: "savings",
        }),
      }),
    );
  });

  it("shows the conflict message when archiving is refused", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([SAVINGS]);
    vi.mocked(api.accounts.update).mockRejectedValue(
      new ApiError(409, "Account is referenced by transactions or recurring templates"),
    );
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByText("Swedbank Everyday");

    await user.click(screen.getByRole("button", { name: "Archive" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Account is referenced by transactions or recurring templates",
    );
    expect(api.accounts.update).toHaveBeenCalledWith(
      "savings",
      expect.objectContaining({
        name: "Swedbank Everyday",
        type: "SAVINGS",
        currency: "SEK",
        status: "ARCHIVED",
      }),
    );
  });

  it("edits every field on an existing account", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([SAVINGS]);
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByText("Swedbank Everyday");

    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(screen.getByLabelText("Name")).toHaveValue("Swedbank Everyday");
    await user.clear(screen.getByLabelText("Name"));
    await user.type(screen.getByLabelText("Name"), "Swedbank Main");
    await user.selectOptions(screen.getByLabelText("Currency"), "USD");
    await user.selectOptions(screen.getByLabelText("Status"), "CLOSED");
    const openingBalance = screen.getByLabelText("Opening balance");
    await user.clear(openingBalance);
    await user.type(openingBalance, "2500");
    await user.type(screen.getByLabelText("Notes"), "Main account");

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(api.accounts.update).toHaveBeenCalledWith(
      "savings",
      expect.objectContaining({
        name: "Swedbank Main",
        organisationId: "swedbank-org",
        currency: "USD",
        status: "CLOSED",
        openingBalance: 2500,
        notes: "Main account",
      }),
    );
  });

  it("prefills fixed-deposit terms when editing", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([FIXED_DEPOSIT, LKR_SAVINGS]);
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByText("Commercial Bank Fixed Deposit");

    const row = screen.getByText("Commercial Bank Fixed Deposit").closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button", { name: "Edit" }));

    expect(screen.getByLabelText("Maturity date")).toHaveValue("2027-01-01");
    expect(screen.getByLabelText("Gross interest")).toHaveValue(71875);
    expect(screen.getByLabelText("Tax rate, percent")).toHaveValue(5);
    expect(screen.getByLabelText("Linked account")).toHaveValue("lkr-savings");

    const gross = screen.getByLabelText("Gross interest");
    await user.clear(gross);
    await user.type(gross, "80000");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(api.accounts.update).toHaveBeenCalledWith(
      "fd",
      expect.objectContaining({
        type: "FIXED_DEPOSIT",
        currency: "LKR",
        deposit: expect.objectContaining({
          startDate: "2026-01-01",
          endDate: "2027-01-01",
          grossInterest: 80000,
          taxRate: 0.05,
          linkedAccountId: "lkr-savings",
        }),
      }),
    );
  });

  it("links the account to a selected organisation", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([]);
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByRole("heading", { level: 1, name: "Accounts" });

    await user.type(screen.getByLabelText("Name"), "Everyday");
    await user.type(screen.getByLabelText("Organisation"), "Swe");
    await user.click(screen.getByRole("option", { name: /Swedbank/ }));
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(api.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Everyday", organisationId: "swedbank-org" }),
    );
  });

  it("creates a new organisation inline and links it", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([]);
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByRole("heading", { level: 1, name: "Accounts" });

    await user.type(screen.getByLabelText("Name"), "Fresh account");
    await user.type(screen.getByLabelText("Organisation"), "Newbank");
    await user.click(screen.getByRole("option", { name: "Create “Newbank”" }));

    expect(api.organisations.create).toHaveBeenCalledWith({ name: "Newbank" });

    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(api.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({ organisationId: "organisation-new" }),
    );
  });

  it("selects the first filtered organisation with Enter", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([]);
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByRole("heading", { level: 1, name: "Accounts" });

    await user.type(screen.getByLabelText("Name"), "Everyday");
    await user.type(screen.getByLabelText("Organisation"), "Swe");
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(api.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({ organisationId: "swedbank-org" }),
    );
  });

  it("matches organisation names with collapsed whitespace", async () => {
    vi.mocked(api.accounts.list).mockResolvedValue([]);
    const user = userEvent.setup();
    renderAccounts();
    await screen.findByRole("heading", { level: 1, name: "Accounts" });

    await user.type(screen.getByLabelText("Organisation"), "Commercial  Bank");
    expect(screen.queryByText(/Create “/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: /Commercial Bank/ }));

    await user.type(screen.getByLabelText("Name"), "Everyday");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(api.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({ organisationId: "commercial-org" }),
    );
  });
});
