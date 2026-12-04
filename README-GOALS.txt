LIFETRACK — GOALS & MILESTONES MODULE

FILES
- goals.html: complete responsive page. Uses the existing root-level dashboard.css, supabase.js, auth-guard.js and lifetrack-icon.png.
- goals.css: page styling, responsive layout, dialogs, charts and locked previews.
- goals.js: Supabase integration, goal creation/editing, progress history, milestones, reviews, check-ins, private evidence, Pro budgets and dependencies.
- goals.sql: read-only database security/schema verification queries. It does not mutate the database.

PLAN ACCESS
STANDARD
- SMART goal builder, categories, horizon, priority, start/target dates.
- Success criteria, starting and target measurements, action plan and obstacle response.
- Goal status, search/filter, progress history, dashboard statistics and templates.

ADVANCED (includes Standard)
- Milestone roadmap and completion tracking.
- Goal reviews, confidence ratings and check-ins.
- Private evidence attachments and vision documents.

PRO (includes Advanced and Standard)
- Goal budgets and funding progress.
- Goal-to-goal prerequisites/dependencies.
- Strategic sequencing and resource planning.

LOCKED FEATURES
Unavailable plan features remain visible as blurred previews with an upgrade explanation. The JavaScript blocks the action and the existing Supabase RLS policies enforce access at the database level.

DATABASE INTEGRATION
The current LifeTrack Supabase project was inspected. It already contains the goals, goal_milestones, goal_progress_entries, goal_reviews, goal_check_ins, goal_attachments, goal_budgets and goal_dependencies tables, plan-aware RLS policies, the has_active_goal_plan helper, and a private goal-files storage bucket with owner-scoped upload/read/delete policies and a 10 MB file limit. The SQL file is provided to audit those live settings; do not run it as a migration because it only contains SELECT statements.

INSTALL
1. Put goals.html, goals.css and goals.js in the same root directory as dashboard.css, supabase.js and auth-guard.js.
2. Keep the existing goals.html link in the dashboard sidebar pointing to goals.html.
3. Open goals.html after signing in. The shared auth guard must initialize window.lifeTrackUser and window.lifeTrackSupabase.
4. Do not expose a Supabase service-role key in the browser.

NOTES
- Evidence files are uploaded to the private goal-files bucket and opened through short-lived signed URLs.
- This page uses the existing LifeTrack subscription row and does not alter plans, prices or subscriptions.
- Database policies are the final authority. A blurred interface alone is not security.
- Goal progress uses a single measured value against a target value. If the target changes, edit the goal before recording a value outside its target range.
