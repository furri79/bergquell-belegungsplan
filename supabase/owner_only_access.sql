-- Bergquell ist ein privater Belegungsplan für genau das bestehende Eigentümerkonto.
-- Es werden keine Benutzer, Passwörter oder Buchungen gelöscht oder verändert.
begin;
do $$ begin
 if not exists(select 1 from auth.users where id='5e2c9989-2d43-4c98-9b55-28cb78c75039'::uuid) then
   raise exception 'Das bestätigte Eigentümerkonto fehlt. Abbruch.';
 end if;
end $$;

create or replace function public.bergquell_owner_access()
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
 select coalesce((select auth.uid())='5e2c9989-2d43-4c98-9b55-28cb78c75039'::uuid,false);
$$;
revoke all on function public.bergquell_owner_access() from public,anon;
grant execute on function public.bergquell_owner_access() to authenticated;

-- Restriktive AND-Policies ergänzen die bisherigen Eigentümerregeln.
-- Selbst eine spätere zusätzliche permissive Policy kann sie nicht aushebeln.
do $$ declare t text; begin
 foreach t in array array['bergquell_bookings','bergquell_airbnb_events','bergquell_airbnb_sync','bergquell_calendar_tokens'] loop
  if to_regclass('public.'||t) is not null then
   execute format('alter table public.%I enable row level security',t);
   execute format('drop policy if exists bergquell_owner_only on public.%I',t);
   execute format('create policy bergquell_owner_only on public.%I as restrictive for all to public using ((select auth.uid())=%L::uuid) with check ((select auth.uid())=%L::uuid)',t,'5e2c9989-2d43-4c98-9b55-28cb78c75039','5e2c9989-2d43-4c98-9b55-28cb78c75039');
  end if;
 end loop;
end $$;

-- Auch die privilegierte Link-Verwaltung prüft die bestätigte Konto-ID.
do $$ declare definition text; begin
 if to_regprocedure('bergquell_private.calendar_link(text)') is not null then
  select pg_get_functiondef('bergquell_private.calendar_link(text)'::regprocedure) into definition;
  if position('Nur das Eigentümerkonto darf den Kalenderlink verwalten' in definition)=0 then
   if position('if v_user is null then' in definition)=0 then raise exception 'Unerwartete Kalenderfunktion. Abbruch.'; end if;
   definition:=replace(definition,'if v_user is null then', 'if v_user is distinct from ''5e2c9989-2d43-4c98-9b55-28cb78c75039''::uuid then raise exception ''Nur das Eigentümerkonto darf den Kalenderlink verwalten'' using errcode = ''42501''; end if; if v_user is null then');
   execute definition;
  end if;
 end if;
end $$;
commit;
