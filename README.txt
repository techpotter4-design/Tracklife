LifeTrack Journal JavaScript delivery

Files:
- journal.js: fresh implementation for the existing journal.html.
- No HTML, CSS, Supabase schema, or GitHub files were modified.

Install:
1. Extract journal.js from this ZIP.
2. Replace the existing journal.js with this file.
3. Keep the script order already present in journal.html:
   Supabase CDN -> supabase.js -> auth-guard.js -> defer journal.js
4. Keep Chart.js loaded on the page as it is currently included at the bottom of journal.html.
5. Deploy the updated journal.js through your normal Wasmer/GitHub workflow.

Subscription access:
- Standard: free writing, daily reflections, gratitude, check-ins, history, basic insights, export.
- Advanced: Standard plus CBT thought records, stress/trigger reflections, self-compassion, behaviour reflections, weekly reviews, and advanced analytics.
- Pro: Advanced plus custom templates and reusable custom writing prompts.
- The script verifies the signed-in Supabase user and the active row in public.subscriptions. It never reads a plan from localStorage.
- Paid-only panels are hidden until verification succeeds. Protected actions also check the verified tier.
- Supabase RLS policies remain authoritative. No client-side check replaces RLS.

Schema checks performed (read-only):
- Confirmed the actual columns and constraints for profiles, subscriptions, and all four wellbeing journal tables.
- Confirmed subscription plan values are standard, advanced, and pro; active status and starts_at/ends_at are validated.
- Confirmed the journal entry and template entry_type constraints.
- Confirmed a unique index exists on wellbeing_journal_checkins(user_id, checkin_date), so the requested upsert conflict target is supported.
- Confirmed the existing RLS policies enforce ownership and plan eligibility for journal entries and Pro-only access for templates.
- Confirmed wellbeing_journal_preferences has no DELETE policy; deletion resets its supported values rather than attempting a forbidden delete.
- goal_reflection is mapped to the accepted database entry_type "other".
- Journal history and export load records in pages rather than silently stopping at the first 500 rows.

Important database behaviour:
The current journal-entry RLS policies apply plan eligibility to SELECT, UPDATE, and DELETE as well as INSERT. If an account is downgraded, older Advanced/Pro entries may be hidden or undeletable until the required plan is active again. This is an existing database-policy behaviour; this delivery does not change it.

Verification performed:
- JavaScript syntax check passed with Node.js (node --check).
- Static references to existing HTML IDs were compared against the current journal.html; no missing static byId selectors were found.
- Existing HTML and CSS were left unchanged.

Testing limitation:
The file has not been run in a real signed-in browser session against the Wasmer deployment. Test with Standard, Advanced, and Pro accounts, including creating/editing/deleting entries and a same-day check-in update, before treating it as fully production-tested.
