# LifeTrack Study & Learning module

## Files
- `studying.html` — customer-facing learning workspace.
- `studying.css` — responsive styles and dark-mode support.
- `studying.js` — Supabase CRUD, statistics, focus timer and plan-aware interface.
- `studying.sql` — source-controlled database schema and RLS policies.

## Database status
The production migration `create_study_learning_module` has already been applied to the connected LifeTrack Supabase project. The SQL file is the reproducible source for another environment; do not rerun it on production without reviewing it first.

## GitHub upload
Upload the four files to the repository root on `main`.
In `dashboard.html`, change the Study & learning navigation href from `study.html` to `studying.html`. Keep `study.html` as a fallback or replace it with a redirect to the new page.

## Subscription access
- Standard: courses, progress tracking, study sessions, focus timer, resources and weekly target.
- Advanced: everything in Standard, plus private study notes, recurring session metadata and reminder preferences.
- Premium (`pro` in the database): everything in Advanced, plus flashcards and review tracking.

The UI locks are for clarity, not security. Supabase RLS checks the authenticated owner, active subscription and required tier. Standard users cannot insert recurrence or reminder settings; Advanced and Premium can. Reminder preferences are stored, but this release does not send push, SMS or email reminders. Recurrence is stored as session metadata; this release does not automatically expand a series into multiple calendar occurrences.

## Release checks
1. Test with signed-in Standard, Advanced and Premium accounts.
2. Confirm Standard can create courses, non-recurring sessions and resources.
3. Confirm Standard cannot insert recurring sessions or reminder preferences.
4. Confirm Advanced can create notes and recurring session metadata.
5. Confirm Premium can create and review flashcards.
6. Confirm one account cannot read or change another account's records.
7. Test mobile sidebar, theme switch, filters, timer completion, Terms and Privacy links.
