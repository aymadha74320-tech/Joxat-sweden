-- Joxat Sweden – steg 2: priset räknas på servern, omdömen kan inte förfalskas,
-- och åtgärder efter Supabases säkerhetsgranskning.
--
-- Pris (samma formel som appen visar):
--   timpris = 140 kr + 4 kr per klart jobb (högst 10 jobb)
--             + 20 kr om minst 3 kundomdömen med snitt ≥ 4,5, annars + 10 kr om snitt ≥ 4
--   pris    = avrundat timpris × antal timmar
--   avgift  = avrundat 15 % av priset (Joxat), utbetalning = pris − avgift (ryckaren)

-- Behörighetsfunktionen ska inte kunna anropas direkt via API:t.
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.joxat_can(text, text, jsonb) set schema private;

alter function public.joxat_touch() set search_path = public;

-- Timpris för en ryckare, räknat från databasen
create or replace function public.joxat_worker_rate(wid text) returns int
language sql stable security definer set search_path = public as $$
  with done as (
    select count(*)::int as n from public.docs
    where parent = 'listings' and data->>'workerId' = wid and data->>'status' = 'done'
  ), rev as (
    select count(*)::int as n, coalesce(avg((data->>'stars')::numeric), 0) as avg from public.docs
    where parent = 'reviews' and data->>'to' = wid and data->>'role' = 'kund'
  )
  select 140 + least(done.n, 10) * 4
         + case when rev.n >= 3 and rev.avg >= 4.5 then 20 when rev.n >= 3 and rev.avg >= 4 then 10 else 0 end
  from done, rev;
$$;
revoke execute on function public.joxat_worker_rate(text) from public, anon, authenticated;

-- Prislåset släpps vid ny bokning (efter att en ryckare avbokat), annars går det inte att boka om
create or replace function public.joxat_listing_guard() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid  text := auth.uid()::text;
  adm  boolean := public.is_admin();
  v_lid text := regexp_replace(new.path, '^.*/', '');  -- genererade kolumner är inte ifyllda än
  o    jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  d    jsonb := new.data;
  rpc  boolean := coalesce(current_setting('joxat.rpc', true), '') = '1';
  sec  jsonb := '{}'::jsonb;
  k    text;
begin
  if regexp_replace(new.path, '/[^/]+$', '') <> 'listings' then return new; end if;
  if auth.uid() is null then return new; end if;   -- servern själv (migrationer, admin-SQL)

  -- adress och portinstruktioner flyttas till det privata dokumentet lsecret/<id>
  foreach k in array array['address', 'instr'] loop
    if d ? k then sec := sec || jsonb_build_object(k, d->k); d := d - k; end if;
  end loop;
  if sec <> '{}'::jsonb then
    insert into public.docs (path, data, created_by) values ('lsecret/' || v_lid, sec, auth.uid())
    on conflict (path) do update set data = public.docs.data || excluded.data, updated_at = now();
  end if;

  -- kodhashar sparas i listing_codes och ersätts med true i annonsen
  foreach k in array array['codeHashC', 'codeHashW'] loop
    if d ? k then
      if jsonb_typeof(d->k) = 'string' then
        if k = 'codeHashC' and not (adm or o->>'customerId' = uid or (tg_op = 'INSERT')) then
          raise exception 'Bara kunden kan sätta kundens kod.' using errcode = '42501';
        end if;
        if k = 'codeHashW' and not (adm or coalesce(d->>'workerId', o->>'workerId') = uid) then
          raise exception 'Bara den bokade ryckaren kan sätta ryckarens kod.' using errcode = '42501';
        end if;
        insert into public.listing_codes (lid, role, hash)
          values (v_lid, right(k, 1), d->>k)
          on conflict (lid, role) do update set hash = excluded.hash;
        d := jsonb_set(d, array[k], 'true'::jsonb);
      elsif d->k = 'null'::jsonb or d->k = 'false'::jsonb then
        delete from public.listing_codes lc where lc.lid = v_lid and lc.role = right(k, 1);
      else
        d := jsonb_set(d, array[k], coalesce(o->k, 'null'::jsonb));
      end if;
    end if;
  end loop;

  if tg_op = 'UPDATE' and not adm then
    -- kund-id får aldrig ändras
    if d->'customerId' is distinct from o->'customerId' then
      raise exception 'Annonsens kund kan inte ändras.' using errcode = '42501';
    end if;
    -- vald ryckare: bara kunden väljer; ryckaren kan bara avboka sig själv
    if d->'workerId' is distinct from o->'workerId' then
      if o->>'customerId' = uid then
        null;
      elsif o->>'workerId' = uid and (d->'workerId' is null or d->'workerId' = 'null'::jsonb) then
        null;
      else
        raise exception 'Bara kunden kan välja ryckare.' using errcode = '42501';
      end if;
    end if;
    -- priset är låst så länge en ryckare är bokad; vid ny bokning sätter servern nytt pris
    if o->'pay' is not null and o->'pay' <> 'null'::jsonb and d->'pay' is distinct from o->'pay'
       and not (coalesce(o->>'workerId', '') = '' and coalesce(d->>'workerId', '') <> '') then
      raise exception 'Priset är låst och kan inte ändras.' using errcode = '42501';
    end if;
    -- kodsteg och felförsök ändras bara av joxat_verify_code, eller nollställs vid bokning/avbokning
    if not rpc then
      foreach k in array array['codeStep', 'attW', 'attC'] loop
        if d->k is distinct from o->k then
          if (d->>'status') in ('booked', 'open') and (d->k = '0'::jsonb or d->k = 'null'::jsonb) then
            null;
          else
            d := case when o ? k then jsonb_set(d, array[k], o->k) else d - k end;
          end if;
        end if;
      end loop;
    end if;
  end if;

  -- man kan inte boka sig själv
  if d->>'workerId' is not null and d->>'workerId' = d->>'customerId' then
    raise exception 'Du kan inte boka ditt eget jobb.' using errcode = '42501';
  end if;

  new.data := d;
  new.updated_at := now();
  return new;
end;
$$;

-- Annonsskyddet utökas: priset sätts av servern när kunden bokar en ryckare
create or replace function public.joxat_listing_price() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o     jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  d     jsonb := new.data;
  v_lid text := regexp_replace(new.path, '^.*/', '');
  wid   text;
  rate  int;
  dur   numeric;
  price int;
  fee   int;
begin
  if regexp_replace(new.path, '/[^/]+$', '') <> 'listings' then return new; end if;
  if auth.uid() is null or public.is_admin() then return new; end if;
  wid := d->>'workerId';
  if coalesce(wid, '') = '' or coalesce(o->>'workerId', '') <> '' then
    -- ingen ny bokning: priset får inte sättas eller ändras här (låset hanteras av docs_listing_guard)
    if d->'pay' is distinct from o->'pay' then
      new.data := case when o ? 'pay' then jsonb_set(d, '{pay}', o->'pay') else d - 'pay' end;
    end if;
    return new;
  end if;
  -- ny bokning: servern räknar alltid fram priset, oavsett vad klienten skickade
  dur := coalesce((d->>'dur')::numeric, (o->>'dur')::numeric);
  if dur is null or dur <= 0 or dur > 24 then
    raise exception 'Jobbet saknar giltig tid.' using errcode = '22023';
  end if;
  rate := public.joxat_worker_rate(wid);
  price := round(rate * dur);
  fee := round(price * 0.15);
  new.data := jsonb_set(d, '{pay}', jsonb_build_object(
    'rate', rate, 'price', price, 'fee', fee, 'payout', price - fee,
    'ref', 'JX' || upper(right(v_lid, 6))));
  return new;
end;
$$;
revoke execute on function public.joxat_listing_price() from public, anon, authenticated;
-- körs efter docs_listing_guard (triggrar körs i namnordning)
create trigger docs_listing_price before insert or update on public.docs
  for each row execute function public.joxat_listing_price();

-- Omdömen: bara den egna rollen, om den andra parten, 1–5 stjärnor
create or replace function private.joxat_can(p text, kind text, d jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  s   text[] := string_to_array(p, '/');
  n   int := array_length(s, 1);
  uid text := auth.uid()::text;
  adm boolean;
  lst jsonb;
begin
  if uid is null then return false; end if;
  adm := public.is_admin();

  if s[1] = 'data' then
    return n = 4 and s[2] = 'users' and s[3] = uid;
  end if;
  if s[1] in ('workers', 'customers') and n = 2 then
    return kind = 'read' or s[2] = uid or adm;
  end if;
  if s[1] in ('idchecks', 'cprivate') and n = 2 then
    return s[2] = uid or adm;
  end if;
  if s[1] in ('tickets', 'photos', 'payreports', 'payoutreq') and n = 4 and s[3] = 'items' then
    return s[2] = uid or adm;
  end if;
  if s[1] in ('paid', 'payouts', 'verifications', 'blocks', 'config') and n = 2 then
    return kind = 'read' or adm;
  end if;

  if s[1] = 'listings' and n = 2 then
    if kind = 'read' then return true; end if;
    if adm then return true; end if;
    if kind = 'insert' then
      return d->>'customerId' = uid and coalesce(d->>'status', '') = 'open'
             and (d->'workerId' is null or d->'workerId' = 'null'::jsonb);
    end if;
    lst := public.joxat_doc(p);
    if kind = 'update' then
      return lst->>'customerId' = uid or lst->>'workerId' = uid;
    end if;
    if kind = 'delete' then
      return lst->>'customerId' = uid and lst->>'status' = 'open';
    end if;
    return false;
  end if;

  if s[1] = 'lsecret' and n = 2 then
    if adm then return true; end if;
    lst := public.joxat_doc('listings/' || s[2]);
    return kind = 'read' and (lst->>'customerId' = uid or lst->>'workerId' = uid);
  end if;

  if s[1] = 'interests' and n = 2 then
    if adm then return true; end if;
    if right(s[2], length(uid) + 1) = '_' || uid then return true; end if;
    lst := public.joxat_doc('listings/' || split_part(s[2], '_', 1));
    if lst->>'customerId' = uid then
      return kind in ('read', 'update');
    end if;
    return false;
  end if;

  if s[1] = 'reviews' and n = 2 then
    if kind = 'read' or adm then return true; end if;
    if kind <> 'insert' then return false; end if;
    lst := public.joxat_doc('listings/' || split_part(s[2], '_', 1));
    if lst is null or lst->>'status' not in ('approved', 'done') then return false; end if;
    if d->>'from' is distinct from uid or d->>'listingId' is distinct from split_part(s[2], '_', 1)
       or d->>'role' is distinct from split_part(s[2], '_', 2)
       or coalesce(d->>'stars', '') !~ '^[1-5]$' then
      return false;
    end if;
    return (split_part(s[2], '_', 2) = 'kund' and lst->>'customerId' = uid and d->>'to' = lst->>'workerId')
        or (split_part(s[2], '_', 2) = 'ryckare' and lst->>'workerId' = uid and d->>'to' = lst->>'customerId');
  end if;

  if s[1] = 'notifications' and n = 2 then
    if adm then return true; end if;
    if kind = 'insert' then return d ? 'to'; end if;
    return d->>'to' = uid;
  end if;

  if s[1] = 'chats' and n = 4 and s[3] = 'msgs' then
    if adm then return kind = 'read'; end if;
    if not public.joxat_party(s[2]) then return false; end if;
    if kind = 'read' then return true; end if;
    return kind = 'insert' and d->>'from' = uid;
  end if;

  return false;
end;
$$;
revoke execute on function private.joxat_can(text, text, jsonb) from public, anon;
grant execute on function private.joxat_can(text, text, jsonb) to authenticated;
