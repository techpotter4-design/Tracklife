LifeTrack Goals & Milestones — Loading Fix

This is a focused replacement for the existing goals.js file.

What it fixes:
1. Reveals the dashboard shell using the existing `.shell.ready` class required by dashboard.css.
2. Adds a session fallback in case the auth-ready event is missed or delayed.
3. Adds bounded timeouts to subscription and goals data loading so the boot screen cannot remain indefinitely while a request is pending.
4. Displays an in-page error message when session or Supabase requests fail.

No HTML, CSS, layout, database schema, or Supabase data is changed.

Manual deployment:
1. In GitHub repository techpotter4-design/Tracklife, replace the root `goals.js` with this file.
2. Commit the replacement.
3. Wait for the Wasmer deployment to finish.
4. On Android Chrome, open the page in a fresh tab and reload. If an installed PWA still shows the old page, close it fully and clear the site's cached files before reopening.

Validation performed: `node --check goals.js` passed.
No live Supabase requests or database changes were performed.
