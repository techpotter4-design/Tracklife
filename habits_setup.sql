-- LifeTrack: Habits & Routines database setup
-- Run once in Supabase Dashboard > SQL Editor.
-- All rows are private to the authenticated owner through Row Level Security.

create extension if not exists pgcrypto;

create table if not exists public.habits (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null check (char_length(name) between 1 and 90),
    description text,
    category text not null default 'Personal growth',
    difficulty text not null default 'moderate'
        check (difficulty in ('easy', 'moderate', 'challenging')),
    frequency text not null default 'daily'
        check (frequency in ('daily', 'weekdays', 'weekends', 'weekly')),
    weekdays integer[] not null default array[0,1,2,3,4,5,6],
    start_date date not null default current_date,
    target_value numeric(12,2) not null default 1 check (target_value > 0),
    target_unit text not null default 'times',
    preferred_time text,
    cue text,
    reward text,
    status text not null default 'active'
        check (status in ('active', 'paused', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.habit_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    habit_id uuid not null references public.habits(id) on delete cascade,
    log_date date not null default current_date,
    amount numeric(12,2) not null default 0 check (amount >= 0),
    status text not null default 'partial'
        check (status in ('completed', 'partial', 'skipped')),
    note text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (habit_id, log_date)
);

create table if not exists public.routines (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null check (char_length(name) between 1 and 90),
    description text,
    start_time time,
    period text not null default 'morning'
        check (period in ('morning', 'afternoon', 'evening', 'anytime')),
    weekdays integer[] not null default array[1,2,3,4,5],
    status text not null default 'active'
        check (status in ('active', 'paused', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.routine_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    routine_id uuid not null references public.routines(id) on delete cascade,
    habit_id uuid references public.habits(id) on delete set null,
    title text not null check (char_length(title) between 1 and 160),
    position integer not null default 1,
    estimated_minutes integer
        check (estimated_minutes is null or estimated_minutes between 1 and 1440),
    created_at timestamptz not null default now()
);


create table if not exists public.routine_item_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    routine_id uuid not null references public.routines(id) on delete cascade,
    routine_item_id uuid not null references public.routine_items(id) on delete cascade,
    log_date date not null default current_date,
    is_completed boolean not null default false,
    completed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (routine_item_id, log_date)
);

create table if not exists public.habit_reflections (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    reflection_date date not null default current_date,
    prompt text not null,
    content text not null check (char_length(content) between 1 and 3000),
    created_at timestamptz not null default now()
);

create index if not exists habits_user_status_idx
    on public.habits(user_id, status);
create index if not exists habit_logs_user_date_idx
    on public.habit_logs(user_id, log_date desc);
create index if not exists habit_logs_habit_date_idx
    on public.habit_logs(habit_id, log_date desc);
create index if not exists routines_user_status_idx
    on public.routines(user_id, status);
create index if not exists routine_items_routine_position_idx
    on public.routine_items(routine_id, position);
create index if not exists routine_item_logs_user_date_idx
    on public.routine_item_logs(user_id, log_date desc);
create index if not exists routine_item_logs_routine_date_idx
    on public.routine_item_logs(routine_id, log_date desc);
create index if not exists habit_reflections_user_date_idx
    on public.habit_reflections(user_id, reflection_date desc);

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.routines enable row level security;
alter table public.routine_items enable row level security;
alter table public.routine_item_logs enable row level security;
alter table public.habit_reflections enable row level security;

drop policy if exists "Users manage own habits" on public.habits;
create policy "Users manage own habits"
on public.habits for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "Users manage own habit logs" on public.habit_logs;
create policy "Users manage own habit logs"
on public.habit_logs for all to authenticated
using (
    user_id = (select auth.uid())
    and exists (
        select 1 from public.habits h
        where h.id = habit_id and h.user_id = (select auth.uid())
    )
)
with check (
    user_id = (select auth.uid())
    and exists (
        select 1 from public.habits h
        where h.id = habit_id and h.user_id = (select auth.uid())
    )
);

drop policy if exists "Users manage own routines" on public.routines;
create policy "Users manage own routines"
on public.routines for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "Users manage own routine items" on public.routine_items;
create policy "Users manage own routine items"
on public.routine_items for all to authenticated
using (
    user_id = (select auth.uid())
    and exists (
        select 1 from public.routines r
        where r.id = routine_items.routine_id and r.user_id = (select auth.uid())
    )
    and (
        habit_id is null or exists (
            select 1 from public.habits h
            where h.id = routine_items.habit_id and h.user_id = (select auth.uid())
        )
    )
)
with check (
    user_id = (select auth.uid())
    and exists (
        select 1 from public.routines r
        where r.id = routine_items.routine_id and r.user_id = (select auth.uid())
    )
    and (
        habit_id is null or exists (
            select 1 from public.habits h
            where h.id = routine_items.habit_id and h.user_id = (select auth.uid())
        )
    )
);

drop policy if exists "Users manage own routine item logs" on public.routine_item_logs;
create policy "Users manage own routine item logs"
on public.routine_item_logs for all to authenticated
using (
    user_id = (select auth.uid())
    and exists (
        select 1 from public.routines r
        where r.id = routine_item_logs.routine_id and r.user_id = (select auth.uid())
    )
    and exists (
        select 1 from public.routine_items ri
        where ri.id = routine_item_logs.routine_item_id
          and ri.routine_id = routine_item_logs.routine_id
          and ri.user_id = (select auth.uid())
    )
)
with check (
    user_id = (select auth.uid())
    and exists (
        select 1 from public.routines r
        where r.id = routine_item_logs.routine_id and r.user_id = (select auth.uid())
    )
    and exists (
        select 1 from public.routine_items ri
        where ri.id = routine_item_logs.routine_item_id
          and ri.routine_id = routine_item_logs.routine_id
          and ri.user_id = (select auth.uid())
    )
);

drop policy if exists "Users manage own habit reflections" on public.habit_reflections;
create policy "Users manage own habit reflections"
on public.habit_reflections for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.habits to authenticated;
grant select, insert, update, delete on public.habit_logs to authenticated;
grant select, insert, update, delete on public.routines to authenticated;
grant select, insert, update, delete on public.routine_items to authenticated;
grant select, insert, update, delete on public.routine_item_logs to authenticated;
grant select, insert, update, delete on public.habit_reflections to authenticated;

-- Security note:
-- These policies enforce per-user data isolation. The plan checks in the
-- browser are interface controls, not an authorization boundary. Add trusted
-- server-side/database entitlement checks before enforcing paid feature limits.

-- Database-enforced Advanced / Pro analytics endpoint.
-- SECURITY INVOKER preserves the caller's own RLS visibility.
create or replace function public.get_habit_insights(
    p_days integer default 30,
    p_through_date date default current_date
)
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
        raise exception 'Authentication is required.';
    end if;

    if p_days not in (7, 30, 90) then
        raise exception 'Choose a supported insights period: 7, 30 or 90 days.';
    end if;

    if not exists (
        select 1
        from public.subscriptions s
        where s.user_id = (select auth.uid())
          and s.status = 'active'
          and (
              (p_days in (7, 30) and lower(s.plan) in ('advanced', 'pro'))
              or (p_days = 90 and lower(s.plan) = 'pro')
          )
          and (s.starts_at is null or s.starts_at <= now())
          and (s.ends_at is null or s.ends_at > now())
    ) then
        if p_days = 90 then
            raise exception 'The 90-day insights report requires an active Pro subscription.';
        else
            raise exception 'Detailed habit insights require an active Advanced or Pro subscription.';
        end if;
    end if;

    with date_range as (
        select generate_series(
            p_through_date - (p_days - 1),
            p_through_date,
            interval '1 day'
        )::date as activity_date
    ), scheduled_entries as (
        select
            h.id as habit_id,
            h.name,
            h.target_value,
            d.activity_date
        from public.habits h
        cross join date_range d
        where h.user_id = (select auth.uid())
          and h.status = 'active'
          and d.activity_date >= h.start_date
          and case h.frequency
              when 'daily' then true
              when 'weekdays' then extract(isodow from d.activity_date) between 1 and 5
              when 'weekends' then extract(isodow from d.activity_date) in (6, 7)
              when 'weekly' then extract(dow from d.activity_date)::integer = any(h.weekdays)
              else false
          end
    ), outcomes as (
        select
            e.habit_id,
            e.name,
            e.activity_date,
            coalesce(l.status = 'completed', false) as is_completed
        from scheduled_entries e
        left join public.habit_logs l
          on l.habit_id = e.habit_id
         and l.user_id = (select auth.uid())
         and l.log_date = e.activity_date
    ), totals as (
        select
            count(*)::integer as total_scheduled,
            count(*) filter (where is_completed)::integer as total_completed
        from outcomes
    ), by_day as (
        select
            activity_date,
            count(*)::integer as scheduled,
            count(*) filter (where is_completed)::integer as completed
        from outcomes
        group by activity_date
    ), by_habit as (
        select
            habit_id,
            name,
            count(*)::integer as scheduled,
            count(*) filter (where is_completed)::integer as completed
        from outcomes
        group by habit_id, name
    )
    select jsonb_build_object(
        'totalScheduled', totals.total_scheduled,
        'totalCompleted', totals.total_completed,
        'completionRate', case
            when totals.total_scheduled = 0 then 0
            else round(totals.total_completed::numeric * 100 / totals.total_scheduled)::integer
        end,
        'byDay', coalesce((
            select jsonb_agg(
                jsonb_build_object(
                    'activityDate', by_day.activity_date,
                    'scheduled', by_day.scheduled,
                    'completed', by_day.completed,
                    'rate', case when by_day.scheduled = 0 then 0
                        else round(by_day.completed::numeric * 100 / by_day.scheduled)::integer end
                ) order by by_day.activity_date
            ) from by_day
        ), '[]'::jsonb),
        'byHabit', coalesce((
            select jsonb_agg(
                jsonb_build_object(
                    'habitId', by_habit.habit_id,
                    'name', by_habit.name,
                    'scheduled', by_habit.scheduled,
                    'completed', by_habit.completed,
                    'rate', case when by_habit.scheduled = 0 then 0
                        else round(by_habit.completed::numeric * 100 / by_habit.scheduled)::integer end
                ) order by by_habit.name
            ) from by_habit
        ), '[]'::jsonb)
    ) into result
    from totals;

    return result;
end;
$$;

revoke all on function public.get_habit_insights(integer, date) from public, anon;
grant execute on function public.get_habit_insights(integer, date) to authenticated;

-- Cover the foreign keys used when validating routine ownership and links.
create index if not exists routine_items_user_id_idx on public.routine_items(user_id);
create index if not exists routine_items_habit_id_idx on public.routine_items(habit_id);
