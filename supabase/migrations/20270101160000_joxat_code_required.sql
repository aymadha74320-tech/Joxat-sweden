-- 1) Joxaren kan inte längre sätta "verified" själv. Det gör bara joxat_verify_code, när kundens kod stämmer.
-- 2) Start- och sluttid sätts av servern och kan inte ändras i efterhand, eftersom priset räknas på dem.
create or replace function private.joxat_listing_status_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare
  uid text := auth.uid()::text;
  o jsonb := old.data; d jsonb := new.data;
  f text := coalesce(old.data->>'status', ''); t text := coalesce(new.data->>'status', '');
  ms jsonb := to_jsonb((extract(epoch from now()) * 1000)::bigint);
  isK boolean; isW boolean; ok boolean := false; k text;
begin
  if new.path !~ '^listings/[^/]+$' or auth.uid() is null or public.is_admin() then return new; end if;
  if coalesce(current_setting('joxat.rpc', true), '') = '1' then return new; end if;
  if public.joxat_test_job(uid, o->>'customerId', coalesce(d->>'workerId', o->>'workerId')) then return new; end if;
  if f <> 'open' then
    foreach k in array array['cat', 'tpl', 'follow', 'desc', 'when', 'startAt', 'dur', 'img', 'billing'] loop
      if d->k is distinct from o->k then
        raise exception 'Jobbet är redan bokat, så annonsen kan inte ändras längre.' using errcode = '42501';
      end if;
    end loop;
  end if;
  foreach k in array array['verifiedAt', 'startedAt', 'endReqAt'] loop
    if d->k is distinct from o->k then
      d := case when o ? k then jsonb_set(d, array[k], o->k) else d - k end;
    end if;
  end loop;
  if f <> t then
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
      when isW and f = 'verified' and t = 'started' then true
      when isW and f = 'started' and t = 'awaiting' then true
      when isW and f in ('after', 'approved') and t = 'done' then true
      when isW and f in ('booked', 'onway', 'arrived') and t = 'cancelled' then true
      else false end;
    if not ok then
      if f = 'arrived' and t = 'verified' then
        raise exception 'Kundens kod måste anges för att jobbet ska bli verifierat.' using errcode = '42501';
      end if;
      raise exception 'Det här steget är inte tillåtet just nu (% → %).', f, t using errcode = '42501';
    end if;
    if f = 'verified' and t = 'started' then d := jsonb_set(d, '{startedAt}', ms); end if;
    if f = 'started' and t = 'awaiting' then d := jsonb_set(d, '{endReqAt}', ms); end if;
  end if;
  new.data := d;
  return new;
end;
$function$;
