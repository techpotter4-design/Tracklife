-- LifeTrack Goals & Milestones foundation migration
-- Review and back up the Supabase project before running this file.
-- Additive: preserves the existing goals, goal_milestones, goal_progress_entries and goal_reviews tables.
-- This file is delivered for manual application; it has NOT been run against production.

begin;

-- Create optional extension tables only when an installation is missing them.
create table if not exists public.goal_task_links (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  task_id uuid not null references public.lifetrack_tasks(id) on delete cascade,
  created_at timestamptz not null default now(), unique(goal_id,task_id)
);
create table if not exists public.goal_habit_links (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  contribution_note text, created_at timestamptz not null default now(), unique(goal_id,habit_id)
);
create table if not exists public.goal_attachments (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  milestone_id uuid references public.goal_milestones(id) on delete set null,
  storage_path text not null, file_name text not null, content_type text,
  file_size bigint check(file_size is null or file_size between 1 and 10485760),
  caption text, created_at timestamptz not null default now()
);
create table if not exists public.goal_budgets (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null check(char_length(trim(title)) between 2 and 140),
  target_amount numeric(14,2) not null check(target_amount>0),
  current_amount numeric(14,2) not null default 0 check(current_amount>=0),
  currency text not null default 'KES' check(currency ~ '^[A-Z]{3}$'),
  due_date date, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.goal_dependencies (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  depends_on_goal_id uuid references public.goals(id) on delete cascade,
  milestone_id uuid references public.goal_milestones(id) on delete cascade,
  depends_on_milestone_id uuid references public.goal_milestones(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((depends_on_goal_id is not null and depends_on_milestone_id is null and goal_id<>depends_on_goal_id)
      or (depends_on_goal_id is null and milestone_id is not null and depends_on_milestone_id is not null and milestone_id<>depends_on_milestone_id))
);
create table if not exists public.goal_check_ins (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  check_in_date date not null default current_date,
  mood text check(mood is null or mood in ('great','good','neutral','difficult')),
  progress_note text, obstacle text, next_action text, created_at timestamptz not null default now()
);
create table if not exists public.goal_recovery_plans (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  obstacle text not null, recovery_action text not null, revised_due_date date,
  status text not null default 'active' check(status in ('active','completed','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create index if not exists goals_user_status_due_idx on public.goals(user_id,status,due_date);
create index if not exists goal_milestones_user_goal_position_idx on public.goal_milestones(user_id,goal_id,position);
create index if not exists goal_progress_user_goal_recorded_idx on public.goal_progress_entries(user_id,goal_id,recorded_at desc);
create index if not exists goal_reviews_user_goal_date_idx on public.goal_reviews(user_id,goal_id,review_date desc);
create index if not exists goal_attachments_user_goal_idx on public.goal_attachments(user_id,goal_id);
create index if not exists goal_budgets_user_goal_idx on public.goal_budgets(user_id,goal_id);
create index if not exists goal_dependencies_user_goal_idx on public.goal_dependencies(user_id,goal_id);
create index if not exists goal_check_ins_user_goal_date_idx on public.goal_check_ins(user_id,goal_id,check_in_date desc);
create index if not exists goal_recovery_plans_user_goal_idx on public.goal_recovery_plans(user_id,goal_id);

-- The active subscription is authoritative. Do not use editable user_metadata or browser storage for authorization.
create or replace function public.has_active_goal_plan(p_allowed text[] default array['standard','advanced','pro'])
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id=(select auth.uid()) and lower(s.status)='active'
      and lower(s.plan)=any(coalesce(p_allowed,array['standard','advanced','pro']))
      and (s.starts_at is null or s.starts_at<=now())
      and (s.ends_at is null or s.ends_at>now())
  );
$function$;
revoke all on function public.has_active_goal_plan(text[]) from public,anon;
grant execute on function public.has_active_goal_plan(text[]) to authenticated;

-- Feature tiers: Standard=core goals/progress; Advanced=Standard+milestones/reviews/evidence;
-- Pro=Advanced+budgets/dependencies. Every row remains private to its owning user.
alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;
alter table public.goal_progress_entries enable row level security;
alter table public.goal_reviews enable row level security;
alter table public.goal_task_links enable row level security;
alter table public.goal_habit_links enable row level security;
alter table public.goal_attachments enable row level security;
alter table public.goal_budgets enable row level security;
alter table public.goal_dependencies enable row level security;
alter table public.goal_check_ins enable row level security;
alter table public.goal_recovery_plans enable row level security;

drop policy if exists "Users manage own goals" on public.goals;
drop policy if exists lifetrack_goals_owner_active on public.goals;
create policy lifetrack_goals_owner_active on public.goals for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['standard','advanced','pro']))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['standard','advanced','pro']));

drop policy if exists "Advanced users manage own goal milestones" on public.goal_milestones;
drop policy if exists lifetrack_milestones_advanced_owner on public.goal_milestones;
create policy lifetrack_milestones_advanced_owner on public.goal_milestones for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_milestones.goal_id and g.user_id=(select auth.uid())))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_milestones.goal_id and g.user_id=(select auth.uid())));

drop policy if exists "Users read own goal progress" on public.goal_progress_entries;
drop policy if exists lifetrack_progress_read_owner on public.goal_progress_entries;
create policy lifetrack_progress_read_owner on public.goal_progress_entries for select to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['standard','advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_progress_entries.goal_id and g.user_id=(select auth.uid())));

drop policy if exists "Users read own goal reviews" on public.goal_reviews;
drop policy if exists lifetrack_reviews_read_advanced on public.goal_reviews;
create policy lifetrack_reviews_read_advanced on public.goal_reviews for select to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_reviews.goal_id and g.user_id=(select auth.uid())));

drop policy if exists goal_task_links_owner_all on public.goal_task_links;
create policy goal_task_links_owner_all on public.goal_task_links for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['standard','advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_task_links.goal_id and g.user_id=(select auth.uid()))
  and exists(select 1 from public.lifetrack_tasks t where t.id=goal_task_links.task_id and t.user_id=(select auth.uid())))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['standard','advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_task_links.goal_id and g.user_id=(select auth.uid()))
  and exists(select 1 from public.lifetrack_tasks t where t.id=goal_task_links.task_id and t.user_id=(select auth.uid())));

drop policy if exists goal_habit_links_owner_all on public.goal_habit_links;
create policy goal_habit_links_owner_all on public.goal_habit_links for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['standard','advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_habit_links.goal_id and g.user_id=(select auth.uid()))
  and exists(select 1 from public.habits h where h.id=goal_habit_links.habit_id and h.user_id=(select auth.uid())))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['standard','advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_habit_links.goal_id and g.user_id=(select auth.uid()))
  and exists(select 1 from public.habits h where h.id=goal_habit_links.habit_id and h.user_id=(select auth.uid())));

drop policy if exists goal_attachments_owner_all on public.goal_attachments;
create policy goal_attachments_owner_all on public.goal_attachments for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_attachments.goal_id and g.user_id=(select auth.uid()))
  and (milestone_id is null or exists(select 1 from public.goal_milestones m where m.id=goal_attachments.milestone_id and m.goal_id=goal_attachments.goal_id and m.user_id=(select auth.uid()))))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_attachments.goal_id and g.user_id=(select auth.uid()))
  and (milestone_id is null or exists(select 1 from public.goal_milestones m where m.id=goal_attachments.milestone_id and m.goal_id=goal_attachments.goal_id and m.user_id=(select auth.uid()))));

drop policy if exists goal_budgets_owner_all on public.goal_budgets;
create policy goal_budgets_owner_all on public.goal_budgets for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['pro'])
  and exists(select 1 from public.goals g where g.id=goal_budgets.goal_id and g.user_id=(select auth.uid())))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['pro'])
  and exists(select 1 from public.goals g where g.id=goal_budgets.goal_id and g.user_id=(select auth.uid())));

drop policy if exists goal_dependencies_owner_all on public.goal_dependencies;
create policy goal_dependencies_owner_all on public.goal_dependencies for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['pro'])
  and exists(select 1 from public.goals g where g.id=goal_dependencies.goal_id and g.user_id=(select auth.uid()))
  and (depends_on_goal_id is null or exists(select 1 from public.goals d where d.id=goal_dependencies.depends_on_goal_id and d.user_id=(select auth.uid())))
  and (milestone_id is null or exists(select 1 from public.goal_milestones m where m.id=goal_dependencies.milestone_id and m.goal_id=goal_dependencies.goal_id and m.user_id=(select auth.uid())))
  and (depends_on_milestone_id is null or exists(select 1 from public.goal_milestones m where m.id=goal_dependencies.depends_on_milestone_id and m.user_id=(select auth.uid())))
)
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['pro'])
  and exists(select 1 from public.goals g where g.id=goal_dependencies.goal_id and g.user_id=(select auth.uid()))
  and (depends_on_goal_id is null or exists(select 1 from public.goals d where d.id=goal_dependencies.depends_on_goal_id and d.user_id=(select auth.uid())))
  and (milestone_id is null or exists(select 1 from public.goal_milestones m where m.id=goal_dependencies.milestone_id and m.goal_id=goal_dependencies.goal_id and m.user_id=(select auth.uid())))
  and (depends_on_milestone_id is null or exists(select 1 from public.goal_milestones m where m.id=goal_dependencies.depends_on_milestone_id and m.user_id=(select auth.uid())))
);

drop policy if exists goal_check_ins_owner_all on public.goal_check_ins;
create policy goal_check_ins_owner_all on public.goal_check_ins for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_check_ins.goal_id and g.user_id=(select auth.uid())))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_check_ins.goal_id and g.user_id=(select auth.uid())));

drop policy if exists goal_recovery_plans_owner_all on public.goal_recovery_plans;
create policy goal_recovery_plans_owner_all on public.goal_recovery_plans for all to authenticated
using(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_recovery_plans.goal_id and g.user_id=(select auth.uid())))
with check(user_id=(select auth.uid()) and public.has_active_goal_plan(array['advanced','pro'])
  and exists(select 1 from public.goals g where g.id=goal_recovery_plans.goal_id and g.user_id=(select auth.uid())));

-- Authenticated grants are filtered by RLS. Anonymous browser access is not granted.
grant select,insert,update,delete on public.goals,public.goal_milestones,public.goal_progress_entries,public.goal_reviews,
 public.goal_task_links,public.goal_habit_links,public.goal_attachments,public.goal_budgets,public.goal_dependencies,
 public.goal_check_ins,public.goal_recovery_plans to authenticated;
revoke all on public.goals,public.goal_milestones,public.goal_progress_entries,public.goal_reviews,
 public.goal_task_links,public.goal_habit_links,public.goal_attachments,public.goal_budgets,public.goal_dependencies,
 public.goal_check_ins,public.goal_recovery_plans from anon;

-- Progress writes occur through this owner-scoped RPC; its fixed empty search_path prevents object-shadowing.
create or replace function public.record_goal_progress(p_goal_id uuid,p_recorded_value numeric,p_note text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_goal public.goals%rowtype; v_percent numeric(5,2); v_status text;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required.'; end if;
  if p_recorded_value is null or p_recorded_value<0 then raise exception 'Progress value must be zero or greater.'; end if;
  if not public.has_active_goal_plan(array['standard','advanced','pro']) then raise exception 'An active LifeTrack subscription is required.'; end if;
  select * into v_goal from public.goals where id=p_goal_id and user_id=(select auth.uid()) and status in ('active','on_hold') for update;
  if not found then raise exception 'Goal not found or unavailable for progress updates.'; end if;
  v_percent:=least(100,round((p_recorded_value/nullif(v_goal.target_value,0))*100,2));
  v_status:=case when p_recorded_value>=v_goal.target_value then 'completed' else 'active' end;
  insert into public.goal_progress_entries(goal_id,user_id,recorded_value,progress_percent,note)
  values(v_goal.id,(select auth.uid()),p_recorded_value,v_percent,nullif(trim(p_note),''));
  update public.goals set current_value=p_recorded_value,progress_percent=v_percent,status=v_status,
    completed_at=case when v_status='completed' then coalesce(completed_at,now()) else null end,updated_at=now() where id=v_goal.id;
  return jsonb_build_object('goal_id',v_goal.id,'current_value',p_recorded_value,'progress_percent',v_percent,'status',v_status);
end;
$function$;
revoke all on function public.record_goal_progress(uuid,numeric,text) from public,anon;
grant execute on function public.record_goal_progress(uuid,numeric,text) to authenticated;

create or replace function public.create_goal_review(p_goal_id uuid,p_what_worked text default null,p_what_blocked text default null,p_next_step text default null,p_confidence smallint default null)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare v_review_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required.'; end if;
  if not public.has_active_goal_plan(array['advanced','pro']) then raise exception 'Goal reviews require an active Advanced or Pro subscription.'; end if;
  if p_confidence is not null and p_confidence not between 1 and 5 then raise exception 'Confidence must be between 1 and 5.'; end if;
  if not exists(select 1 from public.goals where id=p_goal_id and user_id=(select auth.uid())) then raise exception 'Goal not found.'; end if;
  insert into public.goal_reviews(goal_id,user_id,what_worked,what_blocked,next_step,confidence)
  values(p_goal_id,(select auth.uid()),nullif(trim(p_what_worked),''),nullif(trim(p_what_blocked),''),nullif(trim(p_next_step),''),p_confidence)
  returning id into v_review_id; return v_review_id;
end;
$function$;
revoke all on function public.create_goal_review(uuid,text,text,text,smallint) from public,anon;
grant execute on function public.create_goal_review(uuid,text,text,text,smallint) to authenticated;

-- Private Storage bucket. No public object URLs are used by the page.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('goal-files','goal-files',false,10485760,array[
 'application/pdf','image/png','image/jpeg','image/webp','text/plain','text/csv','application/octet-stream',
 'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists lifetrack_goal_files_read on storage.objects;
create policy lifetrack_goal_files_read on storage.objects for select to authenticated
using(bucket_id='goal-files' and (storage.foldername(name))[1]=(select auth.uid())::text
 and public.has_active_goal_plan(array['advanced','pro'])
 and exists(select 1 from public.goal_attachments a join public.goals g on g.id=a.goal_id and g.user_id=(select auth.uid())
   where a.storage_path=storage.objects.name and a.user_id=(select auth.uid())));

drop policy if exists lifetrack_goal_files_upload on storage.objects;
create policy lifetrack_goal_files_upload on storage.objects for insert to authenticated
with check(bucket_id='goal-files' and (storage.foldername(name))[1]=(select auth.uid())::text
 and public.has_active_goal_plan(array['advanced','pro'])
 and exists(select 1 from public.goals g where g.id::text=(storage.foldername(name))[2] and g.user_id=(select auth.uid())));

drop policy if exists lifetrack_goal_files_delete on storage.objects;
create policy lifetrack_goal_files_delete on storage.objects for delete to authenticated
using(bucket_id='goal-files' and (storage.foldername(name))[1]=(select auth.uid())::text
 and public.has_active_goal_plan(array['advanced','pro'])
 and exists(select 1 from public.goal_attachments a where a.storage_path=storage.objects.name and a.user_id=(select auth.uid())));

commit;

-- Test after applying with separate Standard, Advanced and Pro accounts and two different user IDs.
-- Standard: goals/progress work; milestone/review/file/budget/dependency writes are denied.
-- Advanced: Standard + milestones/reviews/private files work; Pro budget/dependency writes are denied.
-- Pro: all goal features work. No user can read or download another user's records/files.
-- Expired/inactive subscriptions must be denied even if a browser UI is manipulated.
