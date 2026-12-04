# LifeTrack Settings & Profile

## Files
- `settings.html` — page markup and shared LifeTrack navigation.
- `settings.css` — responsive, mobile-first styling; no loader markup.
- `settings.js` — Supabase profile, avatar, email, password, preferences and account actions.
- `settings_profile_schema.sql` — database migration (already applied to the connected Supabase project for this build).

## Install in GitHub
Upload `settings.html`, `settings.css`, and `settings.js` to the repository root beside `supabase.js` and `auth-guard.js`.
The existing dashboard already links to `settings.html`; no dashboard layout changes are required.

## Supabase
The schema migration adds optional profile fields, a private `user_settings` table with owner-only RLS, and a private `profile-avatars` Storage bucket with owner-folder policies. It does not alter subscriptions or existing user activity records.

The migration was applied and verified on the connected LifeTrack Supabase project. Do not re-run it manually unless you are applying it to another environment.

## Feature notes
- Email changes follow Supabase Auth's email confirmation flow.
- Password updates use Supabase Auth `updateUser` with current-password verification.
- Avatar files are private and displayed with expiring signed URLs.
- Browser notification permission is only the browser permission step; real push delivery still needs a service-worker push subscription and server-side delivery workflow.
- Email notification switches store the user's preference; they do not create an email delivery service by themselves.
- Export downloads the profile and preferences currently loaded on this page, not all application activity data.
- Account deletion is routed to support rather than implemented as a client-side destructive action.

## Validation
`settings.js` passed `node --check`; HTML parsing and duplicate/missing DOM ID checks passed.
