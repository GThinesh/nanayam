# Nanayam

A single-user personal finance vault holding assets in SEK, LKR, and USD. One person, one password, one set of books; every term below assumes that single holder.

## The vault and its parts

**Vault**:
The whole set of accounts, transactions, and settings owned by the single user, unlocked by one password.
_Avoid_: user, tenant, workspace, database

**Organisation**:
The institution where an account is held, such as a bank. Archiving an organisation hides it from pickers and closes it to new accounts, while existing accounts keep it.
_Avoid_: bank, institution, provider

**Account**:
A place money is held: one organisation, one currency, one account type.
_Avoid_: wallet, position, balance

**Account type**:
What an account is for: savings, checking, money market, or fixed deposit. The type decides how the balance is derived.
_Avoid_: account kind, category

**Fixed deposit**:
An account that holds a principal for a fixed term and pays it back once, with net interest, at maturity.
_Avoid_: term deposit, CD, bond

**Money market**:
An open-ended interest-bearing account. It has no term and no payout; interest accrues into the balance.
_Avoid_: money market fund, savings

**Account status**:
Whether an account is in use: active, closed, or archived. A closed account is retired and accepts no new transactions; an archived account accepts none either and is excluded from net worth.
_Avoid_: inactive, deleted, archived (unqualified)

**Opening balance**:
An account's value on its opening date, before any recorded transaction.
_Avoid_: starting balance, initial balance

**Balance**:
The value an account holds on a given date. It is always derived, never stored.
_Avoid_: amount, total

**Principal**:
The money placed into an interest-bearing account, before interest. For a fixed deposit it is fixed for the term; for a money market account it is the opening balance.
_Avoid_: payment, capital

## Recording money movement

**Transaction**:
A dated record of money entering, leaving, moving between, or being corrected in an account.
_Avoid_: entry, record, movement

**Transaction type**:
What a transaction does: income, expense, transfer, or adjustment.
_Avoid_: kind, action

**Income**:
Money earned into an account. It needs a category of kind income.
_Avoid_: credit, deposit (unqualified)

**Expense**:
Money spent out of an account. It needs a category of kind expense.
_Avoid_: debit, spend

**Transfer**:
One transaction that moves money between two of your own accounts. Both sides share one record; the sending account is the account, the receiving account is the counter account.
_Avoid_: payment, move

**Counter account**:
The receiving account in a transfer.
_Avoid_: target account, destination, to-account

**Adjustment**:
A signed correction to one account's balance, made to reconcile drift. It is not income or expense, takes no category, and needs a description.
_Avoid_: correction, fix, reconciliation entry

**Transaction source**:
What created a transaction: a person (manual), a recurring template, or a fixed deposit maturing.
_Avoid_: origin, channel

**Description**:
Free text on a transaction. Required on an adjustment, optional elsewhere.
_Avoid_: note, memo, narrative

**Category**:
A two-level classification for income and expense. Transfers and adjustments are never categorised. Archiving a category hides it from pickers while past transactions keep it.
_Avoid_: tag, label, bucket

**Category kind**:
Whether a category classifies income or expense. Transfer is a reserved kind kept for stored data and is never applied to a transaction.
_Avoid_: type, group

**Foreign purchase**:
A transaction paid in a currency other than the account's, recording both the original amount and the rate actually received.
_Avoid_: FX transaction, card purchase

## Recurring money

**Recurring template**:
A standing instruction that creates transactions on a cadence, from a start date until it is paused or ends.
_Avoid_: schedule, subscription, rule

**Occurrence**:
One due date of a recurring template. Its due date identifies it, so the same period can never be created twice.
_Avoid_: instance, period, run

**Materialise**:
To turn a due occurrence into a real transaction, exactly once.
_Avoid_: generate, create, apply

**Projection**:
Future occurrences that have not been materialised yet.
_Avoid_: forecast, expected

**Deposits**:
The fixed-deposit schedule: every deposit, its terms, and when its principal comes back.
_Avoid_: commitments

## Deposits and interest

**Deposit terms**:
The agreed facts of a fixed deposit: principal, term, gross interest, and tax rate.
_Avoid_: deposit details, contract

**Gross interest**:
The total interest the bank quotes for the term, before tax.
_Avoid_: interest, yield

**Tax withheld**:
Tax removed from gross interest at the quoted rate. It is recorded on the deposit and never appears as a cash transaction.
_Avoid_: tax, withholding

**Net interest**:
Gross interest minus tax withheld. It is paid at maturity as income.
_Avoid_: interest (unqualified), payout

**Implied annual rate**:
The simple annualised rate that the quoted gross interest represents over the term.
_Avoid_: APY, effective rate

**Maturity**:
A fixed deposit's end date, when it pays out and closes.
_Avoid_: expiry, redemption

**Maturity payout**:
The pair of transactions at maturity: the principal transferred to the linked account, and the net interest recorded as income.
_Avoid_: maturity transaction (that names only the principal half)

**Linked account**:
The account that receives a fixed deposit's maturity payout.
_Avoid_: source account, target account

**Rollover**:
A new fixed deposit funded from a matured one, linked to it by hand.
_Avoid_: renewal, reinvestment

## Rates and reporting

**Exchange rate**:
Units of a currency per 1 USD on a date. Cross rates are derived through USD and never stored.
_Avoid_: USD rate, conversion rate, FX rate

**Native currency**:
The one currency an account holds. Recorded amounts never change currency.
_Avoid_: account currency, original currency

**Reporting currency**:
The currency that reports and totals are shown in. Changing it re-values the display, never the stored money.
_Avoid_: display currency (unqualified), base currency, home currency

**Net worth**:
The sum of all non-archived account balances, each converted to the reporting currency on the date.
_Avoid_: wealth, portfolio value

**Wealth**:
The analytics view of net worth over time and what moved it.
_Avoid_: net worth (they are not the same thing)

**Income & spending**:
The report of monthly income and expense totals by category, in the reporting currency. Transfers and adjustments are excluded, so it measures earning and spending rather than every money movement.
_Avoid_: cash flow, cash-flow report, income statement

**Attribution**:
The breakdown of the change in net worth into income, interest, expenses, accrual, adjustments, new accounts, and FX.
_Avoid_: breakdown, reconciliation

**Liquid**:
Savings, checking, and money-market balances in active accounts. Fixed deposits are not liquid.
_Avoid_: cash, available funds

**Runway**:
How many months the liquid balance would cover at the typical monthly expense.
_Avoid_: buffer, months of cash

**Savings rate**:
The share of income left over after expenses in a month.
_Avoid_: savings ratio, margin

**Surplus**:
Income minus expense for a month.
_Avoid_: savings, leftover

**Income projection**:
Future income from fixed-deposit interest and recurring income, shown on both a cash basis and an accrual basis.
_Avoid_: forecast, expected income

**Cash basis / accrual basis**:
Cash basis counts income when it is paid; accrual basis spreads it over the period it is earned. The income projection reports both.
_Avoid_: realised/unrealised

**Certainty**:
How firmly a projected income event is expected: contracted for fixed-deposit interest, scheduled for recurring income.
_Avoid_: confidence, probability
