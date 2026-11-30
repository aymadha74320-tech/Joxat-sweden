-- Joxat Sweden – steg 5: testkonton som admin lägger till och tar bort själv.
--
-- Ett testkonto är en e-postadress i tabellen test_accounts. Ett bekräftat konto med den
-- adressen får knappen "Hoppa över steg" i jobb, men servern godtar genvägen (kodsteg och
-- felförsök) bara när både kunden och ryckaren i jobbet är testkonton. Riktiga kunders och
-- ryckares jobb kan alltså aldrig hoppas över.

create table if not exists public.test_accounts (
  email    text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  added_by uuid,
  at       timestamptz not null default now()
);
alter table public.test_accounts enable row level security;   -- ingen direkt klientåtkomst
revoke all on public.test_accounts from anon, authenticated;
insert into public.test_accounts (email) values ('aymad.ha74320@gmail.com') on conflict do nothing;

-- Är användaren (id som text) ett bekräftat testkonto?
create or replace function public.joxat_is_tester_uid(p_uid text) returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(p_uid, '') <> '' and exists (
    select 1 from auth.users u join public.test_accounts t on t.email = lower(u.email)
    where u.id::text = p_uid and u.email_confirmed_at is not null);
$$;
revoke execute on function public.joxat_is_tester_uid(text) from public, anon, authenticated;

-- Testjobb: den som agerar är testkonto, och kund och (ev.) ryckare är testkonton
create or replace function public.joxat_test_job(actor text, customer text, worker text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.joxat_is_tester_uid(actor)
     and public.joxat_is_tester_uid(customer)
     and (coalesce(worker, '') = '' or public.joxat_is_tester_uid(worker));
$$;
revoke execute on function public.joxat_test_job(text, text, text) from public, anon, authenticated;

-- För appen: är jag ett testkonto?
create or replace function public.joxat_am_tester() returns boolean
language sql stable security definer set search_path = public as $$
  select public.joxat_is_tester_uid(auth.uid()::text);
$$;
revoke execute on function public.joxat_am_tester() from public, anon;
grant execute on function public.joxat_am_tester() to authenticated;

-- Admin: lista testkonton (och om kontot är skapat och bekräftat)
create or replace function public.joxat_testers() returns table (email text, at timestamptz, registered boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Bara admin.' using errcode = '42501'; end if;
  return query
    select t.email, t.at, exists (select 1 from auth.users u where lower(u.email) = t.email and u.email_confirmed_at is not null)
    from public.test_accounts t order by t.at;
end;
$$;
revoke execute on function public.joxat_testers() from public, anon;
grant execute on function public.joxat_testers() to authenticated;

-- Admin: lägg till eller ta bort ett testkonto
create or replace function public.joxat_set_tester(p_email text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(coalesce(p_email, '')));
begin
  if not public.is_admin() then raise exception 'Bara admin.' using errcode = '42501'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Ogiltig e-postadress.' using errcode = '22023'; end if;
  if p_on then
    insert into public.test_accounts (email, added_by) values (e, auth.uid()) on conflict (email) do nothing;
  else
    delete from public.test_accounts where email = e;
  end if;
end;
$$;
revoke execute on function public.joxat_set_tester(text, boolean) from public, anon;
grant execute on function public.joxat_set_tester(text, boolean) to authenticated;

-- Annonsskyddet: genvägen för kodsteg gäller bara testjobb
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
    if not rpc and not public.joxat_test_job(uid, coalesce(o->>'customerId', d->>'customerId'), coalesce(d->>'workerId', o->>'workerId')) then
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
