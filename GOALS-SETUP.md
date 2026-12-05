# LifeTrack Goals & Milestones package

## What is included
- `goals.css`: missing responsive styling file already referenced by the existing `goals.html`.
- `goals-migration.sql`: safe additive baseline column migration and verification queries.
- `goals-js-patch.txt`: targeted fixes for accurate progress baselines, real milestone counts, and Pro/Premium plan normalization.

## Repository findings
The repository already contains `goals.html` and `goals.js`; the page was not a blank module. The stylesheet `goals.css` was absent from `main`, despite being referenced by the HTML. The live database already contains the goal, milestone, progress, review, check-in, attachment, budget, dependency, task-link, and habit-link tables.

## Install
1. Add `goals.css` to the repository root beside `goals.html`.
2. Confirm `goals.html` links `goals.css` after `dashboard.css`.
3. Add the hidden `goal-baseline` input to the goal form as shown in `goals-js-patch.txt`.
4. Apply the JavaScript patch carefully to the existing `goals.js`.
5. Review `goals-migration.sql`, then run it in Supabase SQL Editor.
6. Test with one Standard, one Advanced, and one Pro account. Test cross-account access as well as locked-feature attempts.

## Tier model currently represented in the live policies
- Standard: own goals and progress history.
- Advanced: Standard plus milestones, reviews, check-ins, and private evidence.
- Pro: Advanced plus goal budgets and dependencies.

Do not trust a visual lock alone. Supabase RLS is the authority. Existing private evidence uses the `goal-files` bucket; do not make it public.

## Not claimed as complete
The GitHub integration rejected writes with HTTP 403, so these files have not been committed. The SQL migration is not applied by this package. A complete live browser test has not been performed. Existing task/habit link tables are present in the database, but the current page still needs UI wiring before those links are usable from the page.
