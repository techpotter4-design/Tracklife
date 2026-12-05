-- LifeTrack Goals & Milestones: safe progress baseline migration
-- Run in Supabase SQL Editor after reviewing. This does not delete or reset data.
-- A baseline makes progress accurate for goals that begin above zero.

alter table public.goals
  add column if not exists baseline_value numeric not null default 0;

alter table public.goals
  drop constraint if exists goals_baseline_value_nonnegative;

alter table public.goals
  add constraint goals_baseline_value_nonnegative
  check (baseline_value >= 0);

-- Verify expected core tables, RLS, and baseline column.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'goals','goal_milestones','goal_progress_entries','goal_reviews',
    'goal_check_ins','goal_attachments','goal_budgets','goal_dependencies',
    'goal_task_links','goal_habit_links'
  )
order by c.relname;

select column_name, data_type, column_default
from information_schema.columns
where table_schema='public' and table_name='goals'
  and column_name in ('baseline_value','current_value','target_value','progress_percent');

-- Expected access model already observed in the project:
-- Standard: own goals + progress history.
-- Advanced: Standard + milestones, reviews, check-ins, private evidence.
-- Pro: Advanced + goal budgets and dependencies.
-- Keep RLS enabled and enforce these permissions in policies, not just UI.
