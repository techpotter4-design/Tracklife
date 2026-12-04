-- LifeTrack Study & Learning module
-- This is the source-controlled equivalent of migration create_study_learning_module.
-- It is additive and uses the existing subscription helper.

create table if not exists public.study_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  category text not null default 'General',
  provider text,
  instructor text,
  description text,
  course_url text,
  target_date date,
  status text not null default 'planned' check (status in ('planned','in_progress','completed','paused')),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  total_lessons integer not null default 0 check (total_lessons >= 0),
  completed_lessons integer not null default 0 check (completed_lessons >= 0 and completed_lessons <= total_lessons),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.study_courses(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  session_date date not null default current_date,
  start_time time,
  duration_minutes integer not null default 25 check (duration_minutes between 5 and 1440),
  session_type text not null default 'focus' check (session_type in ('focus','revision','reading','practice','assignment')),
  status text not null default 'planned' check (status in ('planned','completed','skipped')),
  recurrence_rule text not null default 'none' check (recurrence_rule in ('none','daily','weekly','monthly')),
  recurrence_until date,
  reminder_minutes integer check (reminder_minutes is null or reminder_minutes in (5,10,15,30,60)),
  notes text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_session_recurrence_dates check (
    (recurrence_rule = 'none' and recurrence_until is null)
    or (recurrence_rule <> 'none' and recurrence_until is not null and recurrence_until >= session_date)
  )
);

create table if not exists public.study_resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.study_courses(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  resource_url text not null,
  resource_type text not null default 'website' check (resource_type in ('video','article','book','website','document','course','other')),
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.study_courses(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  content text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.study_flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.study_courses(id) on delete set null,
  deck_name text not null default 'My flashcards',
  front_text text not null check (char_length(btrim(front_text)) between 1 and 1000),
  back_text text not null check (char_length(btrim(back_text)) between 1 and 3000),
  review_count integer not null default 0 check (review_count >= 0),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.study_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  weekly_target_minutes integer not null default 600 check (weekly_target_minutes between 30 and 10080),
  focus_minutes integer not null default 25 check (focus_minutes in (15,25,45,60)),
  break_minutes integer not null default 5 check (break_minutes in (5,10,15)),
  updated_at timestamptz not null default now()
);

create index if not exists study_courses_user_updated_idx on public.study_courses(user_id, updated_at desc);
create index if not exists study_sessions_user_date_idx on public.study_sessions(user_id, session_date desc);
create index if not exists study_sessions_course_idx on public.study_sessions(course_id);
create index if not exists study_resources_user_created_idx on public.study_resources(user_id, created_at desc);
create index if not exists study_notes_user_updated_idx on public.study_notes(user_id, updated_at desc);
create index if not exists study_flashcards_user_deck_idx on public.study_flashcards(user_id, deck_name);
create index if not exists study_resources_course_idx on public.study_resources(course_id);
create index if not exists study_notes_course_idx on public.study_notes(course_id);
create index if not exists study_flashcards_course_idx on public.study_flashcards(course_id);

do $$
declare t text;
begin
  foreach t in array array['study_courses','study_sessions','study_resources','study_notes','study_flashcards','study_settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;

drop policy if exists study_courses_owner_access on public.study_courses;
create policy study_courses_owner_access on public.study_courses
for all to authenticated
using (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('standard')))
with check (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('standard')));

drop policy if exists study_sessions_owner_access on public.study_sessions;
create policy study_sessions_owner_access on public.study_sessions
for all to authenticated
using (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('standard')))
with check (
  user_id = (select auth.uid())
  and (select public.lifetrack_has_feature_plan('standard'))
  and (
    (recurrence_rule = 'none' and recurrence_until is null and reminder_minutes is null)
    or (select public.lifetrack_has_feature_plan('advanced'))
  )
  and (
    course_id is null
    or exists (
      select 1 from public.study_courses c
      where c.id = study_sessions.course_id and c.user_id = (select auth.uid())
    )
  )
);

drop policy if exists study_resources_owner_access on public.study_resources;
create policy study_resources_owner_access on public.study_resources
for all to authenticated
using (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('standard')))
with check (
  user_id = (select auth.uid())
  and (select public.lifetrack_has_feature_plan('standard'))
  and (
    course_id is null
    or exists (
      select 1 from public.study_courses c
      where c.id = study_resources.course_id and c.user_id = (select auth.uid())
    )
  )
);

drop policy if exists study_notes_advanced_access on public.study_notes;
create policy study_notes_advanced_access on public.study_notes
for all to authenticated
using (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('advanced')))
with check (
  user_id = (select auth.uid())
  and (select public.lifetrack_has_feature_plan('advanced'))
  and (
    course_id is null
    or exists (
      select 1 from public.study_courses c
      where c.id = study_notes.course_id and c.user_id = (select auth.uid())
    )
  )
);

drop policy if exists study_flashcards_premium_access on public.study_flashcards;
create policy study_flashcards_premium_access on public.study_flashcards
for all to authenticated
using (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('pro')))
with check (
  user_id = (select auth.uid())
  and (select public.lifetrack_has_feature_plan('pro'))
  and (
    course_id is null
    or exists (
      select 1 from public.study_courses c
      where c.id = study_flashcards.course_id and c.user_id = (select auth.uid())
    )
  )
);

drop policy if exists study_settings_owner_access on public.study_settings;
create policy study_settings_owner_access on public.study_settings
for all to authenticated
using (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('standard')))
with check (user_id = (select auth.uid()) and (select public.lifetrack_has_feature_plan('standard')));
