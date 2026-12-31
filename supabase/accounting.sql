-- Einnahmen und Ausgaben ab 2026, ausschliesslich für das Eigentümerkonto.
begin;
create table public.bergquell_finance_categories (
 user_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null default gen_random_uuid(),
 direction text not null check (direction in ('income','expense')),
 name text not null check (name=btrim(name) and char_length(name) between 1 and 60),
 primary key(user_id,id),
 unique(user_id,id,direction),
 unique(user_id,direction,name)
);
create unique index bergquell_finance_category_name on public.bergquell_finance_categories(user_id,direction,lower(name));
create table public.bergquell_finance_entries (
 user_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null default gen_random_uuid(),
 entry_date date not null check (entry_date >= date '2026-01-01' and entry_date < date '2100-01-01'),
 direction text not null check (direction in ('income','expense')),
 category_id uuid not null,
 amount_cents bigint not null check (amount_cents between 1 and 999999999),
 description text not null default '' check (char_length(description)<=1000),
 revision integer not null default 1 check (revision>0),
 primary key(user_id,id),
 foreign key(user_id,category_id,direction) references public.bergquell_finance_categories(user_id,id,direction)
);
create index bergquell_finance_entries_date on public.bergquell_finance_entries(user_id,entry_date,id);
create index bergquell_finance_entries_category on public.bergquell_finance_entries(user_id,category_id,direction);
alter table public.bergquell_finance_categories enable row level security;
alter table public.bergquell_finance_entries enable row level security;
revoke all on public.bergquell_finance_categories,public.bergquell_finance_entries from anon,authenticated;
grant select,insert,update,delete on public.bergquell_finance_categories,public.bergquell_finance_entries to authenticated;
create policy finance_own_rows on public.bergquell_finance_categories for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy finance_own_rows on public.bergquell_finance_entries for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy finance_owner_only on public.bergquell_finance_categories as restrictive for all to public
 using ((select public.bergquell_owner_access())) with check ((select public.bergquell_owner_access()));
create policy finance_owner_only on public.bergquell_finance_entries as restrictive for all to public
 using ((select public.bergquell_owner_access())) with check ((select public.bergquell_owner_access()));
-- Standardkategorien werden nur einmal eingerichtet, bestehende Bezeichnungen bleiben erhalten.
insert into public.bergquell_finance_categories(user_id,direction,name)
select u.id,v.direction,v.name from auth.users u cross join (values
 ('income','Beltour'),('income','Airbnb'),('income','Andere Vermietung'),('income','Kurtaxen'),
 ('expense','Zins'),('expense','Steuern'),('expense','Gemeinde'),('expense','Strom'),('expense','Verwaltung')
) v(direction,name) where u.id='5e2c9989-2d43-4c98-9b55-28cb78c75039'::uuid;
commit;
