-- Statusflödet för ett jobb kontrolleras på servern.
-- Tidigare kunde kunden eller joxaren sätta vilken status som helst direkt i databasen,
-- t.ex. ändra ett klart jobb till "avbokat" (då försvinner joxarens intjäning) eller hoppa över steg.
-- Annonsens innehåll (beskrivning, tid, längd, bild …) går bara att ändra medan den är öppen.
-- Admin, serverfunktioner (joxat.rpc) och testkonton (hoppa-över-funktionen) påverkas inte.
create or replace function private.joxat_listing_status_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  uid text := auth.uid()::text;
  o jsonb := old.data; d jsonb := new.data;
  f text := coalesce(old.data->>'status', ''); t text := coalesce(new.data->>'status', '');
  isK boolean; isW boolean; ok boolean := false; k text;
begin
  if new.path !~ '^listings/[^/]+$' or auth.uid() is null or public.is_admin() then return new; end if;
  if coalesce(current_setting('joxat.rpc', true), '') = '1' then return new; end if;
  if f <> 'open' and not public.joxat_test_job(uid, o->>'customerId', coalesce(d->>'workerId', o->>'workerId')) then
    foreach k in array array['cat', 'tpl', 'follow', 'desc', 'when', 'startAt', 'dur', 'img', 'billing'] loop
      if d->k is distinct from o->k then
        raise exception 'Jobbet är redan bokat, så annonsen kan inte ändras längre.' using errcode = '42501';
      end if;
    end loop;
  end if;
  if f = t then return new; end if;
  if public.joxat_test_job(uid, o->>'customerId', coalesce(d->>'workerId', o->>'workerId')) then return new; end if;
  isK := o->>'customerId' = uid;
  isW := o->>'workerId' = uid;
  ok := case
    when isK and f = 'open' and t = 'booked' then true
    when isK and f in ('open', 'booked', 'onway') and t = 'cancelled' then true
    when isK and f = 'awaiting' and t in ('started', 'after', 'done') then true
    when isK and f = 'after' and t = 'done' then true
    when isW and f in ('booked', 'onway') and t = 'open' then true
    when isW and f = 'booked' and t = 'onway' then true
    when isW and f = 'onway' and t = 'arrived' then true
    when isW and f = 'arrived' and t = 'verified' then true
    when isW and f = 'verified' and t = 'started' then true
    when isW and f = 'started' and t = 'awaiting' then true
    when isW and f in ('after', 'approved') and t = 'done' then true
    when isW and f in ('booked', 'onway', 'arrived') and t = 'cancelled' then true
    else false end;
  if not ok then
    raise exception 'Det här steget är inte tillåtet just nu (% → %).', f, t using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists docs_listing_status on public.docs;
create trigger docs_listing_status before update on public.docs
  for each row when (new.path like 'listings/%') execute function private.joxat_listing_status_guard();
