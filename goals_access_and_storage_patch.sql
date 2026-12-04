-- LifeTrack Goals & Milestones access patch
-- Run manually in Supabase SQL Editor after reviewing this file.
-- This does not create or alter the existing goal data tables.
-- It adds missing write policies and makes paid-tier feature boundaries enforceable in RLS.

begin;

-- Standard: users can append their own progress history only to their own goals.
drop policy if exists "Users add own goal progress" on public.goal_progress_entries;
create policy "Users add own goal progress"
on public.goal_progress_entries
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['standard','advanced','pro']::text[])
  and exists (
    select 1 from public.goals g
    where g.id = goal_progress_entries.goal_id
      and g.user_id = (select auth.uid())
  )
);

-- Advanced + Pro: goal reviews can be created, edited and removed by their owner.
drop policy if exists "Users read own goal reviews" on public.goal_reviews;
drop policy if exists "Advanced users manage own goal reviews" on public.goal_reviews;
create policy "Advanced users manage own goal reviews"
on public.goal_reviews
for all to authenticated
using (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['advanced','pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_reviews.goal_id and g.user_id = (select auth.uid()))
)
with check (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['advanced','pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_reviews.goal_id and g.user_id = (select auth.uid()))
);

-- Advanced + Pro: check-ins are a paid reflection feature.
drop policy if exists "goal_check_ins_owner_all" on public.goal_check_ins;
create policy "Advanced users manage own goal check-ins"
on public.goal_check_ins
for all to authenticated
using (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['advanced','pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_check_ins.goal_id and g.user_id = (select auth.uid()))
)
with check (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['advanced','pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_check_ins.goal_id and g.user_id = (select auth.uid()))
);

-- Advanced + Pro: private attachments are not available to Standard accounts.
drop policy if exists "goal_attachments_owner_all" on public.goal_attachments;
create policy "Advanced users manage own goal attachments"
on public.goal_attachments
for all to authenticated
using (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['advanced','pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_attachments.goal_id and g.user_id = (select auth.uid()))
)
with check (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['advanced','pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_attachments.goal_id and g.user_id = (select auth.uid()))
);

-- Pro only: resource budgets.
drop policy if exists "goal_budgets_owner_all" on public.goal_budgets;
create policy "Pro users manage own goal budgets"
on public.goal_budgets
for all to authenticated
using (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_budgets.goal_id and g.user_id = (select auth.uid()))
)
with check (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_budgets.goal_id and g.user_id = (select auth.uid()))
);

-- Pro only: goal-to-goal prerequisites. Both goals must belong to the same user.
drop policy if exists "goal_dependencies_owner_all" on public.goal_dependencies;
create policy "Pro users manage own goal dependencies"
on public.goal_dependencies
for all to authenticated
using (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_dependencies.goal_id and g.user_id = (select auth.uid()))
  and (depends_on_goal_id is null or exists (select 1 from public.goals x where x.id = goal_dependencies.depends_on_goal_id and x.user_id = (select auth.uid())))
)
with check (
  user_id = (select auth.uid())
  and public.has_active_goal_plan(array['pro']::text[])
  and exists (select 1 from public.goals g where g.id = goal_dependencies.goal_id and g.user_id = (select auth.uid()))
  and (depends_on_goal_id is null or exists (select 1 from public.goals x where x.id = goal_dependencies.depends_on_goal_id and x.user_id = (select auth.uid())))
);

-- Advanced + Pro: create the private bucket required by the evidence upload UI.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'goal-files',
  'goal-files',
  false,
  10485760,
  array['image/jpeg','image/png','image/webp','application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Object names use {auth.uid()}/{goal_id}/{random-file-name}; only the owner can access them.
drop policy if exists "Advanced users read own goal files" on storage.objects;
create policy "Advanced users read own goal files"
on storage.objects for select to authenticated
using (
  bucket_id = 'goal-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.has_active_goal_plan(array['advanced','pro']::text[])
);

drop policy if exists "Advanced users upload own goal files" on storage.objects;
create policy "Advanced users upload own goal files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'goal-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.has_active_goal_plan(array['advanced','pro']::text[])
);

drop policy if exists "Advanced users delete own goal files" on storage.objects;
create policy "Advanced users delete own goal files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'goal-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.has_active_goal_plan(array['advanced','pro']::text[])
);

commit;
