-- LifeTrack Settings & Profile foundation
-- Adds editable profile fields, private per-user preferences and private avatar storage.
-- Does not alter subscription plans, authentication roles, existing profile records or app activity data.

begin;

alter table public.profiles
  add column if not exists full_name text,
  add column if not exists bio text,
  add column if not exists location text,
  add column if not exists website text,
  add column if not exists avatar_path text;

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light' check (theme in ('light','dark','system')),
  timezone text not null default 'Africa/Nairobi',
  locale text not null default 'en-KE',
  date_format text not null default 'dmy' check (date_format in ('dmy','mdy','ymd')),
  week_starts_on smallint not null default 1 check (week_starts_on in (0,1,6)),
  in_app_notifications boolean not null default true,
  email_notifications boolean not null default false,
  product_updates boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "Users read their own settings" on public.user_settings;
create policy "Users read their own settings"
on public.user_settings for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users create their own settings" on public.user_settings;
create policy "Users create their own settings"
on public.user_settings for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users update their own settings" on public.user_settings;
create policy "Users update their own settings"
on public.user_settings for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete their own settings" on public.user_settings;
create policy "Users delete their own settings"
on public.user_settings for delete to authenticated
using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_settings to authenticated;
grant select, update on public.profiles to authenticated;

-- Private avatar bucket: the file path must begin with the authenticated user's UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read their own profile avatars" on storage.objects;
create policy "Users read their own profile avatars"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users upload their own profile avatars" on storage.objects;
create policy "Users upload their own profile avatars"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users replace their own profile avatars" on storage.objects;
create policy "Users replace their own profile avatars"
on storage.objects for update to authenticated
using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users delete their own profile avatars" on storage.objects;
create policy "Users delete their own profile avatars"
on storage.objects for delete to authenticated
using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Keep the public profile email field in sync after Supabase Auth confirms an email change.
create or replace function public.sync_profile_email_after_auth_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.email is distinct from old.email then
    update public.profiles
      set email = new.email
      where id = new.id;
  end if;
  return new;
end;
$function$;

drop trigger if exists lifetrack_sync_profile_email on auth.users;
create trigger lifetrack_sync_profile_email
after update of email on auth.users
for each row
execute function public.sync_profile_email_after_auth_change();

revoke execute on function public.sync_profile_email_after_auth_change() from public, anon, authenticated;

commit;
