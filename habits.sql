-- LifeTrack Habits & Routines — subscription-aware extension migration
-- Apply this file in Supabase SQL Editor after backing up the project.
-- Existing habits, routines, logs and routine items are preserved.

begin;

-- A single database-side subscription check is shared by paid feature policies.
create or replace function public.lifetrack_has_feature_plan(p_required text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
      and case lower(coalesce(p_required, 'standard'))
        when 'standard' then lower(s.plan) in ('standard', 'advanced', 'pro', 'premium')
        when 'advanced' then lower(s.plan) in ('advanced', 'pro', 'premium')
        when 'pro' then lower(s.plan) in ('pro', 'premium')
        else false
      end
  );
$$;

revoke all on function public.lifetrack_has_feature_plan(text) from public;
grant execute on function public.lifetrack_has_feature_plan(text) to authenticated;

-- Advanced habit tools: cues/rewards, target planning and private reflection.
alter table public.routine_items add column if not exists is_active boolean not null default true;\n\ncreate table if not exists public.habit_advanced_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  weekly_target numeric,
  monthly_target numeric,
  stacking_trigger text,
  reward_plan text,
  reminder_time time,
  reminder_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habit_advanced_settings_user_habit_unique unique (user_id, habit_id),
  constraint habit_advanced_settings_targets_positive check (
    (weekly_target is null or weekly_target > 0)
    and (monthly_target is null or monthly_target > 0)
  )
);

create table if not exists public.routine_advanced_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null references public.routines(id) on delete cascade,
  time_block_start time,
  time_block_end time,
  optimisation_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint routine_advanced_settings_user_routine_unique unique (user_id, routine_id)
);

create table if not exists public.habit_reflection_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid references public.habits(id) on delete set null,
  reflection_date date not null default current_date,
  prompt text not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.habit_automation_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid references public.habits(id) on delete cascade,
  routine_id uuid references public.routines(id) on delete cascade,
  rule_name text not null,
  trigger_type text not null,
  action_config jsonb not null default '{}'::jsonb,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habit_automation_target_check check (habit_id is not null or routine_id is not null)
);

create index if not exists habit_advanced_settings_user_idx on public.habit_advanced_settings(user_id);
create index if not exists routine_advanced_settings_user_idx on public.routine_advanced_settings(user_id);
create index if not exists habit_reflection_entries_user_date_idx on public.habit_reflection_entries(user_id, reflection_date desc);
create index if not exists habit_automation_rules_user_idx on public.habit_automation_rules(user_id);

alter table public.habit_advanced_settings enable row level security;
alter table public.routine_advanced_settings enable row level security;
alter table public.habit_reflection_entries enable row level security;
alter table public.habit_automation_rules enable row level security;

drop policy if exists "Advanced users manage own habit settings" on public.habit_advanced_settings;
create policy "Advanced users manage own habit settings"
on public.habit_advanced_settings for all to authenticated
using (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('advanced'))
with check (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('advanced'));

drop policy if exists "Pro users manage own routine settings" on public.routine_advanced_settings;
create policy "Pro users manage own routine settings"
on public.routine_advanced_settings for all to authenticated
using (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('pro'))
with check (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('pro'));

drop policy if exists "Advanced users manage own habit reflection entries" on public.habit_reflection_entries;
create policy "Advanced users manage own habit reflection entries"
on public.habit_reflection_entries for all to authenticated
using (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('advanced'))
with check (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('advanced'));

drop policy if exists "Pro users manage own habit automation rules" on public.habit_automation_rules;
create policy "Pro users manage own habit automation rules"
on public.habit_automation_rules for all to authenticated
using (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('pro'))
with check (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('pro'));

grant select, insert, update, delete on public.habit_advanced_settings to authenticated;
grant select, insert, update, delete on public.routine_advanced_settings to authenticated;
grant select, insert, update, delete on public.habit_reflection_entries to authenticated;
grant select, insert, update, delete on public.habit_automation_rules to authenticated;

-- The existing reflection table is an Advanced tool. Keep its existing data,
-- but replace the owner-only policy with owner + active-plan validation.
drop policy if exists "Users manage own habit reflections" on public.habit_reflections;
create policy "Advanced users manage own habit reflections"
on public.habit_reflections for all to authenticated
using (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('advanced'))
with check (user_id = (select auth.uid()) and public.lifetrack_has_feature_plan('advanced'));

commit;

-- Existing base tables remain Standard-accessible:
-- habits, habit_logs, routines, routine_items and routine_item_logs.
-- The application must still gate premium UI and call protected tables only
-- after verifying the user's active subscription.
