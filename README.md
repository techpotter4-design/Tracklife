# LifeTrack Goals & Milestones package

Manual-upload package for `techpotter4-design/Tracklife`.

## Contents
- `goals.html` — Goals page using the existing shared dashboard shell and navigation.
- `goals.css` — responsive page styling; it does not replace `dashboard.css`.
- `goals.js` — goals, progress, milestones, reviews, private attachments, Pro budgets and goal dependencies.
- `goals_foundation.sql` — additive Supabase migration with tier-aware RLS and private Storage policies.

## Existing project dependencies
The page expects the existing root-level files `dashboard.css`, `supabase.js`, `auth-guard.js`, and `lifetrack-icon.png`. It uses `window.lifeTrackSupabase`, `window.lifeTrackUser`, and the existing `lifetrack:ready` event. It also expects the existing `subscriptions` fields `user_id`, `plan`, `status`, `starts_at`, `ends_at`, and `created_at`.

## Plan inheritance
- Standard: core goal creation/editing, progress tracking, dashboard and templates.
- Advanced: everything in Standard, plus milestones, goal reviews and private evidence files. The migration also prepares owner-protected check-in and recovery-plan tables for a later UI iteration; those controls are not included in this page build.
- Pro: everything in Advanced, plus goal budgets and dependencies.

The page resolves the signed-in user's current plan from their own Supabase subscription record. The browser's feature visibility is only a usability layer; RLS and RPC checks are the security boundary. A higher plan never grants access to another customer's records.

## Install
1. Back up Supabase and review `goals_foundation.sql` before running it.
2. Run the SQL file in Supabase SQL Editor.
3. Upload `goals.html`, `goals.css`, and `goals.js` to the repository root.
4. Keep the existing `dashboard.css`, `supabase.js`, `auth-guard.js`, and other shared files in place.
5. Test with Standard, Advanced and Pro accounts, plus at least two distinct user accounts.
6. Test expired subscriptions, direct REST/RPC requests, cross-user goal IDs and private Storage downloads.

## Privacy and encryption
Goal attachments use a private `goal-files` bucket. Downloads are created as short-lived signed URLs only after Storage RLS checks. This is not end-to-end client-side encryption. Use HTTPS, Supabase-managed encryption at rest, RLS, private buckets and short-lived signed URLs. If client-side end-to-end encryption is needed later, it requires a separate key-management and account-recovery design.

## Important deployment note
The SQL migration is supplied for manual application and has not been executed against the live Supabase project. The frontend files have not been uploaded to GitHub or deployed from this chat. Validate the migration on a backup/staging project first, especially the existing table constraints and RLS policies.
