# LifeTrack — Tasks & Responsibilities (rebuild)

This package replaces the earlier disconnected task-page draft. It is designed to sit inside the existing LifeTrack customer application and reuse its current shared dashboard, authentication, Supabase client and subscription records.

## Files in this package

- `tasks.html` — integrated activity page with the LifeTrack sidebar, top navigation, real existing `lifetrack-icon.png` asset reference, task workspace, plan visibility and upgrade information.
- `tasks.css` — task-specific responsive styling layered on the existing `dashboard.css` design system.
- `tasks.js` — authentication-aware task loading, plan entitlements, task CRUD, views, reminders, focus timer, analytics and interaction logic.
- `tasks.sql` — optional database migration for Advanced/Premium task metadata and Premium analytics.

## Repository compatibility checked

Repository inspected: `techpotter4-design/Tracklife`, branch `main`.

Existing shared files/assets reused (do not replace them with this package):

- `dashboard.css`
- `supabase.js`
- `auth-guard.js`
- `lifetrack-icon.png`
- `dashboard.html` navigation destinations and existing customer-account structure

Existing database schema inspected read-only:

- `public.lifetrack_tasks` exists with `id`, `user_id`, `title`, `description`, `task_date`, `due_time`, `priority`, `status`, `category`, `completed_at`, `created_at`, and `updated_at`.
- `public.subscriptions` has one subscription row per user (`user_id` is unique), with `plan`, `status`, `starts_at`, and `ends_at`.
- Subscription plan values are `standard`, `advanced`, and `pro`. The interface displays `pro` as **Premium**. Do not rename the database value.
- Existing task RLS policies require the authenticated user to own the task and have an active, date-valid subscription. Existing subscription read policy allows a user to read their own subscription.
- The Advanced extension table was not present during the read-only schema inspection.

No production database schema was changed. No repository commit or deployment was made.

## Subscription feature matrix

| Feature | Standard | Advanced | Premium |
|---|---:|---:|---:|
| Create, edit, complete and delete tasks | Included | Included | Included |
| Task description, due date/time, priority and category | Included | Included | Included |
| Search, status/priority/date filters and list view | Included | Included | Included |
| Daily progress, overdue count and completed history | Included | Included | Included |
| Checklists and subtasks | Locked | Included* | Included* |
| Recurring tasks | Locked | Included* | Included* |
| Board and calendar views | Locked | Included | Included |
| Browser reminders and estimated duration | Locked | Included* | Included* |
| Labels, time blocks and private dependency/delegation notes | Locked | Included* | Included* |
| Focus timer and CSV export | Locked | Included | Included |
| Task analytics and completion trends | Locked | Locked | Included* |
| Unified LifeTrack AI Coach | Not included | Not included | Platform-wide Premium feature; not implemented as a separate task chatbot |

`*` Requires the `tasks.sql` migration to be applied. The UI does not pretend that Advanced storage or Premium analytics work before the database setup is complete.

All plan-restricted features remain visible with their required plan. Selecting a locked feature opens an explanation and plan comparison. The frontend gate is only the user experience; the database RLS policy and Premium RPC are the enforcement layer for the new extension data and analytics.

## Manual installation

1. Download the package and extract the files.
2. Back up the existing root-level `tasks.html`, `tasks.css`, `tasks.js`, and `tasks.sql` before replacing them.
3. Upload the four task files to the **repository root**. Keep the existing flat-file structure.
4. Do not upload or replace `dashboard.css`, `supabase.js`, `auth-guard.js`, or `lifetrack-icon.png` from this package; they are shared project files and are not included here.
5. Open the Tasks page while signed in with an active subscription. Confirm the shared sidebar, logo asset, profile, plan name, task list and theme work.
6. Review `tasks.sql`. When approved, apply it manually in the Supabase SQL Editor. It creates the new extension table and Premium analytics function; it does not alter the existing task table or subscription rows.
7. If the new table is not available through the Data API after the migration, check the project's Data API exposure settings. The migration includes explicit `authenticated` grants and RLS, but project-level API exposure settings are separate.
8. Test with one active Standard, one Advanced and one Premium (`pro` in the database) account before production release.

## Verification performed on this package

- JavaScript syntax checked with `node --check`.
- HTML element IDs are checked against the JavaScript references before delivery.
- Database field names and subscription values were compared against the live schema using read-only inspection.
- Existing task and subscription RLS policies were inspected read-only.
- No browser end-to-end test was run, and no claim is made that the files have been tested in a live customer session.

## Important limitations — do not overpromise

- Browser reminders are checked while this page is open. They are not reliable background/push notifications when the browser is closed. True background delivery requires a notification worker/service and permission setup.
- Waiting-for and delegated-responsibility fields are **private notes**, not real task sharing, assignment, messaging or collaboration. This preserves LifeTrack's personal-account model.
- Time blocks are stored as task metadata; this page does not create external calendar events or send invitations.
- File attachments are not included. They require a private Storage bucket and separate Storage RLS policies.
- Offline task creation and conflict-safe background synchronization are not implemented in this release. The page reports offline status and prevents presenting an unconfirmed write as saved. A secure offline queue needs a separate design and explicit testing; browser storage is not automatically a secure substitute for the private cloud database.
- The unified AI Coach remains a platform-wide Premium feature. This task module does not create a second AI assistant or display a fake working AI integration.
- The sidebar links to modules already present in the customer app; roadmap destinations point back to the dashboard feature library rather than sending customers to invented pages.

## Final release checklist

- [ ] Replace the four root-level task files manually.
- [ ] Verify the real logo asset loads from `lifetrack-icon.png`.
- [ ] Verify mobile sidebar open/close and active Tasks navigation.
- [ ] Verify Standard can create and manage core tasks but cannot access Advanced/Premium data.
- [ ] Verify Advanced can access extension data after migration.
- [ ] Verify Premium can call analytics only after migration.
- [ ] Verify another user's task IDs cannot be read, changed or deleted.
- [ ] Verify expired subscriptions are rejected by the existing auth guard and database policies.
- [ ] Run real browser tests at mobile and desktop widths before launch.
