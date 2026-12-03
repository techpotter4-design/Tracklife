-- LifeTrack Calendar & Scheduling
-- Review this migration before running it in the Supabase SQL Editor.
-- It creates a private per-user event table and enforces Advanced fields in RLS.
-- It does not modify subscriptions, tasks, auth users, or existing policies.

create table if not exists public.life_calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  description text check (description is null or char_length(description) <= 1800),
  category text not null default 'personal'
    check (category in ('personal','work','study','health','family','finance','travel','other')),
  color text not null default 'violet'
    check (color in ('violet','blue','mint','amber','rose')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  location text check (location is null or char_length(location) <= 180),
  recurrence_frequency text not null default 'none'
    check (recurrence_frequency in ('none','daily','weekly','monthly')),
  recurrence_until date,
  reminder_minutes integer
    check (reminder_minutes is null or reminder_minutes in (5,15,30,60,1440)),
  is_time_block boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint life_calendar_events_valid_time check (ends_at > starts_at),
  constraint life_calendar_events_recurrence_until check (
    (recurrence_frequency = 'none' and recurrence_until is null)
    or (recurrence_frequency <> 'none' and recurrence_until is not null and recurrence_until >= starts_at::date)
  )
);

create index if not exists life_calendar_events_user_start_idx
  on public.life_calendar_events (user_id, starts_at);
create index if not exists life_calendar_events_user_category_idx
  on public.life_calendar_events (user_id, category);

alter table public.life_calendar_events enable row level security;

-- Recreate only this feature's policies, allowing safe reruns of this file.
drop policy if exists "Calendar events: read own active subscription" on public.life_calendar_events;
drop policy if exists "Calendar events: create own active subscription" on public.life_calendar_events;
drop policy if exists "Calendar events: update own active subscription" on public.life_calendar_events;
drop policy if exists "Calendar events: delete own active subscription" on public.life_calendar_events;

create policy "Calendar events: read own active subscription"
on public.life_calendar_events for select to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
);

create policy "Calendar events: create own active subscription"
on public.life_calendar_events for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
  and (
    (recurrence_frequency = 'none' and recurrence_until is null and reminder_minutes is null and is_time_block = false)
    or exists (
      select 1 from public.subscriptions s
      where s.user_id = (select auth.uid())
        and s.status = 'active'
        and s.plan in ('advanced','pro')
        and (s.starts_at is null or s.starts_at <= now())
        and (s.ends_at is null or s.ends_at > now())
    )
  )
);

create policy "Calendar events: update own active subscription"
on public.life_calendar_events for update to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
  and (
    (recurrence_frequency = 'none' and recurrence_until is null and reminder_minutes is null and is_time_block = false)
    or exists (
      select 1 from public.subscriptions s
      where s.user_id = (select auth.uid())
        and s.status = 'active'
        and s.plan in ('advanced','pro')
        and (s.starts_at is null or s.starts_at <= now())
        and (s.ends_at is null or s.ends_at > now())
    )
  )
);

create policy "Calendar events: delete own active subscription"
on public.life_calendar_events for delete to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  )
);

grant select, insert, update, delete on public.life_calendar_events to authenticated;
revoke all on public.life_calendar_events from anon;

create or replace function public.set_life_calendar_events_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists life_calendar_events_updated_at on public.life_calendar_events;
create trigger life_calendar_events_updated_at
before update on public.life_calendar_events
for each row execute function public.set_life_calendar_events_updated_at();

-- IMPORTANT: On projects where public tables are not automatically exposed,
-- also enable life_calendar_events in Supabase Dashboard > Integrations > Data API.
-- SQL grants and RLS are required but do not by themselves expose a table to PostgREST.

-- Premium insights are separately verified by the database. This function
-- returns only an entitlement boolean; the page computes descriptive insights
-- from the signed-in user's own RLS-protected event rows.
create or replace function public.can_view_premium_calendar_insights()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.status = 'active'
      and s.plan = 'pro'
      and (s.starts_at is null or s.starts_at <= now())
      and (s.ends_at is null or s.ends_at > now())
  );
$$;

revoke all on function public.can_view_premium_calendar_insights() from public, anon;
grant execute on function public.can_view_premium_calendar_insights() to authenticated;

revoke all on function public.set_life_calendar_events_updated_at() from public, anon, authenticated;
