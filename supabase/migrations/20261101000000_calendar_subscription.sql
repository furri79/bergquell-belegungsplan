-- Ergänzung für die bestehende Bergquell-Datenbank. Löscht keine Buchungen.
begin;
create table if not exists public.bergquell_calendar_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique check (token ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.bergquell_calendar_tokens enable row level security;
revoke all on public.bergquell_calendar_tokens from public, anon, authenticated;
grant select on public.bergquell_calendar_tokens to service_role;
grant select on public.bergquell_bookings to service_role;

create schema if not exists bergquell_private;
revoke all on schema bergquell_private from public, anon;
grant usage on schema bergquell_private to authenticated;

create or replace function bergquell_private.calendar_link(p_action text default 'get')
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user uuid := auth.uid(); v_token text;
begin
  if v_user is null then raise exception 'Anmeldung erforderlich'; end if;
  if p_action is null or p_action not in ('get','create','rotate','revoke') then
    raise exception 'Ungültige Kalenderaktion';
  end if;
  -- Sperrt nur die Link-Verwaltung dieses Benutzers, auch bei parallelem Erstaufruf.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 81423));
  if p_action = 'revoke' then
    delete from public.bergquell_calendar_tokens where user_id=v_user;
    return null;
  end if;
  if p_action in ('create','rotate') then
    v_token := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
    if p_action='rotate' then
      insert into public.bergquell_calendar_tokens(user_id,token) values(v_user,v_token)
      on conflict(user_id) do update set token=excluded.token, created_at=now();
    else
      insert into public.bergquell_calendar_tokens(user_id,token) values(v_user,v_token)
      on conflict(user_id) do nothing;
    end if;
  end if;
  select token into v_token from public.bergquell_calendar_tokens where user_id=v_user;
  return v_token;
end $$;
revoke all on function bergquell_private.calendar_link(text) from public, anon;
grant execute on function bergquell_private.calendar_link(text) to authenticated;

-- Nur dieser schmale Invoker-Wrapper ist über die Data API aufrufbar.
create or replace function public.bergquell_calendar_link(p_action text default 'get')
returns text language sql security invoker set search_path = public, pg_temp as $$
  select bergquell_private.calendar_link(p_action);
$$;
revoke all on function public.bergquell_calendar_link(text) from public, anon;
grant execute on function public.bergquell_calendar_link(text) to authenticated;
-- Auch manuell geänderte Belegungen erhalten einen neuen Änderungszeitpunkt.
-- Der Feed kann dadurch Änderungen bei gleichbleibender Kalender-ID kennzeichnen.
create or replace function public.bergquell_calendar_touch_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists bergquell_calendar_touch_updated_at on public.bergquell_bookings;
create trigger bergquell_calendar_touch_updated_at before update on public.bergquell_bookings
for each row execute function public.bergquell_calendar_touch_updated_at();
revoke all on function public.bergquell_calendar_touch_updated_at() from public, anon, authenticated;
commit;
