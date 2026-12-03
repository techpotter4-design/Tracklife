-- LifeTrack Goals & Milestones: additive extension
-- Existing goals, goal_milestones, goal_progress_entries and goal_reviews are preserved.
-- Apply only after reviewing the current project's schema and backup policy.

create table if not exists public.goal_task_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  task_id uuid not null references public.lifetrack_tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (goal_id, task_id)
);

create table if not exists public.goal_habit_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  contribution_note text,
  created_at timestamptz not null default now(),
  unique (goal_id, habit_id)
);

create table if not exists public.goal_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  milestone_id uuid references public.goal_milestones(id) on delete set null,
  storage_path text not null,
  file_name text not null,
  content_type text,
  file_size bigint check (file_size is null or file_size between 1 and 10485760),
  caption text,
  created_at timestamptz not null default now()
);

create table if not exists public.goal_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 140),
  target_amount numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  due_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.goal_dependencies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  depends_on_goal_id uuid references public.goals(id) on delete cascade,
  milestone_id uuid references public.goal_milestones(id) on delete cascade,
  depends_on_milestone_id uuid references public.goal_milestones(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (
    (depends_on_goal_id is not null and depends_on_milestone_id is null and goal_id <> depends_on_goal_id)
    or (depends_on_goal_id is null and milestone_id is not null and depends_on_milestone_id is not null and milestone_id <> depends_on_milestone_id)
  )
);

create table if not exists public.goal_check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  check_in_date date not null default current_date,
  mood text check (mood is null or mood in ('great','good','neutral','difficult')),
  progress_note text,
  obstacle text,
  next_action text,
  created_at timestamptz not null default now()
);

create table if not exists public.goal_recovery_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  obstacle text not null,
  recovery_action text not null,
  revised_due_date date,
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists goal_task_links_user_goal_idx on public.goal_task_links(user_id, goal_id);
create index if not exists goal_habit_links_user_goal_idx on public.goal_habit_links(user_id, goal_id);
create index if not exists goal_attachments_user_goal_idx on public.goal_attachments(user_id, goal_id);
create index if not exists goal_budgets_user_goal_idx on public.goal_budgets(user_id, goal_id);
create index if not exists goal_dependencies_user_goal_idx on public.goal_dependencies(user_id, goal_id);
create index if not exists goal_check_ins_user_goal_date_idx on public.goal_check_ins(user_id, goal_id, check_in_date desc);
create index if not exists goal_recovery_plans_user_goal_idx on public.goal_recovery_plans(user_id, goal_id);

-- RLS is enabled on every exposed table. Access is restricted to the authenticated owner
-- and additionally verifies ownership of the referenced parent goal.
do $$
declare
  t text;
  extra_check text;
begin
  foreach t in array array[
    'goal_task_links','goal_habit_links','goal_attachments','goal_budgets',
    'goal_dependencies','goal_check_ins','goal_recovery_plans'
  ]
  loop
    extra_check := case t
      when 'goal_task_links' then
        ' and exists (select 1 from public.lifetrack_tasks x where x.id = task_id and x.user_id = (select auth.uid()))'
      when 'goal_habit_links' then
        ' and exists (select 1 from public.habits x where x.id = habit_id and x.user_id = (select auth.uid()))'
      when 'goal_attachments' then
        ' and (milestone_id is null or exists (select 1 from public.goal_milestones x where x.id = milestone_id and x.goal_id = goal_id and x.user_id = (select auth.uid())))'
      when 'goal_dependencies' then
        ' and (depends_on_goal_id is null or exists (select 1 from public.goals x where x.id = depends_on_goal_id and x.user_id = (select auth.uid()))) and (milestone_id is null or exists (select 1 from public.goal_milestones x where x.id = milestone_id and x.goal_id = goal_id and x.user_id = (select auth.uid()))) and (depends_on_milestone_id is null or exists (select 1 from public.goal_milestones x where x.id = depends_on_milestone_id and x.user_id = (select auth.uid())))'
      else ''
    end;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid()) and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))%s) with check (user_id = (select auth.uid()) and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))%s)',
      t || '_owner_all', t, extra_check, extra_check
    );
  end loop;
end $$;

-- Do not grant public/anonymous access. Authenticated grants are scoped by RLS.
grant select, insert, update, delete on
  public.goal_task_links,
  public.goal_habit_links,
  public.goal_attachments,
  public.goal_budgets,
  public.goal_dependencies,
  public.goal_check_ins,
  public.goal_recovery_plans
to authenticated;
