-- LifeTrack Money Manager — Pro-only database migration
-- Review before running in Supabase SQL Editor.
-- Creates only money_* objects. Does not modify existing LifeTrack tables.
-- Database tier key: subscriptions.plan = 'pro' (UI label: Pro).

begin;

create table if not exists public.money_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  account_type text not null default 'other'
    check (account_type in ('cash','bank','mobile_money','savings','investment','other')),
  currency_code text not null default 'KES' check (currency_code ~ '^[A-Z]{3}$'),
  opening_balance numeric(14,2) not null default 0,
  institution text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,user_id)
);

create table if not exists public.money_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category_type text not null check (category_type in ('income','expense')),
  color text not null default '#8793a5',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id,user_id),
  unique (user_id,name,category_type)
);

create table if not exists public.money_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null,
  category_id uuid,
  transaction_type text not null check (transaction_type in ('income','expense')),
  amount numeric(14,2) not null check (amount > 0),
  currency_code text not null default 'KES' check (currency_code ~ '^[A-Z]{3}$'),
  title text not null check (char_length(title) between 1 and 140),
  merchant text,
  notes text check (notes is null or char_length(notes) <= 1200),
  transaction_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint money_transactions_account_owner_fk
    foreign key (account_id,user_id) references public.money_accounts(id,user_id) on delete restrict,
  constraint money_transactions_category_owner_fk
    foreign key (category_id,user_id) references public.money_categories(id,user_id) on delete restrict
);

create table if not exists public.money_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null,
  month date not null check (extract(day from month)=1),
  amount numeric(14,2) not null check (amount > 0),
  currency_code text not null default 'KES' check (currency_code ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  constraint money_budgets_category_owner_fk
    foreign key (category_id,user_id) references public.money_categories(id,user_id) on delete cascade,
  unique (user_id,category_id,month)
);

create table if not exists public.money_savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  target_amount numeric(14,2) not null check (target_amount > 0),
  saved_amount numeric(14,2) not null default 0 check (saved_amount >= 0),
  currency_code text not null default 'KES' check (currency_code ~ '^[A-Z]{3}$'),
  target_date date,
  status text not null default 'active' check (status in ('active','paused','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.money_recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  item_type text not null check (item_type in ('income','expense')),
  amount numeric(14,2) not null check (amount > 0),
  currency_code text not null default 'KES' check (currency_code ~ '^[A-Z]{3}$'),
  frequency text not null check (frequency in ('weekly','monthly','quarterly','yearly')),
  next_due_date date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.money_debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  original_amount numeric(14,2) not null check (original_amount > 0),
  current_balance numeric(14,2) not null check (current_balance >= 0 and current_balance <= original_amount),
  interest_rate numeric(7,3) not null default 0 check (interest_rate between 0 and 100),
  minimum_payment numeric(14,2) not null default 0 check (minimum_payment >= 0),
  currency_code text not null default 'KES' check (currency_code ~ '^[A-Z]{3}$'),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists money_accounts_user_idx on public.money_accounts(user_id);
create index if not exists money_categories_user_idx on public.money_categories(user_id);
create index if not exists money_transactions_user_date_idx on public.money_transactions(user_id,transaction_date desc);
create index if not exists money_transactions_account_idx on public.money_transactions(account_id);
create index if not exists money_budgets_user_month_idx on public.money_budgets(user_id,month desc);
create index if not exists money_goals_user_idx on public.money_savings_goals(user_id);
create index if not exists money_recurring_user_due_idx on public.money_recurring_items(user_id,next_due_date);
create index if not exists money_debts_user_idx on public.money_debts(user_id);

-- Central predicate: authenticated user must own a currently active Pro subscription.
create or replace function public.lifetrack_has_active_money_pro()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.subscriptions s
      where s.user_id = (select auth.uid())
        and lower(s.plan) = 'pro'
        and s.status = 'active'
        and (s.starts_at is null or s.starts_at <= now())
        and (s.ends_at is null or s.ends_at > now())
    );
$$;

revoke all on function public.lifetrack_has_active_money_pro() from public, anon;
grant execute on function public.lifetrack_has_active_money_pro() to authenticated;

-- All Money Manager tables are Pro-only, owner-only. No anon access.
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'money_accounts','money_categories','money_transactions',
    'money_budgets','money_savings_goals','money_recurring_items','money_debts'
  ]
  loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('revoke all on table public.%I from anon',tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated',tbl);
    execute format('drop policy if exists "Pro members manage own money data" on public.%I',tbl);
    execute format(
      'create policy "Pro members manage own money data" on public.%I
       for all to authenticated
       using (user_id = (select auth.uid()) and (select public.lifetrack_has_active_money_pro()))
       with check (user_id = (select auth.uid()) and (select public.lifetrack_has_active_money_pro()))',
      tbl
    );
  end loop;
end $$;

-- Guard account/category references against cross-user IDs.
-- Composite foreign keys bind referenced rows to the same user_id.
commit;

-- Verification: expect 7 tables with RLS enabled and one policy per table.
select c.relname as table_name,c.relrowsecurity as rls_enabled,count(p.polname) as policy_count
from pg_class c
join pg_namespace n on n.oid=c.relnamespace
left join pg_policy p on p.polrelid=c.oid
where n.nspname='public'
  and c.relname in ('money_accounts','money_categories','money_transactions','money_budgets','money_savings_goals','money_recurring_items','money_debts')
group by c.relname,c.relrowsecurity
order by c.relname;

select pg_get_functiondef('public.lifetrack_has_active_money_pro()'::regprocedure) as pro_access_function;
