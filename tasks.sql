-- LifeTrack Tasks — Advanced/Premium extension migration
-- SAFE SCOPE:
--   * Creates one new table and one Premium analytics RPC.
--   * Does not alter or replace lifetrack_tasks, subscriptions, profiles or Auth.
--   * Does not change existing customer data or subscription records.
-- Apply manually in the Supabase SQL Editor only after reviewing this file.

begin;

create table if not exists public.lifetrack_task_extensions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null unique
    references public.lifetrack_tasks(id) on delete cascade,
  user_id uuid not null
    references auth.users(id) on delete cascade,
  checklist jsonb not null default '[]'::jsonb
    check (jsonb_typeof(checklist) = 'array'),
  recurrence text not null default 'none'
    check (recurrence in ('none','daily','weekly','monthly')),
  estimated_minutes integer
    check (estimated_minutes is null or estimated_minutes between 1 and 1440),
  reminder_at timestamptz,
  reminder_sent_at timestamptz,
  labels text[] not null default '{}',
  waiting_for text,
  delegated_to text,
  time_block_start timestamptz,
  time_block_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lifetrack_task_extensions_time_order
    check (
      time_block_start is null
      or time_block_end is null
      or time_block_end > time_block_start
    )
);

create index if not exists lifetrack_task_extensions_user_id_idx
  on public.lifetrack_task_extensions(user_id);

alter table public.lifetrack_task_extensions enable row level security;

-- Explicit grants are required for Data API access on projects where new public
-- tables are no longer exposed automatically. RLS remains the row-level gate.
revoke all on table public.lifetrack_task_extensions from anon;
grant select, insert, update, delete
  on table public.lifetrack_task_extensions to authenticated;

-- All four policies require both ownership and an active Advanced/Premium plan.
-- The database stores Premium as 'pro'; the UI displays it as 'Premium'.
drop policy if exists "Advanced subscribers read own task extensions"
  on public.lifetrack_task_extensions;
create policy "Advanced subscribers read own task extensions"
on public.lifetrack_task_extensions
for select to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.lifetrack_tasks t
    where t.id = task_id
      and t.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.plan in ('advanced','pro')
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
);

drop policy if exists "Advanced subscribers create own task extensions"
  on public.lifetrack_task_extensions;
create policy "Advanced subscribers create own task extensions"
on public.lifetrack_task_extensions
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.lifetrack_tasks t
    where t.id = task_id
      and t.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.plan in ('advanced','pro')
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
);

drop policy if exists "Advanced subscribers update own task extensions"
  on public.lifetrack_task_extensions;
create policy "Advanced subscribers update own task extensions"
on public.lifetrack_task_extensions
for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.lifetrack_tasks t
    where t.id = task_id
      and t.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.plan in ('advanced','pro')
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.lifetrack_tasks t
    where t.id = task_id
      and t.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.plan in ('advanced','pro')
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
);

drop policy if exists "Advanced subscribers delete own task extensions"
  on public.lifetrack_task_extensions;
create policy "Advanced subscribers delete own task extensions"
on public.lifetrack_task_extensions
for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.lifetrack_tasks t
    where t.id = task_id
      and t.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.plan in ('advanced','pro')
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
);

-- Premium-only analytics. SECURITY INVOKER preserves caller RLS on task rows.
create or replace function public.get_premium_task_analytics()
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.plan = 'pro'
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  ) then
    raise exception 'Premium subscription required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total', count(*),
    'completed', count(*) filter (where t.status = 'completed'),
    'month_total', count(*) filter (
      where t.task_date >= date_trunc('month', current_date)::date
    ),
    'daily_average', round(
      (count(*) filter (
        where t.task_date >= date_trunc('month', current_date)::date
      ))::numeric / greatest(extract(day from current_date), 1),
      1
    ),
    'last_7_days', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'date', days.day::date,
            'completed', (
              select count(*)
              from public.lifetrack_tasks t2
              where t2.user_id = (select auth.uid())
                and t2.status = 'completed'
                and t2.completed_at::date = days.day::date
            )
          ) order by days.day
        ),
        '[]'::jsonb
      )
      from generate_series(
        current_date - 6,
        current_date,
        interval '1 day'
      ) as days(day)
    )
  )
  into result
  from public.lifetrack_tasks t
  where t.user_id = (select auth.uid());

  return result;
end;
$$;

revoke all on function public.get_premium_task_analytics() from public, anon;
grant execute on function public.get_premium_task_analytics() to authenticated;

commit;
