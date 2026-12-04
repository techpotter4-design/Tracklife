# LifeTrack Goals & Milestones — rebuild package

This package replaces the Goals & Milestones page files while keeping the shared LifeTrack dashboard shell and its navigation/layout system.

## Files

- `goals.html` — Goals page markup and existing dashboard navigation.
- `goals.css` — page-specific styling; imports shared `dashboard.css`.
- `goals.js` — Supabase-backed goal workflows, subscription-aware UI and non-blocking page initialization.
- `goals_access_and_storage_patch.sql` — optional SQL patch for missing write policies and the private evidence bucket.

## GitHub placement

Upload these three frontend files to the same directory as `dashboard.css`, `supabase.js`, `auth-guard.js`, and the other page files:

- `goals.html`
- `goals.css`
- `goals.js`

Do not replace `dashboard.css`, `supabase.js`, `auth-guard.js`, or other LifeTrack sections as part of this page replacement.

## Loading behaviour

Goals is an authenticated page within the existing app. It does not render a second branded loader. The `.shell.ready` class makes the shared app shell visible immediately. Authentication and subscription checks remain handled by the existing `auth-guard.js`; goal records then load into the page. A data-loading failure is shown inside the page rather than leaving a full-screen loader in place.

The HTML defers scripts in dependency order: Supabase CDN, shared Supabase client, auth guard, then Goals page logic. The page listens for `lifetrack:ready` and also checks the existing session defensively to avoid missing an early auth event.

## Plan capabilities

### Standard
- Create and edit goals with description, life area, horizon, priority, dates, reason, success criteria, target and action plan.
- Update measured progress and retain progress history.
- Filter, search, complete and pause goals.
- View goal statistics, progress chart, attention list and starter templates.

### Advanced (includes Standard)
- Create, complete and delete milestones.
- Write goal reviews and dated check-ins.
- Upload, open and delete private evidence files.

### Pro (includes Standard + Advanced)
- Add goal budgets and track committed versus target amounts.
- Link prerequisite goals to sequence complex outcomes.

The browser uses the active `subscriptions` row to decide which UI to show. This is a presentation gate, not the security boundary. The supplied SQL patch adds database-side plan checks for paid-tier tables and private Storage objects. Keep RLS enabled.

## Database findings from the connected LifeTrack Supabase project

The project already contains `goals`, `goal_progress_entries`, `goal_milestones`, `goal_reviews`, `goal_check_ins`, `goal_attachments`, `goal_budgets`, and `goal_dependencies`. This frontend therefore reuses those tables and does not introduce duplicate goal tables.

During inspection, the existing policies showed:
- `goal_progress_entries` had a read policy but no insert policy.
- `goal_reviews` had a read policy but no write policy.
- `goal_check_ins`, `goal_attachments`, `goal_budgets`, and `goal_dependencies` had owner policies without the intended paid-tier restriction.
- No `goal-files` Storage bucket or matching object policies were present.

The SQL patch addresses those gaps. It does not run automatically. Review it and run it manually in Supabase SQL Editor before testing the relevant Advanced/Pro workflows. The existing `goal_milestones` policy already checks Advanced/Pro access; the existing `goals` policy already checks for an active goal plan.

## Important deployment notes

1. Back up the database before applying SQL.
2. Review `goals_access_and_storage_patch.sql` before running it. It changes RLS policies for the named goal tables and creates/locks down the `goal-files` bucket.
3. Deploy the three frontend files together so markup, styles and script IDs remain in sync.
4. Test with real Standard, Advanced and Pro accounts, including an expired subscription.
5. Confirm each account cannot use another tier's database actions directly through the Supabase API. UI hiding alone is not access control.

No live GitHub or Supabase changes were made while producing this package.
