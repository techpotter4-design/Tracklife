-- LifeTrack Goals & Milestones: database compatibility and security verification
-- Existing project schema already contains these tables and plan policies.
-- This file is an audit/verification script; it intentionally does not drop or
-- recreate customer data, policies, buckets, or functions.

-- 1) Confirm required goal tables exist and RLS is enabled.
select c.relname as table_name,
       c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'goals', 'goal_milestones', 'goal_progress_entries',
    'goal_reviews', 'goal_check_ins', 'goal_attachments',
    'goal_budgets', 'goal_dependencies'
  )
order by c.relname;

-- 2) Review the actual authorization policies applied to those tables.
select c.relname as table_name,
       p.polname as policy_name,
       p.polcmd as command,
       pg_get_expr(p.polqual, p.polrelid) as using_expression,
       pg_get_expr(p.polwithcheck, p.polrelid) as check_expression
from pg_policy p
join pg_class c on c.oid = p.polrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'goals', 'goal_milestones', 'goal_progress_entries',
    'goal_reviews', 'goal_check_ins', 'goal_attachments',
    'goal_budgets', 'goal_dependencies'
  )
order by c.relname, p.polname;

-- 3) Confirm the plan-check helper exists.
select n.nspname as schema_name,
       p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.proname = 'has_active_goal_plan';

-- 4) Confirm the evidence bucket remains private and capped at 10 MB.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'goal-files';

-- Expected authorization model:
-- goals + progress history: Standard, Advanced and Pro, own user_id only.
-- milestones, reviews, check-ins and evidence: Advanced and Pro, own user_id
-- and own parent goal only.
-- goal budgets and goal dependencies: Pro only, own user_id and own goals only.
-- Never replace these policies with frontend-only plan checks.

-- 5) Confirm private evidence storage access policies exist.
select policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname in (
    'Advanced users upload own goal files',
    'Advanced users read own goal files',
    'Advanced users delete own goal files'
  )
order by policyname;
