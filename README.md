# LifeTrack Tasks & Responsibilities

## Files
- `tasks.html` — activity page
- `tasks.css` — activity styles
- `tasks.js` — Supabase data loading, subscription checks and task interactions
- `tasks.sql` — database migration for Advanced/Premium task extensions

## Install
1. Back up the current `tasks.html`, `tasks.css` and `tasks.js`.
2. Upload these files to the repository root, alongside the existing `supabase.js`, `auth-guard.js`, and `dashboard.css`.
3. Do not replace `supabase.js` or `auth-guard.js`.
4. Apply `tasks.sql` in the Supabase SQL Editor to enable persistent Advanced/Premium checklists, recurrence, estimates, reminders, labels, waiting-for notes, delegated-responsibility notes and time blocks.
5. Test with one active Standard, one Advanced and one Premium (`pro` in the database) account.

## Subscription access
The page re-reads `subscriptions` for the authenticated user's own `user_id`. It maps `standard`, `advanced`, and `pro` (`pro` displays as Premium). The database RLS on `lifetrack_task_extensions` independently requires an active Advanced or Pro subscription. Premium analytics are returned only by `get_premium_task_analytics()`, a SECURITY INVOKER function that verifies an active `pro` subscription and continues to respect the caller's RLS policies.

The existing `lifetrack_tasks` table and its current RLS policies are reused. No production database changes are made merely by uploading the HTML/CSS/JS files.

## Feature coverage
- Standard: task creation/editing/deletion, descriptions, dates, due times, priorities, categories, statuses, search, core filters, progress, overdue counts and completion history.
- Advanced: checklists/subtasks, recurring task creation when the current occurrence is completed, reminders while the page is open, estimates, labels, waiting-for and delegated-responsibility notes, time blocks, board/calendar views, focus timer and CSV export.
- Premium: Advanced features plus task analytics. The unified AI Coach remains a separate Premium platform and is not implemented inside this activity.

## Important limits
- Browser reminders are delivered while this page is open. Reliable background/push reminders need a separate notification worker/service.
- Time-blocks and delegated/waiting-for values are saved as private task notes; this first version does not create calendar invitations or send tasks to other people.
- Secure file attachments need a private Supabase Storage bucket and Storage RLS policies. They are intentionally not faked as public URLs in this release.
- Premium analytics are calculated from the customer's own task rows and hidden in the UI for lower tiers. The Premium analytics RPC is included in `tasks.sql`. Future Premium-only AI actions must also be implemented behind authenticated server functions/RPCs.
