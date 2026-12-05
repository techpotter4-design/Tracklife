LIFETRACK JOURNAL — FRESH FILE PACKAGE

Files
- journal.html: Journal page markup.
- journal.css: Responsive page styling.
- journal.js: Journal functionality and Supabase integration.

INSTALLATION
1. Upload journal.html, journal.css, and journal.js to the same folder as the existing LifeTrack supabase.js file.
2. Replace the existing Journal files when prompted.
3. Keep supabase.js unchanged. The page loads the Supabase JS v2 library, then supabase.js, then journal.js.
4. Confirm the HTML stylesheet reference points to journal.css in the same folder.
5. Open the Journal page while signed in and test creating, editing, favoriting, archiving, and exporting an entry.

DATABASE / SQL
The existing Journal tables and policies were inspected. This package uses the existing tables:
- wellbeing_journal_entries
- wellbeing_journal_checkins
- wellbeing_journal_templates
- wellbeing_journal_preferences

No SQL migration is included because no additional schema change was identified as required for this build. No live database changes were made.

SUBSCRIPTION ACCESS
The page checks the user's feature plan and relies on the existing database RLS policies for server-side access enforcement. Keep the existing subscriptions and lifetrack_has_feature_plan database setup intact.

VALIDATION NOTE
The JavaScript syntax check passed with Node.js. This package has not been verified in a signed-in browser session against the live Supabase project. Complete an end-to-end test after uploading.

GITHUB / DEPLOYMENT
These files have not been committed, pushed, or deployed. Upload/commit them through your normal GitHub workflow.
