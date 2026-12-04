# LifeTrack Goals UI repair

This package contains two safe UI patches for the existing Goals & Milestones page.

## Files
- `goals.css.append.txt` — append its contents to the END of the existing `goals.css`.
- `goals-ui-fix.js` — upload this new file beside `goals.js`.

## One required HTML script line
In `goals.html`, find the existing line:
`<script defer src="goals.js"></script>`

Immediately AFTER it, add:
`<script defer src="goals-ui-fix.js"></script>`

Do not remove or replace the existing Supabase, auth-guard, dashboard, or goals files.

## What this patch changes
- Makes the Goals layout adapt at the dashboard's 850px mobile breakpoint, not only at 600px.
- Prevents horizontal overflow and clipped plan labels on smaller screens.
- Applies light/dark theme consistently and safely if browser localStorage is unavailable.
- Makes the theme button and mobile navigation handlers resilient to another page initializer failing.
- Logs uncaught script errors to the browser console for future diagnosis.

## What it does NOT change
- No database tables, policies, subscriptions, or Storage settings.
- No goal data or feature-tier permissions.
- No dashboard layout or shared dashboard CSS.
- No live GitHub or Supabase changes.

After upload, redeploy Wasmer and hard-refresh the Goals page. Test the theme button, hamburger menu, and Overview link.
