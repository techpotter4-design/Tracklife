# LifeTrack unified Life Hub

## Files
- `life-hub.html` — authenticated LifeTrack hub page.
- `life-hub.css` — responsive page styling.
- `life-hub.js` — 50-workspace catalogue, search/filter, account display, theme and sign-out.

## Install
1. Add all three files to the root of the `Tracklife` GitHub repository.
2. Confirm the existing root files `dashboard.css`, `supabase.js`, and `auth-guard.js` remain in place.
3. Add a dashboard navigation link: `<a class="nav-link" href="life-hub.html">All life areas</a>`.
4. Commit the files to `main` and confirm your Wasmer deployment updates.
5. Test with a signed-in account on mobile and desktop.

## Availability rules
Only existing pages are marked AVAILABLE: Tasks, Calendar, Habits, Goals, and Study & Learning. All other entries are explicitly ROADMAP. The roadmap entries are catalogue descriptions, not implemented functionality.

## Subscription caution
The current database was observed to support `standard`, `advanced`, and `pro`. This page displays intended minimum tiers but does not grant entitlements. A separate reviewed database migration and server-side permission enforcement are required before Premium and Pro can be sold as distinct tiers.

## Health-data caution
The health-related entries are not live. Before implementation, define consent, data minimisation, retention/deletion, export, audit access, Row Level Security, and a clinical-safety boundary. The product must not claim to diagnose.
