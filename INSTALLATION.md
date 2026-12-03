# LifeTrack Calendar & Scheduling — installation

## Files

- `calendar.html` — integrated LifeTrack activity page.
- `calendar.css` — calendar-specific responsive styling; reuses the existing `dashboard.css` design system.
- `calendar.js` — Supabase event CRUD, task deadline overlay, calendar views, reminders, export and insights.
- `calendar.sql` — private event table, row-level security, plan-aware Advanced fields and Premium insight entitlement function.

## 1. Upload the files

Upload the four application files to the root of `techpotter4-design/Tracklife`:

- `calendar.html`
- `calendar.css`
- `calendar.js`
- `calendar.sql`

Keep the existing flat root structure. Do not replace `dashboard.css`, `supabase.js`, `auth-guard.js`, `tasks.html`, `tasks.js`, or `lifetrack-icon.png` with files from this package. This page uses the existing shared authentication guard and existing LifeTrack logo.

## 2. Add Calendar to existing navigation

The new page already has its own full sidebar with Calendar active. To make Calendar reachable from the existing Overview and Tasks sidebars, add this link inside the `WORKSPACE` navigation group in both `dashboard.html` and `tasks.html`, immediately after the Tasks link:

```html
<a class="nav-link" href="calendar.html"><span class="nav-icon">▦</span><span>Calendar & scheduling</span><em class="nav-live">LIVE</em></a>
```

Do not replace the whole sidebar. Add only this one link in each file.

## 3. Apply the database migration manually

1. Open Supabase Dashboard → SQL Editor.
2. Open `calendar.sql` from this package.
3. Review the SQL, then run it.
4. Confirm `public.life_calendar_events` exists and RLS is enabled.
5. Confirm the function `public.can_view_premium_calendar_insights()` exists.

The migration is designed to add a new table and feature-specific policies. It does not change existing task, subscription, profile or authentication records. It has not been applied automatically by this package.

**Data API exposure:** New public tables are not necessarily exposed to Supabase's Data API by default. If the page reports that the table is missing after the migration, open Supabase Dashboard → Integrations → Data API and add `life_calendar_events` to the exposed schema/table access configuration. The SQL grants and RLS policies are still required; exposure settings are a separate control.

## 4. Subscription access

- Standard: monthly calendar, agenda, personal events, task deadline overlay, search, categories, print and `.ics` export.
- Advanced: weekly and daily views, recurring events, time blocks, reminder checks and daily capacity view.
- Premium (`pro` in the database): Premium scheduling insights.

The SQL policies enforce active, date-valid subscriptions and require `advanced` or `pro` for recurring rules, reminders and time blocks. The Premium insight entitlement is verified by a database function. The UI also labels the feature tiers. No account-sharing or collaboration model is introduced.

## 5. Reminder limitation

Reminder checks run only while the Calendar page is open. Browser notifications require the user to grant permission. This release does not implement push delivery while the browser is closed, email/SMS reminders, Google Calendar sync or invitations.

## 6. Test before release

Test with one active account on each plan:

- Standard: create, edit and delete a normal event; confirm week/day views and Advanced event fields remain locked.
- Advanced: create a recurring event, a time block and a reminder; confirm these values persist after refresh.
- Premium (`pro`): confirm Premium insights unlock only after the database entitlement RPC returns true.
- All plans: confirm the task overlay shows the user's own `lifetrack_tasks` only; another account must not see or modify their events.
- Test month navigation, mobile sidebar, dark theme, all-day events, export, and task links.

## Known scope boundaries

- Tasks are shown as read-only deadline overlays and are managed in `tasks.html`.
- Calendar events are private to one account. No event sharing, attendees, invitations or team calendar is implemented.
- Recurring items are stored as a series master and expanded in the browser for display. Editing/deleting a recurring item edits/deletes the whole series; per-occurrence exceptions are not included.
- Time blocks are visual protected-time entries, not OS-level locks or external calendar reservations.
- The planning review note is stored locally in the current browser/device only; it is not synced to Supabase.
- Premium insight calculations are descriptive summaries of saved calendar records, not predictions or AI-generated advice.
- No live browser end-to-end test has been run in a signed-in customer session. Run the release checklist above before calling this production-ready.

## Navigation patch reminder

The existing customer navigation in `dashboard.html` and `tasks.html` is not overwritten by this package. Add the one-line Calendar link shown above in each existing `WORKSPACE` navigation group so users can open the activity from Overview and Tasks.
