# LifeTrack Money Manager — installation and verification

## Files
- `money.html` — responsive Pro-only page and forms
- `money.css` — page styling; reuses the existing `dashboard.css` shell
- `money.js` — Supabase data loading, CRUD, dashboard calculations, chart and CSV export
- `money.sql` — seven new tables, indexes, Pro-only RLS and verification queries

## Before installing
1. Confirm the subscription table uses `plan = 'pro'`, `status = 'active'`, `starts_at`, and `ends_at`. This matches the current LifeTrack authentication guard pattern.
2. Confirm the shared browser client is exposed as `window.lifeTrackSupabase` by `supabase.js`.
3. Confirm the page can load the Supabase JS CDN and Chart.js CDN.

## Install
1. Add all four files to the repository root.
2. Run `money.sql` in the Supabase SQL Editor. Review it before execution.
3. Change the Money Manager link in `dashboard.html` from `href="#"` to `href="money.html"`.
4. Commit the files and allow the normal deployment pipeline to finish.
5. Open `money.html` with an active Pro account and test the scenarios below.

## Pro-only security model
The page checks the authenticated user's subscription before showing the workspace. This is only a user-interface gate. The SQL migration independently enables RLS on every `money_*` table and only permits the authenticated owner while their subscription is active and `plan = 'pro'`. Non-Pro users cannot read or write these tables through the Supabase Data API.

The database tier key is `pro`. The interface label is `Pro`. No Standard or Advanced plan is granted access.

## Included features
- Income and expense ledger with categories, accounts, dates, notes, merchant/source and CSV export
- Account register with opening balances and calculated balances
- Monthly category budgets with actual-spend comparison
- Savings targets with progress updates
- Recurring income and bill/subscription reminders (tracking only; no automatic payment execution)
- Debt balance, interest and minimum-payment tracking
- Six-month income-versus-expense chart and selected-period summary
- Search and filters

## Important product limits
- This first version records data entered by the member. It does not connect to M-PESA, banks or payment providers, and it does not automatically import transactions.
- Recurring items are reminders/forecasts only; the app does not initiate payments or automatically post future transactions.
- The summary is most reliable when all tracked accounts use one currency. Mixed-currency totals are currently displayed as a rough aggregate, not converted exchange-rate values.
- Savings-goal contributions update the goal tracker; they do not automatically create a matching expense or transfer. Record the real transaction separately to avoid inventing cash movements.
- Account balances are calculated from opening balance plus income minus expenses recorded against that account. Transfers between your own accounts are not implemented in this initial version.
- Debt records are not yet linked to payment transactions. Update the debt balance after making a payment.

## Acceptance tests
1. Pro user: page loads, creates an account, records income and expense, and sees correct balance and cash flow.
2. Pro user: can create a monthly category budget and the spent/remaining figures update after transactions.
3. Pro user: can create a savings goal and add progress.
4. Pro user: can add, pause, resume and delete recurring items.
5. Pro user: can create and delete a debt record.
6. Pro user: CSV export contains the transaction ledger.
7. Standard/Advanced user: page shows the Pro access screen and does not fetch money records.
8. Database test: sign in as a non-Pro user and attempt `select` and `insert` on `money_transactions`; both must be denied by RLS.
9. User isolation: a Pro user must never read or modify another user's rows.
10. Expired Pro: data access must be denied after `ends_at`.

## Known follow-up work before production
- Add proper edit flows for transactions, budgets, accounts and debts.
- Add account transfers as a paired debit/credit operation.
- Add a monthly recurring schedule engine and in-app reminders.
- Add multi-currency conversion using a verified FX source if mixed currencies are needed.
- Add a transaction audit trail and soft-delete/restore workflow.
- Add automated SQL/RLS integration tests before calling the feature production-ready.
